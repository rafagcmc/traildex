// Pure checker for design tokens in style.css (see docs/specs/design-tokens.md).
// No DOM, no file access: it takes the CSS text and returns a list of violations.

export const EXEMPT_MARKER = "/* tokens: exempt */";
export const MAX_EXEMPTIONS = 8;
// Custom properties set at runtime from JS (inline style or setProperty).
export const RUNTIME_VARS = ["--rc", "--rs", "--ac", "--sheet-h", "--stagger"];

const COLOR = /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?)\(|(?:^|[\s,(])(?:white|black)(?=$|[\s,)])/i;
const LENGTH = /(?:^|[^\w-])-?\d*\.?\d+(?:px|rem|em)\b/;
const TIME = /(?:^|[^\w-])\d*\.?\d+m?s\b|cubic-bezier\(/;
const LENGTH_PROPS = /^(?:font-size|font|border-radius|border-(?:top|bottom)-(?:left|right)-radius|padding(?:-[a-z]+)?|margin(?:-[a-z]+)?|gap|row-gap|column-gap)$/;
const KEYWORDS = new Set(["inherit", "initial", "unset", "normal"]);

/** Replaces comments with spaces, keeping line breaks so offsets still map to lines. */
function blankComments(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, " "));
}

function lineAt(text, offset) {
  let line = 1;
  for (let i = 0; i < offset; i++) if (text.charCodeAt(i) === 10) line++;
  return line;
}

/**
 * Returns `{ violations, exemptions, defined }`.
 * Each violation is `{ line, rule, text }`; an empty list means the file only uses tokens.
 */
export function findTokenViolations(css) {
  const rawLines = css.split("\n");
  const exemptLines = new Set();
  rawLines.forEach((l, i) => { if (l.trimEnd().endsWith(EXEMPT_MARKER)) exemptLines.add(i + 1); });

  const text = blankComments(css);
  const violations = [];
  const defined = new Set();

  // :root blocks (light and dark theme) define tokens and are not checked.
  const rootRanges = [];
  for (const m of text.matchAll(/:root(?:\[data-theme="dark"\])?\s*\{([^{}]*)\}/g)) {
    rootRanges.push([m.index, m.index + m[0].length]);
    for (const d of m[1].matchAll(/(--[\w-]+)\s*:/g)) defined.add(d[1]);
  }
  const inRoot = (i) => rootRanges.some(([a, b]) => i >= a && i < b);

  // Innermost { ... } blocks are declaration blocks (rules and keyframe steps).
  for (const block of text.matchAll(/\{([^{}]*)\}/g)) {
    if (inRoot(block.index)) continue;
    const bodyStart = block.index + 1;
    let cursor = 0;
    for (const part of block[1].split(";")) {
      const partStart = bodyStart + cursor;
      cursor += part.length + 1;
      const colon = part.indexOf(":");
      if (colon < 0) continue;
      const prop = part.slice(0, colon).trim().toLowerCase();
      const value = part.slice(colon + 1).trim().replace(/\s*!important$/, "");
      if (!prop || !value || prop.startsWith("--")) continue;
      const lead = part.length - part.trimStart().length;
      const line = lineAt(text, partStart + lead);
      if (exemptLines.has(line)) continue;
      const add = (rule) => violations.push({ line, rule, text: `${prop}: ${value}` });

      if (COLOR.test(value)) add("color literal");
      if (LENGTH_PROPS.test(prop) && LENGTH.test(value)) add("length literal");
      if ((prop === "font-weight" || prop === "line-height") && !value.includes("var(") && !KEYWORDS.has(value)) add("type literal");
      if (prop === "letter-spacing" && !value.includes("var(") && !KEYWORDS.has(value) && value !== "0") add("type literal");
      if (/^(?:transition|animation)/.test(prop) && TIME.test(value)) add("motion literal");
    }
  }

  // Every var() used must be a token or a runtime variable.
  const allowed = new Set([...defined, ...RUNTIME_VARS]);
  for (const m of text.matchAll(/var\(\s*(--[\w-]+)/g)) {
    if (!allowed.has(m[1])) violations.push({ line: lineAt(text, m.index), rule: "undefined var", text: m[1] });
  }

  if (exemptLines.size > MAX_EXEMPTIONS) {
    violations.push({ line: 0, rule: "too many exemptions", text: `${exemptLines.size} > ${MAX_EXEMPTIONS}` });
  }

  return { violations, exemptions: exemptLines.size, defined };
}

// ---------- Themes (see docs/specs/dark-theme.md) ----------

const DARK_BLOCK = /:root\[data-theme="dark"\]\s*\{([^{}]*)\}/;

function declarations(body) {
  const out = {};
  for (const m of blankComments(body).matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) out[m[1]] = m[2].trim();
  return out;
}

/**
 * Returns `{ light, dark }`: the custom properties of the first `:root` block and the
 * full dark theme (light values overridden by the `:root[data-theme="dark"]` block, if any).
 */
export function readThemes(css) {
  const first = blankComments(css).match(/:root\s*\{([^{}]*)\}/);
  const light = first ? declarations(first[1]) : {};
  const darkMatch = css.match(DARK_BLOCK);
  const overrides = darkMatch ? declarations(darkMatch[1]) : {};
  return { light, dark: { ...light, ...overrides }, overrides };
}

/** The dark block may only redefine --color-* tokens that the light :root already defines. */
export function findDarkBlockViolations(css) {
  const { light, overrides } = readThemes(css);
  const violations = [];
  for (const name of Object.keys(overrides)) {
    if (!name.startsWith("--color-")) violations.push({ rule: "dark non-color token", text: name });
    else if (!(name in light)) violations.push({ rule: "dark token not in light", text: name });
  }
  return violations;
}

/** Parses #rgb, #rrggbb, rgb() and rgba() into [r, g, b, a] (0-255, alpha 0-1), or null. */
export function parseColor(value) {
  const v = value.trim().toLowerCase();
  let m = v.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/);
  if (m) {
    const h = m[1].length === 3 ? [...m[1]].map((c) => c + c).join("") : m[1];
    return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)).concat(1);
  }
  m = v.match(/^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)$/);
  if (m) return [Number(m[1]), Number(m[2]), Number(m[3]), m[4] === undefined ? 1 : Number(m[4])];
  return null;
}

