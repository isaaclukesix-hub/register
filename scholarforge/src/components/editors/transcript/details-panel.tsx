"use client";
import type { Transcript, TranscriptSchool, TranscriptStudent } from "@/types";
import { ISSUERS, SCHOOL_TYPES } from "@/types";
import { Field, Input, Segmented, Select, Switch } from "@/components/ui/form";
import { Lock } from "lucide-react";

type Apply = (fn: (t: Transcript) => Transcript, key?: string) => void;

function Group({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section>
      <h3 className="text-[13px] font-semibold text-ink">{title}</h3>
      {hint ? <p className="mt-0.5 text-xs text-slate">{hint}</p> : null}
      <div className="mt-4 grid gap-4 sm:grid-cols-2">{children}</div>
    </section>
  );
}

export function DetailsPanel({ t, apply }: { t: Transcript; apply: Apply }) {
  const st = (patch: Partial<TranscriptStudent>, k: string) => apply((x) => ({ ...x, student: { ...x.student, ...patch } }), `student:${k}`);
  const sc = (patch: Partial<TranscriptSchool>, k: string) => apply((x) => ({ ...x, school: { ...x.school, ...patch } }), `school:${k}`);
  const vis = (k: keyof Transcript["visibility"], v: boolean) => apply((x) => ({ ...x, visibility: { ...x.visibility, [k]: v } }));

  return (
    <div className="space-y-10 px-4 py-6 sm:px-6">
      <section>
        <h3 className="text-[13px] font-semibold text-ink">Document status</h3>
        <p className="mt-0.5 text-xs text-slate">Be clear about who prepared this record. The statement prints in the transcript footer.</p>
        <div className="mt-4 flex flex-wrap items-center gap-4">
          <Segmented
            ariaLabel="Draft or final"
            value={t.status}
            onChange={(v) => apply((x) => ({ ...x, status: v }))}
            options={[
              { value: "draft", label: "Draft" },
              { value: "final", label: "Final" },
            ]}
          />
          <Select aria-label="Issued by" value={t.issuer} onChange={(e) => apply((x) => ({ ...x, issuer: e.target.value as Transcript["issuer"] }))} className="w-72">
            {ISSUERS.map((i) => (
              <option key={i.value} value={i.value}>
                {i.label}
              </option>
            ))}
          </Select>
        </div>
        <p className="mt-2 text-xs text-slate">{ISSUERS.find((i) => i.value === t.issuer)?.footnote}</p>
      </section>

      <Group title="Student">
        <Field label="Full legal name" className="sm:col-span-2">
          {(id) => <Input id={id} value={t.student.fullName} onChange={(e) => st({ fullName: e.target.value }, "name")} autoComplete="off" />}
        </Field>
        <Field label="Graduation year">
          {(id) => <Input id={id} value={t.student.graduationYear} inputMode="numeric" maxLength={4} onChange={(e) => st({ graduationYear: e.target.value.replace(/\D/g, "") }, "gy")} placeholder="2027" />}
        </Field>
        <Field label="Student ID" optional>
          {(id) => <Input id={id} value={t.student.studentId ?? ""} onChange={(e) => st({ studentId: e.target.value || undefined }, "sid")} />}
        </Field>
      </Group>

      <section className="rounded-lg border border-line bg-mist/50 p-4">
        <p className="flex items-center gap-2 text-[13px] font-medium text-ink">
          <Lock className="size-3.5 text-slate" /> Sensitive details
        </p>
        <p className="mt-1 text-xs text-slate">Optional, and hidden on the document unless you turn them on. Only include what the recipient asks for.</p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field label="Date of birth" optional>
            {(id) => <Input id={id} type="date" value={t.student.dateOfBirth ?? ""} onChange={(e) => st({ dateOfBirth: e.target.value || undefined }, "dob")} />}
          </Field>
          <Field label="Home address" optional>
            {(id) => <Input id={id} value={t.student.address ?? ""} onChange={(e) => st({ address: e.target.value || undefined }, "addr")} />}
          </Field>
          <Field label="Student email" optional>
            {(id) => <Input id={id} type="email" value={t.student.email ?? ""} onChange={(e) => st({ email: e.target.value || undefined }, "email")} />}
          </Field>
          <Field label="Student phone" optional>
            {(id) => <Input id={id} type="tel" value={t.student.phone ?? ""} onChange={(e) => st({ phone: e.target.value || undefined }, "phone")} />}
          </Field>
        </div>
        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          <Switch checked={t.visibility.studentId} onChange={(v) => vis("studentId", v)} label="Show student ID" />
          <Switch checked={t.visibility.dateOfBirth} onChange={(v) => vis("dateOfBirth", v)} label="Show date of birth" />
          <Switch checked={t.visibility.studentAddress} onChange={(v) => vis("studentAddress", v)} label="Show home address" />
          <Switch checked={t.visibility.studentContact} onChange={(v) => vis("studentContact", v)} label="Show student email and phone" />
        </div>
      </section>

      <Group title="School">
        <Field label="School name" className="sm:col-span-2">
          {(id) => <Input id={id} value={t.school.name} onChange={(e) => sc({ name: e.target.value }, "name")} />}
        </Field>
        <Field label="School type">
          {(id) => (
            <Select id={id} value={t.school.type} onChange={(e) => sc({ type: e.target.value as TranscriptSchool["type"] }, "type")}>
              {SCHOOL_TYPES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="CEEB / school code" optional>
          {(id) => <Input id={id} value={t.school.ceebCode ?? ""} onChange={(e) => sc({ ceebCode: e.target.value || undefined }, "ceeb")} />}
        </Field>
        <Field label="School address" optional className="sm:col-span-2">
          {(id) => <Input id={id} value={t.school.address ?? ""} onChange={(e) => sc({ address: e.target.value || undefined }, "addr")} placeholder="City, State" />}
        </Field>
        <Field label="School phone" optional>
          {(id) => <Input id={id} type="tel" value={t.school.phone ?? ""} onChange={(e) => sc({ phone: e.target.value || undefined }, "phone")} />}
        </Field>
        <Field label="School email" optional>
          {(id) => <Input id={id} type="email" value={t.school.email ?? ""} onChange={(e) => sc({ email: e.target.value || undefined }, "email")} />}
        </Field>
      </Group>

      <Group title="Administrator or parent" hint="The person responsible for the record. Their name prints on the transcript; signatures are always signed by hand.">
        <Field label="Name" optional>
          {(id) => <Input id={id} value={t.school.administratorName ?? ""} onChange={(e) => sc({ administratorName: e.target.value || undefined }, "an")} />}
        </Field>
        <Field label="Title" optional>
          {(id) => <Input id={id} value={t.school.administratorTitle ?? ""} onChange={(e) => sc({ administratorTitle: e.target.value || undefined }, "at")} placeholder="e.g. Home School Administrator" />}
        </Field>
      </Group>
    </div>
  );
}
