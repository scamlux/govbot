import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

/**
 * Per-device reading preference: the font scale only. The site has one brand look (light
 * "Samarqand × Paxta"), so there is no theme, accent or background switch. Persisted to
 * localStorage and applied as `data-font` on <html>, which the CSS reads.
 */

export const FONT_SCALES = ["s", "m", "l", "xl"];

const KEY = "govbot.appearance";
const DEFAULTS = { font: "m" };

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || "{}");
    return { font: FONT_SCALES.includes(saved.font) ? saved.font : DEFAULTS.font };
  } catch {
    return { ...DEFAULTS };
  }
}

const ThemeContext = createContext(null);

export function ThemeProvider({ children }) {
  const [appearance, setAppearance] = useState(load);

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute("data-theme", "light");
    root.setAttribute("data-font", appearance.font);
    root.removeAttribute("data-accent");
    root.removeAttribute("data-chat-bg");
    try {
      localStorage.setItem(KEY, JSON.stringify(appearance));
    } catch {
      /* storage unavailable — preference stays in-memory */
    }
  }, [appearance]);

  const set = useCallback((patch) => setAppearance((prev) => ({ ...prev, ...patch })), []);
  const reset = useCallback(() => setAppearance({ ...DEFAULTS }), []);

  const value = useMemo(() => ({ ...appearance, set, reset }), [appearance, set, reset]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used within a ThemeProvider");
  return ctx;
}
