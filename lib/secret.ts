import crypto from "crypto";
import { promises as fs } from "fs";
import path from "path";

export const DATA_DIR = process.env.DATA_DIR || path.join(process.cwd(), "data");

let cached: string | null = null;

/**
 * Server secret: AUTH_SECRET from the environment, otherwise a random value
 * generated once and kept in data/.secret (file mode 600).
 */
export async function getSecret(): Promise<string> {
  if (cached) return cached;
  if (process.env.AUTH_SECRET && process.env.AUTH_SECRET.length >= 16) {
    cached = process.env.AUTH_SECRET;
    return cached;
  }
  const p = path.join(DATA_DIR, ".secret");
  try {
    cached = (await fs.readFile(p, "utf-8")).trim();
    if (cached.length >= 32) return cached;
  } catch {
    /* create below */
  }
  await fs.mkdir(DATA_DIR, { recursive: true });
  cached = crypto.randomBytes(48).toString("hex");
  await fs.writeFile(p, cached, { mode: 0o600 });
  return cached;
}

async function key(): Promise<Buffer> {
  const s = await getSecret();
  return crypto.createHash("sha256").update(`smtp:${s}`).digest();
}

/** Encrypt a short secret (SMTP password) for storage at rest. */
export async function encryptSecret(plain: string): Promise<string> {
  if (!plain) return "";
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", await key(), iv);
  const enc = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return [iv, c.getAuthTag(), enc].map((b) => b.toString("base64")).join(".");
}

export async function decryptSecret(blob: string): Promise<string> {
  if (!blob) return "";
  try {
    const [iv, tag, enc] = blob.split(".").map((p) => Buffer.from(p, "base64"));
    const d = crypto.createDecipheriv("aes-256-gcm", await key(), iv);
    d.setAuthTag(tag);
    return Buffer.concat([d.update(enc), d.final()]).toString("utf8");
  } catch {
    return "";
  }
}
