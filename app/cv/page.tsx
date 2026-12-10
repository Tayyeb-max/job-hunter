"use client";

import { useEffect, useState } from "react";

interface Profile {
  name: string;
  email: string;
  phone: string;
  skills: string[];
  yearsExperience: number | null;
  highlightProject: string;
  updatedAt: string;
}

export default function CvPage() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    fetch("/api/cv")
      .then((r) => r.json())
      .then((d) => setProfile(d.profile ?? null))
      .catch(() => undefined);
  }, []);

  async function onUpload(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const input = form.elements.namedItem("cv") as HTMLInputElement;
    if (!input.files?.[0]) {
      setMessage("Please choose a PDF file first.");
      return;
    }
    setUploading(true);
    setMessage("");
    const data = new FormData();
    data.append("cv", input.files[0]);
    const res = await fetch("/api/cv", { method: "POST", body: data });
    const result = await res.json();
    setUploading(false);
    if (!res.ok) {
      setMessage(`⚠️ ${result.error ?? "Upload failed."}`);
      return;
    }
    setProfile(result.profile);
    setMessage("✅ CV parsed and saved. Your skills are now used to match jobs.");
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold">My CV</h1>
        <p className="text-slate-500">
          Upload your CV as a PDF. Job Hunter reads the text, extracts your skills and contact details,
          and uses them to match jobs and write application drafts. The file stays on your own machine.
        </p>
      </div>

      <form onSubmit={onUpload} className="rounded-xl border bg-white p-4 shadow-sm">
        <label className="block text-sm font-semibold">PDF CV</label>
        <input
          type="file"
          name="cv"
          accept="application/pdf"
          className="mt-2 block w-full text-sm file:mr-3 file:rounded file:border-0 file:bg-slate-900 file:px-4 file:py-2 file:text-sm file:font-semibold file:text-white"
        />
        <button
          type="submit"
          disabled={uploading}
          className="mt-3 rounded bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
        >
          {uploading ? "Parsing…" : "Upload & parse CV"}
        </button>
        {message && <p className="mt-3 text-sm">{message}</p>}
      </form>

      {profile && (
        <div className="rounded-xl border bg-white p-4 shadow-sm">
          <h2 className="font-semibold">Extracted profile</h2>
          <dl className="mt-2 space-y-1 text-sm">
            <div><dt className="inline text-slate-500">Name: </dt><dd className="inline">{profile.name || "—"}</dd></div>
            <div><dt className="inline text-slate-500">Email: </dt><dd className="inline">{profile.email || "—"}</dd></div>
            <div><dt className="inline text-slate-500">Phone: </dt><dd className="inline">{profile.phone || "—"}</dd></div>
            <div><dt className="inline text-slate-500">Experience: </dt><dd className="inline">{profile.yearsExperience ? `${profile.yearsExperience} years` : "not detected"}</dd></div>
            <div><dt className="inline text-slate-500">Highlight project: </dt><dd className="inline">{profile.highlightProject || "none detected"}</dd></div>
            <div><dt className="inline text-slate-500">Updated: </dt><dd className="inline">{new Date(profile.updatedAt).toLocaleString()}</dd></div>
          </dl>
          <p className="mt-3 text-sm text-slate-500">Skills ({profile.skills.length}):</p>
          <div className="mt-1 flex flex-wrap gap-1">
            {profile.skills.map((s) => (
              <span key={s} className="rounded-full bg-slate-100 px-2 py-0.5 text-xs">{s}</span>
            ))}
          </div>
          <p className="mt-3 text-xs text-slate-400">
            Tip: if a skill is missing, add it to your CV and re-upload — matching only sees what the PDF contains.
          </p>
        </div>
      )}
    </div>
  );
}
