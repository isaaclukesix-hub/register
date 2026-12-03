import { NextResponse } from "next/server";
import { extractTextItems } from "unpdf";
import { parseTranscriptText } from "@/lib/import/parse";

export const runtime = "nodejs";
export const maxDuration = 30;

const MAX_BYTES = 5 * 1024 * 1024;

type Item = { str: string; x: number; y: number; width: number };

/**
 * Rebuilds reading-order lines from positioned PDF text. Pages laid out in two
 * columns (common for transcripts) are read column by column.
 */
function itemsToText(pages: Item[][]): string {
  const out: string[] = [];
  for (const items of pages) {
    const real = items.filter((i) => i.str.trim());
    if (!real.length) continue;
    const minX = Math.min(...real.map((i) => i.x));
    const maxX = Math.max(...real.map((i) => i.x + i.width));
    const mid = (minX + maxX) / 2;

    const rows = new Map<number, Item[]>();
    for (const it of real) {
      const key = Math.round(it.y / 2.5);
      rows.set(key, [...(rows.get(key) ?? []), it]);
    }
    const sorted = Array.from(rows.entries())
      .sort((a, b) => b[0] - a[0])
      .map(([, r]) => r.sort((a, b) => a.x - b.x));

    const gapAtMid = (r: Item[]) => !r.some((i) => i.x < mid - 6 && i.x + i.width > mid + 6) && r.some((i) => i.x < mid) && r.some((i) => i.x >= mid);
    const twoColumn = sorted.filter(gapAtMid).length >= Math.max(3, sorted.length * 0.3);
    const join = (r: Item[]) => r.map((i) => i.str.trim()).join(" ").replace(/\s+/g, " ").trim();

    if (twoColumn) {
      const left: string[] = [];
      const right: string[] = [];
      for (const r of sorted) {
        if (gapAtMid(r)) {
          left.push(join(r.filter((i) => i.x < mid)));
          right.push(join(r.filter((i) => i.x >= mid)));
        } else {
          // Full-width rows (headers, footers) flush both columns to keep order.
          out.push(...left.splice(0), ...right.splice(0), join(r));
        }
      }
      out.push(...left, ...right);
    } else {
      out.push(...sorted.map(join));
    }
  }
  return out.filter(Boolean).join("\n");
}

export async function POST(request: Request) {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "Upload a PDF file." }, { status: 400 });
  }
  const file = form.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "Upload a PDF file." }, { status: 400 });
  if (file.size > MAX_BYTES) return NextResponse.json({ error: "The file is larger than 5 MB." }, { status: 413 });

  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!(bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46)) {
    return NextResponse.json({ error: "This file is not a PDF." }, { status: 415 });
  }

  try {
    const { items } = await extractTextItems(bytes);
    const text = itemsToText(items as Item[][]);
    if (!text.trim()) {
      return NextResponse.json(
        { error: "No selectable text was found. Scanned PDFs are images and cannot be read; please enter those courses manually or upload a CSV." },
        { status: 422 },
      );
    }
    // The file is processed in memory and never stored.
    return NextResponse.json(parseTranscriptText(text));
  } catch {
    return NextResponse.json({ error: "We couldn't read this PDF. It may be encrypted or damaged." }, { status: 422 });
  }
}
