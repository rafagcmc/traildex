// "Map as MapLibreMap": la clase del mapa se llama Map, igual que el Map de JavaScript
// (diccionario clave → valor). La renombramos para poder usar los dos sin confusión.
import { Map as MapLibreMap, NavigationControl, LngLatBounds, setWorkerUrl } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
// MapLibre procesa las teselas en un "worker" (un hilo aparte para no congelar la página).
// Vite reempaqueta la librería y MapLibre deja de encontrar ese archivo, así que le
// decimos dónde está. "?url" hace que Vite nos dé la ruta final del archivo.
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import "./style.css";
import { initTheme } from "./theme.js";
import { renderProfile, updateProfileCountries } from "./profileView.js";
import { initLargeTitles } from "./largeTitle.js";
import { entryFor, navStep, parseEntry, sameEntry } from "./nav.js";
import { parseTrack } from "./parseTrack.js";
import { computeStats } from "./stats.js";
import {
  saveRoute, loadRoutes, deleteRoute, savePhoto, deletePhotos,
  saveFolder, loadFolders, deleteFolder,
  expand, loadRawRoutes, saveRawRoute, savePhotoWithId, getPhoto,
} from "./storage.js";
import { serializeBackup, parseBackup, planMerge } from "./backup.js";
import { resizeImage } from "./photos.js";
import { activityOf } from "./activities.js";
import { fmtKm, fmtM, fmtDuration, fmtDate, esc } from "./format.js";
import { renderHome, renderFolder } from "./ui.js";
import { renderDetail } from "./detail.js";
import { detectStageStarts, cleanStarts, dayRanges, cumulativeKm, indexAtKm } from "./stages.js";
import { openRouteDialog } from "./routeDialog.js";
import { pickRoutes } from "./routePicker.js";
import { locateRoute, GEO_VERSION, continentsByIso } from "./geo.js";
import { buildAlbum } from "./album.js";
import { renderCollection } from "./collectionView.js";
import { computeAchievements, CATEGORIES } from "./achievements.js";
import { RARITIES } from "./rarity.js";
import { hexMedal } from "./medals.js";
import { createRecorder } from "./recorder.js";
import { renderRecordStart, renderRecording, recordingBanner } from "./recordView.js";
import { countUp, staggerIn, playOnce, reducedMotion } from "./motion.js";
import { withTerrainElevation } from "./elevation.js";
import { initOrbit } from "./orbit.js";
import { globeCenter } from "./profileStats.js";
import { collectionCounts } from "./ui.js";
import { isNativeApp, openLocationSettings } from "./tracker.js";
import { initSheet } from "./sheet.js";
import { newId } from "./id.js";

initTheme();
setWorkerUrl(workerUrl);

// ======================= Mapa =======================
// Estilo vectorial de OpenFreeMap (gratis, sin clave). El mapa llega como
// formas y textos y se dibuja en tu pantalla: nítido a cualquier zoom.
const map = new MapLibreMap({
  container: "map",
  style: "https://tiles.openfreemap.org/styles/liberty",
  center: [-3.7, 40.4], // [longitud, latitud]: empezamos sobre la península
  zoom: 2,
});
map.addControl(new NavigationControl({ visualizePitch: true }), "top-right");

// Relieve: datos de elevación públicos de AWS ("terrarium" = formato de esas teselas)
const DEM_TILES = ["https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"];

map.on("load", () => {
  map.setProjection({ type: "globe" });
  orbit.restyle();
  orbit.intro();

  // Una fuente de elevación para el relieve 3D y otra para el sombreado
  const dem = { type: "raster-dem", tiles: DEM_TILES, tileSize: 256, maxzoom: 15, encoding: "terrarium" };
  map.addSource("terrain", { ...dem, attribution: "Terrain: Mapzen / AWS Open Data" });
  map.addSource("hillshade", dem);
  map.setTerrain({ source: "terrain", exaggeration: 1.3 });

  // Sombreado de montañas, metido por debajo de los textos del mapa
  const firstLabelLayer = map.getStyle().layers.find((l) => l.type === "symbol")?.id;
  map.addLayer(
    {
      id: "hillshade",
      type: "hillshade",
      source: "hillshade",
      paint: { "hillshade-exaggeration": 0.4, "hillshade-shadow-color": "#5a4a3a" }, // tokens: exempt (map stays light by design)
    },
    firstLabelLayer
  );

  map.addSource("routes", { type: "geojson", data: emptyCollection() });
  map.addSource("starts", { type: "geojson", data: emptyCollection() });

  const lineLayout = { "line-join": "round", "line-cap": "round" };
  // Borde blanco debajo + línea de color encima: se lee sobre cualquier fondo.
  // ["get", "color"] lee el color de cada ruta de sus propiedades (según la actividad).
  // docs/specs/globe-orbit.md: routes glow on the globe; the glow fades out at route zooms
  map.addLayer({ id: "routes-glow", type: "line", source: "routes", layout: lineLayout,
    paint: { "line-color": ["get", "color"], "line-width": 10, "line-blur": 8,
      "line-opacity": ["interpolate", ["linear"], ["zoom"], 5, 0.55, 8, 0] } });
  map.addLayer({ id: "routes-casing", type: "line", source: "routes", layout: lineLayout,
    paint: { "line-color": "#ffffff", "line-width": 7 } }); // tokens: exempt (map stays light by design)
  map.addLayer({ id: "routes-line", type: "line", source: "routes", layout: lineLayout,
    paint: { "line-color": ["get", "color"], "line-width": 4 } });
  // La ruta seleccionada, más gruesa. El filtro decide qué ruta se dibuja en esta capa.
  map.addLayer({ id: "route-selected", type: "line", source: "routes", layout: lineLayout,
    filter: ["==", ["get", "id"], ""],
    paint: { "line-color": ["get", "color"], "line-width": 7 } });

  // Rutas de varios días: el día elegido, los puntos donde dormiste y el cursor del editor
  map.addSource("stage", { type: "geojson", data: emptyCollection() });
  map.addSource("overnights", { type: "geojson", data: emptyCollection() });
  map.addSource("cursor", { type: "geojson", data: emptyCollection() });
  map.addLayer({ id: "stage-line", type: "line", source: "stage", layout: lineLayout,
    paint: { "line-color": ["get", "color"], "line-width": 8 } });

  // Soft halo under each start pin; orbit.js makes it pulse while the globe spins
  map.addLayer({ id: "starts-halo", type: "circle", source: "starts",
    paint: { "circle-color": ["get", "color"], "circle-radius": 10, "circle-blur": 1,
      "circle-opacity": ["interpolate", ["linear"], ["zoom"], 5, 0.6, 8, 0] } });
  // Chincheta en el inicio de cada ruta: visible aunque mires el globo entero
  map.addLayer({
    id: "starts",
    type: "circle",
    source: "starts",
    paint: {
      "circle-radius": 6,
      "circle-color": ["get", "color"],
      "circle-stroke-color": "#ffffff", // tokens: exempt (map stays light by design)
      "circle-stroke-width": 2,
    },
  });

  map.addLayer({ id: "overnights", type: "circle", source: "overnights",
    paint: { "circle-radius": 7, "circle-color": "#ffffff", "circle-stroke-color": "#1b1f1d", "circle-stroke-width": 2.5 } }); // tokens: exempt (map stays light by design)
  map.addLayer({ id: "overnight-labels", type: "symbol", source: "overnights",
    layout: { "text-field": ["get", "label"], "text-size": 12, "text-offset": [0, 1.4], "text-anchor": "top",
      "text-font": ["Noto Sans Bold"] },
    paint: { "text-color": "#1b1f1d", "text-halo-color": "#ffffff", "text-halo-width": 1.5 } }); // tokens: exempt (map stays light by design)
  map.addLayer({ id: "cursor", type: "circle", source: "cursor",
    paint: { "circle-radius": 6, "circle-color": "#e8890c", "circle-stroke-color": "#ffffff", "circle-stroke-width": 2 } }); // tokens: exempt (map stays light by design)

  // Grabación en curso: la línea que vas dejando y tu posición
  addRecordingLayers(map);

  // Pulsar una chincheta abre su ruta
  map.on("click", "starts", (e) => {
    const route = routes.find((r) => r.id === e.features[0].properties.id);
    if (route) showDetail(route);
  });
  map.on("mouseenter", "starts", () => (map.getCanvas().style.cursor = "pointer"));
  map.on("mouseleave", "starts", () => (map.getCanvas().style.cursor = ""));

  refreshMap(); // por si las rutas se cargaron antes que el mapa
});

