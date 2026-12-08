import { useCallback, useEffect, useState } from "react";

export const themes = ["light", "dark", "system"] as const;
export type Theme = (typeof themes)[number];
const defaultTheme: Theme = "system";

/** `localStorage` key. The script in `index.html`, which sets the theme before the first paint, uses the same one. */
export const THEME_STORAGE_KEY = "studiob04-theme";

export function isTheme(value: unknown): value is Theme {
  return themes.includes(value as Theme);
}

/** The theme chosen during a previous visit, `"system"` if there is none (or if the browser refuses access to storage). */
export function getStoredTheme(): Theme {
  try {
    const stored = globalThis.localStorage.getItem(THEME_STORAGE_KEY);
    return isTheme(stored) ? stored : defaultTheme;
  } catch {
    return defaultTheme;
  }
}

function storeTheme(theme: Theme): void {
  try {
    globalThis.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    /** Private browsing or full storage: the choice only applies to the current page. */
  }
}

/** The design system reads `data-ds-theme` on `<html>`; without the attribute, the system setting (`prefers-color-scheme`) applies. */
export function applyTheme(theme: Theme): void {
  if (theme === "system") delete document.documentElement.dataset.dsTheme;
  else document.documentElement.dataset.dsTheme = theme;
}

/**
 * The interface theme and the means to change it. The first render is always `"system"` (that of the pre-rendered HTML: no mismatch at
 * hydration); the remembered choice is read right after.
 */
export function useTheme(): { theme: Theme; setTheme: (theme: Theme) => void } {
  const [theme, setThemeState] = useState<Theme>(defaultTheme);

  useEffect(() => {
    const stored = getStoredTheme();
    setThemeState(stored);
    applyTheme(stored);
  }, []);

  const setTheme = useCallback((next: Theme) => {
    setThemeState(next);
    applyTheme(next);
    storeTheme(next);
  }, []);

  return { theme, setTheme };
}
