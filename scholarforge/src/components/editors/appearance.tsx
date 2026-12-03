"use client";
import type { DocumentAppearance, TemplateId } from "@/types";
import { ACCENT_SWATCHES, TEMPLATES, getTemplate } from "@/lib/documents/templates";
import { cn } from "@/lib/utils";

/** Template cards with a small typographic specimen of each style. */
export function TemplatePicker({ value, onChange }: { value: TemplateId; onChange: (id: TemplateId) => void }) {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Template">
      {TEMPLATES.map((t) => {
        const serif = t.headingFont !== "inter";
        return (
          <button
            key={t.id}
            type="button"
            role="radio"
            aria-checked={value === t.id}
            onClick={() => onChange(t.id)}
            className={cn(
              "rounded-lg border p-2.5 text-left transition-all",
              value === t.id ? "border-brand bg-ice/50 ring-2 ring-brand/15" : "border-line hover:border-slate-300",
            )}
          >
            <div className={cn("flex h-14 flex-col justify-center rounded-md bg-white px-2 shadow-hairline", t.headerAlign === "center" && "items-center")}>
              <span
                className="text-[13px] leading-none text-navy"
                style={{
                  fontFamily: serif ? "'SF EB Garamond', Georgia, serif" : "'SF Inter', sans-serif",
                  textTransform: t.nameCase === "upper" ? "uppercase" : undefined,
                  fontVariant: t.nameCase === "small-caps" ? "small-caps" : undefined,
                  letterSpacing: t.nameCase !== "normal" ? "0.05em" : undefined,
                }}
              >
                Avery Morgan
              </span>
              <span className="mt-1.5 h-[3px] w-10 rounded-full" style={{ background: t.sectionStyle === "band" || t.headerRule === "accent" ? t.defaultAccent : "#CBD5E1" }} />
              <span className="mt-1 h-[3px] w-16 rounded-full bg-slate-100" />
            </div>
            <p className="mt-2 text-[12.5px] font-medium text-ink">{t.name}</p>
            {t.atsFriendly ? <p className="text-[10.5px] text-brand">ATS-friendly</p> : null}
          </button>
        );
      })}
    </div>
  );
}

export function AppearanceControls({ value, onChange }: { value: DocumentAppearance; onChange: (patch: Partial<DocumentAppearance>, key?: string) => void }) {
  const tpl = getTemplate(value.templateId);
  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs font-medium text-ink/80">Accent color</p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {[tpl.defaultAccent, ...ACCENT_SWATCHES.filter((s) => s !== tpl.defaultAccent)].map((c) => (
            <button
              key={c}
              type="button"
              aria-label={`Accent ${c}`}
              aria-pressed={value.accent.toLowerCase() === c.toLowerCase()}
              onClick={() => onChange({ accent: c })}
              className={cn("size-7 rounded-full ring-offset-2 transition-shadow", value.accent.toLowerCase() === c.toLowerCase() ? "ring-2 ring-brand" : "ring-1 ring-line hover:ring-slate-300")}
              style={{ background: c }}
            />
          ))}
          <label className="ml-1 flex items-center gap-2 text-xs text-slate">
            Custom
            <input type="color" value={value.accent} onChange={(e) => onChange({ accent: e.target.value }, "accent")} className="h-7 w-9 cursor-pointer rounded border border-line bg-white p-0.5" />
          </label>
        </div>
      </div>
      <Range label="Font size" value={value.fontScale} min={0.85} max={1.2} step={0.05} format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => onChange({ fontScale: v }, "fs")} />
      <Range label="Page margins" value={value.margin} min={0.4} max={1} step={0.05} format={(v) => `${v.toFixed(2)} in`} onChange={(v) => onChange({ margin: v }, "margin")} />
    </div>
  );
}

export function Range({
  label,
  value,
  min,
  max,
  step,
  format,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  format: (v: number) => string;
  onChange: (v: number) => void;
}) {
  return (
    <label className="block">
      <span className="flex justify-between text-xs font-medium text-ink/80">
        {label}
        <span className="tabular-nums text-slate">{format(value)}</span>
      </span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="mt-2 w-full accent-[var(--color-brand)]" />
    </label>
  );
}
