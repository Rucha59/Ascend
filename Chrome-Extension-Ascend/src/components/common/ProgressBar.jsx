import React from "react";

export default function ProgressBar({ pct = 0, height = 8, showLabel = false }) {
  const clamped = Math.min(100, Math.max(0, Math.round(pct)));

  return (
    <div className="w-full flex items-center gap-2.5">
      {/* Clearly visible track darker than card background with rounded ends */}
      <div
        className="flex-1 overflow-hidden rounded-pill bg-surface-muted border border-border/80 relative"
        style={{ height }}
      >
        <div
          className="h-full rounded-pill bg-primary"
          style={{
            width: `${clamped}%`,
            transition: "width 300ms ease-out",
          }}
        />
      </div>
      {showLabel && (
        <span className="text-[12px] font-bold text-primary shrink-0 min-w-[34px] text-right">
          {clamped}%
        </span>
      )}
    </div>
  );
}
