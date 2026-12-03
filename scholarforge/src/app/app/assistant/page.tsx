"use client";
import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, CircleHelp, FileText, Loader2, PenLine, Plus, ShieldCheck, Sparkles } from "lucide-react";
import type { AchievementCategory } from "@/types";
import { ACHIEVEMENT_CATEGORIES } from "@/types";
import { useWorkspace } from "@/lib/data/workspace-context";
import { AiError, callAi } from "@/lib/ai/client";
import type { DiscoverResult } from "@/lib/ai/schema";
import { PageContainer, PageHeader, Panel, SectionTitle } from "@/components/app/page";
import { TopbarSlot } from "@/components/app/shell";
import { AchievementDialog } from "@/components/app/achievements/achievement-dialog";
import { AiSetupNotice, AiSuggestDialog, useAiStatus } from "@/components/editors/resume/ai-suggest";
import { Button } from "@/components/ui/button";
import { Select, Textarea } from "@/components/ui/form";
import { useToast } from "@/components/ui/overlay";
import { cn } from "@/lib/utils";

/** Built-in prompts that work without the AI service. */
const QUESTION_BANK: DiscoverResult["questions"] = [
  { question: "Have you held a role in a club or team, even an informal one like organizing practice or running social media?", category: "leadership" },
  { question: "Have you worked for pay, including babysitting, tutoring, lawn care, or helping at a family business?", category: "employment" },
  { question: "Do you regularly care for siblings or relatives, or help run your household?", category: "activity" },
  { question: "Have you volunteered through a place of worship, school, or community group, even once a year?", category: "volunteer" },
  { question: "Have you built something on your own: an app, a website, a video series, a piece of furniture, a business?", category: "project" },
  { question: "Did you attend a summer program, camp, or course outside school?", category: "activity" },
  { question: "Have you entered a competition, science fair, recital, or tournament? How did it go?", category: "competition" },
  { question: "Have you earned a certificate, such as CPR, a language exam, or a software credential?", category: "certification" },
  { question: "Do you speak, read, or write a language other than English?", category: "language" },
  { question: "Have you been recognized by a teacher, coach, or organization, such as student of the month or an honor roll?", category: "award" },
];

