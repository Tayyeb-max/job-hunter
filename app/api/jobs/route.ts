import { NextResponse } from "next/server";
import { readStore, updateStore } from "@/lib/store";
import { refreshJobs } from "@/lib/refresh";
import { ensureScheduler } from "@/lib/scheduler";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Start the 30-minute in-app auto-refresh on first use.
ensureScheduler();

/**
 * GET /api/jobs — list stored matched jobs.
 * GET /api/jobs?refresh=1 — run a refresh pass first (all sources, deduped
 * by link), then return the list.
 */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const refresh = searchParams.get("refresh") === "1";

  if (refresh) {
    const summary = await refreshJobs();
    const store = await readStore();
    return NextResponse.json({
      jobs: store.jobs,
      fetched: summary.fetched,
      added: summary.added,
      enriched: summary.enriched,
      errors: summary.errors,
      refreshedAt: summary.refreshedAt,
      hasProfile: Boolean(store.profile),
    });
  }

  const store = await readStore();
  return NextResponse.json({
    jobs: store.jobs,
    hasProfile: Boolean(store.profile),
    lastRefreshAt: store.lastRefreshAt,
  });
}

/** PATCH /api/jobs — update a job's status (found/draft/sent/replied/skipped). */
export async function PATCH(req: Request) {
  try {
    const { id, status } = await req.json();
    if (!id || !status) {
      return NextResponse.json({ error: "id and status are required." }, { status: 400 });
    }
    const store = await updateStore((s) => {
      const job = s.jobs.find((j) => j.id === id);
      if (job) job.status = status;
    });
    return NextResponse.json({ job: store.jobs.find((j) => j.id === id) ?? null });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update job." },
      { status: 500 }
    );
  }
}
