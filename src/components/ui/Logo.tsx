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
        <linearGradient id={markId} x1="10" y1="7" x2="31" y2="34" gradientUnits="userSpaceOnUse">
          <stop stopColor="#F4FFC9" />
          <stop offset="0.52" stopColor="#D7F36A" />
          <stop offset="1" stopColor="#B4DC3D" />
        </linearGradient>
        <radialGradient id={glowId} cx="0" cy="0" r="1" gradientTransform="translate(12 9) rotate(48) scale(30)" gradientUnits="userSpaceOnUse">
          <stop stopColor="#D7F36A" stopOpacity="0.28" />
          <stop offset="1" stopColor="#D7F36A" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="40" height="40" rx="13" fill="#0B0D12" />
      <rect width="40" height="40" rx="13" fill={`url(#${glowId})`} />
      <rect x="0.6" y="0.6" width="38.8" height="38.8" rx="12.4" stroke="white" strokeOpacity="0.1" />
      <circle cx="18.6" cy="20.2" r="9.4" fill={`url(#${markId})`} />
      <circle cx="23.2" cy="17.2" r="8.6" fill="#0B0D12" />
      <path d="M11.5 28.8l4.2-4.4 3 3.1 5.6-6.2" stroke="#0B0D12" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="24.4" cy="21.3" r="1.5" fill="#0B0D12" />
      <path d="M30.1 8.6c.25 1.8 1.16 2.71 2.96 2.96-1.8.25-2.71 1.16-2.96 2.96-.25-1.8-1.16-2.71-2.96-2.96 1.8-.25 2.71-1.16 2.96-2.96Z" fill="#F4FFC9" />
    </svg>
  );
}

export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn("display text-[17px] font-semibold tracking-[-0.05em] text-white", className)}>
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
