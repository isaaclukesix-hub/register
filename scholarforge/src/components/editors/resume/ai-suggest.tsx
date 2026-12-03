"use client";
import { useCallback, useEffect, useState } from "react";
import { Check, CircleHelp, KeyRound, Loader2, RefreshCw, Sparkles, X } from "lucide-react";
import { TEXT_ACTIONS, type TextAction, type TextResult } from "@/lib/ai/schema";
import { AiError, aiStatus, callAi } from "@/lib/ai/client";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/overlay";
import { cn } from "@/lib/utils";

let statusCache: Promise<{ configured: boolean }> | null = null;
export function useAiStatus() {
  const [configured, setConfigured] = useState<boolean | null>(null);
  useEffect(() => {
    statusCache ??= aiStatus();
    let live = true;
    statusCache.then((s) => live && setConfigured(s.configured));
    return () => {
      live = false;
    };
  }, []);
  return configured;
}

export function AiSetupNotice({ compact }: { compact?: boolean }) {
  return (
    <div className={cn("rounded-lg border border-amber-200 bg-amber-50/70 text-amber-900", compact ? "p-3 text-xs" : "p-4 text-[13px]")}>
      <p className="flex items-center gap-2 font-medium">
        <KeyRound className="size-4" /> AI assistant not configured
      </p>
      <p className="mt-1 text-amber-900/80">
        The assistant runs on the server and needs an <code className="rounded bg-white/70 px-1">ANTHROPIC_API_KEY</code> environment variable. Everything else in ScholarForge works without it, including the rule-based Review checks.
      </p>
    </div>
  );
}

/**
 * Asks the server for alternative wordings of one piece of text. Every
 * suggestion must be explicitly accepted; nothing is changed automatically.
 */
export function AiSuggestDialog({
  open,
  onClose,
  text,
  context,
  onAccept,
  initialAction = "improve",
}: {
  open: boolean;
  onClose: () => void;
  text: string;
  context?: string;
  onAccept: (text: string) => void;
  initialAction?: TextAction;
}) {
  const configured = useAiStatus();
  const [action, setAction] = useState<TextAction>(initialAction);
  const [result, setResult] = useState<TextResult | null>(null);
  const [rejected, setRejected] = useState<Set<number>>(new Set());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = useCallback(
    async (a: TextAction) => {
      setAction(a);
      setLoading(true);
      setError(null);
      setRejected(new Set());
      try {
        setResult(await callAi({ action: a, text, context }));
      } catch (e) {
        setResult(null);
        setError(e instanceof AiError ? e.message : "The assistant is unavailable.");
      } finally {
        setLoading(false);
      }
    },
    [text, context],
  );

  useEffect(() => {
    if (!open) {
      setResult(null);
      setError(null);
    }
  }, [open]);

  const tooShort = text.trim().length < 2;

  return (
    <Dialog open={open} onClose={onClose} size="lg" title="Writing suggestions" description="Suggestions only use facts already in your text. Review each one before accepting.">
      <div className="space-y-4">
        <div className="rounded-lg border border-line bg-mist/60 px-3 py-2.5 text-[13px] text-ink/85">
          <p className="mb-1 text-[11px] font-medium uppercase tracking-wider text-slate">Original</p>
          {text.trim() || <span className="text-slate">Write something first, then ask for suggestions.</span>}
        </div>
        {configured === false ? (
          <AiSetupNotice compact />
        ) : (
          <>
            <div className="flex flex-wrap gap-1.5">
              {TEXT_ACTIONS.map((a) => (
                <button
                  key={a.value}
                  type="button"
                  title={a.hint}
                  disabled={loading || tooShort}
                  onClick={() => run(a.value)}
                  className={cn(
                    "rounded-full border px-3 py-1 text-xs font-medium transition-colors disabled:opacity-50",
                    action === a.value && (result || loading) ? "border-brand bg-ice text-brand-700" : "border-line text-ink/80 hover:border-slate-300",
                  )}
                >
                  {a.label}
                </button>
              ))}
            </div>
            {loading ? (
              <div className="space-y-2" aria-live="polite">
                <p className="flex items-center gap-2 text-xs text-slate">
                  <Loader2 className="size-3.5 animate-spin" /> Drafting suggestions…
                </p>
                <div className="skeleton h-14 rounded-lg" />
                <div className="skeleton h-14 rounded-lg" />
              </div>
            ) : error ? (
              <p className="rounded-lg bg-red-50 px-3 py-2.5 text-[13px] text-red-700" role="alert">
                {error}
              </p>
            ) : result ? (
              <div className="space-y-2">
                {result.suggestions.map((s, i) =>
                  rejected.has(i) ? null : (
                    <div key={i} className="rounded-lg border border-line p-3">
                      <p className="text-[13.5px] text-ink">{s.text}</p>
                      <p className="mt-1 text-xs text-slate">{s.rationale}</p>
                      <div className="mt-2.5 flex gap-2">
                        <Button
                          size="xs"
                          variant="dark"
                          onClick={() => {
                            onAccept(s.text);
                            onClose();
                          }}
                        >
                          <Check /> Accept
                        </Button>
                        <Button size="xs" variant="ghost" onClick={() => setRejected((r) => new Set(r).add(i))}>
                          <X /> Reject
                        </Button>
                      </div>
                    </div>
                  ),
                )}
                {rejected.size === result.suggestions.length ? <p className="text-xs text-slate">All suggestions rejected. Regenerate or try another action.</p> : null}
                {result.needsInfo.length ? (
                  <div className="rounded-lg bg-ice/60 p-3">
                    <p className="flex items-center gap-1.5 text-xs font-medium text-brand-700">
                      <CircleHelp className="size-3.5" /> To make this stronger, consider adding:
                    </p>
                    <ul className="mt-1.5 list-disc space-y-0.5 pl-5 text-xs text-ink/80">
                      {result.needsInfo.map((q) => (
                        <li key={q}>{q}</li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                <Button size="xs" variant="secondary" onClick={() => run(action)}>
                  <RefreshCw /> Regenerate
                </Button>
              </div>
            ) : (
              <p className="flex items-center gap-2 text-xs text-slate">
                <Sparkles className="size-3.5 text-brand" /> Choose an action. Only this text is sent, never your name or contact details.
              </p>
            )}
          </>
        )}
      </div>
    </Dialog>
  );
}
