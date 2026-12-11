"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/client";

interface S {
  smtp: { preset: string; host: string; port: number; secure: boolean; user: string; fromName: string; fromEmail: string; replyTo: string; hasPassword: boolean };
  links: { portfolio: string; github: string; linkedin: string };
  limits: { perDay: number; delaySec: number };
  attachCv: boolean; cvFilename: string; phone: string; ready: boolean;
  autoApply: boolean; autoMaxAgeDays: number;
  presets: Record<string, { host: string; port: number; secure: boolean; hint: string }>;
}

export default function Settings() {
  const [s, setS] = useState<S | null>(null);
  const [account, setAccount] = useState({ email: "", name: "" });
  const [password, setPassword] = useState("");
  const [testTo, setTestTo] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState("");
  const [pw, setPw] = useState({ current: "", next: "" });

  useEffect(() => {
    api<{ settings: S; account: { email: string; name: string } }>("/api/settings").then((r) => { setS(r.settings); setAccount(r.account); setTestTo(r.account.email); });
  }, []);

  if (!s) return <p className="sub">Loading...</p>;

  const upd = <K extends keyof S>(k: K, v: S[K]) => setS({ ...s, [k]: v });
  const updSmtp = (p: Partial<S["smtp"]>) => setS({ ...s, smtp: { ...s.smtp, ...p } });

  function choosePreset(id: string) {
    const p = s!.presets[id];
    updSmtp({ preset: id, ...(id !== "custom" ? { host: p.host, port: p.port, secure: p.secure } : {}) });
  }

  async function save(): Promise<boolean> {
    setBusy("save"); setMsg(null);
    try {
      const r = await api<{ settings: S }>("/api/settings", {
        method: "PUT",
        json: { smtp: { ...s!.smtp, password }, links: s!.links, limits: s!.limits, attachCv: s!.attachCv, cvFilename: s!.cvFilename, phone: s!.phone, autoApply: s!.autoApply, autoMaxAgeDays: s!.autoMaxAgeDays },
      });
      setS(r.settings); setPassword("");
      setMsg({ ok: true, text: "Saved." });
      setBusy("");
      return true;
    } catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : "Failed." }); setBusy(""); return false; }
  }

  async function test(send: boolean) {
    if (!(await save())) return;
    setBusy("test");
    try {
      const r = await api<{ message: string }>("/api/settings", { json: { action: "test", sendTo: send ? testTo : undefined } });
      setMsg({ ok: true, text: r.message });
    } catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : "Failed." }); }
    setBusy("");
  }

  async function changePw() {
    try {
      await api("/api/settings", { json: { action: "password", ...pw } });
      setPw({ current: "", next: "" });
      setMsg({ ok: true, text: "Password changed." });
    } catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : "Failed." }); }
  }

  const hint = s.presets[s.smtp.preset]?.hint;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="h1">Settings</h1>
        <p className="sub">Signed in as {account.email}.</p>
      </div>
      {msg && <p className={`rounded-lg px-3 py-2 text-sm ${msg.ok ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`}>{msg.text}</p>}

      <section className="card space-y-5 p-6">
        <div>
          <h2 className="text-lg font-semibold">Email (SMTP)</h2>
          <p className="sub">Mails are sent through this account. The password is stored encrypted and is never shown again.</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label">Provider</label>
            <select className="input" value={s.smtp.preset} onChange={(e) => choosePreset(e.target.value)}>
              <option value="gmail">Gmail</option><option value="outlook">Outlook / Microsoft 365</option>
              <option value="zoho">Zoho</option><option value="brevo">Brevo</option><option value="custom">Custom SMTP</option>
            </select>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2"><label className="label">Host</label><input className="input" value={s.smtp.host} onChange={(e) => updSmtp({ host: e.target.value, preset: "custom" })} /></div>
            <div><label className="label">Port</label><input className="input" type="number" value={s.smtp.port} onChange={(e) => updSmtp({ port: Number(e.target.value) })} /></div>
          </div>
          <div><label className="label">Username</label><input className="input" value={s.smtp.user} onChange={(e) => updSmtp({ user: e.target.value })} autoComplete="off" placeholder="you@gmail.com" /></div>
          <div>
            <label className="label">Password {s.smtp.hasPassword && <span className="normal-case text-emerald-600">(saved)</span>}</label>
            <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" placeholder={s.smtp.hasPassword ? "Leave empty to keep the saved one" : "App password or SMTP key"} />
          </div>
          <div><label className="label">From name</label><input className="input" value={s.smtp.fromName} onChange={(e) => updSmtp({ fromName: e.target.value })} /></div>
          <div><label className="label">From address (optional)</label><input className="input" value={s.smtp.fromEmail} onChange={(e) => updSmtp({ fromEmail: e.target.value })} placeholder="defaults to the username" /></div>
          <div><label className="label">Reply-to (optional)</label><input className="input" value={s.smtp.replyTo} onChange={(e) => updSmtp({ replyTo: e.target.value })} /></div>
          <label className="flex items-center gap-2 self-end pb-2 text-sm">
            <input type="checkbox" checked={s.smtp.secure} onChange={(e) => updSmtp({ secure: e.target.checked })} /> Use SSL (port 465). Leave off for STARTTLS on 587.
          </label>
        </div>
        {hint && <p className="sub">{hint}</p>}
        <div className="flex flex-wrap items-end gap-3 border-t border-slate-100 pt-4">
          <button className="btn-primary" onClick={save} disabled={!!busy}>{busy === "save" ? "Saving..." : "Save"}</button>
          <button className="btn-ghost" onClick={() => test(false)} disabled={!!busy}>Save and test login</button>
          <div className="flex items-end gap-2">
            <input className="input w-60" value={testTo} onChange={(e) => setTestTo(e.target.value)} placeholder="send a test mail to" />
            <button className="btn-ghost" onClick={() => test(true)} disabled={!!busy || !testTo}>Send test</button>
          </div>
        </div>
      </section>

      <section className="card space-y-4 p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold">Auto-apply</h2>
            <p className="sub mt-1">After every refresh (every 30 minutes), new jobs that pass the filters and have a hiring email are written up and queued. Each email gets a CV tailored to that job. Companies you already contacted are skipped, and the daily cap below still applies.</p>
          </div>
          <label className="flex shrink-0 items-center gap-2 text-sm font-medium">
            <input type="checkbox" checked={!!s.autoApply} onChange={(e) => upd("autoApply", e.target.checked)} /> On
          </label>
        </div>
        <div className="max-w-xs">
          <label className="label">Only jobs posted within</label>
          <select className="input" value={s.autoMaxAgeDays ?? 3} onChange={(e) => upd("autoMaxAgeDays", Number(e.target.value))}>
            <option value={1}>24 hours</option>
            <option value={3}>3 days</option>
            <option value={7}>7 days</option>
          </select>
        </div>
        {!s.ready && <p className="text-sm text-amber-700">SMTP is not working yet, so queued emails will wait until it is.</p>}
      </section>

      <section className="card space-y-5 p-6">
        <h2 className="text-lg font-semibold">Sending</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <div><label className="label">Max emails per day</label><input className="input" type="number" min={1} max={100} value={s.limits.perDay} onChange={(e) => upd("limits", { ...s.limits, perDay: Number(e.target.value) })} /></div>
          <div><label className="label">Seconds between emails</label><input className="input" type="number" min={20} value={s.limits.delaySec} onChange={(e) => upd("limits", { ...s.limits, delaySec: Number(e.target.value) })} /></div>
          <div><label className="label">Phone in signature</label><input className="input" value={s.phone} onChange={(e) => upd("phone", e.target.value)} /></div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={s.attachCv} onChange={(e) => upd("attachCv", e.target.checked)} /> Attach my CV</label>
          <div><label className="label">Attachment file name</label><input className="input" value={s.cvFilename} onChange={(e) => upd("cvFilename", e.target.value)} /></div>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <div><label className="label">Portfolio</label><input className="input" value={s.links.portfolio} onChange={(e) => upd("links", { ...s.links, portfolio: e.target.value })} /></div>
          <div><label className="label">GitHub</label><input className="input" value={s.links.github} onChange={(e) => upd("links", { ...s.links, github: e.target.value })} /></div>
          <div><label className="label">LinkedIn</label><input className="input" value={s.links.linkedin} onChange={(e) => upd("links", { ...s.links, linkedin: e.target.value })} /></div>
        </div>
        <button className="btn-primary" onClick={save} disabled={!!busy}>Save</button>
      </section>

      <section className="card space-y-4 p-6">
        <h2 className="text-lg font-semibold">Change password</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div><label className="label">Current</label><input className="input" type="password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} autoComplete="current-password" /></div>
          <div><label className="label">New</label><input className="input" type="password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} autoComplete="new-password" /></div>
        </div>
        <button className="btn-ghost" onClick={changePw} disabled={!pw.current || !pw.next}>Change password</button>
      </section>
    </div>
  );
}
