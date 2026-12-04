// Color theme: follow the system, or force light or dark (see docs/specs/dark-theme.md).
// The choice is stored on this device. index.html applies it before the first paint;
// this module keeps it up to date while the app runs.

export const THEME_PREFS = ["system", "light", "dark"];
export const THEME_KEY = "traildex-theme";

/** Normalizes a stored value: anything unknown means "system". */
export function normalizePref(value) {
  return THEME_PREFS.includes(value) ? value : "system";
}

/** The theme to show for a preference, given whether the system is in dark mode. */
export function resolveTheme(pref, systemDark) {
  const p = normalizePref(pref);
  return p === "system" ? (systemDark ? "dark" : "light") : p;
}

const media = () => window.matchMedia?.("(prefers-color-scheme: dark)");

export function getThemePref() {
  try { return normalizePref(localStorage.getItem(THEME_KEY)); } catch { return "system"; }
}

export function applyTheme(pref = getThemePref()) {
  const theme = resolveTheme(pref, media()?.matches ?? false);
  document.documentElement.dataset.theme = theme;
  // Browser bar color follows the surface token of the theme just applied
  const bar = getComputedStyle(document.documentElement).getPropertyValue("--color-surface").trim();
  if (bar) document.querySelector('meta[name="theme-color"]')?.setAttribute("content", bar);
  return theme;
}

export function setThemePref(pref) {
  const p = normalizePref(pref);
  try {
    if (p === "system") localStorage.removeItem(THEME_KEY);
    else localStorage.setItem(THEME_KEY, p);
  } catch { /* private mode: the choice lasts until reload */ }
  applyTheme(p);
  current = p;
}

let current = "system";
/** Applies the stored theme and follows system changes while the preference is "system". */
export function initTheme() {
  current = getThemePref();
  applyTheme(current);
  media()?.addEventListener?.("change", () => applyTheme(current));
}

export const currentThemePref = () => current;
