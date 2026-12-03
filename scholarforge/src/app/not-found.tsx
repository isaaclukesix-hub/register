import Link from "next/link";
import { Wordmark } from "@/components/brand/logo";
import { ButtonLink } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="atmosphere-soft flex min-h-dvh flex-col items-center justify-center px-6 text-center">
      <Link href="/" aria-label="ScholarForge home" className="mb-12">
        <Wordmark />
      </Link>
      <p className="text-xs font-medium uppercase tracking-[0.2em] text-brand">404</p>
      <h1 className="font-display mt-3 text-[56px] leading-none tracking-tight text-navy">This page isn&apos;t on the record.</h1>
      <p className="mt-4 max-w-md text-[15px] text-slate">The link may be old, or the page may have moved.</p>
      <div className="mt-8 flex gap-3">
        <ButtonLink href="/" variant="dark">
          Go home
        </ButtonLink>
        <ButtonLink href="/app" variant="secondary">
          Open workspace
        </ButtonLink>
      </div>
    </div>
  );
}
