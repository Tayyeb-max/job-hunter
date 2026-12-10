import { NextResponse } from "next/server";
import { guarded } from "@/lib/api";
import { readStore } from "@/lib/store";
import { smtpReady } from "@/lib/mailer";
import { evaluateJob } from "@/lib/filters";
import { appliedIndex } from "@/lib/applied";
import { FEED_SOURCES } from "@/lib/rss";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = guarded(async () => {
  const s = await readStore();
  const idx = await appliedIndex(s);
  let ready = 0;
  for (const j of s.jobs) {
    if (j.status === "sent" || j.status === "skipped") continue;
    const v = evaluateJob(j);
    if (v.eligible && v.email && !idx.check(j, v.email)) ready++;
  }
  const today = new Date().toDateString();
  const n = (st: string) => s.drafts.filter((d) => d.status === st).length;
  return NextResponse.json({
    hasProfile: Boolean(s.profile),
    profileName: s.profile?.name ?? null,
    skills: s.profile?.skills ?? [],
    totalJobs: s.jobs.length,
    ready,
    drafts: n("draft"),
    queued: n("queued"),
    sent: n("sent"),
    failed: n("failed"),
    sentToday: s.drafts.filter((d) => d.status === "sent" && d.sentAt && new Date(d.sentAt).toDateString() === today).length,
    perDay: s.settings.limits.perDay,
    smtpReady: smtpReady(s.settings.smtp),
    smtpUser: s.settings.smtp.user,
    lastRefreshAt: s.lastRefreshAt,
    feeds: FEED_SOURCES.map((f) => f.name),
    recent: s.drafts.filter((d) => d.status === "sent").sort((a, b) => (b.sentAt ?? "").localeCompare(a.sentAt ?? "")).slice(0, 6)
      .map((d) => ({ company: d.company, title: d.jobTitle, to: d.to, sentAt: d.sentAt })),
  });
});
