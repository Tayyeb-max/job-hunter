import { NextResponse } from "next/server";
import { readStore } from "@/lib/store";
import { buildLinkedInSearches } from "@/lib/linkedin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/linkedin — LinkedIn Jobs search links built from the CV.
 * LinkedIn has no public RSS feed and blocks automated access, so these are
 * "check on LinkedIn" links for manual use — nothing is scraped or applied
 * automatically. See README.
 */
export async function GET() {
  const store = await readStore();
  return NextResponse.json({
    searches: buildLinkedInSearches(store.profile),
    hasProfile: Boolean(store.profile),
    note: "LinkedIn needs manual login/apply — it blocks automated access and has no public RSS feed.",
  });
}
