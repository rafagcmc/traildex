// Tests for the Profile tab's pure numbers and globe geometry (docs/specs/premium-look.md).
import { test } from "node:test";
import assert from "node:assert/strict";
import { kmByActivity, monthlyKm, globeCenter, project, ringPath, linePath } from "./profileStats.js";

const km = (r) => r.km; // fixed distances, so the tests do not depend on track maths
const route = (activity, date, km, lon = 0, lat = 0) => ({ activity, date, km, points: [{ lon, lat }] });

test("kmByActivity adds kilometres per activity, unknown ones as hiking", () => {
  const routes = [route("hiking", null, 10), route("bike", null, 30), route("camino", null, 5), route("kayak", null, 2), route("bike", null, 1)];
  assert.deepEqual(kmByActivity(routes, km), { hiking: 12, bike: 31, camino: 5 });
  assert.deepEqual(kmByActivity([], km), { hiking: 0, bike: 0, camino: 0 });
});

test("monthlyKm gives 12 months ending with the current one and skips undated or old routes", () => {
  const today = new Date(2026, 11, 4); // 4 Dec 2026
  const routes = [
    route("hiking", "2026-12-01", 7),
    route("bike", "2026-12-20", 3),
    route("hiking", "2026-01-15", 4),
    route("hiking", "2025-12-31", 100), // 12 months ago: outside the window
    route("hiking", null, 50),
  ];
  const months = monthlyKm(routes, today, km);
  assert.equal(months.length, 12);
  assert.equal(months[0].key, "2026-01");
  assert.equal(months[11].key, "2026-12");
  assert.equal(months[11].km, 10);
  assert.equal(months[0].km, 4);
  assert.equal(months.reduce((s, m) => s + m.km, 0), 14);
});

test("monthlyKm crosses the year boundary", () => {
  const months = monthlyKm([route("hiking", "2025-03-02", 2)], new Date(2026, 1, 10), km);
  assert.equal(months[0].key, "2025-03");
  assert.equal(months[11].key, "2026-02");
  assert.equal(months[0].km, 2);
});

test("globeCenter is pulled towards the routes with more kilometres", () => {
  const c = globeCenter([route("hiking", null, 90, -4, 40), route("bike", null, 10, 40, 40)], km);
  assert.ok(c.lon > -4 && c.lon < 10, `lon ${c.lon}`);
  assert.ok(Math.abs(c.lat - 40) < 5, `lat ${c.lat}`);
  const one = globeCenter([route("hiking", null, 5, 139.7, 35.7)], km);
  assert.ok(Math.abs(one.lon - 139.7) < 1e-6 && Math.abs(one.lat - 35.7) < 1e-6);
  assert.deepEqual(globeCenter([], km), { lon: -20, lat: 30 });
});

test("project puts the center in the middle, north up, and hides the far side", () => {
  const center = { lon: -4, lat: 40 };
  const [x, y] = project(-4, 40, center, 100);
  assert.ok(Math.abs(x) < 1e-9 && Math.abs(y) < 1e-9);
  assert.ok(project(-4, 50, center, 100)[1] < 0, "north is up");
  assert.ok(project(5, 40, center, 100)[0] > 0, "east is right");
  assert.equal(project(176, -40, center, 100), null, "antipode is hidden");
  const rim = project(176, -40, center, 100, { clamp: true });
  assert.ok(Math.abs(Math.hypot(...rim) - 100) < 1e-6, "clamped points sit on the rim");
});

test("ringPath and linePath build SVG paths and drop what is behind the globe", () => {
  const center = { lon: 0, lat: 0 };
  assert.match(ringPath([[0, 0], [10, 0], [10, 10], [0, 0]], center, 100), /^M0 0L.*Z$/);
  assert.equal(ringPath([[180, 0], [170, 5], [175, -5], [180, 0]], center, 100), "");
  const d = linePath([{ lon: 0, lat: 0 }, { lon: 1, lat: 0 }, { lon: 179, lat: 0 }, { lon: 2, lat: 0 }], center, 100);
  assert.equal(d.match(/M/g).length, 2, "the line is broken where it goes behind");
  assert.equal(linePath([{ lon: 180, lat: 0 }], center, 100), "");
});
