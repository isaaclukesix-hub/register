"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createPortal } from "react-dom";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Command } from "cmdk";
import {
  ChevronsLeft,
  ChevronsRight,
  CircleHelp,
  FilePlus2,
  HardDrive,
  Keyboard,
  LogOut,
  Menu as MenuIcon,
  ScrollText,
  Search,
  UserRound,
  X,
} from "lucide-react";
import { LogoMark } from "@/components/brand/logo";
import { IconButton } from "@/components/ui/button";
import { Dialog, Menu, ToastProvider, Tooltip } from "@/components/ui/overlay";
import { useWorkspace, WorkspaceProvider } from "@/lib/data/workspace-context";
import { getBrowserSupabase } from "@/lib/supabase/client";
import { cn, firstName } from "@/lib/utils";
import { APP_NAV } from "./nav-items";
import { SaveIndicator } from "./save-indicator";
import { endDemoSession } from "@/lib/data/store";

/* ------------------------------------------------------------------ */
/* Shell context: lets pages open the palette or the shortcut sheet    */
/* ------------------------------------------------------------------ */

const ShellCtx = createContext<{ openPalette: () => void; topbarEl: HTMLElement | null }>({
  openPalette: () => {},
  topbarEl: null,
});
export const useShell = () => useContext(ShellCtx);

/** Lets a page place controls (title, actions) in the top bar via a portal. */
export function TopbarSlot({ children }: { children: ReactNode }) {
  const { topbarEl } = useShell();
  return topbarEl ? createPortal(children, topbarEl) : null;
}

function isTyping(e: KeyboardEvent) {
  const t = e.target as HTMLElement | null;
  return !!t && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName));
}

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <ToastProvider>
      <WorkspaceProvider>
        <ShellInner>{children}</ShellInner>
      </WorkspaceProvider>
    </ToastProvider>
  );
}

