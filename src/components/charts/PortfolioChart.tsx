"use client";

import { motion } from "framer-motion";
import { useId } from "react";
import { cn } from "@/lib/utils";

function smoothPath(points: [number, number][]) {
  if (points.length < 2) return "";
  let path = `M ${points[0][0]} ${points[0][1]}`;
  for (let index = 0; index < points.length - 1; index++) {
    const p0 = points[index - 1] ?? points[index];
    const p1 = points[index];
    const p2 = points[index + 1];
    const p3 = points[index + 2] ?? p2;
    const cp1x = p1[0] + (p2[0] - p0[0]) / 6;
    const cp1y = p1[1] + (p2[1] - p0[1]) / 6;
    const cp2x = p2[0] - (p3[0] - p1[0]) / 6;
    const cp2y = p2[1] - (p3[1] - p1[1]) / 6;
    path += ` C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${p2[0]} ${p2[1]}`;
  }
  return path;
}

export function PortfolioChart({
  data,
  color = "#3ee8a9",
  height = 132,
  className,
  grid = true,
  showLabels = true,
  startLabel,
  endLabel,
}: {
  data: number[];
  color?: string;
  height?: number;
  className?: string;
  grid?: boolean;
  showLabels?: boolean;
  startLabel?: string;
  endLabel?: string;
}) {
  const id = useId().replace(/:/g, "");
  const width = 640;
  const padX = 6;
  const padY = 12;
  const values = data.length > 1 ? data : [100, 100];
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min;
  const middle = height / 2;
  const points = values.map(
    (value, index) =>
      [
        padX + (index / (values.length - 1)) * (width - padX * 2),
        span === 0 ? middle : height - padY - ((value - min) / span) * (height - padY * 2),
      ] as [number, number]
  );
  const line = smoothPath(points);
  const area = `${line} L ${points[points.length - 1][0]} ${height} L ${points[0][0]} ${height} Z`;
  const last = points[points.length - 1];

  return (
    <div className={cn("relative w-full", className)}>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-auto w-full"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={`pfill-${id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.28" />
            <stop offset="55%" stopColor={color} stopOpacity="0.08" />
            <stop offset="100%" stopColor={color} stopOpacity="0" />
          </linearGradient>
          <linearGradient id={`pline-${id}`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor={color} stopOpacity="0.35" />
            <stop offset="45%" stopColor={color} stopOpacity="0.9" />
            <stop offset="100%" stopColor={color} />
          </linearGradient>
          <filter id={`pglow-${id}`} x="-30%" y="-60%" width="160%" height="220%">
            <feGaussianBlur stdDeviation="5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {grid
          ? [0.2, 0.5, 0.8].map((fraction) => (
              <line
                key={fraction}
                x1={0}
                x2={width}
                y1={height * fraction}
                y2={height * fraction}
                stroke="rgba(255,255,255,0.045)"
                strokeDasharray="3 7"
              />
            ))
          : null}

        <motion.path
          d={area}
          fill={`url(#pfill-${id})`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 1.1, ease: "easeOut" }}
        />
        <motion.path
          d={line}
          fill="none"
          stroke={`url(#pline-${id})`}
          strokeWidth={2.1}
          strokeLinecap="round"
          filter={`url(#pglow-${id})`}
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 1.4, ease: [0.2, 0.8, 0.2, 1] }}
        />
        <circle cx={last[0]} cy={last[1]} r={8} fill={color} opacity={0.12} />
        <circle cx={last[0]} cy={last[1]} r={3.4} fill={color} />
      </svg>

      {showLabels ? (
        <div className="pointer-events-none absolute inset-x-1 top-0 flex items-start justify-between">
          <span className="text-[9px] font-medium uppercase tracking-[0.16em] text-faint">
            {startLabel ?? "7 days ago"}
          </span>
          <span className="text-[9px] font-medium uppercase tracking-[0.16em] text-faint">
            {endLabel ?? "now"}
          </span>
        </div>
      ) : null}
    </div>
  );
}
