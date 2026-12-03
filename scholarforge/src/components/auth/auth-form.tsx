"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { HardDrive, Loader2 } from "lucide-react";
import { getBrowserSupabase } from "@/lib/supabase/client";
import { isGoogleAuthEnabled, isSupabaseConfigured } from "@/lib/supabase/config";
import { Button, ButtonLink } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";

type Mode = "sign-in" | "sign-up" | "reset" | "update";

const COPY: Record<Mode, { title: string; subtitle: string; cta: string }> = {
  "sign-in": { title: "Welcome back", subtitle: "Sign in to continue building your record.", cta: "Sign in" },
  "sign-up": { title: "Create your account", subtitle: "Free to start. Your documents stay private to you.", cta: "Create account" },
  reset: { title: "Reset your password", subtitle: "We'll email you a link to choose a new one.", cta: "Send reset link" },
  update: { title: "Choose a new password", subtitle: "Use at least 8 characters.", cta: "Update password" },
};

function safeNext(v: string | null) {
  return v && v.startsWith("/app") && !v.startsWith("//") ? v : "/app";
}

export function LocalModeNotice() {
  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-line bg-mist/60 p-5">
        <p className="flex items-center gap-2 text-[14px] font-medium text-ink">
          <HardDrive className="size-4 text-brand" /> Accounts aren&apos;t enabled here yet
        </p>
        <p className="mt-2 text-[13px] leading-relaxed text-slate">
          This deployment runs in local workspace mode: everything you create is saved privately in this browser, with no sign-up needed. Accounts and cloud sync turn on when the site owner connects Supabase.
        </p>
      </div>
      <ButtonLink href="/app" variant="dark" size="lg" className="w-full">
        Open local workspace
      </ButtonLink>
    </div>
  );
}

export function AuthForm({ mode }: { mode: Mode }) {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(params.get("error") ? "That link is invalid or has expired. Try again." : null);
  const [notice, setNotice] = useState<string | null>(null);
  const c = COPY[mode];

  if (!isSupabaseConfigured)
    return (
      <>
        <h1 className="font-display text-[40px] leading-tight tracking-tight text-navy">{c.title}</h1>
        <div className="mt-8">
          <LocalModeNotice />
        </div>
      </>
    );

  const origin = typeof window !== "undefined" ? window.location.origin : "";

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const sb = getBrowserSupabase()!;
    setError(null);
    setNotice(null);
    if (mode !== "update" && !/^\S+@\S+\.\S+$/.test(email)) return setError("Enter a valid email address.");
    if ((mode === "sign-up" || mode === "update") && password.length < 8) return setError("Use at least 8 characters for your password.");
    setBusy(true);
    try {
      if (mode === "sign-in") {
        const { error } = await sb.auth.signInWithPassword({ email, password });
        if (error) throw error;
        router.push(next);
        router.refresh();
      } else if (mode === "sign-up") {
        const { data, error } = await sb.auth.signUp({ email, password, options: { emailRedirectTo: `${origin}/auth/callback?next=/app` } });
        if (error) throw error;
        if (data.session) {
          router.push("/app");
          router.refresh();
        } else setNotice("Check your email to confirm your address, then sign in.");
      } else if (mode === "reset") {
        const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: `${origin}/auth/callback?next=/update-password` });
        if (error) throw error;
        setNotice("If an account exists for that email, a reset link is on its way.");
      } else {
        const { error } = await sb.auth.updateUser({ password });
        if (error) throw error;
        router.push("/app");
        router.refresh();
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Something went wrong.";
      setError(/invalid login/i.test(msg) ? "Email or password is incorrect." : msg);
    } finally {
      setBusy(false);
    }
  };

  const google = async () => {
    const sb = getBrowserSupabase()!;
    const { error } = await sb.auth.signInWithOAuth({ provider: "google", options: { redirectTo: `${origin}/auth/callback?next=${encodeURIComponent(next)}` } });
    if (error) setError(error.message);
  };

  return (
    <>
      <h1 className="font-display text-[40px] leading-tight tracking-tight text-navy">{c.title}</h1>
      <p className="mt-2 text-[14px] text-slate">{c.subtitle}</p>

      {isGoogleAuthEnabled && (mode === "sign-in" || mode === "sign-up") ? (
        <>
          <Button variant="secondary" size="lg" className="mt-8 w-full" onClick={google}>
            <svg viewBox="0 0 24 24" className="size-4" aria-hidden>
              <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.5a5.6 5.6 0 0 1-2.4 3.7v3h3.9c2.3-2.1 3.5-5.2 3.5-8.8z" />
              <path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1A12 12 0 0 0 12 24z" />
              <path fill="#FBBC05" d="M5.3 14.3a7.2 7.2 0 0 1 0-4.6V6.6H1.3a12 12 0 0 0 0 10.8l4-3.1z" />
              <path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.3 6.6l4 3.1c.9-2.9 3.6-4.9 6.7-4.9z" />
            </svg>
            Continue with Google
          </Button>
          <div className="my-6 flex items-center gap-3 text-xs text-slate">
            <span className="h-px flex-1 bg-line" /> or <span className="h-px flex-1 bg-line" />
          </div>
        </>
      ) : (
        <div className="mt-8" />
      )}

      <form onSubmit={submit} className="space-y-4" noValidate>
        {mode !== "update" ? (
          <Field label="Email">{(id) => <Input id={id} type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />}</Field>
        ) : null}
        {mode !== "reset" ? (
          <Field label={mode === "update" ? "New password" : "Password"}>
            {(id) => (
              <Input id={id} type="password" autoComplete={mode === "sign-in" ? "current-password" : "new-password"} value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} />
            )}
          </Field>
        ) : null}
        {mode === "sign-in" ? (
          <div className="-mt-1 text-right">
            <Link href="/reset-password" className="text-xs text-slate hover:text-ink">
              Forgot password?
            </Link>
          </div>
        ) : null}
        {error ? (
          <p className="rounded-lg bg-red-50 px-3 py-2 text-[13px] text-red-700" role="alert">
            {error}
          </p>
        ) : null}
        {notice ? (
          <p className="rounded-lg bg-emerald-50 px-3 py-2 text-[13px] text-emerald-800" role="status">
            {notice}
          </p>
        ) : null}
        <Button type="submit" variant="dark" size="lg" className="w-full" disabled={busy}>
          {busy ? <Loader2 className="animate-spin" /> : null} {c.cta}
        </Button>
      </form>

      <p className="mt-6 text-center text-[13px] text-slate">
        {mode === "sign-in" ? (
          <>
            New to ScholarForge?{" "}
            <Link href="/sign-up" className="font-medium text-brand hover:underline">
              Create an account
            </Link>
          </>
        ) : mode === "sign-up" ? (
          <>
            Already have an account?{" "}
            <Link href="/sign-in" className="font-medium text-brand hover:underline">
              Sign in
            </Link>
          </>
        ) : (
          <Link href="/sign-in" className="font-medium text-brand hover:underline">
            Back to sign in
          </Link>
        )}
      </p>
      {mode === "sign-up" ? (
        <p className="mt-4 text-center text-xs leading-relaxed text-slate">
          By creating an account you agree to the <Link href="/terms" className="underline">Terms</Link> and <Link href="/privacy" className="underline">Privacy Policy</Link>. Students under 13 need a parent or guardian to create the account.
        </p>
      ) : null}
    </>
  );
}
