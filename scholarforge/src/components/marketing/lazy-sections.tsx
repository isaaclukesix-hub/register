"use client";
/**
 * Below-the-fold interactive demos load after the first screen is usable:
 * their code is split out of the initial bundle and mounted when the visitor
 * scrolls near them (or the browser is idle), so the home page hydrates less
 * JavaScript up front. The space they take is reserved to avoid layout shift.
 */
import dynamic from "next/dynamic";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { Resume, Transcript } from "@/types";

const DemoBody = dynamic(() => import("./demo").then((m) => m.ProductDemoBody), { ssr: false });
const Gallery = dynamic(() => import("./template-gallery").then((m) => m.TemplateGallery), { ssr: false });
const Doc = dynamic(() => import("./doc-preview").then((m) => m.DocPreview), { ssr: false });

function WhenNear({ minHeight, children, label, placeholder }: { minHeight?: string; children: ReactNode; label: string; placeholder?: CSSProperties }) {
  const ref = useRef<HTMLDivElement>(null);
  const [show, setShow] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || show) return;
    const io = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && setShow(true), { rootMargin: "800px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [show]);
  return (
    <div ref={ref} style={show ? { minHeight } : { minHeight, ...placeholder }} role={show ? undefined : "status"} aria-busy={!show} aria-label={show ? undefined : label}>
      {show ? children : null}
    </div>
  );
}

export function LazyProductDemo() {
  return (
    <WhenNear minHeight="min(880px, 160vw)" label="Interactive demo loading">
      <DemoBody />
    </WhenNear>
  );
}

export function LazyTemplateGallery() {
  return (
    <WhenNear minHeight="640px" label="Template gallery loading">
      <Gallery />
    </WhenNear>
  );
}

/** A sample document page, rendered only when scrolled near. Reserves a letter-size box until then. */
export function LazyDocPreview(props: { transcript?: Transcript; resume?: Resume; margin: number }) {
  return (
    <WhenNear label="Sample document loading" placeholder={{ aspectRatio: "8.5 / 11", width: "100%" }}>
      <Doc {...props} />
    </WhenNear>
  );
}