function luminance([r, g, b]) {
  const lin = (c) => { const s = c / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

/**
 * WCAG 2.x contrast ratio between a text color and an opaque background color.
 * A translucent text color is blended over the background first.
 */
export function contrastRatio(text, background) {
  const fg = parseColor(text), bg = parseColor(background);
  if (!fg || !bg) throw new Error(`Cannot parse color: ${!fg ? text : background}`);
  if (bg[3] !== 1) throw new Error(`Background must be opaque: ${background}`);
  const a = fg[3];
  const blended = [0, 1, 2].map((i) => fg[i] * a + bg[i] * (1 - a));
  const l1 = luminance(blended), l2 = luminance(bg);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

export const MIN_CONTRAST = 4.5;
export const MAX_LIGHT_EXCEPTIONS = 12;

/**
 * Checks text/background token pairs in one theme. `pairs` are `[textToken, bgToken]`;
 * `floors` maps "text|bg" to the lowest ratio accepted for a known exception.
 * Returns a list of `{ pair, ratio, min }` that fail.
 */
export function findContrastFailures(theme, pairs, floors = {}) {
  const failures = [];
  for (const [fg, bg] of pairs) {
    const key = `${fg}|${bg}`;
    if (!(fg in theme) || !(bg in theme)) { failures.push({ pair: key, ratio: NaN, min: MIN_CONTRAST }); continue; }
    const ratio = contrastRatio(theme[fg], theme[bg]);
    const min = floors[key] ?? MIN_CONTRAST;
    if (ratio + 1e-9 < min) failures.push({ pair: key, ratio: Number(ratio.toFixed(2)), min });
  }
  return failures;
}

// ---------- Colors in JS ----------

export const JS_EXEMPT_MARKER = ["//", "tokens: exempt"].join(" "); // split so this line is not an exemption
export const MAX_JS_EXEMPTIONS = 15;
// A color literal inside a string or template: a quote/backtick or a CSS/attribute
// separator before it, and 3, 4, 6 or 8 hex digits not followed by another word character.
const JS_COLOR = /(?:["'`(:,\s])#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})(?![\w])|\b(?:rgba?|hsla?)\(/i;

/** Removes // line comments that are not part of a URL, keeping the exempt marker visible. */
function stripLineComment(line) {
  const i = line.search(/(?:^|[^:])\/\/(?!\s*tokens: exempt)/);
  if (i < 0) return line;
  return line.slice(0, line[i] === "/" ? i : i + 1);
}

/** Returns `{ violations: [{ line, text }], exemptions }` for one JS source file. */
export function findJsColorLiterals(source) {
  const violations = [];
  let exemptions = 0;
  source.split("\n").forEach((raw, i) => {
    if (raw.includes(JS_EXEMPT_MARKER)) { exemptions++; return; }
    const line = stripLineComment(raw);
    if (/^\s*(?:\*|\/\*)/.test(line)) return;
    if (JS_COLOR.test(line)) violations.push({ line: i + 1, text: raw.trim().slice(0, 120) });
  });
  return { violations, exemptions };
}
