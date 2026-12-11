import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  CalendarDays, Check, Crown, Lock, LogOut,
  Mail, Sparkles, Star, User, X,Pencil
} from "lucide-react";
import api from "../api/axios";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";
import { disconnectCalendar, getCalendarAuthUrl, getCalendarStatus } from "../api/calendar";
import { getAnalytics } from "../api/analytics";
import PageHeader from "../components/PageHeader";

// ─── CSS overrides so this page uses the Ascend surface vars correctly ───
// The provided source used --surface for cards; Ascend uses --surface-card for white cards.
// We re-map locally via wrapper style so nothing else breaks.

const ACHIEVEMENTS = [
  { id: "first_habit",   title: "First Habit",         description: "Complete your first habit.",          icon: Sparkles },
  { id: "streak_7",      title: "7 Day Streak",         description: "Keep a streak alive for one week.",   icon: Star      },
  { id: "streak_30",     title: "30 Day Streak",        description: "Build momentum across a month.",      icon: Crown     },
  { id: "habits_100",    title: "100 Habits Completed", description: "Reach a triple-digit milestone.",     icon: Check     },
  { id: "journal_first", title: "Journal Beginner",     description: "Write your first journal entry.",     icon: Mail      },
  { id: "consistency",   title: "Consistency Master",   description: "Show up day after day.",              icon: CalendarDays },
  { id: "early_bird",    title: "Early Bird",           description: "Start your day before the rest.",    icon: User      },
];

function computeUnlocked(user, analyticsData) {
  const streak = user?.currentStreak || 0;
  const longest = user?.longestStreak || 0;
  const totalCompleted = analyticsData?.streaks?.totalCompletedDays || 0;
  const journalTotal = analyticsData?.journalEntriesAllTime || 0;
  return {
    first_habit:   totalCompleted >= 1,
    streak_7:      longest >= 7,
    streak_30:     longest >= 30,
    habits_100:    totalCompleted >= 100,
    journal_first: journalTotal >= 1,
    consistency:   longest >= 14,
    early_bird:    streak >= 5,
  };
}

// ─── Modal ───────────────────────────────────────────────────────────────────
function Modal({ title, description, children, onClose, wide = false }) {
  useEffect(() => {
    const fn = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", fn);
    return () => window.removeEventListener("keydown", fn);
  }, [onClose]);

  return (
      <div
          style={{
            position: "fixed", inset: 0, zIndex: 50,
            display: "flex", alignItems: "center", justifyContent: "center",
            padding: 16,
            background: "rgba(0, 0, 0, 0.65)",
            backdropFilter: "blur(4px)",
          }}
          onClick={onClose}
      >
        <div
            style={{
              width: "100%",
              maxWidth: wide ? 640 : 440,
              background: "var(--surface)",
              color: "var(--text)",
              border: "1.5px solid var(--border)",
              borderRadius: 20,
              padding: "24px 28px",
              boxShadow: "0 24px 64px rgba(0, 0, 0, 0.45)",
            }}
            onClick={e => e.stopPropagation()}
        >
          <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 16, marginBottom: 20 }}>
            <div>
              <h3 style={{ fontSize: "1.15rem", fontWeight: 800, color: "var(--text)" }}>{title}</h3>
              {description && (
                  <p style={{ fontSize: "0.85rem", color: "var(--text-muted)", marginTop: 6, lineHeight: 1.45 }}>{description}</p>
              )}
            </div>
            <button
                type="button"
                onClick={onClose}
                style={{
                  color: "var(--text-muted)",
                  padding: 6,
                  background: "var(--surface-2)",
                  border: "1px solid var(--border)",
                  borderRadius: 99,
                  cursor: "pointer",
                  flexShrink: 0,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
                aria-label="Close modal"
            >
              <X size={16} />
            </button>
          </div>
          {children}
        </div>
      </div>
  );
}

// ─── Section card ─────────────────────────────────────────────────────────────
function Section({ title, subtitle, children, action }) {
  return (
      <section
          style={{
            background: "var(--surface)",
            border: "1px solid var(--border)",
            borderRadius: 16,
            padding: "24px",
          }}
      >
        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 16, marginBottom: 20 }}>
          <div>
            <h2 style={{ fontSize: "1rem", fontWeight: 700, color: "var(--text)" }}>{title}</h2>
            {subtitle && <p style={{ fontSize: "0.8rem", color: "var(--text-muted)", marginTop: 3 }}>{subtitle}</p>}
          </div>
          {action}
        </div>
        {children}
      </section>
  );
}

