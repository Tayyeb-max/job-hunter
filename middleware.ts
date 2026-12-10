import { NextResponse, type NextRequest } from "next/server";

/**
 * Cheap gate: anything except the login page and the auth/cron endpoints needs a
 * session cookie. The cookie signature is verified in every route handler and layout.
 */
export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const open = pathname === "/login" || pathname.startsWith("/api/auth") || pathname.startsWith("/api/cron/");
  if (open || req.cookies.get("jh_session")?.value) return NextResponse.next();
  if (pathname.startsWith("/api/")) return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  // Relative redirect: behind the proxy the request URL host is the internal one.
  return new NextResponse(null, { status: 307, headers: { location: "/login" } });
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg).*)"] };
