import { forwardRef, type ButtonHTMLAttributes } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";

type Variant = "primary" | "secondary" | "ghost" | "outline" | "danger" | "dark" | "link";
type Size = "xs" | "sm" | "md" | "lg";

const base =
  "inline-flex items-center justify-center gap-2 whitespace-nowrap font-medium transition-[background-color,border-color,color,box-shadow,transform] duration-150 ease-out disabled:pointer-events-none disabled:opacity-50 active:translate-y-px select-none [&_svg]:shrink-0";

const variants: Record<Variant, string> = {
  primary:
    "bg-brand text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.18),0_1px_2px_rgb(30_64_175/0.35),0_0_0_1px_rgb(29_78_216)] hover:bg-brand-600",
  dark: "bg-navy text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.12),0_1px_2px_rgb(0_0_0/0.2)] hover:bg-[#1a2338]",
  secondary: "bg-white text-ink shadow-[0_0_0_1px_var(--color-line),0_1px_2px_rgb(15_23_42/0.05)] hover:bg-mist",
  outline: "border border-line bg-transparent text-ink hover:bg-mist",
  ghost: "text-slate hover:bg-slate-100/80 hover:text-ink",
  danger: "bg-white text-red-600 shadow-[0_0_0_1px_rgb(254_202_202)] hover:bg-red-50",
  link: "text-brand hover:text-brand-700 underline-offset-4 hover:underline px-0",
};

const sizes: Record<Size, string> = {
  xs: "h-7 px-2 text-xs rounded-md [&_svg]:size-3.5",
  sm: "h-8 px-3 text-[13px] rounded-md [&_svg]:size-4",
  md: "h-9 px-4 text-sm rounded-lg [&_svg]:size-4",
  lg: "h-11 px-5 text-[15px] rounded-lg [&_svg]:size-4",
};

export function buttonClass(variant: Variant = "primary", size: Size = "md", className?: string) {
  return cn(base, variants[variant], sizes[size], variant === "link" && "h-auto", className);
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "primary", size = "md", className, type = "button", ...props },
  ref,
) {
  return <button ref={ref} type={type} className={buttonClass(variant, size, className)} {...props} />;
});

export function ButtonLink({
  href,
  variant = "primary",
  size = "md",
  className,
  children,
  native,
  ...rest
}: { href: string; variant?: Variant; size?: Size; className?: string; children: React.ReactNode; native?: boolean } & Omit<
  React.AnchorHTMLAttributes<HTMLAnchorElement>,
  "href"
>) {
  // Route handlers (such as /demo) need a full navigation, not client-side routing.
  if (native) {
    return (
      <a href={href} className={buttonClass(variant, size, className)} {...rest}>
        {children}
      </a>
    );
  }
  return (
    <Link href={href} className={buttonClass(variant, size, className)} {...rest}>
      {children}
    </Link>
  );
}

export const IconButton = forwardRef<HTMLButtonElement, ButtonProps & { label: string }>(function IconButton(
  { label, className, variant = "ghost", size = "sm", ...props },
  ref,
) {
  return (
    <Button
      ref={ref}
      aria-label={label}
      title={label}
      variant={variant}
      size={size}
      className={cn(size === "xs" ? "w-7 px-0" : size === "sm" ? "w-8 px-0" : "w-9 px-0", className)}
      {...props}
    />
  );
});
