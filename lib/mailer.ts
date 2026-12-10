import nodemailer from "nodemailer";

export function mailerConfigured(): boolean {
  return Boolean(process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD);
}

export async function sendEmail(opts: {
  to: string;
  subject: string;
  body: string;
  fromName: string;
  fromEmail: string;
  /** Optional CV file to attach (Buffer + filename). */
  attachment?: { filename: string; content: Buffer };
}): Promise<{ messageId: string }> {
  const user = process.env.GMAIL_USER;
  const pass = process.env.GMAIL_APP_PASSWORD;
  if (!user || !pass) {
    throw new Error(
      "Gmail SMTP is not configured. Set GMAIL_USER and GMAIL_APP_PASSWORD in .env (use a Google App Password)."
    );
  }

  const transporter = nodemailer.createTransport({
    service: "gmail",
    auth: { user, pass },
  });

  const info = await transporter.sendMail({
    from: `"${opts.fromName}" <${opts.fromEmail || user}>`,
    replyTo: opts.fromEmail || user,
    to: opts.to,
    subject: opts.subject,
    text: opts.body,
    attachments: opts.attachment
      ? [
          {
            filename: opts.attachment.filename,
            content: opts.attachment.content,
          },
        ]
      : [],
  });

  return { messageId: info.messageId ?? "" };
}
