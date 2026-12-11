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

/**
 * Workable's public job search (jobs.workable.com) covers every company that posts
 * on Workable, and it can filter by country, so Pakistan on-site / hybrid / remote
 * roles show up here. Keeps Pakistan-located roles and roles with no country limit.
 */
const WORLD_COUNTRIES = [
  "Germany", "Netherlands", "United Arab Emirates", "Saudi Arabia", "Qatar", "Kuwait", "Bahrain", "Oman", "United Kingdom", "Ireland",
  "Canada", "Australia", "New Zealand", "Singapore", "Malaysia", "Turkey", "Egypt", "Jordan", "Spain", "Portugal", "France", "Italy",
  "Poland", "Sweden", "Norway", "Denmark", "Finland", "Switzerland", "Austria", "Belgium", "Czechia", "Romania", "Estonia", "Lithuania",
  "United States", "India", "Brazil", "Mexico", "Philippines", "Nigeria", "Kenya", "South Africa", "Japan", "Hong Kong",
];
const WK_QUERIES = ["full stack developer", "laravel", "php developer", "node.js", "next.js", "react developer", "mern", "backend developer", "frontend developer", "web developer", "software engineer"];
export async function fetchWorkable(cvSkills: string[], sourceName: string): Promise<Job[]> {
  const seen = new Set<string>();
  const out: Job[] = [];
  const searches: { q: string; extra: string }[] = [];
  for (const q of WK_QUERIES) {
    searches.push({ q, extra: "&location=Pakistan" });
    searches.push({ q, extra: "&workplace=remote" });
  }
  // Countries where an English-speaking developer can reasonably relocate to work on-site.
  for (const c of WORLD_COUNTRIES) {
    for (const q of ["full stack developer", "software engineer", "backend developer"]) searches.push({ q, extra: `&location=${encodeURIComponent(c)}` });
  }
  for (const { q, extra } of searches) {
    let token = "";
    for (let page = 0; page < (extra.includes("Pakistan") || extra.includes("remote") ? 6 : 2); page++) {
      let data: { jobs?: Record<string, any>[]; nextPageToken?: string };
      try {
        data = (await fetchJson(`https://jobs.workable.com/api/v1/jobs?query=${encodeURIComponent(q)}${extra}${token ? `&pageToken=${encodeURIComponent(token)}` : ""}`)) as typeof data;
      } catch {
        break;
      }
      for (const x of data.jobs ?? []) {
        const country = String(x.location?.countryName ?? "");
        const dedupe = `${x.company?.title}|${x.title}`.toLowerCase();
        if (!x.url || seen.has(x.url) || seen.has(dedupe)) continue;
        seen.add(x.url);
        seen.add(dedupe);
        const where = [x.location?.city, country].filter(Boolean).join(", ") || "Worldwide";
        const job = buildJob(
          {
            title: String(x.title),
            company: String(x.company?.title ?? "Unknown"),
            link: String(x.url),
            pubDate: String(x.created ?? x.updated ?? ""),
            source: sourceName,
            description: `${stripHtml(String(x.description ?? ""))} Location: ${where}. ${x.workplace ?? ""}`,
          },
          cvSkills
        );
        job.location = `${where}${x.workplace ? ` (${String(x.workplace).replace("_", "-")})` : ""}`;
        job.remote = x.workplace === "remote";
        out.push(job);
      }
      token = data.nextPageToken ?? "";
      if (!token) break;
    }
  }
  return out;
}

