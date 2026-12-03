"use client";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Copy, MoreHorizontal, PenLine, Star, Trash2 } from "lucide-react";
import { IconButton } from "@/components/ui/button";
import { Menu } from "@/components/ui/overlay";
import { relativeTime } from "@/lib/utils";
import { ConfirmDialog } from "./confirm";

export interface DocRow {
  id: string;
  title: string;
  href: string;
  meta: ReactNode;
  badge?: ReactNode;
  updatedAt: string;
  icon: ReactNode;
}

export function DocumentList({
  rows,
  onDuplicate,
  onDelete,
  onMakePrimary,
  kind,
}: {
  rows: DocRow[];
  onDuplicate: (id: string) => void;
  onDelete: (id: string) => void;
  onMakePrimary?: (id: string) => void;
  kind: string;
}) {
  const [confirm, setConfirm] = useState<DocRow | null>(null);
  return (
    <>
      <div className="overflow-hidden rounded-lg border border-line bg-white">
        <div className="hidden grid-cols-[1fr_200px_120px_40px] gap-4 border-b border-line bg-mist/60 px-4 py-2 text-[11px] font-medium uppercase tracking-wider text-slate sm:grid">
          <span>Name</span>
          <span>Details</span>
          <span>Edited</span>
          <span />
        </div>
        <ul className="divide-y divide-line">
          <AnimatePresence initial={false}>
            {rows.map((r) => (
              <motion.li
                key={r.id}
                layout
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.18 }}
                className="group relative grid grid-cols-[1fr_40px] items-center gap-4 px-4 py-3 transition-colors hover:bg-mist/60 sm:grid-cols-[1fr_200px_120px_40px]"
              >
                <Link href={r.href} className="flex min-w-0 items-center gap-3 after:absolute after:inset-0">
                  <span className="text-slate">{r.icon}</span>
                  <span className="truncate text-[13.5px] font-medium text-ink">{r.title}</span>
                  {r.badge}
                </Link>
                <span className="hidden truncate text-xs text-slate sm:block">{r.meta}</span>
                <span className="hidden text-xs text-slate sm:block">{relativeTime(r.updatedAt)}</span>
                <div className="relative z-10 justify-self-end">
                  <Menu
                    label={`${r.title} actions`}
                    trigger={(p) => (
                      <IconButton label="Document actions" size="xs" {...p}>
                        <MoreHorizontal />
                      </IconButton>
                    )}
                    items={[
                      { label: "Open", icon: <PenLine />, onSelect: () => (window.location.href = r.href) },
                      { label: "Duplicate", icon: <Copy />, onSelect: () => onDuplicate(r.id) },
                      ...(onMakePrimary ? [{ label: "Use for dashboard", icon: <Star />, onSelect: () => onMakePrimary(r.id) }] : []),
                      "separator" as const,
                      { label: "Delete", icon: <Trash2 />, danger: true, onSelect: () => setConfirm(r) },
                    ]}
                  />
                </div>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      </div>
      <ConfirmDialog
        open={confirm !== null}
        onClose={() => setConfirm(null)}
        onConfirm={() => confirm && onDelete(confirm.id)}
        title={`Delete ${kind}?`}
        description={
          <>
            <span className="font-medium text-ink">{confirm?.title}</span> and its saved versions will be permanently deleted. This cannot be undone.
          </>
        }
      />
    </>
  );
}
