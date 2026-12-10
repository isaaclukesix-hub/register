"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { X } from "lucide-react";
import { LogoMark } from "@/components/brand/logo";
import { hasEnoughForResults } from "@/lib/onboarding/engine";
import { track } from "@/lib/analytics/track";
import type { FeedbackLabel } from "@/lib/scholarships/schema";
import { Questionnaire } from "./questionnaire";
import { Searching } from "./searching";
import { Results } from "./results";
import { useDiscovery } from "./use-discovery";

export const FEEDBACK_KEY = "scholarforge.feedback.v1";
type View = "questions" | "search";

export function DiscoverExperience() {
  const d = useDiscovery();
  const router = useRouter();
  const [view, setView] = useState<View>("questions");
  const [founder, setFounder] = useState(false);
  const [feedback, setFeedback] = useState<Record<string, FeedbackLabel[]>>({});

  useEffect(() => {
    fetch("/api/entitlements").then((r) => r.json()).then((e) => setFounder(e.plan === "founder")).catch(() => {});
    try {
      setFeedback(JSON.parse(window.localStorage.getItem(FEEDBACK_KEY) || "{}"));
    } catch {}
  }, []);

  // Privacy-preserving funnel counts (event name and coarse source only).
  useEffect(() => {
    const id = window.setTimeout(() => track("visit"), 1500);
    return () => window.clearTimeout(id);
  }, []);
  const started = d.history.length > 0;
  useEffect(() => {
    if (started) track("questionnaire_start");
  }, [started]);
  const settled = d.search.phase === "done" && !d.search.result.partial ? d.search.result.recommendations.length + (d.search.result.browse?.length ?? 0) : null;
  useEffect(() => {
    if (settled !== null) track(settled > 0 ? "results_shown" : "results_zero");
  }, [settled]);

  // Browser Back from results returns to the questions instead of leaving the page.
  useEffect(() => {
    const onPop = () => setView("questions");
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const finish = () => {
    track("questionnaire_complete");
    window.history.pushState({ view: "search" }, "", "/discover?results=1");
    setView("search");
    window.scrollTo({ top: 0 });
    void d.run(d.profile);
  };
  const edit = () => {
    if (window.location.search.includes("results")) window.history.back();
    else setView("questions");
  };
  const toggleSave = (id: string) => {
    if (!d.saved.includes(id)) track("scholarship_saved");
    d.setSaved(d.saved.includes(id) ? d.saved.filter((x) => x !== id) : [...d.saved, id]);
  };
  const onFeedback = (id: string, l: FeedbackLabel) => {
    if (!(feedback[id] ?? []).includes(l)) track(`feedback_${l}`);
    setFeedback((f) => {
      const cur = f[id] ?? [];
      const next = { ...f, [id]: cur.includes(l) ? cur.filter((x) => x !== l) : [...cur, l] };
      window.localStorage.setItem(FEEDBACK_KEY, JSON.stringify(next));
      return next;
    });
  };
  const plan = (id: string) => {
    if (d.search.phase !== "done") return;
    d.handoff([...d.search.result.recommendations, ...(d.search.result.browse ?? [])], id);
    router.push(`/app/scholarships?plan=${encodeURIComponent(id)}`);
  };

  return (
    <div className="min-h-dvh bg-[#f7f9fc]">
      <div aria-hidden className="pointer-events-none fixed inset-x-0 top-0 h-[420px] bg-[radial-gradient(60%_100%_at_50%_0%,rgb(147_197_253/0.28),transparent_70%)]" />
      <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-line/60 bg-[#f7f9fc]/80 px-4 backdrop-blur-md sm:px-6">
        <Link href="/" className="flex items-center gap-2" aria-label="ScholarForge home">
          <LogoMark size={24} />
          <span className="hidden text-[14px] font-semibold tracking-tight text-navy sm:inline">ScholarForge</span>
        </Link>
        <label className="ml-auto flex cursor-pointer items-center gap-2 text-[12.5px] text-slate" title="Off by default. When on, your answers are kept in this browser only.">
          <input type="checkbox" className="size-3.5 accent-[var(--color-brand)]" checked={d.saveLocally} onChange={(e) => d.toggleLocal(e.target.checked)} />
          Save on this device
        </label>
        {founder ? <a href="/app/founder" className="rounded-md bg-navy px-2 py-0.5 text-[11px] font-medium text-white hover:bg-ink">Founder</a> : null}
        <Link href="/" aria-label="Leave" className="rounded-lg p-2 text-slate hover:bg-white hover:text-ink"><X className="size-4" /></Link>
      </header>

      <main className="relative">
        {view === "questions" ? (
          <Questionnaire profile={d.profile} setProfile={d.setProfile} history={d.history} setHistory={d.setHistory} onFinish={finish} />
        ) : d.search.phase === "done" ? (
          <Results
            recs={d.search.result.recommendations}
            browse={d.search.result.browse}
            research={d.search.research}
            partial={d.search.result.partial}
            onCancelResearch={d.cancel}
            onRetryResearch={() => d.run(d.profile)}
            onDeepResearch={() => d.run(d.profile, "deep")}
            excluded={d.search.result.excluded}
            sourcesFailed={d.search.result.sourcesFailed}
            totalRecords={d.search.result.totalRecords}
            saved={d.saved}
            toggleSave={toggleSave}
            onPlan={plan}
            onEdit={edit}
            founder={founder}
            feedback={feedback}
            onFeedback={onFeedback}
          />
        ) : (
          <Searching state={d.search} onCancel={d.cancel} onRetry={() => d.run(d.profile)} onBack={edit} />
        )}
        {view === "questions" && !hasEnoughForResults(d.profile) && d.history.length === 0 ? (
          <p className="pointer-events-none fixed bottom-24 left-0 right-0 text-center text-[12px] text-slate">No account needed. Your answers stay in this tab unless you choose to save them.</p>
        ) : null}
      </main>
    </div>
  );
}
