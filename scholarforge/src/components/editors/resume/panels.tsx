"use client";
import { useState } from "react";
import { AlertCircle, CircleCheck, Lightbulb, Loader2, Sparkles, TriangleAlert } from "lucide-react";
import type { Resume } from "@/types";
import { RESUME_PURPOSES, RESUME_SECTION_TYPES } from "@/types";
import { getTemplate } from "@/lib/documents/templates";
import type { ReviewIssue } from "@/lib/documents/review";
import { AiError, callAi } from "@/lib/ai/client";
import type { ReviewResult } from "@/lib/ai/schema";
import { AppearanceControls, Range, TemplatePicker } from "../appearance";
import { AiSetupNotice, useAiStatus } from "./ai-suggest";
import { Button } from "@/components/ui/button";
import { Field, Input, Segmented, Select, Switch } from "@/components/ui/form";
import { dateRange } from "@/lib/utils";

type Apply = (fn: (r: Resume) => Resume, key?: string) => void;

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section>
      <h3 className="text-[13px] font-semibold text-ink">{title}</h3>
      {hint ? <p className="mt-0.5 text-xs text-slate">{hint}</p> : null}
      <div className="mt-4">{children}</div>
    </section>
  );
}

const CONTACT: { key: keyof Resume["contactVisibility"]; label: string; type?: string; placeholder?: string }[] = [
  { key: "email", label: "Email", type: "email" },
  { key: "phone", label: "Phone", type: "tel" },
  { key: "location", label: "City and state", placeholder: "Portland, OR" },
  { key: "website", label: "Website or portfolio", placeholder: "averymorgan.dev" },
  { key: "linkedin", label: "LinkedIn", placeholder: "linkedin.com/in/…" },
];

export function ContactPanel({ r, apply }: { r: Resume; apply: Apply }) {
  return (
    <div className="space-y-10 px-4 py-6 sm:px-6">
      <Section title="Purpose" hint="Tailor separate versions for different audiences. Changing the purpose doesn't remove any content.">
        <Select aria-label="Résumé purpose" value={r.purpose} onChange={(e) => apply((x) => ({ ...x, purpose: e.target.value as Resume["purpose"] }))} className="max-w-xs">
          {RESUME_PURPOSES.map((p) => (
            <option key={p.value} value={p.value}>
              {p.label}
            </option>
          ))}
        </Select>
      </Section>
      <Section title="Header" hint="Choose which details appear. A city and state is enough; never include a full street address.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Full name" className="sm:col-span-2">
            {(id) => <Input id={id} value={r.contact.fullName} onChange={(e) => apply((x) => ({ ...x, contact: { ...x.contact, fullName: e.target.value } }), "c:name")} />}
          </Field>
          {CONTACT.map((c) => (
            <div key={c.key} className="space-y-1.5">
              <Field label={c.label} optional>
                {(id) => (
                  <Input
                    id={id}
                    type={c.type}
                    placeholder={c.placeholder}
                    value={r.contact[c.key] ?? ""}
                    onChange={(e) => apply((x) => ({ ...x, contact: { ...x.contact, [c.key]: e.target.value || undefined } }), `c:${c.key}`)}
                  />
                )}
              </Field>
              <Switch
                checked={r.contactVisibility[c.key]}
                onChange={(v) => apply((x) => ({ ...x, contactVisibility: { ...x.contactVisibility, [c.key]: v } }))}
                label="Show on résumé"
              />
            </div>
          ))}
        </div>
      </Section>
    </div>
  );
}

export function ResumeDesignPanel({ r, apply, pages }: { r: Resume; apply: Apply; pages: number }) {
  const ap = r.appearance;
  const set = (patch: Partial<Resume["appearance"]>, key?: string) => apply((x) => ({ ...x, appearance: { ...x.appearance, ...patch } }), key);
  return (
    <div className="space-y-10 px-4 py-6 sm:px-6">
      <Section title="Template" hint="Minimal is a single-column, plain-text layout that applicant tracking systems read reliably.">
        <TemplatePicker
          value={ap.templateId}
          onChange={(id) => {
            const t = getTemplate(id);
            set({ templateId: id, accent: t.defaultAccent, fontFamily: t.bodyFont === "inter" ? "sans" : "serif" });
          }}
        />
      </Section>
      <Section title="Typography">
        <div className="space-y-5">
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-medium text-ink/80">Body font</span>
            <Segmented
              ariaLabel="Body font"
              size="xs"
              value={ap.fontFamily}
              onChange={(v) => set({ fontFamily: v })}
              options={[
                { value: "serif", label: "Serif" },
                { value: "sans", label: "Sans serif" },
              ]}
            />
          </div>
          <Range label="Line height" value={ap.lineHeight} min={1.15} max={1.6} step={0.05} format={(v) => v.toFixed(2)} onChange={(v) => set({ lineHeight: v }, "lh")} />
          <AppearanceControls value={ap} onChange={(patch, key) => set(patch, key ? `ap:${key}` : undefined)} />
        </div>
      </Section>
      <Section title="Length">
        <Switch
          checked={ap.onePage}
          onChange={(v) => set({ onePage: v, fitScale: v ? ap.fitScale : undefined })}
          label="Fit to one page"
          description="Scales type down slightly (to no less than 80%) so the résumé fits on one page."
        />
        <p className="mt-3 text-xs text-slate">
          Currently {pages} page{pages > 1 ? "s" : ""}
          {ap.onePage && ap.fitScale && ap.fitScale < 0.999 ? `, type scaled to ${Math.round(ap.fitScale * 100)}%` : ""}.
          {ap.onePage && pages > 1 ? " The content is too long to fit at a readable size; trim entries or hide a section." : ""}
        </p>
      </Section>
    </div>
  );
}