// ─── Input wrapper ───────────────────────────────────────────────────────────
const inputStyle = {
  width: "100%",
  padding: "10px 13px",
  borderRadius: 10,
  fontSize: "0.88rem",
  border: "1px solid var(--border)",
  background: "var(--surface-2)",
  color: "var(--text)",
  outline: "none",
};

function FieldRow({ icon: Icon, label, children }) {
  return (
      <div style={{ display: "grid", gap: 5 }}>
        <label style={{ fontSize: "0.78rem", fontWeight: 600, color: "var(--text-muted)", letterSpacing: "0.04em", textTransform: "uppercase" }}>
          {label}
        </label>
        <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "10px 13px", borderRadius: 10, border: "1px solid var(--border)", background: "var(--surface-2)" }}>
          {Icon && <Icon size={15} color="var(--text-muted)" style={{ flexShrink: 0 }} />}
          {children}
        </div>
      </div>
  );
}

// ─── Pill button ─────────────────────────────────────────────────────────────
function Btn({ children, onClick, variant = "primary", disabled = false, small = false, type = "button" }) {
  const styles = {
    primary: { background: "var(--accent)", color: "var(--accent-fg)", border: "1px solid transparent" },
    ghost:   { background: "var(--surface-2)", color: "var(--text)", border: "1px solid var(--border)" },
    danger:  { background: "var(--red)", color: "#fff", border: "1px solid transparent" },
  };
  return (
      <button
          type={type}
          onClick={onClick}
          disabled={disabled}
          style={{
            ...styles[variant],
            padding: small ? "7px 15px" : "9px 18px",
            borderRadius: 99,
            fontSize: small ? "0.78rem" : "0.85rem",
            fontWeight: 700,
            cursor: disabled ? "not-allowed" : "pointer",
            opacity: disabled ? 0.5 : 1,
            whiteSpace: "nowrap",
          }}
      >
        {children}
      </button>
  );
}

// ─── Stat tile ───────────────────────────────────────────────────────────────
function StatTile({ label, value, wide = false }) {
  return (
      <div
          style={{
            background: "var(--surface-2)",
            border: "1px solid var(--border)",
            borderRadius: 12,
            padding: "16px 18px",
            gridColumn: wide ? "span 2" : "span 1",
          }}
      >
        <p className="asc-caps" style={{ color: "var(--text-muted)", fontSize: "0.67rem", marginBottom: 8 }}>{label}</p>
        <p style={{ fontSize: "1.7rem", fontWeight: 800, color: "var(--text)", lineHeight: 1 }}>{value}</p>
      </div>
  );
}

// ─── Theme pill ──────────────────────────────────────────────────────────────
function ThemePill({ active, label, onClick }) {
  return (
      <button
          type="button"
          onClick={onClick}
          aria-pressed={active}
          style={{
            padding: "7px 16px",
            borderRadius: 99,
            fontSize: "0.82rem",
            fontWeight: active ? 700 : 500,
            background: active ? "var(--accent)" : "var(--surface-2)",
            color: active ? "var(--accent-fg)" : "var(--text)",
            border: `1px solid ${active ? "transparent" : "var(--border)"}`,
            cursor: "pointer",
            position: "relative",
          }}
      >
        {active && (
            <span
                style={{
                  position: "absolute",
                  top: -3, right: -3,
                  width: 8, height: 8,
                  borderRadius: "50%",
                  background: "var(--accent)",
                  border: "2px solid var(--surface)",
                }}
            />
        )}
        {label}
      </button>
  );
}

