import React, { useEffect, useRef, useState } from "react";

const UNDO_WINDOW_MS = 2500;

export function useUndoDelete() {
  const operations = useRef(new Map());
  const [entries, setEntries] = useState(new Map());
  const [error, setError] = useState("");

  useEffect(() => {
    const current = operations.current;
    return () => {
      for (const { timer } of current.values()) clearTimeout(timer);
      current.clear();
    };
  }, []);

  const publish = () => setEntries(new Map(operations.current));

  const scheduleDelete = (key, label, commit) => {
    if (operations.current.has(key)) return;
    setError("");

    const operation = { label, phase: "undoable" };
    operation.timer = setTimeout(async () => {
      const saving = { label, phase: "saving" };
      operations.current.set(key, saving);
      publish();
      try {
        await commit();
        if (operations.current.get(key) !== saving) return;
        // Hide the deleted row even if an earlier refresh still contains it.
        operations.current.set(key, { phase: "deleted" });
      } catch (error) {
        if (operations.current.get(key) !== saving) return;
        operations.current.delete(key);
        console.error(`${label} delete failed:`, error);
        setError(`Could not delete ${label.toLowerCase()}. The item was restored.`);
      }
      publish();
    }, UNDO_WINDOW_MS);
    operations.current.set(key, operation);
    publish();
  };

  const undoDelete = (key) => {
    const operation = operations.current.get(key);
    if (operation?.phase !== "undoable") return;
    clearTimeout(operation.timer);
    operations.current.delete(key);
    publish();
  };

  return { entries, scheduleDelete, undoDelete, error, dismissError: () => setError("") };
}

export function UndoDeleteNotices({ entries, onUndo, error, onDismiss }) {
  const undoable = [...entries].filter(([, entry]) => entry.phase === "undoable");

  return (
    <div className="grid gap-2">
      {error && (
        <div className="ascend-card flex items-center justify-between gap-3 bg-danger-surface px-3 py-2">
          <span role="alert" className="text-[12px] text-danger">{error}</span>
          <button type="button" className="shrink-0 text-[12px] font-semibold text-text" onClick={onDismiss}>
            Dismiss
          </button>
        </div>
      )}
      {undoable.map(([key, { label }]) => (
        <div key={key} className="ascend-card flex items-center justify-between gap-3 px-3 py-2 shadow-popover">
          <span role="status" className="text-[12px] font-medium text-text">{label} removed</span>
          <button type="button" className="btn-primary shrink-0 px-3 py-1 text-[12px]" onClick={() => onUndo(key)}>
            Undo
          </button>
        </div>
      ))}
    </div>
  );
}