// The line being recorded and your position. Drawn on the globe and on the Record tab's map.
function addRecordingLayers(target) {
  const lineLayout = { "line-join": "round", "line-cap": "round" };
  target.addSource("rec", { type: "geojson", data: emptyCollection() });
  target.addSource("me", { type: "geojson", data: emptyCollection() });
  target.addLayer({ id: "rec-casing", type: "line", source: "rec", layout: lineLayout,
    paint: { "line-color": "#ffffff", "line-width": 8 } }); // tokens: exempt (map stays light by design)
  target.addLayer({ id: "rec-line", type: "line", source: "rec", layout: lineLayout,
    paint: { "line-color": "#e8890c", "line-width": 5 } }); // tokens: exempt (map stays light by design)
  target.addLayer({ id: "me-halo", type: "circle", source: "me",
    paint: { "circle-radius": ["get", "halo"], "circle-color": "#2b6cb0", "circle-opacity": 0.12, "circle-pitch-alignment": "map" } }); // tokens: exempt (map stays light by design)
  target.addLayer({ id: "me", type: "circle", source: "me",
    paint: { "circle-radius": 7, "circle-color": "#2b6cb0", "circle-stroke-color": "#ffffff", "circle-stroke-width": 3 } }); // tokens: exempt (map stays light by design)
}

function emptyCollection() {
  return { type: "FeatureCollection", features: [] };
}

// ======================= Estado =======================
// Cada ruta: { id, name, date, activity, durationMin, notes, photoIds, folderId, points }
let routes = [];
let folders = []; // [{ id, name }]
let selectedId = null;
let shownRoutes = []; // las rutas que se ven ahora en el mapa (según filtros o carpeta)

// Estado de la interfaz: se conserva al ir y volver del detalle
const ui = {
  tab: "list", // "list" | "folders"
  folderId: undefined, // carpeta abierta: id, null = "Sin carpeta", undefined = ninguna
  filters: { query: "", activity: "all", period: "all", country: "all" },
};

const panel = document.getElementById("panel");
const sheetEl = document.getElementById("sheet");
// Profile and Record are full pages, without the globe behind (docs/specs/tab-bar.md)
const pageEl = document.getElementById("page");
const profilePage = document.getElementById("profilePage");
const recordPage = document.getElementById("recordPage");
const routesPage = document.getElementById("routesPage");
const recBody = document.getElementById("recBody");

function showPage(which) {
  pageEl.hidden = false;
  routesPage.hidden = which !== routesPage;
  profilePage.hidden = which !== profilePage;
  recordPage.hidden = which !== recordPage;
  pageEl.scrollTop = 0;
}
const sheet = initSheet(document.getElementById("sheet"), document.querySelector(".sheet-handle"));
const largeTitles = initLargeTitles(document.getElementById("titlebar"), [pageEl, document.getElementById("album")]);

// ======================= Navigation: tab bar and history =======================
// Every screen calls track() with its entry (see nav.js). A new place pushes a browser
// history entry, so the Android back button and the browser back button retrace the
// screens and tabs you visited; popstate puts the previous entry back on screen.
const tabbar = document.getElementById("tabbar");
let current = entryFor({ tab: "globe" });
let restoring = false; // true while popstate redraws an entry: nothing is pushed then
let replaceNext = false; // the next track() replaces the entry (the old screen is gone)

function track(screen) {
  const entry = entryFor(screen);
  const replace = replaceNext;
  replaceNext = false;
  if (!restoring) {
    const step = replace ? "replace" : navStep(current, entry);
    // upIsBack: the in-app back button can use history.back() (the previous entry is
    // the level above), otherwise it replaces this entry with the level above
    if (step === "push") history.pushState({ ...entry, upIsBack: sameEntry(current, upOf(entry)) }, "");
    else if (step === "replace") history.replaceState({ ...entry, upIsBack: history.state?.upIsBack ?? false }, "");
  }
  const tabChanged = entry.tab !== current.tab;
  const routeOpened = Boolean(entry.route) && entry.route !== current.route;
  if (tabChanged) leaveTab(current.tab);
  current = entry;
  markTab();
  // After the screen is drawn: fade the new tab in, and reset the compact title bar
  requestAnimationFrame(() => {
    if (tabChanged) playScreenIn();
    if (routeOpened) countUp(sheetEl, DETAIL_FIGURES);
    largeTitles.update();
  });
}

