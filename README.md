# 🎯 Job Hunter

A personal job-hunting assistant website for Tayyeb Aslam (full-stack developer:
Laravel / Node.js / React / Next.js / TypeScript / PHP / PostgreSQL).

**How it works**

1. **Upload your CV** (PDF) — the text is parsed server-side (pdf-parse, with
   pdfjs-dist and `pdftotext` fallbacks) and your skills, contact details,
   years of experience and a highlight project are extracted.
2. **Aggregate jobs from many sources** — RSS feeds, public JSON APIs, ATS
   board APIs, GitHub job repos, Hacker News, HTML scraping and sitemap
   discovery (see "Scraping methods" below). Every job is scored against your
   CV skills (highest match first) and keeps its source, apply link, posted
   date, company, location/remote flag and salary (when listed).
3. **Email scraping** — contact emails are extracted from each job posting
   with a regex, and (for good matches) also from the job's public apply page
   (`mailto:` links via cheerio, then regex over the text). Each job shows the
   email — or "not found".
4. **Draft queue** — for each matched job, a short humanized application email
   is generated (mentions one real project from your CV). You review and edit
   it, then press **Approve & Send**.
5. **Tracking** — every job's status is stored locally: `found → draft → sent → replied`.

> **Nothing is ever emailed automatically.** Sending only happens when you press
> "Approve & Send" on a draft. No paid APIs are used.

## Setup

```bash
npm install
cp .env.example .env   # then fill in your Gmail App Password
npm run dev            # http://localhost:3000
```

### Email sending (Gmail SMTP)

1. Turn on 2-Step Verification on your Google account.
2. Create an **App Password**: Google Account → Security → 2-Step Verification → App passwords.
3. Put it in `.env`:

```env
GMAIL_USER=tayyebaslam126@gmail.com
GMAIL_APP_PASSWORD=xxxx xxxx xxxx xxxx
MAIL_FROM_NAME=Tayyeb Aslam
```

Without these, the app still works for CV upload, job matching and drafting —
sending is simply disabled until the credentials are set. **Never commit `.env`.**

## Scraping methods — implemented vs documented-only

Job Hunter uses every approach that is free, public and legal, and documents
the rest honestly instead of faking them.

| Method | Status | Where |
|---|---|---|
| **RSS feeds** | ✅ Implemented | `lib/rss.ts` — 9 feeds (WWR ×5, Jobicy, Himalayas, Jobspresso, Dice) |
| **Public JSON APIs** | ✅ Implemented | `lib/apis.ts` — RemoteOK, Arbeitnow, Remotive, Jobicy API, Himalayas API, Remote First Jobs |
| **ATS board APIs** | ✅ Implemented | `lib/apis.ts` — Greenhouse public boards (GitLab, Stripe, Carrot Fertility). Add more board tokens in `GREENHOUSE_BOARDS`. Lever's API is also public per-company, but no Lever board slug verified live, so none is wired in yet. |
| **GitHub API job repos** | ✅ Implemented | `lib/rss.ts` — `velrino/jobs` open issues, `region:worldwide` / `work:remote` labels |
| **HN "Who is hiring?"** | ✅ Implemented | `lib/rss.ts` — Algolia API finds the current month's thread, scans comments for remote + stack keywords |
| **HTML scraping (cheerio)** | ✅ Implemented | `lib/html.ts` — Jobicy public job list (robots.txt allows it); also powers `mailto:` extraction on apply pages |
| **Sitemap discovery** | ✅ Implemented | `lib/sitemap.ts` — Jobicy + RemoteOK sitemaps (index → jobs sitemap → job URLs) |
| **robots.txt + rate limits** | ✅ Implemented | `lib/robots.ts` (checks `Disallow` before any HTML/apply-page fetch), per-source minimum intervals in `lib/rss.ts` (e.g. Remotive ≤ ~4 calls/day per its terms, Jobicy/Himalayas/Arbeitnow hourly), 300 ms pause between sources, max 5 concurrent apply-page fetches |
| **LinkedIn** | 🔗 Link-only | `lib/linkedin.ts` — no public RSS feed, automation blocked & against ToS. Builds LinkedIn Jobs search URLs from CV keywords; you open them logged in and apply by hand |
| **Indeed / Glassdoor / ZipRecruiter** | 📄 Documented only | JobSpy (Python, MIT) scrapes them, but against their ToS, with aggressive rate-limiting and proxy needs. Not integrated — see "Credits & prior work" |
| **Headless browser** | 📄 Documented only | `docs/headless-browser.md` — why it's not installed (heavy, usually blocked, ToS), plus a Playwright sketch for a genuinely public JS-only page |

