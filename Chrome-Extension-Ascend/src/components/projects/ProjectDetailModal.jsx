import React, { useState, useEffect } from "react";
import Modal from "../common/Modal";
import ProgressBar from "../common/ProgressBar";
import {
  getProject,
  updateProject,
  deleteProject,
  toggleChecklistItem,
  addChecklistItem,
  updateChecklistItem,
  addMilestone,
  updateMilestone,
  deleteMilestone,
  reorderMilestones,
  reorderChecklistItems,
  moveChecklistItem,
} from "../../api/projects";
import {
  Check,
  Plus,
  Flag,
  Loader2,
  GripVertical,
  ChevronDown,
  ChevronRight,
  Pencil,
  Trash2,
  X,
} from "lucide-react";
import {
  DndContext,
  DragOverlay,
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
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";

function SortableChecklistItem({
  item,
  milestoneId,
  onToggle,
  onUpdate,
  onDelete,
  isOverlay = false,
}) {
  const isPending = item.optimistic === true;
  const isSaving = item.saving === true;
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(item.title);

  useEffect(() => {
    setTitle(item.title);
  }, [item.title]);

  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: `item-${item.id}`,
    data: { type: "item", item, milestoneId },
    disabled: editing || isOverlay || isPending || isSaving,
  });

  const style = isOverlay
    ? { boxShadow: "0 8px 20px rgba(0,0,0,0.22)" }
    : {
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.35 : 1,
      };

  const handleSave = (e) => {
    e?.preventDefault();
    if (!title.trim()) return;
    onUpdate(milestoneId, item.id, title.trim());
    setEditing(false);
  };

  return (
    <div
      ref={isOverlay ? undefined : setNodeRef}
      style={style}
      onClick={() => !isOverlay && !editing && !isPending && !isSaving && onToggle(milestoneId, item.id, item.completed)}
      className={`group flex items-center gap-1.5 py-1 px-1.5 rounded text-xs transition-colors ${
        isPending ? "opacity-60 cursor-wait" : "cursor-pointer"
      } ${
        isOverlay ? "bg-surface border border-primary" : "hover:bg-surface-raised"
      }`}
    >
      <button
        type="button"
        {...(isOverlay ? {} : attributes)}
        {...(isOverlay ? {} : listeners)}
        onClick={(e) => e.stopPropagation()}
        className="p-0.5 rounded cursor-grab active:cursor-grabbing text-text-muted opacity-40 group-hover:opacity-100 transition-opacity shrink-0 touch-none"
        aria-label="Drag checklist item"
      >
        <GripVertical size={12} />
      </button>

      <button
        type="button"
        disabled={isOverlay || editing || isPending || isSaving}
        aria-label={`Complete ${item.title}`}
        aria-pressed={item.completed}
        onClick={(e) => {
          e.stopPropagation();
          onToggle(milestoneId, item.id, item.completed);
        }}
        className={`w-3.5 h-3.5 rounded flex items-center justify-center shrink-0 border transition-all ${
          item.completed
            ? "bg-primary border-primary text-on-primary"
            : "border-border-strong bg-surface"
        }`}
      >
        {item.completed && <Check size={10} strokeWidth={3} />}
      </button>

      {editing ? (
        <form
          onSubmit={handleSave}
          onClick={(e) => e.stopPropagation()}
          className="flex-1 flex items-center gap-1 min-w-0"
        >
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                setTitle(item.title);
                setEditing(false);
              }
            }}
            autoFocus
            className="flex-1 min-w-0 bg-surface-raised border border-primary rounded px-1.5 py-0.5 text-[11px] text-text outline-none"
          />
          <button
            type="submit"
            className="p-0.5 text-primary hover:bg-surface-muted rounded"
            aria-label="Save item"
          >
            <Check size={12} />
          </button>
          <button
            type="button"
            onClick={() => {
              setTitle(item.title);
              setEditing(false);
            }}
            className="p-0.5 text-text-muted hover:text-text rounded"
            aria-label="Cancel edit"
          >
            <X size={12} />
          </button>
        </form>
      ) : (
        <>
          <span
            className={`flex-1 truncate ${
              item.completed ? "line-through text-text-muted" : "text-text"
            }`}
          >
            {item.title}
          </span>
          {!isOverlay && !isPending && !isSaving && (
            <div
              className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity shrink-0"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => setEditing(true)}
                className="p-1 rounded text-text-muted hover:text-text hover:bg-surface-muted"
                aria-label="Edit checklist item"
                title="Edit"
              >
                <Pencil size={11} />
              </button>
              <button
                type="button"
                onClick={() => onDelete(milestoneId, item.id)}
                className="p-1 rounded text-danger hover:bg-danger-surface"
                aria-label="Delete checklist item"
                title="Delete"
              >
                <Trash2 size={11} />
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function SortableMilestoneCard({
  ms,
  newItemTitle,
  setNewItemTitle,
  onToggleItem,
  onAddItem,
  onUpdateItem,
  onDeleteItem,
  onUpdateMilestone,
  onDeleteMilestone,
  isItemDragOver = false,
  isOverlay = false,
}) {
  const [isExpanded, setIsExpanded] = useState(false);
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [msForm, setMsForm] = useState({
    name: ms.name,
    dueDate: ms.dueDate || "",
  });

  useEffect(() => {
    setMsForm({ name: ms.name, dueDate: ms.dueDate || "" });
  }, [ms.name, ms.dueDate]);

  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: `milestone-${ms.id}`,
    data: { type: "milestone", milestone: ms },
    disabled: editing || isOverlay,
  });

  const style = isOverlay
    ? { boxShadow: "0 12px 28px rgba(0,0,0,0.25)" }
    : {
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.35 : 1,
      };

  const items = ms.checklistItems || [];

  const handleSaveMilestone = (e) => {
    e?.preventDefault();
    if (!msForm.name.trim()) return;
    onUpdateMilestone(ms.id, {
      name: msForm.name.trim(),
      dueDate: msForm.dueDate || null,
    });
    setEditing(false);
  };

  return (
    <div
      ref={isOverlay ? undefined : setNodeRef}
      style={style}
      className={`ascend-card p-3 border space-y-2 transition-colors ${
        isItemDragOver ? "border-primary border-dashed bg-primary-subtle/20" : "border-border"
      }`}
    >
      {editing ? (
        <form
          onSubmit={handleSaveMilestone}
          onClick={(e) => e.stopPropagation()}
          className="space-y-2"
        >
          <input
            type="text"
            value={msForm.name}
            onChange={(e) => setMsForm({ ...msForm, name: e.target.value })}
            placeholder="Milestone name"
            autoFocus
            className="w-full bg-surface-raised border border-primary rounded px-2 py-1 text-[12px] text-text outline-none"
          />
          <div className="flex items-center gap-2">
            <input
              type="date"
              value={msForm.dueDate}
              onChange={(e) => setMsForm({ ...msForm, dueDate: e.target.value })}
              className="flex-1 bg-surface-raised border border-border rounded px-2 py-1 text-[11px] text-text outline-none"
            />
            <button
              type="button"
              onClick={() => {
                setMsForm({ name: ms.name, dueDate: ms.dueDate || "" });
                setEditing(false);
              }}
              className="text-[11px] text-text-muted hover:text-text px-2 py-1"
            >
              Cancel
            </button>
            <button type="submit" className="btn-primary text-[11px] py-1 px-2.5">
              Save
            </button>
          </div>
        </form>
      ) : (
        <div
          onClick={() => !isOverlay && setIsExpanded((prev) => !prev)}
          className="flex items-center justify-between gap-2 cursor-pointer select-none"
        >
          <div className="flex items-center gap-1.5 min-w-0">
            <button
              type="button"
              {...(isOverlay ? {} : attributes)}
              {...(isOverlay ? {} : listeners)}
              onClick={(e) => e.stopPropagation()}
              className="p-0.5 rounded cursor-grab active:cursor-grabbing text-text-muted opacity-50 hover:opacity-100 shrink-0 touch-none"
              aria-label="Drag milestone"
            >
              <GripVertical size={13} />
            </button>
            {isExpanded ? (
              <ChevronDown size={14} className="text-text-muted shrink-0" />
            ) : (
              <ChevronRight size={14} className="text-text-muted shrink-0" />
            )}
            <Flag size={13} className="text-primary shrink-0" />
            <div className="min-w-0">
              <span className="text-[13px] font-bold text-text truncate block">
                {ms.name}
              </span>
              {ms.dueDate && (
                <span className="text-[10px] text-text-muted block">
                  Due {ms.dueDate}
                </span>
              )}
            </div>
          </div>

          <div
            className="flex items-center gap-1 shrink-0"
            onClick={(e) => e.stopPropagation()}
          >
            <span className="text-[10px] font-semibold text-text-secondary bg-surface-muted px-1.5 py-0.5 rounded">
              {ms.completedItems || 0}/{ms.totalItems || 0}
            </span>
            {!isOverlay && (
              <>
                <button
                  type="button"
                  onClick={() => setEditing(true)}
                  className="p-1 rounded text-text-muted hover:text-text hover:bg-surface-muted"
                  aria-label="Edit milestone"
                  title="Edit milestone"
                >
                  <Pencil size={12} />
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete((prev) => !prev)}
                  className="p-1 rounded text-danger hover:bg-danger-surface"
                  aria-label="Delete milestone"
                  title="Delete milestone"
                >
                  <Trash2 size={12} />
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* Inline delete confirmation for milestone */}
      {confirmDelete && !isOverlay && (
        <div className="flex items-center justify-between gap-2 px-2 py-1.5 rounded bg-danger-surface border border-danger/40 text-[11px]">
          <span className="text-danger font-semibold">Delete milestone & items?</span>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setConfirmDelete(false)}
              className="px-2 py-0.5 rounded text-text hover:bg-surface"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                setConfirmDelete(false);
                onDeleteMilestone(ms.id);
              }}
              className="px-2 py-0.5 rounded bg-danger text-white font-semibold"
            >
              Delete
            </button>
          </div>
        </div>
      )}

      {/* Milestone items */}
      {isExpanded && !isOverlay && (
        <div className="space-y-1 pl-2 border-l border-border mt-1">
          {items.length === 0 && (
            <p className="text-[11px] text-text-muted py-0.5">
              No items yet — add or drag an item here.
            </p>
          )}
          <SortableContext
            items={items.map((i) => `item-${i.id}`)}
            strategy={verticalListSortingStrategy}
          >
            {items.map((item) => (
              <SortableChecklistItem
                key={item.id}
                item={item}
                milestoneId={ms.id}
                onToggle={onToggleItem}
                onUpdate={onUpdateItem}
                onDelete={onDeleteItem}
              />
            ))}
          </SortableContext>

          {/* Inline add item under milestone */}
          <div className="flex items-center gap-1 mt-1.5 pt-1">
            <input
              type="text"
              value={newItemTitle[ms.id] || ""}
              onChange={(e) =>
                setNewItemTitle((prev) => ({
                  ...prev,
                  [ms.id]: e.target.value,
                }))
              }
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  onAddItem(ms.id);
                }
              }}
              placeholder="Add checklist item..."
              className="flex-1 bg-surface-raised border border-border rounded px-2 py-1 text-[11px] text-text outline-none placeholder-text-muted"
            />
            <button
              type="button"
              onClick={() => onAddItem(ms.id)}
              disabled={!newItemTitle[ms.id]?.trim()}
              className="btn-primary text-[10px] py-1 px-2 shrink-0"
            >
              Add
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function ProjectDetailModal({
  project, isOpen, onClose, onProjectUpdated, deletions, deletionNotices,
  checklistRequests, onDeleteItem, onChecklistSaved,
}) {
  const [projectData, setProjectData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [newItemTitle, setNewItemTitle] = useState({});
  const [newMilestoneName, setNewMilestoneName] = useState("");
  const [showAddMilestone, setShowAddMilestone] = useState(false);
  const [activeDrag, setActiveDrag] = useState(null);
  const [overMilestoneId, setOverMilestoneId] = useState(null);
  const [pendingChecks, setPendingChecks] = useState({});
  const [checklistError, setChecklistError] = useState("");

  const [editingProject, setEditingProject] = useState(false);
  const [confirmDeleteProject, setConfirmDeleteProject] = useState(false);
  const [projectForm, setProjectForm] = useState({ name: "", description: "", deadline: "" });

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  useEffect(() => {
    if (project?.id && isOpen) {
      setEditingProject(false);
      setConfirmDeleteProject(false);
      loadDetails();
    }
  }, [project?.id, isOpen]);

  const loadDetails = async () => {
    setLoading(true);
    try {
      const data = await getProject(project.id);
      setProjectData(data);
      setProjectForm({
        name: data.name || "",
        description: data.description || "",
        deadline: data.deadline || "",
      });
    } catch (err) {
      console.error("Failed to load project details:", err);
    } finally {
      setLoading(false);
    }
  };

  const handleSaveProject = async (e) => {
    e.preventDefault();
    if (!projectForm.name.trim()) return;
    try {
      const updated = await updateProject(project.id, {
        name: projectForm.name.trim(),
        description: projectForm.description.trim() || null,
        deadline: projectForm.deadline || null,
      });
      setProjectData(updated);
      setEditingProject(false);
      onProjectUpdated?.();
    } catch (err) {
      console.error("Failed to update project:", err);
    }
  };

  const handleDeleteProject = async () => {
    try {
      await deleteProject(project.id);
      onProjectUpdated?.();
      onClose();
    } catch (err) {
      console.error("Failed to delete project:", err);
    }
  };

  const handleToggleItem = async (milestoneId, itemId, completed) => {
    if (checklistRequests.current.has(itemId)) return;
    checklistRequests.current.add(itemId);
    setChecklistError("");
    setPendingChecks((current) => ({ ...current, [itemId]: !completed }));
    try {
      const updated = await toggleChecklistItem(project.id, milestoneId, itemId);
      const saved = updated.milestones.find((milestone) => milestone.id === milestoneId)
        ?.checklistItems.find((item) => item.id === itemId);
      if (!saved) throw new Error("Checklist update response did not include the item.");
      setProjectData((current) => current && ({
        ...current,
        milestones: current.milestones.map((milestone) => ({
          ...milestone,
          checklistItems: milestone.checklistItems.map((item) => (
            item.id === itemId ? { ...item, completed: saved.completed } : item
          )),
        })),
      }));
      onChecklistSaved(itemId, saved.completed);
    } catch (err) {
      console.error("Failed to toggle item:", err);
      setChecklistError("Could not update the checklist item. Please try again.");
    } finally {
      checklistRequests.current.delete(itemId);
      setPendingChecks(({ [itemId]: _, ...current }) => current);
    }
  };

  const handleAddItem = async (milestoneId) => {
    const title = newItemTitle[milestoneId]?.trim();
    if (!title) return;

    const optimisticId = `pending-${Date.now()}`;
    const optimisticItem = {
      id: optimisticId,
      title,
      completed: false,
      position: Number.MAX_SAFE_INTEGER,
      optimistic: true,
    };

    // Render the new item immediately while the API request is in flight.
    setProjectData((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        milestones: (prev.milestones || []).map((milestone) =>
          milestone.id === milestoneId
            ? {
                ...milestone,
                checklistItems: [...(milestone.checklistItems || []), optimisticItem],
              }
            : milestone
        ),
      };
    });
    setNewItemTitle((prev) => ({ ...prev, [milestoneId]: "" }));

    try {
      await addChecklistItem(project.id, milestoneId, { title });
      // Re-fetch so the temporary row is replaced by the persisted item/id/order.
      const refreshed = await getProject(project.id);
      setProjectData(refreshed);
      onProjectUpdated?.();
    } catch (err) {
      console.error("Failed to add checklist item:", err);
      // Remove the optimistic row if the server rejected the request.
      loadDetails();
    }
  };

  const handleUpdateItem = async (milestoneId, itemId, title) => {
    try {
      const updated = await updateChecklistItem(project.id, milestoneId, itemId, { title });
      setProjectData(updated);
      onProjectUpdated?.();
    } catch (err) {
      console.error("Failed to update checklist item:", err);
    }
  };

  const handleAddMilestone = async (e) => {
    e.preventDefault();
    if (!newMilestoneName.trim()) return;

    try {
      const updated = await addMilestone(project.id, {
        name: newMilestoneName.trim(),
      });
      setProjectData(updated);
      setNewMilestoneName("");
      setShowAddMilestone(false);
      onProjectUpdated?.();
    } catch (err) {
      console.error("Failed to add milestone:", err);
    }
  };

  const handleUpdateMilestone = async (milestoneId, payload) => {
    try {
      const updated = await updateMilestone(project.id, milestoneId, payload);
      setProjectData(updated);
      onProjectUpdated?.();
    } catch (err) {
      console.error("Failed to update milestone:", err);
    }
  };

  const handleDeleteMilestone = async (milestoneId) => {
    try {
      const updated = await deleteMilestone(project.id, milestoneId);
      setProjectData(updated);
      onProjectUpdated?.();
    } catch (err) {
      console.error("Failed to delete milestone:", err);
    }
  };

  const p = projectData || project;
  const milestones = (p?.milestones || []).map((milestone) => ({
    ...milestone,
    checklistItems: milestone.checklistItems.filter((item) => deletions.get(`checklist-${item.id}`)?.phase !== "deleted"),
  }));
  const visibleMilestones = milestones.map((milestone) => {
    const checklistItems = milestone.checklistItems
      .filter((item) => !deletions.has(`checklist-${item.id}`))
      .map((item) => item.id in pendingChecks
        ? { ...item, completed: pendingChecks[item.id], saving: true }
        : item);
    const totalItems = checklistItems.length;
    const completedItems = checklistItems.filter((item) => item.completed).length;
    const progressPercent = totalItems ? Math.round(100 * completedItems / totalItems) : 0;
    return { ...milestone, checklistItems, totalItems, completedItems, progressPercent };
  });
  const overallProgress = visibleMilestones.length
    ? Math.round(visibleMilestones.reduce((sum, milestone) => sum + milestone.progressPercent, 0) / visibleMilestones.length)
    : 0;

  const handleDragStart = ({ active }) => {
    setActiveDrag(active.data.current || null);
  };

  const handleDragOver = ({ active, over }) => {
    if (!over || active.data.current?.type !== "item") {
      setOverMilestoneId(null);
      return;
    }
    const overData = over.data.current;
    if (overData?.type === "milestone") {
      setOverMilestoneId(overData.milestone.id);
    } else if (overData?.type === "item") {
      setOverMilestoneId(overData.milestoneId);
    } else {
      setOverMilestoneId(null);
    }
  };

  const handleDragEnd = async ({ active, over }) => {
    setActiveDrag(null);
    setOverMilestoneId(null);
    if (!over || !p?.id) return;

    const activeData = active.data.current;
    const overData = over.data.current;
    if (!activeData || !overData) return;

    if (activeData.type === "milestone") {
      const targetMilestoneId =
        overData.type === "milestone" ? overData.milestone.id : overData.milestoneId;
      const oldIndex = milestones.findIndex((m) => m.id === activeData.milestone.id);
      const newIndex = milestones.findIndex((m) => m.id === targetMilestoneId);
      if (oldIndex === -1 || newIndex === -1 || oldIndex === newIndex) return;

      const reordered = arrayMove(milestones, oldIndex, newIndex);
      setProjectData((prev) => (prev ? { ...prev, milestones: reordered } : prev));
      try {
        const updated = await reorderMilestones(p.id, reordered.map((m) => m.id));
        setProjectData(updated);
        onProjectUpdated?.();
      } catch (err) {
        console.error("Failed to reorder milestones:", err);
        loadDetails();
      }
      return;
    }

    if (activeData.type === "item") {
      const fromMilestoneId = activeData.milestoneId;
      const itemId = activeData.item.id;
      const toMilestoneId =
        overData.type === "item" ? overData.milestoneId : overData.milestone.id;

      const fromMs = milestones.find((m) => m.id === fromMilestoneId);
      const toMs = milestones.find((m) => m.id === toMilestoneId);
      if (!fromMs || !toMs) return;

      if (fromMilestoneId === toMilestoneId) {
        const items = fromMs.checklistItems || [];
        const oldIndex = items.findIndex((i) => i.id === itemId);
        const newIndex =
          overData.type === "item"
            ? items.findIndex((i) => i.id === overData.item.id)
            : items.length - 1;
        if (oldIndex === -1 || newIndex === -1 || oldIndex === newIndex) return;

        const reorderedItems = arrayMove(items, oldIndex, newIndex);
        setProjectData((prev) =>
          prev
            ? {
                ...prev,
                milestones: prev.milestones.map((m) =>
                  m.id === fromMilestoneId ? { ...m, checklistItems: reorderedItems } : m
                ),
              }
            : prev
        );
        try {
          const updated = await reorderChecklistItems(
            p.id,
            fromMilestoneId,
            reorderedItems.map((i) => i.id)
          );
          setProjectData(updated);
          onProjectUpdated?.();
        } catch (err) {
          console.error("Failed to reorder checklist items:", err);
          loadDetails();
        }
      } else {
        const fromItems = (fromMs.checklistItems || []).filter((i) => i.id !== itemId);
        const toItems = [...(toMs.checklistItems || [])];
        const insertIndex =
          overData.type === "item"
            ? Math.max(0, toItems.findIndex((i) => i.id === overData.item.id))
            : toItems.length;
        const movedItem = fromMs.checklistItems.find((item) => item.id === itemId);
        if (!movedItem) return;
        toItems.splice(insertIndex, 0, movedItem);

        setProjectData((prev) =>
          prev
            ? {
                ...prev,
                milestones: prev.milestones.map((m) => {
                  if (m.id === fromMilestoneId) return { ...m, checklistItems: fromItems };
                  if (m.id === toMilestoneId) return { ...m, checklistItems: toItems };
                  return m;
                }),
              }
            : prev
        );
        try {
          const updated = await moveChecklistItem(
            p.id,
            fromMilestoneId,
            itemId,
            toMilestoneId,
            insertIndex
          );
          setProjectData(updated);
          onProjectUpdated?.();
        } catch (err) {
          console.error("Failed to move checklist item:", err);
          loadDetails();
        }
      }
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={p?.name || "Project Details"}
      footer={deletionNotices}
      maxWidth="max-w-md"
    >
      {loading && !projectData ? (
        <div className="flex items-center justify-center py-8 text-primary">
          <Loader2 size={24} className="animate-spin" />
        </div>
      ) : (
        <div className="space-y-4">
          {checklistError && (
            <p role="alert" className="rounded bg-danger-surface px-3 py-2 text-xs text-danger">{checklistError}</p>
          )}
          {/* Project Progress Header + Edit/Delete */}
          <div className="bg-surface-raised p-3 rounded-md border border-border space-y-2">
            {editingProject ? (
              <form onSubmit={handleSaveProject} className="space-y-2">
                <input
                  type="text"
                  value={projectForm.name}
                  onChange={(e) => setProjectForm({ ...projectForm, name: e.target.value })}
                  placeholder="Project name"
                  autoFocus
                  required
                  className="w-full bg-surface border border-primary rounded px-2.5 py-1.5 text-[12px] text-text outline-none"
                />
                <input
                  type="text"
                  value={projectForm.description}
                  onChange={(e) => setProjectForm({ ...projectForm, description: e.target.value })}
                  placeholder="Description (optional)"
                  className="w-full bg-surface border border-border rounded px-2.5 py-1.5 text-[12px] text-text outline-none"
                />
                <div className="flex items-center gap-2">
                  <input
                    type="date"
                    value={projectForm.deadline}
                    onChange={(e) => setProjectForm({ ...projectForm, deadline: e.target.value })}
                    className="flex-1 bg-surface border border-border rounded px-2 py-1 text-[11px] text-text outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setEditingProject(false)}
                    className="text-[11px] text-text-muted hover:text-text px-2 py-1"
                  >
                    Cancel
                  </button>
                  <button type="submit" className="btn-primary text-[11px] py-1 px-3">
                    Save
                  </button>
                </div>
              </form>
            ) : (
              <>
                <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                  <span className="text-text-secondary">Overall Completion</span>
                  <div className="flex items-center gap-2">
                    <span className="text-primary font-bold">{overallProgress}%</span>
                    <button
                      type="button"
                      onClick={() => {
                        setProjectForm({
                          name: p?.name || "",
                          description: p?.description || "",
                          deadline: p?.deadline || "",
                        });
                        setEditingProject(true);
                      }}
                      className="p-1 rounded text-text-muted hover:text-text hover:bg-surface-muted"
                      aria-label="Edit project"
                      title="Edit project"
                    >
                      <Pencil size={12} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteProject((prev) => !prev)}
                      className="p-1 rounded text-danger hover:bg-danger-surface"
                      aria-label="Delete project"
                      title="Delete project"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>
                <ProgressBar pct={overallProgress} height={8} />
                {p?.description && (
                  <p className="text-[12px] text-text-muted mt-1 leading-snug">
                    {p.description}
                  </p>
                )}
                {p?.deadline && (
                  <p className="text-[11px] text-text-secondary">Due {p.deadline}</p>
                )}
              </>
            )}

            {confirmDeleteProject && (
              <div className="flex items-center justify-between gap-2 px-2.5 py-2 rounded bg-danger-surface border border-danger/40 text-[11px]">
                <span className="text-danger font-semibold">Delete this project?</span>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteProject(false)}
                    className="px-2 py-0.5 rounded text-text hover:bg-surface"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleDeleteProject}
                    className="px-2 py-0.5 rounded bg-danger text-white font-semibold"
                  >
                    Delete
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Milestones List */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-[12px] font-bold text-text uppercase tracking-wider">
                Milestones & Checklist
              </h4>
              <button
                type="button"
                onClick={() => setShowAddMilestone(true)}
                className="text-[11px] font-semibold text-primary hover:text-primary-hover flex items-center gap-1"
              >
                <Plus size={12} />
                <span>Add Milestone</span>
              </button>
            </div>

            {/* Inline Add Milestone Form */}
            {showAddMilestone && (
              <form
                onSubmit={handleAddMilestone}
                className="p-2.5 rounded-md border border-primary bg-surface space-y-2"
              >
                <input
                  type="text"
                  value={newMilestoneName}
                  onChange={(e) => setNewMilestoneName(e.target.value)}
                  placeholder="New milestone name..."
                  autoFocus
                  className="w-full bg-surface-raised border border-border text-[12px] rounded p-1.5 outline-none text-text"
                />
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowAddMilestone(false)}
                    className="text-[11px] text-text-muted hover:text-text px-2 py-1"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="btn-primary text-[11px] py-1 px-3"
                  >
                    Add
                  </button>
                </div>
              </form>
            )}

            {milestones.length === 0 ? (
              <p className="text-[12px] text-text-muted text-center py-4">
                No milestones defined for this project yet.
              </p>
            ) : (
              <DndContext
                sensors={sensors}
                collisionDetection={closestCenter}
                onDragStart={handleDragStart}
                onDragOver={handleDragOver}
                onDragEnd={handleDragEnd}
              >
                <SortableContext
                  items={milestones.map((m) => `milestone-${m.id}`)}
                  strategy={verticalListSortingStrategy}
                >
                  <div className="space-y-3">
                    {visibleMilestones.map((ms) => (
                      <SortableMilestoneCard
                        key={ms.id}
                        ms={ms}
                        newItemTitle={newItemTitle}
                        setNewItemTitle={setNewItemTitle}
                        onToggleItem={handleToggleItem}
                        onAddItem={handleAddItem}
                        onUpdateItem={handleUpdateItem}
                        onDeleteItem={(milestoneId, itemId) => onDeleteItem(project.id, milestoneId, itemId)}
                        onUpdateMilestone={handleUpdateMilestone}
                        onDeleteMilestone={handleDeleteMilestone}
                        isItemDragOver={
                          activeDrag?.type === "item" &&
                          activeDrag.milestoneId !== ms.id &&
                          overMilestoneId === ms.id
                        }
                      />
                    ))}
                  </div>
                </SortableContext>
                <DragOverlay>
                  {activeDrag?.type === "milestone" && (
                    <SortableMilestoneCard
                      ms={activeDrag.milestone}
                      newItemTitle={newItemTitle}
                      setNewItemTitle={setNewItemTitle}
                      onToggleItem={() => {}}
                      onAddItem={() => {}}
                      onUpdateItem={() => {}}
                      onDeleteItem={() => {}}
                      onUpdateMilestone={() => {}}
                      onDeleteMilestone={() => {}}
                      isOverlay
                    />
                  )}
                  {activeDrag?.type === "item" && (
                    <SortableChecklistItem
                      item={activeDrag.item}
                      milestoneId={activeDrag.milestoneId}
                      onToggle={() => {}}
                      onUpdate={() => {}}
                      onDelete={() => {}}
                      isOverlay
                    />
                  )}
                </DragOverlay>
              </DndContext>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}
