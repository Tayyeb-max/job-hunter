import * as cheerio from "cheerio";
import type { PortfolioInfo } from "./types";

/** Read the public portfolio page and pull out the title, description and project names. */
export async function scrapePortfolio(url: string): Promise<PortfolioInfo> {
  if (!/^https?:\/\//i.test(url)) throw new Error("Portfolio link must start with https://");
  const res = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0 (JobHunter portfolio reader)", Accept: "text/html" },
    redirect: "follow",
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) throw new Error(`Portfolio returned HTTP ${res.status}.`);
  const html = await res.text();
  const $ = cheerio.load(html);
  const title = $("title").first().text().trim();
  const description =
    $('meta[name="description"]').attr("content")?.trim() ||
    $('meta[property="og:description"]').attr("content")?.trim() ||
    "";
  const names = new Set<string>();
  $("h2, h3").each((_, el) => {
    const t = $(el).text().replace(/\s+/g, " ").trim();
    if (t.length >= 3 && t.length <= 60) names.add(t);
  });
  return {
    url,
    title,
    description,
    projects: [...names].slice(0, 24),
    fetchedAt: new Date().toISOString(),
  };
}
