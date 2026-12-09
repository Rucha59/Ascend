import React from "react";
import ProgressRing from "../common/ProgressRing";

export default function TodayProgressCard({
  completionPct = 0,
  completedHabits = 0,
  totalHabits = 0,
}) {
  return (
    <div data-tour="progress" className="ascend-card px-3.5 py-2.5 shadow-card flex items-center gap-3.5">
      {/* Compact 56px Progress Ring with percentage */}
      <ProgressRing pct={completionPct} size={56} stroke={6} />

      {/* Single line of count text */}
      <div className="flex-1 min-w-0">
        <p className="text-[13px] font-semibold text-text leading-snug">
          {totalHabits > 0
            ? `${completedHabits} of ${totalHabits} habits done`
            : "No habits scheduled today"}
        </p>
      </div>
    </div>
  );
}
