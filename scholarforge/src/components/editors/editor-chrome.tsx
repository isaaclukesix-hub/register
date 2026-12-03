"use client";
import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { Copy, Download, Eye, History, Loader2, MoreHorizontal, PenLine, Printer, Redo2, RotateCcw, Save, Trash2, Undo2 } from "lucide-react";
import type { Resume, Transcript } from "@/types";
import { Button, IconButton } from "@/components/ui/button";
import { Segmented } from "@/components/ui/form";
import { Dialog, Menu, Tooltip, useToast } from "@/components/ui/overlay";
import { ConfirmDialog } from "@/components/app/confirm";
import { useWorkspace } from "@/lib/data/workspace-context";
import { exportPdf, PdfUnavailableError, printDocument } from "@/lib/pdf/client";
import { cn, relativeTime } from "@/lib/utils";
import { useEditorShortcuts } from "@/hooks/use-undoable";

export function TitleInput({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  return (
    <input
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="h-8 min-w-0 max-w-[280px] flex-1 truncate rounded-md border border-transparent bg-transparent px-1.5 text-[13.5px] font-medium text-ink hover:border-line focus:border-brand focus:bg-white focus:outline-none"
    />
  );
}

export function UndoRedo({ undo, redo, canUndo, canRedo }: { undo: () => void; redo: () => void; canUndo: boolean; canRedo: boolean }) {
  return (
    <div className="hidden items-center sm:flex">
      <IconButton label="Undo (⌘Z)" size="xs" onClick={undo} disabled={!canUndo}>
        <Undo2 />
      </IconButton>
      <IconButton label="Redo (⌘⇧Z)" size="xs" onClick={redo} disabled={!canRedo}>
        <Redo2 />
      </IconButton>
    </div>
  );
}

type Kind = "transcript" | "resume";

/** Export button, version history, print fallback and document menu. */
export function DocumentActions({
  kind,
  doc,
  previewRef,
  margin,
  onDuplicate,
  onDelete,
  onRestore,
  undo,
  redo,
}: {
  undo: () => void;
  redo: () => void;
  kind: Kind;
  doc: Transcript | Resume;
  previewRef: React.RefObject<HTMLDivElement | null>;
  margin: number;
  onDuplicate: () => void;
  onDelete: () => void;
  onRestore: (snapshot: Transcript | Resume) => void;
}) {
  const toast = useToast();
  const { ws, saveVersion, deleteVersion, log, flush } = useWorkspace();
  const [busy, setBusy] = useState(false);
  const [versionsOpen, setVersionsOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const versions = ws.versions.filter((v) => v.documentId === doc.id);
  const href = kind === "transcript" ? `/app/transcripts/${doc.id}` : `/app/resumes/${doc.id}`;

  const print = () => {
    const el = previewRef.current?.querySelector(".sfd") as HTMLElement | null;
    if (el) printDocument(el, margin, doc.title);
  };

  const download = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await flush();
      const name = await exportPdf(kind, doc);
      saveVersion(kind, doc.id, `Exported ${name}`);
      log(`Exported ${name}`, href);
      toast({ kind: "success", title: "PDF downloaded", description: name });
    } catch (e) {
      if (e instanceof PdfUnavailableError) {
        toast({ kind: "info", title: "Server PDF export isn't configured", description: "Opening the print dialog instead. Choose “Save as PDF”." });
        print();
      } else {
        toast({ kind: "error", title: "Export failed", description: e instanceof Error ? e.message : undefined, action: { label: "Print instead", onClick: print } });
      }
    } finally {
      setBusy(false);
    }
  };

  const save = () => {
    saveVersion(kind, doc.id, `Saved ${new Date().toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}`);
    toast({ kind: "success", title: "Version saved", description: "Restore it any time from version history." });
  };

  useEditorShortcuts({ undo, redo, save, exportPdf: () => void download() });

  return (
    <>
      <Tooltip content="Version history" side="bottom">
        <IconButton label="Version history" size="sm" onClick={() => setVersionsOpen(true)}>
          <History />
        </IconButton>
      </Tooltip>
      <Button variant="dark" size="sm" onClick={download} disabled={busy} data-action="export-pdf">
        {busy ? <Loader2 className="animate-spin" /> : <Download />}
        <span className="hidden sm:inline">{busy ? "Preparing…" : "Export PDF"}</span>
      </Button>
      <Menu
        label="Document actions"
        trigger={(p) => (
          <IconButton label="More actions" size="sm" {...p}>
            <MoreHorizontal />
          </IconButton>
        )}
        items={[
          { label: "Save version", icon: <Save />, shortcut: "⌘S", onSelect: save },
          { label: "Print preview", icon: <Printer />, onSelect: print },
          { label: "Duplicate", icon: <Copy />, onSelect: onDuplicate },
          "separator",
          { label: "Delete", icon: <Trash2 />, danger: true, onSelect: () => setConfirmDelete(true) },
        ]}
      />

      <Dialog open={versionsOpen} onClose={() => setVersionsOpen(false)} title="Version history" description="Snapshots are saved when you press ⌘S, choose Save version, or export a PDF." footer={<Button variant="secondary" onClick={save}><Save /> Save current version</Button>}>
        {versions.length ? (
          <ul className="divide-y divide-line">
            {versions.map((v) => (
              <li key={v.id} className="flex items-center gap-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] text-ink">{v.label}</p>
                  <p className="text-xs text-slate">{relativeTime(v.createdAt)}</p>
                </div>
                <Button
                  size="xs"
                  variant="secondary"
                  onClick={() => {
                    saveVersion(kind, doc.id, "Before restoring an earlier version");
                    onRestore(v.snapshot);
                    setVersionsOpen(false);
                    toast({ kind: "success", title: "Version restored", description: "Your previous state was saved as a version." });
                  }}
                >
                  <RotateCcw /> Restore
                </Button>
                <IconButton label="Delete version" size="xs" onClick={() => deleteVersion(v.id)}>
                  <Trash2 />
                </IconButton>
              </li>
            ))}
          </ul>
        ) : (
          <p className="py-6 text-center text-[13px] text-slate">No saved versions yet.</p>
        )}
      </Dialog>
      <ConfirmDialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        onConfirm={onDelete}
        title={`Delete this ${kind === "transcript" ? "transcript" : "résumé"}?`}
        description={`“${doc.title}” and its versions will be permanently deleted.`}
      />
    </>
  );
}

