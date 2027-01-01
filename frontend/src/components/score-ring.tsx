"use client";

import React from "react";

/* A circular progress ring showing a 0-100 match score. */
export function ScoreRing({ score, size = 40 }: { score: number; size?: number }) {
  const R = 15;
  const C = 2 * Math.PI * R;
  const clamped = Math.max(0, Math.min(100, Math.round(score || 0)));
  const off = C - (clamped / 100) * C;

  return (
    <div
      className="relative inline-flex shrink-0 items-center justify-center"
      style={{ width: size, height: size }}
      role="img"
      aria-label={`Match score ${clamped} percent`}
    >
      <svg viewBox="0 0 36 36" className="h-full w-full -rotate-90">
        <circle
          cx="18"
          cy="18"
          r={R}
          fill="none"
          stroke="var(--muted)"
          strokeWidth="3.2"
        />
        <circle
          cx="18"
          cy="18"
          r={R}
          fill="none"
          stroke="var(--primary)"
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeDasharray={C}
          strokeDashoffset={off}
          style={{ transition: "stroke-dashoffset 250ms cubic-bezier(0.2, 0, 0, 1)" }}
        />
      </svg>
      <span className="absolute text-[11px] font-medium tabular-nums text-[var(--fg)]">{clamped}%</span>
    </div>
  );
}