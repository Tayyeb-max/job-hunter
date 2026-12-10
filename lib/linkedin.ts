import type { Profile } from "./types";

/**
 * LinkedIn has NO public RSS feed and blocks automated access, so Job Hunter
 * does not pretend to scrape it. Instead this module builds honest LinkedIn
 * Jobs search URLs from the CV (role + skills + location + remote) and lists
 * them as "check on LinkedIn" links — the user opens them logged in and
 * applies manually. See README for the full explanation.
 */

export interface LinkedInSearch {
  label: string;
  url: string;
}

const LINKEDIN_BASE = "https://www.linkedin.com/jobs/search/";

function buildUrl(params: Record<string, string>): string {
  const q = new URLSearchParams(params);
  return `${LINKEDIN_BASE}?${q.toString()}`;
}

/** f_WT=2 means "Remote" in LinkedIn's job search filters. */
export function buildLinkedInSearches(profile: Profile | null): LinkedInSearch[] {
  const skills = profile?.skills ?? [];
  const has = (s: string) => skills.includes(s);

  const roleKeywords = ["Full-Stack Developer", "Software Engineer"];
  if (has("laravel")) roleKeywords.push("Laravel Developer");
  if (has("react") || has("next.js")) roleKeywords.push("React Developer");
  if (has("node.js")) roleKeywords.push("Node.js Developer");

  const searches: LinkedInSearch[] = [];
  // Remote worldwide, past 24h, most recent first.
  for (const role of roleKeywords.slice(0, 3)) {
    searches.push({
      label: `${role} — Remote (past 24h)`,
      url: buildUrl({
        keywords: role,
        f_WT: "2",
        f_TPR: "r86400",
        sortBy: "DD",
      }),
    });
  }
  // Pakistan-based roles (onsite/hybrid included since the remote-only filter was dropped).
  searches.push({
    label: "Full-Stack Developer — Pakistan",
    url: buildUrl({
      keywords: "Full-Stack Developer",
      location: "Pakistan",
      f_TPR: "r604800",
      sortBy: "DD",
    }),
  });
  if (has("laravel")) {
    searches.push({
      label: "Laravel Developer — Pakistan",
      url: buildUrl({
        keywords: "Laravel Developer",
        location: "Pakistan",
        f_TPR: "r604800",
        sortBy: "DD",
      }),
    });
  }
  return searches;
}
