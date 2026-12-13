import StatusLabel from "../components/StatusLabel";
import { useEffect, useState } from "react";
import { Plus, Trash2, Pencil, X, Check, GripVertical } from "lucide-react";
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
    useSortable,
    verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { listTodos, createTodo, updateTodo, toggleTodo, deleteTodo, reorderTodos } from "../api/todos";


const PRIORITIES = [
    { id: "LOW", label: "Low", color: "var(--green)" },
    { id: "MEDIUM", label: "Medium", color: "var(--blue)" },
    { id: "HIGH", label: "High", color: "var(--red)" },
];

const EMPTY_FORM = { title: "", notes: "", dueDate: "", priority: "MEDIUM", tagsText: "" };
const toTags = (text) => text.split(",").map((t) => t.trim()).filter(Boolean);

function SortableTodoCard({ id, isEditing, children }) {
    const {
        attributes,
        listeners,
        setNodeRef,
        transform,
        transition,
        isDragging,
    } = useSortable({ id, disabled: isEditing });

    const style = {
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.5 : 1,
        background: "var(--surface)",
        border: "1px solid var(--border)",
    };

    return (
        <div ref={setNodeRef} style={style} className="rounded-xl px-4 py-3 group">
            {children({ attributes, listeners })}
        </div>
    );
}

