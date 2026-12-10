import nodemailer from "nodemailer";
import { promises as dns } from "dns";
import { promises as fs } from "fs";
import { decryptSecret } from "./secret";
import { CV_PATH } from "./store";
import type { SmtpSettings } from "./types";

export const PRESETS: Record<string, { host: string; port: number; secure: boolean; hint: string }> = {
  gmail: { host: "smtp.gmail.com", port: 465, secure: true, hint: "Use a Google App Password (2-step verification must be on)." },
  outlook: { host: "smtp.office365.com", port: 587, secure: false, hint: "Outlook/Microsoft 365 account password or app password." },
  zoho: { host: "smtp.zoho.com", port: 465, secure: true, hint: "Zoho app-specific password." },
  brevo: { host: "smtp-relay.brevo.com", port: 587, secure: false, hint: "Brevo SMTP login and SMTP key." },
  custom: { host: "", port: 587, secure: false, hint: "Any SMTP server." },
};

export function smtpReady(s: SmtpSettings): boolean {
  return Boolean(s.host && s.user && s.passEnc);
}

async function transport(s: SmtpSettings) {
  const pass = await decryptSecret(s.passEnc);
  if (!s.host || !s.user || !pass) throw new Error("SMTP is not set up. Open Settings and add your SMTP details.");
  // Nodemailer resolves names with c-ares (dns.resolve4), which times out on some
  // networks (VPN, home DNS) even though the OS resolver works. Resolve with the
  // OS resolver ourselves and connect by IP, keeping the hostname for TLS.
  let host = s.host;
  try {
    host = (await dns.lookup(s.host, { family: 4 })).address;
  } catch {
    /* fall back to the name */
  }
  return nodemailer.createTransport({
    host,
    port: s.port,
    secure: s.secure,
    requireTLS: !s.secure,
    name: "localhost",
    tls: { servername: s.host },
    auth: { user: s.user, pass },
    connectionTimeout: 15000,
    greetingTimeout: 15000,
    socketTimeout: 30000,
  });
}

export async function verifySmtp(s: SmtpSettings): Promise<void> {
  const t = await transport(s);
  await Promise.race([
    t.verify(),
    new Promise((_, rej) => setTimeout(() => rej(new Error("Timed out reaching the SMTP server. Check host, port and the server's internet.")), 25000)),
  ]);
}

export async function sendEmail(
  s: SmtpSettings,
  opts: { to: string; subject: string; body: string; attachCv: boolean; cvFilename: string; cvBuffer?: Uint8Array }
): Promise<{ messageId: string }> {
  const t = await transport(s);
  const fromEmail = s.fromEmail || s.user;
  let attachments: { filename: string; content: Buffer }[] = [];
  if (opts.attachCv && opts.cvBuffer) {
    attachments = [{ filename: opts.cvFilename || "CV.pdf", content: Buffer.from(opts.cvBuffer) }];
  } else if (opts.attachCv) {
    try {
      attachments = [{ filename: opts.cvFilename || "CV.pdf", content: await fs.readFile(CV_PATH) }];
    } catch {
      throw new Error("CV file is missing. Upload your CV on the CV page first.");
    }
  }
  const info = await t.sendMail({
    from: s.fromName ? { name: s.fromName, address: fromEmail } : fromEmail,
    replyTo: s.replyTo || fromEmail,
    to: opts.to,
    subject: opts.subject,
    text: opts.body,
    attachments,
  });
  return { messageId: info.messageId ?? "" };
}
