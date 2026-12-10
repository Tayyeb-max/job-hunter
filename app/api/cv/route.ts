import { NextResponse } from "next/server";
import { promises as fs } from "fs";
import path from "path";
import { updateStore, readStore } from "@/lib/store";
import { parsePdfText } from "@/lib/cvparse";
import {
  extractSkills,
  extractContact,
  extractYears,
  pickHighlightProject,
} from "@/lib/extract";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UPLOAD_DIR = path.join(process.cwd(), "data", "uploads");

/** POST /api/cv — upload a PDF CV, parse it, store the profile. */
export async function POST(req: Request) {
  try {
    const form = await req.formData();
    const file = form.get("cv");
    if (!file || typeof file === "object" && !("arrayBuffer" in file)) {
      return NextResponse.json({ error: "No CV file uploaded." }, { status: 400 });
    }
    const pdfFile = file as File;
    if (!pdfFile.name.toLowerCase().endsWith(".pdf")) {
      return NextResponse.json({ error: "Please upload a PDF file." }, { status: 400 });
    }

    const buffer = Buffer.from(await pdfFile.arrayBuffer());

    // Robust extraction: pdf-parse -> pdfjs-dist -> pdftotext (see lib/cvparse.ts).
    const text = await parsePdfText(buffer);

    if (!text || text.trim().length < 20) {
      return NextResponse.json(
        { error: "Could not read any text from this PDF. Is it a scanned image?" },
        { status: 400 }
      );
    }

    const contact = extractContact(text);
    const skills = extractSkills(text);
    const years = extractYears(text);
    const highlightProject = pickHighlightProject(text);

    // Keep the uploaded CV so drafts can attach it to outgoing emails.
    await fs.mkdir(UPLOAD_DIR, { recursive: true });
    const cvPath = path.join(UPLOAD_DIR, "cv.pdf");
    await fs.writeFile(cvPath, buffer);

    const profile = {
      name: contact.name,
      email: contact.email,
      phone: contact.phone,
      skills,
      yearsExperience: years,
      targetRoles: ["Full-Stack Developer", "Software Engineer", "Backend Developer"],
      highlightProject,
      rawText: text.slice(0, 12000),
      updatedAt: new Date().toISOString(),
    };

    await updateStore((store) => {
      store.profile = profile;
    });

    return NextResponse.json({ profile });
  } catch (err) {
    console.error("CV upload failed:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to parse CV." },
      { status: 500 }
    );
  }
}

/** GET /api/cv — current stored profile (if any). */
export async function GET() {
  const store = await readStore();
  return NextResponse.json({ profile: store.profile });
}
