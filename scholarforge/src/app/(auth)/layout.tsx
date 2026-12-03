import type { Metadata } from "next";
import Link from "next/link";
import { Wordmark } from "@/components/brand/logo";
import { AuthVisual } from "@/components/auth/auth-visual";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh bg-white lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
      <div className="flex flex-col px-6 py-6 sm:px-10">
        <Link href="/" className="w-fit" aria-label="ScholarForge home">
          <Wordmark />
        </Link>
        <main id="main" className="mx-auto flex w-full max-w-[380px] flex-1 flex-col justify-center py-12">
          {children}
        </main>
        <p className="text-xs text-slate">
          <Link href="/privacy" className="hover:text-ink">
            Privacy
          </Link>
          <span className="mx-2">·</span>
          <Link href="/terms" className="hover:text-ink">
            Terms
          </Link>
        </p>
      </div>
      <AuthVisual />
    </div>
  );
}
