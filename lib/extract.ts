/** Extract email addresses from free text. Filters out obvious non-contact addresses. */
export function extractEmails(text: string): string[] {
  if (!text) return [];
  const matches = text.match(
    /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g
  );
  if (!matches) return [];
  const blocked = /^(noreply|no-reply|donotreply|do-not-reply|support|unsubscribe|mailer-daemon|postmaster)/i;
  const seen = new Set<string>();
  const out: string[] = [];
  for (const m of matches) {
    const lower = m.toLowerCase();
    // Skip image/asset URLs and tracking pixels that look like emails.
    if (/\.(png|jpg|jpeg|gif|svg|webp|ico)$/i.test(lower)) continue;
    if (blocked.test(lower.split("@")[0])) continue;
    if (!seen.has(lower)) {
      seen.add(lower);
      out.push(lower);
    }
  }
  return out;
}

/**
 * Drop addresses that belong to the job board itself (footer/contact addresses such as
 * info@ or privacy@ of the site the posting is listed on) and role mailboxes nobody reads for hiring.
 */
export function cleanEmails(emails: string[], link: string): string[] {
  let host = "";
  try {
    host = new URL(link).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    host = "";
  }
  const root = host.split(".").slice(-2).join(".");
  const role = /^(info|privacy|security|legal|dpo|gdpr|abuse|press|media|sales|billing|mysalary|salesint|admin|webmaster|contact|hello\+|team\+)$/i;
  return emails.filter((e) => {
    const [local, domain] = e.toLowerCase().split("@");
    if (root && (domain === root || domain.endsWith(`.${root}`))) return false; // the board's own address
    if (role.test(local)) return false;
    return true;
  });
}

/** Skills we know how to recognise in CV text and job descriptions. */
export const KNOWN_SKILLS = [
  "laravel", "php", "node.js", "nodejs", "express", "nestjs", "nest.js",
  "react", "next.js", "nextjs", "typescript", "javascript",
  "react native", "expo", "postgresql", "postgres", "mysql", "redis",
  "prisma", "supabase", "docker", "graphql", "websocket", "socket.io",
  "tailwind", "python", "django", "vue", "angular", "aws", "azure",
  "vercel", "github actions", "jest", "vitest", "playwright",
  "mongodb", "firebase", "rest api", "restful", "html", "css",
];

/** Find which known skills appear in a block of text. */
export function extractSkills(text: string): string[] {
  const lower = ` ${text.toLowerCase()} `;
  const found: string[] = [];
  for (const skill of KNOWN_SKILLS) {
    // Word-boundary-ish check so "go" doesn't match "going".
    const escaped = skill.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (new RegExp(`[^a-z0-9]${escaped}[^a-z0-9]`, "i").test(lower)) {
      found.push(skill);
    }
  }
  // Normalise aliases.
  return [...new Set(found.map(normaliseSkill))];
}

function normaliseSkill(skill: string): string {
  const map: Record<string, string> = {
    nodejs: "node.js",
    "nest.js": "nestjs",
    nextjs: "next.js",
    postgres: "postgresql",
  };
  return map[skill] ?? skill;
}

/** Score a job (0-100) by how many of the CV skills it mentions. */
export function matchScore(
  jobText: string,
  cvSkills: string[]
): { score: number; matched: string[] } {
  if (cvSkills.length === 0) return { score: 0, matched: [] };
  const lower = jobText.toLowerCase();
  const matched = cvSkills.filter((skill) => {
    const escaped = skill.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`[^a-z0-9]${escaped}[^a-z0-9]`, "i").test(` ${lower} `);
  });
  const score = Math.round((matched.length / cvSkills.length) * 100);
  return { score, matched };
}

