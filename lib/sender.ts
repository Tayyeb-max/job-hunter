import { buildCv, pickFocus, DEFAULT_CONTACT } from "./cvgen";
import { promises as dns } from "dns";
import { readStore, updateStore } from "./store";
import { appliedIndex } from "./applied";
import { sendEmail, smtpReady } from "./mailer";
import { refreshJobs } from "./refresh";

const sameDay = (iso: string | null) => {
  if (!iso) return false;
  const a = new Date(iso);
  const b = new Date();
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
};

export async function hasMx(email: string): Promise<boolean> {
  const dom = email.split("@")[1];
  if (!dom) return false;
  // 1) system resolver, 2) DNS over HTTPS (works where c-ares/UDP DNS is blocked or broken)
  try {
    const mx = await Promise.race([
      dns.resolveMx(dom),
      new Promise<never>((_, rej) => setTimeout(() => rej(Object.assign(new Error("timeout"), { code: "ETIMEOUT" })), 4000)),
    ]);
    if (mx.length) return true;
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code;
    if (code === "ENOTFOUND") return false;
  }
  try {
    const r = await fetch(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(dom)}&type=MX`, {
      headers: { accept: "application/dns-json" },
      signal: AbortSignal.timeout(8000),
    });
    const j = (await r.json()) as { Status?: number; Answer?: { type: number }[] };
    if (j.Answer?.some((a) => a.type === 15)) return true;
    if (j.Status === 3) return false;
  } catch {
    /* fall through */
  }
  try {
    return (await dns.resolve4(dom)).length > 0;
  } catch {
    return false;
  }
}

let busy = false;


/** Send at most one queued draft, honouring the daily cap and the delay between sends. */
export async function processQueue(): Promise<string> {
  if (busy) return "busy";
  busy = true;
  try {
    const store = await readStore();
    const s = store.settings;
    if (!smtpReady(s.smtp)) return "smtp-not-configured";
    const queued = store.drafts.filter((d) => d.status === "queued").sort((a, b) => (a.queuedAt ?? "").localeCompare(b.queuedAt ?? ""));
    if (!queued.length) return "empty";

    const sentToday = store.drafts.filter((d) => d.status === "sent" && sameDay(d.sentAt));
    if (sentToday.length >= s.limits.perDay) return "daily-cap";
    const last = store.drafts.map((d) => d.sentAt).filter(Boolean).sort().pop();
    if (last && Date.now() - Date.parse(last) < s.limits.delaySec * 1000) return "waiting";

    const idx = await appliedIndex(store);
    const draft = queued[0];
    const job = store.jobs.find((j) => j.id === draft.jobId);
    const fail = async (msg: string) => {
      await updateStore((x) => {
        const d = x.drafts.find((z) => z.id === draft.id);
        if (d) {
          d.status = "failed";
          d.error = msg;
        }
        const j = x.jobs.find((z) => z.id === draft.jobId);
        if (j && j.status === "queued") j.status = "found";
      });
      return `failed: ${msg}`;
    };

    const dup = idx.check({ company: draft.company, id: draft.jobId }, draft.to, draft.id);
    if (dup) return fail(`skipped, ${dup}`);
    if (!(await hasMx(draft.to))) return fail("domain has no mail server");

    let cvBuffer: Uint8Array | undefined;
    if (s.attachCv && job) {
      try {
        cvBuffer = await buildCv({ contact: { ...DEFAULT_CONTACT, ...(store.profile?.email ? { email: store.profile.email } : {}) }, focus: pickFocus(job) });
      } catch {
        cvBuffer = undefined; // fall back to the uploaded CV
      }
    }
    try {
      const { messageId } = await sendEmail(s.smtp, {
        cvBuffer,
        to: draft.to,
        subject: draft.subject,
        body: draft.body,
        attachCv: s.attachCv,
        cvFilename: s.cvFilename,
      });
      await updateStore((x) => {
        const d = x.drafts.find((z) => z.id === draft.id);
        if (d) {
          d.status = "sent";
          d.sentAt = new Date().toISOString();
          d.messageId = messageId;
          d.error = null;
        }
        const j = x.jobs.find((z) => z.id === draft.jobId);
        if (j) j.status = "sent";
      });
      void job;
      return "sent";
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      // Auth/connection problems should not burn through the queue: put it back and stop.
      if (/auth|credential|535|534|ECONN|ETIMEDOUT|ENOTFOUND|EAUTH|Invalid login/i.test(msg)) {
        await updateStore((x) => {
          const d = x.drafts.find((z) => z.id === draft.id);
          if (d) d.error = `SMTP problem: ${msg}`;
        });
        return `smtp-problem: ${msg}`;
      }
      return fail(msg);
    }
  } finally {
    busy = false;
  }
}

declare global {
  // eslint-disable-next-line no-var
  var __jhStarted: boolean | undefined;
}

/** Background loops: queue sender every 30s, job refresh every 30 minutes. */
export function startBackground(): void {
  if (globalThis.__jhStarted) return;
  globalThis.__jhStarted = true;
  setInterval(() => {
    processQueue().catch((e) => console.error("[job-hunter] queue error:", e));
  }, 30_000);
  // Jobs are posted all day, so look for new ones every 15 minutes (each source also has its own
  // minimum gap, so heavy ones like company boards only run every few hours). The first pass runs
  // 2 minutes after start so a restart does not leave a 15-minute blind spot.
  let refreshing = false;
  const pass = () => {
    if (refreshing) return;
    refreshing = true;
    refreshJobs()
      .then((r) => console.log(`[job-hunter] auto-refresh: ${r.added} new, ${r.queued} queued, ${r.errors.length} source errors`))
      .catch((e) => console.error("[job-hunter] refresh failed:", e))
      .finally(() => { refreshing = false; });
  };
  setTimeout(pass, 2 * 60_000);
  setInterval(pass, 15 * 60_000);
  console.log("[job-hunter] background loops started");
}
