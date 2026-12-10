import { NextResponse } from "next/server";
import { refreshJobs } from "@/lib/refresh";
import { currentUser } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/cron/refresh — external cron hook. Needs CRON_SECRET
 * (Authorization: Bearer <secret> or ?secret=) or a signed-in session.
 * The server also refreshes itself every 30 minutes, so this is optional.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const url = new URL(req.url);
  const provided = url.searchParams.get("secret") ?? (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  const okSecret = Boolean(secret) && provided === secret;
  if (!okSecret && !(await currentUser())) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }
  try {
    const r = await refreshJobs();
    return NextResponse.json({ ok: true, added: r.added, fetched: r.fetched, errors: r.errors, refreshedAt: r.refreshedAt });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Refresh failed." }, { status: 500 });
  }
}
