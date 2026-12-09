"use client";
import { useRef, useState } from "react";
import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ChevronDown, Copy, GripVertical, MoreHorizontal, NotebookPen, Plus, Trash2 } from "lucide-react";
import type { AcademicTerm, Course, CourseLevel, CourseStatus, Semester, TermKind, Transcript } from "@/types";
import { COURSE_LEVELS, SEMESTERS, SUBJECTS, TERM_KINDS } from "@/types";
import { computeGpa, evaluateCourse, EXCLUSION_LABELS, formatCredits, formatGpa, gradeOptions } from "@/lib/gpa/engine";
import { newCourse, newTerm } from "@/lib/data/factories";
import { detectLevel, detectSubject } from "@/lib/import/parse";
import { Button, IconButton } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import { Dialog, Menu } from "@/components/ui/overlay";
import { Field, Textarea } from "@/components/ui/form";
import { cn, uid } from "@/lib/utils";

type Apply = (fn: (t: Transcript) => Transcript, key?: string) => void;

const STATUSES: { value: CourseStatus; label: string }[] = [
  { value: "completed", label: "Completed" },
  { value: "in_progress", label: "In progress" },
  { value: "pass", label: "Pass" },
  { value: "fail", label: "Fail (P/F)" },
  { value: "incomplete", label: "Incomplete" },
  { value: "withdrawn", label: "Withdrawn" },
];

type Col = "name" | "subject" | "level" | "grade" | "att" | "earn" | "sem" | "status";

const cell =
  "h-8 w-full rounded-[5px] border border-transparent bg-transparent px-1.5 text-[13px] text-ink hover:border-line focus:border-brand focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand/15";

