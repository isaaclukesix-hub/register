import type { Metadata } from "next";
import { Suspense } from "react";
import { AppShell } from "@/components/app/shell";

export const metadata: Metadata = {
  title: { default: "Workspace", template: "%s · ScholarForge" },
  robots: { index: false, follow: false },
};

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <AppShell>
      <Suspense>{children}</Suspense>
    </AppShell>
  );
}
