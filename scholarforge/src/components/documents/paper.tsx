"use client";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { DOCUMENT_CSS } from "@/lib/documents/styles";
import { cn } from "@/lib/utils";

export const PX_PER_IN = 96;
export const PAGE_W = 8.5 * PX_PER_IN;
export const PAGE_H = 11 * PX_PER_IN;

const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** Injects the shared document stylesheet once (React 19 dedupes by href). */
export function DocumentStyles() {
  return (
    <style href="sf-document-css" precedence="default">
      {DOCUMENT_CSS}
    </style>
  );
}

interface PaperProps {
  children: ReactNode;
  /** Page margin in inches. */
  margin?: number;
  /** Fixed scale, or fit to container width when omitted. */
  scale?: number;
  showPageBreaks?: boolean;
  className?: string;
  onPagesChange?: (pages: number, contentHeightPx: number) => void;
  /** Clip to a single page (used for thumbnails). */
  firstPageOnly?: boolean;
  shadow?: boolean;
}

/**
 * Renders a document on a US Letter sheet. Page-break markers show where the
 * PDF will paginate (content height per page = 11in minus top and bottom margins).
 */
export function Paper({
  children,
  margin = 0.6,
  scale,
  showPageBreaks = false,
  className,
  onPagesChange,
  firstPageOnly,
  shadow = true,
}: PaperProps) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [fitScale, setFitScale] = useState(scale ?? 0.5);
  const [contentH, setContentH] = useState(PAGE_H);
  const pad = margin * PX_PER_IN;
  const usable = PAGE_H - pad * 2;

  useIsoLayoutEffect(() => {
    if (scale !== undefined || !outer.current) return;
    const el = outer.current;
    const update = () => setFitScale(Math.max(0.1, el.clientWidth / PAGE_W));
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [scale]);

  useIsoLayoutEffect(() => {
    if (!inner.current) return;
    const el = inner.current;
    const update = () => setContentH(el.scrollHeight);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const pages = Math.max(1, Math.ceil(Math.max(0, contentH - 1) / usable));
  useEffect(() => {
    onPagesChange?.(pages, contentH);
  }, [pages, contentH, onPagesChange]);

  const s = scale ?? fitScale;
  const sheetH = firstPageOnly ? PAGE_H : pad * 2 + pages * usable;

  return (
    <div ref={outer} className={cn("relative w-full", className)} style={{ height: sheetH * s }}>
      <DocumentStyles />
      <div
        className={cn("absolute left-0 top-0 origin-top-left overflow-hidden bg-white", shadow && "paper-shadow")}
        style={{ width: PAGE_W, height: sheetH, transform: `scale(${s})` }}
      >
        <div style={{ padding: pad }}>
          <div ref={inner}>{children}</div>
        </div>
        {showPageBreaks && !firstPageOnly
          ? Array.from({ length: pages - 1 }).map((_, i) => (
              <div
                key={i}
                aria-hidden
                className="pointer-events-none absolute inset-x-0 flex items-center"
                style={{ top: pad + usable * (i + 1) }}
              >
                <div className="h-px flex-1 border-t border-dashed border-sky-400/70" />
                <span className="mx-2 rounded-sm bg-sky-50 px-1.5 py-0.5 font-sans text-[11px] font-medium text-sky-700">
                  Page {i + 2}
                </span>
                <div className="h-px flex-1 border-t border-dashed border-sky-400/70" />
              </div>
            ))
          : null}
      </div>
    </div>
  );
}
