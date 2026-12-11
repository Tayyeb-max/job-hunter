import { readStore, updateStore } from "./store";
import { buildDraft } from "./draft";
import { evaluateJob } from "./filters";
import { appliedIndex, coreName } from "./applied";
import type { Draft } from "./types";

let seq = 0;
export const newDraftId = () => `d-${Date.now().toString(36)}-${(seq++).toString(36)}`;

/**
 * Write a draft for every job that is ready to email (passes the filters inside the
 * age window, has a usable hiring address, was never contacted), one per company.
 * queue=true puts them straight into the send queue; the sender then mails them one
 * at a time with the configured delay and daily cap.
 */
export async function draftReadyJobs(opts: { limit: number; queue: boolean; maxAgeDays: number; cleanOnly?: boolean }) {
  const store = await readStore();
  if (!store.profile) return { created: 0, skipped: ["Upload a CV first."] };
  const idx = await appliedIndex(store);
  const created: Draft[] = [];
  const skipped: string[] = [];
  const batchDomains = new Set<string>();
  const batchCompanies = new Set<string>();
  const haveDraft = new Set(store.drafts.filter((d) => d.status !== "failed").map((d) => d.jobId));
  const ranked = [...store.jobs].sort((a, c) => c.score - a.score);
  for (const job of ranked) {
    if (created.length >= opts.limit) break;
    if (haveDraft.has(job.id) || job.status === "sent" || job.status === "skipped") continue;
    const v = evaluateJob(job, opts.maxAgeDays);
    if (!v.eligible || !v.email) continue;
    if (opts.cleanOnly && v.warns.length) continue; // auto mode: skip senior / 5+ years / AWS-required roles
    const dup = idx.check(job, v.email);
    if (dup) {
      skipped.push(`${job.company}: ${dup}`);
      continue;
    }
    const dom = v.email.split("@")[1];
    const core = coreName(job.company);
    if (batchDomains.has(dom) || (core.length >= 4 && batchCompanies.has(core))) continue;
    batchDomains.add(dom);
    batchCompanies.add(core);
    const { subject, body } = buildDraft({ profile: store.profile, settings: store.settings, job, to: v.email });
    const now = new Date().toISOString();
    created.push({
      id: newDraftId(), jobId: job.id, jobTitle: job.title, company: job.company, to: v.email,
      subject, body, status: opts.queue ? "queued" : "draft", createdAt: now, sentAt: null,
      queuedAt: opts.queue ? now : null,
    });
  }
  if (created.length) {
    await updateStore((s) => {
      s.drafts.push(...created);
      for (const d of created) {
        const j = s.jobs.find((x) => x.id === d.jobId);
        if (j) j.status = d.status === "queued" ? "queued" : "draft";
      }
    });
  }
  return { created: created.length, skipped };
}

/** Called after every refresh: when Auto-apply is on, queue new ready jobs (up to today's cap). */
export async function autoApply(): Promise<number> {
  const store = await readStore();
  const s = store.settings;
  if (!s.autoApply) return 0;
  const today = new Date().toDateString();
  const usedToday = store.drafts.filter(
    (d) => d.status === "queued" || (d.status === "sent" && d.sentAt && new Date(d.sentAt).toDateString() === today)
  ).length;
  const room = Math.max(0, s.limits.perDay - usedToday);
  if (!room) return 0;
  const r = await draftReadyJobs({ limit: room, queue: true, maxAgeDays: s.autoMaxAgeDays || 3, cleanOnly: true });
  if (r.created) console.log(`[job-hunter] auto-apply queued ${r.created}`);
  return r.created;
}
