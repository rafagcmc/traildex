// Profile tab (docs/specs/premium-look.md): a drawn globe with your routes, an all-time
// summary block with the last 12 months, kilometres per activity and the app settings
// (theme, backup export, sample routes). It replaced the old Settings window.

import { THEME_PREFS, currentThemePref, setThemePref } from "./theme.js";
import { collectionCounts } from "./ui.js";
import { releasePhotos } from "./detail.js";
import { ACTIVITIES } from "./activities.js";
import { computeStats } from "./stats.js";
import { fmtM, esc } from "./format.js";
import { loadCountries } from "./geo.js";
import { kmByActivity, monthlyKm, globeCenter, project, ringPath, linePath } from "./profileStats.js";

const THEME_LABELS = { system: "System", light: "Light", dark: "Dark" };
const R = 150; // globe radius in SVG units (viewBox -170 -170 340 340)
const MAX_LINE_POINTS = 200; // per route on the globe: plenty at this size

const ACT_ICONS = {
  hiking: `<path d="m3 19 6-10 4 6 3-4 5 8z" fill="currentColor"/>`,
  bike: `<circle cx="6" cy="16" r="3.5" stroke="currentColor" stroke-width="2"/><circle cx="18" cy="16" r="3.5" stroke="currentColor" stroke-width="2"/><path d="m6 16 4-8h5l3 8M10 8l3 8" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>`,
  camino: `<path d="M12 3v18M12 3c3 2 5 5 5 9M12 3c-3 2-5 5-5 9" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>`,
};
const CHEVRON = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m9 18 6-6-6-6" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

// state: { routes, hasDemo, canExport, today? }
// h: { onExport (optional: without it, native app, there is no backup row), onDemo }
export function renderProfile(panel, state, h) {
  releasePhotos();
  const { routes } = state;
  const stats = new Map(routes.map((r) => [r, computeStats(r.points)]));
  const kmOf = (r) => stats.get(r)?.distanceKm ?? 0;
  const totalKm = routes.reduce((s, r) => s + kmOf(r), 0);
  const gain = routes.reduce((s, r) => s + (stats.get(r)?.gainM ?? 0), 0);
  const months = monthlyKm(routes, state.today ?? new Date(), kmOf);
  const maxMonth = Math.max(...months.map((m) => m.km), 0);
  const byAct = kmByActivity(routes, kmOf);
  const center = globeCenter(routes, kmOf);
  const pref = currentThemePref();

  panel.innerHTML = `
    <header class="page-head"><h1 class="large-title">Profile</h1></header>
    <div class="pf-globe" aria-hidden="true">
      <svg viewBox="-170 -170 340 340">
        <circle class="pf-sphere" r="${R}"/>
        <g class="pf-land"></g>
        <path class="pf-grid" d="${graticule(center)}"/>
        <g class="pf-routes">${routesSvg(routes, center)}</g>
      </svg>
    </div>
    <section class="pf-hero" aria-label="All time">
      <div class="pf-hero-top"><span>All time</span><span class="pf-chip" data-f="chip">${chipText(routes)}</span></div>
      <div class="pf-km"><strong>${fmtM(totalKm)}</strong> km</div>
      <div class="pf-bars" role="img" aria-label="Kilometres per month, last 12 months">
        ${months.map((m, i) => `<span class="${i === 11 ? "now" : ""}" style="height:${barHeight(m.km, maxMonth)}%;--stagger:${i}" title="${m.key}: ${fmtM(m.km)} km"></span>`).join("")}
      </div>
      <p class="pf-caption">Last 12 months · +${fmtM(gain)} m climbed</p>
    </section>
    <div class="pf-acts">
      ${Object.entries(ACTIVITIES).map(([k, a]) => `
        <div class="pf-act">
          <span class="pf-act-icon" style="--ac:${a.color}"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">${ACT_ICONS[k]}</svg></span>
          <strong>${fmtM(byAct[k])}</strong>
          <span>km ${k === "hiking" ? "hiking" : k === "bike" ? "by bike" : "Camino"}</span>
        </div>`).join("")}
    </div>
    <section class="group" aria-label="Settings">
      <div class="group-row stack">
        <span id="themeLabel">Appearance</span>
        <div class="segmented" role="radiogroup" aria-labelledby="themeLabel">
          ${THEME_PREFS.map((p) => `<button type="button" role="radio" data-theme-pref="${p}" aria-checked="${p === pref}">${THEME_LABELS[p]}</button>`).join("")}
        </div>
      </div>
      ${h.onExport ? `<button type="button" class="group-row" data-action="export"${state.canExport ? "" : " disabled"}>
        <span>Export backup</span><span class="group-value">${CHEVRON}</span>
      </button>` : ""}
      <button type="button" class="group-row" data-action="demo">
        <span>Sample routes</span><span class="group-value">${state.hasDemo ? "Remove" : "Load"}${CHEVRON}</span>
      </button>
    </section>
    <p class="group-note">${esc(note(state, Boolean(h.onExport)))}</p>`;

  const buttons = panel.querySelectorAll("[data-theme-pref]");
  for (const b of buttons) {
    b.addEventListener("click", () => {
      setThemePref(b.dataset.themePref);
      for (const o of buttons) o.setAttribute("aria-checked", String(o === b));
    });
  }
  panel.querySelector('[data-action="export"]')?.addEventListener("click", h.onExport);
  panel.querySelector('[data-action="demo"]').addEventListener("click", h.onDemo);

  // Country shapes come from the file the collection uses; drawn when it is loaded
  const land = panel.querySelector(".pf-land");
  loadCountries().then(({ features }) => {
    if (!land.isConnected) return;
    const d = features.flatMap((f) => (f.polys ?? []).map((poly) => ringPath(poly[0], center, R))).join("");
    land.innerHTML = `<path d="${d}"/>`;
  }).catch(() => {}); // without countries the globe still shows the sphere and the routes
}

