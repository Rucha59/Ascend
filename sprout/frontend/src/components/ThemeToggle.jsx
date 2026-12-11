import { Sun, Moon } from "lucide-react";
import { useTheme } from "../context/ThemeContext";

export default function ThemeToggle() {
  const { mode, toggleMode } = useTheme();
  const isDark = mode === "dark";
  return (
    <button
      type="button"
      onClick={toggleMode}
      className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-[var(--surface-2)]"
      style={{ border: "1px solid var(--border)" }}
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
    >
      {isDark ? (
        <Sun size={16} style={{ color: "var(--text-muted)" }} />
      ) : (
        <Moon size={16} style={{ color: "var(--text-muted)" }} />
      )}
    </button>
  );
}
