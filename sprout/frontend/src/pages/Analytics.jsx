import { useEffect, useState } from "react";
import {
    BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
    LineChart, Line, Cell, Legend,
} from "recharts";
import { BookOpen, Calendar } from "lucide-react";
import { getAnalytics } from "../api/analytics";
import PageHeader from "../components/PageHeader";

// ─────────────────── palette / constants ───────────────────

const C = {
    accent: "var(--accent)",
    success: "var(--green)",
    info: "var(--blue)",
    muted:  "var(--text-muted)",
    text:   "var(--text)",
    border: "var(--border)",
    surface:"var(--surface-2)",
};

// Heatmap colour scale: -1 = no habits, 0 = nothing done, 1-100 = intensity
function heatColor(pct) {
    if (pct < 0) return "var(--surface-2)";   // no habits logged
    if (pct === 0) return "var(--border)";
    if (pct < 34)  return "color-mix(in srgb, var(--accent) 24%, var(--surface))";
    if (pct < 67)  return "color-mix(in srgb, var(--accent) 52%, var(--surface))";
    if (pct < 100) return "color-mix(in srgb, var(--accent) 74%, var(--surface))";
    return "var(--accent)";
}

// ─────────────────── small components ───────────────────

function StatCard({ label, value, sub }) {
    return (
        <div className="min-w-0 rounded-xl p-3"
             style={{ background: "var(--surface)", border: "1px solid var(--border)" }}>
            <p className="text-xs" style={{ color: C.muted }}>{label}</p>
            <p className="mt-1 text-xl font-semibold tabular-nums" style={{ color: C.text }}>{value}</p>
            {sub && <p className="text-xs" style={{ color: C.muted }}>{sub}</p>}
        </div>
    );
}

function SectionTitle({ children }) {
    return (
        <h2 className="mb-2 text-base font-semibold"
            style={{ color: C.text }}>{children}</h2>
    );
}

const TOOLTIP_STYLE = {
    background: "var(--surface)",
    border: "1px solid var(--border)",
    borderRadius: 12,
    fontSize: 12,
    color: "var(--text)",
};

function PctBar({ pct, color = C.accent, label, sublabel }) {
    return (
        <div>
            <div className="flex justify-between items-baseline mb-1">
                <span className="text-sm" style={{ color: C.text }}>{label}</span>
                <span className="font-display font-bold text-sm" style={{ color }}>
                    {pct == null ? "No habit data" : `${pct}%`}
                </span>
            </div>
            <div className="rounded-full overflow-hidden" style={{ height: 8, background: "var(--border)" }}>
                <div className="h-full rounded-full" style={{ width: `${pct ?? 0}%`, background: color, transition: "width .5s ease" }} />
            </div>
            {sublabel && <p className="text-xs mt-1" style={{ color: C.muted }}>{sublabel}</p>}
        </div>
    );
}

// ─────────────────── heatmap ───────────────────

const WEEKDAY_LABELS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
const MONTH_SHORT = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];

