import { readStore, updateStore } from "./store";
import { fetchJobsFromFeeds, enrichEmailsFromApplyPages } from "./rss";
import type { FetchResult } from "./rss";

export interface RefreshSummary extends FetchResult {
  added: number;
  enriched: number;
  refreshedAt: string;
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
  await updateStore((s) => {
    s.jobs.push(...fresh);
    s.jobs.sort((a, b) => (b.pubDate || "").localeCompare(a.pubDate || ""));
    s.lastRefreshAt = refreshedAt;
  });

  return { jobs: fresh, fetched, errors, added: fresh.length, enriched, refreshedAt };
}
