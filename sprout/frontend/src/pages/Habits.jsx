import StatusLabel from "../components/StatusLabel";
import { useEffect, useRef, useState } from "react";
import { Plus, Trash2, Pencil, X, Check, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { listHabits, createHabit, updateHabit, deleteHabit, markHabitLog } from "../api/habits";
import { getForDate } from "../api/days";
import { ICON_OPTIONS, COLOR_OPTIONS, getHabitIcon } from "../lib/habitIcons";

const DAYS_OF_WEEK = [
  { key: "MONDAY", label: "Mon" },
  { key: "TUESDAY", label: "Tue" },
  { key: "WEDNESDAY", label: "Wed" },
  { key: "THURSDAY", label: "Thu" },
  { key: "FRIDAY", label: "Fri" },
  { key: "SATURDAY", label: "Sat" },
  { key: "SUNDAY", label: "Sun" },
];

const EMPTY_FORM = {
  title: "",
  icon: ICON_OPTIONS[0].name,
  color: COLOR_OPTIONS[0].value,
  reminderTime: "",
  scheduleType: "EVERY_DAY",
  daysOfWeek: [],
};

/* status cycle mirrors the Dashboard's behaviour: PENDING -> COMPLETED -> MISSED -> SKIPPED -> COMPLETED... */
const CYCLE = ["COMPLETED", "MISSED", "SKIPPED"];
function nextStatus(current) {
  if (current === "PENDING" || !current) return "COMPLETED";
  return CYCLE[(CYCLE.indexOf(current) + 1) % CYCLE.length];
}

function toISODate(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function startOfToday() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

function addDays(date, delta) {
  const d = new Date(date);
  d.setDate(d.getDate() + delta);
  return d;
}

function formatDateLabel(date) {
  return date.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
}

function scheduleLabel(h) {
  if (!h.daysOfWeek || h.scheduleType === "EVERY_DAY" || h.daysOfWeek.length === 0) return "Every day";
  const order = DAYS_OF_WEEK.map((d) => d.key);
  return h.daysOfWeek
      .slice()
      .sort((a, b) => order.indexOf(a) - order.indexOf(b))
      .map((k) => DAYS_OF_WEEK.find((d) => d.key === k)?.label || k)
      .join(", ");
}

const HABIT_STATUS_LABELS = {
  COMPLETED: { label: "Done", tone: "green" },
  MISSED: { label: "Missed", tone: "red" },
  SKIPPED: { label: "Skipped" },
  PENDING: { label: "Pending" },
};

function DaySchedulePicker({ value, onChange }) {
  return (
      <div className="grid gap-2">
        <div className="flex items-center gap-2">
          <button
              type="button"
              onClick={() => onChange({ ...value, scheduleType: "EVERY_DAY", daysOfWeek: [] })}
              className="px-3 py-1.5 rounded-full text-xs font-bold"
              style={{
                background: value.scheduleType === "EVERY_DAY" ? "var(--accent)" : "var(--surface-2)",
                color: value.scheduleType === "EVERY_DAY" ? "var(--accent-fg)" : "var(--text-muted)",
              }}
          >
            Every day
          </button>
          <button
              type="button"
              onClick={() => onChange({ ...value, scheduleType: "SPECIFIC_DAYS" })}
              className="px-3 py-1.5 rounded-full text-xs font-bold"
              style={{
                background: value.scheduleType === "SPECIFIC_DAYS" ? "var(--accent)" : "var(--surface-2)",
                color: value.scheduleType === "SPECIFIC_DAYS" ? "var(--accent-fg)" : "var(--text-muted)",
              }}
          >
            Specific days
          </button>
        </div>
        {value.scheduleType === "SPECIFIC_DAYS" && (
            <div className="flex flex-wrap items-center gap-1.5">
              {DAYS_OF_WEEK.map(({ key, label }) => {
                const active = value.daysOfWeek.includes(key);
                return (
                    <button
                        type="button"
                        key={key}
                        onClick={() =>
                            onChange({
                              ...value,
                              daysOfWeek: active ? value.daysOfWeek.filter((d) => d !== key) : [...value.daysOfWeek, key],
                            })
                        }
                        className="w-9 h-9 rounded-full text-xs font-bold"
                        style={{
                          background: active ? "var(--accent)" : "var(--surface-2)",
                          color: active ? "var(--accent-fg)" : "var(--text-muted)",
                          border: "1px solid var(--border)",
                        }}
                    >
                      {label[0]}
                    </button>
                );
              })}
            </div>
        )}
      </div>
  );
}

export default function Habits() {
  /* ── habit definitions (management) ── */
  const [habits, setHabits] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [form, setForm] = useState(EMPTY_FORM);
  const [creating, setCreating] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [editForm, setEditForm] = useState(EMPTY_FORM);
  const [showCreateForm, setShowCreateForm] = useState(false);

  /* ── date-based tracker ── */
  const [selectedDate, setSelectedDate] = useState(startOfToday);
  const [dayData, setDayData] = useState(null);
  const [dayLoading, setDayLoading] = useState(true);
  const [dayError, setDayError] = useState("");
  const trackedDate = useRef(selectedDate);
  const dayRequest = useRef(0);

  const isDuplicateTitle = (title, excludeId = null) =>
      habits.some((h) => h.id !== excludeId && h.title.trim().toLowerCase() === title.trim().toLowerCase());


  const load = () => {
    setLoading(true);
    listHabits()
        .then(setHabits)
        .catch(() => setError("Couldn't load your habits."))
        .finally(() => setLoading(false));
  };


  const loadDay = () => {
    const request = ++dayRequest.current;
    setDayLoading(true);
    setDayError("");
    getForDate(toISODate(trackedDate.current))
        .then((data) => {
          if (request === dayRequest.current) setDayData(data);
        })
        .catch(() => {
          if (request === dayRequest.current) setDayError("Couldn't load habits for that day.");
        })
        .finally(() => {
          if (request === dayRequest.current) setDayLoading(false);
        });
  };

  useEffect(load, []);
  useEffect(() => {
    trackedDate.current = selectedDate;
    loadDay();
  }, [selectedDate]);

  const isToday = toISODate(selectedDate) === toISODate(startOfToday());
  const nextDisabled = toISODate(selectedDate) >= toISODate(startOfToday());

  const goPrevDay = () => setSelectedDate((d) => addDays(d, -1));
  const goNextDay = () => { if (!nextDisabled) setSelectedDate((d) => addDays(d, 1)); };
  const goToday = () => setSelectedDate(startOfToday());

  const handleMark = async (habit) => {
    const dateStr = toISODate(selectedDate);
    const newStatus = nextStatus(habit.status);
    setDayData((prev) => {
      if (!prev) return prev;
      const updated = prev.habits.map((h) => (h.habitId === habit.habitId ? { ...h, status: newStatus } : h));
      const cc = updated.filter((h) => h.status === "COMPLETED").length;
      const tc = updated.length;
      return {
        ...prev,
        habits: updated,
        completedCount: cc,
        totalCount: tc,
        completionPercentage: tc ? Math.round((cc * 100) / tc) : 0,
      };
    });
    try {
      await markHabitLog(habit.habitId, { status: newStatus, note: habit.note || "", date: dateStr });
    } catch {
      setDayError("Couldn't update that habit.");
      loadDay();
    }
  };

  const submitCreate = async (e) => {
    e.preventDefault();
    setCreating(true);
    setError("");
    try {
      await createHabit({
        title: form.title,
        icon: form.icon,
        color: form.color,
        reminderTime: form.reminderTime || null,
        scheduleType: form.scheduleType,
        daysOfWeek: form.scheduleType === "SPECIFIC_DAYS" ? form.daysOfWeek : [],
      });
      setForm(EMPTY_FORM);
      setShowCreateForm(false);
      load();
      loadDay();
    } catch (err) {
      setError(err.response?.data?.message || "Couldn't create that habit.");
    } finally {
      setCreating(false);
    }
  };

  const startEdit = (h) => {
    setEditingId(h.id);
    setEditForm({
      title: h.title,
      icon: h.icon,
      color: h.color,
      reminderTime: h.reminderTime ? h.reminderTime.slice(0, 5) : "",
      scheduleType: h.scheduleType || "EVERY_DAY",
      daysOfWeek: h.daysOfWeek || [],
    });
  };

  const submitEdit = async (id) => {
    try {
      await updateHabit(id, {
        title: editForm.title,
        icon: editForm.icon,
        color: editForm.color,
        reminderTime: editForm.reminderTime || null,
        scheduleType: editForm.scheduleType,
        daysOfWeek: editForm.scheduleType === "SPECIFIC_DAYS" ? editForm.daysOfWeek : [],
      });
      setEditingId(null);
      load();
      loadDay();
    } catch {
      setError("Couldn't save those changes.");
    }
  };

  const remove = async (id) => {
    try {
      await deleteHabit(id);
      load();
      loadDay();
    } catch {
      setError("Couldn't remove that habit.");
    }
  };

  return (
      <div className="pt-6 grid gap-6 pb-10 max-w-2xl mx-auto">
        <div>
          <h1 className="font-display text-2xl font-bold" style={{ color: "var(--text)" }}>Your habits</h1>
          <p className="text-sm mt-1" style={{ color: "var(--text-muted)" }}>
            Track any day — go back and fill in what you missed, or plan ahead with a schedule.
          </p>
        </div>

        <section aria-labelledby="habit-tracker-date" className="overflow-hidden rounded-xl"
                 style={{ background: "var(--surface)", border: "1px solid var(--border)" }}>
          <header className="grid gap-3 border-b p-4" style={{ borderColor: "var(--border)" }}>
            <div className="flex items-center justify-between gap-2">
              <button type="button" onClick={goPrevDay} className="shrink-0 rounded-lg p-2"
                      style={{ background: "var(--surface-2)" }} aria-label="Previous day">
                <ChevronLeft size={16} />
              </button>
              <h2 id="habit-tracker-date" className="text-center text-base font-semibold">
                <time dateTime={toISODate(selectedDate)}>{formatDateLabel(selectedDate)}</time>
              </h2>
              <button type="button" onClick={goNextDay} disabled={nextDisabled}
                      className="shrink-0 rounded-lg p-2 disabled:opacity-30"
                      style={{ background: "var(--surface-2)" }} aria-label="Next day">
                <ChevronRight size={16} />
              </button>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <div className="text-sm tabular-nums" aria-live="polite">
                {!dayLoading && !dayError && dayData?.date === toISODate(selectedDate) && (
                    <>
                      <p className="font-semibold">
                        {dayData.totalCount
                            ? `${dayData.completedCount} of ${dayData.totalCount} complete · ${dayData.completionPercentage}%`
                            : "No habits scheduled"}
                      </p>
                      <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                        Challenge day {dayData.dayNumber} of {dayData.totalDays}
                      </p>
                    </>
                )}
              </div>
              {!isToday && (
                  <button type="button" onClick={goToday} className="rounded-md px-2.5 py-1.5 text-xs font-semibold"
                          style={{ background: "var(--surface-2)", color: "var(--text)" }}>
                    Jump to today
                  </button>
              )}
            </div>
          </header>
          <div className="grid gap-2 p-3">
            {dayError && (
                <p className="text-sm px-3 py-2 rounded-xl" style={{ background: "var(--danger-soft)", color: "var(--red)" }}>{dayError}</p>
            )}

            {dayLoading ? (
                <p style={{ color: "var(--text-muted)" }}>Loading…</p>
            ) : !dayData || dayData.date !== toISODate(selectedDate) || dayData.habits.length === 0 ? null : (
                <div className="grid gap-2">
                  {dayData.habits.map((h) => {
                    const Icon = getHabitIcon(h.icon);
                    const status = HABIT_STATUS_LABELS[h.status] ?? HABIT_STATUS_LABELS.PENDING;
                    return (
                        <button
                            key={h.habitId}
                            type="button"
                            onClick={() => handleMark(h)}
                            className="flex w-full items-center gap-3 rounded-lg border border-[var(--border)] px-3 py-2.5 text-left hover:bg-[var(--surface-2)]"
                        >
                          <div className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0" style={{ background: h.color + "22" }}>
                            <Icon size={17} color={h.color} />
                          </div>
                          <span className="min-w-0 flex-1 break-words text-sm font-medium">{h.title}</span>
                          <StatusLabel tone={status.tone}>{status.label}</StatusLabel>
                        </button>
                    );
                  })}
                </div>
            )}
          </div>
        </section>

        <details className="group rounded-xl border border-[var(--border)] bg-[var(--surface)]">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-xl px-4 py-3 font-semibold [&::-webkit-details-marker]:hidden">
            Manage habits
            <ChevronDown size={16} className="shrink-0 group-open:rotate-180" aria-hidden="true" />
          </summary>
          <div className="grid gap-3 border-t border-[var(--border)] p-4">
            {error && (
                <p className="text-sm px-3 py-2 rounded-xl" style={{ background: "var(--danger-soft)", color: "var(--red)" }}>{error}</p>
            )}

            {!showCreateForm ? (
                <button
                    onClick={() => setShowCreateForm(true)}
                    className="font-display font-bold text-sm px-4 py-2.5 rounded-full flex items-center gap-1.5 justify-self-start"
                    style={{ background: "var(--accent)", color: "var(--accent-fg)" }}
                >
                  <Plus size={15} /> New Habit
                </button>
            ) : (
                <form
                    onSubmit={submitCreate}
                    className="rounded-3xl p-5 grid gap-3"
                    style={{ background: "var(--surface)", border: "1px solid var(--border)" }}
                >
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-sm" style={{ color: "var(--text-muted)" }}>New habit</h2>
                    <button type="button" onClick={() => { setShowCreateForm(false); setForm(EMPTY_FORM); }} className="p-1">
                      <X size={16} style={{ color: "var(--text-muted)" }} />
                    </button>
                  </div>

                  <input
                      required
                      placeholder="Title, e.g. Drink 3L water"
                      value={form.title}
                      onChange={(e) => setForm({ ...form, title: e.target.value })}
                      className="px-3 py-2.5 rounded-xl text-sm outline-none"
                      style={{ background: "var(--surface-2)", border: "1px solid var(--border)", color: "var(--text)" }}
                  />
                  {form.title.trim() && isDuplicateTitle(form.title) && (
                      <p className="text-xs" style={{ color: "var(--red)" }}>You already have a habit named "{form.title.trim()}".</p>
                  )}

                  <div className="flex flex-wrap items-center gap-3">
                    <select
                        value={form.icon}
                        onChange={(e) => setForm({ ...form, icon: e.target.value })}
                        className="px-3 py-2.5 rounded-xl text-sm outline-none"
                        style={{ background: "var(--surface-2)", border: "1px solid var(--border)", color: "var(--text)" }}
                    >
                      {ICON_OPTIONS.map(({ name }) => (
                          <option key={name} value={name}>{name}</option>
                      ))}
                    </select>
                    <div className="flex items-center gap-1.5">
                      {COLOR_OPTIONS.map(({ name, value }) => (
                          <button
                              type="button"
                              key={value}
                              title={name}
                              onClick={() => setForm({ ...form, color: value })}
                              className="w-7 h-7 rounded-full"
                              style={{ background: value, border: form.color === value ? "2px solid var(--text)" : "2px solid transparent" }}
                          />
                      ))}
                    </div>
                    <input
                        type="time"
                        value={form.reminderTime}
                        onChange={(e) => setForm({ ...form, reminderTime: e.target.value })}
                        className="px-3 py-2.5 rounded-xl text-sm outline-none"
                        style={{ background: "var(--surface-2)", border: "1px solid var(--border)", color: "var(--text)" }}
                    />
                  </div>

                  <DaySchedulePicker value={form} onChange={setForm} />

                  <div className="flex items-center gap-2">
                    <button
                        type="submit"
                        disabled={creating || (form.scheduleType === "SPECIFIC_DAYS" && form.daysOfWeek.length === 0) || isDuplicateTitle(form.title)}                    className="font-display font-bold text-sm px-4 py-2.5 rounded-full disabled:opacity-60"
                        style={{ background: "var(--accent)", color: "var(--accent-fg)" }}
                    >
                      <Plus size={15} className="inline mr-1" />
                      {creating ? "Adding…" : "Add habit"}
                    </button>
                    <button
                        type="button"
                        onClick={() => { setShowCreateForm(false); setForm(EMPTY_FORM); }}
                        className="text-sm px-3 py-2.5 rounded-xl"
                        style={{ color: "var(--text-muted)" }}
                    >
                      Cancel
                    </button>
                  </div>
                </form>
            )}

            {loading ? (
                <p style={{ color: "var(--text-muted)" }}>Loading…</p>
            ) : habits.length === 0 ? (
                <p style={{ color: "var(--text-muted)" }}>No habits yet — add your first one above.</p>
            ) : (
                <div className="grid gap-2">
                  {habits.map((h) => {
                    const Icon = getHabitIcon(h.icon);
                    const isEditing = editingId === h.id;
                    return (
                        <div key={h.id} className="rounded-2xl p-3.5" style={{ background: "var(--surface)", border: "1px solid var(--border)" }}>
                          {isEditing ? (
                              <div className="grid gap-2">
                                <input
                                    value={editForm.title}
                                    onChange={(e) => setEditForm({ ...editForm, title: e.target.value })}
                                    className="px-3 py-2 rounded-lg text-sm outline-none"
                                    style={{ background: "var(--surface-2)", border: "1px solid var(--border)", color: "var(--text)" }}
                                />
                                <div className="flex flex-wrap items-center gap-3">
                                  <select
                                      value={editForm.icon}
                                      onChange={(e) => setEditForm({ ...editForm, icon: e.target.value })}
                                      className="px-3 py-2 rounded-lg text-sm outline-none"
                                      style={{ background: "var(--surface-2)", border: "1px solid var(--border)", color: "var(--text)" }}
                                  >
                                    {ICON_OPTIONS.map(({ name }) => (
                                        <option key={name} value={name}>{name}</option>
                                    ))}
                                  </select>
                                  <div className="flex items-center gap-1.5">
                                    {COLOR_OPTIONS.map(({ name, value }) => (
                                        <button
                                            type="button"
                                            key={value}
                                            title={name}
                                            onClick={() => setEditForm({ ...editForm, color: value })}
                                            className="w-6 h-6 rounded-full"
                                            style={{ background: value, border: editForm.color === value ? "2px solid var(--text)" : "2px solid transparent" }}
                                        />
                                    ))}
                                  </div>
                                  <input
                                      type="time"
                                      value={editForm.reminderTime}
                                      onChange={(e) => setEditForm({ ...editForm, reminderTime: e.target.value })}
                                      className="px-3 py-2 rounded-lg text-sm outline-none"
                                      style={{ background: "var(--surface-2)", border: "1px solid var(--border)", color: "var(--text)" }}
                                  />
                                  <div className="flex items-center gap-1.5 ml-auto">
                                    <button onClick={() => submitEdit(h.id)} className="p-1.5 rounded-lg" style={{ background: "var(--success-soft)" }} aria-label="Save">
                                      <Check size={15} color="var(--green)" />
                                    </button>
                                    <button onClick={() => setEditingId(null)} className="p-1.5 rounded-lg" style={{ background: "var(--surface-2)" }} aria-label="Cancel">
                                      <X size={15} style={{ color: "var(--text-muted)" }} />
                                    </button>
                                  </div>
                                </div>
                                <DaySchedulePicker value={editForm} onChange={setEditForm} />
                              </div>
                          ) : (
                              <div className="flex items-center gap-3">
                                <div className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0" style={{ background: h.color + "22" }}>
                                  <Icon size={17} color={h.color} />
                                </div>
                                <div className="flex-1 min-w-0">
                                  <p className="text-sm font-medium" style={{ color: "var(--text)" }}>{h.title}</p>
                                  <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                                    {scheduleLabel(h)}
                                    {h.reminderTime ? ` · Reminder ${h.reminderTime.slice(0, 5)}` : ""}
                                  </p>
                                </div>
                                <button onClick={() => startEdit(h)} className="p-1.5 rounded-lg" style={{ color: "var(--text-muted)" }} aria-label="Edit">
                                  <Pencil size={15} />
                                </button>
                                <button onClick={() => remove(h.id)} className="p-1.5 rounded-lg" style={{ color: "var(--red)" }} aria-label="Delete">
                                  <Trash2 size={15} />
                                </button>
                              </div>
                          )}
                        </div>
                    );
                  })}
                </div>
            )}
          </div>
        </details>
      </div>
  );
}