/** Builds a privacy-preserving outline: section and entry structure without contact details. */
export function resumeOutline(r: Resume) {
  return r.sections
    .filter((s) => s.visible)
    .map((s) => {
      const def = RESUME_SECTION_TYPES.find((d) => d.value === s.type);
      if (def?.kind === "text") return `## ${s.title}\n${s.text?.trim() ? s.text : "(empty)"}`;
      if (!s.entries.length) return `## ${s.title}\n(empty)`;
      if (def?.kind === "list") return `## ${s.title}\n${s.entries.map((e) => e.title).join(", ")}`;
      return `## ${s.title}\n${s.entries
        .map((e) => `- ${e.title}${e.organization ? `, ${e.organization}` : ""}${dateRange(e.startDate, e.endDate, e.current) ? ` (${dateRange(e.startDate, e.endDate, e.current)})` : ""}${e.bullets.filter(Boolean).map((b) => `\n  * ${b}`).join("")}`)
        .join("\n")}`;
    })
    .join("\n\n");
}

export function IssueList({ issues, onGo }: { issues: ReviewIssue[]; onGo?: (area: string) => void }) {
  if (issues.length === 0)
    return (
      <p className="flex items-center gap-2 rounded-lg bg-emerald-50 px-3 py-3 text-[13px] text-emerald-800">
        <CircleCheck className="size-4" /> No issues found.
      </p>
    );
  return (
    <ul className="divide-y divide-line rounded-lg border border-line">
      {issues.map((i, n) => (
        <li key={n} className="flex items-start gap-3 px-3.5 py-3 text-[13px]">
          {i.level === "error" ? (
            <AlertCircle className="mt-0.5 size-4 shrink-0 text-red-600" aria-label="Error" />
          ) : i.level === "warning" ? (
            <TriangleAlert className="mt-0.5 size-4 shrink-0 text-amber-600" aria-label="Warning" />
          ) : (
            <Lightbulb className="mt-0.5 size-4 shrink-0 text-brand" aria-label="Suggestion" />
          )}
          <span className="flex-1 text-ink/85">{i.message}</span>
          {i.area && onGo ? (
            <button type="button" className="shrink-0 text-xs font-medium text-brand hover:underline" onClick={() => onGo(i.area!)}>
              Go
            </button>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

export function ResumeReviewPanel({ r, issues, onGo }: { r: Resume; issues: ReviewIssue[]; onGo: (area: string) => void }) {
  const configured = useAiStatus();
  const [ai, setAi] = useState<ReviewResult | null>(null);
  const [dismissed, setDismissed] = useState<Set<number>>(new Set());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async () => {
    setLoading(true);
    setError(null);
    setDismissed(new Set());
    try {
      setAi(await callAi({ action: "review", purpose: RESUME_PURPOSES.find((p) => p.value === r.purpose)?.label ?? r.purpose, outline: resumeOutline(r).slice(0, 12000) }));
    } catch (e) {
      setError(e instanceof AiError ? e.message : "The assistant is unavailable.");
    } finally {
      setLoading(false);
    }
  };
  return (
    <div className="space-y-8 px-4 py-6 sm:px-6">
      <Section title="Checks" hint="Rule-based checks that run in your browser.">
        <IssueList issues={issues} onGo={onGo} />
      </Section>
      <Section title="AI structure review" hint="Suggests missing sections, ordering and clarity fixes. Sends section headings and entry text only, never your name or contact details.">
        {configured === false ? (
          <AiSetupNotice compact />
        ) : (
          <div className="space-y-3">
            <Button size="sm" variant="secondary" onClick={run} disabled={loading}>
              {loading ? <Loader2 className="animate-spin" /> : <Sparkles className="text-brand" />} {ai ? "Run again" : "Review my résumé"}
            </Button>
            {error ? (
              <p className="rounded-lg bg-red-50 px-3 py-2.5 text-[13px] text-red-700" role="alert">
                {error}
              </p>
            ) : null}
            {ai ? (
              <ul className="space-y-2">
                {ai.items.map((it, i) =>
                  dismissed.has(i) ? null : (
                    <li key={i} className="flex items-start gap-3 rounded-lg border border-line px-3.5 py-3 text-[13px]">
                      <span className="mt-0.5 shrink-0 rounded bg-ice px-1.5 py-0.5 text-[10.5px] font-medium text-brand-700">{it.kind.replace("_", " ")}</span>
                      <span className="flex-1 text-ink/85">{it.message}</span>
                      <button type="button" className="shrink-0 text-xs text-slate hover:text-ink" onClick={() => setDismissed((d) => new Set(d).add(i))}>
                        Dismiss
                      </button>
                    </li>
                  ),
                )}
                {ai.items.length === 0 ? <li className="text-[13px] text-slate">No structural suggestions.</li> : null}
              </ul>
            ) : null}
          </div>
        )}
      </Section>
    </div>
  );
}
