"use client";

import { useCallback, useEffect, useState } from "react";
import { ago, api } from "@/lib/client";

interface D {
  id: string; jobTitle: string; company: string; to: string; subject: string; body: string;
  status: "draft" | "queued" | "sent" | "failed"; createdAt: string; sentAt: string | null; error?: string | null;
}

const TABS: { id: string; label: string }[] = [
  { id: "draft", label: "Drafts" },
  { id: "queued", label: "Queued" },
  { id: "sent", label: "Sent" },
  { id: "failed", label: "Failed" },
];

export default function Outbox() {
  const [tab, setTab] = useState("draft");
  const [all, setAll] = useState<D[]>([]);
  const [meta, setMeta] = useState({ perDay: 0, delaySec: 0 });
  const [open, setOpen] = useState<string | null>(null);
  const [edit, setEdit] = useState<Record<string, Partial<D>>>({});
  const [note, setNote] = useState("");

  const load = useCallback(async () => {
    const r = await api<{ drafts: D[]; settings: { perDay: number; delaySec: number } }>("/api/drafts");
    setAll(r.drafts);
    setMeta(r.settings);
  }, []);
  useEffect(() => { load(); const t = setInterval(load, 15000); return () => clearInterval(t); }, [load]);

  const counts = (id: string) => all.filter((d) => d.status === id).length;
  const list = all.filter((d) => d.status === tab);

  async function act(d: D, action: string) {
    setNote("");
    try {
      const patch = edit[d.id];
      if (patch && Object.keys(patch).length) await api(`/api/drafts/${d.id}`, { method: "PATCH", json: patch });
      await api(`/api/drafts/${d.id}`, { json: { action } });
      setNote(action === "send" ? `Sent to ${d.to}.` : action === "queue" ? "Queued." : "Done.");
      setEdit((e) => { const n = { ...e }; delete n[d.id]; return n; });
      await load();
    } catch (e) { setNote(e instanceof Error ? e.message : "Failed."); }
  }

  async function remove(d: D) {
    await api(`/api/drafts/${d.id}`, { method: "DELETE" });
    load();
  }

  async function runNow() {
    try {
      const r = await api<{ result: string }>("/api/drafts", { json: { action: "run" } });
      setNote(`Sender: ${r.result}`);
      load();
    } catch (e) { setNote(e instanceof Error ? e.message : "Failed."); }
  }

  async function queueAll() {
    const ds = all.filter((d) => d.status === "draft");
    let ok = 0, blocked = 0;
    for (const d of ds) {
      try { await api(`/api/drafts/${d.id}`, { json: { action: "queue" } }); ok++; } catch { blocked++; }
    }
    setNote(`${ok} queued${blocked ? `, ${blocked} blocked as duplicates` : ""}.`);
    load();
  }

  const val = (d: D, k: "to" | "subject" | "body") => (edit[d.id]?.[k] as string | undefined) ?? d[k];
  const set = (d: D, k: "to" | "subject" | "body", v: string) => setEdit((e) => ({ ...e, [d.id]: { ...e[d.id], [k]: v } }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="h1">Outbox</h1>
          <p className="sub">Queued mails go out one at a time, every {meta.delaySec}s, max {meta.perDay} a day.</p>
        </div>
        <div className="flex gap-2">
          {tab === "draft" && counts("draft") > 0 && <button className="btn-primary" onClick={queueAll}>Queue all drafts</button>}
          <button className="btn-ghost" onClick={runNow}>Send next now</button>
        </div>
      </div>
      {note && <p className="rounded-lg bg-slate-100 px-3 py-2 text-sm text-slate-700">{note}</p>}

      <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1">
        {TABS.map((t) => (
          <button key={t.id} onClick={() => setTab(t.id)}
            className={`rounded-md px-3 py-1.5 text-sm font-medium ${tab === t.id ? "bg-indigo-600 text-white" : "text-slate-600 hover:bg-slate-100"}`}>
            {t.label} <span className="opacity-70">{counts(t.id)}</span>
          </button>
        ))}
      </div>

      <ul className="space-y-3">
        {list.map((d) => (
          <li key={d.id} className="card p-5">
            <button className="flex w-full items-start justify-between gap-3 text-left" onClick={() => setOpen(open === d.id ? null : d.id)}>
              <div className="min-w-0">
                <p className="truncate font-semibold">{d.company}</p>
                <p className="sub truncate">{d.jobTitle} · to {d.to}</p>
              </div>
              <span className="shrink-0 text-xs text-slate-400">{d.sentAt ? `sent ${ago(d.sentAt)}` : ago(d.createdAt)}</span>
            </button>
            {d.error && <p className="mt-2 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{d.error}</p>}
            {open === d.id && (
              <div className="mt-4 space-y-3">
                {d.status === "sent" ? (
                  <>
                    <p className="text-sm font-medium">{d.subject}</p>
                    <pre className="whitespace-pre-wrap rounded-lg bg-slate-50 p-4 font-sans text-sm leading-relaxed">{d.body}</pre>
                  </>
                ) : (
                  <>
                    <div><label className="label">To</label><input className="input" value={val(d, "to")} onChange={(e) => set(d, "to", e.target.value)} /></div>
                    <div><label className="label">Subject</label><input className="input" value={val(d, "subject")} onChange={(e) => set(d, "subject", e.target.value)} /></div>
                    <div><label className="label">Message</label><textarea className="input min-h-[220px] font-sans leading-relaxed" value={val(d, "body")} onChange={(e) => set(d, "body", e.target.value)} /></div>
                    <p className="sub">CV is attached automatically (see Settings).</p>
                    <div className="flex flex-wrap gap-2">
                      {d.status === "draft" && <button className="btn-primary" onClick={() => act(d, "queue")}>Approve and queue</button>}
                      {d.status === "queued" && <button className="btn-ghost" onClick={() => act(d, "unqueue")}>Back to draft</button>}
                      {d.status === "failed" && <button className="btn-primary" onClick={() => act(d, "retry")}>Retry</button>}
                      {d.status !== "failed" && <button className="btn-ghost" onClick={() => act(d, "send")}>Send now</button>}
                      <button className="btn-ghost" onClick={() => act(d, "regenerate")}>Rewrite</button>
                      <button className="btn-danger" onClick={() => remove(d)}>Delete</button>
                    </div>
                  </>
                )}
              </div>
            )}
          </li>
        ))}
        {list.length === 0 && <li className="card p-8 text-center sub">Nothing in {TABS.find((t) => t.id === tab)?.label.toLowerCase()}.</li>}
      </ul>
    </div>
  );
}
