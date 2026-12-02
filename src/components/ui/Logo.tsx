"use client";

import { useId } from "react";
import { cn } from "@/lib/utils";

export function LogoMark({ size = 32, className }: { size?: number; className?: string }) {
  const uid = useId().replace(/:/g, "");
  const markId = `somnia-mark-${uid}`;
  const glowId = `somnia-glow-${uid}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      className={cn("shrink-0", className)}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={markId} x1="8" y1="5" x2="33" y2="36" gradientUnits="userSpaceOnUse">
          <stop stopColor="#9DF5D3" />
          <stop offset="0.5" stopColor="#3EE8A9" />
          <stop offset="1" stopColor="#20C58A" />
        </linearGradient>
        <radialGradient id={glowId} cx="0" cy="0" r="1" gradientTransform="translate(12 9) rotate(48) scale(30)" gradientUnits="userSpaceOnUse">
          <stop stopColor="#3EE8A9" stopOpacity="0.35" />
          <stop offset="1" stopColor="#3EE8A9" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="40" height="40" rx="12" fill="#0B1512" />
      <rect width="40" height="40" rx="12" fill={`url(#${glowId})`} />
      <rect x="0.6" y="0.6" width="38.8" height="38.8" rx="11.4" stroke="white" strokeOpacity="0.08" />
      <circle cx="18.4" cy="21.4" r="10.1" fill={`url(#${markId})`} />
      <path
        d="M12 24.4l3.2-3.4 2.5 2.5 4.6-5.1"
        stroke="#071A14"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="22.3" cy="18.4" r="1.55" fill="#071A14" />
      <path
        d="M29.4 9.4c.28 2.02 1.3 3.04 3.32 3.32-2.02.28-3.04 1.3-3.32 3.32-.28-2.02-1.3-3.04-3.32-3.32 2.02-.28 3.04-1.3 3.32-3.32Z"
        fill="#D6FBEC"
      />
    </svg>
  );
}

export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn("text-[16px] font-semibold tracking-[-0.045em] text-white", className)}>
      somnia
    </span>
  );
}

export function Logo({ size = 30, className }: { size?: number; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark size={size} />
      <Wordmark />
    </span>
  );
}
