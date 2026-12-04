// Dibuja el contenido del panel lateral: la vista de inicio (lista) y la de detalle.
// Cada función recibe el panel, los datos y las acciones ("handlers") que debe llamar
// cuando el usuario pulsa algo. Así este archivo no sabe nada del mapa ni del guardado.

import { ACTIVITIES, activityOf } from "./activities.js";
import { applyFilters, periodOptions, countryOptions, hasActiveFilters } from "./filters.js";
import { computeStats } from "./stats.js";
import { fmtKm, fmtM, fmtDate, esc, backButton } from "./format.js";
import { placesOf } from "./album.js";
import { releasePhotos } from "./detail.js";

const ICON_SEARCH = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="11" cy="11" r="7" stroke="currentColor" stroke-width="2"/><path d="m20 20-3.5-3.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`;
const ICON_FOLDER = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>`;
const CHEVRON = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m9 18 6-6-6-6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;


// Insignia hexagonal con una montaña: el mismo dibujo que las insignias de la colección

// Resumen de la colección para la tarjeta de inicio: países y regiones (insignias) visitados
// Countries and region badges the routes go through (same rules as the collection)
export function collectionCounts(routes) {
  const countries = new Set(), regions = new Set();
  for (const r of routes) {
    const p = placesOf(r);
    for (const c of p.countries) countries.add(c.iso);
  }
  // Igual que en la colección: solo cuentan las regiones de los países que cuentan
  for (const r of routes) for (const g of placesOf(r).regions) if (countries.has(g.iso)) regions.add(g.id);
  return { countries: countries.size, regions: regions.size };
}

export const stat = (value, label) =>
  `<div class="stat"><strong>${esc(value)}</strong><span>${esc(label)}</span></div>`;

// ---------- Inicio ----------
// state: { routes, folders, filters, tab }   (tab = "list" | "folders")
// handlers: onAdd, onOpen, onTab, onVisibleChange, onOpenFolder, onNewFolder, onRecord (recording banner)
export function renderHome(panel, state, handlers) {
  releasePhotos();
  const { routes, folders, filters, tab } = state;

  panel.innerHTML = `
    <header class="panel-header">
      <h1 class="large-title">Routes</h1>
      <button class="btn secondary" data-action="add" title="Add a route from a GPX or KML file, or restore a backup">Import</button>
    </header>
    ${state.recBanner ?? ""}
    <label class="search">
      ${ICON_SEARCH}
      <input type="search" placeholder="Search routes, places or countries…" value="${esc(filters.query)}" aria-label="Search">
    </label>
    <div class="stat-row" id="totals"></div>
    <div class="tabs" role="tablist">
      <button role="tab" data-tab="list" aria-selected="${tab === "list"}">List</button>
      <button role="tab" data-tab="folders" aria-selected="${tab === "folders"}">Folders</button>
    </div>
    <div id="homeContent"></div>`;

  panel.querySelector('[data-action="add"]').addEventListener("click", handlers.onAdd);
  panel.querySelector('[data-action="recording"]')?.addEventListener("click", handlers.onRecord);
  for (const b of panel.querySelectorAll("[data-tab]")) {
    b.addEventListener("click", () => handlers.onTab(b.dataset.tab));
  }

  const content = panel.querySelector("#homeContent");
  const totals = panel.querySelector("#totals");
  const search = panel.querySelector(".search input");

  if (tab === "folders") {
    renderFolderList(content, routes, folders, handlers);
    totals.innerHTML = totalsHtml(routes);
    handlers.onVisibleChange(routes);
    // Escribir en el buscador te lleva a la lista, que es donde se filtra
    search.addEventListener("input", () => {
      filters.query = search.value;
      handlers.onTab("list", { focusSearch: true });
    });
    return;
  }

  // Pestaña Lista: filtros + resultados
  content.innerHTML = `
    <div class="filters">
      <select class="pill" data-filter="activity" aria-label="Activity">
        <option value="all">Activity</option>
        ${Object.entries(ACTIVITIES).map(([k, a]) => `<option value="${k}">${a.label}</option>`).join("")}
      </select>
      ${countryOptions(routes).length ? `
        <select class="pill" data-filter="country" aria-label="Country">
          <option value="all">Country</option>
          ${countryOptions(routes).map(([iso, name]) => `<option value="${iso}">${esc(name)}</option>`).join("")}
        </select>` : ""}
      <select class="pill" data-filter="period" aria-label="Date">
        ${periodOptions(routes).map(([v, l]) => `<option value="${v}">${l}</option>`).join("")}
      </select>
      <button class="clear" hidden>Clear filters</button>
    </div>
    <div class="section-label" id="resultsLabel"></div>
    <div id="results"></div>`;

  const selects = content.querySelectorAll("select[data-filter]");
  const clear = content.querySelector(".clear");
  for (const sel of selects) sel.value = filters[sel.dataset.filter];

  // Solo se vuelve a pintar la lista (no el panel entero), para no perder
  // lo que estás escribiendo en el buscador
  function update() {
    const visible = applyFilters(routes, filters);
    totals.innerHTML = totalsHtml(visible);
    for (const sel of selects) sel.classList.toggle("active", sel.value !== "all");
    clear.hidden = !hasActiveFilters(filters);
    content.querySelector("#resultsLabel").textContent = hasActiveFilters(filters)
      ? `${visible.length} of ${routes.length} routes`
      : "My routes";
    const results = content.querySelector("#results");
    results.innerHTML = routeListHtml(
      visible,
      routes.length
        ? "No routes match the filters."
        : "No routes yet. Press <b>Record</b> to track one with your GPS, <b>Import</b> a GPX or KML file, or load the sample routes to try the app."
    );
    bindRouteItems(results, routes, handlers.onOpen);
    handlers.onVisibleChange(visible);
  }

  search.addEventListener("input", () => { filters.query = search.value; update(); });
  for (const sel of selects) {
    sel.addEventListener("change", () => { filters[sel.dataset.filter] = sel.value; update(); });
  }
  clear.addEventListener("click", () => {
    Object.assign(filters, { query: "", activity: "all", period: "all", country: "all" });
    search.value = "";
    for (const sel of selects) sel.value = "all";
    update();
  });
  update();
  if (state.focusSearch) search.focus();
}

function renderFolderList(content, routes, folders, { onOpenFolder, onNewFolder }) {
  const rows = [...folders]
    .sort((a, b) => a.name.localeCompare(b.name, "en"))
    .map((f) => {
      const inFolder = routes.filter((r) => r.folderId === f.id);
      const km = inFolder.reduce((sum, r) => sum + computeStats(r.points).distanceKm, 0);
      const count = `${inFolder.length} ${inFolder.length === 1 ? "route" : "routes"}`;
      return folderRow(f.id, f.name, inFolder.length ? `${count} · ${fmtKm(km)}` : "Empty");
    });
  const loose = routes.filter((r) => !r.folderId).length;
  if (loose) rows.push(folderRow("", "No folder", `${loose} ${loose === 1 ? "route" : "routes"}`, true));

  content.innerHTML = `
    <div class="section-header">
      <div class="section-label">Folders</div>
      <button class="link" data-action="new-folder">+ Nueva</button>
    </div>
    ${rows.length ? `<ul class="route-list">${rows.join("")}</ul>`
      : `<p class="empty">Create folders to group routes: a trip, a mountain range, a Camino…</p>`}`;

  content.querySelector('[data-action="new-folder"]').addEventListener("click", onNewFolder);
  for (const el of content.querySelectorAll(".folder-row")) {
    el.addEventListener("click", () => onOpenFolder(el.dataset.id || null));
  }
}

function folderRow(id, name, meta, muted = false) {
  return `
    <li>
      <button class="route-item folder-row" data-id="${id}">
        <span class="folder-icon${muted ? " muted" : ""}">${ICON_FOLDER}</span>
        <span class="info"><strong>${esc(name)}</strong><span>${esc(meta)}</span></span>
        ${CHEVRON}
      </button>
    </li>`;
}

// ---------- Carpeta ----------
// folder = { id, name } o null para "Sin carpeta"
export function renderFolder(panel, { folder, routes }, handlers) {
  const { onBack, onOpen, onRename, onDelete, onVisibleChange, onAddExisting, onRemoveRoute } = handlers;
  releasePhotos();
  panel.innerHTML = `
    ${backButton("Folders")}
    <div class="detail-title"><h2>${esc(folder ? folder.name : "No folder")}</h2></div>
    <div class="stat-row">${totalsHtml(routes)}</div>
    ${folder ? `
      <div class="folder-actions">
        <button class="btn primary" data-action="add-existing">+ Add routes</button>
      </div>` : ""}
    <div class="section-label">Routes</div>
    <div id="results">${routeListHtml(
      routes,
      "This folder is empty. Press <b>+ Add routes</b> to pick from the routes you already have.",
      { removable: !!folder }
    )}</div>
    ${folder ? `
      <div class="detail-actions">
        <button class="btn secondary" data-action="rename">Renombrar</button>
        <button class="btn danger" data-action="delete">Delete folder</button>
      </div>` : ""}`;

  const results = panel.querySelector("#results");
  panel.querySelector('[data-action="back"]').addEventListener("click", onBack);
  bindRouteItems(results, routes, onOpen);
  if (folder) {
    panel.querySelector('[data-action="add-existing"]').addEventListener("click", onAddExisting);
    panel.querySelector('[data-action="rename"]').addEventListener("click", onRename);
    panel.querySelector('[data-action="delete"]').addEventListener("click", onDelete);
    for (const b of results.querySelectorAll(".remove-from-folder")) {
      b.addEventListener("click", () => onRemoveRoute(routes.find((r) => r.id === b.dataset.id)));
    }
  }
  onVisibleChange(routes);
}

// ---------- Piezas compartidas ----------
export function totalsHtml(routes) {
  let km = 0, gain = 0;
  for (const r of routes) {
    const s = computeStats(r.points);
    km += s.distanceKm;
    gain += s.gainM ?? 0;
  }
  // Con muchas rutas los totales crecen: sin decimales a partir de 100 km para que quepan
  const kmText = km >= 100 ? `${fmtM(km)} km` : fmtKm(km);
  return stat(routes.length, "Routes") + stat(kmText, "Distance") + stat(`${fmtM(gain)} m`, "Elevation +");
}

function routeListHtml(routes, emptyText, { removable = false } = {}) {
  if (!routes.length) return `<p class="empty">${emptyText}</p>`;
  const items = routes.map((route) => ({ route, stats: computeStats(route.points) }));
  // Más recientes arriba; las rutas sin fecha, al final
  items.sort((a, b) => (b.route.date ?? "").localeCompare(a.route.date ?? ""));
  return `<ul class="route-list">${items.map((i) => routeItem(i, removable)).join("")}</ul>`;
}

function bindRouteItems(container, routes, onOpen) {
  for (const el of container.querySelectorAll(".route-item[data-id]")) {
    el.addEventListener("click", () => onOpen(routes.find((r) => r.id === el.dataset.id)));
  }
}

function routeItem({ route, stats }, removable = false) {
  const gain = stats.gainM !== null ? ` · +${fmtM(stats.gainM)} m` : "";
  const days = route.stageStarts?.length ? ` · ${route.stageStarts.length + 1} days` : "";
  return `
    <li class="${removable ? "removable" : ""}">
      <button class="route-item" data-id="${route.id}">
        <i class="activity-bar" style="background:${activityOf(route.activity).color}"></i>
        <span class="info">
          <strong>${esc(route.name)}</strong>
          <span>${fmtDate(route.date)}${days} · ${fmtKm(stats.distanceKm)}${gain}</span>
        </span>
        ${CHEVRON}
      </button>
      ${removable ? `<button class="remove-from-folder" data-id="${route.id}" title="Remove from folder" aria-label="Remove from folder">×</button>` : ""}
    </li>`;
}

