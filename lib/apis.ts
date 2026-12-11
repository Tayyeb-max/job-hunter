import type { Job } from "./types";
import { buildJob, stripHtml } from "./rss";
import { UA } from "./html";

/**
 * Public JSON job APIs — all free, no key, no login. Patterns follow the
 * public documentation / open-source aggregators that use the same endpoints
 * (see README credits). Each fetcher maps the provider's JSON to our Job
 * shape. Providers that need a key or block anonymous access (The Muse from
 * this network, Adzuna, USAJOBS, Jooble, Findwork) are NOT used.
 */

async function fetchJson(url: string): Promise<unknown> {
  const res = await fetch(url, {
    headers: { ...UA, Accept: "application/json" },
    signal: AbortSignal.timeout(25000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

function salaryRange(min?: number | string | null, max?: number | string | null, currency = "$"): string {
  if (min && max) return `${currency}${Number(min).toLocaleString()}–${currency}${Number(max).toLocaleString()}`;
  if (min) return `${currency}${Number(min).toLocaleString()}+`;
  if (max) return `up to ${currency}${Number(max).toLocaleString()}`;
  return "";
}

/** RemoteOK — https://remoteok.com/api. NOTE: element [0] is a legal notice, not a job. */
export async function fetchRemoteOk(cvSkills: string[], sourceName: string): Promise<Job[]> {
  const data = (await fetchJson("https://remoteok.com/api")) as Record<string, unknown>[];
  const jobs: Job[] = [];
  for (const item of data.slice(1)) {
    const url = String(item.url ?? item.apply_url ?? "");
    if (!url) continue;
    const min = item.salary_min as number | undefined;
    const max = item.salary_max as number | undefined;
    const job = buildJob(
      {
        title: String(item.position ?? "Untitled role"),
        company: String(item.company ?? "Unknown"),
        link: url.startsWith("http") ? url : `https://remoteok.com${url}`,
        pubDate: String(item.date ?? ""),
        source: sourceName,
        description: stripHtml(String(item.description ?? "")),
      },
      cvSkills
    );
    job.salary = salaryRange(min, max);
    job.location = String(item.location ?? "");
    job.remote = true;
    jobs.push(job);
  }
  return jobs;
}

/** Arbeitnow — https://www.arbeitnow.com/api/job-board-api (300/page, EU-heavy). */
export async function fetchArbeitnow(cvSkills: string[], sourceName: string): Promise<Job[]> {
  const data = (await fetchJson("https://www.arbeitnow.com/api/job-board-api")) as {
    data: Record<string, unknown>[];
  };
  const jobs: Job[] = [];
  for (const item of data.data ?? []) {
    const url = String(item.url ?? "");
    if (!url) continue;
    const job = buildJob(
      {
        title: String(item.title ?? "Untitled role"),
        company: String(item.company_name ?? "Unknown"),
        link: url,
        pubDate: String(item.created_at ?? ""),
        source: sourceName,
        description: stripHtml(String(item.description ?? "")),
      },
      cvSkills
    );
    job.location = String(item.location ?? "");
    job.remote = Boolean(item.remote);
    jobs.push(job);
  }
  return jobs;
}

/** Remotive — https://remotive.com/api/remote-jobs (24h delayed; call sparingly). */
export async function fetchRemotive(cvSkills: string[], sourceName: string): Promise<Job[]> {
  const data = (await fetchJson("https://remotive.com/api/remote-jobs")) as {
    jobs: Record<string, unknown>[];
  };
  const jobs: Job[] = [];
  for (const item of data.jobs ?? []) {
    const url = String(item.url ?? "");
    if (!url) continue;
    const job = buildJob(
      {
        title: String(item.title ?? "Untitled role"),
        company: String(item.company_name ?? "Unknown"),
        link: url,
        pubDate: String(item.publication_date ?? ""),
        source: sourceName,
        description: stripHtml(String(item.description ?? "")),
      },
      cvSkills
    );
    job.salary = String(item.salary ?? "");
    job.location = String(item.candidate_required_location ?? "");
    job.remote = true;
    jobs.push(job);
  }
  return jobs;
}

/** Jobicy API v2 — https://jobicy.com/api/v2/remote-jobs (also has RSS). */
export async function fetchJobicyApi(cvSkills: string[], sourceName: string): Promise<Job[]> {
  const data = (await fetchJson("https://jobicy.com/api/v2/remote-jobs?count=100")) as {
    jobs: Record<string, unknown>[];
  };
  const jobs: Job[] = [];
  for (const item of data.jobs ?? []) {
    const url = String(item.url ?? "");
    if (!url) continue;
    const job = buildJob(
      {
        title: String(item.jobTitle ?? "Untitled role"),
        company: String(item.companyName ?? "Unknown"),
        link: url,
        pubDate: String(item.pubDate ?? ""),
        source: sourceName,
        description: stripHtml(String(item.jobDescription ?? item.jobExcerpt ?? "")),
      },
      cvSkills
    );
    job.location = String(item.jobGeo ?? "");
    job.remote = true;
    jobs.push(job);
  }
  return jobs;
}

/**
 * Himalayas API — https://himalayas.app/jobs/api. Newest first, cursor paging.
 * Walks back up to ~31 days (max 60 pages of 20) instead of only the first page.
 */
export async function fetchHimalayasApi(cvSkills: string[], sourceName: string): Promise<Job[]> {
  const jobs: Job[] = [];
  const oldest = Date.now() - 31 * 86400_000;
  let cursor = "";
  for (let page = 0; page < 60; page++) {
    const data = (await fetchJson(`https://himalayas.app/jobs/api?limit=20${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`)) as {
      jobs?: Record<string, unknown>[];
      nextCursor?: string;
    };
    let tooOld = false;
    for (const item of data.jobs ?? []) {
      const url = String(item.applicationLink ?? item.guid ?? "");
      if (!url) continue;
      const raw = item.pubDate;
      const ms = typeof raw === "number" ? (raw < 1e12 ? raw * 1000 : raw) : Date.parse(String(raw ?? ""));
      if (!Number.isNaN(ms) && ms < oldest) { tooOld = true; continue; }
      const job = buildJob(
        {
          title: String(item.title ?? "Untitled role"),
          company: String(item.companyName ?? "Unknown"),
          link: url.startsWith("http") ? url : `https://himalayas.app${url}`,
          pubDate: Number.isNaN(ms) ? "" : new Date(ms).toISOString(),
          source: sourceName,
          description: stripHtml(String(item.description ?? item.excerpt ?? "")),
        },
        cvSkills
      );
      const currency = item.currency === "USD" ? "$" : String(item.currency ?? "$");
      job.salary = salaryRange(item.minSalary as number | null, item.maxSalary as number | null, currency);
      const restrictions = item.locationRestrictions as string[] | undefined;
      job.location = restrictions?.length ? restrictions.join(", ") : "Worldwide";
      job.remote = true;
      jobs.push(job);
    }
    if (tooOld || !data.nextCursor) break;
    cursor = data.nextCursor;
  }
  return jobs;
}

/** Working Nomads — https://www.workingnomads.com/api/exposed_jobs/ (public JSON feed). */
export async function fetchWorkingNomads(cvSkills: string[], sourceName: string): Promise<Job[]> {
  const data = (await fetchJson("https://www.workingnomads.com/api/exposed_jobs/")) as Record<string, unknown>[];
  return data
    .filter((x) => x.url && x.title)
    .map((x) => {
      const job = buildJob(
        {
          title: String(x.title),
          company: String(x.company_name ?? "Unknown"),
          link: String(x.url),
          pubDate: String(x.pub_date ?? ""),
          source: sourceName,
          description: stripHtml(String(x.description ?? "")),
        },
        cvSkills
      );
      job.location = String(x.location ?? "");
      job.remote = true;
      return job;
    });
}

/**
 * LinkedIn public job search (the logged-out "jobs-guest" endpoint that the public
 * jobs page itself calls). No account is used. Requests are spaced out and the run
 * stops at the first 429 so the IP is not hammered.
 */
const LI_QUERIES = ["full stack developer", "laravel developer", "next.js developer", "node.js developer", "react developer", "php developer", "mern stack developer", "software engineer"];
const LI_PLACES: { location: string; extra: string }[] = [
  { location: "Pakistan", extra: "" }, // on-site, hybrid and remote roles in Pakistan
  { location: "Worldwide", extra: "&f_WT=2" }, // remote roles open worldwide
];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const decode = (t: string) => t.replace(/&amp;/g, "&").replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, " ").trim();

export async function fetchLinkedInGuest(cvSkills: string[], sourceName: string): Promise<Job[]> {
  const jobs: Job[] = [];
  const seen = new Set<string>();
  const headers = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    "Accept-Language": "en-US,en;q=0.9",
  };
  outer: for (const place of LI_PLACES) {
    for (const q of LI_QUERIES) {
      for (let start = 0; start < 100; start += 25) {
        const url = `https://www.linkedin.com/jobs-guest/jobs/api/seeMoreJobSearchResults/search?keywords=${encodeURIComponent(q)}&location=${encodeURIComponent(place.location)}&f_TPR=r2592000${place.extra}&start=${start}`;
        const res = await fetch(url, { headers, signal: AbortSignal.timeout(20000) });
        if (res.status === 429) break outer; // throttled: stop the whole run, try again next refresh
        if (!res.ok) break;
        const html = await res.text();
        const cards = html.split(/<li[\s>]/).slice(1);
        if (!cards.length) break;
        for (const c of cards) {
          const link = c.match(/base-card__full-link[^>]*href="([^"?]+)/)?.[1];
          const title = c.match(/base-search-card__title[^>]*>([\s\S]*?)</)?.[1];
          const company = c.match(/base-search-card__subtitle[\s\S]*?<a[^>]*>([\s\S]*?)</)?.[1] ?? c.match(/base-search-card__subtitle[^>]*>([\s\S]*?)</)?.[1];
          const location = c.match(/job-search-card__location[^>]*>([\s\S]*?)</)?.[1];
          const date = c.match(/datetime="([^"]+)"/)?.[1];
          if (!link || !title || seen.has(link)) continue;
          seen.add(link);
          const loc = decode(location ?? place.location);
          const job = buildJob(
            { title: decode(title), company: decode(company ?? "Unknown"), link, pubDate: date ?? "", source: sourceName, description: `${decode(title)}. Location: ${loc}.` },
            cvSkills
          );
          job.location = loc;
          job.remote = place.extra !== "" || /remote/i.test(loc);
          jobs.push(job);
        }
        if (cards.length < 10) break;
        await sleep(2500 + Math.random() * 2000);
      }
    }
  }
  return jobs;
}

