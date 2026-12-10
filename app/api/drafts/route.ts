import { NextResponse } from "next/server";
import { guarded } from "@/lib/api";
import { readStore, updateStore } from "@/lib/store";
import { buildDraft } from "@/lib/draft";
import { evaluateJob } from "@/lib/filters";
import { appliedIndex, coreName } from "@/lib/applied";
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

let seq = 0;
const newId = () => `d-${Date.now().toString(36)}-${(seq++).toString(36)}`;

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
    const created: Draft[] = [];
    const skipped: string[] = [];
    const batchDomains = new Set<string>();
    const batchCompanies = new Set<string>();
    const haveDraft = new Set(store.drafts.filter((d) => d.status !== "failed").map((d) => d.jobId));
    const ranked = [...store.jobs].sort((a, c) => c.score - a.score);
    for (const job of ranked) {
      if (created.length >= limit) break;
      if (haveDraft.has(job.id) || job.status === "sent" || job.status === "skipped") continue;
      const v = evaluateJob(job);
      if (!v.eligible || !v.email) continue;
      const dup = idx.check(job, v.email);
      if (dup) {
        skipped.push(`${job.company}: ${dup}`);
        continue;
      }
      // One mail per company per batch.
      const dom = v.email.split("@")[1];
      const core = coreName(job.company);
      if (batchDomains.has(dom) || (core.length >= 4 && batchCompanies.has(core))) continue;
      batchDomains.add(dom);
      batchCompanies.add(core);
      const { subject, body } = buildDraft({ profile: store.profile, settings: store.settings, job, to: v.email });
      const now = new Date().toISOString();
      created.push({
        id: newId(), jobId: job.id, jobTitle: job.title, company: job.company, to: v.email,
        subject, body, status: b.queue ? "queued" : "draft", createdAt: now, sentAt: null,
        queuedAt: b.queue ? now : null,
      });
    }
    await updateStore((s) => {
      s.drafts.push(...created);
      for (const d of created) {
        const j = s.jobs.find((x) => x.id === d.jobId);
        if (j) j.status = d.status === "queued" ? "queued" : "draft";
      }
    });
    return NextResponse.json({ created: created.length, skipped: skipped.slice(0, 20) });
  }

  const job = store.jobs.find((j) => j.id === b.jobId);
  if (!job) return NextResponse.json({ error: "Job not found." }, { status: 404 });
  const v = evaluateJob(job);
  const to = String(b.to || v.email || "").trim();
  if (!to) return NextResponse.json({ error: "No usable contact email for this job. Add one manually." }, { status: 400 });
  const dup = idx.check(job, to);
  if (dup && !b.force) return NextResponse.json({ error: `Blocked: ${dup}.`, duplicate: true }, { status: 409 });
  const existing = store.drafts.find((d) => d.jobId === job.id && (d.status === "draft" || d.status === "queued"));
  if (existing) return NextResponse.json({ draft: existing, reused: true });

  const { subject, body } = buildDraft({ profile: store.profile, settings: store.settings, job, to });
  const draft: Draft = {
    id: newId(), jobId: job.id, jobTitle: job.title, company: job.company, to,
    subject, body, status: "draft", createdAt: new Date().toISOString(), sentAt: null, queuedAt: null,
  };
  await updateStore((s) => {
    s.drafts.push(draft);
    const j = s.jobs.find((x) => x.id === job.id);
    if (j && j.status === "found") j.status = "draft";
  });
  return NextResponse.json({ draft });
});
