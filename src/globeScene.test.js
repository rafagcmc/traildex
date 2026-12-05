// Tests for the Globe tab's orbit view maths (docs/specs/globe-orbit.md).
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  makeStars, bandY, BAND_SHARE, wrapLng, spinStep, SPIN_DEG_PER_SEC, orbitPadding, orbitCenterY,
  orbitZoom, globeRadiusPx, ORBIT_RADIUS, spinAllowed, shouldReturnToOrbit, RETURN_AFTER_MS,
} from "./globeScene.js";

test("the same seed gives the same stars, and another seed different ones", () => {
  assert.deepEqual(makeStars(390, 844, 7), makeStars(390, 844, 7));
  assert.notDeepEqual(makeStars(390, 844, 7), makeStars(390, 844, 8));
});

test("stars fill the canvas by area, stay inside it and about a third sit in the band", () => {
  const w = 390, h = 844;
  const stars = makeStars(w, h);
  assert.equal(stars.length, Math.round((w * h) / 900));
  for (const s of stars) {
    assert.ok(s.x >= 0 && s.x < w && s.y >= 0 && s.y < h, `inside: ${s.x},${s.y}`);
    assert.ok(s.r > 0 && s.r < 2.5 && s.a > 0 && s.a <= 1);
    assert.ok(["white", "cool", "warm"].includes(s.tint));
  }
  const band = stars.filter((s) => s.band);
  assert.ok(Math.abs(band.length / stars.length - BAND_SHARE) < 0.01);
  // band stars lie near the diagonal line
  const near = band.filter((s) => Math.abs(s.y - bandY(s.x, w, h)) <= h * 0.09 + 1);
  assert.ok(near.length / band.length > 0.95);
  assert.ok(makeStars(4000, 3000).length <= 1400, "capped on huge screens");
  assert.deepEqual(makeStars(0, 800), []);
});

test("spin advances 1.5° per second, wraps past 180° and stops under reduced motion", () => {
  assert.equal(SPIN_DEG_PER_SEC, 1.5);
  assert.equal(spinStep(10, 1000), 11.5);
  assert.equal(spinStep(10, 4000), 16);
  assert.ok(Math.abs(spinStep(179.5, 1000) - -179) < 1e-9);
  assert.equal(spinStep(10, 1000, { reduced: true }), 10);
  assert.equal(spinStep(10, 0), 10);
  assert.equal(spinStep(10, -50), 10);
  assert.equal(wrapLng(540), -180);
  assert.equal(wrapLng(-190), 170);
  // a full turn takes 4 minutes
  assert.ok(Math.abs(spinStep(0, 240000)) < 1e-9);
});

test("orbit framing puts the centre in the lower part of the screen", () => {
  const pad = orbitPadding(390, 844);
  assert.deepEqual(pad, { top: Math.round(844 * 0.62), bottom: 0, left: 0, right: 0 });
  assert.ok(orbitCenterY(844) > 844 * 0.75 && orbitCenterY(844) < 844);
  // a taller screen zooms in: the globe keeps its share of the height
  assert.ok(orbitZoom(1000) > orbitZoom(800));
  assert.ok(Math.abs(orbitZoom(1600) - orbitZoom(800) - 1) < 1e-9);
  assert.ok(orbitZoom(844) > 1.5 && orbitZoom(844) < 3);
  // the globe keeps 42 % of the height at any latitude: higher latitudes need less zoom
  for (const lat of [0, 30, 45, -40]) {
    assert.ok(Math.abs(globeRadiusPx(orbitZoom(844, lat), lat) - ORBIT_RADIUS * 844) < 1e-6, `lat ${lat}`);
  }
  assert.ok(orbitZoom(844, 45) < orbitZoom(844, 0));
});

test("the globe spins only on Globe at rest", () => {
  const rest = { onGlobe: true, routeOpen: false, hidden: false, recording: false, exploring: false, reduced: false };
  assert.equal(spinAllowed(rest), true);
  for (const key of ["routeOpen", "hidden", "recording", "exploring", "reduced"]) {
    assert.equal(spinAllowed({ ...rest, [key]: true }), false, key);
  }
  assert.equal(spinAllowed({ ...rest, onGlobe: false }), false);
});

test("back to orbit only after 6 s idle on Globe with no route open", () => {
  const s = { onGlobe: true, routeOpen: false, exploring: true, idleMs: RETURN_AFTER_MS };
  assert.equal(RETURN_AFTER_MS, 6000);
  assert.equal(shouldReturnToOrbit(s), true);
  assert.equal(shouldReturnToOrbit({ ...s, idleMs: 5999 }), false);
  assert.equal(shouldReturnToOrbit({ ...s, routeOpen: true }), false);
  assert.equal(shouldReturnToOrbit({ ...s, onGlobe: false }), false);
  assert.equal(shouldReturnToOrbit({ ...s, exploring: false }), false);
});
