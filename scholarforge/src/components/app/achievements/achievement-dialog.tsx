"use client";
import { useEffect, useState } from "react";
import { Plus, X } from "lucide-react";
import type { Achievement, AchievementCategory } from "@/types";
import { ACHIEVEMENT_CATEGORIES } from "@/types";
import { newAchievement } from "@/lib/data/factories";
import { Button, IconButton } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { Dialog } from "@/components/ui/overlay";
import { nowIso } from "@/lib/utils";

const num = (v: string) => (v.trim() === "" ? undefined : Math.max(0, Number(v)) || 0);

export function AchievementDialog({
  open,
  onClose,
  initial,
  defaultCategory,
  categories,
  onSave,
}: {
  open: boolean;
  onClose: () => void;
  initial?: Achievement | null;
  defaultCategory: AchievementCategory;
  categories?: AchievementCategory[];
  onSave: (a: Achievement) => void;
}) {
  const [a, setA] = useState<Achievement>(() => initial ?? newAchievement(defaultCategory));
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (open) {
      setA(initial ? { ...initial, bullets: [...initial.bullets] } : newAchievement(defaultCategory));
      setError(null);
    }
  }, [open, initial, defaultCategory]);

  const set = (patch: Partial<Achievement>) => setA((x) => ({ ...x, ...patch }));
  const options = ACHIEVEMENT_CATEGORIES.filter((c) => !categories || categories.includes(c.value) || c.value === a.category);
  const isExperience = ACHIEVEMENT_CATEGORIES.find((c) => c.value === a.category)?.group === "experience";
  const simple = a.category === "skill" || a.category === "language";

  const save = () => {
    if (!a.title.trim()) return setError("Add a title.");
    if (a.startDate && a.endDate && a.endDate < a.startDate) return setError("The end date is before the start date.");
    onSave({ ...a, title: a.title.trim(), bullets: a.bullets.map((b) => b.trim()).filter(Boolean), updatedAt: nowIso() });
    onClose();
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="lg"
      title={initial ? "Edit entry" : "Add to your profile"}
      description="Record it as it happened. You can import this into any résumé."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="dark" onClick={save}>
            Save
          </Button>
        </>
      }
    >
      <form
        className="grid gap-4 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <Field label="Category">
          {(id) => (
            <Select id={id} value={a.category} onChange={(e) => set({ category: e.target.value as AchievementCategory })}>
              {options.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Title" error={error ?? undefined}>
          {(id) => <Input id={id} data-autofocus value={a.title} onChange={(e) => set({ title: e.target.value })} placeholder={simple ? "e.g. Python" : "e.g. Robotics Club"} />}
        </Field>
        {!simple ? (
          <>
            <Field label="Organization" optional>
              {(id) => <Input id={id} value={a.organization ?? ""} onChange={(e) => set({ organization: e.target.value || undefined })} />}
            </Field>
            <Field label="Position or role" optional>
              {(id) => <Input id={id} value={a.position ?? ""} onChange={(e) => set({ position: e.target.value || undefined })} placeholder={isExperience ? "e.g. Treasurer" : "e.g. First place"} />}
            </Field>
            <Field label="Start" optional>
              {(id) => <Input id={id} type="month" value={a.startDate ?? ""} onChange={(e) => set({ startDate: e.target.value || undefined })} />}
            </Field>
            <Field label={isExperience ? "End" : "Date received"} optional>
              {(id) => <Input id={id} type="month" value={a.endDate ?? ""} disabled={a.current} onChange={(e) => set({ endDate: e.target.value || undefined })} />}
            </Field>
            {isExperience ? (
              <>
                <label className="flex items-center gap-2 text-xs text-ink/80 sm:col-span-2">
                  <input type="checkbox" className="size-3.5 accent-[var(--color-brand)]" checked={Boolean(a.current)} onChange={(e) => set({ current: e.target.checked, endDate: e.target.checked ? undefined : a.endDate })} />
                  I&apos;m still doing this
                </label>
                <div className="grid grid-cols-3 gap-2 sm:col-span-2">
                  <Field label="Hours / week" optional>
                    {(id) => <Input id={id} inputMode="decimal" value={a.hoursPerWeek ?? ""} onChange={(e) => set({ hoursPerWeek: num(e.target.value) })} />}
                  </Field>
                  <Field label="Weeks / year" optional>
                    {(id) => <Input id={id} inputMode="numeric" value={a.weeksPerYear ?? ""} onChange={(e) => set({ weeksPerYear: num(e.target.value) })} />}
                  </Field>
                  <Field label="Total hours" optional>
                    {(id) => <Input id={id} inputMode="decimal" value={a.totalHours ?? ""} onChange={(e) => set({ totalHours: num(e.target.value) })} />}
                  </Field>
                </div>
              </>
            ) : null}
            <Field label="Description" optional className="sm:col-span-2">
              {(id) => <Textarea id={id} rows={3} value={a.description ?? ""} onChange={(e) => set({ description: e.target.value || undefined })} placeholder="What you did, in your own words." />}
            </Field>
            <div className="sm:col-span-2">
              <p className="text-xs font-medium text-ink/80">Highlights</p>
              <p className="text-xs text-slate">Specific contributions and results. These become résumé bullets.</p>
              <div className="mt-2 space-y-1.5">
                {a.bullets.map((b, i) => (
                  <div key={i} className="flex gap-1.5">
                    <Input aria-label={`Highlight ${i + 1}`} value={b} onChange={(e) => set({ bullets: a.bullets.map((x, j) => (j === i ? e.target.value : x)) })} />
                    <IconButton label="Remove highlight" size="sm" onClick={() => set({ bullets: a.bullets.filter((_, j) => j !== i) })}>
                      <X />
                    </IconButton>
                  </div>
                ))}
                <Button size="xs" variant="ghost" onClick={() => set({ bullets: [...a.bullets, ""] })}>
                  <Plus /> Add highlight
                </Button>
              </div>
            </div>
          </>
        ) : (
          <Field label="Detail" optional className="sm:col-span-2">
            {(id) => <Input id={id} value={a.description ?? ""} onChange={(e) => set({ description: e.target.value || undefined })} placeholder={a.category === "language" ? "e.g. Conversational" : "e.g. 3 years"} />}
          </Field>
        )}
        <button type="submit" hidden />
      </form>
    </Dialog>
  );
}
