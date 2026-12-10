import { PDFDocument, PDFFont, StandardFonts, rgb } from "pdf-lib";
import type { Job } from "./types";

/**
 * Job-tailored one-page CV. Only ORDER and EMPHASIS change per job (headline,
 * summary wording, skill line order, experience bullet order). No skill or
 * project is added, so every line stays true to the real CV.
 */

export type Focus = "fullstack" | "backend" | "frontend" | "laravel" | "mobile";

const NAVY = rgb(0x1f / 255, 0x3a / 255, 0x5f / 255);

interface Contact { name: string; location: string; phone: string; email: string; github: string; site: string }

const SKILLS: Record<string, string> = {
  Languages: "TypeScript, JavaScript, PHP, Python, SQL",
  "Front end": "React, Next.js, Tailwind CSS, Redux",
  "Back end": "Node.js, Express, NestJS, GraphQL, Laravel, REST APIs, WebSockets",
  Databases: "PostgreSQL, MySQL, Redis, Prisma, Supabase, Azure SQL",
  Mobile: "React Native (Expo), Android release builds",
  "Cloud and DevOps": "Docker, GitHub Actions (CI/CD), Vercel, Azure (Functions, Data Lake, Bicep), Git",
  Testing: "Playwright, Vitest, Jest",
  AI: "LLM API integration (Gemini, Claude)",
};

const BULLETS = [
  "<b>Graphy Arabia</b> (Next.js, Node.js, PostgreSQL), lab-management platform for orthodontic labs, in production use by 24 active doctors plus the lab's specialists and designers, with 260+ patient cases and 500+ treatment plans. Top contributor across the API, the web app (87 pages) and the admin panel (25 pages). Built a multi-step treatment-plan workflow, secure upload of scans and X-rays, PDF generation, real-time notifications and chat over WebSockets, and scheduled jobs; the schema grew through 90+ migrations.",
  "<b>HR Recruitment Platform</b> (Next.js 14, Prisma, PostgreSQL), main contributor; 58 pages and 131 API routes. Job management, custom application forms, applicant tracking and interview workflows, plus AI-assisted job descriptions and candidate screening with the Gemini API.",
  "<b>Quick Switch 24/7</b> (Next.js, TypeScript, Node.js), main contributor; live B2B marketplace managing 1,600+ carrier numbers (570+ sold), connecting SIM port-number vendors and resellers through three portals (79 pages) and a separate API.",
  "<b>Clinic finance manager</b>: Next.js web app and an Android app in React Native (Expo) with offline use, biometric unlock, English and Urdu, role-based access with an audit log, Excel export, voice entry and an LLM assistant. Automated Google Play release pipeline, Redis caching, 40 migrations.",
  "<b>Teams call-data pipeline</b> (Python, Azure Functions): nightly load of Microsoft Teams call records into Data Lake Gen2 and Azure SQL, with automated data tests, alerts to Teams and email, and infrastructure in Bicep.",
  "Upgraded a large multi-business accounting and HR application (invoices, payroll, attendance, client portal) to Laravel 13 and PHP 8.4 and containerised it with Docker. Set up Docker deployments and GitHub Actions CI/CD for several projects.",
];

