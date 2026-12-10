"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Menu, X, ArrowRight } from "lucide-react";
import { Wordmark } from "@/components/brand/logo";
import { ButtonLink } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const LINKS = [
  { href: "/#how-it-works", label: "How It Works" },
  { href: "/#matching", label: "Matching" },
  { href: "/#documents", label: "Transcripts & Résumés" },
  { href: "/resources", label: "Resources" },
];

export function MarketingNav() {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  return (
    <header className="fixed inset-x-0 top-0 z-50 flex justify-center px-3 pt-3 sm:pt-4">
      <nav
        aria-label="Primary"
        className={cn(
          "flex h-12 w-full max-w-[1120px] items-center justify-between rounded-xl px-2.5 pl-3.5 transition-all duration-300",
          scrolled
            ? "border border-white/60 bg-white/70 shadow-[0_1px_0_rgb(255_255_255/0.6)_inset,0_8px_30px_-12px_rgb(15_23_42/0.18)] backdrop-blur-xl backdrop-saturate-150"
            : "border border-transparent bg-transparent",
        )}
      >
        <Link href="/" className="rounded-md" aria-label="ScholarForge home">
          <Wordmark size={24} />
        </Link>
        <ul className="hidden items-center gap-1 md:flex">
          {LINKS.map((l) => (
            <li key={l.href}>
              <Link href={l.href} className="rounded-md px-3 py-1.5 text-[13.5px] text-ink/70 transition-colors hover:text-ink">
                {l.label}
              </Link>
            </li>
          ))}
        </ul>
        <div className="hidden items-center gap-1.5 md:flex">
          <Link href="/sign-in" className="rounded-md px-3 py-1.5 text-[13.5px] text-ink/70 transition-colors hover:text-ink">
            Sign In
          </Link>
          <ButtonLink href="/discover" variant="dark" size="sm" className="rounded-lg">
            Find My Scholarships
          </ButtonLink>
        </div>
        <button
          type="button"
          className="inline-flex size-9 items-center justify-center rounded-md text-ink md:hidden"
          aria-label={open ? "Close menu" : "Open menu"}
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
        >
          {open ? <X className="size-5" /> : <Menu className="size-5" />}
        </button>
      </nav>

      <AnimatePresence>
        {open ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 top-0 -z-10 bg-white/95 px-6 pt-24 backdrop-blur-xl md:hidden"
          >
            <motion.ul
              initial="h"
              animate="s"
              variants={{ s: { transition: { staggerChildren: 0.04 } } }}
              className="flex flex-col"
            >
              {[...LINKS, { href: "/sign-in", label: "Sign In" }].map((l) => (
                <motion.li key={l.href} variants={{ h: { opacity: 0, y: 8 }, s: { opacity: 1, y: 0 } }}>
                  <Link
                    href={l.href}
                    onClick={() => setOpen(false)}
                    className="flex items-center justify-between border-b border-line py-4 text-2xl tracking-tight text-ink"
                  >
                    {l.label}
                    <ArrowRight className="size-5 text-slate" />
                  </Link>
                </motion.li>
              ))}
            </motion.ul>
            <ButtonLink href="/discover" size="lg" className="mt-8 w-full" onClick={() => setOpen(false)}>
              Find My Scholarships
            </ButtonLink>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </header>
  );
}
