// Motion helpers (docs/specs/premium-motion.md): count-up figures and staggered entrances.
// The maths at the top is pure and tested in motion.test.js; the DOM helpers below use it.

/** Ease-out cubic: fast start, soft landing. t in [0, 1] → [0, 1]. */
export function easeOutCubic(t) {
  const c = Math.min(1, Math.max(0, t));
  return 1 - (1 - c) ** 3;
}

/**
 * Splits a shown figure into its parts, so it can count up and keep its look:
 * "1,228" → { pre: "", value: 1228, decimals: 0, grouped: true, post: "" }
 * "+107 m" → { pre: "+", value: 107, decimals: 0, grouped: false, post: " m" }
 * "15.5 km" → { pre: "", value: 15.5, decimals: 1, grouped: false, post: " km" }
 * Returns null when the text holds no number.
 */
export function parseFigure(text) {
  const m = /^(\D*?)(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d+))?(.*)$/s.exec(String(text));
  if (!m) return null;
  const [, pre, int, dec = "", post] = m;
  return { pre, value: Number(int.replaceAll(",", "") + (dec ? `.${dec}` : "")), decimals: dec.length, grouped: int.includes(","), post };
}

/** Writes `value` in the figure's own style (same decimals, grouping, prefix and suffix). */
export function formatFigure(fig, value) {
  const n = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: fig.decimals,
    maximumFractionDigits: fig.decimals,
    useGrouping: fig.grouped ? "always" : false,
  }).format(value);
  return `${fig.pre}${n}${fig.post}`;
}

/** The text of a counting figure at progress t (0..1). At t = 1 it is the final value exactly. */
export function countText(fig, t) {
  if (t >= 1) return formatFigure(fig, fig.value);
  return formatFigure(fig, fig.value * easeOutCubic(t));
}

// ---------------------------------------------------------------- DOM

const COUNT_MS = 900;
const STAGGER_MAX = 12;
export const reducedMotion = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Counts every element matching `selector` inside `root` up from 0 to the number it shows. */
export function countUp(root, selector) {
  if (!root || reducedMotion()) return;
  const items = [];
  for (const el of root.querySelectorAll(selector)) {
    // Only plain-text figures: an element with child elements is left as it is
    if (el.children.length) continue;
    const fig = parseFigure(el.textContent);
    if (fig && fig.value > 0) items.push({ el, fig, final: el.textContent });
  }
  if (!items.length) return;
  const t0 = performance.now();
  const frame = (now) => {
    const t = (now - t0) / COUNT_MS;
    for (const { el, fig, final } of items) {
      if (!el.isConnected) continue;
      el.textContent = t >= 1 ? final : countText(fig, t);
    }
    if (t < 1) requestAnimationFrame(frame);
  };
  for (const { el, fig } of items) el.textContent = countText(fig, 0);
  requestAnimationFrame(frame);
}

/**
 * Staggered entrance: the first visible matches rise in one after another (class
 * "rise" with --stagger), the rest at once. The class goes when its animation ends.
 */
export function staggerIn(root, selector) {
  if (!root || reducedMotion()) return;
  const items = [...root.querySelectorAll(selector)].filter((el) => el.offsetParent); // visible only
  for (const el of items) el.classList.remove("rise");
  void root.offsetWidth; // one reflow, so the animation restarts
  items.forEach((el, i) => {
    el.style.setProperty("--stagger", String(Math.min(i, STAGGER_MAX)));
    el.classList.add("rise");
    const done = (e) => { if (e.target === el) { el.classList.remove("rise"); el.removeEventListener("animationend", done); } };
    el.addEventListener("animationend", done);
  });
}

/** Marks `el` with class "motion-in" for `ms`, so its one-off CSS animations play once. */
export function playOnce(el, ms = 1600) {
  if (!el || reducedMotion()) return;
  el.classList.remove("motion-in");
  void el.offsetWidth;
  el.classList.add("motion-in");
  clearTimeout(el._motionTimer);
  el._motionTimer = setTimeout(() => el.classList.remove("motion-in"), ms);
}
