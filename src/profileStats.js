// Pure numbers and geometry for the Profile tab (docs/specs/premium-look.md).
// No DOM and no map: routes in, plain values out. Tested in profileStats.test.js.
//
// A route here is { activity, date: "YYYY-MM-DD" | null, points: [{ lat, lon, ... }] }.

import { computeStats } from "./stats.js";

const ACTIVITY_KEYS = ["hiking", "bike", "camino"];
const toRad = (d) => (d * Math.PI) / 180;
const toDeg = (r) => (r * 180) / Math.PI;

/** Kilometres per activity: { hiking, bike, camino }. Unknown activities count as hiking. */
export function kmByActivity(routes, kmOf = routeKm) {
  const out = Object.fromEntries(ACTIVITY_KEYS.map((k) => [k, 0]));
  for (const r of routes) out[ACTIVITY_KEYS.includes(r.activity) ? r.activity : "hiking"] += kmOf(r);
  return out;
}

/**
 * Kilometres per month for the 12 months that end with `today`'s month, oldest first:
 * [{ key: "2026-01", km }, …]. Routes without a date, or outside the window, are skipped.
 */
export function monthlyKm(routes, today = new Date(), kmOf = routeKm) {
  const months = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(today.getFullYear(), today.getMonth() - i, 1);
    months.push({ key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`, km: 0 });
  }
  const byKey = new Map(months.map((m) => [m.key, m]));
  for (const r of routes) {
    const m = r.date && byKey.get(r.date.slice(0, 7));
    if (m) m.km += kmOf(r);
  }
  return months;
}

/**
 * Where to center the drawn globe: the average direction of the routes' midpoints,
 * weighted by their kilometres (so long routes pull harder). { lon, lat }.
 * With no routes: a default view over the Atlantic.
 */
export function globeCenter(routes, kmOf = routeKm) {
  let x = 0, y = 0, z = 0;
  for (const r of routes) {
    const p = r.points?.[Math.floor((r.points.length - 1) / 2)];
    if (!p) continue;
    const w = Math.max(kmOf(r), 0.1);
    const lat = toRad(p.lat), lon = toRad(p.lon);
    x += w * Math.cos(lat) * Math.cos(lon);
    y += w * Math.cos(lat) * Math.sin(lon);
    z += w * Math.sin(lat);
  }
  const len = Math.hypot(x, y, z);
  if (len < 1e-9) return { lon: -20, lat: 30 };
  return { lon: toDeg(Math.atan2(y, x)), lat: toDeg(Math.asin(z / len)) };
}

/**
 * Orthographic projection: lon/lat to [x, y] on a disc of radius `r` centered at 0,0
 * (y grows downwards, as in SVG). Returns null for points on the far side.
 * With `clamp`, far-side points are pushed to the rim instead, which keeps polygons closed.
 */
export function project(lon, lat, center, r, { clamp = false } = {}) {
  const l = toRad(lon - center.lon), p = toRad(lat), p0 = toRad(center.lat);
  const cosC = Math.sin(p0) * Math.sin(p) + Math.cos(p0) * Math.cos(p) * Math.cos(l);
  const x = r * Math.cos(p) * Math.sin(l);
  const y = -r * (Math.cos(p0) * Math.sin(p) - Math.sin(p0) * Math.cos(p) * Math.cos(l));
  if (cosC >= 0) return [x, y];
  if (!clamp) return null;
  const len = Math.hypot(x, y) || 1;
  return [(x / len) * r, (y / len) * r];
}

const fmt = (n) => Math.round(n * 10) / 10;

/** SVG path for a closed ring of [lon, lat] (a country outline), clamped to the rim. "" if all hidden. */
export function ringPath(ring, center, r) {
  if (!ring.some(([lon, lat]) => project(lon, lat, center, r))) return "";
  return ring.map(([lon, lat], i) => {
    const [x, y] = project(lon, lat, center, r, { clamp: true });
    return `${i ? "L" : "M"}${fmt(x)} ${fmt(y)}`;
  }).join("") + "Z";
}

/** SVG path for a route line, broken where it goes behind the globe. "" if all hidden. */
export function linePath(points, center, r) {
  let d = "", pen = false;
  for (const p of points) {
    const xy = project(p.lon, p.lat, center, r);
    if (!xy) { pen = false; continue; }
    d += `${pen ? "L" : "M"}${fmt(xy[0])} ${fmt(xy[1])}`;
    pen = true;
  }
  return d;
}

function routeKm(r) {
  return computeStats(r.points ?? []).distanceKm;
}
