import { NextResponse } from "next/server";
import { guarded } from "@/lib/api";
import { readStore, updateStore } from "@/lib/store";
import { PRESETS, smtpReady, sendEmail, verifySmtp } from "@/lib/mailer";
import { encryptSecret } from "@/lib/secret";
import { currentUser, readUsers, setPassword, verifyPassword } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The browser never receives the SMTP password, only whether one is saved. */
function publicSettings(s: Awaited<ReturnType<typeof readStore>>["settings"]) {
  const { passEnc, ...smtp } = s.smtp;
  return { ...s, smtp: { ...smtp, hasPassword: Boolean(passEnc) }, ready: smtpReady(s.smtp), presets: PRESETS };
}

export const GET = guarded(async () => {
  const store = await readStore();
  const u = await currentUser();
  return NextResponse.json({ settings: publicSettings(store.settings), account: { email: u?.email, name: u?.name } });
});

/** PUT /api/settings  — partial update. smtp.password is write-only; empty means keep the old one. */
export const PUT = guarded(async (req) => {
  const b = await req.json();
  const pass: string = typeof b.smtp?.password === "string" ? b.smtp.password : "";
  const enc = pass ? await encryptSecret(pass) : "";
  const store = await updateStore((s) => {
    const cur = s.settings;
    if (b.smtp) {
      const preset = String(b.smtp.preset || cur.smtp.preset);
      const p = PRESETS[preset];
      cur.smtp.preset = (PRESETS[preset] ? preset : "custom") as typeof cur.smtp.preset;
      cur.smtp.host = String(b.smtp.host ?? (p?.host || cur.smtp.host)).trim();
      cur.smtp.port = Number(b.smtp.port ?? p?.port ?? cur.smtp.port) || 587;
      cur.smtp.secure = Boolean(b.smtp.secure ?? p?.secure ?? cur.smtp.secure);
      cur.smtp.user = String(b.smtp.user ?? cur.smtp.user).trim();
      cur.smtp.fromName = String(b.smtp.fromName ?? cur.smtp.fromName).trim();
      cur.smtp.fromEmail = String(b.smtp.fromEmail ?? cur.smtp.fromEmail).trim();
      cur.smtp.replyTo = String(b.smtp.replyTo ?? cur.smtp.replyTo).trim();
      if (enc) cur.smtp.passEnc = enc;
      if (b.smtp.clearPassword) cur.smtp.passEnc = "";
    }
    if (b.links) {
      cur.links.portfolio = String(b.links.portfolio ?? cur.links.portfolio).trim();
      cur.links.github = String(b.links.github ?? cur.links.github).trim();
      cur.links.linkedin = String(b.links.linkedin ?? cur.links.linkedin).trim();
    }
    if (b.limits) {
      cur.limits.perDay = Math.min(100, Math.max(1, Number(b.limits.perDay) || cur.limits.perDay));
      cur.limits.delaySec = Math.min(3600, Math.max(20, Number(b.limits.delaySec) || cur.limits.delaySec));
    }
    if (typeof b.attachCv === "boolean") cur.attachCv = b.attachCv;
    if (typeof b.autoApply === "boolean") cur.autoApply = b.autoApply;
    if (b.autoMaxAgeDays !== undefined) cur.autoMaxAgeDays = [1, 3, 7].includes(Number(b.autoMaxAgeDays)) ? Number(b.autoMaxAgeDays) : 3;
    if (typeof b.cvFilename === "string" && b.cvFilename.trim()) cur.cvFilename = b.cvFilename.trim();
    if (typeof b.phone === "string") cur.phone = b.phone.trim();
  });
  return NextResponse.json({ settings: publicSettings(store.settings) });
});

/** POST /api/settings { action: "test" | "password" } */
export const POST = guarded(async (req) => {
  const b = await req.json();
  if (b.action === "test") {
    const { settings } = await readStore();
    if (!smtpReady(settings.smtp)) return NextResponse.json({ error: "Save host, user and password first." }, { status: 400 });
    try {
      await verifySmtp(settings.smtp);
      if (b.sendTo) {
        await sendEmail(settings.smtp, {
          to: String(b.sendTo),
          subject: "Job Hunter test email",
          body: "This is a test from Job Hunter. SMTP is working.",
          attachCv: false,
          cvFilename: "",
        });
        return NextResponse.json({ ok: true, message: `Connected and sent a test email to ${b.sendTo}.` });
      }
      return NextResponse.json({ ok: true, message: "Connected to the SMTP server and logged in." });
    } catch (e) {
      return NextResponse.json({ error: `SMTP failed: ${e instanceof Error ? e.message : String(e)}` }, { status: 400 });
    }
  }
  if (b.action === "password") {
    const u = await currentUser();
    const user = (await readUsers()).find((x) => x.id === u?.id);
    if (!user || !(await verifyPassword(String(b.current || ""), user.passHash))) {
      return NextResponse.json({ error: "Current password is wrong." }, { status: 400 });
    }
    try {
      await setPassword(user.id, String(b.next || ""));
      return NextResponse.json({ ok: true });
    } catch (e) {
      return NextResponse.json({ error: e instanceof Error ? e.message : "Failed." }, { status: 400 });
    }
  }
  return NextResponse.json({ error: "Unknown action." }, { status: 400 });
});
