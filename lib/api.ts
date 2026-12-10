import { NextResponse } from "next/server";
import { AuthError, requireUser } from "./auth";

type Ctx = { params: Record<string, string> };

/** Wrap a route handler: require a signed-in user, turn errors into JSON. */
export function guarded(fn: (req: Request, ctx: Ctx) => Promise<Response>) {
  return async (req: Request, ctx: Ctx): Promise<Response> => {
    try {
      await requireUser();
      return await fn(req, ctx);
    } catch (err) {
      if (err instanceof AuthError) return NextResponse.json({ error: "Not signed in." }, { status: 401 });
      console.error("[job-hunter] route error:", err);
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "Something went wrong." },
        { status: 500 }
      );
    }
  };
}
