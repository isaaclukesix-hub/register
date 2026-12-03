import { cn } from "@/lib/utils";

/**
 * ScholarForge mark: an abstract mortarboard (a lit rhombus) resting on a
 * forged chevron band, with a single tassel line. Works in monochrome via
 * `variant="glyph"` (uses currentColor) and as a lit tile for app icons.
 */
export function LogoGlyph({ className, title }: { className?: string; title?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} role={title ? "img" : undefined} aria-hidden={title ? undefined : true}>
      {title ? <title>{title}</title> : null}
      <path d="M16 5.5 29 12l-13 6.5L3 12 16 5.5Z" fill="currentColor" />
      <path d="M8.5 15.6v5.1c0 1.2 3.4 3.8 7.5 3.8s7.5-2.6 7.5-3.8v-5.1" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" opacity=".72" />
      <path d="M26.5 13.3v6.4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" opacity=".72" />
      <circle cx="26.5" cy="21.2" r="1.4" fill="currentColor" opacity=".72" />
    </svg>
  );
}

export function LogoMark({ className, size = 28 }: { className?: string; size?: number }) {
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} className={cn("shrink-0", className)} aria-hidden>
      <defs>
        <linearGradient id="sf-tile" x1="0" y1="0" x2="32" y2="32" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#1E3A8A" />
          <stop offset=".55" stopColor="#0B1220" />
          <stop offset="1" stopColor="#0B1220" />
        </linearGradient>
        <linearGradient id="sf-lit" x1="16" y1="5" x2="16" y2="19" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#BFDBFE" />
        </linearGradient>
        <radialGradient id="sf-glow" cx="16" cy="9" r="14" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#60A5FA" stopOpacity=".55" />
          <stop offset="1" stopColor="#60A5FA" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="32" height="32" rx="8" fill="url(#sf-tile)" />
      <rect width="32" height="32" rx="8" fill="url(#sf-glow)" />
      <rect x=".5" y=".5" width="31" height="31" rx="7.5" stroke="#fff" strokeOpacity=".12" fill="none" />
      <g transform="translate(3.2 3.6) scale(.8)">
        <path d="M16 5.5 29 12l-13 6.5L3 12 16 5.5Z" fill="url(#sf-lit)" />
        <path d="M8.5 15.6v5.1c0 1.2 3.4 3.8 7.5 3.8s7.5-2.6 7.5-3.8v-5.1" stroke="#93C5FD" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        <path d="M26.5 13.3v6.4" stroke="#93C5FD" strokeWidth="1.6" strokeLinecap="round" />
        <circle cx="26.5" cy="21.2" r="1.4" fill="#93C5FD" />
      </g>
    </svg>
  );
}

export function Wordmark({ className, size = 26 }: { className?: string; size?: number }) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <LogoMark size={size} />
      <span className="text-[15px] font-semibold tracking-[-0.01em] text-navy">ScholarForge</span>
    </span>
  );
}
