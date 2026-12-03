import { NextResponse } from "next/server";
import { extractTextItems } from "unpdf";
import { parseTranscriptText } from "@/lib/import/parse";
import { itemsToText, type PdfTextItem } from "@/lib/import/pdf-layout";

export const runtime = "nodejs";
export const maxDuration = 30;

const MAX_BYTES = 5 * 1024 * 1024;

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
    const text = itemsToText(items as PdfTextItem[][]);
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