// Tab change (docs/specs/premium-look.md): the new screen fades in with a short upward move
function playScreenIn() {
  const el = current.tab === "collection" ? albumEl
    : current.tab === "globe" ? (sheetEl.hidden ? null : sheetEl)
    : pageEl.querySelector(".page-body:not([hidden])");
  if (!el) return;
  el.classList.remove("screen-in");
  void el.offsetWidth; // restart the animation
  el.classList.add("screen-in");
  // docs/specs/premium-motion.md: items rise in one after another, figures count up,
  // and one-off animations (Profile bars and globe lines) play once
  staggerIn(el, RISE_ITEMS);
  countUp(el, ".pf-km strong, .pf-act strong");
  playOnce(el);
}

// What rises in when a tab opens, and which route detail figures count up
const RISE_ITEMS = ".route-item, .card, .pf-hero, .pf-act, .group, .rec-acts, .rec-panel, .rec-go";
const DETAIL_FIGURES = ".stat-grid .stat:nth-child(1) strong, .stat-grid .stat:nth-child(3) strong";

// Tab bar: the soft glow sits under the active tab and slides with a spring
const tabGlow = tabbar.querySelector(".tab-glow");
function placeGlow() {
  const b = tabbar.querySelector("[aria-current=page]");
  if (!tabGlow || !b) return;
  tabGlow.style.width = `${b.offsetWidth}px`;
  tabGlow.style.transform = `translateX(${b.offsetLeft}px)`;
  if (!tabGlow.classList.contains("ready")) requestAnimationFrame(() => tabGlow.classList.add("ready"));
}
addEventListener("resize", placeGlow);

// The level above a route or a folder: route → its folder (or the route list), folder → the list
function upOf(entry) {
  if (entry.route && "folder" in entry) return { tab: "routes", folder: entry.folder };
  return { tab: "routes" };
}

// In-app back buttons (route detail, folder): same result as the system back button
// when it goes to the level above; otherwise they go up without leaving a step behind.
function goUp() {
  if (history.state?.upIsBack) return history.back();
  const up = upOf(current);
  replaceNext = true;
  if ("folder" in up) showFolder(up.folder);
  else showHome();
}

function leaveTab(tab) {
  if (tab === "globe") orbit.leave();
  if (tab === "collection") albumEl.hidden = true;
  if (tab === "routes" || tab === "profile" || tab === "record") pageEl.hidden = true;
  if (tab === "record" && !rec.active) rec.unwatch(); // sin grabar no hace falta seguir escuchando el GPS
}

function markTab() {
  for (const b of tabbar.querySelectorAll("[data-tab-target]")) {
    if (b.dataset.tabTarget === current.tab) b.setAttribute("aria-current", "page");
    else b.removeAttribute("aria-current");
  }
  tabbar.querySelector('[data-tab-target="record"]').classList.toggle("recording", Boolean(rec.active));
  placeGlow();
}

tabbar.addEventListener("click", (e) => {
  const tab = e.target.closest("[data-tab-target]")?.dataset.tabTarget;
  if (tab === "globe") showGlobe();
  else if (tab === "routes") showHome();
  else if (tab === "collection") {
    // From another tab the collection opens where you left it; tapping it again goes to its top
    if (current.tab === "collection") Object.assign(collection, { continent: null, iso: null, regionId: null });
    openAlbum();
  } else if (tab === "record") showRecord();
  else if (tab === "profile") showProfile();
});

window.addEventListener("popstate", (e) => {
  const entry = parseEntry(e.state);
  restoring = true;
  try {
    showEntry(entry);
  } finally {
    restoring = false;
  }
  // The route or folder may be gone (deleted, or sample routes removed): keep what is shown
  if (!sameEntry(current, entry)) history.replaceState({ ...current, upIsBack: false }, "");
});

function showEntry(entry) {
  if (entry.tab === "collection") {
    const { view, rarity, continent, iso, regionId } = entry;
    Object.assign(collection, { view, rarity, continent, iso, regionId });
    return openAlbum();
  }
  if (entry.tab === "record") return showRecord();
  if (entry.tab === "profile") return showProfile();
  const folderOk = "folder" in entry && (entry.folder === null || folderById(entry.folder));
  if (entry.tab === "routes") return folderOk ? showFolder(entry.folder) : showHome();
  const route = entry.route && routes.find((r) => r.id === entry.route);
  if (!route) return showGlobe();
  ui.folderId = folderOk ? entry.folder : undefined;
  showDetail(route);
}

// Margen para encuadrar rutas: que no queden debajo del panel (izquierda en el
// ordenador, hoja inferior en el móvil)
function mapPadding() {
  return sheet.isMobile()
    ? { top: 48, bottom: sheet.height() + sheet.space() + 24, left: 32, right: 32 }
    : { top: 80, bottom: 80, left: 420, right: 80 };
}
const fileInput = document.getElementById("fileInput");
const toast = document.getElementById("toast");

// Vuelve a dibujar todas las rutas en el mapa a partir de la lista "routes"
function refreshMap() {
  if (!map.getSource("routes")) return; // el mapa aún no ha cargado: se dibujará al cargar
  // En el detalle se ve la ruta abierta aunque los filtros la oculten
  const selected = routes.find((r) => r.id === selectedId);
  const list = selected && !shownRoutes.includes(selected) ? [...shownRoutes, selected] : shownRoutes;
  const feature = (r, geometry) => ({
    type: "Feature",
    properties: { id: r.id, color: activityOf(r.activity).color },
    geometry,
  });
  map.getSource("routes").setData({
    type: "FeatureCollection",
    features: list.map((r) =>
      feature(r, { type: "LineString", coordinates: r.points.map((p) => [p.lon, p.lat]) })
    ),
  });
  map.getSource("starts").setData({
    type: "FeatureCollection",
    features: list.map((r) =>
      feature(r, { type: "Point", coordinates: [r.points[0].lon, r.points[0].lat] })
    ),
  });
  map.setFilter("route-selected", ["==", ["get", "id"], selectedId ?? ""]);
  if (!selected) showStageOnMap(null);
}

