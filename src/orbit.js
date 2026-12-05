// Globe tab "view from orbit" (docs/specs/globe-orbit.md): space backdrop with twinkling
// stars, the globe framed big and low, a slow spin, explore mode when you touch it and the
// way back to orbit. The maths lives in globeScene.js (tested); this file drives the DOM and
// the MapLibre camera.
import {
  makeStars, spinStep, orbitPadding, orbitZoom, spinAllowed, shouldReturnToOrbit,
} from "./globeScene.js";
import { reducedMotion } from "./motion.js";

const NO_PADDING = { top: 0, bottom: 0, left: 0, right: 0 };
const TAP_PAUSE_MS = 1500; // a tap without a gesture pauses the spin this long
const PULSE_FRAME_MS = 33; // the start-pin halo changes at most 30 times a second
const cssVar = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const cssMs = (name) => parseFloat(cssVar(name)) * (cssVar(name).endsWith("ms") ? 1 : 1000) || 0;
const ease = (t) => 1 - (1 - t) ** 4;

// ---------- Space backdrop ----------

function drawStars(layers) {
  const w = innerWidth, h = innerHeight, dpr = Math.min(2, devicePixelRatio || 1);
  const tints = { white: cssVar("--color-star"), cool: cssVar("--color-star-cool"), warm: cssVar("--color-star-warm") };
  const stars = makeStars(w, h);
  layers.forEach((canvas, layer) => {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (const s of stars) {
      if (s.layer !== layer) continue;
      ctx.globalAlpha = s.a;
      ctx.fillStyle = tints[s.tint];
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

// ---------- Controller ----------

/**
 * state(): { onGlobe, routeOpen, recording, home: { lng, lat } } read on every frame.
 * Returns { enter(opts), leave(), intro(), restyle() }.
 */
export function initOrbit(map, { state, spaceEl }) {
  const layers = [...spaceEl.querySelectorAll("canvas")];
  drawStars(layers);
  let resizeTimer;
  addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      drawStars(layers);
      if (on && !exploring) toOrbit(0);
    }, 150);
  });

  let on = false; // the orbit view is showing (Globe tab, no route)
  let exploring = false; // the user moved the globe: centred, figures hidden
  let lastTouch = 0;
  let pausedUntil = 0;
  let held = false;
  let loop = 0;
  let lastFrame = 0;
  let lastPulse = 0;

  const body = document.body;
  const setExploring = (value) => {
    exploring = value;
    body.classList.toggle("orbit-exploring", value);
  };

  function orbitCamera() {
    const h = map.getContainer().clientHeight;
    const { lat } = state().home;
    return {
      center: [map.getCenter().lng, lat],
      zoom: orbitZoom(h, lat),
      padding: orbitPadding(map.getContainer().clientWidth, h),
      pitch: 0,
      bearing: 0,
    };
  }

  function toOrbit(duration) {
    setExploring(false);
    const cam = orbitCamera();
    if (!duration || reducedMotion()) map.jumpTo(cam);
    else map.easeTo({ ...cam, duration, easing: ease });
  }

  // ---- user gestures: stop the spin, then centre the globe and hide the figures ----
  const touched = () => {
    lastTouch = performance.now();
    pausedUntil = lastTouch + TAP_PAUSE_MS;
  };
  const canvas = map.getCanvasContainer();
  canvas.addEventListener("pointerdown", () => { held = true; touched(); }, { passive: true });
  addEventListener("pointerup", () => { if (held) { held = false; touched(); } }, { passive: true });
  canvas.addEventListener("wheel", touched, { passive: true });

  for (const type of ["dragstart", "zoomstart", "rotatestart", "pitchstart"]) {
    map.on(type, (e) => {
      if (!e.originalEvent || !on) return;
      touched();
      if (!exploring) setExploring(true);
    });
  }
  for (const type of ["dragend", "zoomend", "rotateend", "pitchend"]) {
    map.on(type, (e) => {
      if (!e.originalEvent || !on) return;
      touched();
      // the globe rises to the middle once the gesture ends, so it never fights the finger
      if (exploring && map.getPadding().top > 0) {
        map.easeTo({ padding: NO_PADDING, duration: reducedMotion() ? 0 : cssMs("--duration-orbit-rise"), easing: ease });
      }
    });
  }

  // ---- one frame loop while the orbit view is on: spin, pulse, way back ----
  function frame(now) {
    if (!on) { loop = 0; return; }
    const dt = Math.min(100, now - (lastFrame || now));
    lastFrame = now;
    const s = state();
    const reduced = reducedMotion();
    const canSpin = spinAllowed({
      onGlobe: s.onGlobe, routeOpen: s.routeOpen, recording: s.recording, exploring,
      hidden: document.hidden, reduced,
    }) && !held && now > pausedUntil && !map.isMoving();
    if (canSpin) {
      const c = map.getCenter();
      map.jumpTo({ center: [spinStep(c.lng, dt), c.lat] });
      if (now - lastPulse > PULSE_FRAME_MS && map.getLayer("starts-halo")) {
        lastPulse = now;
        const k = 0.5 + 0.5 * Math.sin((now / cssMs("--duration-orbit-pulse")) * Math.PI * 2);
        map.setPaintProperty("starts-halo", "circle-radius", 8 + 6 * k);
      }
    }
    if (!held && shouldReturnToOrbit({ onGlobe: s.onGlobe, routeOpen: s.routeOpen, exploring, idleMs: now - lastTouch })) {
      toOrbit(cssMs("--duration-orbit-return"));
    }
    loop = requestAnimationFrame(frame);
  }

  return {
    /**
     * The Globe tab is showing with no route. fromRoute: a route was just closed, so the camera
     * stays where it is and goes back to orbit after the idle time; otherwise it goes there now.
     */
    enter({ fromRoute = false, animate = true } = {}) {
      on = true;
      body.classList.add("orbit");
      if (fromRoute) { setExploring(true); touched(); }
      else if (map.loaded() || map.isStyleLoaded()) toOrbit(animate ? cssMs("--duration-orbit-return") : 0);
      if (!loop) { lastFrame = 0; loop = requestAnimationFrame(frame); }
    },
    leave() {
      on = false;
      body.classList.remove("orbit");
      if (loop) cancelAnimationFrame(loop);
      loop = 0;
    },
    /** First load: the globe fades and scales in while it turns into the orbit framing. */
    intro() {
      if (!on) return;
      const cam = orbitCamera();
      if (reducedMotion()) { map.jumpTo(cam); return; }
      const lng = state().home.lng;
      map.jumpTo({ ...cam, center: [lng - 50, cam.center[1]] });
      body.classList.add("orbit-intro");
      requestAnimationFrame(() => requestAnimationFrame(() => body.classList.remove("orbit-intro")));
      map.easeTo({ ...cam, center: [lng, cam.center[1]], duration: cssMs("--duration-orbit-intro"), easing: ease });
    },
    /** Sky with atmosphere: a soft glowing rim at globe zooms, nothing at route zooms. */
    restyle() {
      const clear = cssVar("--color-sky-clear");
      map.setSky({
        "sky-color": clear,
        "horizon-color": clear,
        "fog-color": clear,
        "atmosphere-blend": ["interpolate", ["linear"], ["zoom"], 0, 1, 5, 1, 7, 0],
      });
    },
  };
}