## Job sources (all free, verified live 10 Dec 2026)

A full refresh on 10 Dec 2026 pulled **2,723 jobs from 20 sources**.

### RSS feeds

| Source | URL |
|---|---|
| We Work Remotely — Programming / Full-Stack / Front-End / Back-End / All Jobs | https://weworkremotely.com/categories/remote-*-programming-jobs.rss, https://weworkremotely.com/remote-jobs.rss |
| Jobicy | https://jobicy.com/feed/job_feed |
| Himalayas | https://himalayas.app/jobs/rss |
| Jobspresso | https://jobspresso.co/feed/ |

### Public JSON APIs (no key)

| Source | Endpoint | Notes |
|---|---|---|
| RemoteOK | `https://remoteok.com/api` | First array element is a legal notice — skipped. Link back + mention required. |
| Arbeitnow | `https://www.arbeitnow.com/api/job-board-api` | 300/page, EU-heavy, link back requested. |
| Remotive | `https://remotive.com/api/remote-jobs` | 24h delayed; provider asks ≤ 4 calls/day — enforced by a 6h minimum interval. |
| Jobicy API | `https://jobicy.com/api/v2/remote-jobs?count=100` | Legacy endpoint, still live. |
| Himalayas API | `https://himalayas.app/jobs/api?limit=100` | Cursor pagination. |
| Remote First Jobs | `https://remotefirstjobs.com/api/search-jobs?category=software_development` | Credit required. |

### ATS / community / HTML / sitemap

| Source | How |
|---|---|
| Greenhouse boards (GitLab, Stripe, Carrot Fertility) | `https://boards-api.greenhouse.io/v1/boards/{board}/jobs?content=true` |
| GitHub `velrino/jobs` | Public GitHub API, open issues, worldwide/remote labels |
| Hacker News "Who is hiring?" | Public Algolia API, current month's thread |
| Jobicy HTML | cheerio scrape of `https://jobicy.com/jobs/` (robots.txt allows) |
| Jobicy + RemoteOK sitemaps | Sitemap index → jobs sitemap → job URLs |

### Sources checked but NOT included (honest reasons)

| Source | Reason |
|---|---|
| RemoteOK RSS | Feed removed — HTTP 410 (its JSON API works and is used instead) |
| Dice RSS | URL now serves Dice's HTML search app, not RSS — feed is dead |
| Working Nomads RSS | HTTP 404 |
| Remote.co feed | Unreachable |
| Remotive RSS | HTTP 404 (its JSON API works and is used instead) |
| Himalayas API (old path) | `/api/jobs` is 404 — the working path is `/jobs/api` |
| Stack Overflow Jobs | Shut down in 2022 — no feed exists |
| ai-jobs.net | Redirects to an unrelated site now |
| The Muse API | Public endpoint exists (500 req/hr, no key) but returns Cloudflare 403 from this network — not wired in; retry from another network if wanted |
| Lever API | Public per-company, but no board slug verified live (Netflix, Quora both 404) |
| LinkedIn | No public RSS feed; automation blocked and against ToS — link-only (see above) |
| Adzuna / USAJOBS / Jooble / Findwork | Need a (free) API key — not wired in; add a key to `.env` and a fetcher in `lib/apis.ts` if wanted |

## LinkedIn — manual links only

LinkedIn offers no public job RSS feed, and scraping or auto-applying there gets
accounts blocked. So Job Hunter does **not** scrape LinkedIn. Instead, the Jobs
page shows a **"LinkedIn — check manually"** card with LinkedIn Jobs search
links built from your CV keywords (role + remote + Pakistan + past 24h/7d).
Open them while logged in to LinkedIn and apply by hand. The links come from
`GET /api/linkedin` (`lib/linkedin.ts`).

## Auto-refresh

Jobs refresh automatically in three ways — all dedupe by job link, so refreshes
never create duplicates:

1. **In-app interval** — every 30 minutes while the server runs
   (`lib/scheduler.ts`, started on first API call).
2. **Vercel Cron** — every hour on deployment (`vercel.json` → `GET /api/cron/refresh`).
   Optionally set `CRON_SECRET` in env and Vercel will call it with
   `Authorization: Bearer <CRON_SECRET>`.
