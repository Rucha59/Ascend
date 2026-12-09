import React, { useState } from "react";
import InlineTaskInput from "./InlineTaskInput";
import TaskRow from "./TaskRow";
import { CheckCircle2 } from "lucide-react";
import {
  DndContext,
  PointerSensor,
  KeyboardSensor,
  closestCenter,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";

export default function TaskSection({
  tasks = [],
  onAddTask,
  onToggleTask,
  onUpdateTask,
  onDeleteTask,
  onReorderTasks,
}) {
  const [filter, setFilter] = useState("all"); // "all" | "open" | "done"

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const getTaskDragId = (t) => {
    if (t.source === "CHECKLIST" || t.source === "MILESTONE") return null;
    const id = t.taskId || t.id;
    return id ? `task-${id}` : null;
  };

  const handleDragEnd = ({ active, over }) => {
    if (!over || active.id === over.id || !onReorderTasks) return;
    const oldIndex = tasks.findIndex((t) => getTaskDragId(t) === active.id);
    const newIndex = tasks.findIndex((t) => getTaskDragId(t) === over.id);
    if (oldIndex === -1 || newIndex === -1) return;
    onReorderTasks(arrayMove(tasks, oldIndex, newIndex));
  };

  const filteredTasks = tasks.filter((t) => {
    if (filter === "open") return !t.completed;
    if (filter === "done") return !!t.completed;
    return true;
  });

  const openCount = tasks.filter((t) => !t.completed).length;

  return (
    <div data-tour="tasks" className="space-y-2.5">
      {/* Section Header with Filter Tabs (Hidden when tasks is empty) */}
      <div className="flex items-center justify-between px-1 min-h-[36px]">
        <div className="flex items-center gap-2">
          <h3 className="text-[15px] font-extrabold text-text uppercase tracking-wider">
            Tasks
          </h3>
          {openCount > 0 && (
            <span className="text-[11px] font-bold px-2 py-0.5 rounded-pill bg-primary-subtle text-primary">
              {openCount}
            </span>
          )}
        </div>

        {/* Filter Tabs — Only visible once at least 1 task exists */}
        {tasks.length > 0 && (
          <div className="flex items-center gap-0.5 bg-surface-muted px-0.5 py-0.5 rounded border border-border">
            {["all", "open", "done"].map((f) => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                className={`px-2 py-0.5 rounded text-[10px] font-semibold capitalize transition-all focus-visible:outline-primary ${
                  filter === f
                    ? "bg-primary text-on-primary shadow-sm"
                    : "text-text-secondary hover:text-text hover:bg-surface"
                }`}
                aria-pressed={filter === f}
              >
                {f}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Inline Task Creation directly on Home */}
      <InlineTaskInput onAddTask={onAddTask} />

      {/* Task List */}
      {filteredTasks.length === 0 ? (
        <div className="ascend-card p-4 text-center">
          {filter === "done" ? (
            <p className="text-[12px] text-text-muted">No completed tasks yet.</p>
          ) : (
            <div className="flex flex-col items-center justify-center py-1">
              <CheckCircle2 size={24} className="text-primary mb-1 opacity-80" />
              <p className="text-[13px] font-semibold text-text">All caught up!</p>
              <p className="text-[11px] text-text-muted">No pending tasks for today.</p>
            </div>
          )}
        </div>
      ) : (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <SortableContext
            items={filteredTasks.map(getTaskDragId).filter(Boolean)}
            strategy={verticalListSortingStrategy}
          >
            <div className="space-y-1.5">
              {filteredTasks.map((task) => (
                <TaskRow
                  key={task.id || task.taskId || `${task.source}-${task.title}`}
                  item={task}
                  dragId={getTaskDragId(task)}
                  onToggle={onToggleTask}
                  onUpdate={onUpdateTask}
                  onDelete={onDeleteTask}
                />
              ))}
            </div>
          </SortableContext>
        </DndContext>
      )}
    </div>
  );
}
