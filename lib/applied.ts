import { promises as fs } from "fs";
import path from "path";
import { DATA_DIR } from "./secret";
import type { Job, Store } from "./types";

/** Addresses that bounced or must never be mailed. */
export const BAD_ADDRESSES = new Set(
  [
    "careers@codesintech.com", "careers@jostpay.com", "contact@v3solutions.dev",
    "apply@devorbis.com", "careers@gybcommerce.com", "careers@corvidslab.com",
    "careers@darkthornlabs.com", "careers@devdefy.com", "hr@protonsofttech.com",
    "careers@superconeng.com", "hr@aimdigital.tech", "info@webreinvent.com",
    "hello@ahtapus.com", "careers@meddela.net", "hr@dreamnextech.com",
  ].map((s) => s.toLowerCase())
);

const FREE = new Set([
  "gmail.com", "outlook.com", "hotmail.com", "yahoo.com", "msn.com", "icloud.com", "live.com", "proton.me", "protonmail.com",
]);

const SUFFIX =
  /\b(inc|llc|ltd|limited|pvt|private|corp|corporation|co|gmbh|technologies|technology|tech|solutions|solution|software|labs|group|systems|digital|studio|studios|the)\b/g;

export function coreName(company: string): string {
  return company
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(SUFFIX, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export const domainOf = (email: string) => (email.split("@")[1] ?? "").toLowerCase();

interface Seed {
  emails: Set<string>;
  domains: Set<string>;
  corpus: string;
}

let seedCache: { mtime: number; seed: Seed } | null = null;

async function loadSeed(): Promise<Seed> {
  const p = path.join(DATA_DIR, "applied-seed.json");
  try {
    const st = await fs.stat(p);
    if (seedCache && seedCache.mtime === st.mtimeMs) return seedCache.seed;
    const j = JSON.parse(await fs.readFile(p, "utf-8")) as {
      emails: string[];
      domains: string[];
      corpus: string;
    };
    const seed = {
      emails: new Set(j.emails.map((e) => e.toLowerCase())),
      domains: new Set(j.domains.map((e) => e.toLowerCase())),
      corpus: (j.corpus ?? "").toLowerCase(),
    };
    seedCache = { mtime: st.mtimeMs, seed };
    return seed;
  } catch {
    return { emails: new Set(), domains: new Set(), corpus: "" };
  }
}

export interface AppliedIndex {
  check(job: Pick<Job, "company" | "id">, to: string, ignoreDraftId?: string): string | null;
}

/** Build a checker once, then test many jobs against it. */
export async function appliedIndex(store: Store): Promise<AppliedIndex> {
  const seed = await loadSeed();
  const sent = store.drafts.filter((d) => d.status === "sent");
  const manual = store.applied;
  const emails = new Set<string>([...seed.emails, ...manual.map((a) => a.email.toLowerCase()).filter(Boolean)]);
  const domains = new Set<string>([...seed.domains, ...manual.map((a) => a.domain.toLowerCase()).filter(Boolean)]);
  const companies = new Set<string>(manual.map((a) => coreName(a.company)).filter((c) => c.length >= 4));
  for (const d of sent) {
    emails.add(d.to.toLowerCase());
    const dom = domainOf(d.to);
    if (dom && !FREE.has(dom)) domains.add(dom);
    const c = coreName(d.company);
    if (c.length >= 4) companies.add(c);
  }
  const queued = store.drafts.filter((d) => d.status === "queued");

  return {
    check(job, to, ignoreDraftId) {
      const e = to.toLowerCase();
      const dom = domainOf(e);
      if (BAD_ADDRESSES.has(e)) return "address bounced earlier";
      if (emails.has(e)) return "already emailed this address";
      if (dom && !FREE.has(dom) && domains.has(dom)) return `already contacted ${dom}`;
      const core = coreName(job.company);
      if (core.length >= 4) {
        if (companies.has(core)) return `already applied to ${job.company}`;
        const rx = new RegExp(`\\b${core.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`);
        if (rx.test(seed.corpus)) return `${job.company} is in your applied log`;
      }
      const q = queued.find((d) => d.id !== ignoreDraftId && (d.to.toLowerCase() === e || (dom && !FREE.has(dom) && domainOf(d.to) === dom)));
      if (q) return "another draft to this company is already queued";
      return null;
    },
  };
}
