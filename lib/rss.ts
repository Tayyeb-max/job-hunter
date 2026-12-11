import Parser from "rss-parser";
import type { Job } from "./types";
import { cleanEmails, extractEmails, extractLocation, extractSalary, matchScore } from "./extract";
import { fetchRemoteOk, fetchArbeitnow, fetchRemotive, fetchJobicyApi, fetchHimalayasApi, fetchRemoteFirstJobs, fetchGreenhouseBoard, fetchWorkingNomads, fetchLinkedInGuest, fetchWorkable, fetchLaraJobs, fetchHimalayasSearch, fetchNoFluffJobs, fetchLandingJobs, fetchNoDesk } from "./apis";
import { scrapeJobicyHtml, extractEmailsFromHtml } from "./html";
import { discoverFromSitemap } from "./sitemap";
import { allowedByRobots } from "./robots";
import { fetchAtsBoards } from "./ats";
import { evaluateJob } from "./filters";

export interface FeedSource {
  name: string;
  url: string;
  kind: "rss" | "github" | "hn" | "json" | "html" | "sitemap" | "ats";
  /** Minimum time between fetches of this source (respects provider terms). */
  minIntervalMs: number;
  /** Extra info for the fetcher (API key name, board, sitemap pattern...). */
  meta?: Record<string, string>;
}

const HOUR = 60 * 60 * 1000;

/**
 * Every source below was verified live on 10 Dec 2026 (HTTP 200).
 * Sources that were checked and EXCLUDED (see README for reasons):
 * - RemoteOK RSS — HTTP 410 (feed removed)
 * - Working Nomads RSS — HTTP 404
 * - Remote.co feed — unreachable
 * - Remotive RSS — HTTP 404
 * - Dice RSS — URL now returns the HTML search app, not RSS (feed dead)
 * - Himalayas API — HTTP 404 (RSS works, API does not)
 * - Stack Overflow Jobs — shut down in 2022, no feed exists
 */
