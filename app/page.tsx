import Link from "next/link";

async function getStats() {
  const base = process.env.NEXT_PUBLIC_BASE_URL ?? "http://localhost:3000";
  try {
    const res = await fetch(`${base}/api/stats`, { cache: "no-store" });
    return await res.json();
  } catch {
    return null;
  }
}

function StatCard({ label, value, sub }: { label: string; value: string | number; sub?: string }) {
  return (
    <div className="rounded-xl border bg-white p-4 shadow-sm">
      <div className="text-sm text-slate-500">{label}</div>
      <div className="mt-1 text-3xl font-bold">{value}</div>
      {sub && <div className="mt-1 text-xs text-slate-400">{sub}</div>}
    </div>
  );
}

export default async function Dashboard() {
  const stats = await getStats();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Dashboard</h1>
        <p className="text-slate-500">
          Your personal job-hunting assistant — CV in, matched jobs out, emails only after you approve them.
        </p>
      </div>

      {!stats?.hasProfile && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4">
          <p className="font-semibold">👋 Start by uploading your CV</p>
          <p className="text-sm text-slate-600">
            Job matching needs your skills. Upload a PDF CV and Job Hunter will extract your skills and match RSS jobs against them.
          </p>
          <Link href="/cv" className="mt-2 inline-block rounded bg-slate-900 px-4 py-2 text-sm font-semibold text-white">
            Upload CV →
          </Link>
        </div>
      )}

      {stats && (
        <>
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            <StatCard label="Jobs found" value={stats.totalJobs} sub={`${stats.withEmail} with a contact email`} />
            <StatCard label="Awaiting review" value={stats.found} sub="matched, no draft yet" />
            <StatCard label="Drafts ready" value={stats.drafts} sub="waiting for your approval" />
            <StatCard label="Sent" value={stats.sent} sub={`${stats.replied} replied`} />
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-xl border bg-white p-4 shadow-sm">
              <h2 className="font-semibold">Your profile</h2>
              {stats.hasProfile ? (
                <div className="mt-2 text-sm">
                  <p><span className="text-slate-500">Name:</span> {stats.profileName ?? "—"}</p>
                  <p className="mt-2"><span className="text-slate-500">Skills ({stats.skills.length}):</span></p>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {stats.skills.map((s: string) => (
                      <span key={s} className="rounded-full bg-slate-100 px-2 py-0.5 text-xs">{s}</span>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="mt-2 text-sm text-slate-500">No CV uploaded yet.</p>
              )}
            </div>

            <div className="rounded-xl border bg-white p-4 shadow-sm">
              <h2 className="font-semibold">Job sources (free RSS)</h2>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-600">
                {stats.feeds.map((f: { name: string; url: string }) => (
                  <li key={f.url}>
                    {f.name}
                    <span className="block truncate text-xs text-slate-400">{f.url}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-xs text-slate-400">
                Email sending: {stats.mailerConfigured ? "✅ Gmail SMTP configured" : "⚠️ not configured — set GMAIL_USER / GMAIL_APP_PASSWORD in .env"}
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Last refresh: {stats.lastRefreshAt ? new Date(stats.lastRefreshAt).toLocaleString() : "never yet — press Refresh on the Jobs page"}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <Link href="/jobs" className="rounded bg-slate-900 px-4 py-2 text-sm font-semibold text-white">
              Browse matched jobs →
            </Link>
            <Link href="/drafts" className="rounded border px-4 py-2 text-sm font-semibold">
              Review drafts →
            </Link>
          </div>
        </>
      )}
    </div>
  );
}
