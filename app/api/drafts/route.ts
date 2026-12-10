import { NextResponse } from "next/server";
import { readStore, updateStore } from "@/lib/store";
import { buildDraft } from "@/lib/draft";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/drafts — list all drafts. */
export async function GET() {
  const store = await readStore();
  return NextResponse.json({ drafts: store.drafts });
}

/**
 * POST /api/drafts — create a draft for a job.
 * Body: { jobId, to? } — "to" defaults to the first scraped email on the job.
 * Nothing is sent here; the draft waits for approval on the Drafts page.
 */
export async function POST(req: Request) {
  try {
    const { jobId, to } = await req.json();
    const store = await readStore();
    const job = store.jobs.find((j) => j.id === jobId);
    if (!job) {
      return NextResponse.json({ error: "Job not found." }, { status: 404 });
    }
    if (!store.profile) {
      return NextResponse.json(
        { error: "Upload a CV first so drafts can use your details." },
        { status: 400 }
      );
    }
    const recipient = (to as string | undefined) ?? job.emails[0];
    if (!recipient) {
      return NextResponse.json(
        { error: "No contact email was found for this job. Add one manually." },
        { status: 400 }
      );
    }

    const existing = store.drafts.find(
      (d) => d.jobId === jobId && d.status === "draft"
    );
    if (existing) {
      return NextResponse.json({ draft: existing, reused: true });
    }

    const { subject, body } = buildDraft(store.profile, job);
    const draft = {
      id: `draft-${Date.now()}`,
      jobId: job.id,
      jobTitle: job.title,
      company: job.company,
      to: recipient,
      subject,
      body,
      status: "draft" as const,
      createdAt: new Date().toISOString(),
      sentAt: null,
    };

    await updateStore((s) => {
      s.drafts.push(draft);
      const j = s.jobs.find((x) => x.id === jobId);
      if (j && j.status === "found") j.status = "draft";
    });

    return NextResponse.json({ draft });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create draft." },
      { status: 500 }
    );
  }
}
