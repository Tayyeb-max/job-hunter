import crypto from "crypto";
import { promises as fs } from "fs";
import path from "path";
import { cookies } from "next/headers";
import { DATA_DIR, getSecret } from "./secret";
import type { User } from "./types";

export const COOKIE = "jh_session";
const SESSION_DAYS = 14;
const USERS_FILE = path.join(DATA_DIR, "users.json");

// ---- users -----------------------------------------------------------------
export async function readUsers(): Promise<User[]> {
  try {
    const p = JSON.parse(await fs.readFile(USERS_FILE, "utf-8"));
    return Array.isArray(p) ? p : [];
  } catch {
    return [];
  }
}

async function writeUsers(users: User[]) {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(USERS_FILE, JSON.stringify(users, null, 2), { mode: 0o600 });
}

function scrypt(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((res, rej) =>
    crypto.scrypt(password, salt, 64, { N: 16384, r: 8, p: 1 }, (e, k) => (e ? rej(e) : res(k)))
  );
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16);
  const k = await scrypt(password, salt);
  return `s1$${salt.toString("base64")}$${k.toString("base64")}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [v, s, h] = stored.split("$");
  if (v !== "s1" || !s || !h) return false;
  const k = await scrypt(password, Buffer.from(s, "base64"));
  const want = Buffer.from(h, "base64");
  return want.length === k.length && crypto.timingSafeEqual(want, k);
}

export function validPassword(p: string): string | null {
  if (p.length < 10) return "Password must be at least 10 characters.";
  if (!/[a-z]/i.test(p) || !/\d/.test(p)) return "Use letters and at least one number.";
  return null;
}

export async function createUser(email: string, name: string, password: string): Promise<User> {
  const users = await readUsers();
  const e = email.trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) throw new Error("Enter a valid email address.");
  if (users.some((u) => u.email === e)) throw new Error("An account with this email already exists.");
  const bad = validPassword(password);
  if (bad) throw new Error(bad);
  const user: User = {
    id: crypto.randomUUID(),
    email: e,
    name: name.trim() || e.split("@")[0],
    passHash: await hashPassword(password),
    role: users.length === 0 ? "admin" : "user",
    createdAt: new Date().toISOString(),
  };
  users.push(user);
  await writeUsers(users);
  return user;
}

export async function setPassword(uid: string, password: string) {
  const bad = validPassword(password);
  if (bad) throw new Error(bad);
  const users = await readUsers();
  const u = users.find((x) => x.id === uid);
  if (!u) throw new Error("User not found.");
  u.passHash = await hashPassword(password);
  await writeUsers(users);
}

// ---- session cookie: base64url(payload).hmac ---------------------------------
const b64 = (b: Buffer | string) => Buffer.from(b).toString("base64url");

async function sign(payload: string): Promise<string> {
  const mac = crypto.createHmac("sha256", await getSecret()).update(payload).digest();
  return `${payload}.${b64(mac)}`;
}

export async function makeSessionToken(uid: string): Promise<string> {
  const exp = Date.now() + SESSION_DAYS * 86400_000;
  return sign(b64(JSON.stringify({ uid, exp })));
}

export async function readSessionToken(token: string | undefined): Promise<string | null> {
  if (!token) return null;
  const i = token.lastIndexOf(".");
  if (i < 1) return null;
  const payload = token.slice(0, i);
  const want = await sign(payload);
  const a = Buffer.from(want);
  const b = Buffer.from(token);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const { uid, exp } = JSON.parse(Buffer.from(payload, "base64url").toString("utf-8"));
    if (typeof uid !== "string" || typeof exp !== "number" || exp < Date.now()) return null;
    return uid;
  } catch {
    return null;
  }
}

export const sessionMaxAge = SESSION_DAYS * 86400;

/** Current user from the session cookie (server components + route handlers). */
export async function currentUser(): Promise<User | null> {
  const uid = await readSessionToken(cookies().get(COOKIE)?.value);
  if (!uid) return null;
  return (await readUsers()).find((u) => u.id === uid) ?? null;
}

export class AuthError extends Error {}

export async function requireUser(): Promise<User> {
  const u = await currentUser();
  if (!u) throw new AuthError("Not signed in.");
  return u;
}

// ---- tiny in-memory login throttle ------------------------------------------
const fails = new Map<string, { n: number; first: number }>();
const WINDOW = 15 * 60_000;
export function loginBlocked(key: string): number {
  const f = fails.get(key);
  if (!f) return 0;
  if (Date.now() - f.first > WINDOW) {
    fails.delete(key);
    return 0;
  }
  return f.n >= 6 ? Math.ceil((WINDOW - (Date.now() - f.first)) / 60000) : 0;
}
export function loginFailed(key: string) {
  const f = fails.get(key);
  if (!f || Date.now() - f.first > WINDOW) fails.set(key, { n: 1, first: Date.now() });
  else f.n++;
}
export function loginOk(key: string) {
  fails.delete(key);
}
