import { NextResponse } from "next/server";
import { promises as fs } from "fs";
import path from "path";
import { readStore, updateStore } from "@/lib/store";
import { sendEmail, mailerConfigured } from "@/lib/mailer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * PATCH /api/drafts/[id] — edit a draft's to/subject/body.
 * POST  /api/drafts/[id] — approve & send the draft (the only send path).
 *   Nothing is ever sent without the user pressing "Approve & Send".
 */
export async function PATCH(
  req: Request,
  { params }: { params: { id: string } }
) {
  try {
    const body = await req.json();
    const store = await updateStore((s) => {
      const draft = s.drafts.find((d) => d.id === params.id);
      if (!draft) return;
      if (draft.status !== "draft") return;
      if (typeof body.to === "string") draft.to = body.to;
      if (typeof body.subject === "string") draft.subject = body.subject;
      if (typeof body.body === "string") draft.body = body.body;
    });
    const draft = store.drafts.find((d) => d.id === params.id);
    if (!draft) return NextResponse.json({ error: "Draft not found." }, { status: 404 });
    return NextResponse.json({ draft });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update draft." },
      { status: 500 }
    );
  }
}

export async function POST(
  _req: Request,
  { params }: { params: { id: string } }
) {
  try {
    const store = await readStore();
    const draft = store.drafts.find((d) => d.id === params.id);
    if (!draft) return NextResponse.json({ error: "Draft not found." }, { status: 404 });
    if (draft.status === "sent") {
      return NextResponse.json({ error: "This draft was already sent." }, { status: 400 });
    }
    if (!mailerConfigured()) {
      return NextResponse.json(
        { error: "Gmail SMTP is not configured. Set GMAIL_USER and GMAIL_APP_PASSWORD in .env." },
        { status: 400 }
      );
    }
    if (!store.profile) {
      return NextResponse.json({ error: "No CV profile on file." }, { status: 400 });
    }

    // Attach the uploaded CV if one exists.
    let attachment: { filename: string; content: Buffer } | undefined;
    try {
      const cvPath = path.join(process.cwd(), "data", "uploads", "cv.pdf");
      const content = await fs.readFile(cvPath);
      attachment = { filename: "Tayyeb-Aslam-CV.pdf", content };
    } catch {
      attachment = undefined;
    }

    const { messageId } = await sendEmail({
      to: draft.to,
      subject: draft.subject,
      body: draft.body,
      fromName: process.env.MAIL_FROM_NAME || store.profile.name || "Tayyeb Aslam",
      fromEmail: store.profile.email || process.env.GMAIL_USER || "",
      attachment,
    });

    await updateStore((s) => {
      const d = s.drafts.find((x) => x.id === params.id);
      if (d) {
        d.status = "sent";
        d.sentAt = new Date().toISOString();
      }
      const j = s.jobs.find((x) => x.id === d?.jobId);
      if (j) j.status = "sent";
    });

    return NextResponse.json({ ok: true, messageId });
  } catch (err) {
    console.error("Send failed:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to send email." },
      { status: 500 }
    );
  }
}
