"use client";

import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from "react";
import { Loader2 } from "lucide-react";
import { cn, money } from "@/lib/utils";

export function Card({
  children,
  className,
  glow = false,
}: {
  children?: ReactNode;
  className?: string;
  glow?: boolean;
}) {
  return (
    <section
      className={cn(
        "rounded-[22px] border border-white/[0.075] bg-[#0b0f0d]/85 p-4 shadow-[0_24px_80px_-42px_rgba(0,0,0,0.9)] backdrop-blur-xl sm:p-5",
        glow && "border-mint/20 shadow-[0_0_50px_-18px_rgba(215,243,106,0.22)]",
        className
      )}
    >
      {children}
    </section>
  );
}

export function SectionHead({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        {eyebrow ? (
          <p className="text-[9px] font-semibold uppercase tracking-[0.18em] text-mint">{eyebrow}</p>
        ) : null}
        <h2 className="mt-1 text-[17px] font-semibold tracking-[-0.01em] text-white">{title}</h2>
        {description ? <p className="mt-1 max-w-2xl text-[11.5px] leading-relaxed text-muted">{description}</p> : null}
      </div>
      {action}
    </div>
  );
}

type ButtonTone = "primary" | "ghost" | "danger" | "soft";

export function Button({
  children,
  tone = "ghost",
  loading = false,
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  tone?: ButtonTone;
  loading?: boolean;
}) {
  return (
    <button
      {...props}
      disabled={props.disabled || loading}
      className={cn(
        "inline-flex h-9 items-center justify-center gap-1.5 rounded-full px-3.5 text-[11px] font-semibold tracking-[0.01em] transition disabled:cursor-not-allowed disabled:opacity-40",
        tone === "primary" && "bg-mint text-[#10140b] hover:bg-[#e3fb7d]",
        tone === "ghost" && "border border-white/10 text-white hover:border-mint/40 hover:text-mint",
        tone === "danger" && "border border-rose/25 bg-rose/[0.06] text-rose hover:bg-rose/[0.12]",
        tone === "soft" && "bg-white/[0.06] text-white hover:bg-white/[0.1]",
        className
      )}
    >
      {loading ? <Loader2 size={13} className="animate-spin" /> : null}
      {children}
    </button>
  );
}

export function Input({
  className,
  ...props
}: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={cn(
        "h-9 w-full rounded-xl border border-white/10 bg-black/25 px-3 text-[12px] text-white outline-none transition placeholder:text-faint focus:border-mint/45",
        className
      )}
    />
  );
}

export function Select({
  className,
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      {...props}
      className={cn(
        "h-9 rounded-xl border border-white/10 bg-[#101511] px-2.5 text-[11px] text-white outline-none transition focus:border-mint/45",
        className
      )}
    >
      {children}
    </select>
  );
}

export function Badge({
  children,
  tone = "neutral",
  className,
}: {
  children: ReactNode;
  tone?: "neutral" | "mint" | "gold" | "rose" | "sky" | "violet";
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[0.1em]",
        tone === "neutral" && "border-white/10 bg-white/[0.03] text-muted",
        tone === "mint" && "border-mint/20 bg-mint/[0.08] text-mint",
        tone === "gold" && "border-gold/25 bg-gold/[0.08] text-gold",
        tone === "rose" && "border-rose/25 bg-rose/[0.08] text-rose",
        tone === "sky" && "border-sky/25 bg-sky/[0.08] text-sky",
        tone === "violet" && "border-violet/25 bg-violet/[0.08] text-violet",
        className
      )}
    >
      {children}
    </span>
  );
}

export function Stat({
  label,
  value,
  detail,
  icon,
  accent = "mint",
}: {
  label: string;
  value: string;
  detail?: string;
  icon?: ReactNode;
  accent?: "mint" | "gold" | "rose" | "sky" | "violet";
}) {
  return (
    <div className="group relative overflow-hidden rounded-[18px] border border-white/[0.075] bg-white/[0.025] p-3.5 transition hover:border-white/[0.14]">
      <div
        className={cn(
          "pointer-events-none absolute -right-6 -top-8 h-24 w-24 rounded-full blur-2xl transition group-hover:opacity-100",
          accent === "mint" && "bg-mint/10",
          accent === "gold" && "bg-gold/10",
          accent === "rose" && "bg-rose/10",
          accent === "sky" && "bg-sky/10",
          accent === "violet" && "bg-violet/10"
        )}
      />
      <div className="relative flex items-start justify-between gap-2">
        <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-faint">{label}</p>
        <span
          className={cn(
            "opacity-70",
            accent === "mint" && "text-mint",
            accent === "gold" && "text-gold",
            accent === "rose" && "text-rose",
            accent === "sky" && "text-sky",
            accent === "violet" && "text-violet"
          )}
        >
          {icon}
        </span>
      </div>
      <p className="relative mt-2.5 font-mono text-[21px] font-medium leading-none tracking-[-0.04em] text-white">
        {value}
      </p>
      {detail ? <p className="relative mt-1.5 text-[10.5px] leading-relaxed text-muted">{detail}</p> : null}
    </div>
  );
}

export function Empty({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-dashed border-white/10 px-5 py-10 text-center">
      <p className="text-[13px] font-medium text-white">{title}</p>
      {description ? <p className="mx-auto mt-1 max-w-md text-[11.5px] leading-relaxed text-muted">{description}</p> : null}
      {action ? <div className="mt-4 flex justify-center">{action}</div> : null}
    </div>
  );
}

export function TableShell({ children, minWidth = 760 }: { children: ReactNode; minWidth?: number }) {
  return (
    <div className="mt-3 overflow-x-auto">
      <table className="w-full text-left text-[11px]" style={{ minWidth }}>
        {children}
      </table>
    </div>
  );
}

export function Th({ children, className }: { children?: ReactNode; className?: string }) {
  return (
    <th className={cn("border-b border-white/[0.07] pb-2 pr-3 font-medium text-faint", className)}>
      {children}
    </th>
  );
}

export function Td({ children, className }: { children: ReactNode; className?: string }) {
  return <td className={cn("border-b border-white/[0.045] py-2.5 pr-3 align-middle", className)}>{children}</td>;
}

export function Pnl({ value, signed = true }: { value: number; signed?: boolean }) {
  return (
    <span className={cn("font-mono", value > 0 ? "text-mint" : value < 0 ? "text-rose" : "text-muted")}>
      {money(value, "USD", signed)}
    </span>
  );
}

export function pct(value: number, digits = 1) {
  return `${(value * 100).toFixed(digits)}%`;
}

export function dateTime(value: number | null | undefined) {
  if (!value) return "—";
  return new Date(value).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function dateOnly(value: number | null | undefined) {
  if (!value) return "—";
  return new Date(value).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}
