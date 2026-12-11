import { readStore, updateStore } from "./store";
import { fetchJobsFromFeeds, enrichEmailsFromApplyPages } from "./rss";
import type { FetchResult } from "./rss";
import { autoApply } from "./autopilot";

export interface RefreshSummary extends FetchResult {
  added: number;
  enriched: number;
  refreshedAt: string;
  queued: number;
}

/**
 * One refresh pass: fetch all sources, match against the CV, enrich contact
 * emails from apply pages, dedupe by link, persist. Shared by the manual
 * button, the in-app interval, and the Vercel cron route.
 */
export async function refreshJobs(): Promise<RefreshSummary> {
  const store = await readStore();
  const skills = store.profile?.skills ?? [];
  const { jobs, fetched, errors } = await fetchJobsFromFeeds(skills);

  const seen = new Set(store.jobs.map((j) => j.link));
  const fresh = jobs.filter((j) => !seen.has(j.link));

  // Enrichment only for new jobs worth emailing about.
  await enrichEmailsFromApplyPages(fresh);
  const enriched = fresh.filter((j) => j.emailSource === "apply-page").length;

  const refreshedAt = new Date().toISOString();
  // Sources sometimes correct a posting date (e.g. Greenhouse first_published vs updated_at).
  const latestDate = new Map(jobs.filter((j) => j.pubDate).map((j) => [j.link, j.pubDate]));
  await updateStore((s) => {
    for (const j of s.jobs) {
      const d = latestDate.get(j.link);
      if (d && d !== j.pubDate) j.pubDate = d;
    }
    s.jobs.push(...fresh);
    s.jobs.sort((a, b) => (b.pubDate || "").localeCompare(a.pubDate || ""));
    s.lastRefreshAt = refreshedAt;
  });

  // Auto-apply (if switched on in Settings) queues the new ready jobs right away.
  const queued = await autoApply().catch(() => 0);
  return { jobs: fresh, fetched, errors, added: fresh.length, enriched, refreshedAt, queued };
}
