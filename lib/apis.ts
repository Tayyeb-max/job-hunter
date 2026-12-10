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

/** Himalayas API — https://himalayas.app/jobs/api (cursor pagination; first page). */
export async function fetchHimalayasApi(cvSkills: string[], sourceName: string): Promise<Job[]> {
  const data = (await fetchJson("https://himalayas.app/jobs/api?limit=100")) as {
    jobs: Record<string, unknown>[];
  };
  const jobs: Job[] = [];
  for (const item of data.jobs ?? []) {
    const url = String(item.applicationLink ?? item.guid ?? "");
    if (!url) continue;
    const job = buildJob(
      {
        title: String(item.title ?? "Untitled role"),
        company: String(item.companyName ?? "Unknown"),
        link: url.startsWith("http") ? url : `https://himalayas.app${url}`,
        pubDate: String(item.pubDate ?? ""),
        source: sourceName,
        description: stripHtml(String(item.description ?? item.excerpt ?? "")),
      },
      cvSkills
    );
    const min = item.minSalary as number | null;
    const max = item.maxSalary as number | null;
    const currency = item.currency === "USD" ? "$" : String(item.currency ?? "$");
    job.salary = salaryRange(min, max, currency);
    const restrictions = item.locationRestrictions as string[] | undefined;
    job.location = restrictions?.length ? restrictions.join(", ") : "";
    job.remote = true;
    jobs.push(job);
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
        pubDate: String(item.updated_at ?? item.first_published ?? ""),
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
