export type JobStatus = "found" | "draft" | "queued" | "sent" | "replied" | "skipped";
export type DraftStatus = "draft" | "queued" | "sent" | "failed";

export interface Profile {
  name: string;
  email: string;
  phone: string;
  skills: string[];
  yearsExperience: number | null;
  targetRoles: string[];
  highlightProject: string;
  rawText: string;
  updatedAt: string;
}

export interface Job {
  id: string;
  title: string;
  company: string;
  link: string;
  pubDate: string;
  source: string;
  description: string;
  emails: string[];
  /** Where the contact email came from: the posting text or the apply page. */
  emailSource: "posting" | "apply-page" | "none";
  location: string;
  remote: boolean;
  salary: string;
  score: number;
  matchedSkills: string[];
  status: JobStatus;
  foundAt: string;
}

export interface Draft {
  id: string;
  jobId: string;
  jobTitle: string;
  company: string;
  to: string;
  subject: string;
  body: string;
  status: DraftStatus;
  createdAt: string;
  sentAt: string | null;
  queuedAt?: string | null;
  error?: string | null;
  messageId?: string | null;
}

export interface SmtpSettings {
  preset: "gmail" | "outlook" | "zoho" | "brevo" | "custom";
  host: string;
  port: number;
  secure: boolean;
  user: string;
  /** AES-256-GCM encrypted; never returned to the browser. */
  passEnc: string;
  fromName: string;
  fromEmail: string;
  replyTo: string;
}

export interface Settings {
  smtp: SmtpSettings;
  links: { portfolio: string; github: string; linkedin: string };
  limits: { perDay: number; delaySec: number };
  attachCv: boolean;
  cvFilename: string;
  phone: string;
  /** Queue new ready-to-email jobs automatically after every refresh. */
  autoApply: boolean;
  /** Auto-apply only to jobs posted within this many days. */
  autoMaxAgeDays: number;
}

/** Companies / addresses / domains already contacted (never email these twice). */
export interface AppliedEntry {
  company: string;
  email: string;
  domain: string;
  note: string;
  at: string;
}

export interface PortfolioInfo {
  url: string;
  title: string;
  description: string;
  projects: string[];
  fetchedAt: string;
}

export interface Store {
  profile: Profile | null;
  jobs: Job[];
  drafts: Draft[];
  /** ISO timestamp of the last successful RSS refresh. */
  lastRefreshAt: string | null;
  settings: Settings;
  applied: AppliedEntry[];
  portfolio: PortfolioInfo | null;
}

export interface User {
  id: string;
  email: string;
  name: string;
  passHash: string;
  role: "admin" | "user";
  createdAt: string;
}
