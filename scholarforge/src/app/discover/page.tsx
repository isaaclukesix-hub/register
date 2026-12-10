import type { Metadata } from "next";
import { DiscoverExperience } from "@/components/discover/discover-experience";

export const metadata: Metadata = {
  title: "Find scholarships made for you",
  description: "Answer a few questions about your grades, plans and activities to find scholarships that fit you. Free, no account needed.",
};

export default function DiscoverPage() {
  return <DiscoverExperience />;
}
