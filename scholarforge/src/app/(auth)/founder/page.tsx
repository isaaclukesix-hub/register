import type { Metadata } from "next";
import { FounderUnlock } from "./unlock";

export const metadata: Metadata = { title: "Founder access", robots: { index: false, follow: false } };

export default function FounderPage() {
  return <FounderUnlock />;
}
