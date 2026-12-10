/**
 * Minimal robots.txt support: before fetching a page for HTML scraping or
 * email enrichment, check the site's robots.txt for `Disallow` rules that
 * apply to all user-agents (`User-agent: *`). Results are cached for 1h.
 *
 * This is a courtesy check, not a legal opinion — but if a site disallows
 * the path, Job Hunter does not fetch it.
 */

const cache = new Map<string, { rules: string[]; at: number }>();
const CACHE_MS = 60 * 60 * 1000;

async function getDisallows(origin: string): Promise<string[]> {
  const hit = cache.get(origin);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.rules;

  let rules: string[] = [];
  try {
    const res = await fetch(`${origin}/robots.txt`, {
      headers: { "User-Agent": "job-hunter/1.0 (personal job search tool)" },
      signal: AbortSignal.timeout(8000),
    });
    if (res.ok) {
      const text = await res.text();
      let applies = false;
      for (const rawLine of text.split(/\r?\n/)) {
        const line = rawLine.trim();
        if (/^user-agent:\s*\*/i.test(line)) {
          applies = true;
        } else if (/^user-agent:/i.test(line)) {
          applies = false;
        } else if (applies) {
          const m = line.match(/^disallow:\s*(\S+)/i);
          if (m && m[1]) rules.push(m[1]);
        }
      }
    }
  } catch {
    // robots.txt unreachable — fail open (no rules), the fetch itself may
    // still fail; never block the whole refresh on this.
  }
  cache.set(origin, { rules, at: Date.now() });
  return rules;
}

/** True if fetching `url` is not disallowed by the site's robots.txt. */
export async function allowedByRobots(url: string): Promise<boolean> {
  try {
    const u = new URL(url);
    const rules = await getDisallows(u.origin);
    for (const rule of rules) {
      if (rule === "/") return false;
      // Simple prefix match (robots.txt supports `*` wildcards; we treat
      // a rule as a plain prefix, which is conservative for our paths).
      const prefix = rule.replace(/\*/g, "");
      if (u.pathname.startsWith(prefix)) return false;
    }
    return true;
  } catch {
    return true;
  }
}
