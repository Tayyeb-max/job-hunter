import type { Job, Profile, Settings } from "./types";

/** Tech the sender can honestly claim, in the order they are mentioned. */
const CLAIMABLE: [string, string][] = [
  ["next.js", "Next.js"], ["react", "React"], ["node.js", "Node.js"], ["nestjs", "NestJS"],
  ["typescript", "TypeScript"], ["postgresql", "PostgreSQL"], ["graphql", "GraphQL"],
  ["docker", "Docker"], ["github actions", "GitHub Actions"], ["prisma", "Prisma"],
  ["tailwind", "Tailwind"], ["redis", "Redis"], ["javascript", "JavaScript"],
  ["express", "Express"],
];

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
const pick = <T,>(arr: T[], h: number, salt: number) => arr[(h >>> salt) % arr.length];

function cleanTitle(t: string): string {
  const parts = t.split("|").map((p) => p.trim()).filter(Boolean);
  // "Company | Full-Time | Role" style titles: keep the part that looks like a role.
  const role = parts.length > 1 ? parts.filter((p) => !/^(full[\s-]?time|part[\s-]?time|contract|remote|hybrid|on-?site)$/i.test(p)).pop() ?? parts[0] : parts[0] ?? t;
  return role
    .replace(/^\*+|\*+$/g, "")
    .replace(/\s*[\(\[][^)\]]*[\)\]]/g, "")
    .replace(/\s*[—–]\s*.*$/, "") // "Role — Colombia / Remote": drop the location tail
    .replace(/\s*[-,/]\s*(remote|hybrid|worldwide|anywhere|on-?site).*$/i, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
}

function join(list: string[]): string {
  if (list.length <= 1) return list[0] ?? "";
  return `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}`;
}

function greeting(to: string, company: string): string {
  const local = to.split("@")[0].toLowerCase();
  const generic = /^(hr|jobs?|careers?|hiring|recruit\w*|talent|apply|applications|team|info|hello|contact|admin|resume|cv|support|work|join|office|people)$/;
  if (/^[a-z]{3,12}$/.test(local) && !generic.test(local)) {
    return `Hi ${local[0].toUpperCase()}${local.slice(1)},`;
  }
  const c = company && company !== "Unknown" ? company : "";
  return c ? `Hi ${c} team,` : "Hi there,";
}

const PROJECTS = {
  lab: "I built a lab management platform with Next.js, Node.js and PostgreSQL that 24 doctors use every day.",
  hr: "I built a recruitment platform with Next.js, Prisma and PostgreSQL, including AI screening of CVs.",
  clinic: "I built a clinic finance app, a Next.js web app plus a React Native Android app that works offline.",
  laravel: "I moved a large accounting and HR app to Laravel 13 and PHP 8.4 and put it in Docker with CI.",
  market: "I built a B2B marketplace in Next.js and Node.js that manages more than 1,600 carrier numbers.",
};

export interface DraftInput {
  profile: Profile | null;
  settings: Settings;
  job: Job;
  to: string;
}

/**
 * Plain-text application email, about 60 to 90 words. Each job gets its own
 * wording, picked deterministically from the job id so a re-draft is stable.
 */
export function buildDraft(i: DraftInput): { subject: string; body: string } {
  const { profile, settings, job, to } = i;
  const full = settings.smtp.fromName || profile?.name || "Tayyeb Aslam";
  const first = full.split(" ")[0];
  const phone = settings.phone || profile?.phone || "+92 343 4957126";
  const portfolio = (settings.links.portfolio || "https://tayyabaslam.dev").replace(/^https?:\/\//, "").replace(/\/$/, "");
  const h = hash(job.id + job.company);
  const title = cleanTitle(job.title);

  const text = `${job.title} ${job.description}`.toLowerCase();
  const wanted = CLAIMABLE.filter(([k]) => text.includes(k)).map(([, label]) => label);
  const base = ["Next.js", "Node.js", "PostgreSQL"];
  const techs = [...new Set([...wanted, ...base])].slice(0, 3);

  let project = pick(Object.values(PROJECTS), h, 3);
  if (text.includes("laravel") || text.includes("php")) project = PROJECTS.laravel;
  else if (text.includes("react native") || text.includes("expo") || text.includes("mobile")) project = PROJECTS.clinic;
  else if (text.includes("recruit") || text.includes("hiring")) project = PROJECTS.hr;
  else if (text.includes("marketplace") || text.includes("b2b")) project = PROJECTS.market;

  const opener = pick(
    [
      `I'm applying for the ${title} role.`,
      `I'd like to apply for the ${title} position.`,
      `Your ${title} opening caught my eye, so I'm sending my application.`,
    ],
    h,
    1
  );
  const me = pick(
    [
      `I'm a full-stack developer with 3 years of experience, mostly in ${join(techs)}, and I also work with Laravel on the backend.`,
      `I have 3 years as a full-stack developer, mainly ${join(techs)}, plus Laravel when a project needs PHP.`,
      `I work as a full-stack developer (3 years) with ${join(techs)}, and I've shipped Laravel projects too.`,
    ],
    h,
    5
  );
  const where = job.remote
    ? "I'm based in Pakistan, can work remotely and can start right away."
    : "I'm based in Rahim Yar Khan, Pakistan, open to relocating for the right role, and can start right away.";
  const close = pick(
    [`CV attached, work is at ${portfolio}.`, `My CV is attached and my work is at ${portfolio}.`],
    h,
    7
  );

  const body = [
    greeting(to, job.title.match(/^\s*\[([^\]]{2,60})\]/)?.[1] ?? job.company),
    "",
    `${opener} ${me}`,
    "",
    `${project} ${where}`,
    "",
    close,
    "",
    "Thanks,",
    first,
    phone,
  ].join("\n");

  return { subject: `Application: ${title} - ${full}`, body };
}

export function wordCount(body: string): number {
  const core = body.split("\nThanks,")[0];
  return core.split(/\s+/).filter(Boolean).length;
}
