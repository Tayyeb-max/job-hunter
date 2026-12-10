import { NextResponse } from "next/server";
import { readStore } from "@/lib/store";
import { mailerConfigured } from "@/lib/mailer";
import { FEED_SOURCES } from "@/lib/rss";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/stats — dashboard numbers. */
export async function GET() {
  const store = await readStore();
  const byStatus = (status: string) => store.jobs.filter((j) => j.status === status).length;
  return NextResponse.json({
    hasProfile: Boolean(store.profile),
    profileName: store.profile?.name ?? null,
    skills: store.profile?.skills ?? [],
    totalJobs: store.jobs.length,
    found: byStatus("found"),
    drafts: store.drafts.filter((d) => d.status === "draft").length,
    sent: store.drafts.filter((d) => d.status === "sent").length,
    replied: byStatus("replied"),
    withEmail: store.jobs.filter((j) => j.emails.length > 0).length,
    mailerConfigured: mailerConfigured(),
    lastRefreshAt: store.lastRefreshAt,
    feeds: FEED_SOURCES.map((f) => ({ name: f.name, url: f.url })),
    lastUpdated: store.profile?.updatedAt ?? null,
  });
}
