import React, { useState, useEffect, useCallback, useRef } from "react";
import { useAuth } from "../context/AuthContext";
import Header from "../components/layout/Header";
import TodayProgressCard from "../components/dashboard/TodayProgressCard";
import HabitQuickStrip from "../components/dashboard/HabitQuickStrip";
import TaskSection from "../components/dashboard/TaskSection";
import ProjectSummaryRow from "../components/dashboard/ProjectSummaryRow";
import HabitModal from "../components/habits/HabitModal";
import ProjectDetailModal from "../components/projects/ProjectDetailModal";
import OnboardingTour, { ONBOARDING_STORAGE_KEY } from "../components/onboarding/OnboardingTour";
import { UndoDeleteNotices, useUndoDelete } from "../components/common/UndoDelete";
import { storage } from "../lib/storage";
import { getToday } from "../api/days";
import { markHabitLog, deleteHabit } from "../api/habits";
import {
  getTodayTodos,
  quickCreateTodo,
  createTodo,
  toggleTodo,
  updateTodo,
  deleteTodo,
  reorderTodos,
  toggleChecklistItemFromToday,
} from "../api/todos";
import { listProjects, createProject, deleteChecklistItem } from "../api/projects";
import { Loader2, RefreshCw } from "lucide-react";

function deletionKey(item) {
  if (item.source === "CHECKLIST") return `checklist-${item.itemId}`;
  if (item.source === "MILESTONE") return null;
  return `task-${item.id || item.taskId}`;
}

