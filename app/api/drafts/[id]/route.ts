import { NextResponse } from "next/server";
import { guarded } from "@/lib/api";
import { readStore, updateStore } from "@/lib/store";
import { buildDraft } from "@/lib/draft";
import { appliedIndex } from "@/lib/applied";
import { hasMx } from "@/lib/sender";
import { sendEmail, smtpReady } from "@/lib/mailer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** PATCH /api/drafts/:id — edit to/subject/body while it is still a draft. */
export const PATCH = guarded(async (req, { params }) => {
  const b = await req.json();
  if (typeof b.to === "string" && !EMAIL.test(b.to.trim())) {
    return NextResponse.json({ error: "That recipient is not a valid email address." }, { status: 400 });
  }
  let found = false;
  const store = await updateStore((s) => {
    const d = s.drafts.find((x) => x.id === params.id);
    if (!d || d.status === "sent") return;
    found = true;
    if (typeof b.to === "string") d.to = b.to.trim();
    if (typeof b.subject === "string") d.subject = b.subject;
    if (typeof b.body === "string") d.body = b.body;
  });
  if (!found) return NextResponse.json({ error: "Draft not found or already sent." }, { status: 404 });
  return NextResponse.json({ draft: store.drafts.find((x) => x.id === params.id) });
});

/** DELETE /api/drafts/:id — discard an unsent draft. */
export const DELETE = guarded(async (_req, { params }) => {
  await updateStore((s) => {
    const d = s.drafts.find((x) => x.id === params.id);
    if (!d || d.status === "sent") return;
    s.drafts = s.drafts.filter((x) => x.id !== params.id);
    const j = s.jobs.find((x) => x.id === d.jobId);
    if (j && (j.status === "draft" || j.status === "queued")) j.status = "found";
  });
  return NextResponse.json({ ok: true });
});

/**
 * POST /api/drafts/:id { action }
 *   queue      approve it for the paced sender
 *   unqueue    back to draft
 *   send       send right now (still checks duplicates and the mail server)
 *   regenerate write a fresh wording
 */
export const POST = guarded(async (req, { params }) => {
  const { action } = await req.json();
  const store = await readStore();
  const d = store.drafts.find((x) => x.id === params.id);
  if (!d) return NextResponse.json({ error: "Draft not found." }, { status: 404 });
  if (d.status === "sent") return NextResponse.json({ error: "Already sent." }, { status: 400 });

  if (action === "regenerate") {
    const job = store.jobs.find((j) => j.id === d.jobId);
    if (!job) return NextResponse.json({ error: "Job no longer exists." }, { status: 404 });
    // Different wording each time: salt the id.
    const { subject, body } = buildDraft({
      profile: store.profile, settings: store.settings, job: { ...job, id: job.id + Date.now() }, to: d.to,
    });
    await updateStore((s) => {
      const x = s.drafts.find((z) => z.id === d.id);
      if (x) { x.subject = subject; x.body = body; }
    });
    return NextResponse.json({ ok: true });
  }

  if (action === "unqueue") {
    await updateStore((s) => {
      const x = s.drafts.find((z) => z.id === d.id);
      if (x) { x.status = "draft"; x.queuedAt = null; }
      const j = s.jobs.find((z) => z.id === d.jobId);
      if (j && j.status === "queued") j.status = "draft";
    });
    return NextResponse.json({ ok: true });
  }

  const idx = await appliedIndex(store);
  const dup = idx.check({ company: d.company, id: d.jobId }, d.to, d.id);
  if (dup) return NextResponse.json({ error: `Blocked: ${dup}.` }, { status: 409 });

  if (action === "queue" || action === "retry") {
    await updateStore((s) => {
      const x = s.drafts.find((z) => z.id === d.id);
      if (x) { x.status = "queued"; x.queuedAt = new Date().toISOString(); x.error = null; }
      const j = s.jobs.find((z) => z.id === d.jobId);
      if (j) j.status = "queued";
    });
    return NextResponse.json({ ok: true });
  }

  if (action === "send") {
    if (!smtpReady(store.settings.smtp)) {
      return NextResponse.json({ error: "SMTP is not set up. Open Settings first." }, { status: 400 });
    }
    if (!(await hasMx(d.to))) return NextResponse.json({ error: "That domain has no mail server." }, { status: 400 });
    try {
      const { messageId } = await sendEmail(store.settings.smtp, {
        to: d.to, subject: d.subject, body: d.body,
        attachCv: store.settings.attachCv, cvFilename: store.settings.cvFilename,
      });
      await updateStore((s) => {
        const x = s.drafts.find((z) => z.id === d.id);
        if (x) { x.status = "sent"; x.sentAt = new Date().toISOString(); x.messageId = messageId; x.error = null; }
        const j = s.jobs.find((z) => z.id === d.jobId);
        if (j) j.status = "sent";
      });
      return NextResponse.json({ ok: true });
    } catch (e) {
      return NextResponse.json({ error: e instanceof Error ? e.message : "Send failed." }, { status: 502 });
    }
  }
  return NextResponse.json({ error: "Unknown action." }, { status: 400 });
});
