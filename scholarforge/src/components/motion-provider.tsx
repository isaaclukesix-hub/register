"use client";
import { MotionConfig } from "motion/react";

/** Honors the operating system's reduced-motion preference for every animation. */
export function MotionProvider({ children }: { children: React.ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