export const FEED_SOURCES: FeedSource[] = [
  // --- RSS feeds (verified HTTP 200, 10 Dec 2026) ---
  { name: "We Work Remotely — Programming", url: "https://weworkremotely.com/categories/remote-programming-jobs.rss", kind: "rss", minIntervalMs: 15 * 60 * 1000 },
  { name: "We Work Remotely — Full-Stack", url: "https://weworkremotely.com/categories/remote-full-stack-programming-jobs.rss", kind: "rss", minIntervalMs: 15 * 60 * 1000 },
  { name: "We Work Remotely — Front-End", url: "https://weworkremotely.com/categories/remote-front-end-programming-jobs.rss", kind: "rss", minIntervalMs: 15 * 60 * 1000 },
  { name: "We Work Remotely — Back-End", url: "https://weworkremotely.com/categories/remote-back-end-programming-jobs.rss", kind: "rss", minIntervalMs: 15 * 60 * 1000 },
  { name: "We Work Remotely — All Jobs", url: "https://weworkremotely.com/remote-jobs.rss", kind: "rss", minIntervalMs: 15 * 60 * 1000 },
  { name: "Jobicy (RSS)", url: "https://jobicy.com/feed/job_feed", kind: "rss", minIntervalMs: 15 * 60 * 1000 },
  { name: "Himalayas (RSS)", url: "https://himalayas.app/jobs/rss", kind: "rss", minIntervalMs: 15 * 60 * 1000 },
  { name: "Jobspresso", url: "https://jobspresso.co/feed/", kind: "rss", minIntervalMs: 15 * 60 * 1000 },
  // --- Public JSON APIs (free, no key — see lib/apis.ts) ---
  { name: "RemoteOK (API)", url: "https://remoteok.com/api", kind: "json", minIntervalMs: 15 * 60 * 1000, meta: { api: "remoteok" } },
  { name: "Arbeitnow (API)", url: "https://www.arbeitnow.com/api/job-board-api", kind: "json", minIntervalMs: 15 * 60 * 1000, meta: { api: "arbeitnow" } },
  { name: "Remotive (API)", url: "https://remotive.com/api/remote-jobs", kind: "json", minIntervalMs: 6 * HOUR, meta: { api: "remotive" } },
  { name: "Jobicy (API)", url: "https://jobicy.com/api/v2/remote-jobs?count=100", kind: "json", minIntervalMs: 15 * 60 * 1000, meta: { api: "jobicy" } },
  { name: "Himalayas (API)", url: "https://himalayas.app/jobs/api?limit=100", kind: "json", minIntervalMs: 15 * 60 * 1000, meta: { api: "himalayas" } },
  { name: "Remote First Jobs (API)", url: "https://remotefirstjobs.com/api/search-jobs?category=software_development", kind: "json", minIntervalMs: 15 * 60 * 1000, meta: { api: "remotefirstjobs" } },
  // --- ATS public board APIs (per-company, no key) ---
  { name: "Workable job search (Pakistan + remote)", url: "https://jobs.workable.com/api/v1/jobs", kind: "json", minIntervalMs: 30 * 60 * 1000, meta: { api: "workable" } },
  { name: "NoDesk (remote, worldwide)", url: "https://nodesk.co/sitemap-jobs.xml", kind: "json", minIntervalMs: 2 * HOUR, meta: { api: "nodesk" } },
  { name: "NoFluffJobs (Europe)", url: "https://nofluffjobs.com/api/posting", kind: "json", minIntervalMs: HOUR, meta: { api: "nofluff" } },
  { name: "Landing.jobs (Europe, relocation)", url: "https://landing.jobs/api/v1/jobs", kind: "json", minIntervalMs: HOUR, meta: { api: "landing" } },
  { name: "Berlin Startup Jobs", url: "https://berlinstartupjobs.com/engineering/feed/", kind: "rss", minIntervalMs: HOUR, meta: { location: "Berlin, Germany" } },
  { name: "LaraJobs (Laravel/PHP)", url: "https://larajobs.com/api/jobs", kind: "json", minIntervalMs: 15 * 60 * 1000, meta: { api: "larajobs" } },
  { name: "Himalayas keyword search", url: "https://himalayas.app/jobs/api/search", kind: "json", minIntervalMs: HOUR, meta: { api: "himalayas-search" } },
  { name: "Working Nomads (API)", url: "https://www.workingnomads.com/api/exposed_jobs/", kind: "json", minIntervalMs: 15 * 60 * 1000, meta: { api: "workingnomads" } },
  { name: "LinkedIn (public search: Pakistan + worldwide remote)", url: "https://www.linkedin.com/jobs-guest/jobs/api/seeMoreJobSearchResults/search", kind: "json", minIntervalMs: 3 * HOUR, meta: { api: "linkedin" } },
  { name: "Company boards (Greenhouse, Lever, Ashby)", url: "https://boards-api.greenhouse.io", kind: "ats", minIntervalMs: 3 * HOUR, meta: { ats: "boards" } },
  // --- GitHub + Hacker News (public APIs) ---
  { name: "GitHub — velrino/jobs (worldwide)", url: "https://api.github.com/repos/velrino/jobs/issues", kind: "github", minIntervalMs: 15 * 60 * 1000 },
  { name: "Hacker News — Who is hiring? (Dec 2026)", url: "https://hn.algolia.com/api/v1/search", kind: "hn", minIntervalMs: 6 * HOUR },
  // --- HTML scraping (cheerio, robots.txt-checked allow-list) ---
  { name: "Jobicy (HTML)", url: "https://jobicy.com/jobs/", kind: "html", minIntervalMs: 15 * 60 * 1000, meta: { scraper: "jobicy" } },
  // --- Sitemap discovery ---
  { name: "Jobicy (sitemap)", url: "https://jobicy.com/sitemap.xml", kind: "sitemap", minIntervalMs: 6 * HOUR, meta: { pattern: "/jobs/\d+-" } },
  { name: "RemoteOK (sitemap)", url: "https://remoteok.com/sitemap.xml", kind: "sitemap", minIntervalMs: 6 * HOUR, meta: { pattern: "/remote-jobs/" } },
];

const UA = { "User-Agent": "job-hunter/1.0 (personal job search tool)" };

const parser = new Parser({
  headers: { ...UA, Accept: "application/rss+xml, application/xml, text/xml, */*" },
  timeout: 20000,
});

function slugify(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);
}

