import { NextResponse } from "next/server";
import {
  COOKIE, createUser, loginBlocked, loginFailed, loginOk, makeSessionToken, readUsers, sessionMaxAge, verifyPassword,
} from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const secure = () => process.env.COOKIE_SECURE === "1";

function ipOf(req: Request) {
  return (req.headers.get("cf-connecting-ip") || req.headers.get("x-forwarded-for") || "local").split(",")[0].trim();
}

function withCookie(res: NextResponse, token: string, maxAge: number) {
  res.cookies.set(COOKIE, token, { httpOnly: true, sameSite: "lax", secure: secure(), path: "/", maxAge });
  return res;
}

/**
 * POST /api/auth  { action: "login" | "signup" | "logout" | "status", email, password, name }
 * Signup only works while no account exists (first visit creates the owner).
 */
export async function POST(req: Request) {
  const b = await req.json().catch(() => ({}));
  const action = String(b.action || "");
  const users = await readUsers();

  if (action === "status") return NextResponse.json({ hasUsers: users.length > 0 });

  if (action === "logout") return withCookie(NextResponse.json({ ok: true }), "", 0);

  if (action === "signup") {
    if (users.length > 0) return NextResponse.json({ error: "An account already exists. Sign in instead." }, { status: 403 });
    const setup = process.env.SETUP_CODE;
    if (setup && b.setupCode !== setup) return NextResponse.json({ error: "Wrong setup code." }, { status: 403 });
    try {
      const u = await createUser(String(b.email || ""), String(b.name || ""), String(b.password || ""));
      return withCookie(NextResponse.json({ ok: true }), await makeSessionToken(u.id), sessionMaxAge);
    } catch (e) {
      return NextResponse.json({ error: e instanceof Error ? e.message : "Could not create account." }, { status: 400 });
    }
  }

  if (action === "login") {
    const email = String(b.email || "").trim().toLowerCase();
    const key = `${ipOf(req)}|${email}`;
    const wait = loginBlocked(key);
    if (wait) return NextResponse.json({ error: `Too many attempts. Try again in ${wait} minutes.` }, { status: 429 });
    const u = users.find((x) => x.email === email);
    const ok = u ? await verifyPassword(String(b.password || ""), u.passHash) : (await verifyPassword("x", "s1$AAAA$AAAA"), false);
    if (!u || !ok) {
      loginFailed(key);
      return NextResponse.json({ error: "Wrong email or password." }, { status: 401 });
    }
    loginOk(key);
    return withCookie(NextResponse.json({ ok: true }), await makeSessionToken(u.id), sessionMaxAge);
  }

  return NextResponse.json({ error: "Unknown action." }, { status: 400 });
}
