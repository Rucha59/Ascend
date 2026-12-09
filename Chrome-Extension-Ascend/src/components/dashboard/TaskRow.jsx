import React, { useState } from "react";
import { Check, MoreVertical, Trash2, Edit2, Calendar, FolderKanban, GripVertical } from "lucide-react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import PriorityBadge from "../common/PriorityBadge";

export default function TaskRow({
  item,
  dragId,
  onToggle,
  onUpdate,
  onDelete,
}) {
  const [isEditing, setIsEditing] = useState(false);
  const [editTitle, setEditTitle] = useState(item.title);
  const [showMenu, setShowMenu] = useState(false);

  const isChecklist = item.source === "CHECKLIST";
  const isMilestone = item.source === "MILESTONE";
  const isCompleted = !!item.completed;
  const isDraggable = !isMilestone && !isChecklist && !!dragId;

  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: dragId || "static", disabled: !isDraggable || isEditing });

  // Determine if overdue
  const todayStr = new Date().toISOString().split("T")[0];
  const isOverdue = !isCompleted && item.dueDate && item.dueDate < todayStr;

  const handleSaveEdit = (e) => {
    e.preventDefault();
    if (!editTitle.trim()) return;
    onUpdate(item.id || item.taskId, { title: editTitle.trim() });
    setIsEditing(false);
  };

  return (
    <div
      ref={isDraggable ? setNodeRef : undefined}
      style={
        isDraggable
          ? {
              transform: CSS.Transform.toString(transform),
              transition,
              opacity: isDragging ? 0.5 : 1,
            }
          : undefined
      }
      className={`group relative flex items-center gap-2 px-2.5 py-2 rounded-md transition-colors ${
        isCompleted ? "bg-surface-raised/60" : "bg-surface hover:bg-surface-raised"
      } border border-border`}
    >
      {isDraggable && (
        <button
          type="button"
          {...attributes}
          {...listeners}
          className="p-0.5 rounded cursor-grab active:cursor-grabbing text-text-muted opacity-40 group-hover:opacity-100 transition-opacity shrink-0 touch-none focus-visible:outline-primary"
          aria-label="Drag task"
        >
          <GripVertical size={14} />
        </button>
      )}
      {/* Checkbox Button (at least 36x36px with focus ring) */}
      {!isMilestone ? (
        <button
          onClick={() => onToggle(item)}
          className="w-9 h-9 min-w-[36px] min-h-[36px] rounded-md flex items-center justify-center shrink-0 text-text hover:bg-surface-muted/60 transition-colors focus-visible:outline-primary"
          aria-label={isCompleted ? "Mark incomplete" : "Mark complete"}
        >
          <div
            className={`w-4 h-4 rounded flex items-center justify-center border transition-all ${
              isCompleted
                ? "bg-primary border-primary text-on-primary shadow-sm"
                : "border-border-strong hover:border-primary bg-surface"
            }`}
          >
            {isCompleted && <Check size={12} strokeWidth={3} />}
          </div>
        </button>
      ) : (
        <div className="w-9 h-9 min-w-[36px] min-h-[36px] flex items-center justify-center shrink-0">
          <FolderKanban size={16} className="text-primary" />
        </div>
      )}

      {/* Title & metadata */}
      <div className="flex-1 min-w-0">
        {isEditing ? (
          <form onSubmit={handleSaveEdit} className="flex items-center gap-1">
            <input
              type="text"
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              onBlur={handleSaveEdit}
              autoFocus
              className="w-full bg-surface-raised border border-primary text-[13px] text-text rounded px-2 py-1 outline-none focus-visible:outline-primary"
            />
          </form>
        ) : (
          <div className="flex items-center gap-2">
            <span
              className={`text-[13px] font-medium truncate ${
                isCompleted
                  ? "line-through text-text-secondary font-medium"
                  : "text-text"
              }`}
            >
              {item.title}
            </span>

            {/* Checklist / Project context indicator */}
            {item.projectName && (
              <span className="text-[10px] font-semibold text-text-secondary shrink-0 bg-surface-muted px-1.5 py-0.5 rounded border border-border/50">
                {item.projectName}
              </span>
            )}
          </div>
        )}

        {/* Due date / Overdue tag */}
        <div className="flex items-center gap-2 mt-0.5">
          {isOverdue && (
            <span className="text-[10px] font-bold text-danger bg-danger-surface px-1.5 py-0.5 rounded">
              Overdue
            </span>
          )}
          {item.dueDate && !isOverdue && (
            <span className="text-[11px] text-text-secondary font-medium flex items-center gap-1">
              <Calendar size={11} />
              {item.dueDate === todayStr ? "Today" : item.dueDate}
            </span>
          )}
        </div>
      </div>

      {/* Priority Badge */}
      {item.priority && <PriorityBadge priority={item.priority} />}

      {/* Context Menu for Task (Edit/Delete - at least 36x36px touch target) */}
      {!isMilestone && !isChecklist && (
        <div className="relative shrink-0 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
          <button
            onClick={() => setShowMenu((prev) => !prev)}
            className="w-9 h-9 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-md text-text-muted hover:text-text hover:bg-surface-raised transition-colors focus-visible:outline-primary"
            aria-label="Task options"
          >
            <MoreVertical size={16} />
          </button>

          {showMenu && (
            <>
              <div
                className="fixed inset-0 z-20"
                onClick={() => setShowMenu(false)}
              />
              <div className="absolute right-0 top-7 w-28 ascend-card p-1 z-30 shadow-popover">
                <button
                  onClick={() => {
                    setShowMenu(false);
                    setIsEditing(true);
                  }}
                  className="w-full flex items-center gap-1.5 px-2 py-1 text-left text-[11px] font-medium text-text hover:bg-surface-muted rounded"
                >
                  <Edit2 size={12} />
                  <span>Edit</span>
                </button>
                <button
                  onClick={() => {
                    setShowMenu(false);
                    onDelete(item.id || item.taskId);
                  }}
                  className="w-full flex items-center gap-1.5 px-2 py-1 text-left text-[11px] font-medium text-danger hover:bg-danger-surface rounded"
                >
                  <Trash2 size={12} />
                  <span>Delete</span>
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
