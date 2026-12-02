import { test } from "node:test";
import assert from "node:assert/strict";
import { routeToGpx, gpxFileName } from "./gpx.js";

const route = {
  name: `Camino <1> & "Co"`,
  points: [
    { lat: 42.1, lon: -1.5, ele: 450.5, t: Date.UTC(2026, 4, 1, 8, 30, 0) },
    { lat: 42.2, lon: -1.6, ele: null, t: null },
  ],
};

test("writes lat, lon, ele and time when present", () => {
  const xml = routeToGpx(route);
  assert.match(xml, /<trkpt lat="42.1" lon="-1.5"><ele>450.5<\/ele><time>2026-05-01T08:30:00.000Z<\/time><\/trkpt>/);
});

test("omits ele and time when missing", () => {
  assert.match(routeToGpx(route), /<trkpt lat="42.2" lon="-1.6"\/>/);
});

test("escapes the route name", () => {
  assert.match(routeToGpx(route), /<name>Camino &lt;1&gt; &amp; &quot;Co&quot;<\/name>/);
});

test("builds a safe file name", () => {
  assert.equal(gpxFileName(route), "Camino-1-Co.gpx");
  assert.equal(gpxFileName({ name: "   " }), "route.gpx");
});
