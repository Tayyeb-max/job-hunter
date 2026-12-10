import { NextResponse } from "next/server";
import { promises as fs } from "fs";
import path from "path";
import { guarded } from "@/lib/api";
import { updateStore, readStore, CV_PATH } from "@/lib/store";
import { parsePdfText } from "@/lib/cvparse";
import { extractSkills, extractContact, extractYears, pickHighlightProject } from "@/lib/extract";
import { scrapePortfolio } from "@/lib/portfolio";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/cv — profile + portfolio; GET /api/cv?file=1 downloads the stored PDF. */
export const GET = guarded(async (req) => {
  const url = new URL(req.url);
  if (url.searchParams.get("file")) {
    try {
      const buf = await fs.readFile(CV_PATH);
      return new Response(new Uint8Array(buf), {
        headers: { "Content-Type": "application/pdf", "Content-Disposition": 'inline; filename="cv.pdf"' },
      });
    } catch {
      return NextResponse.json({ error: "No CV uploaded yet." }, { status: 404 });
    }
  }
  const s = await readStore();
  let hasFile = true;
  try {
    await fs.access(CV_PATH);
  } catch {
    hasFile = false;
  }
  return NextResponse.json({ profile: s.profile, portfolio: s.portfolio, hasFile, links: s.settings.links });
});

/** POST /api/cv (multipart "cv") — upload + parse. POST JSON {action:"portfolio"} — re-read the portfolio site. */
export const POST = guarded(async (req) => {
  if ((req.headers.get("content-type") || "").includes("application/json")) {
    const b = await req.json();
    if (b.action === "portfolio") {
      const s = await readStore();
      const info = await scrapePortfolio(String(b.url || s.settings.links.portfolio));
      await updateStore((x) => {
        x.portfolio = info;
        x.settings.links.portfolio = info.url;
      });
      return NextResponse.json({ portfolio: info });
    }
    return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  }

  const form = await req.formData();
  const file = form.get("cv");
  if (!file || typeof file === "string") return NextResponse.json({ error: "No CV file uploaded." }, { status: 400 });
  const pdf = file as File;
  if (!pdf.name.toLowerCase().endsWith(".pdf")) return NextResponse.json({ error: "Please upload a PDF file." }, { status: 400 });
  if (pdf.size > 8 * 1024 * 1024) return NextResponse.json({ error: "CV is larger than 8 MB." }, { status: 400 });

  const buffer = Buffer.from(await pdf.arrayBuffer());
  if (buffer.subarray(0, 5).toString() !== "%PDF-") return NextResponse.json({ error: "That file is not a PDF." }, { status: 400 });
  const text = await parsePdfText(buffer);
  if (!text || text.trim().length < 20) {
    return NextResponse.json({ error: "Could not read any text from this PDF. Is it a scanned image?" }, { status: 400 });
  }

  const contact = extractContact(text);
  await fs.mkdir(path.dirname(CV_PATH), { recursive: true });
  await fs.writeFile(CV_PATH, new Uint8Array(buffer));

  const profile = {
    name: contact.name,
    email: contact.email,
    phone: contact.phone,
    skills: extractSkills(text),
    yearsExperience: extractYears(text),
    targetRoles: ["Full-Stack Developer", "Software Engineer", "Backend Developer"],
    highlightProject: pickHighlightProject(text),
    rawText: text.slice(0, 12000),
    updatedAt: new Date().toISOString(),
  };
  await updateStore((s) => {
    s.profile = profile;
    if (!s.settings.smtp.fromName && profile.name) s.settings.smtp.fromName = profile.name;
    if (!s.settings.phone && profile.phone) s.settings.phone = profile.phone;
  });
  return NextResponse.json({ profile });
});
