import { NextResponse } from "next/server";
import { guarded } from "@/lib/api";
import { readStore, updateStore } from "@/lib/store";
import { buildDraft } from "@/lib/draft";
import { evaluateJob } from "@/lib/filters";
import { appliedIndex } from "@/lib/applied";
import { draftReadyJobs, newDraftId } from "@/lib/autopilot";
import { processQueue } from "@/lib/sender";
import type { Draft } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = guarded(async (req) => {
  const status = new URL(req.url).searchParams.get("status");
  const s = await readStore();
  const drafts = s.drafts
    .filter((d) => !status || d.status === status)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return NextResponse.json({ drafts, settings: { perDay: s.settings.limits.perDay, delaySec: s.settings.limits.delaySec } });
});


/**
 * POST /api/drafts
 *   { jobId, to? }                      draft one job
 *   { action:"bulk", limit?, queue? }   draft every ready job (up to limit); queue=true also queues them
 *   { action:"run" }                    try to send the next queued draft right now
 */
export const POST = guarded(async (req) => {
  const b = await req.json();
  const store = await readStore();

  if (b.action === "run") {
    return NextResponse.json({ result: await processQueue() });
  }

  if (!store.profile) return NextResponse.json({ error: "Upload a CV first." }, { status: 400 });
  const idx = await appliedIndex(store);

  if (b.action === "bulk") {
    const limit = Math.min(200, Math.max(1, Number(b.limit) || 20));
    return NextResponse.json(await draftReadyJobs({ limit, queue: !!b.queue, maxAgeDays: Number(b.age ?? 7) }));
  }

  const job = store.jobs.find((j) => j.id === b.jobId);
  if (!job) return NextResponse.json({ error: "Job not found." }, { status: 404 });
  const v = evaluateJob(job, 0);
  const to = String(b.to || v.email || "").trim();
  if (!to) return NextResponse.json({ error: "No usable contact email for this job. Add one manually." }, { status: 400 });
  const dup = idx.check(job, to);
  if (dup && !b.force) return NextResponse.json({ error: `Blocked: ${dup}.`, duplicate: true }, { status: 409 });
  const existing = store.drafts.find((d) => d.jobId === job.id && (d.status === "draft" || d.status === "queued"));
  if (existing) return NextResponse.json({ draft: existing, reused: true });

  const { subject, body } = buildDraft({ profile: store.profile, settings: store.settings, job, to });
  const draft: Draft = {
    id: newDraftId(), jobId: job.id, jobTitle: job.title, company: job.company, to,
    subject, body, status: "draft", createdAt: new Date().toISOString(), sentAt: null, queuedAt: null,
  };
  await updateStore((s) => {
    s.drafts.push(draft);
    const j = s.jobs.find((x) => x.id === job.id);
    if (j && j.status === "found") j.status = "draft";
  });
  return NextResponse.json({ draft });
});