export default function AssistantPage() {
  const { ws, upsertAchievement } = useWorkspace();
  const toast = useToast();
  const configured = useAiStatus();
  const [questions, setQuestions] = useState(QUESTION_BANK);
  const [answered, setAnswered] = useState<Set<string>>(new Set());
  const [focus, setFocus] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState<AchievementCategory | null>(null);
  const [activeQ, setActiveQ] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [polishing, setPolishing] = useState(false);

  const generate = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await callAi({ action: "discover", focus: focus || undefined, known: ws.achievements.map((a) => a.title).slice(0, 60) });
      setQuestions(res.questions);
      setAnswered(new Set());
    } catch (e) {
      setError(e instanceof AiError ? e.message : "The assistant is unavailable.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <TopbarSlot>
        <span className="text-[13px] font-medium text-ink">AI Assistant</span>
      </TopbarSlot>
      <PageContainer>
        <PageHeader title="AI Assistant" description="Find experiences worth listing and sharpen how you describe them. The assistant edits wording; it never adds accomplishments." />

        <div className="grid gap-8 lg:grid-cols-[1.5fr_1fr]">
          <section>
            <SectionTitle
              action={
                configured ? (
                  <div className="flex items-center gap-2">
                    <Select aria-label="Focus" value={focus} onChange={(e) => setFocus(e.target.value)} className="h-8 w-44">
                      <option value="">Any area</option>
                      <option value="work and earning money">Work</option>
                      <option value="service and volunteering">Service</option>
                      <option value="leadership and responsibility">Leadership</option>
                      <option value="independent projects and creative work">Projects</option>
                      <option value="academics and competitions">Academics</option>
                    </Select>
                    <Button size="xs" variant="secondary" onClick={generate} disabled={loading}>
                      {loading ? <Loader2 className="animate-spin" /> : <Sparkles className="text-brand" />} New questions
                    </Button>
                  </div>
                ) : null
              }
            >
              Discovery questions
            </SectionTitle>
            {error ? (
              <p className="mb-3 rounded-lg bg-red-50 px-3 py-2.5 text-[13px] text-red-700" role="alert">
                {error}
              </p>
            ) : null}
            <Panel className="divide-y divide-line">
              {questions.map((q) => {
                const done = answered.has(q.question);
                return (
                  <div key={q.question} className={cn("flex items-start gap-3 px-4 py-3.5", done && "bg-mist/50")}>
                    <CircleHelp className={cn("mt-0.5 size-4 shrink-0", done ? "text-emerald-600" : "text-brand")} />
                    <div className="min-w-0 flex-1">
                      <p className={cn("text-[13.5px]", done ? "text-slate" : "text-ink")}>{q.question}</p>
                      <p className="mt-0.5 text-[11.5px] text-slate">{ACHIEVEMENT_CATEGORIES.find((c) => c.value === q.category)?.label}</p>
                    </div>
                    {done ? (
                      <span className="inline-flex items-center gap-1 text-xs text-emerald-700">
                        <Check className="size-3.5" /> Added
                      </span>
                    ) : (
                      <div className="flex shrink-0 gap-1">
                        <Button
                          size="xs"
                          variant="secondary"
                          onClick={() => {
                            setActiveQ(q.question);
                            setAdding(q.category);
                          }}
                        >
                          <Plus /> Yes, add it
                        </Button>
                        <Button size="xs" variant="ghost" onClick={() => setAnswered((s) => new Set(s).add(q.question))}>
                          Skip
                        </Button>
                      </div>
                    )}
                  </div>
                );
              })}
            </Panel>
            <p className="mt-2 text-xs text-slate">
              {configured ? "Generated questions see only the titles of entries you already listed, never your name or contact details." : "These built-in questions work without an AI service."}
            </p>
          </section>

          <aside className="space-y-8">
            {configured === false ? <AiSetupNotice /> : null}
            <section>
              <SectionTitle>Polish a description</SectionTitle>
              <Panel className="p-4">
                <Textarea aria-label="Text to polish" rows={5} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Paste a bullet point or short description you wrote." />
                <Button className="mt-3" size="sm" variant="dark" disabled={draft.trim().length < 2} onClick={() => setPolishing(true)}>
                  <PenLine /> Get suggestions
                </Button>
              </Panel>
            </section>
            <section>
              <SectionTitle>Review a résumé</SectionTitle>
              <Panel className="divide-y divide-line">
                {ws.resumes.length ? (
                  ws.resumes.slice(0, 5).map((r) => (
                    <Link key={r.id} href={`/app/resumes/${r.id}`} className="group flex items-center gap-3 px-4 py-2.5 text-[13px] hover:bg-mist/60">
                      <FileText className="size-4 text-slate" />
                      <span className="flex-1 truncate text-ink">{r.title}</span>
                      <ArrowRight className="size-3.5 text-slate opacity-0 group-hover:opacity-100" />
                    </Link>
                  ))
                ) : (
                  <p className="px-4 py-5 text-center text-[13px] text-slate">Create a résumé to review its structure.</p>
                )}
              </Panel>
              <p className="mt-2 text-xs text-slate">Open a résumé and use the Review tab, or the sparkle button beside any bullet.</p>
            </section>
            <section className="rounded-lg border border-line bg-white p-4 text-xs text-slate">
              <p className="flex items-center gap-2 text-[13px] font-medium text-ink">
                <ShieldCheck className="size-4 text-emerald-600" /> How your data is used
              </p>
              <ul className="mt-2 list-disc space-y-1 pl-4">
                <li>Requests go through ScholarForge&apos;s server; your browser never holds an AI key.</li>
                <li>Only the text you ask about is sent. Names, contact details, grades and school information are not.</li>
                <li>Every change is a suggestion you accept or reject.</li>
              </ul>
            </section>
          </aside>
        </div>
      </PageContainer>
      <AchievementDialog
        open={adding !== null}
        onClose={() => setAdding(null)}
        defaultCategory={adding ?? "activity"}
        onSave={(a) => {
          upsertAchievement(a);
          if (activeQ) setAnswered((s) => new Set(s).add(activeQ));
          toast({ kind: "success", title: "Added to your profile", description: a.title });
        }}
      />
      <AiSuggestDialog open={polishing} onClose={() => setPolishing(false)} text={draft} onAccept={setDraft} />
    </>
  );
}