function ShellInner({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { ready, loadError, mode, ws, email, createTranscript, createResume } = useWorkspace();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [palette, setPalette] = useState(false);
  const [help, setHelp] = useState(false);
  const [topbarEl, setTopbarEl] = useState<HTMLElement | null>(null);
  const gPressed = useRef(0);

  useEffect(() => {
    setCollapsed(window.localStorage.getItem("sf.sidebar") === "collapsed");
  }, []);
  const toggleCollapsed = useCallback(() => {
    setCollapsed((c) => {
      window.localStorage.setItem("sf.sidebar", c ? "open" : "collapsed");
      return !c;
    });
  }, []);

  useEffect(() => setMobileOpen(false), [pathname]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPalette((p) => !p);
        return;
      }
      if (mod && e.key === "\\") {
        e.preventDefault();
        toggleCollapsed();
        return;
      }
      if (isTyping(e) || mod || e.altKey) return;
      if (e.key === "?") {
        e.preventDefault();
        setHelp(true);
        return;
      }
      if (e.key.toLowerCase() === "g") {
        gPressed.current = Date.now();
        return;
      }
      if (Date.now() - gPressed.current < 900) {
        const map: Record<string, string> = { o: "/app", c: "/app/scholarships", t: "/app/transcripts", r: "/app/resumes", g: "/app/records", a: "/app/activities", h: "/app/achievements", i: "/app/assistant", s: "/app/settings" };
        const href = map[e.key.toLowerCase()];
        if (href) {
          e.preventDefault();
          gPressed.current = 0;
          router.push(href);
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router, toggleCollapsed]);

  const signOut = async () => {
    const sb = getBrowserSupabase();
    if (sb) await sb.auth.signOut();
    router.push("/");
    router.refresh();
  };

  const name = ws.profile.preferredName || firstName(ws.profile.fullName) || (mode === "local" ? "Local workspace" : email ?? "Account");

  const sidebar = (isMobile: boolean) => (
    <nav aria-label="Application" className="flex h-full flex-col">
      <div className={cn("flex h-14 items-center gap-2 px-3", collapsed && !isMobile && "justify-center px-0")}>
        <Link href="/app" className="flex items-center gap-2 rounded-md" aria-label="ScholarForge overview">
          <LogoMark size={26} />
          {!collapsed || isMobile ? <span className="text-[14px] font-semibold tracking-tight text-navy">ScholarForge</span> : null}
        </Link>
        {isMobile ? (
          <IconButton label="Close navigation" className="ml-auto" onClick={() => setMobileOpen(false)}>
            <X />
          </IconButton>
        ) : null}
      </div>
      <div className="px-2 pb-2">
        <button
          type="button"
          onClick={() => setPalette(true)}
          className={cn(
            "flex h-8 w-full items-center gap-2 rounded-md border border-line bg-white px-2 text-[13px] text-slate shadow-[0_1px_1px_rgb(15_23_42/0.03)] transition-colors hover:text-ink",
            collapsed && !isMobile && "justify-center px-0",
          )}
          aria-label="Search and commands"
        >
          <Search className="size-3.5 shrink-0" />
          {!collapsed || isMobile ? (
            <>
              <span className="flex-1 text-left">Search</span>
              <span className="kbd">⌘K</span>
            </>
          ) : null}
        </button>
      </div>
      <ul className="scroll-thin flex-1 space-y-0.5 overflow-y-auto px-2 py-1">
        {APP_NAV.map((item) => {
          const active = item.href === "/app" ? pathname === "/app" : pathname.startsWith(item.href);
          const link = (
            <Link
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "group relative flex h-8 items-center gap-2.5 rounded-md px-2 text-[13px] transition-colors",
                active ? "bg-white text-ink shadow-[0_0_0_1px_var(--color-line),0_1px_2px_rgb(15_23_42/0.04)]" : "text-ink/65 hover:bg-slate-200/50 hover:text-ink",
                collapsed && !isMobile && "justify-center px-0",
              )}
            >
              <item.icon className={cn("size-4 shrink-0", active ? "text-brand" : "text-slate group-hover:text-ink")} strokeWidth={1.75} />
              {!collapsed || isMobile ? <span className="truncate">{item.label}</span> : null}
            </Link>
          );
          return (
            <li key={item.href}>
              {collapsed && !isMobile ? (
                <Tooltip content={item.label} side="right">
                  <span className="block w-full">{link}</span>
                </Tooltip>
              ) : (
                link
              )}
            </li>
          );
        })}
      </ul>
      {mode === "local" && (!collapsed || isMobile) ? (
        <div className="mx-2 mb-2 rounded-lg border border-line bg-white p-3 text-xs text-slate">
          <p className="flex items-center gap-1.5 font-medium text-ink">
            <HardDrive className="size-3.5" /> Local workspace
          </p>
          <p className="mt-1 leading-relaxed">Saved privately in this browser. Download a backup from Settings.</p>
        </div>
      ) : null}
      <div className={cn("flex items-center gap-1 border-t border-line p-2", collapsed && !isMobile && "flex-col")}>
        <Menu
          align="start"
          label="Account"
          trigger={(p) => (
            <button
              type="button"
              {...p}
              className={cn("flex min-w-0 flex-1 items-center gap-2 rounded-md px-1.5 py-1.5 text-left hover:bg-slate-200/50", collapsed && !isMobile && "flex-none")}
            >
              <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand to-electric text-[11px] font-semibold text-white">
                {(name[0] ?? "S").toUpperCase()}
              </span>
              {!collapsed || isMobile ? <span className="truncate text-[13px] text-ink">{name}</span> : null}
            </button>
          )}
          items={[
            { label: "Account settings", icon: <UserRound />, onSelect: () => router.push("/app/settings") },
            { label: "Keyboard shortcuts", icon: <Keyboard />, shortcut: "?", onSelect: () => setHelp(true) },
            { label: "Help & resources", icon: <CircleHelp />, onSelect: () => router.push("/resources") },
            "separator",
            mode === "cloud"
              ? { label: "Sign out", icon: <LogOut />, onSelect: signOut }
              : mode === "demo"
                ? { label: "Leave sample workspace", icon: <LogOut />, onSelect: () => leaveDemo("/") }
                : { label: "Back to website", icon: <LogOut />, onSelect: () => router.push("/") },
          ]}
        />
        {!isMobile ? (
          <IconButton label={collapsed ? "Expand sidebar (⌘\\)" : "Collapse sidebar (⌘\\)"} size="xs" onClick={toggleCollapsed}>
            {collapsed ? <ChevronsRight /> : <ChevronsLeft />}
          </IconButton>
        ) : null}
      </div>
    </nav>
  );

  return (
    <ShellCtx.Provider value={{ openPalette: () => setPalette(true), topbarEl }}>
      <div className="flex h-dvh overflow-hidden bg-mist">
        <motion.aside
          initial={false}
          animate={{ width: collapsed ? 56 : 232 }}
          transition={{ duration: 0.2, ease: [0.2, 0.8, 0.2, 1] }}
          className="hidden shrink-0 border-r border-line bg-[#f3f6fa] lg:block"
        >
          {sidebar(false)}
        </motion.aside>

        <AnimatePresence>
          {mobileOpen ? (
            <div className="fixed inset-0 z-[60] lg:hidden">
              <motion.div className="absolute inset-0 bg-navy/30" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setMobileOpen(false)} />
              <motion.aside
                initial={{ x: -280 }}
                animate={{ x: 0 }}
                exit={{ x: -280 }}
                transition={{ duration: 0.22, ease: [0.2, 0.8, 0.2, 1] }}
                className="absolute inset-y-0 left-0 w-[264px] bg-[#f3f6fa] shadow-pop"
              >
                {sidebar(true)}
              </motion.aside>
            </div>
          ) : null}
        </AnimatePresence>

        <div className="flex min-w-0 flex-1 flex-col">
          {mode === "demo" ? <DemoBar /> : null}
          <header className="flex h-14 shrink-0 items-center gap-2 border-b border-line bg-white/80 px-3 backdrop-blur sm:px-4">
            <IconButton label="Open navigation" className="lg:hidden" onClick={() => setMobileOpen(true)}>
              <MenuIcon />
            </IconButton>
            <div ref={setTopbarEl} className="flex min-w-0 flex-1 items-center gap-2" />
            <SaveIndicator />
          </header>
          <main id="main" className="scroll-thin min-h-0 flex-1 overflow-y-auto">
            {loadError ? (
              <div className="mx-auto max-w-md px-6 py-24 text-center">
                <p className="text-[15px] font-medium text-ink">We couldn&apos;t load your workspace.</p>
                <p className="mt-2 text-sm text-slate">{loadError}</p>
                <button type="button" onClick={() => window.location.reload()} className="mt-5 text-sm font-medium text-brand">
                  Try again
                </button>
              </div>
            ) : ready ? (
              children
            ) : (
              <WorkspaceSkeleton />
            )}
          </main>
        </div>
      </div>

      <CommandPalette
        open={palette}
        onClose={() => setPalette(false)}
        onNewTranscript={() => {
          const t = createTranscript();
          router.push(`/app/transcripts/${t.id}`);
        }}
        onNewResume={() => {
          const r = createResume();
          router.push(`/app/resumes/${r.id}`);
        }}
        onHelp={() => setHelp(true)}
      />
      <ShortcutsDialog open={help} onClose={() => setHelp(false)} />
    </ShellCtx.Provider>
  );
}

