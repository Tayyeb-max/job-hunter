import { NextResponse } from "next/server";
import { refreshJobs } from "@/lib/refresh";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/cron/refresh — the endpoint Vercel Cron calls every hour
 * (see vercel.json). Runs the same deduped refresh as the manual button.
 *
 * Optional protection: set CRON_SECRET in env and call with
 *   Authorization: Bearer <CRON_SECRET>
 * or ?secret=<CRON_SECRET>. If CRON_SECRET is unset, the route is open
 * (Vercel Cron itself is the only caller in that case).
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret) {
    const url = new URL(req.url);
    const auth = req.headers.get("authorization") ?? "";
    const provided = url.searchParams.get("secret") ?? auth.replace(/^Bearer\s+/i, "");
    if (provided !== secret) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }
  }

  try {
    const summary = await refreshJobs();
    return NextResponse.json({
      ok: true,
      added: summary.added,
      fetched: summary.fetched,
      enriched: summary.enriched,
      errors: summary.errors,
      refreshedAt: summary.refreshedAt,
    });
  } catch (err) {
    console.error("[job-hunter] cron refresh failed:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Refresh failed." },
      { status: 500 }
    );
  }
}
