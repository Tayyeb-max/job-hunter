import * as cheerio from "cheerio";
import { allowedByRobots } from "./robots";
import { extractEmails } from "./extract";

export const UA = { "User-Agent": "job-hunter/1.0 (personal job search tool)" };

/**
 * HTML scraping with cheerio — only for allow-listed public pages whose
 * robots.txt permits the path. One fetcher per site, with a named selector
 * set, so a site redesign breaks one source instead of the whole refresh.
 */

export interface ScrapedJob {
  title: string;
  company: string;
  link: string;
  location: string;
  pubDate: string;
  description: string;
}

async function fetchHtml(url: string): Promise<string | null> {
  if (!(await allowedByRobots(url))) return null;
  const res = await fetch(url, {
    headers: { ...UA, Accept: "text/html,application/xhtml+xml" },
    redirect: "follow",
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) return null;
  return res.text();
}

/**
 * Jobicy public job list (https://jobicy.com/jobs/). robots.txt allows the
 * listing pages (only query-param searches are disallowed). Cards:
 * `li.joc-item[data-title][data-address]` > `a.joc-card-link` (title + URL),
 * `.joc-company`, `.joc-overline` (posted date like "Dec 4").
 */
export async function scrapeJobicyHtml(): Promise<ScrapedJob[]> {
  const html = await fetchHtml("https://jobicy.com/jobs/");
  if (!html) return [];
  const $ = cheerio.load(html);
  const jobs: ScrapedJob[] = [];
  $("li.joc-item").each((_, el) => {
    const $el = $(el);
    const link = $el.find("a.joc-card-link").attr("href") ?? "";
    const title =
      $el.find("a.joc-card-link").text().trim() ||
      $el.attr("data-title") ||
      "";
    if (!title || !link) return;
    jobs.push({
      title,
      company: $el.find(".joc-company").first().text().trim() || "Unknown",
      link: link.startsWith("http") ? link : `https://jobicy.com${link}`,
      location: $el.attr("data-address") ?? "",
      pubDate: $el.find(".joc-overline").first().text().trim(),
      description: `${title} — ${$el.find(".joc-company").first().text().trim()}`,
    });
  });
  return jobs;
}

/**
 * Extract contact emails from a page's HTML: `mailto:` links first (most
 * reliable), then a regex over the visible text. Used by the apply-page
 * enrichment step.
 */
export function extractEmailsFromHtml(html: string): string[] {
  const $ = cheerio.load(html);
  const mailtos: string[] = [];
  $('a[href^="mailto:"]').each((_, el) => {
    const href = $(el).attr("href") ?? "";
    const addr = href.replace(/^mailto:/i, "").split("?")[0].trim();
    if (addr) mailtos.push(addr);
  });
  const textEmails = extractEmails($("body").text());
  return [...new Set([...mailtos, ...textEmails])];
}
