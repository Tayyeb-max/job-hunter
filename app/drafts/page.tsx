"use client";

import { useEffect, useState } from "react";

interface Draft {
  id: string;
  jobId: string;
  jobTitle: string;
  company: string;
  to: string;
  subject: string;
  body: string;
  status: "draft" | "sent";
  createdAt: string;
  sentAt: string | null;
}

export default function DraftsPage() {
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");
  const [editing, setEditing] = useState<Record<string, Partial<Draft>>>({});
  const [sending, setSending] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/drafts")
      .then((r) => r.json())
      .then((d) => {
        setDrafts(d.drafts ?? []);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  function edit(id: string, patch: Partial<Draft>) {
    setEditing((e) => ({ ...e, [id]: { ...(e[id] ?? {}), ...patch } }));
  }

  async function save(id: string) {
    const patch = editing[id];
    if (!patch) return;
    const res = await fetch(`/api/drafts/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    const data = await res.json();
    if (!res.ok) {
      setNotice(`⚠️ ${data.error ?? "Could not save."}`);
      return;
    }
    setDrafts((ds) => ds.map((d) => (d.id === id ? data.draft : d)));
    setEditing((e) => {
      const next = { ...e };
      delete next[id];
      return next;
    });
    setNotice("✅ Draft saved.");
  }

  async function send(id: string) {
    if (!window.confirm("Send this email now? Your CV will be attached. This cannot be undone.")) return;
    // Save any unsaved edits first.
    if (editing[id]) await save(id);
    setSending(id);
    const res = await fetch(`/api/drafts/${id}`, { method: "POST" });
    const data = await res.json();
    setSending(null);
    if (!res.ok) {
      setNotice(`⚠️ ${data.error ?? "Send failed."}`);
      return;
    }
    setDrafts((ds) =>
      ds.map((d) => (d.id === id ? { ...d, status: "sent", sentAt: new Date().toISOString() } : d))
    );
    setNotice(`✅ Email sent (message ${data.messageId ?? ""}). The job is now marked "sent".`);
  }

  const pending = drafts.filter((d) => d.status === "draft");
  const sent = drafts.filter((d) => d.status === "sent");

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold">Drafts &amp; Outbox</h1>
        <p className="text-slate-500">
          Every application email waits here for your review. Edit it, then press{" "}
          <strong>Approve &amp; Send</strong> — nothing is sent automatically, ever.
        </p>
      </div>

      {notice && <div className="rounded-xl border bg-white p-3 text-sm shadow-sm">{notice}</div>}

      {loading ? (
        <p className="text-slate-500">Loading…</p>
      ) : (
        <>
          <section>
            <h2 className="mb-2 font-semibold">Waiting for approval ({pending.length})</h2>
            {pending.length === 0 ? (
              <p className="rounded-xl border bg-white p-4 text-sm text-slate-500 shadow-sm">
                No drafts yet. Go to the Jobs page and press “Create email draft” on a matched job.
              </p>
            ) : (
              <div className="space-y-3">
                {pending.map((d) => {
                  const e = editing[d.id] ?? {};
                  return (
                    <article key={d.id} className="rounded-xl border bg-white p-4 shadow-sm">
                      <p className="font-semibold">{d.jobTitle} — {d.company}</p>
                      <div className="mt-3 space-y-2 text-sm">
                        <label className="block">
                          <span className="text-slate-500">To</span>
                          <input
                            value={e.to ?? d.to}
                            onChange={(ev) => edit(d.id, { to: ev.target.value })}
                            className="mt-0.5 w-full rounded border px-3 py-2 font-mono text-xs"
                          />
                        </label>
                        <label className="block">
                          <span className="text-slate-500">Subject</span>
                          <input
                            value={e.subject ?? d.subject}
                            onChange={(ev) => edit(d.id, { subject: ev.target.value })}
                            className="mt-0.5 w-full rounded border px-3 py-2"
                          />
                        </label>
                        <label className="block">
                          <span className="text-slate-500">Body</span>
                          <textarea
                            value={e.body ?? d.body}
                            onChange={(ev) => edit(d.id, { body: ev.target.value })}
                            rows={10}
                            className="mt-0.5 w-full rounded border px-3 py-2"
                          />
                        </label>
                      </div>
                      <div className="mt-3 flex gap-2">
                        <button
                          onClick={() => save(d.id)}
                          className="rounded border px-3 py-1.5 text-xs font-semibold"
                        >
                          Save edits
                        </button>
                        <button
                          onClick={() => send(d.id)}
                          disabled={sending === d.id}
                          className="rounded bg-green-700 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                        >
                          {sending === d.id ? "Sending…" : "✅ Approve & Send"}
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          <section>
            <h2 className="mb-2 font-semibold">Sent ({sent.length})</h2>
            {sent.length === 0 ? (
              <p className="text-sm text-slate-500">Nothing sent yet.</p>
            ) : (
              <div className="space-y-2">
                {sent.map((d) => (
                  <div key={d.id} className="rounded-xl border bg-white p-3 text-sm shadow-sm">
                    <p className="font-semibold">{d.jobTitle} — {d.company}</p>
                    <p className="text-slate-500">
                      To {d.to} · {d.sentAt ? new Date(d.sentAt).toLocaleString() : ""}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
