import { refreshJobs } from "./refresh";

/**
 * In-app auto-refresh: re-fetches all sources every 30 minutes while the
 * server is running (dev server / self-hosted). Guarded so it only ever
 * starts once per process. On Vercel the equivalent is the cron in
 * vercel.json, because serverless functions do not stay alive between calls.
 */
const REFRESH_INTERVAL_MS = 30 * 60 * 1000;

declare global {
  // eslint-disable-next-line no-var
  var __jobHunterSchedulerStarted: boolean | undefined;
}

export function ensureScheduler(): void {
  if (globalThis.__jobHunterSchedulerStarted) return;
  globalThis.__jobHunterSchedulerStarted = true;

  setInterval(async () => {
    try {
      const summary = await refreshJobs();
      console.log(
        `[job-hunter] auto-refresh: ${summary.added} new jobs, ${summary.errors.length} source error(s)`
      );
    } catch (err) {
      console.error("[job-hunter] auto-refresh failed:", err);
    }
  }, REFRESH_INTERVAL_MS);

  console.log("[job-hunter] auto-refresh scheduled every 30 minutes");
}
