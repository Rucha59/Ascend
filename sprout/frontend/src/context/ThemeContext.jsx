import { createContext, useContext, useEffect, useState } from "react";

const ThemeContext = createContext(null);
const SCHEME_STORAGE_KEY = "sprout_color_scheme";
const MODE_STORAGE_KEY = "sprout_color_mode";
const COLOR_SCHEMES = [
  { value: "default", label: "Default" },
  { value: "pink", label: "Pink" },
  { value: "green", label: "Green" },
];

function getInitialAppearance() {
  const savedScheme = localStorage.getItem(SCHEME_STORAGE_KEY);
  const savedMode = localStorage.getItem(MODE_STORAGE_KEY);
  const legacy = localStorage.getItem("sprout_theme");
  const legacyScheme = {
    paper: "pink",
    "deep-seafoam": "green",
    "forest-green": "green",
    forest: "green",
  };
  const legacyDark = ["dark", "forest-green", "forest", "ocean", "dusk"].includes(legacy)
    || (legacy === "system" && window.matchMedia?.("(prefers-color-scheme: dark)")?.matches);

  return {
    scheme: COLOR_SCHEMES.some(({ value }) => value === savedScheme)
      ? savedScheme
      : (Object.hasOwn(legacyScheme, legacy) ? legacyScheme[legacy] : "default"),
    mode: savedMode === "light" || savedMode === "dark"
      ? savedMode
      : (legacyDark ? "dark" : "light"),
  };
}

export function ThemeProvider({ children }) {
  const [{ scheme, mode }, setAppearance] = useState(getInitialAppearance);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.colorScheme = scheme;
    root.classList.toggle("dark", mode === "dark");

    localStorage.setItem(SCHEME_STORAGE_KEY, scheme);
    localStorage.setItem(MODE_STORAGE_KEY, mode);
  }, [scheme, mode]);

  const setScheme = (scheme) => setAppearance((current) => ({ ...current, scheme }));
  const setMode = (mode) => setAppearance((current) => ({ ...current, mode }));
  const toggleMode = () => setAppearance((current) => ({
    ...current,
    mode: current.mode === "dark" ? "light" : "dark",
  }));

  return (
    <ThemeContext.Provider value={{ scheme, mode, setScheme, setMode, toggleMode, colorSchemes: COLOR_SCHEMES }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used within a ThemeProvider");
  return ctx;
}
