"use client";
import { useMemo, useState, type ReactNode } from "react";
import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ChevronDown, Copy, Eye, EyeOff, GripVertical, Import, MoreHorizontal, Plus, Sparkles, Trash2, X } from "lucide-react";
import type { Achievement, Resume, ResumeEntry, ResumeSection, ResumeSectionType } from "@/types";
import { ACHIEVEMENT_CATEGORIES, RESUME_SECTION_TYPES } from "@/types";
import { achievementToEntry, newEntry, newSection } from "@/lib/data/factories";
import { Button, IconButton } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/form";
import { Dialog, Menu } from "@/components/ui/overlay";
import { cn, dateRange, uid } from "@/lib/utils";

type Apply = (fn: (r: Resume) => Resume, key?: string) => void;
export type AskAi = (text: string, context: string, onAccept: (t: string) => void) => void;

const defOf = (t: ResumeSectionType) => RESUME_SECTION_TYPES.find((d) => d.value === t)!;

export function SectionsPanel({ r, apply, achievements, askAi }: { r: Resume; apply: Apply; achievements: Achievement[]; askAi: AskAi }) {
  const [open, setOpen] = useState<Set<string>>(() => new Set(r.sections.slice(0, 2).map((s) => s.id)));
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));

  const setSection = (id: string, fn: (s: ResumeSection) => ResumeSection, key?: string) =>
    apply((x) => ({ ...x, sections: x.sections.map((s) => (s.id === id ? fn(s) : s)) }), key);

  const onDragEnd = (e: DragEndEvent) => {
    if (!e.over || e.active.id === e.over.id) return;
    apply((x) => {
      const from = x.sections.findIndex((s) => s.id === e.active.id);
      const to = x.sections.findIndex((s) => s.id === e.over!.id);
      return { ...x, sections: arrayMove(x.sections, from, to) };
    });
  };

  const missing = RESUME_SECTION_TYPES.filter((d) => !r.sections.some((s) => s.type === d.value));
  const toggle = (id: string) =>
    setOpen((o) => {
      const n = new Set(o);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  return (
    <div className="space-y-3 px-4 py-6 sm:px-6">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-slate">Drag sections to reorder. Hidden sections stay saved but don&apos;t print.</p>
        <Menu
          label="Add section"
          trigger={(p) => (
            <Button size="xs" variant="secondary" {...p} disabled={missing.length === 0}>
              <Plus /> Add section
            </Button>
          )}
          items={missing.map((d) => ({
            label: d.label,
            onSelect: () => {
              const s = newSection(d.value);
              apply((x) => ({ ...x, sections: [...x.sections, s] }));
              setOpen((o) => new Set(o).add(s.id));
            },
          }))}
        />
      </div>
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={r.sections.map((s) => s.id)} strategy={verticalListSortingStrategy}>
          <div className="space-y-2.5">
            {r.sections.map((s, i) => (
              <SectionCard
                key={s.id}
                s={s}
                expanded={open.has(s.id)}
                onToggle={() => toggle(s.id)}
                set={(fn, key) => setSection(s.id, fn, key)}
                onMove={(d) => apply((x) => ({ ...x, sections: arrayMove(x.sections, i, Math.max(0, Math.min(x.sections.length - 1, i + d))) }))}
                onDelete={() => apply((x) => ({ ...x, sections: x.sections.filter((y) => y.id !== s.id) }))}
                achievements={achievements}
                askAi={askAi}
              />
            ))}
          </div>
        </SortableContext>
      </DndContext>
      {r.sections.length === 0 ? <p className="rounded-lg border border-dashed border-line py-10 text-center text-[13px] text-slate">No sections yet. Add one to get started.</p> : null}
    </div>
  );
}

function SectionCard({
  s,
  expanded,
  onToggle,
  set,
  onMove,
  onDelete,
  achievements,
  askAi,
}: {
  s: ResumeSection;
  expanded: boolean;
  onToggle: () => void;
  set: (fn: (s: ResumeSection) => ResumeSection, key?: string) => void;
  onMove: (d: number) => void;
  onDelete: () => void;
  achievements: Achievement[];
  askAi: AskAi;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: s.id });
  const def = defOf(s.type);
  const [importing, setImporting] = useState(false);
  const count = def.kind === "text" ? (s.text?.trim() ? "Written" : "Empty") : `${s.entries.length} ${def.kind === "list" ? "item" : "entr"}${def.kind === "list" ? (s.entries.length === 1 ? "" : "s") : s.entries.length === 1 ? "y" : "ies"}`;

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn("rounded-xl border border-line bg-white", isDragging && "relative z-10 shadow-pop", !s.visible && "bg-mist/40")}
    >
      <div className="flex items-center gap-1.5 px-2 py-2">
        <button type="button" aria-label={`Reorder ${s.title}`} className="cursor-grab rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-ink active:cursor-grabbing" {...attributes} {...listeners}>
          <GripVertical className="size-4" />
        </button>
        <button type="button" onClick={onToggle} aria-expanded={expanded} className="flex min-w-0 flex-1 items-center gap-2 text-left">
          <span className={cn("truncate text-[13.5px] font-medium", s.visible ? "text-ink" : "text-slate")}>{s.title || def.label}</span>
          <span className="shrink-0 text-[11.5px] text-slate">{count}</span>
          <ChevronDown className={cn("ml-auto size-4 shrink-0 text-slate transition-transform", expanded && "rotate-180")} />
        </button>
        <IconButton label={s.visible ? "Hide section" : "Show section"} size="xs" onClick={() => set((x) => ({ ...x, visible: !x.visible }))}>
          {s.visible ? <Eye /> : <EyeOff />}
        </IconButton>
        <Menu
          label="Section options"
          trigger={(p) => (
            <IconButton label="Section options" size="xs" {...p}>
              <MoreHorizontal />
            </IconButton>
          )}
          items={[
            { label: "Move up", onSelect: () => onMove(-1) },
            { label: "Move down", onSelect: () => onMove(1) },
            "separator",
            { label: "Delete section", icon: <Trash2 />, danger: true, onSelect: onDelete },
          ]}
        />
      </div>
      {expanded ? (
        <div className="space-y-4 border-t border-line px-4 py-4">
          <Field label="Heading">
            {(id) => <Input id={id} value={s.title} onChange={(e) => set((x) => ({ ...x, title: e.target.value }), `title:${s.id}`)} />}
          </Field>
          {def.kind === "text" ? (
            <div>
              <Textarea
                aria-label={s.title}
                rows={4}
                value={s.text ?? ""}
                placeholder="Two or three sentences about your interests and what you bring. Stick to what's true and specific."
                onChange={(e) => set((x) => ({ ...x, text: e.target.value }), `text:${s.id}`)}
              />
              <AiButton onClick={() => askAi(s.text ?? "", s.title, (t) => set((x) => ({ ...x, text: t })))} disabled={!s.text?.trim()} />
            </div>
          ) : def.kind === "list" ? (
            <ListEditor s={s} set={set} />
          ) : (
            <EntriesEditor s={s} set={set} askAi={askAi} />
          )}
          {def.kind !== "text" ? (
            <Button size="xs" variant="ghost" onClick={() => setImporting(true)}>
              <Import /> Import from achievements
            </Button>
          ) : null}
        </div>
      ) : null}
      <ImportAchievementsDialog
        open={importing}
        onClose={() => setImporting(false)}
        section={s}
        achievements={achievements}
        onImport={(list) => set((x) => ({ ...x, entries: [...x.entries, ...list.map(achievementToEntry)] }))}
      />
    </div>
  );
}

