import type { Job } from "./types";
import { buildJob } from "./rss";
import slugs from "./ats-slugs.json";

/**
 * Company job boards on Greenhouse, Lever and Ashby. All three publish the open
 * roles of each company as a public JSON API (no key, no login), which is the
 * same data their careers pages render. ~2,300 company boards are scanned and
 * only developer roles whose location can work from Pakistan are kept.
 */

const DEV = /full[\s-]?stack|node|laravel|php|react|next\.?js|mern|typescript|javascript|web (dev|eng)|software (eng|dev)|back[\s-]?end|front[\s-]?end|\bdeveloper\b|\bengineer\b/i;
const BAD =
  /\b(ios|android|devops|sre|site reliability|data (scien|eng|anal)|machine learning|ml|security|embedded|\.net|c#|java|golang|go|rust|ruby|rails|python|django|flutter|salesforce|qa|sdet|test|designer|support|sales|marketing|recruit|wordpress|shopify|kotlin|swift|scala|c\+\+|unity|solidity|blockchain|web3|infrastructure|platform|cloud|ai|llm|devrel|customer|analyst|manager|director|head|vp|architect|staff|principal|intern|senior|sr|lead|solutions|forward deployed|hardware|firmware|network)\b/i;
const LOC_OK = /pakistan|asia|apac|worldwide|anywhere|global|emea|\bremote\b/i;
const LOC_NO =
  /\b(us|usa|u\.s\.|united states|canada|uk|united kingdom|germany|france|spain|poland|brazil|latam|latin america|europe|eu|ireland|netherlands|mexico|argentina|colombia|australia|new zealand|japan|singapore|india|israel)\b\s*(only|-?\s*remote)?|\b(remote|hybrid)\s*[-–(,]\s*(us|usa|united states|canada|uk|europe|eu|latam|emea|germany|india)\b|\b(us|usa|canada|uk|eu|europe)[ -]remote\b/i;

function locOk(loc: string): boolean {
  if (!loc) return false;
  return true; // every country is kept; the Jobs page filters by region (Pakistan, remote, or a chosen country)
}

async function getJson(url: string): Promise<unknown> {
  const res = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0 job-hunter", Accept: "application/json" },
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

interface Raw { company: string; title: string; location: string; url: string; posted: string; desc: string }

const strip = (h: string) => h.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

async function greenhouse(slug: string): Promise<Raw[]> {
  const j = (await getJson(`https://boards-api.greenhouse.io/v1/boards/${slug}/jobs?content=true`)) as { jobs?: Record<string, any>[] };
  return (j.jobs ?? []).map((x) => ({
    company: slug, title: x.title, location: x.location?.name ?? "", url: x.absolute_url,
    posted: x.first_published ?? x.updated_at ?? "", desc: strip(x.content ?? "").slice(0, 3500),
  }));
}
async function lever(slug: string): Promise<Raw[]> {
  const j = (await getJson(`https://api.lever.co/v0/postings/${slug}?mode=json`)) as Record<string, any>[];
  return j.map((x) => {
    const c = x.categories ?? {};
    const loc = [c.location, (c.allLocations ?? []).join(" / "), x.workplaceType ?? ""].filter(Boolean).join(", ");
    return {
      company: slug, title: x.text, location: loc, url: x.hostedUrl,
      posted: x.createdAt ? new Date(Number(x.createdAt)).toISOString() : "", desc: (x.descriptionPlain ?? "").slice(0, 3500),
    };
  });
}
async function ashby(slug: string): Promise<Raw[]> {
  const j = (await getJson(`https://api.ashbyhq.com/posting-api/job-board/${slug}`)) as { jobs?: Record<string, any>[] };
  return (j.jobs ?? []).map((x) => {
    let loc = x.location ?? "";
    if (x.isRemote) loc += " Remote";
    for (const s of x.secondaryLocations ?? []) loc += ` / ${s.location ?? ""}`;
    return {
      company: slug, title: x.title, location: loc, url: x.jobUrl,
      posted: x.publishedAt ?? "", desc: (x.descriptionPlain ?? "").slice(0, 3500),
    };
  });
}

const prettyCompany = (slug: string) => slug.replace(/[-_.]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

export async function fetchAtsBoards(cvSkills: string[], sourceName: string): Promise<Job[]> {
  const tasks: [string, string][] = [
    ...slugs.greenhouse.map((s): [string, string] => ["greenhouse", s]),
    ...slugs.lever.map((s): [string, string] => ["lever", s]),
    ...slugs.ashby.map((s): [string, string] => ["ashby", s]),
  ];
  const fn = { greenhouse, lever, ashby } as const;
  const out: Job[] = [];
  let i = 0;
  async function worker() {
    while (i < tasks.length) {
      const [kind, slug] = tasks[i++];
      try {
        const raws = await fn[kind as keyof typeof fn](slug);
        for (const r of raws) {
          if (!r.title || !r.url || !DEV.test(r.title) || BAD.test(r.title) || !locOk(r.location)) continue;
          const job = buildJob(
            { title: r.title, company: prettyCompany(r.company), link: r.url, pubDate: r.posted, source: sourceName, description: r.desc },
            cvSkills
          );
          job.location = r.location.replace(/\s+/g, " ").trim().slice(0, 120);
          job.remote = /remote|anywhere|worldwide|global/i.test(r.location);
          out.push(job);
        }
      } catch {
        /* board gone or blocked: skip */
      }
    }
  }
  await Promise.all(Array.from({ length: 24 }, worker));
  return out;
}
