// Profile tab: a summary of the collection and the app settings (theme, backup export,
// sample routes). It replaces the old Settings window (docs/specs/tab-bar.md).

import { THEME_PREFS, currentThemePref, setThemePref } from "./theme.js";
import { stat, totalsHtml, collectionCounts } from "./ui.js";
import { releasePhotos } from "./detail.js";

const THEME_LABELS = { system: "System", light: "Light", dark: "Dark" };

// state: { routes, hasDemo, canExport }
// h: { onExport (optional: without it, native app, there is no backup section), onDemo }
export function renderProfile(panel, state, h) {
  releasePhotos();
  const { routes } = state;
  const pref = currentThemePref();
  panel.innerHTML = `
    <header class="panel-header"><h1>Profile</h1></header>
    <section class="profile-summary" aria-label="Summary">
      <div class="stat-row">${totalsHtml(routes)}${countriesStat(routes)}</div>
    </section>
    <section class="setting">
      <div class="setting-text">
        <strong id="themeLabel">Appearance</strong>
        <span>System follows your device's light or dark mode.</span>
      </div>
      <div class="segmented" role="radiogroup" aria-labelledby="themeLabel">
        ${THEME_PREFS.map((p) => `<button type="button" role="radio" data-theme-pref="${p}" aria-checked="${p === pref}">${THEME_LABELS[p]}</button>`).join("")}
      </div>
    </section>
    ${h.onExport ? `<section class="setting">
      <div class="setting-text">
        <strong>Backup</strong>
        <span>${state.canExport ? "Download a file with all your routes, folders and photos." : "Nothing to back up yet: sample routes are not exported."}</span>
      </div>
      <button type="button" class="btn secondary" data-action="export"${state.canExport ? "" : " disabled"}>Export backup</button>
    </section>` : ""}
    <section class="setting">
      <div class="setting-text">
        <strong>Sample routes</strong>
        <span>${state.hasDemo ? "Your own routes are not touched." : "About 60 routes around the world, to see the app full."}</span>
      </div>
      <button type="button" class="btn secondary" data-action="demo">${state.hasDemo ? "Remove sample routes" : "Load sample routes"}</button>
    </section>`;

  const buttons = panel.querySelectorAll("[data-theme-pref]");
  for (const b of buttons) {
    b.addEventListener("click", () => {
      setThemePref(b.dataset.themePref);
      for (const o of buttons) o.setAttribute("aria-checked", String(o === b));
    });
  }
  panel.querySelector('[data-action="export"]')?.addEventListener("click", h.onExport);
  panel.querySelector('[data-action="demo"]').addEventListener("click", h.onDemo);
}

function countriesStat(routes) {
  const { countries } = collectionCounts(routes);
  return stat(countries, countries === 1 ? "Country" : "Countries");
}

// Countries are worked out in the background after a route is added: refresh the number
export function updateProfileCountries(panel, routes) {
  const row = panel.querySelector(".profile-summary .stat-row");
  if (row) row.innerHTML = totalsHtml(routes) + countriesStat(routes);
}