/** Remote First Jobs — https://remotefirstjobs.com/api/search-jobs (credit required). */
export async function fetchRemoteFirstJobs(cvSkills: string[], sourceName: string): Promise<Job[]> {
  const data = (await fetchJson(
    "https://remotefirstjobs.com/api/search-jobs?category=software_development"
  )) as { jobs: Record<string, unknown>[] };
  const jobs: Job[] = [];
  for (const item of data.jobs ?? []) {
    const url = String(item.url ?? "");
    if (!url) continue;
    const job = buildJob(
      {
        title: String(item.title ?? "Untitled role"),
        company: String(item.company_name ?? "Unknown"),
        link: url,
        pubDate: String(item.published_at ?? ""),
        source: sourceName,
        description: stripHtml(String(item.description ?? "")),
      },
      cvSkills
    );
    job.salary = salaryRange(
      item.salary_min as number | undefined,
      item.salary_max as number | undefined
    );
    const locations = item.locations as string[] | undefined;
    job.location = locations?.length ? locations.join(", ") : "";
    job.remote = true;
    jobs.push(job);
  }
  return jobs;
}

/** Greenhouse public job-board API — one board token per company (no key). */
export const GREENHOUSE_BOARDS: { board: string; label: string }[] = [
  { board: "gitlab", label: "GitLab" },
  { board: "stripe", label: "Stripe" },
  { board: "carrotfertility", label: "Carrot Fertility" },
];

export async function fetchGreenhouseBoard(
  board: string,
  label: string,
  cvSkills: string[],
  sourceName: string
): Promise<Job[]> {
  const data = (await fetchJson(
    `https://boards-api.greenhouse.io/v1/boards/${board}/jobs?content=true`
  )) as { jobs: Record<string, unknown>[] };
  const jobs: Job[] = [];
  for (const item of data.jobs ?? []) {
    const url = String(item.absolute_url ?? "");
    if (!url) continue;
    const location = item.location as { name?: string } | undefined;
    const job = buildJob(
      {
        title: String(item.title ?? "Untitled role"),
        company: label,
        link: url,
        pubDate: String(item.first_published ?? item.updated_at ?? ""),
        source: sourceName,
        description: stripHtml(String(item.content ?? "")),
      },
      cvSkills
    );
    job.location = location?.name ?? "";
    job.remote = /remote/i.test(job.location);
    jobs.push(job);
  }
  return jobs;
}
