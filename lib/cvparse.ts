import { createRequire } from "module";
import { execFile } from "child_process";
import { promisify } from "util";
import * as fs from "fs/promises";
import * as path from "path";

const execFileAsync = promisify(execFile);

/**
 * Extract text from a PDF buffer. Tries, in order:
 * 1. pdf-parse (fast, pure JS) — but it chokes on some ReportLab PDFs
 *    ("bad XRef entry", e.g. Tayyeb's own CV).
 * 2. pdfjs-dist (Mozilla pdf.js, modern) — handles those PDFs fine.
 * 3. `pdftotext` (poppler) — only if installed on the machine.
 * Throws only if every method fails.
 */
export async function parsePdfText(buffer: Buffer): Promise<string> {
  const errors: string[] = [];

  // 1. pdf-parse
  try {
    const require = createRequire(import.meta.url);
    const pdfParse = require("pdf-parse") as (data: Buffer) => Promise<{ text: string }>;
    const { text } = await pdfParse(buffer);
    if (text && text.trim().length >= 20) return text;
    errors.push("pdf-parse: no text extracted");
  } catch (err) {
    errors.push(`pdf-parse: ${err instanceof Error ? err.message : String(err)}`);
  }

  // 2. pdfjs-dist (ESM — dynamic import)
  try {
    const pdfjs = (await import("pdfjs-dist/legacy/build/pdf.mjs")) as typeof import("pdfjs-dist");
    const data = new Uint8Array(buffer);
    // pdfjs-dist is external (next.config serverComponentsExternalPackages),
    // so Node resolves its worker file natively from node_modules.
    const doc = await pdfjs.getDocument({ data, isEvalSupported: false }).promise;
    let text = "";
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      const content = await page.getTextContent();
      text += content.items.map((it) => ("str" in it ? it.str : "")).join(" ") + "\n";
    }
    if (text.trim().length >= 20) return text;
    errors.push("pdfjs-dist: no text extracted");
  } catch (err) {
    errors.push(`pdfjs-dist: ${err instanceof Error ? err.message : String(err)}`);
  }

  // 3. pdftotext (poppler-utils), if present on the system.
  // NOTE: pdftotext cannot reliably read a PDF from stdin in this
  // environment (it hangs), so write to a temp file first.
  try {
    const { tmpdir } = await import("os");
    const tmpPath = path.join(tmpdir(), `job-hunter-cv-${Date.now()}.pdf`);
    await fs.writeFile(tmpPath, buffer);
    try {
      const { stdout } = await execFileAsync("pdftotext", ["-layout", tmpPath, "-"], {
        maxBuffer: 10 * 1024 * 1024,
        timeout: 15000,
      });
      if (stdout && stdout.trim().length >= 20) return stdout;
      errors.push("pdftotext: no text extracted");
    } finally {
      await fs.unlink(tmpPath).catch(() => undefined);
    }
  } catch (err) {
    errors.push(`pdftotext: ${err instanceof Error ? err.message : "not available"}`);
  }

  throw new Error(`Could not read text from this PDF. Tried: ${errors.join(" | ")}`);
}
