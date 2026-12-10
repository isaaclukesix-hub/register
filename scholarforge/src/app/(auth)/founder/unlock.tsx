"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";

export function FounderUnlock() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/founder", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ code }) });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error ?? "Couldn't unlock founder mode.");
      router.push("/app/founder");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't unlock founder mode.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <h1 className="text-[22px] font-semibold tracking-[-0.015em] text-navy">Founder testing</h1>
      <p className="mt-1.5 text-[13.5px] leading-relaxed text-slate">
        Unlocks every feature without payment, match feedback and the scholarship curation tool on this browser. The code is set with <code className="rounded bg-mist px-1 text-[12px]">FOUNDER_ACCESS_CODE</code> on the server.
      </p>
      <form onSubmit={submit} className="mt-6 space-y-4">
        <Field label="Access code" error={error ?? undefined}>
          {(id) => <Input id={id} type="password" autoComplete="off" value={code} onChange={(e) => setCode(e.target.value)} required />}
        </Field>
        <Button type="submit" variant="dark" className="w-full" disabled={busy || !code}>{busy ? "Checking…" : "Unlock"}</Button>
      </form>
    </div>
  );
}
