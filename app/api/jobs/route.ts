import { NextResponse } from "next/server";
import { guarded } from "@/lib/api";
import { readStore, updateStore } from "@/lib/store";
import { refreshJobs } from "@/lib/refresh";
import { evaluateJob } from "@/lib/filters";
import { countriesIn } from "@/lib/countries";
import { appliedIndex } from "@/lib/applied";
import { buildDraft } from "@/lib/draft";
import { pickFocus } from "@/lib/cvgen";
import type { Job } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/jobs?filter=ready|all|email|sent&q=&page=1&size=30
 *   "ready" = passes every filter, has a usable contact email and was never contacted.
 * GET /api/jobs?refresh=1 runs a refresh pass first.
 * GET /api/jobs?id=<id> returns one job with its full description.
 */
export const GET = guarded(async (req) => {
  const u = new URL(req.url);
  let refreshInfo: Record<string, unknown> | null = null;
  if (u.searchParams.get("refresh") === "1") {
    const r = await refreshJobs();
    refreshInfo = { added: r.added, fetched: r.fetched, errors: r.errors, refreshedAt: r.refreshedAt };
  }
  const store = await readStore();
  const idx = await appliedIndex(store);

  const one = u.searchParams.get("id");
  if (one) {
    const job = store.jobs.find((j) => j.id === one);
    if (!job) return NextResponse.json({ error: "Job not found." }, { status: 404 });
    const v = evaluateJob(job);
    const to = v.email ?? "";
    const note = buildDraft({ profile: store.profile, settings: store.settings, job, to });
    return NextResponse.json({ job, verdict: v, duplicate: v.email ? idx.check(job, v.email) : null, note, focus: pickFocus(job) });
  }

  const filter = u.searchParams.get("filter") || "ready";
  const ageParam = Number(u.searchParams.get("age") ?? 7);
  const age = [0, 1, 3, 7, 14, 30].includes(ageParam) ? ageParam : 7;
  // region: "" = remote anywhere + on-site in Pakistan (default) | "world" = everything | "remote" | a country name
  const region = u.searchParams.get("region") || "";
  const anyCountry = region !== "";
  const q = (u.searchParams.get("q") || "").toLowerCase().trim();
  const page = Math.max(1, Number(u.searchParams.get("page")) || 1);
  const size = Math.min(100, Math.max(5, Number(u.searchParams.get("size")) || 30));

  type Row = Omit<Job, "description"> & {
    snippet: string;
    verdict: ReturnType<typeof evaluateJob>;
    duplicate: string | null;
    hasDraft: boolean;
  };
  const draftJobs = new Set(store.drafts.filter((d) => d.status !== "failed").map((d) => d.jobId));
  const rows: Row[] = [];
  let ready = 0;
  let forms = 0;
  const countryCount = new Map<string, number>();
  for (const j of store.jobs) {
    const v = evaluateJob(j, age, Date.now(), anyCountry);
    const jc = countriesIn(`${j.location || ""} ${j.title}`);
    const isRem = j.remote || /remote|anywhere|worldwide|global|distributed/i.test(`${j.location || ""} ${j.title}`);
    const vAny = anyCountry ? v : evaluateJob(j, age, Date.now(), true);
    if (vAny.eligible && j.status !== "sent" && j.status !== "skipped") for (const c of jc) countryCount.set(c, (countryCount.get(c) ?? 0) + 1);
    if (region === "remote" && !isRem) continue;
    if (region && region !== "world" && region !== "remote" && !jc.includes(region)) continue;
    const open = j.status !== "sent" && j.status !== "skipped";
    const dup = v.eligible && v.email ? idx.check(j, v.email) : v.eligible ? idx.check(j, "") : null;
    const isReady = v.eligible && !!v.email && !dup && open;
    const isForm = v.eligible && !v.email && !dup && open;
    if (isReady) ready++;
    if (isForm) forms++;
    if (filter === "ready" && !isReady) continue;
    if (filter === "form" && !isForm) continue;
    if (filter === "email" && !j.emails.length) continue;
    if (filter === "sent" && j.status !== "sent") continue;
    if (q && !`${j.title} ${j.company} ${j.matchedSkills.join(" ")}`.toLowerCase().includes(q)) continue;
    const { description, ...rest } = j;
    rows.push({ ...rest, snippet: description.slice(0, 220), verdict: v, duplicate: dup, hasDraft: draftJobs.has(j.id) });
  }
  rows.sort((a, b) => b.score - a.score || (b.pubDate || "").localeCompare(a.pubDate || ""));
  return NextResponse.json({
    total: rows.length,
    ready,
    forms,
    age,
    region,
    countries: [...countryCount.entries()].sort((a, b) => b[1] - a[1]).map(([name, count]) => ({ name, count })),
    page,
    size,
    jobs: rows.slice((page - 1) * size, page * size),
    hasProfile: Boolean(store.profile),
    lastRefreshAt: store.lastRefreshAt,
    refresh: refreshInfo,
  });
});

/** PATCH /api/jobs { id, status } */
export const PATCH = guarded(async (req) => {
  const { id, status } = await req.json();
  if (!id || !["found", "skipped", "replied"].includes(status)) {
    return NextResponse.json({ error: "id and a valid status are required." }, { status: 400 });
  }
  await updateStore((s) => {
    const j = s.jobs.find((x) => x.id === id);
    if (j) j.status = status;
  });
  return NextResponse.json({ ok: true });
});
