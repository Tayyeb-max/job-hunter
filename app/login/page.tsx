"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/client";

export default function LoginPage() {
  const [hasUsers, setHasUsers] = useState<boolean | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [setupCode, setSetupCode] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<{ hasUsers: boolean }>("/api/auth", { json: { action: "status" } }).then((r) => setHasUsers(r.hasUsers));
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      await api("/api/auth", { json: { action: hasUsers ? "login" : "signup", name, email, password, setupCode } });
      window.location.href = "/";
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed.");
      setBusy(false);
    }
  }

  const signup = hasUsers === false;
  return (
    <div className="grid min-h-screen place-items-center bg-gradient-to-br from-slate-50 via-white to-indigo-50 px-4">
      <form onSubmit={submit} className="card w-full max-w-sm space-y-4 p-7">
        <div>
          <div className="mb-4 grid h-10 w-10 place-items-center rounded-xl bg-indigo-600 text-sm font-semibold text-white">JH</div>
          <h1 className="h1">{signup ? "Create your account" : "Welcome back"}</h1>
          <p className="sub mt-1">{signup ? "First visit: this account becomes the owner. Sign-up closes after that." : "Sign in to your Job Hunter."}</p>
        </div>
        {signup && (
          <div>
            <label className="label">Name</label>
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
          </div>
        )}
        <div>
          <label className="label">Email</label>
          <input className="input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" />
        </div>
        <div>
          <label className="label">Password</label>
          <input className="input" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={signup ? "new-password" : "current-password"} />
          {signup && <p className="sub mt-1">At least 10 characters, with letters and a number.</p>}
        </div>
        {signup && (
          <div>
            <label className="label">Setup code (if one was set)</label>
            <input className="input" value={setupCode} onChange={(e) => setSetupCode(e.target.value)} />
          </div>
        )}
        {err && <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{err}</p>}
        <button className="btn-primary w-full" disabled={busy || hasUsers === null}>
          {busy ? "Please wait..." : signup ? "Create account" : "Sign in"}
        </button>
      </form>
    </div>
  );
}
