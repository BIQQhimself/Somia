import { cn } from "@/lib/utils";
import type { AccountMode } from "@/lib/types";

export function ModeBadge({
  mode,
  size = "md",
  className,
}: {
  mode: AccountMode;
  size?: "sm" | "md";
  className?: string;
}) {
  const real = mode === "real";
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border font-semibold uppercase tracking-[0.1em]",
        size === "sm" ? "px-2 py-0.5 text-[8.5px]" : "px-2.5 py-1 text-[9px]",
        real
          ? "border-gold/25 bg-gold/[0.09] text-gold"
          : "border-mint/20 bg-mint/[0.08] text-mint",
        className
      )}
    >
      <span className={cn("size-1.5 rounded-full", real ? "bg-gold" : "bg-mint")} />
      {real ? (size === "sm" ? "Real" : "Real money") : "Practice"}
    </span>
  );
}
