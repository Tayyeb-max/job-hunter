import Link from "next/link";

export default function Nav() {
  return (
    <header className="bg-slate-900 text-white">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
        <Link href="/" className="text-lg font-bold tracking-tight">
          🎯 Job Hunter
        </Link>
        <nav className="flex gap-1 text-sm">
          <Link href="/" className="rounded px-3 py-1.5 hover:bg-slate-700">Dashboard</Link>
          <Link href="/jobs" className="rounded px-3 py-1.5 hover:bg-slate-700">Jobs</Link>
          <Link href="/cv" className="rounded px-3 py-1.5 hover:bg-slate-700">My CV</Link>
          <Link href="/drafts" className="rounded px-3 py-1.5 hover:bg-slate-700">Drafts &amp; Outbox</Link>
        </nav>
      </div>
    </header>
  );
}