export default function Todos() {
    const [todos, setTodos] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [filter, setFilter] = useState("open"); // "open" | "done" | "all"
    const [form, setForm] = useState(EMPTY_FORM);
    const [creating, setCreating] = useState(false);
    const [editingId, setEditingId] = useState(null);
    const [editForm, setEditForm] = useState(EMPTY_FORM);
    const [showCreateForm, setShowCreateForm] = useState(false);

    const sensors = useSensors(
        useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
        useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
    );

    const handleDragEnd = async ({ active, over }) => {
        if (!over || active.id === over.id) return;
        const oldIndex = todos.findIndex((t) => t.id === active.id);
        const newIndex = todos.findIndex((t) => t.id === over.id);
        if (oldIndex === -1 || newIndex === -1) return;

        const reordered = arrayMove(todos, oldIndex, newIndex);
        setTodos(reordered);
        try {
            await reorderTodos(reordered.map((t) => t.id));
        } catch {
            setError("Couldn't save the new task order.");
            load();
        }
    };
    const load = () => {
        setLoading(true);
        const params = filter === "all" ? {} : { completed: filter === "done" };
        listTodos(params)
            .then(setTodos)
            .catch((err) => {
                console.error("Todos load failed", err.response?.status, err.response?.data || err.message);
                setError(err.response?.data?.message || "Couldn't load your to-dos.");
            })
            .finally(() => setLoading(false));
    };

    useEffect(load, [filter]);

    const submitCreate = async (e) => {
        e.preventDefault();
        setCreating(true);
        setError("");
        try {
            const created = await createTodo({
                title: form.title,
                notes: form.notes || null,
                dueDate: form.dueDate || null,
                priority: form.priority,
                tags: toTags(form.tagsText),
            });
            console.log("Todo created", created);
            setForm(EMPTY_FORM);
            setShowCreateForm(false);
            load();
        } catch (err) {
            console.error("Todo create failed", err.response?.status, err.response?.data || err.message);
            setError(err.response?.status === 401
                ? "Your session looks invalid or expired. Please log in again."
                : (err.response?.data?.message || "Couldn't create that task."));
        } finally {
            setCreating(false);
        }
    };

    const startEdit = (t) => {
        setEditingId(t.id);
        setEditForm({
            title: t.title,
            notes: t.notes || "",
            dueDate: t.dueDate || "",
            priority: t.priority,
            tagsText: (t.tags || []).join(", "),
        });
    };

    const submitEdit = async (id) => {
        try {
            const updated = await updateTodo(id, {
                title: editForm.title,
                notes: editForm.notes,
                dueDate: editForm.dueDate || null,
                priority: editForm.priority,
                tags: toTags(editForm.tagsText),
            });
            console.log("Todo updated", updated);
            setEditingId(null);
            load();
        } catch {
            setError("Couldn't save those changes.");
        }
    };

    const handleToggle = async (id) => {
        try {
            const updated = await toggleTodo(id);
            console.log("Todo toggled", updated);
            load();
        } catch {
            setError("Couldn't update that task.");
        }
    };

    const remove = async (id) => {
        try {
            await deleteTodo(id);
            console.log("Todo deleted", id);
            load();
        } catch {
            setError("Couldn't remove that task.");
        }
    };

    return (
        <div className="pt-6 grid gap-6 pb-10 max-w-2xl mx-auto">
            <header className="grid gap-4 border-b pb-4" style={{ borderColor: "var(--border)" }}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                        <h1 className="font-display text-2xl font-bold">Tasks</h1>
                        <p className="mt-1 text-sm" style={{ color: "var(--text-muted)" }}>
                            Tasks due today also appear on the Dashboard.
                        </p>
                    </div>
                    {!showCreateForm && (
                        <button
                            type="button"
                            onClick={() => setShowCreateForm(true)}
                            className="flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold"
                            style={{ background: "var(--accent)", color: "var(--accent-fg)" }}
                        >
                            <Plus size={16} aria-hidden="true" /> Add task
                        </button>
                    )}
                </div>
                <div className="flex flex-wrap gap-2" role="group" aria-label="Filter tasks">
                    {[["open", "Open"], ["done", "Done"], ["all", "All"]].map(([id, label]) => (
                        <button
                            key={id}
                            type="button"
                            onClick={() => setFilter(id)}
                            aria-pressed={filter === id}
                            className="rounded-lg border px-3 py-1.5 text-sm"
                            style={{
                                background: filter === id ? "var(--surface-2)" : "var(--surface)",
                                color: filter === id ? "var(--accent)" : "var(--text-muted)",
                                borderColor: filter === id ? "var(--accent)" : "var(--border)",
                            }}
                        >
                            {label}
                        </button>
                    ))}
                </div>
            </header>

            {error && (
                <p className="text-sm px-3 py-2 rounded-xl" style={{ background: "var(--danger-soft)", color: "var(--red)" }}>{error}</p>
            )}

            {showCreateForm && (
                <form
                    onSubmit={submitCreate}
                    className="rounded-3xl p-5 grid gap-3"
                    style={{
                        background: "var(--surface)",
                        border: "1px solid var(--border)"
                    }}
                >
                    <h2 className="font-display text-lg font-bold" style={{ color: "var(--text)" }}>
                        Create task
                    </h2>

                    <input
                        autoFocus
                        required
                        aria-label="Task title"
                        placeholder="Task title"
                        value={form.title}
                        onChange={(e) => setForm({ ...form, title: e.target.value })}
                        className="px-3 py-2.5 rounded-xl text-sm outline-none"
                        style={{ background: "var(--surface-2)", border: "1px solid var(--border)", color: "var(--text)" }}
                    />
                    <textarea
                        rows={3}
                        placeholder="Notes"
                        value={form.notes}
                        onChange={(e) => setForm({ ...form, notes: e.target.value })}
                        className="px-3 py-2.5 rounded-xl text-sm outline-none resize-none"
                        style={{ background: "var(--surface-2)", border: "1px solid var(--border)", color: "var(--text)" }}
                    />
                    <div className="flex flex-wrap gap-2">
                        <input
                            type="date"
                            value={form.dueDate}
                            onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
                            className="px-3 py-2.5 rounded-xl text-sm outline-none"
                            style={{ background: "var(--surface-2)", border: "1px solid var(--border)", color: "var(--text)" }}
                        />
                        <select
                            value={form.priority}
                            onChange={(e) => setForm({ ...form, priority: e.target.value })}
                            className="px-3 py-2.5 rounded-xl text-sm outline-none"
                            style={{ background: "var(--surface-2)", border: "1px solid var(--border)", color: "var(--text)" }}
                        >
                            {PRIORITIES.map((p) => (
                                <option key={p.id} value={p.id}>{p.label}</option>
                            ))}
                        </select>
                    </div>
                    <input
                        placeholder="Tags, comma separated"
                        value={form.tagsText}
                        onChange={(e) => setForm({ ...form, tagsText: e.target.value })}
                        className="px-3 py-2.5 rounded-xl text-sm outline-none"
                        style={{ background: "var(--surface-2)", border: "1px solid var(--border)", color: "var(--text)" }}
                    />

                    <div className="flex gap-3 mt-2">
                        <button
                            type="submit"
                            disabled={creating}
                            className="px-5 py-2.5 rounded-full font-semibold"
                            style={{
                                background: "var(--accent)",
                                color: "var(--accent-fg)"
                            }}
                        >
                            {creating ? "Creating..." : "Create task"}
                        </button>

                        <button
                            type="button"
                            onClick={() => {
                                setShowCreateForm(false);
                                setForm(EMPTY_FORM);
                            }}
                            className="px-5 py-2.5 rounded-full"
                            style={{
                                background: "var(--surface-2)",
                                color: "var(--text)"
                            }}
                        >
                            Cancel
                        </button>
                    </div>
                </form>
            )}

            {loading ? (
                <p style={{ color: "var(--text-muted)" }}>Loading…</p>
            ) : todos.length === 0 ? (
                <p style={{ color: "var(--text-muted)" }}>Nothing here yet.</p>
            ) : (
                <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
                    <SortableContext items={todos.map((t) => t.id)} strategy={verticalListSortingStrategy}>
                        <div className="grid gap-2">
                            {todos.map((t) => {
                                const isEditing = editingId === t.id;
                                const priority = PRIORITIES.find(option => option.id === t.priority)?.label;
                                return (
                                    <SortableTodoCard key={t.id} id={t.id} isEditing={isEditing}>
                                        {({ attributes, listeners }) =>
                                            isEditing ? (
                                                <div className="grid gap-2">
                                                    <input
                                                        value={editForm.title}
                                                        onChange={(e) => setEditForm({ ...editForm, title: e.target.value })}
                                                        className="px-3 py-2 rounded-lg text-sm outline-none"
                                                        style={{ background: "var(--surface-2)", border: "1px solid var(--border)", color: "var(--text)" }}
                                                    />
                                                    <textarea
                                                        rows={2}
                                                        value={editForm.notes}
                                                        onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })}
                                                        className="px-3 py-2 rounded-lg text-sm outline-none resize-none"
                                                        style={{ background: "var(--surface-2)", border: "1px solid var(--border)", color: "var(--text)" }}
                                                    />
                                                    <div className="flex flex-wrap items-center gap-2">
                                                        <input
                                                            type="date"
                                                            value={editForm.dueDate}
                                                            onChange={(e) => setEditForm({ ...editForm, dueDate: e.target.value })}
                                                            className="px-3 py-2 rounded-lg text-sm outline-none"
                                                            style={{ background: "var(--surface-2)", border: "1px solid var(--border)", color: "var(--text)" }}
                                                        />
                                                        <select
                                                            value={editForm.priority}
                                                            onChange={(e) => setEditForm({ ...editForm, priority: e.target.value })}
                                                            className="px-3 py-2 rounded-lg text-sm outline-none"
                                                            style={{ background: "var(--surface-2)", border: "1px solid var(--border)", color: "var(--text)" }}
                                                        >
                                                            {PRIORITIES.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
                                                        </select>
                                                        <input
                                                            placeholder="Tags, comma separated"
                                                            value={editForm.tagsText}
                                                            onChange={(e) => setEditForm({ ...editForm, tagsText: e.target.value })}
                                                            className="flex-1 min-w-[140px] px-3 py-2 rounded-lg text-sm outline-none"
                                                            style={{ background: "var(--surface-2)", border: "1px solid var(--border)", color: "var(--text)" }}
                                                        />
                                                        <div className="flex items-center gap-1.5 ml-auto">
                                                            <button type="button" onClick={() => submitEdit(t.id)} className="p-1.5 rounded-lg" style={{ background: "var(--success-soft)" }} aria-label="Save">
                                                                <Check size={15} color="var(--green)" />
                                                            </button>
                                                            <button type="button" onClick={() => setEditingId(null)} className="p-1.5 rounded-lg" style={{ background: "var(--surface-2)" }} aria-label="Cancel">
                                                                <X size={15} style={{ color: "var(--text-muted)" }} />
                                                            </button>
                                                        </div>
                                                    </div>
                                                </div>
                                            ) : (
                                                <div className="flex items-start gap-2.5">
                                                    <button
                                                        type="button"
                                                        {...attributes}
                                                        {...listeners}
                                                        className="mt-0.5 p-0.5 rounded cursor-grab active:cursor-grabbing opacity-40 group-hover:opacity-100 transition-opacity shrink-0 touch-none"
                                                        style={{ color: "var(--text-muted)" }}
                                                        aria-label="Drag task"
                                                    >
                                                        <GripVertical size={15} />
                                                    </button>
                                                    <button type="button" onClick={() => handleToggle(t.id)} className="mt-0.5 shrink-0" aria-label="Toggle complete">
                                                        <div
                                                            className="w-5 h-5 rounded-md flex items-center justify-center"
                                                            style={{ border: `2px solid ${t.completed ? "var(--green)" : "var(--border)"}`, background: t.completed ? "var(--green)" : "transparent" }}
                                                        >
                                                            {t.completed && <Check size={13} color="var(--bg)" />}
                                                        </div>
                                                    </button>
                                                    <div className="flex-1 min-w-0">
                                                        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                                                            <p className={`min-w-0 break-words text-base font-semibold ${t.completed ? "line-through" : ""}`}>
                                                                {t.title}
                                                            </p>
                                                            <StatusLabel tone={t.completed ? "green" : undefined}>{t.completed ? "Done" : "Pending"}</StatusLabel>
                                                        </div>
                                                        {(t.dueDate || priority || t.tags?.length > 0) && (
                                                            <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs" style={{ color: "var(--text-muted)" }}>
                                                                {t.dueDate && <span>Due <time dateTime={t.dueDate}>{t.dueDate}</time></span>}
                                                                {priority && <span>{priority} priority</span>}
                                                                {(t.tags || []).map(tag => <span key={tag} className="break-all">#{tag}</span>)}
                                                            </div>
                                                        )}
                                                        {t.notes && <p className="mt-1 break-words text-sm" style={{ color: "var(--text-muted)" }}>{t.notes}</p>}
                                                    </div>
                                                    <button type="button" onClick={() => startEdit(t)} className="p-1.5 rounded-lg shrink-0" style={{ color: "var(--text-muted)" }} aria-label="Edit">
                                                        <Pencil size={15} />
                                                    </button>
                                                    <button type="button" onClick={() => remove(t.id)} className="p-1.5 rounded-lg shrink-0" style={{ color: "var(--red)" }} aria-label="Delete">
                                                        <Trash2 size={15} />
                                                    </button>
                                                </div>
                                            )
                                        }
                                    </SortableTodoCard>
                                );
                            })}
                        </div>
                    </SortableContext>
                </DndContext>
            )}
        </div>
    );
}
