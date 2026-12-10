"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ago, api } from "@/lib/client";

interface Stats {
  hasProfile: boolean; profileName: string | null; skills: string[]; totalJobs: number; ready: number;
  drafts: number; queued: number; sent: number; failed: number; sentToday: number; perDay: number;
  smtpReady: boolean; smtpUser: string; lastRefreshAt: string | null;
  recent: { company: string; title: string; to: string; sentAt: string }[];
}

function Stat({ label, value, hint }: { label: string; value: number | string; hint?: string }) {
  return (
    <div className="card p-5">
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-2 text-3xl font-semibold tracking-tight">{value}</p>
      {hint && <p className="sub mt-1">{hint}</p>}
    </div>
  );
}

export default function Dashboard() {
  const [s, setS] = useState<Stats | null>(null);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState("");

  const load = () => api<Stats>("/api/stats").then(setS);
  useEffect(() => { load(); }, []);

  async function refresh() {
    setBusy("refresh"); setMsg("");
    try {
      const r = await api<{ refresh: { added: number; errors: unknown[] } }>("/api/jobs?refresh=1&size=5");
      setMsg(`Refreshed: ${r.refresh.added} new jobs.`);
      await load();
    } catch (e) { setMsg(e instanceof Error ? e.message : "Failed."); }
    setBusy("");
  }

  async function bulk(queue: boolean) {
    setBusy(queue ? "queue" : "draft"); setMsg("");
    try {
      const r = await api<{ created: number; skipped: string[] }>("/api/drafts", { json: { action: "bulk", limit: 25, queue } });
      setMsg(`${r.created} ${queue ? "queued" : "drafted"}${r.skipped.length ? `, ${r.skipped.length} skipped as already applied` : ""}.`);
      await load();
    } catch (e) { setMsg(e instanceof Error ? e.message : "Failed."); }
    setBusy("");
  }

  if (!s) return <p className="sub">Loading...</p>;

  const steps = [
    { done: s.hasProfile, text: "Upload your CV", href: "/cv" },
    { done: s.smtpReady, text: "Add your SMTP details", href: "/settings" },
    { done: s.totalJobs > 0, text: "Fetch jobs", href: "/jobs" },
  ];

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="h1">{s.profileName ? `Hi ${s.profileName.split(" ")[0]}` : "Dashboard"}</h1>
          <p className="sub">Jobs refreshed {ago(s.lastRefreshAt)}. Anything already applied to is skipped automatically.</p>
        </div>
        <button className="btn-ghost" onClick={refresh} disabled={busy === "refresh"}>
          {busy === "refresh" ? "Fetching..." : "Refresh jobs"}
        </button>
      </div>

      {steps.some((x) => !x.done) && (
        <div className="card border-indigo-200 bg-indigo-50/60 p-5">
          <p className="mb-3 text-sm font-semibold text-indigo-900">Finish setup</p>
          <div className="flex flex-wrap gap-2">
            {steps.map((x) => (
              <Link key={x.text} href={x.href} className={`badge !px-3 !py-1.5 ${x.done ? "bg-emerald-100 text-emerald-700" : "bg-white text-indigo-700 ring-1 ring-indigo-200"}`}>
                {x.done ? "Done: " : ""}{x.text}
              </Link>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Ready to apply" value={s.ready} hint={`of ${s.totalJobs} jobs`} />
        <Stat label="Queued" value={s.queued} hint={`${s.drafts} drafts waiting`} />
        <Stat label="Sent today" value={`${s.sentToday}/${s.perDay}`} hint="daily cap" />
        <Stat label="Sent total" value={s.sent} hint={s.failed ? `${s.failed} failed` : undefined} />
      </div>

      <div className="card p-6">
        <h2 className="text-lg font-semibold">Apply</h2>
        <p className="sub mt-1">
          Writes a separate email for each ready job and queues it. The sender then mails one every few minutes, up to your daily cap, and never to an address or company you already contacted.
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          <button className="btn-primary" disabled={!s.hasProfile || !!busy || s.ready === 0} onClick={() => bulk(true)}>
            {busy === "queue" ? "Queuing..." : "Queue the next 25 ready jobs"}
          </button>
          <button className="btn-ghost" disabled={!s.hasProfile || !!busy || s.ready === 0} onClick={() => bulk(false)}>
            Only write drafts for review
          </button>
          <Link href="/drafts" className="btn-ghost">Open outbox</Link>
        </div>
        {!s.smtpReady && <p className="mt-3 text-sm text-amber-700">Nothing will be sent until SMTP is set up in Settings. Queued mails just wait.</p>}
        {msg && <p className="mt-3 text-sm text-slate-700">{msg}</p>}
      </div>

      <div className="card p-6">
        <h2 className="text-lg font-semibold">Recently sent</h2>
        {s.recent.length === 0 ? (
          <p className="sub mt-2">Nothing sent from here yet.</p>
        ) : (
          <ul className="mt-3 divide-y divide-slate-100">
            {s.recent.map((r, i) => (
              <li key={i} className="flex items-center justify-between gap-4 py-2.5 text-sm">
                <span className="min-w-0 truncate"><b className="font-medium">{r.company}</b> <span className="text-slate-500">{r.title}</span></span>
                <span className="shrink-0 text-slate-400">{ago(r.sentAt)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