// Dibuja en el mapa las etapas de una ruta: el día elegido resaltado y las pernoctas.
// route = null limpia todo.
function showStageOnMap(route, dayIndex = -1) {
  if (!map.getSource("stage")) return;
  const color = activityOf(route?.activity).color;
  const days = route ? dayRanges(route.points, route.stageStarts) : [];
  const day = days.length > 1 && dayIndex >= 0 ? days[dayIndex] : null;

  map.getSource("stage").setData(day ? {
    type: "Feature",
    properties: { color },
    geometry: { type: "LineString", coordinates: route.points.slice(day.start, day.end + 1).map((p) => [p.lon, p.lat]) },
  } : emptyCollection());
  map.getSource("overnights").setData({
    type: "FeatureCollection",
    features: (route?.stageStarts ?? []).map((i, k) => ({
      type: "Feature",
      properties: { label: `Night ${k + 1}` },
      geometry: { type: "Point", coordinates: [route.points[i].lon, route.points[i].lat] },
    })),
  });
  // Con un día elegido, el resto de la ruta se ve más apagado
  map.setPaintProperty("route-selected", "line-opacity", day ? 0.35 : 1);
}

function showCursor(point) {
  map.getSource("cursor")?.setData(point ? {
    type: "Feature", properties: {}, geometry: { type: "Point", coordinates: [point.lon, point.lat] },
  } : emptyCollection());
}

function flyToRoute(route, points = route.points) {
  const bounds = new LngLatBounds();
  for (const p of points) bounds.extend([p.lon, p.lat]);
  // absolutePadding: the camera's own padding becomes this one, so the orbit view's padding
  // (docs/specs/globe-orbit.md) eases away during the flight instead of adding to it
  map.fitBounds(bounds, { padding: mapPadding(), absolutePadding: true, pitch: 50, duration: 2500 });
}

function showError(message) {
  toast.textContent = message;
  toast.hidden = false;
  clearTimeout(showError.timer);
  showError.timer = setTimeout(() => (toast.hidden = true), 6000);
}
// The toast is the only message channel; this name is for messages that are not errors.
const showMessage = showError;

// ======================= Globe: view from orbit =======================
// docs/specs/globe-orbit.md: space, the globe big and low, a slow spin and "Your planet"
const orbitStats = document.getElementById("orbitStats");
const orbit = initOrbit(map, {
  spaceEl: document.getElementById("space"),
  state: () => ({
    onGlobe: current.tab === "globe" && ui.screen === "globe",
    routeOpen: Boolean(current.route),
    recording: Boolean(rec.active),
    home: orbitHome,
  }),
});
let orbitHome = { lng: -20, lat: 30 }; // where the orbit view looks: the middle of your routes

function renderOrbitStats() {
  const kms = new Map(routes.map((r) => [r, computeStats(r.points ?? []).distanceKm]));
  const km = [...kms.values()].reduce((a, b) => a + b, 0);
  const home = globeCenter(routes, (r) => kms.get(r) ?? 0);
  orbitHome = { lng: home.lon, lat: Math.min(50, Math.max(-35, home.lat)) };
  const { countries } = collectionCounts(routes);
  const n = routes.length;
  orbitStats.innerHTML = `
    <small>Your planet</small>
    <div class="orbit-km"><strong>${fmtM(km)}</strong> km</div>
    <p>${n
      ? `${n} ${n === 1 ? "route" : "routes"} · ${countries} ${countries === 1 ? "country" : "countries"}`
      : "Add or record your first route"}</p>`;
}

// ======================= Vistas =======================
const folderById = (id) => folders.find((f) => f.id === id);

function setShown(list) {
  shownRoutes = list;
  refreshMap();
}

// The globe on its own: every route on the map, no panel over it
function showGlobe() {
  const fromRoute = ui.screen === "detail";
  track({ tab: "globe" });
  ui.screen = "globe";
  renderOrbitStats();
  orbit.enter({ fromRoute });
  if (!fromRoute) countUp(orbitStats, "strong");
  ui.folderId = undefined;
  selectedId = null;
  sheetEl.hidden = true;
  setShown(routes);
}

// Routes tab: the route list and the folders, as a full page
function showHome(options = {}) {
  ui.folderId = undefined;
  ui.screen = "home";
  track({ tab: "routes" });
  if (!options.keepScroll) showPage(routesPage);
  renderHome(routesPage, { routes, folders, filters: ui.filters, tab: ui.tab, recBanner: recordingBanner(rec), ...options }, {
    onAdd: () => fileInput.click(),
    onRecord: showRecord,
    onOpen: showDetail,
    onTab: (tab, opts) => { ui.tab = tab; showHome({ ...opts, keepScroll: true }); },
    onVisibleChange: setShown,
    onOpenFolder: showFolder,
    onNewFolder: async () => {
      const name = prompt("Folder name:")?.trim();
      if (name) { await createFolder(name); showHome(); }
    },
  });
}

// id = carpeta, o null para las rutas "Sin carpeta"
function showFolder(id) {
  ui.screen = "folder";
  ui.folderId = id;
  track({ tab: "routes", folder: id });
  showPage(routesPage);
  const folder = id ? folderById(id) : null;
  renderFolder(routesPage, { folder, routes: routes.filter((r) => (r.folderId ?? null) === id) }, {
    onBack: () => { ui.tab = "folders"; goUp(); },
    onOpen: showDetail,
    onVisibleChange: setShown,
    // Elegir rutas que ya tienes (pueden venir de otra carpeta: se mueven a esta)
    onAddExisting: async () => {
      const ids = await pickRoutes({ folder, routes, folders });
      if (!ids) return;
      for (const r of routes.filter((r) => ids.includes(r.id))) {
        r.folderId = id;
        await saveRoute(r);
      }
      showFolder(id);
    },
    onRemoveRoute: async (route) => {
      route.folderId = null;
      await saveRoute(route);
      showFolder(id);
    },
    onRename: async () => {
      const name = prompt("New folder name:", folder.name)?.trim();
      if (!name) return;
      folder.name = name;
      await saveFolder(folder);
      showFolder(id);
    },
    onDelete: async () => {
      if (!confirm(`Delete the folder "${folder.name}"? Its routes are kept and moved to "No folder".`)) return;
      for (const r of routes.filter((r) => r.folderId === id)) {
        r.folderId = null;
        await saveRoute(r);
      }
      await deleteFolder(id);
      folders = folders.filter((f) => f.id !== id);
      ui.tab = "folders";
      goUp(); // the folder is gone: back to the list, without a step back to it
    },
  });
}

