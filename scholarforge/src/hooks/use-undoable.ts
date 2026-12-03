"use client";
import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Undo/redo for a document stored elsewhere (the workspace). Edits made in quick
 * succession to the same field are coalesced so one undo reverts a whole word
 * burst rather than a single keystroke.
 */
export function useUndoable<T>(doc: T | undefined, commit: (next: (prev: T) => T) => void, limit = 100) {
  const past = useRef<T[]>([]);
  const future = useRef<T[]>([]);
  const last = useRef<{ key?: string; at: number }>({ at: 0 });
  const docRef = useRef(doc);
  docRef.current = doc;
  const [, force] = useState(0);

  const apply = useCallback(
    (fn: (prev: T) => T, key?: string) => {
      const cur = docRef.current;
      if (cur === undefined) return;
      const now = Date.now();
      const coalesce = key !== undefined && key === last.current.key && now - last.current.at < 1200;
      if (!coalesce) {
        past.current = [...past.current, cur].slice(-limit);
        future.current = [];
        force((x) => x + 1);
      }
      last.current = { key, at: now };
      commit(fn);
    },
    [commit, limit],
  );

  const undo = useCallback(() => {
    const cur = docRef.current;
    const prev = past.current[past.current.length - 1];
    if (cur === undefined || prev === undefined) return;
    past.current = past.current.slice(0, -1);
    future.current = [cur, ...future.current];
    last.current = { at: 0 };
    commit(() => prev);
    force((x) => x + 1);
  }, [commit]);

  const redo = useCallback(() => {
    const cur = docRef.current;
    const next = future.current[0];
    if (cur === undefined || next === undefined) return;
    future.current = future.current.slice(1);
    past.current = [...past.current, cur];
    last.current = { at: 0 };
    commit(() => next);
    force((x) => x + 1);
  }, [commit]);

  return { apply, undo, redo, canUndo: past.current.length > 0, canRedo: future.current.length > 0 };
}

/** Editor-level shortcuts: undo, redo, save version, export. */
export function useEditorShortcuts(handlers: { undo: () => void; redo: () => void; save: () => void; exportPdf: () => void }) {
  const h = useRef(handlers);
  h.current = handlers;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (!mod) return;
      const k = e.key.toLowerCase();
      if (k === "z" && !e.shiftKey) {
        e.preventDefault();
        h.current.undo();
      } else if ((k === "z" && e.shiftKey) || k === "y") {
        e.preventDefault();
        h.current.redo();
      } else if (k === "s") {
        e.preventDefault();
        h.current.save();
      } else if (k === "p") {
        e.preventDefault();
        h.current.exportPdf();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}
