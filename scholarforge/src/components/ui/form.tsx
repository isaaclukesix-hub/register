"use client";
import { forwardRef, useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

const control =
  "w-full rounded-md border border-line bg-white px-2.5 text-[13px] text-ink placeholder:text-slate-400 shadow-[0_1px_1px_rgb(15_23_42/0.03)] transition-colors hover:border-slate-300 focus:border-brand focus:outline-none focus:ring-3 focus:ring-brand/15 disabled:bg-mist disabled:text-slate";

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input({ className, ...p }, ref) {
  return <input ref={ref} className={cn(control, "h-8", className)} {...p} />;
});

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea({ className, ...p }, ref) {
  return <textarea ref={ref} className={cn(control, "min-h-[72px] resize-y py-2 leading-relaxed", className)} {...p} />;
});

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(function Select({ className, children, ...p }, ref) {
  return (
    <div className={cn("relative", className)}>
      <select ref={ref} className={cn(control, "h-8 appearance-none pr-7")} {...p}>
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute right-2 top-1/2 size-3.5 -translate-y-1/2 text-slate" aria-hidden />
    </div>
  );
});

/** Label + control + hint wrapper. Pass a render function to receive the generated id. */
export function Field({
  label,
  hint,
  error,
  optional,
  className,
  children,
}: {
  label: string;
  hint?: ReactNode;
  error?: string;
  optional?: boolean;
  className?: string;
  children: (id: string) => ReactNode;
}) {
  const id = useId();
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={id} className="flex items-center justify-between text-xs font-medium text-ink/80">
        <span>{label}</span>
        {optional ? <span className="font-normal text-slate-400">Optional</span> : null}
      </label>
      {children(id)}
      {error ? (
        <p className="text-xs text-red-600" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs text-slate">{hint}</p>
      ) : null}
    </div>
  );
}

export function Switch({
  checked,
  onChange,
  label,
  description,
  id,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label?: string;
  description?: string;
  id?: string;
}) {
  const autoId = useId();
  const sid = id ?? autoId;
  return (
    <div className="flex items-start justify-between gap-3">
      {label ? (
        <label htmlFor={sid} className="min-w-0 cursor-pointer">
          <span className="block text-[13px] text-ink">{label}</span>
          {description ? <span className="block text-xs text-slate">{description}</span> : null}
        </label>
      ) : null}
      <button
        id={sid}
        role="switch"
        type="button"
        aria-checked={checked}
        aria-label={label ? undefined : "Toggle"}
        onClick={() => onChange(!checked)}
        className={cn(
          "relative mt-0.5 inline-flex h-[18px] w-8 shrink-0 items-center rounded-full transition-colors",
          checked ? "bg-brand" : "bg-slate-200",
        )}
      >
        <span
          className={cn(
            "inline-block size-3.5 rounded-full bg-white shadow-sm transition-transform duration-150",
            checked ? "translate-x-[16px]" : "translate-x-[2px]",
          )}
        />
      </button>
    </div>
  );
}

/** Compact segmented control. */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  className,
  size = "sm",
  ariaLabel,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: ReactNode; title?: string }[];
  className?: string;
  size?: "sm" | "xs";
  ariaLabel?: string;
}) {
  return (
    <div role="radiogroup" aria-label={ariaLabel} className={cn("inline-flex rounded-lg bg-slate-100 p-0.5", className)}>
      {options.map((o) => (
        <button
          key={o.value}
          role="radio"
          type="button"
          aria-checked={value === o.value}
          title={o.title}
          onClick={() => onChange(o.value)}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-md font-medium transition-all [&_svg]:size-3.5",
            size === "sm" ? "h-7 px-3 text-[13px]" : "h-6 px-2 text-xs",
            value === o.value ? "bg-white text-ink shadow-[0_1px_2px_rgb(15_23_42/0.1),0_0_0_1px_rgb(15_23_42/0.04)]" : "text-slate-600 hover:text-ink",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