// ─── Confirmation block inside restart modal ──────────────────────────────────
function RestartOption({ title, description, confirmLabel, onConfirm, danger }) {
  return (
      <div
          style={{
            background: danger ? "color-mix(in srgb, var(--red) 10%, var(--surface-2))" : "var(--surface-2)",
            border: danger ? "1.5px solid var(--red)" : "1px solid var(--border)",
            borderRadius: 12,
            padding: 16,
            display: "grid",
            gap: 12,
          }}
      >
        <div>
          <p style={{ fontWeight: 700, color: danger ? "var(--red)" : "var(--text)", fontSize: "0.95rem" }}>{title}</p>
          <p style={{ fontSize: "0.82rem", color: "var(--text-muted)", marginTop: 5, lineHeight: 1.45 }}>{description}</p>
        </div>
        <div>
          <Btn variant={danger ? "danger" : "primary"} small onClick={onConfirm}>{confirmLabel}</Btn>
        </div>
      </div>
  );
}

// ─── Main page ────────────────────────────────────────────────────────────────
export default function Profile() {
  const { user, setUser, logout } = useAuth();
  const { scheme, mode, setScheme, setMode, colorSchemes } = useTheme();
  const navigate = useNavigate();

  const [form, setForm] = useState({ name: user?.name || "", bio: user?.bio || "", timezone: user?.timezone || "" });
  const [saved, setSaved] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");

  const [calendarStatus, setCalendarStatus] = useState({ connected: false });
  const [calendarLoading, setCalendarLoading] = useState(true);

  const [analyticsData, setAnalyticsData] = useState(null);

  const [restartModal, setRestartModal] = useState(false);
  const [durationModal, setDurationModal] = useState(false);
  const [selectedDays, setSelectedDays] = useState(user?.challengeDays || 75);
  const [customDaysVal, setCustomDaysVal] = useState("");
  const [isCustomDuration, setIsCustomDuration] = useState(false);
  const [deleteModal, setDeleteModal] = useState(false);
  const [deleteInput, setDeleteInput] = useState("");
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  /* Dummy password modal state commented out until backend endpoint exists
  const [passwordModal, setPasswordModal] = useState(false);
  const [passwordForm, setPasswordForm] = useState({ current: "", next: "", confirm: "" });
  const [pwError, setPwError] = useState("");
  */

  // Keep form in sync if user object changes
  useEffect(() => {
    setForm({ name: user?.name || "", bio: user?.bio || "", timezone: user?.timezone || "" });
  }, [user]);

  useEffect(() => {
    getCalendarStatus()
        .then(setCalendarStatus)
        .catch(() => setCalendarStatus({ connected: false }))
        .finally(() => setCalendarLoading(false));
    getAnalytics()
        .then(setAnalyticsData)
        .catch(() => {});
  }, []);

  const initials = useMemo(() => {
    const src = user?.name || user?.email || "A";
    return src.split(" ").map(p => p[0]).join("").slice(0, 2).toUpperCase();
  }, [user]);

  const unlocked = useMemo(() => computeUnlocked(user, analyticsData), [user, analyticsData]);

  // Challenge stats derived from user data
  const challengeStartDate = user?.challengeStartDate;
  const challengeDay = useMemo(() => {
    if (!challengeStartDate) return 1;
    const start = new Date(challengeStartDate + "T12:00:00");
    const now = new Date();
    const diff = Math.ceil((now - start) / 86400000);
    const maxDays = user?.challengeDays || 75;
    return Math.max(1, Math.min(diff, maxDays));
  }, [challengeStartDate, user?.challengeDays]);

  // ── Handlers ──────────────────────────────────────────────────────────────

  const handleSave = async (e) => {
    e?.preventDefault();
    setStatusMsg("");
    try {
      const res = await api.patch("/users/me", form);
      setUser(res.data);
      localStorage.setItem("sprout_user", JSON.stringify(res.data));
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    } catch {
      setStatusMsg("Couldn't save profile right now.");
    }
  };

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    setPwError("");
    if (passwordForm.next !== passwordForm.confirm) {
      setPwError("New passwords don't match.");
      return;
    }
    if (passwordForm.next.length < 8) {
      setPwError("New password must be at least 8 characters.");
      return;
    }
    // Placeholder — wire to a real endpoint when the backend endpoint is added
    setStatusMsg("Password change is ready for backend wiring (endpoint not yet built).");
    setPasswordModal(false);
    setPasswordForm({ current: "", next: "", confirm: "" });
  };

  const handleDeleteAccount = async () => {
    if (deleteInput !== "DELETE" || deletingAccount) return;
    setDeletingAccount(true);
    setDeleteError("");
    try {
      await api.delete("/users/me");
      setDeleteModal(false);
      setDeleteInput("");
      logout();
      navigate("/login");
    } catch (err) {
      setDeleteError(err.response?.data?.message || "Couldn't delete account right now. Please try again.");
    } finally {
      setDeletingAccount(false);
    }
  };

  const handleRestart = async (mode) => {
    try {
      const res = await api.post("/users/me/reset-challenge", { mode });
      setUser(res.data);
      localStorage.setItem("sprout_user", JSON.stringify(res.data));
      setStatusMsg(
          mode === "keep"
              ? "Restarted from Day 1 — streak and history preserved."
              : "Fresh start — challenge day, streak, and achievements reset."
      );
    } catch {
      setStatusMsg("Couldn't restart challenge right now. Please try again.");
    } finally {
      setRestartModal(false);
    }
  };

  const handleUpdateDuration = async (e) => {
    e?.preventDefault();
    const targetDays = isCustomDuration ? parseInt(customDaysVal, 10) : selectedDays;
    if (!targetDays || targetDays < 1 || targetDays > 365) {
      setStatusMsg("Please choose a challenge duration between 1 and 365 days.");
      return;
    }
    try {
      const res = await api.patch("/users/me", { challengeDays: targetDays });
      setUser(res.data);
      localStorage.setItem("sprout_user", JSON.stringify(res.data));
      setStatusMsg(`Challenge duration updated to ${targetDays} days.`);
      setDurationModal(false);
    } catch {
      setStatusMsg("Couldn't update challenge duration.");
    }
  };

  const handleConnectCalendar = async () => {
    try {
      const url = await getCalendarAuthUrl();
      window.location.href = url;
    } catch (err) {
      setStatusMsg(err.response?.data?.message || "Couldn't start Google Calendar connection.");
    }
  };

  const handleDisconnectCalendar = async () => {
    try {
      await disconnectCalendar();
      setCalendarStatus({ connected: false });
      setStatusMsg("Google Calendar disconnected.");
    } catch {
      setStatusMsg("Couldn't disconnect Google Calendar.");
    }
  };

  const handleLogout = () => { logout(); navigate("/login"); };

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
      <div className="pt-6" style={{ paddingBottom: 60, display: "grid", gap: 20, maxWidth: 880 }}>
        <PageHeader title="Profile" description="Manage your account, challenge, appearance, and integrations." />

        {statusMsg && (
            <div style={{ padding: "10px 14px", borderRadius: 10, fontSize: "0.85rem", background: "var(--surface-2)", border: "1px solid var(--accent)", color: "var(--accent)" }}>
              {statusMsg}
            </div>
        )}

        {/* ── Row 1: Profile + Challenge ── */}
        <div style={{ display: "grid", gap: 20, gridTemplateColumns: "1.1fr 0.9fr" }}>

          <Section
              title="Profile"
              action={<Btn small onClick={handleSave}>Save changes</Btn>}
          >
            <form onSubmit={handleSave} style={{ display: "grid", gap: 14 }}>
              {/* Avatar + name/email */}
              <div style={{ display: "flex", alignItems: "center", gap: 16, marginBottom: 4 }}>
                <div style={{
                  width: 68, height: 68, borderRadius: 18, flexShrink: 0,
                  background: "linear-gradient(135deg, var(--accent), #F6C46A)",
                  display: "flex", alignItems: "center", justifyContent: "center",
                }}>
                  <span style={{ fontSize: "1.5rem", fontWeight: 800, color: "#fff" }}>{initials}</span>
                </div>
                <div>
                  <p style={{ fontWeight: 700, fontSize: "0.95rem", color: "var(--text)" }}>
                    {user?.name || "Your name"}
                  </p>
                  <p style={{ fontSize: "0.8rem", color: "var(--text-muted)", marginTop: 2 }}>
                    {user?.email || "you@example.com"}
                  </p>
                  <p style={{ fontSize: "0.72rem", color: "var(--text-faint)", marginTop: 4 }}>
                    @{user?.username || "username"}
                  </p>
                </div>
              </div>

              {/* Name + Email side by side */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                <FieldRow icon={User} label="Name">
                  <input
                      value={form.name}
                      onChange={e => setForm({ ...form, name: e.target.value })}
                      style={{ flex: 1, background: "none", border: "none", outline: "none", fontSize: "0.88rem", color: "var(--text)" }}
                  />
                </FieldRow>
                <FieldRow icon={Mail} label="Email">
                  <input
                      value={user?.email || ""}
                      readOnly
                      style={{ flex: 1, background: "none", border: "none", outline: "none", fontSize: "0.88rem", color: "var(--text)", opacity: 0.7 }}
                  />
                </FieldRow>
              </div>

              {/* Bio */}
              <div style={{ display: "grid", gap: 5 }}>
                <label className="asc-caps" style={{ color: "var(--text-muted)", fontSize: "0.67rem" }}>Bio</label>
                <textarea
                    rows={2}
                    value={form.bio}
                    onChange={e => setForm({ ...form, bio: e.target.value })}
                    placeholder="A few words about you…"
                    style={{ ...inputStyle, resize: "none" }}
                />
              </div>

              {/* Timezone (commented out — not wired to scheduling)
              <div style={{ display: "grid", gap: 5 }}>
                <label className="asc-caps" style={{ color: "var(--text-muted)", fontSize: "0.67rem" }}>Timezone</label>
                <input
                    value={form.timezone}
                    onChange={e => setForm({ ...form, timezone: e.target.value })}
                    placeholder="e.g. Asia/Kolkata"
                    style={inputStyle}
                />
              </div>
              */}

              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <Btn small type="submit">Save changes</Btn>
                {saved && <span style={{ fontSize: "0.82rem", color: "var(--green)" }}>Saved ✓</span>}
              </div>
            </form>
          </Section>

          <Section
              title="Challenge"
              action={
                <div style={{ display: "flex", gap: 8 }}>
                  <Btn
                      small
                      variant="ghost"
                      onClick={() => {
                        setSelectedDays(user?.challengeDays || 75);
                        setIsCustomDuration(false);
                        setCustomDaysVal("");
                        setDurationModal(true);
                      }}
                  >
                    Change days
                  </Btn>
                  <Btn small variant="ghost" onClick={() => setRestartModal(true)}>
                    Restart
                  </Btn>
                </div>
              }
          >
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <StatTile label="Current Day" value={challengeDay} />
              <StatTile label="Target Length" value={`${user?.challengeDays || 75} days`} />
              <StatTile
                  label="Start Date"
                  value={challengeStartDate || "—"}
                  wide
              />
              <StatTile label="Streak" value={analyticsData ? `${analyticsData.streaks.currentStreak}d` : "—"} />
              <StatTile label="Longest (365 days)" value={analyticsData ? `${analyticsData.streaks.longestStreak}d` : "—"} />
            </div>
          </Section>
        </div>

        {/* ── Achievements (commented out) ──
        <Section title="Achievements" subtitle="Unlock these by staying consistent.">
          ...
        </Section>
        */}

        {/* ── Row 3: Appearance (Connected Accounts commented out) ── */}
        <div style={{ display: "grid", gap: 20, gridTemplateColumns: "1fr" }}>

          <Section title="Appearance" subtitle="Choose a color scheme and a light or dark mode.">
            <div className="grid gap-4">
              <fieldset>
                <legend className="mb-2 text-sm font-semibold">Color scheme</legend>
                <div className="flex flex-wrap gap-2">
                  {colorSchemes.map(({ value, label }) => (
                      <ThemePill key={value} active={scheme === value} label={label} onClick={() => setScheme(value)} />
                  ))}
                </div>
              </fieldset>
              <fieldset>
                <legend className="mb-2 text-sm font-semibold">Mode</legend>
                <div className="flex flex-wrap gap-2">
                  <ThemePill active={mode === "light"} label="Light" onClick={() => setMode("light")} />
                  <ThemePill active={mode === "dark"} label="Dark" onClick={() => setMode("dark")} />
                </div>
              </fieldset>
            </div>
            {/* Live preview swatch */}
            <div style={{ marginTop: 16, padding: "12px 16px", borderRadius: 12, background: "var(--surface-2)", border: "1px solid var(--border)", display: "flex", alignItems: "center", gap: 12 }}>
              <div style={{ display: "flex", gap: 6 }}>
                {["--accent", "--green", "--blue", "--text"].map(v => (
                    <div key={v} style={{ width: 18, height: 18, borderRadius: "50%", background: `var(${v})`, border: "1px solid var(--border)" }} />
                ))}
              </div>
              <p style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>
                <strong style={{ color: "var(--text)" }}>{colorSchemes.find(t => t.value === scheme)?.label} · {mode === "dark" ? "Dark" : "Light"}</strong>
              </p>
            </div>
          </Section>

          {/* Connected Accounts (commented out)
          <Section title="Connected Accounts" ...>
            ...
          </Section>
          */}

        </div>

        {/* ── Account actions ── */}
        <Section title="Account" subtitle="Manage your session and account data.">
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 10 }}>
            {/* Change Password (commented out — no backend endpoint yet)
            <button onClick={() => setPasswordModal(true)} ...>
              <p>Change Password</p>
            </button>
            */}

            <button
                type="button"
                onClick={handleLogout}
                style={{
                  padding: "16px",
                  borderRadius: 12,
                  background: "var(--surface-2)",
                  border: "1px solid var(--border)",
                  cursor: "pointer",
                  textAlign: "left",
                }}
            >
              <p style={{ fontWeight: 700, fontSize: "0.88rem", color: "var(--text)", display: "flex", alignItems: "center", gap: 7 }}>
                <LogOut size={15} /> Sign out
              </p>
              <p style={{ fontSize: "0.78rem", color: "var(--text-muted)", marginTop: 5 }}>Sign out of this device.</p>
            </button>

            <button
                type="button"
                onClick={() => { setDeleteError(""); setDeleteModal(true); }}
                style={{
                  padding: "16px",
                  borderRadius: 12,
                  background: "color-mix(in srgb, var(--red) 12%, var(--surface-2))",
                  border: "1px solid var(--red)",
                  cursor: "pointer",
                  textAlign: "left",
                }}
            >
              <p style={{ fontWeight: 700, fontSize: "0.88rem", color: "var(--red)" }}>Delete Account</p>
              <p style={{ fontSize: "0.78rem", color: "var(--text-muted)", marginTop: 5 }}>Permanently remove your data.</p>
            </button>
          </div>
        </Section>

        {/* ── Modals ── */}

        {/* Change challenge duration */}
        {durationModal && (
            <Modal
                title="Change challenge duration"
                description="Set your target challenge length. Your streak and progress will remain intact."
                onClose={() => setDurationModal(false)}
            >
              <form onSubmit={handleUpdateDuration} style={{ display: "grid", gap: 14 }}>
                <div style={{ display: "grid", gap: 8 }}>
                  {[
                    { days: 30, label: "30 Days (Sprint)" },
                    { days: 75, label: "75 Days (Standard)" },
                    { days: 100, label: "100 Days (Century)" },
                  ].map(({ days, label }) => {
                    const isSelected = !isCustomDuration && selectedDays === days;
                    return (
                        <div
                            key={days}
                            onClick={() => {
                              setSelectedDays(days);
                              setIsCustomDuration(false);
                            }}
                            style={{
                              padding: "12px 14px",
                              borderRadius: 12,
                              border: isSelected ? "2px solid var(--accent)" : "1px solid var(--border)",
                              background: isSelected ? "color-mix(in srgb, var(--accent) 12%, var(--surface-2))" : "var(--surface-2)",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "space-between",
                              cursor: "pointer",
                              fontWeight: isSelected ? 700 : 500,
                              color: "var(--text)",
                              fontSize: "0.9rem",
                            }}
                        >
                          <span>{label}</span>
                          {isSelected && <span style={{ color: "var(--accent)", fontWeight: 800 }}>✓</span>}
                        </div>
                    );
                  })}

                  <div
                      onClick={() => setIsCustomDuration(true)}
                      style={{
                        padding: "12px 14px",
                        borderRadius: 12,
                        border: isCustomDuration ? "2px solid var(--accent)" : "1px solid var(--border)",
                        background: isCustomDuration ? "color-mix(in srgb, var(--accent) 12%, var(--surface-2))" : "var(--surface-2)",
                        cursor: "pointer",
                      }}
                  >
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                      <span style={{ fontWeight: isCustomDuration ? 700 : 500, color: "var(--text)", fontSize: "0.9rem" }}>
                        Custom number of days
                      </span>
                      {isCustomDuration && <span style={{ color: "var(--accent)", fontWeight: 800 }}>✓</span>}
                    </div>
                    {isCustomDuration && (
                        <div style={{ marginTop: 8, display: "flex", alignItems: "center", gap: 8 }}>
                          <input
                              type="number"
                              min="1"
                              max="365"
                              placeholder="e.g. 60"
                              value={customDaysVal}
                              onChange={(e) => setCustomDaysVal(e.target.value)}
                              autoFocus
                              onClick={(e) => e.stopPropagation()}
                              style={{
                                width: 120,
                                padding: "7px 11px",
                                borderRadius: 8,
                                border: "1px solid var(--border)",
                                background: "var(--surface)",
                                color: "var(--text)",
                                fontSize: "0.9rem",
                                outline: "none",
                              }}
                          />
                          <span style={{ fontSize: "0.85rem", color: "var(--text-muted)" }}>days (1–365)</span>
                        </div>
                    )}
                  </div>
                </div>

                <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 8 }}>
                  <Btn variant="ghost" small type="button" onClick={() => setDurationModal(false)}>Cancel</Btn>
                  <Btn small type="submit">Save duration</Btn>
                </div>
              </form>
            </Modal>
        )}

        {/* Restart challenge */}
        {restartModal && (
            <Modal
                title="Restart challenge"
                description="Choose how you'd like to restart. Both options require confirmation."
                onClose={() => setRestartModal(false)}
                wide
            >
              <div style={{ display: "grid", gap: 10 }}>
                <RestartOption
                    title="Restart from Day 1"
                    description="Keep your current streak, habits, journal entries, and todos. Only the challenge day resets back to 1."
                    confirmLabel="Confirm restart"
                    onConfirm={() => handleRestart("keep")}
                />
                <RestartOption
                    title="Start completely fresh"
                    description="Reset challenge day, streak, and achievements. Habits, journal entries, and todos are kept."
                    confirmLabel="Confirm fresh start"
                    onConfirm={() => handleRestart("fresh")}
                    danger
                />
              </div>
            </Modal>
        )}

        {/* Change password (commented out — no backend endpoint yet)
        {passwordModal && (
          ...
        )}
        */}

        {/* Delete account */}
        {deleteModal && (
            <Modal
                title="Delete account"
                description='This action is permanent and cannot be undone. Type DELETE to continue.'
                onClose={() => { setDeleteModal(false); setDeleteInput(""); setDeleteError(""); }}
            >
              <div style={{ display: "grid", gap: 14 }}>
                <div
                    style={{
                      padding: "12px 14px",
                      borderRadius: 12,
                      background: "color-mix(in srgb, var(--red) 14%, var(--surface-2))",
                      border: "1.5px solid var(--red)",
                    }}
                >
                  <p style={{ fontSize: "0.84rem", fontWeight: 600, color: "var(--red)", lineHeight: 1.45 }}>
                    Deleting your account permanently removes your profile, habits, journal entries, projects, and tasks from Ascend. This cannot be reversed.
                  </p>
                </div>
                {deleteError && (
                    <p style={{ fontSize: "0.82rem", color: "var(--red)", fontWeight: 600 }}>{deleteError}</p>
                )}
                <input
                    value={deleteInput}
                    onChange={e => setDeleteInput(e.target.value)}
                    placeholder="Type DELETE"
                    style={inputStyle}
                    autoFocus
                />
                <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
                  <Btn variant="ghost" small onClick={() => { setDeleteModal(false); setDeleteInput(""); setDeleteError(""); }}>Cancel</Btn>
                  <Btn
                      variant="danger"
                      small
                      disabled={deleteInput !== "DELETE" || deletingAccount}
                      onClick={handleDeleteAccount}
                  >
                    {deletingAccount ? "Deleting..." : "Delete account"}
                  </Btn>
                </div>
              </div>
            </Modal>
        )}

      </div>
  );
}
