// Globe tab "view from orbit" (docs/specs/globe-orbit.md): pure maths for the starfield,
// the slow spin, the orbit framing and when to go back to orbit. Tested in globeScene.test.js;
// orbit.js puts it on screen.

export const SPIN_DEG_PER_SEC = 1.5; // about one turn every 4 minutes
export const RETURN_AFTER_MS = 6000; // idle time on Globe before the camera goes back to orbit
export const ORBIT_TOP = 0.62; // share of the screen height left as open space above the globe's centre area
const PX_PER_STAR = 900; // one star per 900 css px²
const MAX_STARS = 1400;
export const BAND_SHARE = 1 / 3; // share of stars gathered along the faint Milky Way band

/** Small deterministic random generator (mulberry32): same seed, same sequence. */
export function seededRandom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The band runs diagonally from 15 % of the height at the left edge to 70 % at the right. */
export function bandY(x, width, height) {
  return height * (0.15 + 0.55 * (x / width));
}

/**
 * Stars for a width × height canvas (css px). Each star: { x, y, r, a, layer, tint, band }.
 * layer 0/1 twinkle out of phase; tint is "white", "cool" or "warm".
 */
export function makeStars(width, height, seed = 7) {
  if (!(width > 0 && height > 0)) return [];
  const rand = seededRandom(seed);
  const count = Math.min(MAX_STARS, Math.round((width * height) / PX_PER_STAR));
  const inBand = Math.round(count * BAND_SHARE);
  const stars = [];
  for (let i = 0; i < count; i++) {
    const band = i < inBand;
    const x = rand() * width;
    const y = band
      ? Math.min(height - 0.5, Math.max(0, bandY(x, width, height) + (rand() - 0.5) * height * 0.18))
      : rand() * height;
    const z = rand();
    const r = z < 0.92 ? 0.5 + z * 0.6 : 1.3 + rand() * 0.9;
    const t = rand();
    stars.push({
      x, y, r,
      a: 0.25 + rand() * 0.7,
      layer: i % 2,
      tint: t < 0.12 ? "cool" : t < 0.2 ? "warm" : "white",
      band,
    });
  }
  return stars;
}

/** Longitude wrapped to [-180, 180). */
export function wrapLng(lng) {
  return ((((lng + 180) % 360) + 360) % 360) - 180;
}

/** Longitude after `ms` of spin. Under reduced motion the globe does not move. */
export function spinStep(lng, ms, { reduced = false, degPerSec = SPIN_DEG_PER_SEC } = {}) {
  if (reduced || !(ms > 0)) return wrapLng(lng);
  return wrapLng(lng + (degPerSec * ms) / 1000);
}

/** Map padding for the orbit framing: the globe's centre sits in the lower part of the screen. */
export function orbitPadding(width, height) {
  return { top: Math.round(height * ORBIT_TOP), bottom: 0, left: 0, right: 0 };
}

/** Screen y (css px) where the camera centre lands with the orbit padding. */
export function orbitCenterY(height) {
  const { top } = orbitPadding(0, height);
  return top + (height - top) / 2;
}

/**
 * Zoom for the orbit framing: the globe's radius is about 42 % of the screen height,
 * so on a phone it is wider than the screen and its horizon curves across the middle.
 * Measured on MapLibre 6's globe: radius ≈ 262 px at zoom 2 over the equator, growing
 * with the centre latitude as cos(lat)^-0.75, and doubling with each zoom level.
 */
export const ORBIT_RADIUS = 0.42;
export function globeRadiusPx(zoom, lat = 0) {
  const cos = Math.max(0.2, Math.cos((lat * Math.PI) / 180));
  return 262 * 2 ** (zoom - 2) * cos ** -0.75;
}
export function orbitZoom(height, lat = 0) {
  return 2 + Math.log2((ORBIT_RADIUS * height) / globeRadiusPx(2, lat));
}

/** The globe spins only on the Globe tab at rest: nothing open, page visible, not exploring. */
export function spinAllowed({ onGlobe, routeOpen, hidden, recording, exploring, reduced }) {
  return Boolean(onGlobe && !routeOpen && !hidden && !recording && !exploring && !reduced);
}

/** After exploring, go back to orbit once the Globe tab has been idle long enough with no route. */
export function shouldReturnToOrbit({ onGlobe, routeOpen, exploring, idleMs }) {
  return Boolean(onGlobe && !routeOpen && exploring && idleMs >= RETURN_AFTER_MS);
}
