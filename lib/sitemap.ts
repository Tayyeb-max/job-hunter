import { allowedByRobots } from "./robots";
import { UA } from "./html";

/**
 * Sitemap-based discovery: fetch a sitemap (or sitemap index), collect job
 * URLs, and build job records from them. Titles come from the URL slug
 * (e.g. /jobs/158720-head-of-global-support -> "Head Of Global Support").
 * No page is fetched for the listing itself — the sitemap is the discovery
 * mechanism; details come from the job's own page when the user opens it.
 *
 * Only sitemaps that answer HTTP 200 and whose robots.txt permits the
 * paths are used.
 */

export interface SitemapJob {
  title: string;
  link: string;
  pubDate: string;
}

function slugToTitle(slug: string): string {
  return slug
    .replace(/^\d+-/, "")
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();
}

async function fetchXml(url: string): Promise<string | null> {
  if (!(await allowedByRobots(url))) return null;
  const res = await fetch(url, {
    headers: { ...UA, Accept: "application/xml, text/xml" },
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) return null;
  return res.text();
}

function extractLocs(xml: string): string[] {
  return [...xml.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/g)].map((m) => m[1].trim());
}

/**
 * Fetch a sitemap index or urlset and return up to `limit` job URLs.
 * `urlPattern` filters to job-detail URLs (e.g. /jobs/<id>-<slug>).
 */
export async function discoverFromSitemap(
  sitemapUrl: string,
  urlPattern: RegExp,
  limit = 40
): Promise<SitemapJob[]> {
  const indexXml = await fetchXml(sitemapUrl);
  if (!indexXml) return [];

  // Sitemap index -> fetch the first child sitemap that looks like jobs.
  let locs = extractLocs(indexXml);
  if (indexXml.includes("<sitemapindex")) {
    const child = locs.find((l) => /job/i.test(l)) ?? locs[0];
    if (!child) return [];
    const childXml = await fetchXml(child);
    if (!childXml) return [];
    locs = extractLocs(childXml);
  }

  const jobs: SitemapJob[] = [];
  for (const loc of locs) {
    if (!urlPattern.test(loc)) continue;
    const lastmod = "";
    const slug = loc.split("/").filter(Boolean).pop() ?? "";
    jobs.push({ title: slugToTitle(slug), link: loc, pubDate: lastmod });
    if (jobs.length >= limit) break;
  }
  return jobs;
}
