"use client";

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

export function Sparkline({
  data,
  width = 160,
  height = 48,
  color = "#d7f36a",
  strokeWidth = 1.8,
  fill = true,
  className,
  showDot = false,
}: {
  data: number[];
  width?: number;
  height?: number;
  color?: string;
  strokeWidth?: number;
  fill?: boolean;
  className?: string;
  showDot?: boolean;
}) {
  const id = useId().replace(/:/g, "");
  const values = data.length > 1 ? data : [0, 0.001];
  const pad = strokeWidth + 2;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const stepX = (width - pad * 2) / (values.length - 1);
  const points = values.map(
    (value, index) =>
      [
        pad + index * stepX,
        height - pad - ((value - min) / span) * (height - pad * 2),
      ] as [number, number]
  );
  const line = smoothPath(points);
  const area = `${line} L ${points[points.length - 1][0]} ${height} L ${points[0][0]} ${height} Z`;
  const last = points[points.length - 1];

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className={cn("h-auto w-full overflow-visible", className)}
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`spark-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.3" />
          <stop offset="70%" stopColor={color} stopOpacity="0.05" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
        <filter id={`glow-${id}`} x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="3.5" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      {fill ? <path d={area} fill={`url(#spark-${id})`} /> : null}
      <path
        d={line}
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        filter={`url(#glow-${id})`}
      />
      {showDot ? (
        <>
          <circle cx={last[0]} cy={last[1]} r={4.5} fill={color} opacity={0.22} />
          <circle cx={last[0]} cy={last[1]} r={2.2} fill={color} />
        </>
      ) : null}
    </svg>
  );
}
