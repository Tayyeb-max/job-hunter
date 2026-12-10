export type JobStatus = "found" | "draft" | "sent" | "replied" | "skipped";
export type DraftStatus = "draft" | "sent";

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
}

export interface Store {
  profile: Profile | null;
  jobs: Job[];
  drafts: Draft[];
  /** ISO timestamp of the last successful RSS refresh. */
  lastRefreshAt: string | null;
}
