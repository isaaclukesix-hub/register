import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { z } from "zod";
import type { Browser } from "puppeteer-core";
import type { Resume, Transcript } from "@/types";
import { DOCUMENT_CSS, DOCUMENT_FONT_FILES, fontFaceCss } from "@/lib/documents/styles";
import { documentFilename } from "@/lib/pdf/filename";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getServerUser } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const bodySchema = z.object({
  type: z.enum(["transcript", "resume"]),
  doc: z.record(z.string(), z.unknown()),
  generatedOn: z.string().max(40).optional(),
});

let fontCss: Promise<string> | null = null;
function loadFonts() {
  fontCss ??= (async () => {
    const dir = path.join(process.cwd(), "public", "fonts");
    const data = new Map<string, string>();
    for (const f of new Set(DOCUMENT_FONT_FILES.map((x) => x.file))) {
      data.set(f, (await readFile(path.join(dir, f))).toString("base64"));
    }
    return fontFaceCss((file) => `data:font/woff2;base64,${data.get(file)}`);
  })().catch((e) => {
    fontCss = null;
    throw e;
  });
  return fontCss;
}

const LOCAL_CANDIDATES = ["/opt/pw-browsers/chromium", "/usr/bin/chromium", "/usr/bin/chromium-browser", "/usr/bin/google-chrome"];

let browserPromise: Promise<Browser> | null = null;
async function getBrowser(): Promise<Browser> {
  if (browserPromise) {
    const b = await browserPromise.catch(() => null);
    if (b?.connected) return b;
    browserPromise = null;
  }
  browserPromise = (async () => {
    const puppeteer = (await import("puppeteer-core")).default;
    let executablePath = process.env.CHROMIUM_EXECUTABLE_PATH;
    if (!executablePath) {
      for (const c of LOCAL_CANDIDATES) {
        const resolved = await resolveExecutable(c);
        if (resolved) {
          executablePath = resolved;
          break;
        }
      }
    }
    if (executablePath) {
      return puppeteer.launch({ executablePath, headless: true, args: ["--no-sandbox", "--disable-gpu", "--font-render-hinting=none"] });
    }
    // Serverless (e.g. Vercel / AWS Lambda): use the bundled Chromium build.
    const chromium = (await import("@sparticuz/chromium")).default;
    return puppeteer.launch({ executablePath: await chromium.executablePath(), headless: true, args: chromium.args });
  })();
  return browserPromise;
}

/** Playwright installs Chromium in a versioned folder; find the binary inside it. */
async function resolveExecutable(p: string): Promise<string | null> {
  if (!existsSync(p)) return null;
  const { stat, readdir } = await import("node:fs/promises");
  if ((await stat(p)).isFile()) return p;
  for (const entry of await readdir(p)) {
    if (!entry.startsWith("chromium")) continue;
    for (const sub of ["chrome-linux64/chrome", "chrome-linux/chrome"]) {
      const full = path.join(p, entry, sub);
      if (existsSync(full)) return full;
    }
  }
  return null;
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
}

/** Reports whether a Chromium binary is available, without launching it. */
export async function GET() {
  if (process.env.CHROMIUM_EXECUTABLE_PATH) return NextResponse.json({ available: existsSync(process.env.CHROMIUM_EXECUTABLE_PATH) });
  for (const c of LOCAL_CANDIDATES) if (await resolveExecutable(c)) return NextResponse.json({ available: true });
  try {
    await import("@sparticuz/chromium");
    return NextResponse.json({ available: Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME) });
  } catch {
    return NextResponse.json({ available: false });
  }
}

export async function POST(req: Request) {
  if (isSupabaseConfigured && !(await getServerUser())) {
    return NextResponse.json({ error: "Sign in to export PDFs." }, { status: 401 });
  }
  const len = Number(req.headers.get("content-length") || 0);
  if (len > 3_000_000) return NextResponse.json({ error: "Document is too large to export." }, { status: 413 });

  let body: z.infer<typeof bodySchema>;
  try {
    body = bodySchema.parse(await req.json());
  } catch {
    return NextResponse.json({ error: "Invalid export request." }, { status: 400 });
  }

  const { renderToStaticMarkup } = await import("react-dom/server");
  const { createElement } = await import("react");
  let markup: string;
  let margin: number;
  let title: string;
  try {
    if (body.type === "transcript") {
      const t = body.doc as unknown as Transcript;
      const { TranscriptDocument } = await import("@/components/documents/transcript-document");
      markup = renderToStaticMarkup(createElement(TranscriptDocument, { transcript: t, generatedOn: body.generatedOn }));
      margin = t.appearance.margin;
      title = documentFilename("transcript", t);
    } else {
      const r = body.doc as unknown as Resume;
      const { ResumeDocument } = await import("@/components/documents/resume-document");
      markup = renderToStaticMarkup(createElement(ResumeDocument, { resume: r }));
      margin = r.appearance.margin;
      title = documentFilename("resume", r);
    }
  } catch (e) {
    console.error("PDF render failed", e);
    return NextResponse.json({ error: "The document could not be rendered." }, { status: 400 });
  }
  margin = Math.min(1.25, Math.max(0.3, Number(margin) || 0.6));

  let browser: Browser;
  try {
    browser = await getBrowser();
  } catch (e) {
    console.error("Chromium unavailable", e);
    browserPromise = null;
    return NextResponse.json({ error: "PDF rendering isn't available on this server." }, { status: 503 });
  }

  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${escapeHtml(title)}</title>
<style>${await loadFonts()}</style>
<style>${DOCUMENT_CSS}</style>
<style>@page{size:Letter;margin:${margin}in}html,body{margin:0;padding:0;background:#fff;-webkit-print-color-adjust:exact;print-color-adjust:exact}</style>
</head><body>${markup}</body></html>`;

  const page = await browser.newPage();
  try {
    await page.setJavaScriptEnabled(false);
    await page.setContent(html, { waitUntil: "load", timeout: 20_000 });
    await page.evaluateHandle("document.fonts.ready").catch(() => undefined);
    const pdf = await page.pdf({ format: "letter", printBackground: true, preferCSSPageSize: true, tagged: true, timeout: 30_000 });
    return new NextResponse(Buffer.from(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${title}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (e) {
    console.error("PDF generation failed", e);
    return NextResponse.json({ error: "PDF generation failed. Try again." }, { status: 500 });
  } finally {
    await page.close().catch(() => undefined);
  }
}