export function CoursesPanel({ t, apply }: { t: Transcript; apply: Apply }) {
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [notesFor, setNotesFor] = useState<Course | null>(null);
  const tableRef = useRef<HTMLDivElement>(null);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));

  const setCourse = (id: string, patch: Partial<Course>, field?: string) =>
    apply((x) => ({ ...x, courses: x.courses.map((c) => (c.id === id ? { ...c, ...patch } : c)) }), field ? `course:${id}:${field}` : undefined);

  const focusCell = (courseId: string, col: Col) => {
    requestAnimationFrame(() => {
      const el = tableRef.current?.querySelector<HTMLElement>(`[data-cell="${courseId}:${col}"]`);
      el?.focus();
      if (el instanceof HTMLInputElement) el.select();
    });
  };

  const addCourse = (termId: string, after?: string, focus = true) => {
    const c = newCourse(termId, { subject: "Elective" });
    apply((x) => {
      const courses = [...x.courses];
      const idx = after ? courses.findIndex((y) => y.id === after) + 1 : courses.length;
      courses.splice(idx, 0, c);
      return { ...x, courses };
    });
    if (focus) focusCell(c.id, "name");
    return c;
  };

  const onKey = (e: React.KeyboardEvent, course: Course, col: Col) => {
    const termCourses = t.courses.filter((c) => c.termId === course.termId);
    const i = termCourses.findIndex((c) => c.id === course.id);
    const isSelect = (e.target as HTMLElement).tagName === "SELECT";
    if (e.key === "Enter" && !isSelect) {
      e.preventDefault();
      const next = termCourses[i + (e.shiftKey ? -1 : 1)];
      if (next) focusCell(next.id, col);
      else if (!e.shiftKey) {
        const nc = addCourse(course.termId, course.id, false);
        focusCell(nc.id, "name");
      }
    } else if ((e.key === "ArrowDown" || e.key === "ArrowUp") && !isSelect && !e.altKey) {
      const next = termCourses[i + (e.key === "ArrowDown" ? 1 : -1)];
      if (next) {
        e.preventDefault();
        focusCell(next.id, col);
      }
    }
  };

  /** Pasting several lines (e.g. copied from a spreadsheet) creates one course per line. */
  const onPaste = (e: React.ClipboardEvent<HTMLInputElement>, course: Course) => {
    const text = e.clipboardData.getData("text");
    const lines = text.split(/\r?\n/).map((l) => l.trimEnd()).filter((l) => l.trim());
    if (lines.length < 2 && !text.includes("\t")) return;
    e.preventDefault();
    const parsed = lines.map((line) => {
      const [name = "", grade = "", credits = ""] = line.split("\t").map((s) => s.trim());
      const cr = Number(credits);
      return newCourse(course.termId, {
        name,
        grade: grade.toUpperCase(),
        subject: detectSubject(name),
        level: detectLevel(name),
        creditsAttempted: credits && Number.isFinite(cr) ? cr : 1,
        creditsEarned: credits && Number.isFinite(cr) ? cr : 1,
      });
    });
    apply((x) => {
      const courses = [...x.courses];
      const idx = courses.findIndex((y) => y.id === course.id);
      const replaceFirst = !course.name.trim();
      courses.splice(replaceFirst ? idx : idx + 1, replaceFirst ? 1 : 0, ...parsed);
      return { ...x, courses };
    });
  };

  const onDragEnd = (e: DragEndEvent) => {
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    apply((x) => {
      const from = x.courses.findIndex((c) => c.id === active.id);
      const to = x.courses.findIndex((c) => c.id === over.id);
      if (from < 0 || to < 0 || x.courses[from].termId !== x.courses[to].termId) return x;
      return { ...x, courses: arrayMove(x.courses, from, to) };
    });
  };

  const addTerm = (kind: TermKind) => {
    const gy = Number(t.student.graduationYear);
    const term = newTerm(kind, Number.isFinite(gy) && gy > 1900 ? gy : undefined);
    if (kind === "summer" || kind === "dual_enrollment" || kind === "other") term.schoolYear = "";
    apply((x) => ({ ...x, terms: [...x.terms, term] }));
  };

  const setTerm = (id: string, patch: Partial<AcademicTerm>, field: string) =>
    apply((x) => ({ ...x, terms: x.terms.map((term) => (term.id === id ? { ...term, ...patch } : term)) }), `term:${id}:${field}`);

  const moveTerm = (id: string, dir: -1 | 1) =>
    apply((x) => {
      const i = x.terms.findIndex((term) => term.id === id);
      const j = i + dir;
      if (j < 0 || j >= x.terms.length) return x;
      return { ...x, terms: arrayMove(x.terms, i, j) };
    });

  const grades = gradeOptions(t.policy.scale);

  return (
    <div ref={tableRef} className="space-y-5 px-4 py-5 sm:px-6">
      <datalist id="sf-grades">
        {grades.map((g) => (
          <option key={g} value={g} />
        ))}
      </datalist>
      <datalist id="sf-subjects">
        {SUBJECTS.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>
      <p className="text-xs leading-relaxed text-slate">
        Tip: press <span className="kbd">Enter</span> to move down a column and add rows. Paste several lines from a spreadsheet (name, grade, credits) into a course name to add them all at once.
      </p>

      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        {t.terms.map((term, ti) => {
          const courses = t.courses.filter((c) => c.termId === term.id);
          const g = computeGpa(courses, t.policy);
          const isCollapsed = collapsed[term.id];
          return (
            <section key={term.id} className="@container rounded-lg border border-line" aria-label={term.label}>
              <header className="flex items-center gap-2 border-b border-line bg-mist/60 px-2 py-1.5">
                <IconButton label={isCollapsed ? `Expand ${term.label}` : `Collapse ${term.label}`} size="xs" onClick={() => setCollapsed((s) => ({ ...s, [term.id]: !isCollapsed }))}>
                  <ChevronDown className={cn("transition-transform", isCollapsed && "-rotate-90")} />
                </IconButton>
                <input aria-label="Year label" value={term.label} onChange={(e) => setTerm(term.id, { label: e.target.value }, "label")} className={cn(cell, "min-w-0 max-w-44 flex-1 font-medium")} />
                <input aria-label="School year" value={term.schoolYear} placeholder="2025–2026" onChange={(e) => setTerm(term.id, { schoolYear: e.target.value }, "year")} className={cn(cell, "w-24 shrink-0 text-slate")} />
                <span className="ml-auto hidden shrink-0 whitespace-nowrap text-xs tabular-nums text-slate @xl:inline">
                  {courses.length} courses · {formatGpa(g.weighted, t.policy.precision)} W · {formatGpa(g.unweighted, t.policy.precision)} UW · {formatCredits(g.creditsEarned)} cr
                </span>
                <Menu
                  label={`${term.label} options`}
                  trigger={(p) => (
                    <IconButton label="Year options" size="xs" {...p}>
                      <MoreHorizontal />
                    </IconButton>
                  )}
                  items={[
                    { label: "Add course", icon: <Plus />, onSelect: () => addCourse(term.id) },
                    { label: "Move up", icon: <ChevronDown className="rotate-180" />, onSelect: () => moveTerm(term.id, -1), disabled: ti === 0 },
                    { label: "Move down", icon: <ChevronDown />, onSelect: () => moveTerm(term.id, 1), disabled: ti === t.terms.length - 1 },
                    "separator",
                    {
                      label: courses.length ? `Delete year and ${courses.length} courses` : "Delete year",
                      icon: <Trash2 />,
                      danger: true,
                      onSelect: () => apply((x) => ({ ...x, terms: x.terms.filter((y) => y.id !== term.id), courses: x.courses.filter((c) => c.termId !== term.id) })),
                    },
                  ]}
                />
              </header>
              {!isCollapsed ? (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[820px] text-[13px]">
                    <thead>
                      <tr className="text-left text-[10.5px] uppercase tracking-wider text-slate">
                        <th className="w-6" />
                        <th className="px-1.5 py-1.5 font-medium">Course</th>
                        <th className="w-32 px-1.5 font-medium">Subject</th>
                        <th className="w-28 px-1.5 font-medium">Level</th>
                        <th className="w-16 px-1.5 font-medium">Grade</th>
                        <th className="w-14 px-1.5 font-medium" title="Credits attempted">Att.</th>
                        <th className="w-14 px-1.5 font-medium" title="Credits earned">Earn.</th>
                        <th className="w-24 px-1.5 font-medium">Term</th>
                        <th className="w-28 px-1.5 font-medium">Status</th>
                        <th className="w-8" />
                      </tr>
                    </thead>
                    <SortableContext items={courses.map((c) => c.id)} strategy={verticalListSortingStrategy}>
                      <tbody>
                        {courses.map((c) => (
                          <CourseRow
                            key={c.id}
                            c={c}
                            t={t}
                            setCourse={setCourse}
                            onKey={onKey}
                            onPaste={onPaste}
                            onDuplicate={() =>
                              apply((x) => {
                                const courses = [...x.courses];
                                courses.splice(courses.findIndex((y) => y.id === c.id) + 1, 0, { ...c, id: uid(), name: `${c.name} (copy)` });
                                return { ...x, courses };
                              })
                            }
                            onDelete={() => apply((x) => ({ ...x, courses: x.courses.filter((y) => y.id !== c.id) }))}
                            onNotes={() => setNotesFor(c)}
                          />
                        ))}
                      </tbody>
                    </SortableContext>
                  </table>
                  <div className="border-t border-line px-2 py-1.5">
                    <Button variant="ghost" size="xs" onClick={() => addCourse(term.id)}>
                      <Plus /> Add course
                    </Button>
                  </div>
                </div>
              ) : null}
            </section>
          );
        })}
      </DndContext>

      <div className="flex flex-wrap gap-2">
        {TERM_KINDS.filter((k) => !["grade_9", "grade_10", "grade_11", "grade_12"].includes(k.value) || !t.terms.some((x) => x.kind === k.value)).map((k) => (
          <Button key={k.value} variant="secondary" size="xs" onClick={() => addTerm(k.value)}>
            <Plus /> {k.label}
          </Button>
        ))}
      </div>

      <Dialog open={notesFor !== null} onClose={() => setNotesFor(null)} title={notesFor?.name || "Course details"} description="Institution and notes are optional." footer={<Button variant="dark" onClick={() => setNotesFor(null)}>Done</Button>}>
        {notesFor ? (
          <div className="space-y-4">
            <Field label="Institution" optional hint="For dual enrollment, co-op or online providers.">
              {(id) => (
                <Input
                  id={id}
                  defaultValue={notesFor.institution ?? ""}
                  onChange={(e) => setCourse(notesFor.id, { institution: e.target.value || undefined }, "institution")}
                />
              )}
            </Field>
            <Field label="Notes" optional hint="Notes stay in your workspace and do not print on the transcript.">
              {(id) => <Textarea id={id} defaultValue={notesFor.notes ?? ""} onChange={(e) => setCourse(notesFor.id, { notes: e.target.value || undefined }, "notes")} />}
            </Field>
          </div>
        ) : null}
      </Dialog>
    </div>
  );
}