export function stripHtml(html: string): string {
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

export function buildJob(
  opts: {
    title: string;
    company: string;
    link: string;
    pubDate: string;
    source: string;
    description: string;
  },
  cvSkills: string[]
): Job {
  const jobText = `${opts.title} ${opts.description}`;
  const { score, matched } = matchScore(jobText, cvSkills);
  const emails = cleanEmails(extractEmails(opts.description), opts.link);
  const { location, remote } = extractLocation(jobText);
  return {
    id: `${slugify(opts.title)}-${slugify(opts.link)}`.slice(0, 120),
    title: opts.title,
    company: opts.company.trim() || "Unknown",
    link: opts.link,
    pubDate: opts.pubDate,
    source: opts.source,
    description: opts.description.slice(0, 4000),
    emails,
    emailSource: emails.length > 0 ? "posting" : "none",
    location,
    remote,
    salary: extractSalary(jobText),
    score,
    matchedSkills: matched,
    status: "found",
    foundAt: new Date().toISOString(),
  };
}

async function fetchRss(source: FeedSource, cvSkills: string[]): Promise<Job[]> {
  let feed: Awaited<ReturnType<typeof parser.parseURL>>;
  try {
    feed = await parser.parseURL(source.url);
  } catch (err) {
    // Lenient fallback: some feeds (e.g. Dice) ship malformed XML that
    // rss-parser rejects. Parse <item> blocks with regex instead.
    console.warn(`[job-hunter] ${source.name}: rss-parser failed (${err instanceof Error ? err.message : String(err)}), trying regex fallback`);
    return fetchRssLenient(source, cvSkills);
  }
  const jobs: Job[] = [];
  for (const item of feed.items ?? []) {
    const link = item.link ?? "";
    if (!link) continue;
    const raw = item.contentSnippet ?? item.content ?? item.summary ?? "";
    let company =
      (item as { creator?: string }).creator ||
      (item as { author?: string }).author ||
      feed.title ||
      source.name;
    let title = item.title ?? "Untitled role";
    // WWR's RSS carries no company field (it puts the feed name there) and
    // prefixes the real company in the title: "Lemon.io: Senior Magento Developer".
    if (/we work remotely/i.test(String(company)) && title.includes(": ")) {
      const [maybeCompany, ...rest] = title.split(": ");
      if (maybeCompany.length < 60) {
        company = maybeCompany;
        title = rest.join(": ");
      }
    }
    jobs.push(
      buildJob(
        {
          title,
          company: String(company),
          link,
          pubDate: item.pubDate ?? item.isoDate ?? "",
          source: source.name,
          description: stripHtml(raw),
        },
        cvSkills
      )
    );
  }
  return jobs;
}

/** Regex fallback for malformed RSS: pull <item> blocks out of raw XML. */
async function fetchRssLenient(source: FeedSource, cvSkills: string[]): Promise<Job[]> {
  const res = await fetch(source.url, {
    headers: { ...UA, Accept: "application/rss+xml, application/xml, text/xml, */*" },
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const xml = await res.text();
  const jobs: Job[] = [];
  const unescape = (s: string) =>
    s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'");
  const tag = (block: string, name: string) => {
    const m = block.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, "i"));
    return m ? unescape(m[1].trim()) : "";
  };
  for (const block of xml.match(/<item[\s>][\s\S]*?<\/item>/gi) ?? []) {
    const link = tag(block, "link") || tag(block, "guid");
    if (!link) continue;
    jobs.push(
      buildJob(
        {
          title: tag(block, "title") || "Untitled role",
          company: source.name,
          link,
          pubDate: tag(block, "pubDate"),
          source: source.name,
          description: stripHtml(tag(block, "description")),
        },
        cvSkills
      )
    );
  }
  if (jobs.length === 0) throw new Error("regex fallback found no <item> blocks");
  return jobs;
}

interface GithubIssue {
  title: string;
  html_url: string;
  created_at: string;
  body?: string;
  labels?: { name: string }[];
  user?: { login: string };
}

/** velrino/jobs: job postings as GitHub issues. Keep worldwide + remote ones. */
async function fetchGithubJobs(source: FeedSource, cvSkills: string[]): Promise<Job[]> {
  const res = await fetch(
    `${source.url}?state=open&per_page=100`,
    { headers: { ...UA, Accept: "application/vnd.github+json" }, signal: AbortSignal.timeout(20000) }
  );
  if (!res.ok) throw new Error(`GitHub API returned ${res.status}`);
  const issues = (await res.json()) as GithubIssue[];
  const jobs: Job[] = [];
  for (const issue of issues) {
    const labels = (issue.labels ?? []).map((l) => l.name.toLowerCase());
    const isWorldwide = labels.some((l) => l.includes("worldwide"));
    const isRemote = labels.some((l) => l.includes("remote"));
    // Skip clearly region-locked postings; keep worldwide/remote (or unlabelled) ones.
    if (labels.length > 0 && !isWorldwide && !isRemote) continue;
    const body = stripHtml(issue.body ?? "");
    // The apply link is usually inside the issue body.
    const linkMatch = body.match(/https?:\/\/[^\s)]+/);
    jobs.push(
      buildJob(
        {
          title: issue.title,
          company: (issue.title.match(/^\s*\[([^\]]{2,60})\]/)?.[1] ?? issue.user?.login ?? "via velrino/jobs").trim(),
          link: linkMatch ? linkMatch[0] : issue.html_url,
          pubDate: issue.created_at,
          source: source.name,
          description: body,
        },
        cvSkills
      )
    );
  }
  return jobs;
}

