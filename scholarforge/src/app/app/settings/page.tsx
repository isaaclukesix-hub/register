"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { CircleCheck, CircleDashed, Download, HardDrive, Cloud, Trash2, Upload } from "lucide-react";
import type { Workspace } from "@/types";
import { SCHOOL_TYPES } from "@/types";
import { useWorkspace } from "@/lib/data/workspace-context";
import { migrateWorkspace } from "@/lib/data/store";
import { getBrowserSupabase } from "@/lib/supabase/client";
import { aiStatus } from "@/lib/ai/client";
import { PageContainer, PageHeader, Panel } from "@/components/app/page";
import { TopbarSlot } from "@/components/app/shell";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/form";
import { Dialog, useToast } from "@/components/ui/overlay";

function Row({ title, description, children }: { title: string; description?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="grid gap-4 px-5 py-5 md:grid-cols-[240px_1fr]">
      <div>
        <h2 className="text-[13.5px] font-medium text-ink">{title}</h2>
        {description ? <p className="mt-1 text-xs text-slate">{description}</p> : null}
      </div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

function Status({ ok, label, detail }: { ok: boolean | null; label: string; detail: string }) {
  return (
    <div className="flex items-start gap-2.5 py-1.5">
      {ok ? <CircleCheck className="mt-0.5 size-4 text-emerald-600" /> : <CircleDashed className="mt-0.5 size-4 text-slate-400" />}
      <div>
        <p className="text-[13px] text-ink">
          {label} <span className="text-slate">· {ok === null ? "Checking…" : ok ? "Ready" : "Not configured"}</span>
        </p>
        <p className="text-xs text-slate">{detail}</p>
      </div>
    </div>
  );
}

export default function SettingsPage() {
  const router = useRouter();
  const toast = useToast();
  const { ws, mode, email, updateProfile, importWorkspace, wipe, flush } = useWorkspace();
  const p = ws.profile;
  const [ai, setAi] = useState<boolean | null>(null);
  const [pdf, setPdf] = useState<boolean | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    aiStatus().then((s) => setAi(s.configured));
    fetch("/api/pdf", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setPdf(Boolean(d.available)))
      .catch(() => setPdf(false));
  }, []);

  const exportData = async () => {
    await flush();
    const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), app: "ScholarForge", workspace: ws }, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `ScholarForge_Export_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  const importData = async (file: File) => {
    try {
      if (file.size > 10_000_000) throw new Error("File is too large.");
      const parsed = JSON.parse(await file.text());
      const raw = parsed?.workspace ?? parsed;
      if (!raw || typeof raw !== "object" || !Array.isArray(raw.transcripts) || !Array.isArray(raw.resumes)) throw new Error("This isn't a ScholarForge export.");
      const incoming: Workspace = migrateWorkspace(raw);
      const has = (list: { id: string }[], id: string) => list.some((x) => x.id === id);
      const fresh: Workspace = {
        ...incoming,
        transcripts: incoming.transcripts.filter((x) => !has(ws.transcripts, x.id)),
        resumes: incoming.resumes.filter((x) => !has(ws.resumes, x.id)),
        achievements: (incoming.achievements ?? []).filter((x) => !has(ws.achievements, x.id)),
        goals: (incoming.goals ?? []).filter((x) => !has(ws.goals, x.id)),
        versions: [],
        activity: [],
      };
      const n = fresh.transcripts.length + fresh.resumes.length + fresh.achievements.length;
      importWorkspace(fresh);
      toast({ kind: "success", title: n ? `Imported ${n} item${n === 1 ? "" : "s"}` : "Nothing new to import", description: n ? undefined : "Everything in that file is already in your workspace." });
    } catch (e) {
      toast({ kind: "error", title: "Import failed", description: e instanceof Error ? e.message : "The file couldn't be read." });
    }
  };

  const deleteAll = async () => {
    setBusy(true);
    try {
      await wipe();
      if (mode === "cloud") {
        await getBrowserSupabase()?.auth.signOut();
        router.push("/");
      } else {
        router.push("/app");
      }
      router.refresh();
      toast({ kind: "success", title: mode === "cloud" ? "Account deleted" : "Workspace cleared" });
    } catch (e) {
      toast({ kind: "error", title: "Couldn't delete", description: e instanceof Error ? e.message : undefined });
    } finally {
      setBusy(false);
      setDeleting(false);
    }
  };

  const confirmWord = mode === "cloud" ? "DELETE" : "CLEAR";

  return (
    <>
      <TopbarSlot>
        <span className="text-[13px] font-medium text-ink">Settings</span>
      </TopbarSlot>
      <PageContainer>
        <PageHeader title="Settings" description="Your profile, your data, and how this workspace is set up." />
        <Panel className="divide-y divide-line">
          <Row title="Profile" description="Used to pre-fill new transcripts and résumés. Changing it doesn't alter existing documents.">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Full name">{(id) => <Input id={id} value={p.fullName} onChange={(e) => updateProfile({ fullName: e.target.value })} />}</Field>
              <Field label="Preferred name" optional>
                {(id) => <Input id={id} value={p.preferredName ?? ""} onChange={(e) => updateProfile({ preferredName: e.target.value || undefined })} />}
              </Field>
              <Field label="Email for documents" optional>
                {(id) => <Input id={id} type="email" value={p.email ?? ""} onChange={(e) => updateProfile({ email: e.target.value || undefined })} />}
              </Field>
              <Field label="Graduation year" optional>
                {(id) => <Input id={id} inputMode="numeric" maxLength={4} value={p.graduationYear ?? ""} onChange={(e) => updateProfile({ graduationYear: e.target.value.replace(/\D/g, "") || undefined })} />}
              </Field>
              <Field label="School" optional>
                {(id) => <Input id={id} value={p.schoolName ?? ""} onChange={(e) => updateProfile({ schoolName: e.target.value || undefined })} />}
              </Field>
              <Field label="School type" optional>
                {(id) => (
                  <Select id={id} value={p.schoolType ?? ""} onChange={(e) => updateProfile({ schoolType: (e.target.value || undefined) as typeof p.schoolType })}>
                    <option value="">Not set</option>
                    {SCHOOL_TYPES.map((s) => (
                      <option key={s.value} value={s.value}>
                        {s.label}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
            </div>
          </Row>

          <Row title="Account and storage">
            {mode === "cloud" ? (
              <div className="space-y-2 text-[13px]">
                <p className="flex items-center gap-2 text-ink">
                  <Cloud className="size-4 text-brand" /> Signed in as {email}
                </p>
                <p className="text-xs text-slate">Your documents are stored in your account and are private to you. Changes save automatically.</p>
                <Link href="/update-password" className="inline-block text-xs font-medium text-brand hover:underline">
                  Change password
                </Link>
              </div>
            ) : (
              <div className="space-y-2 text-[13px]">
                <p className="flex items-center gap-2 text-ink">
                  <HardDrive className="size-4 text-brand" /> Local workspace
                </p>
                <p className="text-xs text-slate">
                  Everything is saved in this browser only. Clearing site data removes it, and it won&apos;t appear on other devices. Export regularly to keep a backup. Accounts and cloud sync become available when the site owner connects Supabase.
                </p>
              </div>
            )}
          </Row>

          <Row title="Services" description="Optional server features. Everything else works without them.">
            <Status ok={ai} label="AI writing assistant" detail="Requires ANTHROPIC_API_KEY on the server." />
            <Status ok={pdf} label="Server PDF export" detail="Requires Chromium on the server. Without it, Export uses your browser's print dialog." />
          </Row>

          <Row title="Your data" description="Download everything as JSON, or restore from an earlier export. Restoring adds items and never overwrites.">
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" size="sm" onClick={exportData}>
                <Download /> Export all data
              </Button>
              <Button variant="secondary" size="sm" onClick={() => fileRef.current?.click()}>
                <Upload /> Restore from export
              </Button>
              <input
                ref={fileRef}
                type="file"
                accept="application/json,.json"
                className="sr-only"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) importData(f);
                  e.target.value = "";
                }}
              />
            </div>
          </Row>

          <Row title={mode === "cloud" ? "Delete account" : "Clear workspace"} description={mode === "cloud" ? "Permanently deletes your account and every document, version and record. This can't be undone." : "Permanently removes every document from this browser."}>
            <Button variant="danger" size="sm" onClick={() => setDeleting(true)}>
              <Trash2 /> {mode === "cloud" ? "Delete account" : "Clear workspace"}
            </Button>
          </Row>
        </Panel>
      </PageContainer>

      <Dialog
        open={deleting}
        onClose={() => {
          setDeleting(false);
          setConfirmText("");
        }}
        size="sm"
        title={mode === "cloud" ? "Delete your account?" : "Clear this workspace?"}
        description={`This permanently removes ${ws.transcripts.length} transcript(s), ${ws.resumes.length} résumé(s) and ${ws.achievements.length} profile entries. Export first if you want a copy.`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeleting(false)}>
              Cancel
            </Button>
            <Button variant="danger" disabled={confirmText !== confirmWord || busy} onClick={deleteAll}>
              {mode === "cloud" ? "Delete account" : "Clear workspace"}
            </Button>
          </>
        }
      >
        <Field label={`Type ${confirmWord} to confirm`}>{(id) => <Input id={id} data-autofocus value={confirmText} onChange={(e) => setConfirmText(e.target.value)} autoComplete="off" />}</Field>
      </Dialog>
    </>
  );
}