/** LaraJobs (Laravel / PHP jobs) — the public JSON that Laravel News embeds. */
export async function fetchLaraJobs(cvSkills: string[], sourceName: string): Promise<Job[]> {
  const data = (await fetchJson("https://larajobs.com/api/jobs")) as { data?: Record<string, any>[] };
  return (data.data ?? [])
    .filter((x) => x.url && x.title)
    .map((x) => {
      const tags = (x.tags ?? []).map((t: { name: string }) => t.name).join(", ");
      const job = buildJob(
        {
          title: String(x.title),
          company: String(x.organization ?? "Unknown"),
          link: String(x.url).replace(/\?utm_[^#]*/, ""),
          pubDate: String(x.published_at ?? ""),
          source: sourceName,
          description: `${x.title}. Location: ${x.location ?? ""}. ${x.type ?? ""}. Tags: ${tags}. ${x.salary ?? ""}`,
        },
        cvSkills
      );
      job.location = String(x.location ?? "");
      job.salary = String(x.salary ?? "");
      job.remote = /remote|anywhere|worldwide/i.test(job.location);
      return job;
    });
}

/** Himalayas keyword search (the browse feed only shows the newest 20 per page). */
const HIM_QUERIES = ["laravel", "php", "node.js", "next.js", "react", "full stack", "mern", "typescript", "nestjs", "backend developer"];
export async function fetchHimalayasSearch(cvSkills: string[], sourceName: string): Promise<Job[]> {
  const seen = new Set<string>();
  const out: Job[] = [];
  for (const q of HIM_QUERIES) {
    for (let page = 1; page <= 4; page++) {
      let data: { jobs?: Record<string, unknown>[] };
      try {
        data = (await fetchJson(`https://himalayas.app/jobs/api/search?q=${encodeURIComponent(q)}&sort=recent&page=${page}`)) as typeof data;
      } catch {
        break;
      }
      if (!data.jobs?.length) break;
      for (const item of data.jobs) {
        const url = String(item.applicationLink ?? item.guid ?? "");
        if (!url || seen.has(url)) continue;
        seen.add(url);
        const raw = item.pubDate;
        const ms = typeof raw === "number" ? (raw < 1e12 ? raw * 1000 : raw) : Date.parse(String(raw ?? ""));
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
        job.salary = salaryRange(item.minSalary as number | null, item.maxSalary as number | null, item.currency === "USD" ? "$" : String(item.currency ?? "$"));
        const restrictions = item.locationRestrictions as string[] | undefined;
        job.location = restrictions?.length ? restrictions.join(", ") : "Worldwide";
        job.remote = true;
        out.push(job);
      }
    }
  }
  return out;
}

/** NoFluffJobs (Poland, Czechia, Hungary, Spain...): dev roles only. "Remote" there often means "from that country". */
export async function fetchNoFluffJobs(cvSkills: string[], sourceName: string): Promise<Job[]> {
  const data = (await fetchJson("https://nofluffjobs.com/api/posting")) as { postings?: Record<string, any>[] };
  const out: Job[] = [];
  for (const x of data.postings ?? []) {
    if (!["backend", "fullstack", "frontend", "mobile"].includes(String(x.category))) continue;
    if (!x.url || !x.title) continue;
    const places = (x.location?.places ?? []) as { city?: string; country?: { name?: string } }[];
    const countries = [...new Set(places.map((p) => p.country?.name).filter(Boolean))] as string[];
    const cities = [...new Set(places.map((p) => p.city).filter(Boolean))].slice(0, 3) as string[];
    const where = [cities.join(", "), countries.join(", ")].filter(Boolean).join(", ") || (x.regions ?? []).join(", ");
    const sal = x.salary && x.salary.from ? `${x.salary.from}-${x.salary.to} ${x.salary.currency}/${String(x.salary.period ?? "").toLowerCase()}` : "";
    const job = buildJob(
      {
        title: String(x.title),
        company: String(x.name ?? "Unknown"),
        link: `https://nofluffjobs.com/job/${x.url}`,
        pubDate: x.posted ? new Date(Number(x.posted)).toISOString() : "",
        source: sourceName,
        description: `${x.title}. ${x.technology ?? ""}. ${(x.seniority ?? []).join(", ")}. Location: ${where}. ${x.fullyRemote ? "Fully remote." : ""} ${sal}`,
      },
      cvSkills
    );
    job.location = x.fullyRemote ? `Remote${where ? ` (${where})` : ""}` : where;
    job.remote = !!x.fullyRemote;
    job.salary = sal;
    out.push(job);
  }
  return out;
}

/** Landing.jobs (Portugal and Europe, many roles offer relocation). */
export async function fetchLandingJobs(cvSkills: string[], sourceName: string): Promise<Job[]> {
  const out: Job[] = [];
  for (let page = 0; page < 12; page++) {
    let data: Record<string, any>[];
    try {
      data = (await fetchJson(`https://landing.jobs/api/v1/jobs?limit=50&offset=${page * 50}`)) as Record<string, any>[];
    } catch {
      break;
    }
    if (!Array.isArray(data) || !data.length) break;
    for (const x of data) {
      if (!x.url || !x.title) continue;
      const locs = ((x.locations ?? []) as { city?: string; country_code?: string }[]).map((l) => [l.city, l.country_code].filter(Boolean).join(", ")).join(" / ");
      const job = buildJob(
        {
          title: String(x.title),
          company: String(x.url).match(/landing\.jobs\/at\/([^/]+)/)?.[1]?.replace(/-/g, " ") ?? "Unknown",
          link: String(x.url),
          pubDate: String(x.published_at ?? x.created_at ?? ""),
          source: sourceName,
          description: `${stripHtml(String(x.role_description ?? ""))} ${stripHtml(String(x.main_requirements ?? ""))} Tags: ${(x.tags ?? []).join(", ")}. ${x.relocation_paid ? "Relocation paid." : ""} Location: ${locs}`,
        },
        cvSkills
      );
      job.location = x.remote ? `Remote${locs ? ` (${locs})` : ""}` : locs;
      job.remote = !!x.remote;
      job.salary = x.gross_salary_low ? `${x.gross_salary_low}-${x.gross_salary_high} ${x.currency_code}/year` : "";
      out.push(job);
    }
  }
  return out;
}

/** Pages already read from sitemap-based boards (per process), so each refresh only reads new ones. */
const sitemapSeen = new Set<string>();

/**
 * NoDesk: its sitemap lists ~6,500 remote jobs. Pick dev roles from the URL, then read each
 * page's schema.org JobPosting (title, company, date, applicant countries).
 */
export async function fetchNoDesk(cvSkills: string[], sourceName: string): Promise<Job[]> {
  const res = await fetch("https://nodesk.co/sitemap-jobs.xml", { headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(30000) });
  const xml = await res.text();
  const DEV_SLUG = /(developer|engineer|full-?stack|back-?end|front-?end|php|laravel|node|react|next-?js|software|web-|mobile|typescript|javascript|devops)/i;
  const OFF = /(senior|staff|principal|lead|director|head-of|manager|sales|marketing|account|recruit|designer|support|data-scien|machine-learning|ml-|security|sre)/i;
  const urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]).filter((u) => DEV_SLUG.test(u) && !OFF.test(u) && !sitemapSeen.has(u)).slice(0, 300);
  const out: Job[] = [];
  let i = 0;
  async function worker() {
    while (i < urls.length) {
      const url = urls[i++];
      sitemapSeen.add(url);
      try {
        const r = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(10000) });
        if (!r.ok) continue;
        const page = await r.text();
        for (const m of page.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/g)) {
          let d: any;
          try { d = JSON.parse(m[1]); } catch { continue; }
          const posts = (Array.isArray(d) ? d : d["@graph"] ?? [d]).filter((x: any) => String(x?.["@type"]).includes("JobPosting"));
          for (const p of posts) {
            const countries = ([] as any[]).concat(p.applicantLocationRequirements ?? []).map((c) => c?.name).filter(Boolean);
            const job = buildJob(
              {
                title: String(p.title),
                company: String(p.hiringOrganization?.name ?? "Unknown"),
                link: url,
                pubDate: String(p.datePosted ?? ""),
                source: sourceName,
                description: `${stripHtml(String(p.description ?? ""))} Remote. ${countries.length ? `Open to: ${countries.join(", ")}.` : ""}`,
              },
              cvSkills
            );
            const anywhere = !countries.length || countries.some((c) => /anywhere|worldwide|global/i.test(c));
            job.location = anywhere ? "Worldwide" : countries.join(", ");
            job.remote = true;
            out.push(job);
          }
        }
      } catch {
        /* unreachable page: skip */
      }
    }
  }
  await Promise.all(Array.from({ length: 8 }, () => worker()));
  return out;
}
