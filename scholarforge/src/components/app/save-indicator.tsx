"use client";
import { Check, CloudOff, HardDrive, Loader2, RotateCw } from "lucide-react";
import { useWorkspace } from "@/lib/data/workspace-context";
import { Tooltip } from "@/components/ui/overlay";
import { relativeTime } from "@/lib/utils";

export function SaveIndicator() {
  const { saveState, saveError, lastSavedAt, retry, mode } = useWorkspace();
  const where = mode === "cloud" ? "your account" : mode === "demo" ? "this tab only" : "this browser";
  if (saveState === "error") {
    return (
      <button
        type="button"
        onClick={retry}
        className="inline-flex h-7 items-center gap-1.5 rounded-md bg-red-50 px-2 text-xs font-medium text-red-700"
        title={saveError ?? undefined}
      >
        <CloudOff className="size-3.5" /> Not saved · Retry <RotateCw className="size-3" />
      </button>
    );
  }
  const label =
    saveState === "saving" || saveState === "pending" ? "Saving…" : saveState === "saved" ? "Saved" : mode === "local" ? "Stored locally" : "Up to date";
  return (
    <Tooltip content={lastSavedAt ? `Saved to ${where} ${relativeTime(lastSavedAt)}` : `Changes save automatically to ${where}`} side="bottom">
      <span className="inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-xs text-slate" aria-live="polite">
        {saveState === "saving" || saveState === "pending" ? (
          <Loader2 className="size-3.5 animate-spin" />
        ) : mode === "local" && saveState !== "saved" ? (
          <HardDrive className="size-3.5" />
        ) : (
          <Check className="size-3.5 text-emerald-600" />
        )}
        <span className="sr-only sm:not-sr-only">{label}</span>
      </span>
    </Tooltip>
  );
}
