"use client";

import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import type { AccountMode } from "@/lib/types";

export function ModeSwitcher({
  value,
  onChange,
  className,
}: {
  value: AccountMode;
  onChange: (mode: AccountMode) => void;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "relative grid grid-cols-2 rounded-full border border-white/[0.07] bg-white/[0.025] p-1",
        className
      )}
      role="group"
      aria-label="Account mode"
    >
      {(["practice", "real"] as const).map((mode) => {
        const active = value === mode;
        const real = mode === "real";
        return (
          <button
            key={mode}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(mode)}
            className="relative h-9 rounded-full text-[11.5px] font-medium"
          >
            {active ? (
              <motion.span
                layoutId="account-mode-pill"
                className={cn(
                  "absolute inset-0 rounded-full border",
                  real
                    ? "border-gold/20 bg-gold/[0.11]"
                    : "border-mint/20 bg-mint/[0.10]"
                )}
                transition={{ type: "spring", stiffness: 420, damping: 34 }}
              />
            ) : null}
            <span
              className={cn(
                "relative z-10 inline-flex items-center gap-1.5",
                active ? (real ? "text-gold" : "text-mint") : "text-muted"
              )}
            >
              <span
                className={cn(
                  "size-1.5 rounded-full",
                  active ? (real ? "bg-gold" : "bg-mint") : "bg-white/25"
                )}
              />
              {real ? "Real money" : "Practice"}
            </span>
          </button>
        );
      })}
    </div>
  );
}