/** Pull a plausible name/email/phone out of CV text. */
export function extractContact(text: string): {
  name: string;
  email: string;
  phone: string;
} {
  const email = extractEmails(text)[0] ?? "";
  const phoneMatch = text.match(/(\+?\d[\d\s()-]{7,}\d)/);
  const phone = phoneMatch ? phoneMatch[1].trim() : "";
  // First non-empty line is usually the name on a CV.
  const firstLine = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .find((l) => l.length > 1 && l.length < 60 && !/[@\d]/.test(l));
  // Fallback: some parsers join everything into one long line — the CV
  // usually still starts with the name ("Tayyeb Aslam Full-Stack ...").
  const leadingName =
    firstLine ??
    text.match(/^\s*([A-Z][a-z]+ [A-Z][a-z]+)\b/)?.[1] ??
    "";
  return { name: leadingName, email, phone };
}

/** Years of experience: look for "N years" phrasing, else null. */
export function extractYears(text: string): number | null {
  const patterns = [
    /(\d+)\+?\s*(?:years?|yrs?)\s+(?:of\s+)?(?:experience|exp)\b/i,
    /(\d+)\+?\s*years?\s+of\s+(?:production|work)\b/i,
    /(\d+)\+?\s*years?\s+(?:production|full-stack|fullstack)\b/i,
  ];
  for (const p of patterns) {
    const m = text.match(p);
    if (m) return parseInt(m[1], 10);
  }
  return null;
}

/** Pick one real project from the CV to mention in emails. */
export function pickHighlightProject(text: string): string {
  const known = ["Graphy Arabia", "Chitzy", "DentaFlow", "Quick Switch 24/7"];
  for (const p of known) {
    if (text.toLowerCase().includes(p.toLowerCase())) return p;
  }
  return "";
}

export const PROJECT_BLURBS: Record<string, string> = {
  "Graphy Arabia":
    "Graphy Arabia, a Node.js + React platform I built so dentists and labs can collaborate on patient cases in one place instead of paper notes and spreadsheets",
  Chitzy:
    "Chitzy, an end-to-end encrypted chat app I built with Next.js and TypeScript, with live messaging, groups, and voice and video calls",
  DentaFlow:
    "DentaFlow, a full-stack dental practice platform I built with Next.js and PostgreSQL",
  "Quick Switch 24/7":
    "Quick Switch 24/7, a NestJS service I built for always-on switching",
};

/** Extract a salary string like "$2,200–$3,500/month" or "PKR 200,000/month" if present. */
export function extractSalary(text: string): string {
  const patterns = [
    /\$\s?[\d,]+(?:\s?k)?\s?(?:-|–|to)\s?\$?\s?[\d,]+(?:\s?k)?\s?(?:\/\s?(?:mo|month|yr|year)|per\s+(?:month|year))?/i,
    /\$\s?[\d,]+(?:\s?k)?\s?(?:\/\s?(?:mo|month|yr|year)|per\s+(?:month|year))/i,
    /(?:PKR|Rs\.?)\s?[\d,]+\s?(?:-|–|to)\s?(?:PKR|Rs\.?)?\s?[\d,]+\s?(?:\/\s?month|per\s+month)?/i,
    /€\s?[\d,]+(?:\s?-|–|to\s?)?\s?€?\s?[\d,]*\s?(?:\/\s?(?:mo|month|yr|year)|per\s+(?:month|year))?/i,
  ];
  for (const p of patterns) {
    const m = text.match(p);
    if (m) return m[0].replace(/\s+/g, " ").trim();
  }
  return "";
}

const PLACE_WORDS = [
  "worldwide", "global", "anywhere", "pakistan", "lahore", "karachi",
  "islamabad", "india", "philippines", "latam", "latin america", "europe",
  "usa", "united states", "uk", "united kingdom", "canada", "australia",
  "uae", "dubai", "saudi arabia", "remote",
];

/** Best-effort location: "Remote" / "Remote (Worldwide)" / a named place, else "". */
export function extractLocation(text: string): { location: string; remote: boolean } {
  const lower = text.toLowerCase();
  const remote = /\bremote\b/.test(lower);
  for (const place of PLACE_WORDS) {
    if (place === "remote") continue;
    if (lower.includes(place)) {
      const label = place.replace(/\b\w/g, (c) => c.toUpperCase());
      return { location: remote ? `Remote (${label})` : label, remote };
    }
  }
  return { location: remote ? "Remote" : "", remote };
}
