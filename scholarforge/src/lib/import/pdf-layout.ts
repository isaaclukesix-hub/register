export type PdfTextItem = { str: string; x: number; y: number; width: number; height?: number };

type Row = { y: number; items: PdfTextItem[] };
type Kind = "both" | "left" | "right" | "span";

/** Groups items into visual lines, tolerating small baseline offsets (badges, superscripts). */
function groupRows(items: PdfTextItem[]): Row[] {
  const sorted = [...items].sort((a, b) => b.y - a.y || a.x - b.x);
  const rows: Row[] = [];
  for (const it of sorted) {
    const tol = Math.max(2.5, (it.height ?? 8) * 0.45);
    const row = rows.find((r) => Math.abs(r.y - it.y) <= tol);
    if (row) row.items.push(it);
    else rows.push({ y: it.y, items: [it] });
  }
  rows.sort((a, b) => b.y - a.y);
  rows.forEach((r) => r.items.sort((a, b) => a.x - b.x));
  return rows;
}

const join = (items: PdfTextItem[]) =>
  items
    .map((i) => i.str.trim())
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();

/**
 * Rebuilds reading-order lines from positioned PDF text. Pages laid out in two
 * columns (common for transcripts) are read column by column. Rows that only
 * have text on one side stay in their column inside a two-column block, which
 * runs until the next full-width line.
 */
export function itemsToText(pages: PdfTextItem[][]): string {
  const out: string[] = [];
  for (const items of pages) {
    const real = items.filter((i) => i.str.trim());
    if (!real.length) continue;
    const minX = Math.min(...real.map((i) => i.x));
    const maxX = Math.max(...real.map((i) => i.x + i.width));
    const mid = (minX + maxX) / 2;
    const rows = groupRows(real);

    const kindOf = (r: Row): Kind => {
      if (r.items.some((i) => i.x < mid - 6 && i.x + i.width > mid + 6)) return "span";
      const l = r.items.some((i) => i.x < mid);
      const rt = r.items.some((i) => i.x >= mid);
      return l && rt ? "both" : l ? "left" : "right";
    };
    const kinds = rows.map(kindOf);
    const twoColumn = kinds.filter((k) => k === "both").length >= Math.max(3, rows.length * 0.25);
    if (!twoColumn) {
      out.push(...rows.map((r) => join(r.items)));
      continue;
    }

    // A one-sided row stays in the columns while the block is open: the nearest
    // two-sided-or-span row above it is two-sided. A full-width row closes the block.
    // (Columns often end unevenly, so the row below can't be required to be two-sided.)
    const above = (i: number): Kind | null => {
      for (let j = i - 1; j >= 0; j--) if (kinds[j] === "both" || kinds[j] === "span") return kinds[j];
      return null;
    };
    const left: string[] = [];
    const right: string[] = [];
    const flush = () => out.push(...left.splice(0), ...right.splice(0));
    rows.forEach((r, i) => {
      const k = kinds[i];
      const inColumns = k === "both" || ((k === "left" || k === "right") && above(i) === "both");
      if (!inColumns) {
        flush();
        out.push(join(r.items));
        return;
      }
      const l = join(r.items.filter((it) => it.x < mid));
      const rt = join(r.items.filter((it) => it.x >= mid));
      if (l) left.push(l);
      if (rt) right.push(rt);
    });
    flush();
  }
  return out.filter(Boolean).join("\n");
}
