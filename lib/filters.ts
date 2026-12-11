import { cleanEmails } from "./extract";
import type { Job } from "./types";

const DEV_TITLE =
  /full[\s-]?stack|node|laravel|php|react|next\.?js|mern|typescript|javascript|web (dev|eng)|software (eng|dev)|back[\s-]?end|front[\s-]?end|\bdeveloper\b|\bengineer\b/i;

const WRONG_TITLE =
  /\b(ios|android|devops|sre|site reliability|data (scien|eng|anal)|machine learning|\bml\b|security|embedded|\.net|c#|java|golang|\bgo\b|rust|ruby|rails|python|django|flutter|salesforce|qa|sdet|test|designer|support|sales|marketing|recruit|wordpress|shopify|kotlin|swift|elixir|scala|c\+\+|unity|solidity|blockchain|web3|infrastructure|platform engineer|cloud|ai agent|llm|genai|devrel|customer|analyst|accountant|writer|manager|director|head of|vp\b|architect|staff|principal|intern)\b/i;

// Titles that are clearly not software web roles even though they say "engineer".
const OTHER_ENGINEERING = /\b(nuclear|commissioning|mechanical|electrical|civil|chemical|hardware|manufacturing|process|field|structural|it systems|systems administrator|power (automate|platform|bi)|dynamics 365|servicenow|mainframe|cobol|sharepoint|network)\b/i;
// Country-restricted titles like "Software Developer II — Colombia" (Pakistan is fine).
const COUNTRY_IN_TITLE = /\b(colombia|brazil|mexico|argentina|chile|peru|latam|india|philippines|poland|romania|ukraine|portugal|spain|germany|france|canada|usa|united states|uk|united kingdom|ireland|netherlands|australia|japan|singapore|south africa|nigeria|kenya|egypt|turkey)\b/i;

const SENIOR = /\b(senior|sr\.?|lead)\b/i;
const NON_WEB_ROLE = /\b(ai|ml|applied|forward[\s-]deployed|solutions?|services?|deployed|customer|success|implementation|consultant|operations|ops|sap|erp|crm|hardware|network)\b/i;
const WEB_HINT = /full[\s-]?stack|web|node|react|next|laravel|php|javascript|typescript|front[\s-]?end|back[\s-]?end/i;

const REGION_ONLY =
  /(must (be|reside|live)[^.]{0,40}(u\.?s\.?|united states|uk|united kingdom|eu|europe|canada)|authori[sz]ed to work in the (u\.?s\.?|united states|uk|eu)|(us|u\.s\.|uk|eu|canada|europe)[\s-]*(only|based only|residents only)|no visa sponsorship|must be located in|work authorization (in|for) the)/i;

const BAD_MAIL_LOCAL =
  /^(security|privacy|legal|abuse|press|media|pr|dpo|compliance|billing|sales|marketing|noreply|no-reply|donotreply|support|help|accommodation|accommodations|reasonableaccommodations|candidate_accommodations|accessibility|partnerships|investors|ir|postmaster|webmaster|benefits|inclusion|diversity|dei|belonging|payroll|invoices|finance|accounting|events|community|interns|internships|ethics|whistleblower)$/i;
const BAD_MAIL_ANY = /\.(comi|coma|comm|cpm|con)$|accommodat|security|privacy|unsubscribe|abuse|tinyboards\.co|^u00[0-9a-f]{2}|^(example|email|name|you|yourname|your\.name|firstname|first\.last|john|jane|test|user)@|@(domain|example|email|company|yourcompany|test)\.(com|org|net|io)$|\.(png|jpg|jpeg|gif|svg|webp)$/i;
const GOOD_MAIL = /^(jobs|careers|career|hr|hiring|recruit|recruiting|recruitment|talent|apply|applications|join|team|resume|cv|work)$/i;

export function pickEmail(job: Job): string | null {
  const ok = cleanEmails(job.emails, job.link).filter((e) => {
    const [local] = e.toLowerCase().split("@");
    return !BAD_MAIL_LOCAL.test(local) && !BAD_MAIL_ANY.test(e);
  });
  if (!ok.length) return null;
  const named = ok.find((e) => !GOOD_MAIL.test(e.split("@")[0]) && /^[a-z]+(\.[a-z]+)?$/.test(e.split("@")[0]));
  return named ?? ok.find((e) => GOOD_MAIL.test(e.split("@")[0])) ?? ok[0];
}

export interface Verdict {
  eligible: boolean;
  reasons: string[]; // hard blocks
  warns: string[];
  email: string | null;
  /** "email" = a usable hiring address exists; "form" = apply through the posting link. */
  channel: "email" | "form";
}

/**
 * anyCountry=false (default): remote anywhere, on-site/hybrid only in Pakistan.
 * anyCountry=true: the user picked "whole world" or a country, so on-site abroad and
 * region-limited roles are shown with a warning (needs relocation / visa) instead of hidden.
 */
export function evaluateJob(job: Job, maxAgeDays = 7, now = Date.now(), anyCountry = false): Verdict {
  const reasons: string[] = [];
  const warns: string[] = [];
  const email = pickEmail(job);

  if (!DEV_TITLE.test(job.title)) reasons.push("not a developer role");
  if (/\bis hiring\b|\bhiring:/i.test(job.title)) reasons.push("multi-role hiring post, not one role");
  const wrong = job.title.match(WRONG_TITLE);
  if (wrong) reasons.push(`outside my stack/level: ${wrong[0].toLowerCase()}`);
  else if (NON_WEB_ROLE.test(job.title) && !WEB_HINT.test(job.title)) reasons.push("AI/solutions/services role, not web development");
  if (OTHER_ENGINEERING.test(job.title)) reasons.push("not a software web role");
  const where = `${job.location || ""} ${job.title}`;
  const isRemote = job.remote || /remote|anywhere|worldwide|global|distributed/i.test(where);
  const abroad = (!isRemote && !!job.location && !/pakistan/i.test(job.location)) || (!isRemote && COUNTRY_IN_TITLE.test(job.title) && !/pakistan/i.test(job.title));
  if (abroad) {
    if (anyCountry) warns.push("on-site abroad, needs relocation or visa");
    else reasons.push("on-site/hybrid outside Pakistan");
  }
  else if (isRemote && COUNTRY_IN_TITLE.test(where) && !/pakistan|worldwide|anywhere|global/i.test(where)) warns.push("remote, but listed for one country");
  if (SENIOR.test(job.title)) warns.push("senior title");
  const text = `${job.title} ${job.description}`;
  if (REGION_ONLY.test(text)) {
    if (anyCountry) warns.push("region restricted, may need work authorization");
    else reasons.push("region restricted (US/UK/EU)");
  }
  if (job.pubDate) {
    const t = Date.parse(job.pubDate);
    if (maxAgeDays > 0 && !Number.isNaN(t) && now - t > maxAgeDays * 86400_000) {
      reasons.push(maxAgeDays === 1 ? "older than 24 hours" : `older than ${maxAgeDays} days`);
    }
  }
  if (/\baws\b/i.test(text) && /(required|must|experience (with|in))[^.]{0,60}\baws\b|\baws\b[^.]{0,40}(required|must)/i.test(text)) {
    warns.push("asks for AWS");
  }
  if (/\b(5|6|7|8|10)\+?\s*years/i.test(text)) warns.push("asks 5+ years");
  return { eligible: reasons.length === 0, reasons, warns, email, channel: email ? "email" : "form" };
}