interface FocusDef { headline: string; summary: string; skillOrder: string[]; bulletOrder: number[] }
const COMMON_TAIL = "Available full-time immediately, remote, any time zone.";
const FOCUS: Record<Focus, FocusDef> = {
  fullstack: {
    headline: "Full-Stack Developer | TypeScript, React / Next.js, Node.js, PostgreSQL | Remote",
    summary: `Full-stack developer with 3 years of building production web and mobile products for clients in healthcare, HR, telecom and finance. I own features from database schema to API to UI to deployment, and I work async with written updates and pull requests. ${COMMON_TAIL}`,
    skillOrder: ["Languages", "Front end", "Back end", "Databases", "Cloud and DevOps", "Testing", "Mobile", "AI"],
    bulletOrder: [0, 1, 2, 3, 4, 5],
  },
  backend: {
    headline: "Backend / Full-Stack Developer | NestJS, Node.js, TypeScript, PostgreSQL, Prisma | Remote",
    summary: `Backend-leaning full-stack developer with 3 years of production work in Node.js, NestJS/Express and TypeScript on PostgreSQL with Prisma. I design schemas and REST APIs for multi-tenant SaaS, implement authentication, roles and permissions, and ship with tests, Docker and GitHub Actions CI/CD. ${COMMON_TAIL}`,
    skillOrder: ["Languages", "Back end", "Databases", "Testing", "Cloud and DevOps", "Front end", "AI", "Mobile"],
    bulletOrder: [2, 1, 0, 5, 3, 4],
  },
  frontend: {
    headline: "Front-End / Full-Stack Developer | React, Next.js, TypeScript, Tailwind CSS | Remote",
    summary: `Full-stack developer with 3 years of production work, strongest on the front end: React, Next.js and TypeScript with Tailwind CSS. I build dashboards, multi-step workflows and real-time interfaces on top of Node.js and PostgreSQL APIs, and I test them with Playwright and Vitest. ${COMMON_TAIL}`,
    skillOrder: ["Front end", "Languages", "Testing", "Back end", "Databases", "Cloud and DevOps", "Mobile", "AI"],
    bulletOrder: [0, 2, 3, 1, 5, 4],
  },
  laravel: {
    headline: "Full-Stack Developer | Laravel, PHP, Next.js, Node.js, PostgreSQL, Docker | Remote",
    summary: `Full-stack developer with 3 years of production work in Laravel and PHP alongside Next.js and Node.js. I recently upgraded a large accounting and HR application to Laravel 13 and PHP 8.4, containerised it with Docker and set up CI/CD with GitHub Actions. ${COMMON_TAIL}`,
    skillOrder: ["Back end", "Languages", "Databases", "Cloud and DevOps", "Front end", "Testing", "Mobile", "AI"],
    bulletOrder: [5, 0, 1, 2, 3, 4],
  },
  mobile: {
    headline: "Full-Stack Developer | React Native (Expo), Next.js, Node.js, TypeScript | Remote",
    summary: `Full-stack developer with 3 years of production work across web and mobile. I shipped a React Native (Expo) Android app with offline use and biometric unlock, backed by a Next.js and Node.js web app, with an automated Google Play release pipeline. ${COMMON_TAIL}`,
    skillOrder: ["Mobile", "Languages", "Front end", "Back end", "Databases", "Cloud and DevOps", "Testing", "AI"],
    bulletOrder: [3, 0, 2, 1, 5, 4],
  },
};

/** Pick the focus the job text points at. Falls back to the general full-stack CV. */
export function pickFocus(job: Pick<Job, "title" | "description">): Focus {
  const t = `${job.title} ${job.description}`.toLowerCase();
  const n = (re: RegExp) => (t.match(re) || []).length;
  const title = job.title.toLowerCase();
  const score: Record<Focus, number> = {
    laravel: n(/laravel|\bphp\b/g) * 2 + (/laravel|php/.test(title) ? 6 : 0),
    mobile: n(/react native|expo|mobile app|android/g) * 2 + (/mobile|react native/.test(title) ? 6 : 0),
    backend: n(/nestjs|node\.?js|\bapi\b|backend|back-end|microservice/g) + (/back[\s-]?end/.test(title) ? 6 : 0),
    frontend: n(/react|next\.?js|front[\s-]?end|tailwind|\bui\b/g) + (/front[\s-]?end/.test(title) ? 6 : 0),
    fullstack: 2 + (/full[\s-]?stack/.test(title) ? 6 : 0),
  };
  return (Object.keys(score) as Focus[]).sort((a, b) => score[b] - score[a])[0];
}

// ---- tiny rich-text layout (<b>..</b> only) -----------------------------------
type Word = { t: string; bold: boolean };
function words(markup: string): Word[] {
  const out: Word[] = [];
  let bold = false;
  for (const part of markup.split(/(<\/?b>)/)) {
    if (part === "<b>") bold = true;
    else if (part === "</b>") bold = false;
    else for (const w of part.split(/\s+/).filter(Boolean)) out.push({ t: w, bold });
  }
  return out;
}

export interface CvInput { contact: Contact; focus: Focus; headlineOverride?: string }

export async function buildCv(input: CvInput): Promise<Uint8Array> {
  const { contact, focus } = input;
  const def = FOCUS[focus];
  for (const size of [9.3, 9.0, 8.7, 8.4, 8.1]) {
    const { bytes, pages } = await render(contact, def, size);
    if (pages === 1) return bytes;
  }
  return (await render(contact, def, 8.1)).bytes;
}