export default function HomeDashboard() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [todayData, setTodayData] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [projects, setProjects] = useState([]);
  const projectRequest = useRef(0);
  const checklistRequests = useRef(new Set());
  const [error, setError] = useState("");
  const { entries: deletions, scheduleDelete, undoDelete, error: deleteError, dismissError } = useUndoDelete();

  // Modals
  const [isHabitModalOpen, setIsHabitModalOpen] = useState(false);
  const [selectedHabit, setSelectedHabit] = useState(null);
  const [selectedProject, setSelectedProject] = useState(null);
  const [tourOpen, setTourOpen] = useState(false);
  const [tourReady, setTourReady] = useState(false);

  useEffect(() => {
    let active = true;
    storage.get(ONBOARDING_STORAGE_KEY).then((completed) => {
      if (active && !completed) setTourOpen(true);
      if (active) setTourReady(true);
    }).catch((err) => {
      console.error("Failed to load onboarding state:", err);
      if (active) setTourReady(true);
    });
    return () => { active = false; };
  }, []);

  const loadProjects = useCallback(async () => {
    const request = ++projectRequest.current;
    try {
      const summaries = await listProjects();
      if (request === projectRequest.current) setProjects(summaries);
    } catch (err) {
      console.error("Failed to load projects:", err);
    }
  }, []);

  // Load all dashboard data in parallel from the backend
  const loadDashboardData = useCallback(async (isSilent = false) => {
    if (!isSilent) setLoading(true);
    else setRefreshing(true);
    setError("");

    try {
      const [todayRes, todosRes] = await Promise.all([
        getToday().catch((e) => {
          console.error("Failed to load today data:", e);
          return null;
        }),
        getTodayTodos().catch((e) => {
          console.error("Failed to load todos:", e);
          return [];
        }),
        loadProjects(),
      ]);

      if (todayRes) setTodayData(todayRes);
      if (todosRes) setTasks(todosRes);
    } catch (err) {
      setError("Failed to sync data with Ascend server. Please check your connection.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [loadProjects]);

  useEffect(() => {
    loadDashboardData();
  }, [loadDashboardData]);

  // Habit 1-click status cycling
  const handleCycleHabitStatus = async (habitId, newStatus) => {
    // Optimistic UI update
    setTodayData((prev) => {
      if (!prev) return prev;
      const updatedHabits = prev.habits.map((h) =>
        h.habitId === habitId ? { ...h, status: newStatus } : h
      );
      const completed = updatedHabits.filter((h) => h.status === "COMPLETED").length;
      const total = updatedHabits.length;
      const pct = total === 0 ? 0 : Math.round((completed * 100) / total);

      return {
        ...prev,
        habits: updatedHabits,
        completedCount: completed,
        completionPercentage: pct,
      };
    });

    try {
      await markHabitLog(habitId, { status: newStatus });
    } catch (err) {
      console.error("Failed to mark habit status:", err);
      // Revert on error
      loadDashboardData(true);
    }
  };

  const handleEditHabit = (habit) => {
    setSelectedHabit(habit);
    setIsHabitModalOpen(true);
  };

  const handleDeleteHabit = async (habit) => {
    const habitId = habit?.habitId || habit?.id;
    if (!habitId || !window.confirm(`Delete “${habit.title}”?`)) return;

    setTodayData((prev) =>
      prev
        ? {
            ...prev,
            habits: (prev.habits || []).filter((item) => (item.habitId || item.id) !== habitId),
          }
        : prev
    );
    try {
      await deleteHabit(habitId);
      await loadDashboardData(true);
    } catch (err) {
      console.error("Failed to delete habit:", err);
      await loadDashboardData(true);
      setError("Could not delete habit. Please try again.");
    }
  };

  // Inline Task Creation directly on Home
  const handleAddTask = async ({ title, priority, dueDate }) => {
    try {
      if (!dueDate) {
        // Quick add creates task for today
        const created = await quickCreateTodo(title, priority);
        setTasks((prev) => [created, ...prev]);
      } else {
        const created = await createTodo({ title, priority, dueDate });
        setTasks((prev) => [created, ...prev]);
      }
    } catch (err) {
      console.error("Failed to create task:", err);
      setError("Could not add task. Please try again.");
    }
  };

  // 1-Click Task Toggle
  const handleToggleTask = async (item) => {
    if (item.source === "CHECKLIST") {
      if (checklistRequests.current.has(item.itemId)) return;
      checklistRequests.current.add(item.itemId);
      setChecklistTaskCompletion(item.itemId, !item.completed);
      try {
        await toggleChecklistItemFromToday(item.projectId, item.milestoneId, item.itemId);
        void loadProjects();
      } catch (err) {
        console.error("Checklist toggle failed:", err);
        setChecklistTaskCompletion(item.itemId, item.completed);
        setError("Could not update the checklist item. Please try again.");
      } finally {
        checklistRequests.current.delete(item.itemId);
      }
      return;
    }

    const taskId = item.id || item.taskId;
    // Optimistic toggle
    setTasks((prev) =>
      prev.map((t) =>
        (t.id || t.taskId) === taskId ? { ...t, completed: !t.completed } : t
      )
    );

    try {
      await toggleTodo(taskId);
    } catch (err) {
      console.error("Todo toggle failed:", err);
      loadDashboardData(true);
    }
  };

  // Update Task
  const handleUpdateTask = async (taskId, payload) => {
    try {
      const updated = await updateTodo(taskId, payload);
      setTasks((prev) =>
        prev.map((t) => ((t.id || t.taskId) === taskId ? { ...t, ...updated } : t))
      );
    } catch (err) {
      console.error("Task update failed:", err);
    }
  };

  const setChecklistTaskCompletion = (itemId, completed) => {
    setTasks((current) => current.map((task) => (
      task.source === "CHECKLIST" && task.itemId === itemId ? { ...task, completed } : task
    )));
  };

  const handleDeleteTask = (taskId) => {
    scheduleDelete(`task-${taskId}`, "Task", () => deleteTodo(taskId));
  };

  const handleDeleteChecklistItem = (projectId, milestoneId, itemId) => {
    scheduleDelete(`checklist-${itemId}`, "Checklist item", async () => {
      await deleteChecklistItem(projectId, milestoneId, itemId);
      void loadProjects();
    });
  };

  const handleReorderTasks = async (reorderedTasks) => {
    const reordered = reorderedTasks.values();
    const nextTasks = tasks
      .filter((task) => deletions.get(deletionKey(task))?.phase !== "deleted")
      .map((task) => deletions.has(deletionKey(task)) ? task : (reordered.next().value ?? task));
    setTasks(nextTasks);
    const orderedIds = nextTasks
      .filter((t) => t.source === "TASK" || (!t.source && (t.id || t.taskId)))
      .map((t) => t.taskId || t.id);
    if (orderedIds.length === 0) return;
    try {
      await reorderTodos(orderedIds);
    } catch (err) {
      console.error("Task reorder failed:", err);
      loadDashboardData(true);
    }
  };

  const handleCreateProject = async (payload) => {
    try {
      await createProject(payload);
      await loadDashboardData(true);
    } catch (err) {
      console.error("Project creation failed:", err);
      setError("Failed to create project.");
    }
  };

  const visibleTasks = tasks.filter((task) => !deletions.has(deletionKey(task)));
  const pendingTasks = visibleTasks.filter((t) => !t.completed).length;
  const completedTasks = visibleTasks.filter((t) => !!t.completed).length;
  const deletionNotices = (deleteError || [...deletions.values()].some((entry) => entry.phase === "undoable")) && (
    <UndoDeleteNotices entries={deletions} onUndo={undoDelete} error={deleteError} onDismiss={dismissError} />
  );

  return (
    <div className="min-h-screen bg-page flex flex-col pb-8">
      {/* Top Header */}
      <Header
        todayDate={todayData?.date}
        streak={user?.currentStreak || user?.streak || 0}
        onHelp={() => setTourOpen(true)}
      />

      {/* Main Content Area */}
      <main className="flex-1 px-3 py-3 space-y-4 max-w-lg mx-auto w-full">
        {error && (
          <div className="p-2.5 rounded bg-danger-surface text-danger text-xs font-semibold flex items-center justify-between">
            <span>{error}</span>
            <button
              onClick={() => loadDashboardData(true)}
              className="underline text-[11px]"
            >
              Retry
            </button>
          </div>
        )}

        {loading ? (
          <div className="flex flex-col items-center justify-center py-20 text-primary">
            <Loader2 size={30} className="animate-spin" />
            <span className="text-[12px] font-semibold text-text-muted mt-2">
              Syncing with Ascend...
            </span>
          </div>
        ) : (
          <>
            {/* 1. Today's Progress Card */}
            <TodayProgressCard
              completionPct={todayData?.completionPercentage || 0}
              completedHabits={todayData?.completedCount || 0}
              totalHabits={todayData?.totalCount || 0}
              pendingTasksCount={pendingTasks}
              completedTasksCount={completedTasks}
            />

            {/* 2. Habits Quick Strip (1-click status cycling) */}
            <HabitQuickStrip
              habits={todayData?.habits || []}
              onCycleStatus={handleCycleHabitStatus}
              onEditHabit={handleEditHabit}
              onDeleteHabit={handleDeleteHabit}
              onOpenAddHabit={() => {
                setSelectedHabit(null);
                setIsHabitModalOpen(true);
              }}
            />

            {/* 3. Tasks Management directly on Home */}
            <TaskSection
              tasks={visibleTasks}
              onAddTask={handleAddTask}
              onToggleTask={handleToggleTask}
              onUpdateTask={handleUpdateTask}
              onDeleteTask={handleDeleteTask}
              onReorderTasks={handleReorderTasks}
            />

            {/* 4. Active projects */}
            <ProjectSummaryRow
              projects={projects}
              onSelectProject={(proj) => setSelectedProject(proj)}
              onCreateProject={handleCreateProject}
            />

            {/* Sync Status Footer */}
            <div className="pt-2 flex items-center justify-center">
              <button
                onClick={() => loadDashboardData(true)}
                disabled={refreshing}
                className="text-[11px] text-text-muted hover:text-text flex items-center gap-1.5 transition-colors disabled:opacity-50"
              >
                <RefreshCw size={11} className={refreshing ? "animate-spin" : ""} />
                <span>{refreshing ? "Syncing..." : "Sync latest from web app"}</span>
              </button>
            </div>
          </>
        )}
      </main>

      {/* Habit Create / Edit Modal */}
      <HabitModal
        isOpen={isHabitModalOpen}
        onClose={() => setIsHabitModalOpen(false)}
        habit={selectedHabit}
        onSaved={() => loadDashboardData(true)}
        onDeleted={() => loadDashboardData(true)}
      />

      {/* Project Milestones Inspector Modal */}
      {selectedProject && (
        <ProjectDetailModal
          project={selectedProject}
          isOpen={!!selectedProject}
          onClose={() => setSelectedProject(null)}
          deletions={deletions}
          deletionNotices={deletionNotices}
          checklistRequests={checklistRequests}
          onDeleteItem={handleDeleteChecklistItem}
          onChecklistSaved={(itemId, completed) => {
            setChecklistTaskCompletion(itemId, completed);
            void loadProjects();
          }}
          onProjectUpdated={() => loadDashboardData(true)}
        />
      )}

      {tourReady && tourOpen && (
        <OnboardingTour
          projectsAvailable={projects.length > 0}
          onClose={() => setTourOpen(false)}
        />
      )}
      {!selectedProject && deletionNotices && (
        <div className="fixed inset-x-3 bottom-3 z-40 mx-auto max-w-lg">{deletionNotices}</div>
      )}
    </div>
  );
}
