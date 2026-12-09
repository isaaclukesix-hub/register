"use client";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { TermGpa } from "@/lib/gpa/engine";
import { formatGpa } from "@/lib/gpa/engine";

/** Validated pair (lightness band, CVD separation, contrast) for the two GPA series. */
export const SERIES = { unweighted: "#4F8EF7", weighted: "#1E4FD8" };

export function GpaChart({ rows, precision = 2 }: { rows: TermGpa[]; precision?: number }) {
  const data = rows
    .filter((r) => r.includedCount > 0)
    .map((r) => ({ name: r.term.label.replace(" grade", ""), year: r.term.schoolYear, unweighted: r.unweighted, weighted: r.weighted }));
  if (!data.length) return <p className="py-10 text-center text-[13px] text-slate">GPA by year appears once graded courses are added.</p>;
  const max = Math.max(4, Math.ceil(Math.max(...data.map((d) => d.weighted ?? 0))));
  const ticks = Array.from({ length: max + 1 }, (_, i) => i);
  return (
    <div>
      <div className="mb-2 flex gap-4 text-xs text-slate" aria-hidden>
        <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm" style={{ background: SERIES.unweighted }} /> Unweighted
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm" style={{ background: SERIES.weighted }} /> Weighted
        </span>
      </div>
      <div className="h-56" role="img" aria-label={`GPA by year: ${data.map((d) => `${d.name} weighted ${formatGpa(d.weighted, precision)}, unweighted ${formatGpa(d.unweighted, precision)}`).join("; ")}`}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} barGap={2} barCategoryGap="28%" margin={{ top: 8, right: 4, bottom: 0, left: -18 }}>
            <CartesianGrid vertical={false} stroke="#EEF2F7" />
            <XAxis dataKey="name" tickLine={false} axisLine={{ stroke: "#E2E8F0" }} tick={{ fontSize: 12, fill: "#64748B" }} />
            <YAxis domain={[0, max]} ticks={ticks} allowDecimals={false} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "#94A3B8" }} />
            <Tooltip
              cursor={{ fill: "rgb(37 99 235 / 0.06)" }}
              contentStyle={{ borderRadius: 8, border: "1px solid #E2E8F0", boxShadow: "0 8px 24px -8px rgb(15 23 42 / 0.2)", fontSize: 12 }}
              labelFormatter={(l, p) => `${l}${p?.[0]?.payload?.year ? ` · ${p[0].payload.year}` : ""}`}
              formatter={(v, n) => [formatGpa(typeof v === "number" ? v : null, precision), n === "weighted" ? "Weighted" : "Unweighted"]}
            />
            <Bar dataKey="unweighted" fill={SERIES.unweighted} radius={[4, 4, 0, 0]} maxBarSize={18} isAnimationActive />
            <Bar dataKey="weighted" fill={SERIES.weighted} radius={[4, 4, 0, 0]} maxBarSize={18} isAnimationActive />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
