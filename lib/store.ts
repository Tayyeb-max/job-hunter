import { promises as fs } from "fs";
import path from "path";
import type { Store } from "./types";

const DATA_DIR = path.join(process.cwd(), "data");
const STORE_PATH = path.join(DATA_DIR, "store.json");

const EMPTY_STORE: Store = { profile: null, jobs: [], drafts: [], lastRefreshAt: null };

export async function readStore(): Promise<Store> {
  try {
    const raw = await fs.readFile(STORE_PATH, "utf-8");
    const parsed = JSON.parse(raw) as Store;
    return {
      profile: parsed.profile ?? null,
      jobs: Array.isArray(parsed.jobs) ? parsed.jobs : [],
      drafts: Array.isArray(parsed.drafts) ? parsed.drafts : [],
      lastRefreshAt: parsed.lastRefreshAt ?? null,
    };
  } catch {
    return structuredClone(EMPTY_STORE);
  }
}

export async function writeStore(store: Store): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(STORE_PATH, JSON.stringify(store, null, 2), "utf-8");
}

/** Run a mutation against the store and persist it. */
export async function updateStore(
  fn: (store: Store) => void | Promise<void>
): Promise<Store> {
  const store = await readStore();
  await fn(store);
  await writeStore(store);
  return store;
}
