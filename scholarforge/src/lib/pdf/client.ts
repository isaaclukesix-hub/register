"use client";
import type { Resume, Transcript } from "@/types";
import { documentFilename } from "./filename";

export class PdfUnavailableError extends Error {}

/** Requests a server-rendered PDF and downloads it. */
export async function exportPdf(type: "transcript" | "resume", doc: Transcript | Resume): Promise<string> {
  const filename = documentFilename(type, doc);
  const res = await fetch("/api/pdf", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ type, doc, generatedOn: new Date().toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }) }),
  });
  if (!res.ok) {
    let message = "PDF export failed.";
    try {
      message = (await res.json()).error ?? message;
    } catch {}
    if (res.status === 503) throw new PdfUnavailableError(message);
    throw new Error(message);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return filename;
}

/**
 * Browser print fallback. Prints only the document element (no app chrome) at
 * US Letter with the document's margins. Users can choose "Save as PDF".
 */
export function printDocument(element: HTMLElement, marginIn: number, title: string) {
  const iframe = document.createElement("iframe");
  iframe.style.position = "fixed";
  iframe.style.right = "0";
  iframe.style.bottom = "0";
  iframe.style.width = "0";
  iframe.style.height = "0";
  iframe.style.border = "0";
  document.body.appendChild(iframe);
  const styles = Array.from(document.querySelectorAll("style, link[rel=stylesheet]"))
    .map((n) => n.outerHTML)
    .join("\n");
  const d = iframe.contentDocument!;
  d.open();
  d.write(
    `<!doctype html><html><head><meta charset="utf-8"><title>${title.replace(/</g, "")}</title>${styles}<style>@page{size:letter;margin:${marginIn}in}html,body{margin:0;background:#fff}</style></head><body>${element.outerHTML}</body></html>`,
  );
  d.close();
  const go = () => {
    iframe.contentWindow?.focus();
    iframe.contentWindow?.print();
    setTimeout(() => iframe.remove(), 1000);
  };
  if (d.fonts?.ready) d.fonts.ready.then(() => setTimeout(go, 50));
  else setTimeout(go, 300);
}