function AiButton({ onClick, disabled, label = "Suggest wording" }: { onClick: () => void; disabled?: boolean; label?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="mt-1.5 inline-flex items-center gap-1 rounded px-1 text-xs font-medium text-brand hover:text-brand-700 disabled:cursor-not-allowed disabled:opacity-40"
    >
      <Sparkles className="size-3.5" /> {label}
    </button>
  );
}

function ListEditor({ s, set }: { s: ResumeSection; set: (fn: (s: ResumeSection) => ResumeSection, key?: string) => void }) {
  const [draft, setDraft] = useState("");
  const add = (raw: string) => {
    const items = raw
      .split(/[,\n]/)
      .map((x) => x.trim())
      .filter(Boolean);
    if (!items.length) return;
    set((x) => ({ ...x, entries: [...x.entries, ...items.map((title) => newEntry({ title }))] }));
    setDraft("");
  };
  return (
    <div>
      <div className="flex flex-wrap gap-1.5">
        {s.entries.map((e) => (
          <span key={e.id} className="inline-flex items-center gap-1 rounded-full border border-line bg-mist py-0.5 pl-2.5 pr-1 text-[12.5px] text-ink">
            <input
              aria-label="Item"
              value={e.title}
              size={Math.max(3, e.title.length)}
              onChange={(ev) => set((x) => ({ ...x, entries: x.entries.map((y) => (y.id === e.id ? { ...y, title: ev.target.value } : y)) }), `li:${e.id}`)}
              className="bg-transparent outline-none"
            />
            <button type="button" aria-label={`Remove ${e.title}`} onClick={() => set((x) => ({ ...x, entries: x.entries.filter((y) => y.id !== e.id) }))} className="rounded-full p-0.5 text-slate hover:bg-slate-200 hover:text-ink">
              <X className="size-3" />
            </button>
          </span>
        ))}
      </div>
      <Input
        className="mt-2.5"
        aria-label={`Add to ${s.title}`}
        placeholder="Type and press Enter. Separate several with commas."
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            add(draft);
          }
        }}
        onBlur={() => add(draft)}
      />
    </div>
  );
}

