"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

interface Job {
  id: string;
  title: string;
  company: string;
  link: string;
  pubDate: string;
  source: string;
  description: string;
  emails: string[];
  emailSource: "posting" | "apply-page" | "none";
  location: string;
  remote: boolean;
  salary: string;
  score: number;
  matchedSkills: string[];
  status: string;
}

interface LinkedInSearch {
  label: string;
  url: string;
}

export default function JobsPage() {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [notice, setNotice] = useState("");
  const [minScore, setMinScore] = useState(0);
  const [onlyWithEmail, setOnlyWithEmail] = useState(false);
  const [query, setQuery] = useState("");
  const [hasProfile, setHasProfile] = useState(false);
  const [linkedin, setLinkedin] = useState<LinkedInSearch[]>([]);
  const [lastRefreshAt, setLastRefreshAt] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const [jobsRes, liRes] = await Promise.all([
      fetch("/api/jobs"),
      fetch("/api/linkedin"),
    ]);
    const data = await jobsRes.json();
    const li = await liRes.json();
    setJobs(data.jobs ?? []);
    setHasProfile(Boolean(data.hasProfile));
    setLastRefreshAt(data.lastRefreshAt ?? null);
    setLinkedin(li.searches ?? []);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function refresh() {
    setRefreshing(true);
    setNotice("");
    const res = await fetch("/api/jobs?refresh=1");
    const data = await res.json();
    setJobs(data.jobs ?? []);
    setLastRefreshAt(data.refreshedAt ?? null);
    setNotice(
      `Fetched ${data.fetched ?? 0} items from all sources. ${data.added ?? 0} new jobs added` +
        (data.enriched ? `, ${data.enriched} contact email(s) found on apply pages` : "") +
        (data.errors?.length ? `. ${data.errors.length} source(s) failed.` : ".")
    );
    setRefreshing(false);
  }

  async function createDraft(job: Job) {
    const res = await fetch("/api/drafts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jobId: job.id }),
    });
    const data = await res.json();
    if (!res.ok) {
      setNotice(`⚠️ ${data.error ?? "Could not create draft."}`);
      return;
    }
    setNotice(`✅ Draft created for ${job.company} — review it on the Drafts page.`);
    setJobs((js) => js.map((j) => (j.id === job.id ? { ...j, status: "draft" } : j)));
  }

  async function skip(job: Job) {
    await fetch("/api/jobs", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: job.id, status: "skipped" }),
    });
    setJobs((js) => js.map((j) => (j.id === job.id ? { ...j, status: "skipped" } : j)));
  }

  const filtered = useMemo(() => {
    return jobs.filter((j) => {
      if (j.status === "skipped") return false;
      if (j.score < minScore) return false;
      if (onlyWithEmail && j.emails.length === 0) return false;
      if (query) {
        const q = query.toLowerCase();
        if (!`${j.title} ${j.company} ${j.description}`.toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [jobs, minScore, onlyWithEmail, query]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Matched jobs</h1>
          <p className="text-slate-500">
            Jobs from free RSS feeds, scored against your CV skills. Highest match first.
          </p>
        </div>
        <button
          onClick={refresh}
          disabled={refreshing}
          className="rounded bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
        >
          {refreshing ? "Fetching feeds…" : "↻ Refresh from RSS"}
        </button>
      </div>

      {!hasProfile && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm">
          No CV uploaded yet — jobs are shown unscored.{" "}
          <a href="/cv" className="font-semibold underline">Upload your CV</a> to enable matching.
        </div>
      )}

      {lastRefreshAt && (
        <p className="text-xs text-slate-400">
          Last auto/manual refresh: {new Date(lastRefreshAt).toLocaleString()} · auto-refreshes every 30 min while the server runs, plus hourly on Vercel.
        </p>
      )}

      {/* LinkedIn — manual links, no scraping (LinkedIn blocks automation). */}
      <div className="rounded-xl border border-blue-200 bg-blue-50 p-4 shadow-sm">
        <h2 className="font-semibold">🔗 LinkedIn — check manually</h2>
        <p className="mt-1 text-sm text-slate-600">
          LinkedIn has no public RSS feed and blocks automated access, so these searches open in
          LinkedIn (logged in) and you apply there by hand. Built from your CV keywords.
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          {linkedin.map((s) => (
            <a
              key={s.url}
              href={s.url}
              target="_blank"
              rel="noreferrer"
              className="rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-blue-700 ring-1 ring-blue-200 hover:bg-blue-100"
            >
              {s.label} ↗
            </a>
          ))}
        </div>
      </div>

      {notice && (
        <div className="rounded-xl border bg-white p-3 text-sm shadow-sm">{notice}</div>
      )}

      <div className="flex flex-wrap items-center gap-3 rounded-xl border bg-white p-3 shadow-sm">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search title, company, keywords…"
          className="min-w-56 flex-1 rounded border px-3 py-2 text-sm"
        />
        <label className="flex items-center gap-2 text-sm">
          Min match
          <select value={minScore} onChange={(e) => setMinScore(Number(e.target.value))} className="rounded border px-2 py-1.5">
            <option value={0}>Any</option>
            <option value={20}>20%+</option>
            <option value={40}>40%+</option>
            <option value={60}>60%+</option>
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={onlyWithEmail} onChange={(e) => setOnlyWithEmail(e.target.checked)} />
          Only with contact email
        </label>
      </div>

      {loading ? (
        <p className="text-slate-500">Loading…</p>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border bg-white p-6 text-center text-slate-500 shadow-sm">
          No jobs match these filters yet. Press “Refresh from RSS” to fetch the latest feeds.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((job) => (
            <article key={job.id} className="rounded-xl border bg-white p-4 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <a href={job.link} target="_blank" rel="noreferrer" className="text-lg font-semibold hover:underline">
                    {job.title}
                  </a>
                  <p className="text-sm text-slate-500">
                    {job.company} · {job.source}
                    {job.location ? ` · ${job.location}` : ""}
                    {job.remote ? " · 🌍 Remote" : ""}
                    {job.salary ? ` · 💰 ${job.salary}` : ""}
                    {job.pubDate ? ` · ${new Date(job.pubDate).toLocaleDateString()}` : ""}
                  </p>
                </div>
                <span
                  className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                    job.score >= 40 ? "bg-green-100 text-green-800" : job.score >= 20 ? "bg-amber-100 text-amber-800" : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {job.score}% match
                </span>
              </div>

              <p className="mt-2 line-clamp-3 text-sm text-slate-600">{job.description}</p>

              {job.matchedSkills.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1">
                  {job.matchedSkills.map((s) => (
                    <span key={s} className="rounded-full bg-slate-100 px-2 py-0.5 text-xs">{s}</span>
                  ))}
                </div>
              )}

              <p className="mt-2 text-sm">
                {job.emails.length > 0 ? (
                  <>📧 Contact: <span className="font-mono text-xs">{job.emails.join(", ")}</span>{" "}
                    <span className="text-xs text-slate-400">
                      (found {job.emailSource === "apply-page" ? "on the apply page" : "in the posting"})
                    </span></>
                ) : (
                  <span className="text-slate-400">No contact email found — apply via the job link.</span>
                )}
              </p>

              <div className="mt-3 flex flex-wrap gap-2">
                <span className="rounded-full bg-slate-100 px-2 py-1 text-xs uppercase tracking-wide text-slate-500">
                  {job.status}
                </span>
                {job.status === "found" && (
                  <>
                    <button
                      onClick={() => createDraft(job)}
                      disabled={job.emails.length === 0}
                      title={job.emails.length === 0 ? "No email found — apply via the link instead" : "Create an application email draft"}
                      className="rounded bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40"
                    >
                      ✉️ Create email draft
                    </button>
                    <button onClick={() => skip(job)} className="rounded border px-3 py-1.5 text-xs font-semibold">
                      Skip
                    </button>
                  </>
                )}
                <a href={job.link} target="_blank" rel="noreferrer" className="rounded border px-3 py-1.5 text-xs font-semibold">
                  View posting ↗
                </a>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
