// Pure navigation logic for the tab bar and the back button (docs/specs/tab-bar.md).
// No DOM and no map: main.js turns screens into history entries with these helpers,
// pushes or replaces them, and turns the entry from a popstate back into a screen.
//
// An entry is a plain object that history.pushState can store:
//   { tab: "globe" }                                  the globe on its own
//   { tab: "globe", folder?, route: "id" }            route detail on the globe (folder = where it was opened)
//   { tab: "routes" }                                 route list and folders
//   { tab: "routes", folder: "id" | null }            a folder (null = "No folder")
//   { tab: "collection", view, rarity, continent, iso, regionId }
//   { tab: "record" }  { tab: "profile" }

export const TABS = ["collection", "routes", "globe", "record", "profile"];

// Collection fields that are a level (pushed); view and rarity are filters (replaced)
const COLLECTION_LEVELS = ["continent", "iso", "regionId"];
const COLLECTION_DEFAULTS = { view: "map", rarity: null, continent: null, iso: null, regionId: null };
const VIEWS = ["map", "cards", "achievements"];

const isId = (v) => typeof v === "string" && v.length > 0;

/**
 * Builds a clean entry for a screen. Unknown tabs fall back to globe home and
 * fields that do not belong to the tab are dropped, so equal screens give equal entries.
 */
export function entryFor(screen = {}) {
  const tab = TABS.includes(screen.tab) ? screen.tab : "globe";
  const hasFolder = isId(screen.folder) || screen.folder === null;
  if (tab === "globe") {
    const entry = { tab };
    if (isId(screen.route)) {
      if (hasFolder) entry.folder = screen.folder;
      entry.route = screen.route;
    }
    return entry;
  }
  if (tab === "routes") return hasFolder ? { tab, folder: screen.folder } : { tab };
  if (tab === "collection") {
    const entry = { tab };
    for (const [key, fallback] of Object.entries(COLLECTION_DEFAULTS)) {
      const value = screen[key];
      entry[key] = value === undefined ? fallback : value;
    }
    if (!VIEWS.includes(entry.view)) entry.view = "map";
    if (!Number.isInteger(entry.rarity)) entry.rarity = null;
    for (const key of COLLECTION_LEVELS) if (!isId(entry[key])) entry[key] = null;
    return entry;
  }
  return { tab };
}

/** True when two entries describe the same screen. */
export function sameEntry(a, b) {
  const x = entryFor(a), y = entryFor(b);
  const keys = new Set([...Object.keys(x), ...Object.keys(y)]);
  for (const k of keys) if (x[k] !== y[k]) return false;
  return true;
}

/**
 * What going from `current` to `next` does to the history:
 *   "none"    same screen (for example tapping the tab that is already open)
 *   "replace" same place, different filter (collection view or rarity)
 *   "push"    a new place: another tab, a folder, a route, a collection level
 */
export function navStep(current, next) {
  const a = entryFor(current), b = entryFor(next);
  if (sameEntry(a, b)) return "none";
  if (a.tab !== b.tab) return "push";
  if (a.tab === "collection") {
    const levelChanged = COLLECTION_LEVELS.some((k) => a[k] !== b[k]);
    return levelChanged ? "push" : "replace";
  }
  return "push";
}

/**
 * Turns a history.state value back into an entry. Anything that is not an entry
 * (null on the first page load, or state left by an older version) is globe home.
 */
export function parseEntry(state) {
  if (!state || typeof state !== "object" || !TABS.includes(state.tab)) return { tab: "globe" };
  return entryFor(state);
}