/** Split view on large screens; an Edit / Preview switch on small ones. */
export function EditorLayout({ editor, preview, previewMeta }: { editor: ReactNode; preview: ReactNode; previewMeta?: ReactNode }) {
  const [mode, setMode] = useState<"edit" | "preview">("edit");
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-center border-b border-line bg-white px-3 py-2 xl:hidden">
        <Segmented
          ariaLabel="Editor mode"
          value={mode}
          onChange={setMode}
          options={[
            { value: "edit", label: <><PenLine /> Edit</> },
            { value: "preview", label: <><Eye /> Preview</> },
          ]}
        />
      </div>
      <div className="grid min-h-0 flex-1 xl:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
        <div className={cn("scroll-thin min-h-0 overflow-y-auto border-line bg-white xl:block xl:border-r", mode === "edit" ? "block" : "hidden")}>{editor}</div>
        <div className={cn("scroll-thin min-h-0 overflow-y-auto bg-[linear-gradient(180deg,#eef3fa,#e9eff8)] xl:block", mode === "preview" ? "block" : "hidden")}>
          <div className="mx-auto max-w-[720px] px-4 py-6 sm:px-8">
            {previewMeta ? <div className="mb-3 flex items-center justify-between text-xs text-slate">{previewMeta}</div> : null}
            <AnimatePresence mode="wait">
              <motion.div key="preview" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>
                {preview}
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Tabs inside the editor pane. */
export function EditorTabs<T extends string>({ tabs, value, onChange }: { tabs: { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div role="tablist" className="sticky top-0 z-20 flex gap-1 overflow-x-auto border-b border-line bg-white/95 px-4 backdrop-blur sm:px-6">
      {tabs.map((t) => (
        <button
          key={t.value}
          role="tab"
          type="button"
          aria-selected={value === t.value}
          onClick={() => onChange(t.value)}
          className={cn(
            "relative h-11 shrink-0 px-2.5 text-[13px] font-medium transition-colors",
            value === t.value ? "text-ink" : "text-slate hover:text-ink",
          )}
        >
          {t.label}
          {value === t.value ? <motion.span layoutId="editor-tab" className="absolute inset-x-1 -bottom-px h-0.5 rounded-full bg-brand" /> : null}
        </button>
      ))}
    </div>
  );
}

export function useDocumentNotFound(kind: Kind) {
  const router = useRouter();
  return () => router.replace(kind === "transcript" ? "/app/transcripts" : "/app/resumes");
}