function leaveDemo(next: string) {
  endDemoSession();
  window.location.assign(`/demo/exit?next=${encodeURIComponent(next)}`);
}

/** Shown while a visitor explores the fictional sample workspace. */
function DemoBar() {
  const cloud = Boolean(getBrowserSupabase());
  return (
    <div role="region" aria-label="Sample workspace" className="flex min-h-9 shrink-0 flex-wrap items-center gap-x-4 gap-y-1 bg-navy px-4 py-1.5 text-[12.5px] text-white/75">
      <p className="min-w-0 flex-1">
        <span className="font-medium text-white">Sample workspace.</span>{" "}
        <span className="sm:hidden">Fictional data, not saved.</span>
        <span className="hidden sm:inline">Avery Morgan is fictional. Edit anything; changes stay in this tab and disappear when you leave.</span>
      </p>
      <div className="flex items-center gap-3">
        <button type="button" onClick={() => leaveDemo("/")} className="text-white/70 transition-colors hover:text-white">
          Leave
        </button>
        <button
          type="button"
          onClick={() => leaveDemo(cloud ? "/sign-up" : "/app")}
          className="rounded-full bg-white px-3 py-1 font-medium text-navy transition-colors hover:bg-white/90"
        >
          {cloud ? "Create your account" : "Start your own"}
        </button>
      </div>
    </div>
  );
}

function WorkspaceSkeleton() {
  return (
    <div className="mx-auto max-w-6xl space-y-6 px-6 py-10" aria-busy="true" aria-label="Loading workspace">
      <div className="skeleton h-7 w-64" />
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line sm:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="bg-white p-4">
            <div className="skeleton h-3 w-20" />
            <div className="skeleton mt-3 h-7 w-16" />
          </div>
        ))}
      </div>
      <div className="skeleton h-64 w-full" />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Command palette                                                     */
/* ------------------------------------------------------------------ */