function EntriesEditor({ s, set, askAi }: { s: ResumeSection; set: (fn: (s: ResumeSection) => ResumeSection, key?: string) => void; askAi: AskAi }) {
  const [openId, setOpenId] = useState<string | null>(s.entries.length === 1 ? s.entries[0].id : null);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
  const setEntry = (id: string, fn: (e: ResumeEntry) => ResumeEntry, key?: string) => set((x) => ({ ...x, entries: x.entries.map((e) => (e.id === id ? fn(e) : e)) }), key);
  const onDragEnd = (e: DragEndEvent) => {
    if (!e.over || e.active.id === e.over.id) return;
    set((x) => ({ ...x, entries: arrayMove(x.entries, x.entries.findIndex((y) => y.id === e.active.id), x.entries.findIndex((y) => y.id === e.over!.id)) }));
  };
  return (
    <div className="space-y-2">
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={s.entries.map((e) => e.id)} strategy={verticalListSortingStrategy}>
          {s.entries.map((e) => (
            <EntryRow
              key={e.id}
              e={e}
              isEducation={s.type === "education"}
              open={openId === e.id}
              onToggle={() => setOpenId(openId === e.id ? null : e.id)}
              set={(fn, key) => setEntry(e.id, fn, key)}
              onDuplicate={() => set((x) => {
                const i = x.entries.findIndex((y) => y.id === e.id);
                const copy = { ...e, id: uid(), bullets: [...e.bullets], achievementId: undefined };
                return { ...x, entries: [...x.entries.slice(0, i + 1), copy, ...x.entries.slice(i + 1)] };
              })}
              onDelete={() => set((x) => ({ ...x, entries: x.entries.filter((y) => y.id !== e.id) }))}
              askAi={(text, onAccept) => askAi(text, `${s.title}${e.title ? ` · ${e.title}` : ""}`, onAccept)}
            />
          ))}
        </SortableContext>
      </DndContext>
      <Button
        size="xs"
        variant="secondary"
        onClick={() => {
          const n = newEntry({ bullets: s.type === "education" ? [] : [""] });
          set((x) => ({ ...x, entries: [...x.entries, n] }));
          setOpenId(n.id);
        }}
      >
        <Plus /> Add entry
      </Button>
    </div>
  );
}