function note(state, web) {
  if (state.hasDemo) return "Sample routes count in these totals and are never exported. Your own routes are not touched when you remove them.";
  if (!web) return "Your routes stay on this device.";
  return state.canExport ? "Your routes stay on this device. Export a backup before changing phone." : "Load the sample routes to see the app full: about 60 routes around the world.";
}

function chipText(routes) {
  const { countries } = collectionCounts(routes);
  return `${routes.length} ${routes.length === 1 ? "route" : "routes"} · ${countries} ${countries === 1 ? "country" : "countries"}`;
}

// A month with any kilometres always shows a small bar; empty months a thin line
function barHeight(km, max) {
  if (!max || !km) return 4;
  return Math.max(10, Math.round((km / max) * 100));
}

// Meridians every 30° and parallels every 30°, as one path
function graticule(center) {
  const lines = [];
  for (let lon = -180; lon < 180; lon += 30) lines.push(Array.from({ length: 37 }, (_, i) => ({ lon, lat: -90 + i * 5 })));
  for (let lat = -60; lat <= 60; lat += 30) lines.push(Array.from({ length: 73 }, (_, i) => ({ lon: -180 + i * 5, lat })));
  return lines.map((pts) => linePath(pts, center, R)).join("");
}

// Each route: its line, plus a dot at its start so short routes still show at globe scale
function routesSvg(routes, center) {
  return routes.map((r) => {
    const pts = r.points ?? [];
    if (!pts.length) return "";
    const color = (ACTIVITIES[r.activity] ?? ACTIVITIES.hiking).color;
    const step = Math.max(1, Math.ceil(pts.length / MAX_LINE_POINTS));
    const sampled = pts.filter((_, i) => i % step === 0);
    const d = linePath(sampled, center, R);
    const start = project(pts[0].lon, pts[0].lat, center, R);
    return `<g style="--ac:${color}">${d ? `<path d="${d}" pathLength="1"/>` : ""}${start ? `<circle cx="${start[0].toFixed(1)}" cy="${start[1].toFixed(1)}" r="3.2"/>` : ""}</g>`;
  }).join("");
}

// Countries are worked out in the background after a route is added: refresh the chip
export function updateProfileCountries(panel, routes) {
  const chip = panel.querySelector('[data-f="chip"]');
  if (chip) chip.textContent = chipText(routes);
}