async function render(c: Contact, def: FocusDef, fs: number) {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`${c.name} - Full-Stack Developer`);
  pdf.setAuthor(c.name);
  const reg = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const W = 595.28, H = 841.89;
  const L = 42.5, R = W - 42.5, T = H - 28.5, B = 25.5;
  const lead = fs * 1.28;
  let page = pdf.addPage([W, H]);
  let pages = 1;
  let y = T;

  const need = (h: number) => {
    if (y - h < B) { page = pdf.addPage([W, H]); pages++; y = T; }
  };
  const wrap = (ws: Word[], width: number, size: number) => {
    const lines: Word[][] = [[]];
    let x = 0;
    const space = reg.widthOfTextAtSize(" ", size);
    for (const w of ws) {
      const f: PDFFont = w.bold ? bold : reg;
      const wl = f.widthOfTextAtSize(w.t, size);
      if (x + wl > width && lines[lines.length - 1].length) { lines.push([]); x = 0; }
      lines[lines.length - 1].push(w);
      x += wl + space;
    }
    return lines;
  };
  const para = (markup: string, o: { size?: number; indent?: number; bullet?: boolean; allBold?: boolean; color?: ReturnType<typeof rgb>; after?: number } = {}) => {
    const size = o.size ?? fs;
    const indent = o.indent ?? 0;
    const ws = words(markup).map((w) => ({ ...w, bold: w.bold || !!o.allBold }));
    const lines = wrap(ws, R - L - indent, size);
    const ld = size * 1.28;
    need(ld * lines.length);
    lines.forEach((ln, i) => {
      y -= ld;
      let x = L + indent;
      if (o.bullet && i === 0) page.drawText("\u2022", { x: L, y, size, font: reg });
      for (const w of ln) {
        const f = w.bold ? bold : reg;
        page.drawText(w.t, { x, y, size, font: f, color: o.color });
        x += f.widthOfTextAtSize(w.t, size) + reg.widthOfTextAtSize(" ", size);
      }
    });
    y -= o.after ?? 0;
  };
  const section = (title: string) => {
    need(lead * 2 + 8);
    y -= 5;
    para(title.toUpperCase(), { size: fs + 0.5, allBold: true, color: NAVY });
    page.drawLine({ start: { x: L, y: y - 1.5 }, end: { x: R, y: y - 1.5 }, thickness: 0.6, color: NAVY });
    y -= 4;
  };

  para(c.name, { size: 18, allBold: true, after: 1 });
  para(def.headline, { size: 10.2, allBold: true, color: NAVY, after: 1 });
  para(`${c.location}  |  ${c.phone}  |  ${c.email}  |  ${c.github}  |  ${c.site}`);

  section("Summary");
  para(def.summary);

  section("Skills");
  for (const k of def.skillOrder) para(`<b>${k}:</b> ${SKILLS[k]}`, { after: 0.2 });

  section("Experience");
  para("Full-Stack Web & Mobile Developer  |  VirtueNetz, Pakistan  |  May 2024 - Dec 2026", { allBold: true, size: fs + 0.3 });
  for (const i of def.bulletOrder) para(BULLETS[i], { bullet: true, indent: 9, after: 1.3 });

  section("Other projects");
  para("<b>Next.js and Node.js/PostgreSQL apps:</b> Pacoon (EU packaging-regulation compliance with PayPal subscriptions), Trustbridge (marketplace with escrow, wallet and KYC), Thrive (sustainability platform for schools), FusionGo (shipment and driver tracking with maps), Global Resource Advisor (debt-recovery CRM), Leave Management (attendance, biometric machines, roles), TechnicianID (technician and survey management), AEC (air-quality monitoring dashboard), and a recipe and allergen platform (OTP auth, Swagger).", { bullet: true, indent: 9, after: 1.3 });
  para("<b>Other stacks:</b> Restaurant Social SaaS (Next.js 16 front end, Arabic RTL), Fixo Report Builder (Next.js, Supabase, Anthropic API), ZATCA e-invoicing gateway (signed UBL XML, REST API), Cantomate canteen system (Laravel, Vue).", { bullet: true, indent: 9, after: 1.3 });

  section("Personal projects");
  para("<b>Chitzy</b> (chitzy.tayyabaslam.dev)  |  Next.js, TypeScript, Supabase", { allBold: true });
  para("Realtime chat app I designed, built and run on my own: realtime messages, delivery and read receipts, voice and video calls, Android build, deployed on Vercel.", { bullet: true, indent: 9, after: 1.3 });
  para("<b>SleekDock</b> (C#, Windows 11): desktop dock and menu bar, public repo at github.com/Tayyeb-max/SleekDock.");

  section("Education and awards");
  para("BS Computer Science, Khwaja Fareed University of Engineering and Information Technology (KFUEIT), Rahim Yar Khan  |  English (fluent), Urdu (native)");
  para("<b>Awards at VirtueNetz:</b> Top Performer of the Year 2026; Employee of the Month, Oct 2025; Team of the Month (Laravel team), Oct 2026.");

  return { bytes: await pdf.save(), pages };
}

export const DEFAULT_CONTACT: Contact = {
  name: "Tayyeb Aslam",
  location: "Rahim Yar Khan, Pakistan (UTC+5)",
  phone: "+92 343 4957126",
  email: "tayyebaslam126@gmail.com",
  github: "github.com/Tayyeb-max",
  site: "tayyabaslam.dev",
};
