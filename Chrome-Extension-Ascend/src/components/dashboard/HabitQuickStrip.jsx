import React, { useState } from "react";
import { Plus, Check, Circle, SkipForward, MoreVertical, RotateCcw, Pencil, Trash2 } from "lucide-react";
import { getHabitIcon } from "../../lib/habitIcons";
import StatusPill from "../common/StatusPill";

export default function HabitQuickStrip({
  habits = [],
  onCycleStatus,
  onOpenAddHabit,
  onEditHabit,
  onDeleteHabit,
}) {
  const [activeMenuId, setActiveMenuId] = useState(null);

  const handleToggleDone = (habit, e) => {
    e?.stopPropagation();
    const isCompleted = habit.status === "COMPLETED";
    // Toggle: if COMPLETED, revert to PENDING; otherwise, mark COMPLETED
    onCycleStatus(habit.habitId, isCompleted ? "PENDING" : "COMPLETED");
    setActiveMenuId(null);
  };

  const handleSetStatus = (habitId, status, e) => {
    e?.stopPropagation();
    onCycleStatus(habitId, status);
    setActiveMenuId(null);
  };

  const completedCount = habits.filter((h) => h.status === "COMPLETED").length;

  return (
    <div data-tour="habits" className="space-y-2">
      {/* Section Header */}
      <div className="flex items-center justify-between px-1">
        <div className="flex items-center gap-2">
          <h3 className="text-[15px] font-extrabold text-text uppercase tracking-wider">
            Habits
          </h3>
          {habits.length > 0 && (
            <span className="text-[11px] font-semibold text-text-muted">
              {completedCount}/{habits.length} done
            </span>
          )}
        </div>

        <button
          onClick={onOpenAddHabit}
          className="w-8 h-8 min-w-[32px] min-h-[32px] rounded-md border border-border bg-surface hover:bg-surface-raised text-primary hover:text-primary-hover flex items-center justify-center transition-all shadow-sm focus-visible:outline-primary"
          title="Add a new habit"
          aria-label="Add habit"
        >
          <Plus size={16} />
        </button>
      </div>

      {/* Habits List */}
      {habits.length === 0 ? (
        <div className="ascend-card p-4 text-center">
          <p className="text-[13px] text-text-secondary">No habits scheduled for today.</p>
          <button
            onClick={onOpenAddHabit}
            className="btn-primary mt-2.5 text-[12px] py-1.5 px-3"
          >
            <Plus size={13} />
            <span>Create your first habit</span>
          </button>
        </div>
      ) : (
        <div className="space-y-1.5">
          {habits.map((habit) => {
            const Icon = getHabitIcon(habit.icon);
            const status = habit.status || "PENDING";
            const isCompleted = status === "COMPLETED";
            const isSkipped = status === "SKIPPED";
            const isMenuOpen = activeMenuId === habit.habitId;

            return (
              <div
                key={habit.habitId}
                onClick={(e) => handleToggleDone(habit, e)}
                className={`ascend-card p-2.5 flex items-center justify-between gap-3 cursor-pointer select-none transition-all duration-150 hover:border-border-strong active:scale-[0.99] relative ${
                  isCompleted
                    ? "bg-surface-raised border-primary/20"
                    : isSkipped
                    ? "bg-surface-muted/60 opacity-70"
                    : "bg-surface"
                }`}
              >
                {/* Left: Icon & Habit Details */}
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <div
                    className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 transition-transform"
                    style={{
                      backgroundColor: isCompleted
                        ? "var(--color-primary-subtle)"
                        : `${habit.color || "var(--color-primary)"}18`,
                      color: isCompleted
                        ? "var(--color-primary)"
                        : habit.color || "var(--color-primary)",
                    }}
                  >
                    <Icon size={16} />
                  </div>

                  <div className="min-w-0 flex-1">
                    <p
                      className={`text-[13px] font-semibold truncate transition-colors ${
                        isCompleted
                          ? "text-text-secondary line-through font-medium"
                          : isSkipped
                          ? "text-text-muted italic"
                          : "text-text"
                      }`}
                    >
                      {habit.title}
                    </p>
                    {isSkipped && (
                      <span className="text-[11px] text-text-muted font-medium">
                        Skipped today
                      </span>
                    )}
                  </div>
                </div>

                {/* Right: Actions */}
                <div className="flex items-center gap-2 shrink-0" onClick={(e) => e.stopPropagation()}>
                  {/* Status Indicator Pill ONLY for SKIPPED — never show DONE pill on completed habits */}
                  {isSkipped && <StatusPill status="SKIPPED" />}

                  {/* Secondary Options Button (at least 36x36px with focus ring) */}
                  <div className="relative">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setActiveMenuId(isMenuOpen ? null : habit.habitId);
                      }}
                      className="w-9 h-9 min-w-[36px] min-h-[36px] rounded-md flex items-center justify-center text-text-muted hover:text-text hover:bg-surface-raised transition-colors focus-visible:outline-primary"
                      title="More options"
                      aria-label="Habit options"
                    >
                      <MoreVertical size={16} />
                    </button>

                    {/* Dropdown for Skip / Reset */}
                    {isMenuOpen && (
                      <>
                        <div
                          className="fixed inset-0 z-30"
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveMenuId(null);
                          }}
                        />
                        <div className="absolute right-0 top-10 w-40 ascend-card p-1.5 z-40 shadow-popover text-[12px] space-y-1">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setActiveMenuId(null);
                              onEditHabit?.(habit);
                            }}
                            className="w-full min-h-[36px] flex items-center gap-2 px-2.5 py-1.5 rounded hover:bg-surface-raised text-text font-semibold focus-visible:outline-primary"
                          >
                            <Pencil size={14} className="text-primary" />
                            <span>Edit Habit</span>
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setActiveMenuId(null);
                              onDeleteHabit?.(habit);
                            }}
                            className="w-full min-h-[36px] flex items-center gap-2 px-2.5 py-1.5 rounded hover:bg-danger-surface text-danger font-semibold focus-visible:outline-primary"
                          >
                            <Trash2 size={14} />
                            <span>Delete Habit</span>
                          </button>
                          <div className="border-t border-border my-1" />
                          <button
                            onClick={(e) => handleSetStatus(habit.habitId, "COMPLETED", e)}
                            className="w-full min-h-[36px] flex items-center gap-2 px-2.5 py-1.5 rounded hover:bg-surface-raised text-text font-semibold focus-visible:outline-primary"
                          >
                            <Check size={14} className="text-success" />
                            <span>Mark Done</span>
                          </button>
                          <button
                            onClick={(e) => handleSetStatus(habit.habitId, "SKIPPED", e)}
                            className="w-full min-h-[36px] flex items-center gap-2 px-2.5 py-1.5 rounded hover:bg-surface-raised text-text-secondary font-medium focus-visible:outline-primary"
                          >
                            <SkipForward size={14} />
                            <span>Skip Today</span>
                          </button>
                          {status !== "PENDING" && (
                            <button
                              onClick={(e) => handleSetStatus(habit.habitId, "PENDING", e)}
                              className="w-full min-h-[36px] flex items-center gap-2 px-2.5 py-1.5 rounded hover:bg-surface-raised text-text-secondary font-medium border-t border-border mt-0.5 pt-1 focus-visible:outline-primary"
                            >
                              <RotateCcw size={14} />
                              <span>Reset</span>
                            </button>
                          )}
                        </div>
                      </>
                    )}
                  </div>

                  {/* Primary 1-Click Done Toggle Button (at least 36x36px with focus ring) */}
                  <button
                    onClick={(e) => handleToggleDone(habit, e)}
                    className={`w-9 h-9 min-w-[36px] min-h-[36px] rounded-full flex items-center justify-center transition-all duration-150 focus-visible:outline-primary ${
                      isCompleted
                        ? "bg-primary text-on-primary shadow-sm hover:brightness-105 active:scale-95"
                        : "border-2 border-border-strong hover:border-primary text-transparent hover:text-primary/40 bg-surface active:scale-95"
                    }`}
                    title={isCompleted ? "Completed! Click to uncheck" : "Click to mark done"}
                    aria-label={`Mark ${habit.title} as ${isCompleted ? "pending" : "done"}`}
                  >
                    <Check size={17} strokeWidth={isCompleted ? 3 : 2.2} className="transition-transform" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