// view: { day: -1 (total) o índice del día, editing: modo editar etapas, fly: mover la cámara }
function showDetail(route, { day = -1, editing = false, fly = true, keepHeight = false } = {}) {
  ui.screen = "detail";
  orbit.leave();
  track({ tab: "globe", folder: ui.folderId, route: route.id });
  sheetEl.hidden = false;
  selectedId = route.id;
  refreshMap();
  showStageOnMap(route, editing ? -1 : day);
  showCursor(null);
  const days = dayRanges(route.points, route.stageStarts);

  // "Volver" lleva a donde estabas: la carpeta abierta o la lista
  const inFolder = ui.folderId !== undefined;
  const cum = cumulativeKm(route.points);
  const stay = { editing: true, fly: false };

  renderDetail(panel, route, {
    day,
    editing,
    backLabel: inFolder ? (folderById(ui.folderId)?.name ?? "No folder") : "My routes",
    folderName: folderById(route.folderId)?.name ?? null,
  }, {
    onBack: goUp,
    onEdit: () => editRoute(route),
    onDelete: () => removeRoute(route),
    onSelectDay: (d) => showDetail(route, { day: d, keepHeight: true }),
    onPeekTap: () => { if (sheet.isMobile() && sheet.state() === 0) sheet.setState(1); },
    onEditStages: () => showDetail(route, { editing: true, fly: false }),
    onDoneStages: () => showDetail(route, { fly: false }),
    onHoverKm: (km) => showCursor(km === null ? null : route.points[indexAtKm(cum, km)]),
    onAddSplit: async (km) => {
      const before = route.stageStarts.length;
      route.stageStarts = cleanStarts([...route.stageStarts, indexAtKm(cum, km)], route.points.length);
      if (route.stageStarts.length === before) return showError("Too close to another split or to the end of the route.");
      await saveRoute(route);
      showDetail(route, stay);
    },
    // Unir un día con el anterior: se quita la división y sus notas pasan al día anterior
    onRemoveSplit: async (start) => {
      const k = route.stageStarts.indexOf(start);
      const prevStart = k > 0 ? route.stageStarts[k - 1] : 0;
      const merged = [route.dayNotes[prevStart], route.dayNotes[start]].filter(Boolean).join("\n\n");
      if (merged) route.dayNotes[prevStart] = merged;
      delete route.dayNotes[start];
      route.stageStarts = route.stageStarts.filter((i) => i !== start);
      await saveRoute(route);
      showDetail(route, stay);
    },
    onSaveDayNotes: async (start, text) => {
      route.dayNotes[start] = text;
      await saveRoute(route);
    },
  });

  // On mobile a route opens with the sheet low (docs/specs/route-sheet.md): the globe shows the
  // route above it. Measured after rendering, and before flying so the camera frames the free space.
  if (fly) panel.scrollTop = 0; // una ruta nueva se abre desde arriba
  if (sheet.isMobile()) {
    if (fly && !keepHeight) sheet.setState(0);
    else if (editing && sheet.state() === 0) sheet.setState(1); // the stage editor needs the profile
    else sheet.setState(sheet.state()); // re-measure the peek for the new content
  }
  if (fly) flyToRoute(route, day >= 0 && days[day] ? route.points.slice(days[day].start, days[day].end + 1) : route.points);
}

// ======================= Acciones =======================
async function createFolder(name) {
  const folder = { id: newId(), name };
  await saveFolder(folder);
  folders.push(folder);
  return folder;
}

// Aplica lo que devuelve el formulario: crea la carpeta nueva si la pidió
async function resolveFolder(result) {
  if (result.newFolderName) result.values.folderId = (await createFolder(result.newFolderName)).id;
}

// Reduce y guarda las fotos nuevas; devuelve sus ids
async function storeNewPhotos(files) {
  const ids = [];
  for (const file of files) {
    try {
      ids.push(await savePhoto(await resizeImage(file)));
    } catch {
      showError(`Could not read the photo ${file.name}.`);
    }
  }
  return ids;
}

// ---- Backup: export and restore (web only) ----
function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

async function dataUrlToBlob(url) {
  return (await fetch(url)).blob();
}

// Local date as YYYY-MM-DD (toISOString would give the UTC date)
function localDateStamp(date = new Date()) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