function Heatmap({ data }) {
    const [hovered, setHovered] = useState(null);

    // Build week columns: each column is 7 cells (Sun→Sat)
    // data is 365 days oldest-first
    const weeks = [];
    if (data?.length) {
        // Pad start so first cell aligns to correct day-of-week
        const firstDow = new Date(data[0].date + "T12:00").getDay();
        const padded = [
            ...Array(firstDow).fill(null),
            ...data,
        ];
        for (let i = 0; i < padded.length; i += 7) {
            weeks.push(padded.slice(i, i + 7));
        }
    }

    // Month labels: find the first cell of each month
    const monthLabels = [];
    if (data?.length) {
        let lastMonth = -1;
        weeks.forEach((week, wi) => {
            week.forEach(cell => {
                if (!cell) return;
                const m = new Date(cell.date + "T12:00").getMonth();
                if (m !== lastMonth) {
                    monthLabels.push({ wi, label: MONTH_SHORT[m] });
                    lastMonth = m;
                }
            });
        });
    }

    const CELL = 12, GAP = 3;

    return (
        <div>
            <div className="overflow-x-auto pb-2">
                <div style={{ display: "inline-block", position: "relative", minWidth: weeks.length * (CELL + GAP) }}>
                    {/* Month labels */}
                    <div style={{ display: "flex", paddingLeft: 0, marginBottom: 4, height: 14 }}>
                        {weeks.map((_, wi) => {
                            const entry = monthLabels.find(m => m.wi === wi);
                            return (
                                <div key={wi} style={{ width: CELL + GAP, flexShrink: 0 }}>
                                    {entry && (
                                        <span style={{ fontSize: 10, color: C.muted, whiteSpace: "nowrap" }}>
                      {entry.label}
                    </span>
                                    )}
                                </div>
                            );
                        })}
                    </div>

                    {/* Day labels on left */}
                    <div style={{ display: "flex", gap: GAP }}>
                        <div style={{ display: "flex", flexDirection: "column", gap: GAP, marginRight: 2 }}>
                            {WEEKDAY_LABELS.map((d, i) => (
                                <div key={d} style={{ height: CELL, fontSize: 9, color: C.muted, display: "flex", alignItems: "center" }}>
                                    {i % 2 === 1 ? d : ""}
                                </div>
                            ))}
                        </div>

                        {/* Grid */}
                        <div style={{ display: "flex", gap: GAP }}>
                            {weeks.map((week, wi) => (
                                <div key={wi} style={{ display: "flex", flexDirection: "column", gap: GAP }}>
                                    {Array(7).fill(null).map((_, di) => {
                                        const cell = week[di];
                                        if (!cell) return <div key={di} style={{ width: CELL, height: CELL }} />;
                                        const isHovered = hovered?.date === cell.date;
                                        return (
                                            <div
                                                key={di}
                                                onMouseEnter={() => setHovered(cell)}
                                                onMouseLeave={() => setHovered(null)}
                                                style={{
                                                    width: CELL,
                                                    height: CELL,
                                                    borderRadius: 3,
                                                    background: heatColor(cell.completionPct),
                                                    outline: isHovered ? `2px solid ${C.accent}` : cell.hasJournalEntry ? `1.5px solid ${C.info}` : "none",
                                                    cursor: "pointer",
                                                    transition: "transform .1s",
                                                    transform: isHovered ? "scale(1.3)" : "scale(1)",
                                                }}
                                            />
                                        );
                                    })}
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* Tooltip */}
                    {hovered && (
                        <div
                            className="pointer-events-none rounded-xl px-3 py-2 text-xs"
                            style={{
                                position: "absolute",
                                bottom: "calc(100% + 8px)",
                                left: "50%",
                                transform: "translateX(-50%)",
                                background: "var(--surface)",
                                border: "1px solid var(--border)",
                                color: C.text,
                                whiteSpace: "nowrap",
                                zIndex: 10,
                                boxShadow: "0 4px 16px rgba(0,0,0,.15)",
                            }}
                        >
                            <p className="font-medium">{hovered.date}</p>
                            <p style={{ color: C.muted }}>
                                {hovered.completionPct < 0
                                    ? "No habit data"
                                    : `${hovered.completedHabits}/${hovered.totalHabits} habits · ${hovered.completionPct}%`}
                            </p>
                            {hovered.hasJournalEntry && <p style={{ color: C.info }}>📖 Journal written</p>}
                        </div>
                    )}
                </div>
            </div>

            {/* Legend */}
            <div className="flex items-center gap-4 mt-3 flex-wrap">
                <span className="text-xs" style={{ color: C.muted }}>Less</span>
                {[0, 33, 66, 100].map(v => (
                    <div key={v} style={{ width: 12, height: 12, borderRadius: 3, background: heatColor(v) }} />
                ))}
                <span className="text-xs" style={{ color: C.muted }}>More</span>
                <div className="flex items-center gap-1.5 ml-2 text-xs" style={{ color: C.muted }}>
                    <div style={{ width: 12, height: 12, borderRadius: 3, background: "var(--border)", border: `1.5px solid ${C.info}` }} />
                    Journal entry
                </div>
            </div>
        </div>
    );
}

// ─────────────────── project progress ───────────────────

function ProjectProgressCard({ project }) {
    const color = project.progressPercent === 100 ? C.success : C.accent;
    return (
        <div className="rounded-2xl p-4" style={{ background: "var(--surface-2)", border: "1px solid var(--border)" }}>
            <div className="flex items-start justify-between gap-2 mb-2">
                <div className="min-w-0">
                    <p className="text-sm font-medium truncate" style={{ color: C.text }}>{project.name}</p>
                    {project.deadline && (
                        <p className="text-xs mt-0.5" style={{ color: C.muted }}>Due {project.deadline}</p>
                    )}
                </div>
                <span className="font-display font-bold text-lg shrink-0" style={{ color }}>{project.progressPercent}%</span>
            </div>
            <div className="rounded-full overflow-hidden" style={{ height: 6, background: "var(--border)" }}>
                <div className="h-full rounded-full" style={{ width: `${project.progressPercent}%`, background: color, transition: "width .5s ease" }} />
            </div>
            <p className="text-xs mt-1.5" style={{ color: C.muted }}>
                {project.completedMilestones}/{project.totalMilestones} milestones complete
            </p>
        </div>
    );
}

// ─────────────────── main page ───────────────────

export default function Analytics() {
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        getAnalytics()
            .then(setData)
            .catch(() => setError("Couldn't load analytics. Make sure the API is running."))
            .finally(() => setLoading(false));
    }, []);

    if (loading) {
        return (
            <div className="pt-6">
                <PageHeader title="Analytics" description="Crunching the numbers…" />
            </div>
        );
    }
    if (error || !data) {
        return (
            <div className="pt-6">
                <PageHeader title="Analytics" />
                <p className="mt-2" style={{ color: "var(--red)" }}>{error || "No data."}</p>
            </div>
        );
    }

    const { streaks, allTimeCompletionPct, last7DaysCompletionPct, last30DaysCompletionPct,
        journalEntriesLast30Days, journalEntriesAllTime, heatmap,
        last7Days, last30Days, habitBreakdown, projectProgress } = data;

    return (
        <div className="mx-auto grid max-w-[1100px] gap-6 pt-6 pb-14">
            <PageHeader title="Analytics" description="Habit completion, streaks, and journal activity." />

            <section aria-label="Analytics overview" className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,9rem),1fr))] gap-2">
                <StatCard label="Habit completion" value={last30DaysCompletionPct == null ? "—" : `${last30DaysCompletionPct}%`} sub="Last 30 days" />
                <StatCard label="Current streak" value={`${streaks.currentStreak}d`} />
                <StatCard label="Longest streak" value={`${streaks.longestStreak}d`} sub="Last 365 days" />
                <StatCard label="Days completed" value={streaks.totalCompletedDays} sub="Last 365 days" />
                <StatCard label="Challenge day" value={`${streaks.challengeDay}/${streaks.totalChallengeDays}`} />
            </section>

            <div className="grid items-start gap-4 lg:grid-cols-2">
                {/* ── Completion rates ─────────────────────── */}
                <section>
                    <SectionTitle>Habit Completion Rate</SectionTitle>
                    <div className="rounded-xl p-4 grid gap-4"
                         style={{ background: "var(--surface)", border: "1px solid var(--border)" }}>
                        <div className="grid gap-4">
                            <PctBar pct={allTimeCompletionPct}   label="Last 365 days"         color="var(--accent)"  />
                            <PctBar pct={last30DaysCompletionPct} label="Last 30 days"         color="var(--accent)"   />
                            <PctBar pct={last7DaysCompletionPct}  label="Last 7 days"          color="var(--accent)"   />
                        </div>
                        <p className="text-xs" style={{ color: C.muted }}>
                            Rates use current schedules from each habit’s creation date, plus recorded activity.
                            For archived habits, only recorded days are counted.
                        </p>
                    </div>
                </section>

                <section className="min-w-0">
                    <SectionTitle>Daily completion · Last 7 days</SectionTitle>
                    <div className="rounded-xl p-4" style={{ background: "var(--surface)", border: "1px solid var(--border)" }}>
                        <ResponsiveContainer width="100%" height={200}>
                            <BarChart data={last7Days} barSize={24}>
                                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                                <XAxis dataKey="label" tick={{ fill: C.muted, fontSize: 11 }} axisLine={false} tickLine={false} />
                                <YAxis domain={[0, 100]} tick={{ fill: C.muted, fontSize: 11 }} axisLine={false} tickLine={false} unit="%" />
                                <Tooltip contentStyle={TOOLTIP_STYLE} formatter={v => [`${v}%`, "Completion"]} />
                                <Bar dataKey="completionPct" fill="var(--accent)" radius={[6, 6, 0, 0]} />
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                </section>
            </div>

            <section className="min-w-0">
                    <SectionTitle>Completion trend · Last 30 days</SectionTitle>
                    <div className="rounded-xl p-4" style={{ background: "var(--surface)", border: "1px solid var(--border)" }}>
                        <ResponsiveContainer width="100%" height={200}>
                            <LineChart data={last30Days}>
                                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                                <XAxis dataKey="label" tick={{ fill: C.muted, fontSize: 10 }} axisLine={false} tickLine={false}
                                       interval={Math.floor(last30Days.length / 6)} />
                                <YAxis domain={[0, 100]} tick={{ fill: C.muted, fontSize: 11 }} axisLine={false} tickLine={false} unit="%" />
                                <Tooltip contentStyle={TOOLTIP_STYLE} formatter={v => [`${v}%`, "Completion"]} />
                                <Line type="monotone" dataKey="completionPct" stroke={C.accent} strokeWidth={2.5}
                                      dot={false} activeDot={{ r: 5, fill: C.accent }} />
                            </LineChart>
                        </ResponsiveContainer>
                    </div>
                </section>

            {/* ── Heatmap ─────────────────────────────── */}
            <section>
                <SectionTitle>Activity Heatmap — last 365 days</SectionTitle>
                <div className="rounded-xl p-4" style={{ background: "var(--surface)", border: "1px solid var(--border)" }}>
                    <Heatmap data={heatmap} />
                </div>
            </section>

            {/* ── Habit breakdown ──────────────────────── */}
            {habitBreakdown.length > 0 && (
                <section>
                    <SectionTitle>Habit Breakdown — days completed (last year)</SectionTitle>
                    <div className="rounded-xl p-4 grid gap-3"
                         style={{ background: "var(--surface)", border: "1px solid var(--border)" }}>
                        {habitBreakdown.map(h => (
                            <PctBar
                                key={h.habitId}
                                pct={h.completionPct}
                                label={h.title}
                                color={h.color || C.accent}
                                sublabel={`${h.completedDays} days completed out of ${h.totalDays}`}
                            />
                        ))}

                        <div className="mt-2">
                            <ResponsiveContainer width="100%" height={Math.max(120, habitBreakdown.length * 32)}>
                                <BarChart data={habitBreakdown} layout="vertical" barSize={14}>
                                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" horizontal={false} />
                                    <XAxis type="number" domain={[0, 100]} unit="%" tick={{ fill: C.muted, fontSize: 11 }} axisLine={false} tickLine={false} />
                                    <YAxis type="category" dataKey="title" width={110} tick={{ fill: C.text, fontSize: 12 }} axisLine={false} tickLine={false} />
                                    <Tooltip contentStyle={TOOLTIP_STYLE} formatter={v => [`${v}%`, "Completion"]} />
                                    <Bar dataKey="completionPct" radius={[0, 6, 6, 0]}>
                                        {habitBreakdown.map((h, i) => (
                                            <Cell key={i} fill={h.color || C.accent} />
                                        ))}
                                    </Bar>
                                </BarChart>
                            </ResponsiveContainer>
                        </div>
                    </div>
                </section>
            )}

            {/* ── Journal frequency ────────────────────── */}
            <section>
                <SectionTitle>Journal Frequency</SectionTitle>
                <div className="rounded-xl p-4 grid sm:grid-cols-2 gap-5"
                     style={{ background: "var(--surface)", border: "1px solid var(--border)" }}>
                    <div className="flex items-center gap-4">
                        <div className="w-14 h-14 rounded-2xl flex items-center justify-center"
                             style={{ background: "var(--info-soft)" }}>
                            <BookOpen size={24} color={C.info} />
                        </div>
                        <div>
                            <p className="font-display font-bold text-3xl" style={{ color: C.text }}>
                                {journalEntriesLast30Days}
                            </p>
                            <p className="text-sm" style={{ color: C.muted }}>entries in the last 30 days</p>
                        </div>
                    </div>
                    <div className="flex items-center gap-4">
                        <div className="w-14 h-14 rounded-2xl flex items-center justify-center"
                             style={{ background: "var(--accent-soft)" }}>
                            <Calendar size={24} color={C.accent} />
                        </div>
                        <div>
                            <p className="font-display font-bold text-3xl" style={{ color: C.text }}>
                                {journalEntriesAllTime}
                            </p>
                            <p className="text-sm" style={{ color: C.muted }}>total journal entries</p>
                        </div>
                    </div>

                    {/* Journal dots overlaid on 30-day chart */}
                    <div className="sm:col-span-2">
                        <p className="text-xs mb-2 font-medium" style={{ color: C.muted }}>Days journaled vs habit completion (30d)</p>
                        <ResponsiveContainer width="100%" height={140}>
                            <BarChart data={last30Days.map(d => ({ ...d, journal: d.hasJournalEntry ? 1 : 0 }))}>
                                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                                <XAxis dataKey="label" tick={{ fill: C.muted, fontSize: 10 }} axisLine={false} tickLine={false}
                                       interval={Math.floor(last30Days.length / 6)} />
                                <YAxis yAxisId="habits" domain={[0, 100]} tick={{ fill: C.muted, fontSize: 11 }} axisLine={false} tickLine={false} unit="%" />
                                <YAxis yAxisId="journal" domain={[0, 1]} hide />
                                <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(value, name) =>
                                    name === "Journal entry" ? [value ? "Yes" : "No", name] : [`${value}%`, name]
                                } />
                                <Bar yAxisId="habits" dataKey="completionPct" fill={C.accent} radius={[4, 4, 0, 0]} name="Habit completion" opacity={0.75} />
                                <Bar yAxisId="journal" dataKey="journal" fill={C.info} radius={[4, 4, 0, 0]} name="Journal entry" opacity={0.5} />
                                <Legend wrapperStyle={{ fontSize: 12, color: C.muted }} />
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                </div>
            </section>

            {/* ── Project / challenge progress ─────────── */}
            {projectProgress.length > 0 && (
                <section>
                    <SectionTitle>Project Progress</SectionTitle>
                    <div className="grid sm:grid-cols-2 gap-3">
                        {projectProgress.map(p => <ProjectProgressCard key={p.id} project={p} />)}
                    </div>
                </section>
            )}
        </div>
    );
}
