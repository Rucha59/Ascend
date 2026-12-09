import React, { useState } from "react";
import { FolderKanban, ChevronRight, Calendar, Plus, X } from "lucide-react";
import ProgressBar from "../common/ProgressBar";

export default function ProjectSummaryRow({
  projects = [],
  onSelectProject,
  onCreateProject,
}) {
  const [showAddForm, setShowAddForm] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [deadline, setDeadline] = useState("");
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim() || !onCreateProject) return;
    setSaving(true);
    try {
      await onCreateProject({
        name: name.trim(),
        description: description.trim() || null,
        deadline: deadline || null,
      });
      setName("");
      setDescription("");
      setDeadline("");
      setShowAddForm(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div data-tour="projects" className="space-y-2">
      <div className="flex items-center justify-between px-1">
        <div className="flex items-center gap-2">
          <h3 className="text-[15px] font-extrabold text-text uppercase tracking-wider">
            Active Projects
          </h3>
          {projects.length > 0 && (
            <span className="text-[11px] font-semibold text-text-muted">
              {projects.length}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => setShowAddForm((prev) => !prev)}
          className="w-8 h-8 min-w-[32px] min-h-[32px] rounded-md border border-border bg-surface hover:bg-surface-raised text-primary hover:text-primary-hover flex items-center justify-center transition-all shadow-sm focus-visible:outline-primary"
          title={showAddForm ? "Close" : "Add a new project"}
          aria-label={showAddForm ? "Close add project form" : "Add project"}
        >
          {showAddForm ? <X size={15} /> : <Plus size={16} />}
        </button>
      </div>

      {/* Inline Add Project Form */}
      {showAddForm && (
        <form
          onSubmit={handleSubmit}
          className="ascend-card p-3 border border-primary space-y-2"
        >
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Project name..."
            autoFocus
            required
            className="w-full bg-surface-raised border border-border text-[12px] rounded px-2.5 py-1.5 outline-none text-text placeholder-text-muted focus-visible:outline-primary"
          />
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Description (optional)"
            className="w-full bg-surface-raised border border-border text-[12px] rounded px-2.5 py-1.5 outline-none text-text placeholder-text-muted focus-visible:outline-primary"
          />
          <div className="flex items-center gap-2">
            <input
              type="date"
              value={deadline}
              onChange={(e) => setDeadline(e.target.value)}
              className="flex-1 bg-surface-raised border border-border text-[11px] rounded px-2 py-1 outline-none text-text focus-visible:outline-primary"
            />
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="text-[11px] text-text-muted hover:text-text px-2 py-1"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || !name.trim()}
              className="btn-primary text-[11px] py-1 px-3 disabled:opacity-50"
            >
              {saving ? "Adding..." : "Add"}
            </button>
          </div>
        </form>
      )}

      {projects.length === 0 ? (
        <div className="ascend-card p-4 text-center">
          <p className="text-[13px] text-text-secondary">No active projects yet.</p>
          {!showAddForm && (
            <button
              type="button"
              onClick={() => setShowAddForm(true)}
              className="btn-primary mt-2.5 text-[12px] py-1.5 px-3"
            >
              <Plus size={13} />
              <span>Create your first project</span>
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-2">
          {projects.map((proj) => {
            const totalMilestones = proj.totalMilestones || 0;
            const completedMilestones = proj.completedMilestones || 0;
            const overallPct =
              totalMilestones > 0
                ? Math.round((completedMilestones / totalMilestones) * 100)
                : 0;

            return (
              <div
                key={proj.id}
                onClick={() => onSelectProject(proj)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelectProject(proj);
                  }
                }}
                role="button"
                tabIndex={0}
                className="ascend-card p-3.5 cursor-pointer hover:border-border-strong active:scale-[0.99] transition-all focus-visible:outline-primary"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-md bg-primary-subtle text-primary flex items-center justify-center shrink-0">
                      <FolderKanban size={16} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[13px] font-bold text-text truncate">
                        {proj.name}
                      </p>
                      {proj.deadline && (
                        <p className="text-[11px] text-text-secondary font-medium flex items-center gap-1 mt-0.5">
                          <Calendar size={11} />
                          Due {proj.deadline}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center text-text-muted shrink-0">
                    <ChevronRight size={16} />
                  </div>
                </div>

                {/* 8px Progress Bar with Bold Percentage next to the bar */}
                <div className="mt-2.5">
                  <ProgressBar pct={overallPct} height={8} showLabel={true} />
                </div>

                {/* Milestone counter label */}
                <div className="mt-1.5 flex items-center justify-between text-[11px] text-text-secondary font-medium">
                  <span>
                    {completedMilestones} of {totalMilestones} milestones done
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