interface HnStory {
  objectID: string;
}
interface HnItem {
  children?: { text?: string; id: number; author?: string }[];
}

/**
 * Hacker News "Ask HN: Who is hiring?" — find the December 2026 thread via
 * Algolia, then scan its top-level comments for full-stack / remote keywords.
 */
async function fetchHnJobs(source: FeedSource, cvSkills: string[]): Promise<Job[]> {
  const search = await fetch(
    `${source.url}?tags=story&query=${encodeURIComponent("Ask HN: Who is hiring? (December 2026)")}`,
    { headers: UA, signal: AbortSignal.timeout(20000) }
  );
  if (!search.ok) throw new Error(`HN search returned ${search.status}`);
  const data = (await search.json()) as { hits: HnStory[] };
  const story = data.hits?.[0];
  if (!story) return [];

  const itemRes = await fetch(`https://hn.algolia.com/api/v1/items/${story.objectID}`, {
    headers: UA,
    signal: AbortSignal.timeout(20000),
  });
  if (!itemRes.ok) throw new Error(`HN item fetch returned ${itemRes.status}`);
  const item = (await itemRes.json()) as HnItem;

  const keywords = ["full-stack", "fullstack", "full stack", "react", "node", "laravel", "next.js", "typescript", "php"];
  const jobs: Job[] = [];
  for (const comment of item.children ?? []) {
    const text = stripHtml(comment.text ?? "");
    if (!text) continue;
    const lower = text.toLowerCase();
    if (!lower.includes("remote")) continue;
    if (!keywords.some((k) => lower.includes(k))) continue;
    // First line is usually "Company | Role | Location".
    const firstLine = text.split("\n")[0]?.slice(0, 160) ?? "HN hiring comment";
    jobs.push(
      buildJob(
        {
          title: firstLine,
          company: comment.author ?? "Hacker News",
          link: `https://news.ycombinator.com/item?id=${comment.id}`,
          pubDate: "",
          source: source.name,
          description: text.slice(0, 4000),
        },
        cvSkills
      )
    );
    if (jobs.length >= 30) break;
  }
  return jobs;
}


const lastFetchAt = new Map<string, number>();
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Route one source to its fetcher by kind. */
async function fetchSource(source: FeedSource, cvSkills: string[]): Promise<Job[]> {
  switch (source.kind) {
    case "rss":
      return fetchRss(source, cvSkills);
    case "github":
      return fetchGithubJobs(source, cvSkills);
    case "hn":
      return fetchHnJobs(source, cvSkills);
    case "json": {
      switch (source.meta?.api) {
        case "remoteok": return fetchRemoteOk(cvSkills, source.name);
        case "arbeitnow": return fetchArbeitnow(cvSkills, source.name);
        case "remotive": return fetchRemotive(cvSkills, source.name);
        case "jobicy": return fetchJobicyApi(cvSkills, source.name);
        case "himalayas": return fetchHimalayasApi(cvSkills, source.name);
        case "remotefirstjobs": return fetchRemoteFirstJobs(cvSkills, source.name);
        case "workable": return fetchWorkable(cvSkills, source.name);
        case "nodesk": return fetchNoDesk(cvSkills, source.name);
        case "nofluff": return fetchNoFluffJobs(cvSkills, source.name);
        case "landing": return fetchLandingJobs(cvSkills, source.name);
        case "larajobs": return fetchLaraJobs(cvSkills, source.name);
        case "himalayas-search": return fetchHimalayasSearch(cvSkills, source.name);
        case "workingnomads": return fetchWorkingNomads(cvSkills, source.name);
        case "linkedin": return fetchLinkedInGuest(cvSkills, source.name);
        default: return [];
      }
    }
    case "ats": {
      if (source.meta?.ats === "boards") return fetchAtsBoards(cvSkills, source.name);
      if (source.meta?.ats === "greenhouse") {
        return fetchGreenhouseBoard(source.meta.board ?? "", source.meta.label ?? "", cvSkills, source.name);
      }
      return [];
    }
    case "html": {
      if (source.meta?.scraper === "jobicy") {
        const scraped = await scrapeJobicyHtml();
        return scraped.map((j) =>
          buildJob({ title: j.title, company: j.company, link: j.link, pubDate: j.pubDate, source: source.name, description: j.description }, cvSkills)
        );
      }
      return [];
    }
    case "sitemap": {
      const pattern = new RegExp(source.meta?.pattern ?? "/jobs/");
      const found = await discoverFromSitemap(source.url, pattern);
      return found.map((j) =>
        buildJob({ title: j.title, company: "via sitemap", link: j.link, pubDate: j.pubDate, source: source.name, description: j.title }, cvSkills)
      );
    }
    default:
      return [];
  }
}