function CourseRow({
  c,
  t,
  setCourse,
  onKey,
  onPaste,
  onDuplicate,
  onDelete,
  onNotes,
}: {
  c: Course;
  t: Transcript;
  setCourse: (id: string, patch: Partial<Course>, field?: string) => void;
  onKey: (e: React.KeyboardEvent, c: Course, col: Col) => void;
  onPaste: (e: React.ClipboardEvent<HTMLInputElement>, c: Course) => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onNotes: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: c.id });
  const ev = evaluateCourse(c, t.policy);
  const gradeInvalid = c.grade.trim() !== "" && ev.reason === "unrecognized_grade";
  const num = (v: string) => {
    const n = Number(v);
    return v === "" ? 0 : Number.isFinite(n) && n >= 0 ? n : 0;
  };
  return (
    <tr
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn("group border-t border-line/70 bg-white", isDragging && "relative z-10 shadow-pop")}
    >
      <td className="pl-1">
        <button type="button" aria-label={`Reorder ${c.name || "course"}`} className="flex h-8 w-5 cursor-grab items-center justify-center text-slate-300 hover:text-slate active:cursor-grabbing" {...attributes} {...listeners}>
          <GripVertical className="size-3.5" />
        </button>
      </td>
      <td className="px-0.5">
        <input
          data-cell={`${c.id}:name`}
          aria-label="Course name"
          placeholder="Course name"
          value={c.name}
          onChange={(e) => setCourse(c.id, { name: e.target.value }, "name")}
          onKeyDown={(e) => onKey(e, c, "name")}
          onPaste={(e) => onPaste(e, c)}
          className={cell}
        />
        {c.institution ? <p className="px-1.5 pb-1 text-[11px] text-slate">{c.institution}</p> : null}
      </td>
      <td className="px-0.5">
        <input data-cell={`${c.id}:subject`} aria-label="Subject" list="sf-subjects" value={c.subject} onChange={(e) => setCourse(c.id, { subject: e.target.value }, "subject")} onKeyDown={(e) => onKey(e, c, "subject")} className={cell} />
      </td>
      <td className="px-0.5">
        <select data-cell={`${c.id}:level`} aria-label="Course level" value={c.level} onChange={(e) => setCourse(c.id, { level: e.target.value as CourseLevel })} onKeyDown={(e) => onKey(e, c, "level")} className={cell}>
          {COURSE_LEVELS.map((l) => (
            <option key={l.value} value={l.value}>
              {l.label}
            </option>
          ))}
        </select>
      </td>
      <td className="px-0.5">
        <input
          data-cell={`${c.id}:grade`}
          aria-label="Grade"
          aria-invalid={gradeInvalid}
          title={ev.reason ? EXCLUSION_LABELS[ev.reason] : `${ev.unweightedPoints.toFixed(2)} pts · weighted ${ev.weightedPoints.toFixed(2)}`}
          list="sf-grades"
          value={c.grade}
          onChange={(e) => setCourse(c.id, { grade: e.target.value.toUpperCase() }, "grade")}
          onKeyDown={(e) => onKey(e, c, "grade")}
          className={cn(cell, "font-medium", gradeInvalid && "border-amber-400 bg-amber-50")}
        />
      </td>
      <td className="px-0.5">
        <input
          data-cell={`${c.id}:att`}
          aria-label="Credits attempted"
          inputMode="decimal"
          value={String(c.creditsAttempted)}
          onChange={(e) => {
            const v = num(e.target.value);
            setCourse(c.id, { creditsAttempted: v, ...(c.creditsEarned === c.creditsAttempted ? { creditsEarned: v } : {}) }, "att");
          }}
          onKeyDown={(e) => onKey(e, c, "att")}
          className={cn(cell, "tabular-nums")}
        />
      </td>
      <td className="px-0.5">
        <input data-cell={`${c.id}:earn`} aria-label="Credits earned" inputMode="decimal" value={String(c.creditsEarned)} onChange={(e) => setCourse(c.id, { creditsEarned: num(e.target.value) }, "earn")} onKeyDown={(e) => onKey(e, c, "earn")} className={cn(cell, "tabular-nums")} />
      </td>
      <td className="px-0.5">
        <select data-cell={`${c.id}:sem`} aria-label="Semester" value={c.semester} onChange={(e) => setCourse(c.id, { semester: e.target.value as Semester })} onKeyDown={(e) => onKey(e, c, "sem")} className={cell}>
          {SEMESTERS.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
      </td>
      <td className="px-0.5">
        <select data-cell={`${c.id}:status`} aria-label="Status" value={c.status} onChange={(e) => setCourse(c.id, { status: e.target.value as CourseStatus })} onKeyDown={(e) => onKey(e, c, "status")} className={cell}>
          {STATUSES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
      </td>
      <td className="pr-1">
        <Menu
          label="Course actions"
          trigger={(p) => (
            <IconButton label="Course actions" size="xs" className="opacity-60 group-hover:opacity-100" {...p}>
              <MoreHorizontal />
            </IconButton>
          )}
          items={[
            { label: "Institution & notes", icon: <NotebookPen />, onSelect: onNotes },
            { label: "Duplicate", icon: <Copy />, onSelect: onDuplicate },
            "separator",
            { label: "Delete", icon: <Trash2 />, danger: true, onSelect: onDelete },
          ]}
        />
      </td>
    </tr>
  );
}