function CommandPalette({
  open,
  onClose,
  onNewTranscript,
  onNewResume,
  onHelp,
}: {
  open: boolean;
  onClose: () => void;
  onNewTranscript: () => void;
  onNewResume: () => void;
  onHelp: () => void;
}) {
  const router = useRouter();
  const { ws } = useWorkspace();
  const run = (fn: () => void) => {
    onClose();
    fn();
  };
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const item = "flex h-9 cursor-pointer items-center gap-2.5 rounded-md px-2.5 text-[13px] text-ink data-[selected=true]:bg-mist [&_svg]:size-4 [&_svg]:text-slate";
  return (
    <AnimatePresence>
      {open ? (
        <div className="fixed inset-0 z-[85] flex items-start justify-center px-4 pt-[12vh]">
          <motion.div className="absolute inset-0 bg-navy/25 backdrop-blur-[2px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.div
            initial={{ opacity: 0, scale: 0.98, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98 }}
            transition={{ duration: 0.14 }}
            className="relative w-full max-w-xl overflow-hidden rounded-xl border border-line bg-white shadow-pop"
          >
            <Command label="Command palette" loop>
              <div className="flex items-center gap-2 border-b border-line px-3.5">
                <Search className="size-4 text-slate" />
                <Command.Input autoFocus placeholder="Search documents, pages and actions…" className="h-12 flex-1 bg-transparent text-[14px] outline-none placeholder:text-slate-400" />
                <span className="kbd">Esc</span>
              </div>
              <Command.List className="scroll-thin max-h-[360px] overflow-y-auto p-1.5">
                <Command.Empty className="px-3 py-8 text-center text-[13px] text-slate">No results.</Command.Empty>
                <Command.Group heading="Create" className="[&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-slate">
                  <Command.Item className={item} onSelect={() => run(onNewTranscript)}>
                    <ScrollText /> New transcript
                  </Command.Item>
                  <Command.Item className={item} onSelect={() => run(onNewResume)}>
                    <FilePlus2 /> New résumé
                  </Command.Item>
                </Command.Group>
                {ws.transcripts.length + ws.resumes.length > 0 ? (
                  <Command.Group heading="Documents" className="[&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-slate">
                    {ws.transcripts.map((t) => (
                      <Command.Item key={t.id} value={`transcript ${t.title} ${t.id}`} className={item} onSelect={() => run(() => router.push(`/app/transcripts/${t.id}`))}>
                        <ScrollText /> {t.title}
                        <span className="ml-auto text-[11px] text-slate">Transcript</span>
                      </Command.Item>
                    ))}
                    {ws.resumes.map((r) => (
                      <Command.Item key={r.id} value={`resume ${r.title} ${r.id}`} className={item} onSelect={() => run(() => router.push(`/app/resumes/${r.id}`))}>
                        <FilePlus2 /> {r.title}
                        <span className="ml-auto text-[11px] text-slate">Résumé</span>
                      </Command.Item>
                    ))}
                  </Command.Group>
                ) : null}
                <Command.Group heading="Go to" className="[&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-slate">
                  {APP_NAV.map((n) => (
                    <Command.Item key={n.href} className={item} onSelect={() => run(() => router.push(n.href))}>
                      <n.icon /> {n.label}
                      {n.shortcut ? <span className="ml-auto text-[11px] text-slate-400">{n.shortcut}</span> : null}
                    </Command.Item>
                  ))}
                  <Command.Item className={item} onSelect={() => run(onHelp)}>
                    <Keyboard /> Keyboard shortcuts
                    <span className="ml-auto text-[11px] text-slate-400">?</span>
                  </Command.Item>
                </Command.Group>
              </Command.List>
            </Command>
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>
  );
}

const SHORTCUTS: [string, string][] = [
  ["⌘ K / Ctrl K", "Open command palette"],
  ["⌘ \\", "Collapse or expand sidebar"],
  ["⌘ Z", "Undo (in editors)"],
  ["⌘ ⇧ Z", "Redo (in editors)"],
  ["⌘ S", "Save now and create a version"],
  ["⌘ P", "Export PDF (in editors)"],
  ["G then O / T / R", "Go to Overview, Transcripts, Résumés"],
  ["G then G / A / H", "Go to Records, Activities, Achievements"],
  ["G then I / S", "Go to Assistant, Settings"],
  ["?", "Show this list"],
];

function ShortcutsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onClose={onClose} title="Keyboard shortcuts" size="sm">
      <dl className="divide-y divide-line">
        {SHORTCUTS.map(([k, v]) => (
          <div key={k} className="flex items-center justify-between py-2 text-[13px]">
            <dt className="text-ink/80">{v}</dt>
            <dd className="font-mono text-xs text-slate">{k}</dd>
          </div>
        ))}
      </dl>
    </Dialog>
  );
}
