"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, FileSpreadsheet, FileUp, Loader2 } from "lucide-react";
import type { AcademicTerm, Course, CourseLevel } from "@/types";
import { COURSE_LEVELS } from "@/types";
import { parseTranscriptCsv, type ImportResult } from "@/lib/import/parse";
import { useWorkspace } from "@/lib/data/workspace-context";
import { newCourse } from "@/lib/data/factories";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/form";
import { Dialog, useToast } from "@/components/ui/overlay";
import { cn, uid } from "@/lib/utils";

interface Row {
  include: boolean;
  termKey: string;
  name: string;
  grade: string;
  credits: string;
  level: CourseLevel;
  subject: string;
  source: string;
  warnings: string[];
  semester: Course["semester"];
  institution?: string;
}

export function ImportDialog({ open, onClose, targetId }: { open: boolean; onClose: () => void; targetId?: string }) {
  const router = useRouter();
  const toast = useToast();
  const { ws, createTranscript, updateTranscript } = useWorkspace();
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [target, setTarget] = useState<string>(targetId ?? "new");
  const [drag, setDrag] = useState(false);

  const reset = () => {
    setResult(null);
    setRows([]);
    setError(null);
    setBusy(false);
  };
  const close = () => {
    reset();
    onClose();
  };

  const load = async (file: File) => {
    reset();
    setBusy(true);
    try {
      let r: ImportResult;
      if (/\.(csv|tsv|txt)$/i.test(file.name) || file.type === "text/csv") {
        r = parseTranscriptCsv(await file.text());
      } else if (/\.pdf$/i.test(file.name) || file.type === "application/pdf") {
        const fd = new FormData();
        fd.append("file", file);
        const res = await fetch("/api/import", { method: "POST", body: fd });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error ?? "Import failed.");
        r = json;
      } else {
        throw new Error("Choose a .csv or .pdf file.");
      }
      if (!r.courses.length) throw new Error(r.skipped[0] ?? "No course rows could be identified in this file. You can still add courses manually.");
      setResult(r);
      setRows(
        r.courses.map((c) => ({
          include: true,
          termKey: c.termKey,
          name: c.name,
          grade: c.grade,
          credits: c.credits === null ? "" : String(c.credits),
          level: c.level,
          subject: c.subject,
          source: c.source,
          warnings: c.warnings,
          semester: c.semester,
          institution: c.institution,
        })),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Import failed.");
    } finally {
      setBusy(false);
    }
  };

  const set = (i: number, patch: Partial<Row>) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const included = rows.filter((r) => r.include);

  const confirm = () => {
    if (!result) return;
    const build = (existingTerms: AcademicTerm[]) => {
      const terms = [...existingTerms];
      const termIdByKey = new Map<string, string>();
      for (const t of result.terms) {
        const match = t.kind !== "other" ? terms.find((x) => x.kind === t.kind) : terms.find((x) => x.label === t.label);
        if (match) {
          if (!match.schoolYear && t.schoolYear) match.schoolYear = t.schoolYear;
          termIdByKey.set(t.key, match.id);
        } else {
          const nt: AcademicTerm = { id: uid(), kind: t.kind, label: t.label, schoolYear: t.schoolYear };
          terms.push(nt);
          termIdByKey.set(t.key, nt.id);
        }
      }
      const courses = included.map((r) => {
        const credits = r.credits.trim() === "" ? 0 : Number(r.credits);
        return newCourse(termIdByKey.get(r.termKey)!, {
          name: r.name,
          grade: r.grade,
          subject: r.subject,
          level: r.level,
          semester: r.semester,
          institution: r.institution,
          creditsAttempted: Number.isFinite(credits) ? credits : 0,
          creditsEarned: Number.isFinite(credits) ? credits : 0,
          notes: r.credits.trim() === "" ? "Imported without a credit value" : undefined,
        });
      });
      return { terms, courses };
    };

    if (target === "new") {
      const t = createTranscript({ title: "Imported transcript", studentName: result.studentName });
      updateTranscript(t.id, (x) => {
        const { terms, courses } = build(x.terms.map((y) => ({ ...y })));
        return { ...x, terms, courses };
      });
      toast({ kind: "success", title: `Imported ${included.length} courses`, description: "Review the transcript before sharing it." });
      close();
      router.push(`/app/transcripts/${t.id}`);
    } else {
      updateTranscript(target, (x) => {
        const { terms, courses } = build(x.terms.map((y) => ({ ...y })));
        return { ...x, terms, courses: [...x.courses, ...courses] };
      });
      toast({ kind: "success", title: `Added ${included.length} courses` });
      close();
      if (!targetId) router.push(`/app/transcripts/${target}`);
    }
  };

  const termLabel = (key: string) => result?.terms.find((t) => t.key === key)?.label ?? key;
  const warnCount = included.filter((r) => r.warnings.length).length;

  return (
    <Dialog
      open={open}
      onClose={close}
      title="Import transcript"
      description="Upload a CSV or a text-based PDF. You'll review every course before anything is saved."
      size="xl"
      footer={
        result ? (
          <>
            <span className="mr-auto text-xs text-slate">
              {included.length} of {rows.length} courses selected{warnCount ? ` · ${warnCount} need attention` : ""}
            </span>
            <Button variant="secondary" onClick={reset}>
              Choose another file
            </Button>
            <Button variant="dark" disabled={!included.length} onClick={confirm}>
              Confirm and import
            </Button>
          </>
        ) : undefined
      }
    >
      {!result ? (
        <div className="space-y-4">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDrag(true);
            }}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDrag(false);
              const f = e.dataTransfer.files?.[0];
              if (f) void load(f);
            }}
            className={cn("flex flex-col items-center rounded-xl border border-dashed px-6 py-12 text-center transition-colors", drag ? "border-brand bg-ice/40" : "border-slate-300")}
          >
            {busy ? <Loader2 className="size-6 animate-spin text-brand" /> : <FileUp className="size-6 text-brand" strokeWidth={1.75} />}
            <p className="mt-3 text-[14px] font-medium text-ink">{busy ? "Reading file…" : "Drop a file here"}</p>
            <p className="mt-1 text-xs text-slate">CSV or PDF, up to 5 MB. Files are processed and discarded, never stored.</p>
            <Button variant="secondary" size="sm" className="mt-4" onClick={() => fileRef.current?.click()} disabled={busy}>
              Choose file
            </Button>
            <input
              ref={fileRef}
              type="file"
              accept=".csv,.tsv,.txt,.pdf,text/csv,application/pdf"
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void load(f);
                e.target.value = "";
              }}
            />
          </div>
          {error ? (
            <p className="flex items-start gap-2 rounded-lg bg-red-50 px-3 py-2.5 text-[13px] text-red-700" role="alert">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" /> {error}
            </p>
          ) : null}
          <div className="rounded-lg border border-line bg-mist/60 p-4 text-[13px] text-slate">
            <p className="flex items-center gap-2 font-medium text-ink">
              <FileSpreadsheet className="size-4" /> CSV format
            </p>
            <p className="mt-1">Include a header row. Recognized columns: Course, Grade, Credits, Year (e.g. 9th, Junior, 2024-2025), Subject, Level, Semester, Institution.</p>
            <pre className="mt-2 overflow-x-auto rounded-md bg-white p-2 font-mono text-[11.5px] text-ink">{`Year,Course,Grade,Credits,Level\n9th,English 9,A,1,\n10th,AP World History,A-,1,AP`}</pre>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-end gap-3">
            <label className="text-xs font-medium text-ink/80">
              Import into
              <Select className="mt-1.5 w-72" value={target} onChange={(e) => setTarget(e.target.value)}>
                <option value="new">A new transcript</option>
                {ws.transcripts.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
              </Select>
            </label>
            {result.studentName ? <p className="pb-1.5 text-xs text-slate">Detected student: {result.studentName}</p> : null}
          </div>
          <p className="rounded-lg bg-amber-50 px-3 py-2 text-[12.5px] text-amber-800">
            Check each row against your original. Missing grades or credits are left blank on purpose; nothing has been filled in for you.
          </p>
          <div className="overflow-x-auto rounded-lg border border-line">
            <table className="w-full min-w-[760px] text-[12.5px]">
              <thead className="bg-mist text-left text-[11px] uppercase tracking-wider text-slate">
                <tr>
                  <th className="w-8 px-2 py-2">
                    <input
                      type="checkbox"
                      aria-label="Select all"
                      checked={included.length === rows.length}
                      onChange={(e) => setRows((rs) => rs.map((r) => ({ ...r, include: e.target.checked })))}
                    />
                  </th>
                  <th className="px-2 py-2 font-medium">Year</th>
                  <th className="px-2 py-2 font-medium">Course</th>
                  <th className="px-2 py-2 font-medium">Grade</th>
                  <th className="px-2 py-2 font-medium">Credits</th>
                  <th className="px-2 py-2 font-medium">Level</th>
                  <th className="px-2 py-2 font-medium">Source</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i} className={cn("border-t border-line", !r.include && "opacity-45")}>
                    <td className="px-2 py-1.5">
                      <input type="checkbox" aria-label={`Include ${r.name}`} checked={r.include} onChange={(e) => set(i, { include: e.target.checked })} />
                    </td>
                    <td className="whitespace-nowrap px-2 py-1.5 text-slate">{termLabel(r.termKey)}</td>
                    <td className="px-2 py-1.5">
                      <Input aria-label="Course name" value={r.name} onChange={(e) => set(i, { name: e.target.value })} className="h-7 min-w-48" />
                      {r.warnings.length ? (
                        <p className="mt-1 flex items-center gap-1 text-[11px] text-amber-700">
                          <AlertTriangle className="size-3" /> {r.warnings.join(" · ")}
                        </p>
                      ) : null}
                    </td>
                    <td className="px-2 py-1.5">
                      <Input aria-label="Grade" value={r.grade} onChange={(e) => set(i, { grade: e.target.value.toUpperCase() })} className={cn("h-7 w-16", !r.grade && "border-amber-300")} />
                    </td>
                    <td className="px-2 py-1.5">
                      <Input aria-label="Credits" inputMode="decimal" value={r.credits} onChange={(e) => set(i, { credits: e.target.value })} className={cn("h-7 w-16", !r.credits && "border-amber-300")} />
                    </td>
                    <td className="px-2 py-1.5">
                      <Select aria-label="Level" value={r.level} onChange={(e) => set(i, { level: e.target.value as CourseLevel })} className="w-36">
                        {COURSE_LEVELS.map((l) => (
                          <option key={l.value} value={l.value}>
                            {l.label}
                          </option>
                        ))}
                      </Select>
                    </td>
                    <td className="whitespace-nowrap px-2 py-1.5 text-[11px] text-slate">{r.source}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {result.skipped.length ? (
            <details className="text-xs text-slate">
              <summary className="cursor-pointer">{result.skipped.length} lines could not be read as courses</summary>
              <ul className="mt-2 space-y-1 font-mono text-[11px]">
                {result.skipped.slice(0, 40).map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ul>
            </details>
          ) : null}
        </div>
      )}
    </Dialog>
  );
}
