import { cn } from "@/lib/utils";
import type { RiskTier } from "@/lib/bots";

export function RiskBadge({ risk, className }: { risk: RiskTier; className?: string }) {
  const tone =
    risk === "Conservative"
      ? "text-mint border-mint/25 bg-mint/10"
      : risk === "Balanced"
        ? "text-gold border-gold/25 bg-gold/10"
        : "text-rose border-rose/25 bg-rose/10";
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10.5px] font-semibold uppercase tracking-[0.1em]",
        tone,
        className
      )}
    >
      <span className="size-1.5 rounded-full bg-current" />
      {risk}
    </span>
  );
}

export function LivePill({
  running,
  className,
  label,
}: {
  running: boolean;
  className?: string;
  label?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10.5px] font-semibold uppercase tracking-[0.1em]",
        running
          ? "border-mint/20 bg-mint/[0.08] text-mint"
          : "border-white/10 bg-white/[0.04] text-muted",
        className
      )}
    >
      {running ? <span className="live-dot !size-1.5" /> : <span className="size-1.5 rounded-full bg-current opacity-60" />}
      {label ?? (running ? "Running" : "Idle")}
    </span>
  );
}

export function GuardPill({
  level,
  paused,
  label,
  className,
}: {
  level: number;
  paused: boolean;
  label?: string;
  className?: string;
}) {
  if (!level && !paused) return null;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border border-violet/25 bg-violet/10 px-2.5 py-1 text-[10.5px] font-semibold uppercase tracking-[0.1em] text-[#b9adff]",
        className
      )}
    >
      <span className="size-1.5 rounded-full bg-current" />
      {paused ? "Cooling off" : label ?? (level >= 2 ? "Defensive" : "Shielding")}
    </span>
  );
}

export function SourceBadge({
  source,
  className,
}: {
  source: "simulated" | "deriv" | string;
  className?: string;
}) {
  const live = source === "deriv";
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.04] px-2.5 py-1 text-[10px] font-medium tracking-wide text-muted",
        className
      )}
      title={
        live
          ? "Connected to Deriv's live tick feed"
          : "Deriv is unreachable from this network — using a simulated market feed"
      }
    >
      <span className={cn("size-1.5 rounded-full", live ? "bg-mint" : "bg-violet")} />
      {live ? "Deriv live feed" : "Simulated feed"}
    </span>
  );
}

export function Chip({
  children,
  active,
  onClick,
  className,
}: {
  children: React.ReactNode;
  active?: boolean;
  onClick?: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "h-8 rounded-full border px-3.5 text-[12px] font-medium transition-colors",
        active
          ? "border-white/20 bg-white/[0.12] text-white"
          : "border-white/[0.07] bg-white/[0.03] text-muted hover:text-white",
        className
      )}
    >
      {children}
    </button>
  );
}
