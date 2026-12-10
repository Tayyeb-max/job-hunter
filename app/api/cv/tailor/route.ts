import { NextResponse } from "next/server";
import { guarded } from "@/lib/api";
import { readStore } from "@/lib/store";
import { buildCv, pickFocus, DEFAULT_CONTACT, type Focus } from "@/lib/cvgen";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/cv/tailor?jobId=<id>[&focus=backend] returns the CV tailored to that job as a PDF. */
export const GET = guarded(async (req) => {
  const u = new URL(req.url);
  const store = await readStore();
  const job = store.jobs.find((j) => j.id === u.searchParams.get("jobId"));
  if (!job) return NextResponse.json({ error: "Job not found." }, { status: 404 });
  const f = u.searchParams.get("focus") as Focus | null;
  const focus: Focus = f && ["fullstack", "backend", "frontend", "laravel", "mobile"].includes(f) ? f : pickFocus(job);
  const bytes = await buildCv({ contact: { ...DEFAULT_CONTACT, ...(store.profile?.email ? { email: store.profile.email } : {}) }, focus });
  return new NextResponse(new Uint8Array(bytes), {
    headers: { "content-type": "application/pdf", "content-disposition": `inline; filename="Tayyeb-Aslam-CV-${focus}.pdf"`, "x-cv-focus": focus },
  });
});