export interface FetchResult {
  jobs: Job[];
  fetched: number;
  errors: { source: string; error: string }[];
}

/** Fetch every source (RSS + GitHub + HN) and match against the CV skills. */
export async function fetchJobsFromFeeds(cvSkills: string[]): Promise<FetchResult> {
  const jobs: Job[] = [];
  const errors: { source: string; error: string }[] = [];
  let fetched = 0;

  for (const source of FEED_SOURCES) {
    // Per-source rate limiting: skip sources fetched too recently
    // (respects provider terms, e.g. Remotive asks for <= 4 calls/day).
    const last = lastFetchAt.get(source.name) ?? 0;
    if (Date.now() - last < source.minIntervalMs) continue;
    lastFetchAt.set(source.name, Date.now());
    try {
      const found = await fetchSource(source, cvSkills);
      for (const j of found) {
        // A regional board (e.g. Berlin Startup Jobs) lists the place once for the whole feed.
        if (source.meta?.location && !j.remote) j.location = source.meta.location;
        // "Role // Company" titles.
        const m = j.title.match(/^(.*?)\s+\/\/\s+(.+)$/);
        if (m && source.meta?.location) { j.title = m[1].trim(); j.company = m[2].trim(); }
      }
      fetched += found.length;
      jobs.push(...found);
    } catch (err) {
      errors.push({ source: source.name, error: err instanceof Error ? err.message : String(err) });
    }
    // Small pause between sources so no provider is hammered.
    await sleep(300);
  }

  jobs.sort((a, b) => b.score - a.score);
  return { jobs, fetched, errors };
}

/**
 * Enrichment: for jobs with no email in the posting, fetch the public apply
 * page and look for a contact email there. Best-effort, bounded, slow pages
 * are skipped. Only runs for decent matches to keep refreshes fast.
 */
export async function enrichEmailsFromApplyPages(jobs: Job[]): Promise<void> {
  // Every job that passes the filters (30-day window) and has no email yet, newest first.
  const targets = jobs
    .filter((j) => j.emails.length === 0 && evaluateJob(j, 30).eligible)
    .sort((a, b) => (Date.parse(b.pubDate) || 0) - (Date.parse(a.pubDate) || 0));
  // Spread the 250 lookups over all sources so one huge board cannot use them all.
  const perSource = new Map<string, number>();
  const picked = targets.filter((j) => {
    const n = perSource.get(j.source) ?? 0;
    if (n >= 25) return false;
    perSource.set(j.source, n + 1);
    return true;
  });
  targets.length = 0;
  targets.push(...picked.slice(0, 250));
  const CONCURRENCY = 10;
  let index = 0;

  async function worker() {
    while (index < targets.length) {
      const job = targets[index++];
      try {
        // Respect robots.txt before fetching an employer's apply page.
        if (!(await allowedByRobots(job.link))) continue;
        const res = await fetch(job.link, {
          headers: { ...UA, Accept: "text/html,application/xhtml+xml" },
          redirect: "follow",
          signal: AbortSignal.timeout(8000),
        });
        if (!res.ok) continue;
        const html = await res.text();
        // cheerio: mailto: links first, then regex over visible text.
        const emails = cleanEmails(extractEmailsFromHtml(html), job.link);
        if (emails.length > 0) {
          job.emails = emails;
          job.emailSource = "apply-page";
        }
      } catch {
        // Page unreachable / slow / bot-blocked — leave as "not found".
      }
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
}