async function exportBackup() {
  try {
    // Sample routes and folders are not part of the backup
    const storedRoutes = (await loadRawRoutes()).filter((r) => !r.demo);
    const storedFolders = (await loadFolders()).filter((f) => !f.demo);

    const photos = {};
    for (const id of new Set(storedRoutes.flatMap((r) => r.photoIds ?? []))) {
      const blob = await getPhoto(id);
      if (blob) photos[id] = await blobToDataUrl(blob);
    }

    const backup = serializeBackup({ routes: storedRoutes, folders: storedFolders, photos });
    const url = URL.createObjectURL(new Blob([JSON.stringify(backup)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `traildex-backup-${localDateStamp()}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  } catch (err) {
    showError(`Could not export the backup: ${err.message}`);
  }
}

const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

async function restoreBackup(file) {
  let plan;
  let backup;
  let restored;
  try {
    backup = parseBackup(await file.text());
    plan = planMerge(backup, routes.map((r) => r.id), folders.map((f) => f.id));
    // Build the in-memory routes before any write, so a bad route cannot be saved half way
    restored = plan.routes.map((r) => withDefaults({ ...r, points: expand(r.points) }));
  } catch (err) {
    return showError(`${file.name}: ${err.message}`);
  }

  // Order matters: folders, then photos, then routes, so a saved route never
  // points to a missing folder or photo. Importing the same file again finishes the rest.
  try {
    for (const folder of plan.folders) await saveFolder(folder);
    for (const id of plan.photoIds) await savePhotoWithId(id, await dataUrlToBlob(backup.photos[id]));
    for (const route of plan.routes) await saveRawRoute(route);
    folders.push(...plan.folders);
    routes.push(...restored);
  } catch (err) {
    return showError(`Restore stopped: ${err.message}. Import the same file again to finish.`);
  }

  showMessage(
    `Restored ${plural(restored.length, "route")} and ${plural(plan.folders.length, "folder")} · ` +
    `${plan.skippedRoutes + plan.skippedFolders} skipped (already on this device or repeated in the file)`
  );
  showHome();
  for (const r of restored) {
    try {
      await ensureGeo(r);
    } catch (err) {
      console.error(`Could not compute the geo data of "${r.name}":`, err);
    }
  }
  updateProfileCounts();
  announceAchievements();
}

// On Android, Capacitor turns accept extensions into MIME types and drops the
// ones Android cannot map, which greys out .gpx files. Offer every file there
// and check the extension in the change handler instead.
if (isNativeApp()) fileInput.removeAttribute("accept");

// 1) Eliges un archivo → 2) se lee → 3) se abre el formulario ya relleno
fileInput.addEventListener("change", async () => {
  const file = fileInput.files[0];
  fileInput.value = ""; // permite volver a elegir el mismo archivo
  if (!file) return;
  if (!isNativeApp() && /\.json$/i.test(file.name)) return restoreBackup(file);
  // The native picker shows every file, and backup restore is web only
  if (isNativeApp() && !/\.(gpx|kml)$/i.test(file.name)) {
    return showError(`${file.name}: only .gpx and .kml files can be imported.`);
  }

  let parsed;
  try {
    parsed = parseTrack(await file.text(), file.name);
  } catch (err) {
    return showError(`${file.name}: ${err.message}`);
  }

  const stats = computeStats(parsed.points);
  const stageStarts = detectStageStarts(parsed.points, parsed.trackStarts);
  // En rutas de varios días, la duración es la suma de cada día (sin contar las noches)
  const durationMin = stageStarts.length
    ? dayRanges(parsed.points, stageStarts)
        .map((d) => computeStats(parsed.points.slice(d.start, d.end + 1)).durationMin ?? 0)
        .reduce((a, b) => a + b, 0) || null
    : stats.durationMin;
  const summary = [
    `${parsed.points.length} points`,
    fmtKm(stats.distanceKm),
    stats.gainM !== null ? `+${fmtM(stats.gainM)} m` : null,
    durationMin ? fmtDuration(durationMin) : null,
    stageStarts.length ? `${stageStarts.length + 1} days detected` : null,
  ].filter(Boolean).join(" · ");

  const result = await openRouteDialog({
    title: "Add route",
    fileInfo: { name: file.name, summary },
    values: {
      name: file.name.replace(/\.(gpx|kml)$/i, "").replace(/[-_]+/g, " "),
      date: parsed.date,
      activity: "hiking",
      durationMin,
      notes: "",
      folderId: ui.folderId ?? null, // si añades desde una carpeta, va a esa carpeta
    },
    folders,
  });
  if (!result) return;
  await resolveFolder(result);

  const route = {
    id: newId(), // identificador único generado por el navegador
    ...result.values,
    photoIds: await storeNewPhotos(result.newPhotos),
    stageStarts,
    dayNotes: {},
    points: parsed.points,
  };
  await saveRoute(route);
  routes.push(route);
  showDetail(route);
  // En segundo plano: en qué país y región está (para el álbum y los filtros) y si desbloquea logros
  ensureGeo(route).then(announceAchievements);
});

async function editRoute(route) {
  const result = await openRouteDialog({ title: "Edit route", values: route, photoIds: route.photoIds, folders });
  if (!result) return;
  await resolveFolder(result);

  await deletePhotos(result.removedPhotoIds);
  const newIds = await storeNewPhotos(result.newPhotos);
  Object.assign(route, result.values, {
    photoIds: [...route.photoIds.filter((id) => !result.removedPhotoIds.includes(id)), ...newIds],
  });
  await saveRoute(route);
  showDetail(route);
  announceAchievements(); // cambiar la actividad o la fecha puede desbloquear alguno
}

async function removeRoute(route) {
  if (!confirm(`Delete "${route.name}"? This cannot be undone.`)) return;
  await deletePhotos(route.photoIds);
  await deleteRoute(route.id);
  routes = routes.filter((r) => r.id !== route.id);
  goUp(); // the route is gone: back to its folder or the list, without a step back to it
}

// Las rutas guardadas con versiones anteriores no tienen todos los campos:
// les damos valores por defecto para que el resto del código no tenga que comprobarlo.
function withDefaults(route) {
  return {
    activity: "hiking",
    notes: "",
    photoIds: [],
    folderId: null,
    stageStarts: [],
    dayNotes: {},
    durationMin: computeStats(route.points).durationMin,
    ...route,
  };
}

// ======================= Colección =======================
// (El elemento sigue llamándose #album y la función openAlbum por historia del proyecto)
const albumEl = document.getElementById("album");
// iso = país que se ve; regionId = región con el panel desplegado (o "specials", o null)
// view = "map" | "cards" | "achievements"; rarity = filtro de las cartas
const collection = { data: null, achievements: [], view: "map", rarity: null, continent: null, iso: null, regionId: null };

// Calcula (una vez) por qué países y regiones pasa una ruta y lo guarda con ella
const geoJobs = new Map();
function ensureGeo(route) {
  if (route.geo?.version === GEO_VERSION) return Promise.resolve();
  if (!geoJobs.has(route.id)) {
    geoJobs.set(route.id, locateRoute(route.points)
      .then(async (geo) => { route.geo = geo; await saveRoute(route); })
      .catch(() => {}) // sin conexión: se reintentará la próxima vez
      .finally(() => geoJobs.delete(route.id)));
  }
  return geoJobs.get(route.id);
}

const collectionEntry = () => {
  const { view, rarity, continent, iso, regionId } = collection;
  return { tab: "collection", view, rarity, continent, iso, regionId };
};

async function openAlbum() {
  track(collectionEntry());
  ui.screen = "collection";
  albumEl.hidden = false;
  albumEl.innerHTML = `<p class="album-loading">Preparing your collection…</p>`;
  await Promise.all(routes.map(ensureGeo));
  collection.data = await buildAlbum(routes);
  collection.achievements = await achievementsNow(collection.data);
  if (current.tab === "collection") drawCollection(); // you may have switched tab meanwhile
}

function drawCollection() {
  const { data, achievements, view, rarity, continent, iso, regionId } = collection;
  return renderCollection(albumEl, { album: data, achievements, view, rarity, continent, iso, regionId }, {
    // Moverse entre niveles (mundo → continente → país) o abrir el panel de una región
    onNavigate: (next) => {
      Object.assign(collection, next);
      track(collectionEntry());
      drawCollection();
      if (next.view) albumEl.scrollTop = 0;
    },
    onOpenRoute: (id) => {
      const route = routes.find((r) => r.id === id);
      if (route) showDetail(route);
    },
  });
}

// Teclado: Esc cierra el panel de la región, luego sube un nivel (país → continente →
// mundo) y por último vuelve a la pestaña Globe
document.addEventListener("keydown", (e) => {
  if (albumEl.hidden || document.querySelector("dialog[open]") || e.key !== "Escape") return;
  if (collection.regionId) collection.regionId = null;
  else if (collection.iso) {
    collection.continent = collection.data.countries.find((c) => c.iso === collection.iso)?.continent ?? null;
    collection.iso = null;
  } else if (collection.continent) collection.continent = null;
  else return showGlobe();
  track(collectionEntry());
  drawCollection();
});

// ======================= Grabar con el GPS =======================
const rec = createRecorder({ onChange: onRecordingChange });
ui.recActivity = "hiking";
let follow = { on: true, pausedUntil: 0, centered: false };

function showRecord() {
  track({ tab: "record" });
  ui.screen = "record";
  showPage(recordPage);
  recBody.innerHTML = "";
  follow = { on: true, pausedUntil: 0, centered: false };
  ensureRecMap();
  rec.watch(); // empieza a buscar señal ya, para que esté lista al pulsar Empezar
  drawRecord();
  drawRecordingOnMap();
}

// The Record tab's own map: a flat street map that follows you, with the recorded line.
// Created the first time the tab opens; MapLibre needs a visible container to size itself.
let recMap = null;
function ensureRecMap() {
  if (recMap) return recMap.resize();
  recMap = new MapLibreMap({
    container: "recMap",
    style: "https://tiles.openfreemap.org/styles/liberty",
    center: map.getCenter(),
    zoom: 3,
    attributionControl: { compact: true },
  });
  recMap.on("load", () => {
    addRecordingLayers(recMap);
    drawRecordingOnMap();
  });
  recMap.on("dragstart", (e) => { if (e.originalEvent) follow.pausedUntil = Date.now() + 20000; });
}

function drawRecord() {
  const h = {
    onActivity: (a) => { ui.recActivity = a; drawRecord(); },
    onStart: (a) => { rec.start(a); recBody.innerHTML = ""; drawRecord(); },
    onPause: () => rec.pause(),
    onResume: () => rec.resume(),
    onFinish: finishRecording,
    onSettings: openLocationSettings,
  };
  if (rec.active) renderRecording(recBody, rec, h);
  else renderRecordStart(recBody, { gps: rec.gps, activity: ui.recActivity }, h);
  const discard = recBody.querySelector("[data-action=discard]");
  if (!discard && rec.active) {
    recBody.querySelector(".rec-live")?.insertAdjacentHTML("beforeend", `<button class="link rec-discard" data-action="discard">Discard recording</button>`);
    recBody.querySelector("[data-action=discard]").onclick = async () => {
      if (!confirm("Discard this recording? The recorded points will be lost.")) return;
      await rec.discard();
      showRecord();
    };
  }
}

// Cada posición nueva, cada pausa y cada segundo del reloj
function onRecordingChange() {
  markTab(); // the dot on the Record tab
  if (ui.screen === "record") drawRecord();
  else {
    // En el inicio, la barra "Grabando" lleva el tiempo y los km al día
    const banner = routesPage.querySelector(".rec-banner");
    if (banner && rec.active) {
      banner.outerHTML = recordingBanner(rec);
      routesPage.querySelector(".rec-banner").onclick = showRecord;
    }
  }
  drawRecordingOnMap();
}
setInterval(() => rec.state?.status === "recording" && onRecordingChange(), 1000);

function drawRecordingOnMap() {
  const pts = rec.state?.points ?? [];
  const line = pts.length > 1
    ? { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: pts.map((p) => [p.lon, p.lat]) } }
    : emptyCollection();
  const last = rec.gps.last;
  const me = (show) => show ? {
    type: "Feature", properties: { halo: Math.min(40, Math.max(10, (rec.gps.acc ?? 10) / 2)) },
    geometry: { type: "Point", coordinates: [last.lon, last.lat] },
  } : emptyCollection();
  // The globe shows a recording in progress; the Record tab's map also shows you before you start
  if (map.getSource("rec")) {
    map.getSource("rec").setData(line);
    map.getSource("me").setData(me(last && rec.active));
  }
  if (!recMap?.getSource("rec")) return;
  recMap.getSource("rec").setData(line);
  recMap.getSource("me").setData(me(last));
  // La cámara te sigue, salvo un rato después de que muevas tú el mapa
  if (last && ui.screen === "record" && Date.now() > follow.pausedUntil) {
    if (!follow.centered) {
      follow.centered = true;
      recMap.flyTo({ center: [last.lon, last.lat], zoom: 15.5, duration: 1500 });
    } else if (follow.last !== last) {
      recMap.easeTo({ center: [last.lon, last.lat], duration: 800 });
    }
    follow.last = last;
  }
}

async function finishRecording() {
  rec.pause(); // el reloj se para mientras rellenas los datos
  const data = await rec.finish();
  if (data.points.length < 2) {
    if (confirm("No points recorded yet (a GPS signal is needed). Discard the recording?")) {
      await rec.discard();
      showRecord();
    }
    return;
  }
  showError("Correcting elevation with the terrain model…");
  const { points, corrected } = await withTerrainElevation(data.points);
  toast.hidden = true;
  const stats = computeStats(points);
  const stageStarts = detectStageStarts(points);
  const date = new Date(data.startedAt);
  const isoDate = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  const summary = [
    fmtKm(stats.distanceKm),
    stats.gainM !== null ? `+${fmtM(stats.gainM)} m` : null,
    fmtDuration(data.movingMin),
    corrected ? "terrain elevation" : "GPS elevation (offline)",
  ].filter(Boolean).join(" · ");

  const result = await openRouteDialog({
    title: "Save recorded route",
    fileInfo: { name: "Recorded with GPS", summary },
    values: {
      name: `${activityOf(data.activity).label} · ${fmtDate(isoDate)}`,
      date: isoDate,
      activity: data.activity,
      durationMin: data.movingMin,
      notes: "",
      folderId: null,
    },
    folders,
  });
  if (!result) return drawRecord(); // sigue en pausa: puedes reanudar o terminar otra vez
  await resolveFolder(result);
  const route = {
    id: newId(),
    ...result.values,
    photoIds: await storeNewPhotos(result.newPhotos),
    stageStarts,
    dayNotes: {},
    recorded: true,
    points,
  };
  await saveRoute(route);
  routes.push(route);
  await rec.discard();
  drawRecordingOnMap();
  showDetail(route);
  ensureGeo(route).then(() => { updateProfileCounts(); announceAchievements(); });
}

// ======================= Logros =======================
// album (opcional) ya trae cuántas regiones tiene cada país visitado
async function achievementsNow(album) {
  album ??= await buildAlbum(routes);
  const regionTotals = new Map(album.countries.map((c) => [c.iso, c.regions.length]));
  return computeAchievements(routes, await continentsByIso(), regionTotals);
}

// Avisa de los logros nuevos. Los ya vistos se recuerdan en este navegador; la primera
// vez solo se apuntan (si no, al abrir la app con rutas antiguas saldrían todos de golpe).
const SEEN_KEY = "trail-globe:seen-achievements";
async function announceAchievements() {
  let seen = null;
  try { seen = JSON.parse(localStorage.getItem(SEEN_KEY)); } catch { /* sin almacenamiento */ }
  const list = await achievementsNow();
  const done = list.filter((a) => a.done);
  const fresh = seen ? done.filter((a) => !seen.includes(a.id)) : [];
  try { localStorage.setItem(SEEN_KEY, JSON.stringify(done.map((a) => a.id))); } catch { /* da igual */ }
  if (!fresh.length) return;
  const best = fresh.reduce((a, b) => (b.level > a.level ? b : a));
  showAchievementToast(best, fresh.length);
}

function showAchievementToast(a, count) {
  const r = RARITIES[a.level];
  achToast.innerHTML = `
    ${hexMedal({ color: r.color, soft: r.soft, icon: CATEGORIES.find((c) => c.id === a.cat).icon, size: 40 })}
    <span><small style="color:${r.color}">Achievement unlocked</small>
    <strong>${esc(a.name)}</strong>${count > 1 ? `<em>and ${count - 1} more</em>` : ""}</span>`;
  achToast.hidden = false;
  clearTimeout(showAchievementToast.timer);
  showAchievementToast.timer = setTimeout(() => (achToast.hidden = true), 5000);
}
const achToast = document.getElementById("achToast");
achToast.addEventListener("click", () => {
  achToast.hidden = true;
  collection.view = "achievements";
  openAlbum();
});

// ======================= Rutas de ejemplo =======================
// public/demo/routes.json (generado con scripts/build-demo.py) trae ~60 rutas por todo
// el mundo para ver cómo queda la app llena. Se marcan con demo: true para poder
// quitarlas de golpe sin tocar las tuyas.
async function toggleDemo() {
  try {
    await (routes.some((r) => r.demo) ? removeDemo() : loadDemo());
  } catch (err) {
    showError(`Could not load the sample routes: ${err.message}`);
  }
}

async function loadDemo() {
  let data;
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}demo/routes.json`);
    data = await res.json();
  } catch (err) {
    return showError(`Could not load the sample routes: ${err.message}`);
  }
  const folderIds = {};
  for (const name of new Set(data.routes.map((r) => r.folder).filter(Boolean))) {
    const folder = { id: newId(), name, demo: true };
    await saveFolder(folder);
    folders.push(folder);
    folderIds[name] = folder.id;
  }
  const added = data.routes.map(({ folder, points, ...r }) => withDefaults({
    ...r,
    id: newId(),
    demo: true,
    folderId: folder ? folderIds[folder] : null,
    points: points.map(([lon, lat, ele, t]) => ({ lon, lat, ele, t })),
  }));
  for (const r of added) {
    // Rutas de varios días: la duración es la suma de los días (sin contar las noches)
    if (r.stageStarts.length) {
      r.durationMin = dayRanges(r.points, r.stageStarts)
        .map((d) => computeStats(r.points.slice(d.start, d.end + 1)).durationMin ?? 0)
        .reduce((a, b) => a + b, 0);
    }
    await saveRoute(r);
  }
  routes.push(...added);
  showGlobe(); // the orbit view shows the whole globe with the new routes
  for (const r of added) await ensureGeo(r);
  updateProfileCounts();
  announceAchievements();
}

async function removeDemo() {
  const demo = routes.filter((r) => r.demo);
  if (!confirm(`Remove the ${demo.length} sample routes? Your own routes are not touched.`)) return;
  for (const r of demo) await deleteRoute(r.id);
  for (const f of folders.filter((f) => f.demo)) await deleteFolder(f.id);
  routes = routes.filter((r) => !r.demo);
  folders = folders.filter((f) => !f.demo);
  if (current.tab === "profile") showProfile();
  else showHome();
}

// ======================= Arranque =======================
async function init() {
  try {
    routes = (await loadRoutes()).map(withDefaults);
    folders = await loadFolders();
  } catch (err) {
    showError(`Could not read your saved routes: ${err.message}`);
  }
  // No esperamos al mapa: el panel aparece al instante y las rutas
  // se dibujan en cuanto el mapa termine de cargar (ver map.on("load"))
  history.replaceState({ ...current, upIsBack: false }, ""); // the first entry: back from here leaves the app
  showGlobe();
  // Una grabación a medias (la app se cerró o se recargó la página): se retoma
  if (await rec.restore()) showRecord();
  // Rutas guardadas antes de existir el álbum: calculamos su país y región poco a poco
  for (const r of routes) await ensureGeo(r);
  updateProfileCounts();
  announceAchievements();
}

// ======================= Profile =======================
function showProfile() {
  track({ tab: "profile" });
  ui.screen = "profile";
  showPage(profilePage);
  renderProfile(profilePage, {
    routes,
    hasDemo: routes.some((r) => r.demo),
    canExport: routes.some((r) => !r.demo),
  }, {
    onExport: isNativeApp() ? undefined : exportBackup,
    onDemo: toggleDemo,
  });
}

// Profile counts countries, which are worked out in the background after a route is added
function updateProfileCounts() {
  if (ui.screen === "profile") updateProfileCountries(profilePage, routes);
  if (ui.screen === "globe") renderOrbitStats();
}

init();

// App instalable (PWA): el service worker guarda la app para abrirla sin conexión.
// Solo en la versión publicada: en desarrollo, la caché haría que no vieras tus cambios.
// En la app de Android no hace falta: los archivos ya van dentro de la app.
if ("serviceWorker" in navigator && import.meta.env.PROD && !isNativeApp()) {
  navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {});
}