3. **Manual** — the "↻ Refresh from RSS" button on the Jobs page.

Per-source minimum intervals also apply inside a refresh (see the table above),
so slow/terms-limited providers aren't hammered. The last refresh time is shown
on the Dashboard and Jobs page, and stored in `data/store.json` as `lastRefreshAt`.

## Pages

| Page | What it does |
|---|---|
| `/` Dashboard | Stats, your extracted skills, feed list, mailer status, last refresh |
| `/jobs` | Matched jobs (source, location, remote flag, salary, contact email) with search + min-match + "only with email" filters; LinkedIn manual links; create a draft per job |
| `/cv` | Upload a PDF CV, see the extracted profile |
| `/drafts` | Review/edit each draft, approve & send; sent mail is listed here |

## Data storage

Everything lives in `data/store.json` (JSON file, no database to set up) and the
uploaded CV in `data/uploads/cv.pdf`. Both are gitignored — your personal data
never goes into the repo.

## Credits & prior work

Source lists and API patterns were checked against these open-source projects
(all MIT or public docs; no code was copied — endpoints and patterns only):

- **JobSpy** (`speedyapply/JobSpy`, MIT) — Python scraper for LinkedIn /
  Indeed / Glassdoor / ZipRecruiter / Bayt / Naukri. Its per-site approach
  (Indeed GraphQL, LinkedIn guest HTML) informed the methods survey; its
  LinkedIn/Indeed scraping is **not** used here (ToS + rate limits).
- **sankeer28/Job-API** — Vercel API wrapping JobSpy + the public RemoteOK /
  Arbeitnow / Remotive / Jobicy APIs. Confirmed the same four keyless APIs
  this app uses.
- **Waqas01CP/job-aggregator** (`docs/research/0003-job-source-survey.md`) —
  survey of free pollable job APIs (Jobicy, Himalayas, Arbeitnow, RemoteOK,
  WWR, ai-jobs.net, Remotive) with quotas and terms.
- **andreaserradev-gbj/portfolio-template** (`docs/job-board/free-job-apis-guide.md`) —
  free job API guide incl. HN Algolia, RemoteOK, Arbeitnow, Himalayas, Jobicy,
  Remotive, The Muse, Adzuna.
- **sayandedotcom/jobs** (`site.md`) — master list of job sources incl. ATS
  APIs (Greenhouse, Lever, Workable) and Remote First Jobs.
- **jdelgadoperez/job-hunter** (`docs/career-page-resources.md`) — ATS-native
  public APIs + aggregator APIs, and the "unscrapable" list (LinkedIn, Indeed,
  Glassdoor, ZipRecruiter) this app follows.
- **EywaSahbi/JobSearch** — local job search that scores jobs against your CV
  (same idea as this app's matching; it uses JobSpy as its engine).
- **velrino/jobs** (GitHub) — job postings as issues; **remoteintech/remote-jobs**
  and **lukasz-madon/awesome-remote-job** — remote-job directories consulted
  during research.
- Public API docs: RemoteOK (`remoteok.com/api`), Arbeitnow
  (`arbeitnow.com/blog/job-board-api`), Remotive, Jobicy, Himalayas,
  Remote First Jobs, Greenhouse Job Board API, Hacker News API (Algolia).

## Tech

Next.js 14 (App Router) + TypeScript + Tailwind CSS. Server-side: `pdf-parse` /
`pdfjs-dist` (CV text), `rss-parser` (feeds), `cheerio` (HTML scraping),
`nodemailer` (Gmail SMTP).

## Sign-in, SMTP and deployment

- The first visit creates the owner account (set `SETUP_CODE` so only you can). Passwords are scrypt-hashed, the session is an HMAC-signed httpOnly cookie, and login attempts are throttled.
- SMTP is set in **Settings** (Gmail, Outlook, Zoho, Brevo or custom). The password is encrypted at rest with a key derived from `AUTH_SECRET` and is never sent back to the browser.
- Jobs are filtered (role, stack, region, age, usable contact address) and checked against everything already contacted before an email is drafted or sent. The queue sends one mail at a time with a delay, up to a daily cap, and re-checks the mail server's MX record first.
- `npm run build` produces `.next/standalone`; copy `.next/static` next to it and run `node server.js` with `PORT`, `HOSTNAME` and `DATA_DIR` set. `deploy/install-when-up.sh` is the script used for a home server behind a Cloudflare tunnel.
