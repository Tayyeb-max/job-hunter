"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ago, api } from "@/lib/client";

interface Row {
  id: string; title: string; company: string; link: string; pubDate: string; source: string;
  snippet: string; location: string; remote: boolean; salary: string; score: number; matchedSkills: string[];
  status: string; emails: string[]; duplicate: string | null; hasDraft: boolean;
  verdict: { eligible: boolean; reasons: string[]; warns: string[]; email: string | null; channel?: "email" | "form" };
}
interface Resp { countries?: { name: string; count: number }[]; total: number; ready: number; forms?: number; jobs: Row[]; page: number; size: number; lastRefreshAt: string | null; hasProfile: boolean }

const TABS = [
  { id: "ready", label: "Ready" },
  { id: "form", label: "Apply on site" },
  { id: "email", label: "Has email" },
  { id: "all", label: "All" },
  { id: "sent", label: "Sent" },
];

const AGES = [
  { id: 1, label: "24 hours" },
  { id: 7, label: "Week" },
  { id: 30, label: "Month" },
  { id: 0, label: "Any time" },
];

export default function Jobs() {
  const [filter, setFilter] = useState("ready");
  const [q, setQ] = useState("");
  const [age, setAge] = useState(7);
  const [region, setRegion] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Resp | null>(null);
  const [loading, setLoading] = useState(true);
  const [note, setNote] = useState("");

  const reqId = useRef(0);
  const load = useCallback(async () => {
    setLoading(true);
    const mine = ++reqId.current;
    try {
      const r = await api<Resp>(`/api/jobs?filter=${filter}&age=${age}&region=${encodeURIComponent(region)}&q=${encodeURIComponent(q)}&page=${page}&size=25`);
      if (mine === reqId.current) { setData(r); setNote(""); } // ignore answers to older clicks
    } finally { if (mine === reqId.current) setLoading(false); }
  }, [filter, age, region, q, page]);

  useEffect(() => { const t = setTimeout(load, q ? 250 : 0); return () => clearTimeout(t); }, [load, q]);
  // Pick up jobs the server found in the background without a manual reload.
  useEffect(() => {
    const t = setInterval(() => { if (!document.hidden) load(); }, 60_000);
    return () => clearInterval(t);
  }, [load]);

  async function refresh() {
    setNote("Fetching from all sources...");
    try {
      const r = await api<{ refresh: { added: number; errors: unknown[] } }>("/api/jobs?refresh=1&size=5");
      setNote(`${r.refresh.added} new jobs${r.refresh.errors.length ? `, ${r.refresh.errors.length} source errors` : ""}.`);
      load();
    } catch (e) { setNote(e instanceof Error ? e.message : "Failed."); }
  }

  async function draft(j: Row) {
    setNote("");
    try {
      await api("/api/drafts", { json: { jobId: j.id } });
      setNote(`Draft written for ${j.company}. Review it in the outbox.`);
      load();
    } catch (e) { setNote(e instanceof Error ? e.message : "Failed."); }
  }

  async function skip(j: Row) {
    await api("/api/jobs", { method: "PATCH", json: { id: j.id, status: "skipped" } });
    load();
  }

  const pages = data ? Math.max(1, Math.ceil(data.total / data.size)) : 1;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="h1">Jobs</h1>
          <p className="sub">{data ? `${data.ready} to email · ${data.forms ?? 0} to apply on site · updated ${ago(data.lastRefreshAt)}` : " "}</p>
        </div>
        <button className="btn-ghost" onClick={refresh}>Refresh now</button>
      </div>
      {note && <p className="rounded-lg bg-slate-100 px-3 py-2 text-sm text-slate-700">{note}</p>}

      <div className="flex flex-wrap items-center gap-3">
        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1">
          {TABS.map((t) => (
            <button key={t.id} onClick={() => { setFilter(t.id); setPage(1); }}
              className={`rounded-md px-3 py-1.5 text-sm font-medium ${filter === t.id ? "bg-indigo-600 text-white" : "text-slate-600 hover:bg-slate-100"}`}>
              {t.label}
            </button>
          ))}
        </div>
        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1" title="Posted within">
          {AGES.map((a) => (
            <button key={a.id} onClick={() => { setAge(a.id); setPage(1); }}
              className={`rounded-md px-3 py-1.5 text-sm font-medium ${age === a.id ? "bg-slate-800 text-white" : "text-slate-600 hover:bg-slate-100"}`}>
              {a.label}
            </button>
          ))}
        </div>
        <select className="input max-w-[15rem]" value={region} onChange={(e) => { setRegion(e.target.value); setPage(1); }} title="Where should the job be?">
          <option value="">Remote anywhere + Pakistan</option>
          <option value="world">Whole world (any country)</option>
          <option value="remote">Remote only</option>
          <optgroup label="A specific country">
            {(data?.countries ?? []).map((c) => <option key={c.name} value={c.name}>{c.name} ({c.count})</option>)}
          </optgroup>
        </select>
        <input className="input max-w-xs" placeholder="Search title, company, skill" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
      </div>

      {loading && !data ? <p className="sub">Loading...</p> : (
        <ul className="space-y-3">
          {data?.jobs.map((j) => (
            <li key={j.id} className="card p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <a href={j.link} target="_blank" rel="noreferrer" className="text-base font-semibold hover:text-indigo-700">{j.title}</a>
                  <p className="sub">{j.company} · {j.source}{j.pubDate ? ` · ${ago(j.pubDate)}` : ""}{j.salary ? ` · ${j.salary}` : ""}</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="badge bg-indigo-50 text-indigo-700">{j.score}% match</span>
                  {j.remote && <span className="badge bg-emerald-50 text-emerald-700">Remote</span>}
                  {j.status === "sent" && <span className="badge bg-slate-900 text-white">Sent</span>}
                </div>
              </div>
              <p className="mt-2 line-clamp-2 text-sm text-slate-600">{j.snippet}</p>
              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                {j.matchedSkills.slice(0, 6).map((s) => <span key={s} className="badge bg-slate-100 text-slate-600">{s}</span>)}
                {j.verdict.email && <span className="badge bg-sky-50 text-sky-700">{j.verdict.email}</span>}
                {j.verdict.warns.map((w) => <span key={w} className="badge bg-amber-50 text-amber-700">{w}</span>)}
                {j.duplicate && <span className="badge bg-rose-50 text-rose-700">{j.duplicate}</span>}
                {!j.verdict.eligible && j.verdict.reasons.map((r) => <span key={r} className="badge bg-slate-100 text-slate-500">{r}</span>)}
              </div>
              {j.status !== "sent" && (
                <div className="mt-4 flex gap-2">
                  <button className="btn-primary !py-1.5" disabled={!j.verdict.email || j.hasDraft} onClick={() => draft(j)}>
                    {j.hasDraft ? "Draft exists" : "Write email"}
                  </button>
                  <a href={j.link} target="_blank" rel="noreferrer" className={j.verdict.email ? "btn-ghost !py-1.5" : "btn-primary !py-1.5"}>{j.verdict.email ? "Open posting" : "Apply on site"}</a>
                  <a href={`/api/cv/tailor?jobId=${encodeURIComponent(j.id)}`} target="_blank" rel="noreferrer" className="btn-ghost !py-1.5">Tailored CV</a>
                  <button className="btn-ghost !py-1.5" onClick={() => skip(j)}>Skip</button>
                </div>
              )}
            </li>
          ))}
          {data?.jobs.length === 0 && <li className="card p-8 text-center sub">Nothing here. Try another tab or refresh.</li>}
        </ul>
      )}

      {data && data.total > data.size && (
        <div className="flex items-center justify-between">
          <button className="btn-ghost" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
          <span className="sub">Page {page} of {pages} · {data.total} jobs</span>
          <button className="btn-ghost" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</button>
        </div>
      )}
    </div>
  );
}
