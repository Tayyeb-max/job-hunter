"use client";

import { useEffect, useRef, useState } from "react";
import { ago, api } from "@/lib/client";

interface Profile { name: string; email: string; phone: string; skills: string[]; yearsExperience: number | null; updatedAt: string; rawText: string }
interface Portfolio { url: string; title: string; description: string; projects: string[]; fetchedAt: string }

export default function CvPage() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [portfolio, setPortfolio] = useState<Portfolio | null>(null);
  const [hasFile, setHasFile] = useState(false);
  const [url, setUrl] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState("");
  const input = useRef<HTMLInputElement>(null);

  const load = () => api<{ profile: Profile | null; portfolio: Portfolio | null; hasFile: boolean; links: { portfolio: string } }>("/api/cv").then((r) => {
    setProfile(r.profile); setPortfolio(r.portfolio); setHasFile(r.hasFile); setUrl(r.links.portfolio);
  });
  useEffect(() => { load(); }, []);

  async function upload(file: File) {
    setBusy("cv"); setMsg("");
    const fd = new FormData();
    fd.append("cv", file);
    try {
      const res = await fetch("/api/cv", { method: "POST", body: fd });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Upload failed.");
      setMsg("CV uploaded and read.");
      await load();
    } catch (e) { setMsg(e instanceof Error ? e.message : "Failed."); }
    setBusy("");
  }

  async function readPortfolio() {
    setBusy("pf"); setMsg("");
    try {
      await api("/api/cv", { json: { action: "portfolio", url } });
      setMsg("Portfolio read.");
      await load();
    } catch (e) { setMsg(e instanceof Error ? e.message : "Failed."); }
    setBusy("");
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="h1">CV and portfolio</h1>
        <p className="sub">The CV is attached to every email, and its details and your portfolio link are used to write each message.</p>
      </div>
      {msg && <p className="rounded-lg bg-slate-100 px-3 py-2 text-sm text-slate-700">{msg}</p>}

      <section className="card p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">CV</h2>
            <p className="sub">{hasFile ? `Stored${profile ? `, read ${ago(profile.updatedAt)}` : ""}` : "No CV uploaded yet."}</p>
          </div>
          <div className="flex gap-2">
            {hasFile && <a className="btn-ghost" href="/api/cv?file=1" target="_blank" rel="noreferrer">View PDF</a>}
            <button className="btn-primary" disabled={busy === "cv"} onClick={() => input.current?.click()}>
              {busy === "cv" ? "Reading..." : hasFile ? "Replace CV" : "Upload CV (PDF)"}
            </button>
            <input ref={input} type="file" accept="application/pdf" hidden onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
          </div>
        </div>
        {profile && (
          <div className="mt-5 grid gap-4 sm:grid-cols-3">
            <div><p className="label">Name</p><p className="text-sm">{profile.name || "-"}</p></div>
            <div><p className="label">Email</p><p className="text-sm">{profile.email || "-"}</p></div>
            <div><p className="label">Phone</p><p className="text-sm">{profile.phone || "-"}</p></div>
            <div className="sm:col-span-3">
              <p className="label">Skills found</p>
              <div className="flex flex-wrap gap-1.5">
                {profile.skills.map((s) => <span key={s} className="badge bg-indigo-50 text-indigo-700">{s}</span>)}
              </div>
            </div>
          </div>
        )}
      </section>

      <section className="card p-6">
        <h2 className="text-lg font-semibold">Portfolio</h2>
        <p className="sub">Read from your public site{portfolio ? `, last read ${ago(portfolio.fetchedAt)}` : ""}.</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <input className="input max-w-md" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://yourname.dev" />
          <button className="btn-primary" onClick={readPortfolio} disabled={busy === "pf" || !url}>{busy === "pf" ? "Reading..." : "Read portfolio"}</button>
        </div>
        {portfolio && (
          <div className="mt-5 space-y-3">
            <div><p className="label">Title</p><p className="text-sm">{portfolio.title || "-"}</p></div>
            <div><p className="label">Description</p><p className="text-sm text-slate-700">{portfolio.description || "-"}</p></div>
            {portfolio.projects.length > 0 && (
              <div>
                <p className="label">Sections and projects found</p>
                <div className="flex flex-wrap gap-1.5">
                  {portfolio.projects.map((p) => <span key={p} className="badge bg-slate-100 text-slate-600">{p}</span>)}
                </div>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
