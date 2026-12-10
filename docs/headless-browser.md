# Headless-browser scraping — documented, NOT installed

Job Hunter deliberately does **not** ship a headless browser (Playwright /
Puppeteer). This note explains why, and how to add one later if a specific
site truly needs it.

## Why not included

1. **Heavy.** Playwright/Puppeteer downloads ~150 MB of browsers and needs
   system libraries that don't exist on minimal hosts (including Vercel's
   serverless runtime). It would more than double the deploy size.
2. **Usually blocked anyway.** The sites that need a real browser (LinkedIn,
   Indeed, Glassdoor, Upwork) actively detect and block headless browsers —
   a browser doesn't get past their bot checks, it just fails more slowly.
3. **Against the terms.** LinkedIn, Indeed and Glassdoor forbid automated
   access in their ToS. A headless browser is still automation; using one
   there risks the user's account, not just a failed request.
4. **Not needed for the sources that matter.** Every source Job Hunter
   actually uses offers RSS or a public JSON API (see README) — a plain
   `fetch()` is faster, lighter and legal.

## When a headless browser IS the right tool

- A **public, login-free** page that only renders its job list with
  JavaScript and offers no RSS/API — and whose robots.txt allows the path.
- Example shape (Playwright, run locally, not on Vercel):

```ts
// NOT installed — sketch only. Requires: npm i playwright && npx playwright install chromium
import { chromium } from "playwright";

const browser = await chromium.launch();
const page = await browser.newPage({ userAgent: "job-hunter/1.0 (personal job search tool)" });
await page.goto("https://example.com/jobs", { waitUntil: "networkidle" });
const jobs = await page.$$eval(".job-card", (cards) =>
  cards.map((c) => ({
    title: c.querySelector("h2")?.textContent?.trim() ?? "",
    link: (c.querySelector("a") as HTMLAnchorElement)?.href ?? "",
  }))
);
await browser.close();
```

Rules if you add it: one site at a time, check robots.txt first
(`lib/robots.ts`), keep the same 30-minute minimum interval, never log in,
never solve CAPTCHAs, stop immediately on a 403/block page.

## What to use instead (already in the app)

| Need | Use this instead |
|---|---|
| LinkedIn jobs | Link-only search URLs (`lib/linkedin.ts`) — open logged in, apply by hand |
| Indeed / Glassdoor | Not included — JobSpy (Python, MIT) scrapes them, but against their ToS and with heavy rate-limiting; documented in README, not integrated |
| JS-rendered public board | Cheerio HTML scraping (`lib/html.ts`) if the content is in the HTML; sitemap discovery (`lib/sitemap.ts`) if it isn't |
| A company careers page | Its public ATS API — Greenhouse (`lib/apis.ts`, boards-api.greenhouse.io) or Lever (`api.lever.co`) — no browser needed |
