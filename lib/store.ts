import { promises as fs } from "fs";
import path from "path";
import { DATA_DIR } from "./secret";
import type { Settings, Store } from "./types";

const STORE_PATH = path.join(DATA_DIR, "store.json");
export const CV_PATH = path.join(DATA_DIR, "uploads", "cv.pdf");

export function defaultSettings(): Settings {
  return {
    smtp: {
      preset: "gmail",
      host: "smtp.gmail.com",
      port: 465,
      secure: true,
      user: "",
      passEnc: "",
      fromName: "",
      fromEmail: "",
      replyTo: "",
    },
    links: { portfolio: "https://tayyabaslam.dev", github: "https://github.com/Tayyeb-max", linkedin: "" },
    limits: { perDay: 20, delaySec: 90 },
    attachCv: true,
    cvFilename: "Tayyeb-Aslam-CV.pdf",
    phone: "",
    autoApply: false,
    autoMaxAgeDays: 3,
  };
}

export async function readStore(): Promise<Store> {
  const base = defaultSettings();
  try {
    const p = JSON.parse(await fs.readFile(STORE_PATH, "utf-8")) as Partial<Store>;
    const s: Partial<Settings> = p.settings ?? {};
    return {
      profile: p.profile ?? null,
      jobs: Array.isArray(p.jobs) ? p.jobs : [],
      drafts: Array.isArray(p.drafts) ? p.drafts : [],
      lastRefreshAt: p.lastRefreshAt ?? null,
      settings: {
        ...base,
        ...s,
        smtp: { ...base.smtp, ...(s.smtp ?? {}) },
        links: { ...base.links, ...(s.links ?? {}) },
        limits: { ...base.limits, ...(s.limits ?? {}) },
      },
      applied: Array.isArray(p.applied) ? p.applied : [],
      portfolio: p.portfolio ?? null,
    };
  } catch {
    return {
      profile: null,
      jobs: [],
      drafts: [],
      lastRefreshAt: null,
      settings: base,
      applied: [],
      portfolio: null,
    };
  }
}

// Serialise writes so two requests cannot overwrite each other.
let chain: Promise<unknown> = Promise.resolve();

/** Run a mutation against the store and persist it atomically. */
export function updateStore(fn: (store: Store) => void | Promise<void>): Promise<Store> {
  const run = chain
    .catch(() => undefined)
    .then(async () => {
      const store = await readStore();
      await fn(store);
      await fs.mkdir(DATA_DIR, { recursive: true });
      const tmp = `${STORE_PATH}.${process.pid}.tmp`;
      await fs.writeFile(tmp, JSON.stringify(store), "utf-8");
      await fs.rename(tmp, STORE_PATH);
      return store;
    });
  chain = run;
  return run;
}