function EntryRow({
  e,
  isEducation,
  open,
  onToggle,
  set,
  onDuplicate,
  onDelete,
  askAi,
}: {
  e: ResumeEntry;
  isEducation: boolean;
  open: boolean;
  onToggle: () => void;
  set: (fn: (e: ResumeEntry) => ResumeEntry, key?: string) => void;
  onDuplicate: () => void;
  onDelete: () => void;
  askAi: (text: string, onAccept: (t: string) => void) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: e.id });
  const dates = dateRange(e.startDate, e.endDate, e.current);
  return (
    <div ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }} className={cn("rounded-lg border border-line bg-white", isDragging && "relative z-10 shadow-pop")}>
      <div className="flex items-center gap-1 px-1.5 py-1.5">
        <button type="button" aria-label="Reorder entry" className="cursor-grab rounded p-1 text-slate-400 hover:bg-slate-100 active:cursor-grabbing" {...attributes} {...listeners}>
          <GripVertical className="size-3.5" />
        </button>
        <button type="button" onClick={onToggle} aria-expanded={open} className="flex min-w-0 flex-1 items-baseline gap-2 text-left">
          <span className={cn("truncate text-[13px] font-medium", e.title ? "text-ink" : "text-slate")}>{e.title || "Untitled entry"}</span>
          {e.organization ? <span className="truncate text-xs text-slate">{e.organization}</span> : null}
          {dates ? <span className="ml-auto shrink-0 text-[11px] tabular-nums text-slate">{dates}</span> : null}
        </button>
        <IconButton label="Duplicate entry" size="xs" onClick={onDuplicate}>
          <Copy />
        </IconButton>
        <IconButton label="Delete entry" size="xs" onClick={onDelete}>
          <Trash2 />
        </IconButton>
      </div>
      {open ? (
        <div className="grid gap-3 border-t border-line px-3 py-3 sm:grid-cols-2">
          <Field label={isEducation ? "School or program" : "Title or role"}>
            {(id) => <Input id={id} value={e.title} onChange={(ev) => set((x) => ({ ...x, title: ev.target.value }), `t:${e.id}`)} />}
          </Field>
          <Field label={isEducation ? "Diploma or credential" : "Organization"} optional>
            {(id) => <Input id={id} value={e.organization ?? ""} onChange={(ev) => set((x) => ({ ...x, organization: ev.target.value || undefined }), `o:${e.id}`)} />}
          </Field>
          <Field label="Location" optional>
            {(id) => <Input id={id} value={e.location ?? ""} onChange={(ev) => set((x) => ({ ...x, location: ev.target.value || undefined }), `l:${e.id}`)} />}
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Start" optional>
              {(id) => <Input id={id} type="month" value={e.startDate ?? ""} onChange={(ev) => set((x) => ({ ...x, startDate: ev.target.value || undefined }))} />}
            </Field>
            <Field label="End" optional>
              {(id) => <Input id={id} type="month" value={e.endDate ?? ""} disabled={e.current} onChange={(ev) => set((x) => ({ ...x, endDate: ev.target.value || undefined }))} />}
            </Field>
          </div>
          <label className="flex items-center gap-2 text-xs text-ink/80 sm:col-span-2">
            <input type="checkbox" checked={Boolean(e.current)} onChange={(ev) => set((x) => ({ ...x, current: ev.target.checked, endDate: ev.target.checked ? undefined : x.endDate }))} className="size-3.5 accent-[var(--color-brand)]" />
            I currently do this {isEducation ? "(in progress)" : ""}
          </label>
          <Field label={isEducation ? "Details (GPA, coursework, honors)" : "One-line detail"} optional className="sm:col-span-2">
            {(id) => <Input id={id} value={e.detail ?? ""} onChange={(ev) => set((x) => ({ ...x, detail: ev.target.value || undefined }), `d:${e.id}`)} />}
          </Field>
          <div className="sm:col-span-2">
            <p className="text-xs font-medium text-ink/80">Bullet points</p>
            <div className="mt-1.5 space-y-1.5" data-bullets>
              {e.bullets.map((b, bi) => (
                <div key={bi} className="group flex items-start gap-1.5">
                  <span className="mt-2.5 size-1 shrink-0 rounded-full bg-slate-400" aria-hidden />
                  <Textarea
                    aria-label={`Bullet ${bi + 1}`}
                    rows={1}
                    value={b}
                    className="min-h-9 resize-y py-1.5"
                    placeholder="Started with an action verb: what you did and what came of it"
                    onChange={(ev) => set((x) => ({ ...x, bullets: x.bullets.map((y, j) => (j === bi ? ev.target.value : y)) }), `b:${e.id}:${bi}`)}
                    onKeyDown={(ev) => {
                      if (ev.key === "Enter" && !ev.shiftKey) {
                        ev.preventDefault();
                        const container = ev.currentTarget.closest("[data-bullets]");
                        set((x) => ({ ...x, bullets: [...x.bullets.slice(0, bi + 1), "", ...x.bullets.slice(bi + 1)] }));
                        requestAnimationFrame(() => (container?.querySelectorAll("textarea")[bi + 1] as HTMLTextAreaElement | undefined)?.focus());
                      }
                    }}
                  />
                  <IconButton label="Suggest wording" size="xs" disabled={!b.trim()} onClick={() => askAi(b, (t) => set((x) => ({ ...x, bullets: x.bullets.map((y, j) => (j === bi ? t : y)) })))}>
                    <Sparkles className="text-brand" />
                  </IconButton>
                  <IconButton label="Remove bullet" size="xs" onClick={() => set((x) => ({ ...x, bullets: x.bullets.filter((_, j) => j !== bi) }))}>
                    <X />
                  </IconButton>
                </div>
              ))}
            </div>
            <Button size="xs" variant="ghost" className="mt-1" onClick={() => set((x) => ({ ...x, bullets: [...x.bullets, ""] }))}>
              <Plus /> Add bullet
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function ImportAchievementsDialog({
  open,
  onClose,
  section,
  achievements,
  onImport,
}: {
  open: boolean;
  onClose: () => void;
  section: ResumeSection;
  achievements: Achievement[];
  onImport: (list: Achievement[]) => void;
}) {
  const def = defOf(section.type);
  const [showAll, setShowAll] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const imported = new Set(section.entries.map((e) => e.achievementId).filter(Boolean));
  const list = useMemo(
    () => achievements.filter((a) => showAll || def.achievementCategories.length === 0 || def.achievementCategories.includes(a.category)),
    [achievements, showAll, def.achievementCategories],
  );
  const close = () => {
    setPicked(new Set());
    onClose();
  };
  let body: ReactNode;
  if (achievements.length === 0) {
    body = <p className="py-6 text-center text-[13px] text-slate">Your achievement profile is empty. Add activities and awards under Activities or Achievements, then import them here.</p>;
  } else {
    body = (
      <div className="space-y-2">
        <ul className="max-h-[50vh] divide-y divide-line overflow-y-auto rounded-lg border border-line scroll-thin">
          {list.map((a) => {
            const done = imported.has(a.id);
            return (
              <li key={a.id}>
                <label className={cn("flex cursor-pointer items-start gap-3 px-3 py-2.5 hover:bg-mist/60", done && "opacity-60")}>
                  <input
                    type="checkbox"
                    className="mt-0.5 size-3.5 accent-[var(--color-brand)]"
                    checked={picked.has(a.id)}
                    disabled={done}
                    onChange={(e) =>
                      setPicked((p) => {
                        const n = new Set(p);
                        if (e.target.checked) n.add(a.id);
                        else n.delete(a.id);
                        return n;
                      })
                    }
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13px] font-medium text-ink">{a.position ? `${a.position}, ${a.title}` : a.title || "Untitled"}</span>
                    <span className="block text-xs text-slate">
                      {ACHIEVEMENT_CATEGORIES.find((c) => c.value === a.category)?.label}
                      {a.organization ? ` · ${a.organization}` : ""}
                      {done ? " · Already in this section" : ""}
                    </span>
                  </span>
                </label>
              </li>
            );
          })}
          {list.length === 0 ? <li className="px-3 py-6 text-center text-[13px] text-slate">No matching achievements for this section.</li> : null}
        </ul>
        {def.achievementCategories.length ? (
          <label className="flex items-center gap-2 text-xs text-slate">
            <input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} className="size-3.5 accent-[var(--color-brand)]" /> Show all categories
          </label>
        ) : null}
      </div>
    );
  }
  return (
    <Dialog
      open={open}
      onClose={close}
      title={`Import into ${section.title}`}
      description="Entries are copied exactly as written in your profile. Edit them here afterward; your profile stays unchanged."
      footer={
        <>
          <Button variant="secondary" onClick={close}>
            Cancel
          </Button>
          <Button
            variant="dark"
            disabled={picked.size === 0}
            onClick={() => {
              onImport(achievements.filter((a) => picked.has(a.id)));
              close();
            }}
          >
            Import {picked.size || ""}
          </Button>
        </>
      }
    >
      {body}
    </Dialog>
  );
}
