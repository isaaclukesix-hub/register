/**
 * Motion tokens: the only place durations, easings and springs are defined.
 * Durations are in seconds (Motion's unit). See docs/MOTION.md.
 */
export const duration = {
  /** Press feedback, toggles. */
  instant: 0.1,
  /** Hover and focus. */
  hover: 0.15,
  /** Panels, menus, list changes. */
  standard: 0.22,
  /** Questionnaire steps. */
  question: 0.28,
  /** Marketing reveals. */
  reveal: 0.55,
} as const;

export const ease = {
  /** Default for things entering: quick start, gentle settle. */
  out: [0.16, 1, 0.3, 1] as const,
  /** Things leaving. */
  in: [0.4, 0, 1, 1] as const,
  /** Symmetric moves (reordering, layout). */
  inOut: [0.65, 0, 0.35, 1] as const,
};

export const spring = {
  /** Selection marks, toggles: settles fast, no visible bounce. */
  snappy: { type: "spring", stiffness: 520, damping: 38, mass: 0.7 } as const,
  /** Shared-layout pills and indicators. */
  layout: { type: "spring", bounce: 0.12, duration: 0.4 } as const,
};

/** Vertical travel for enter/exit, in pixels. Small on purpose. */
export const travel = { sm: 6, md: 12, lg: 20 } as const;

/** CSS equivalents for plain transitions (see globals.css --motion-* variables). */
export const css = {
  hover: `${duration.hover * 1000}ms cubic-bezier(${ease.out.join(",")})`,
  standard: `${duration.standard * 1000}ms cubic-bezier(${ease.out.join(",")})`,
};
