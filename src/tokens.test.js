import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { readdirSync } from "node:fs";
import {
  findTokenViolations, EXEMPT_MARKER, MAX_EXEMPTIONS,
  readThemes, findDarkBlockViolations, contrastRatio, findContrastFailures, MAX_LIGHT_EXCEPTIONS,
  findJsColorLiterals, MAX_JS_EXEMPTIONS,
} from "./tokenLint.js";

const ROOT = ":root { --color-text: #1b1f1d; --space-8: 8px; --font-size-sm: 14px; --duration-fast: 150ms; }\n";
const rules = (css) => findTokenViolations(ROOT + css).violations.map((v) => v.rule);

test("style.css uses only design tokens", () => {
  const css = readFileSync(new URL("./style.css", import.meta.url), "utf8");
  const { violations } = findTokenViolations(css);
  const report = violations.map((v) => `line ${v.line}: ${v.rule} · ${v.text}`).join("\n");
  assert.deepEqual(violations, [], `\n${report}`);
});

test("accepts a file that only uses tokens", () => {
  assert.deepEqual(rules(".a { color: var(--color-text); padding: 0 var(--space-8); font-size: var(--font-size-sm); white-space: nowrap; letter-spacing: 0; }\n"), []);
  assert.deepEqual(rules(".a { transition: opacity var(--duration-fast); margin: calc(var(--space-8) * -1); }\n"), []);
});

test("accepts runtime variables set from JS", () => {
  assert.deepEqual(rules(".card { border-color: var(--rc); background: var(--rs); height: var(--sheet-h); }\n"), []);
});

test("rejects color literals outside :root", () => {
  assert.deepEqual(rules(".a { color: #fff; }\n"), ["color literal"]);
  assert.deepEqual(rules(".a { background: rgba(0, 0, 0, 0.5); }\n"), ["color literal"]);
  assert.deepEqual(rules(".a { background: color-mix(in srgb, var(--color-text) 8%, white); }\n"), ["color literal"]);
});

test("does not mistake ids in selectors for colors", () => {
  assert.deepEqual(rules("#add { color: var(--color-text); }\n"), []);
});

test("rejects length literals in type, radius and spacing", () => {
  assert.deepEqual(rules(".a { font-size: 13px; }\n"), ["length literal"]);
  assert.deepEqual(rules(".a { border-radius: 8px; }\n"), ["length literal"]);
  assert.deepEqual(rules(".a { padding: 4px var(--space-8); }\n"), ["length literal"]);
  assert.deepEqual(rules(".a { margin-top: -6px; }\n"), ["length literal"]);
  assert.deepEqual(rules(".a { gap: 1rem; }\n"), ["length literal"]);
});

test("ignores lengths in properties outside the token scope", () => {
  assert.deepEqual(rules(".a { width: 20px; top: 3px; border: 1px solid var(--color-text); }\n"), []);
});

test("rejects literal font weight, line height and letter spacing", () => {
  assert.deepEqual(rules(".a { font-weight: 600; }\n"), ["type literal"]);
  assert.deepEqual(rules(".a { line-height: 1.5; }\n"), ["type literal"]);
  assert.deepEqual(rules(".a { letter-spacing: 0.06em; }\n"), ["type literal"]);
});

test("rejects literal durations and easing", () => {
  assert.deepEqual(rules(".a { transition: background 0.15s; }\n"), ["motion literal"]);
  assert.deepEqual(rules(".a { animation: x var(--duration-fast) cubic-bezier(0.2, 0.8, 0.2, 1); }\n"), ["motion literal"]);
  assert.deepEqual(rules(".a { animation-delay: 30ms; }\n"), ["motion literal"]);
});

test("rejects undefined variables", () => {
  assert.deepEqual(rules(".a { color: var(--text); }\n"), ["undefined var"]);
});

test("skips lines marked as exempt, up to the limit", () => {
  assert.deepEqual(rules(`.a { margin-right: 424px; } ${EXEMPT_MARKER}\n`), []);
  const many = Array.from({ length: MAX_EXEMPTIONS + 1 }, (_, i) => `.a${i} { margin: 100px; } ${EXEMPT_MARKER}`).join("\n");
  assert.deepEqual(rules(many + "\n"), ["too many exemptions"]);
});

// ---------- Themes and contrast (docs/specs/dark-theme.md) ----------

const STYLE = readFileSync(new URL("./style.css", import.meta.url), "utf8");

// Text color on background color, as style.css and the JS templates use them.
// Add a pair here whenever a new text color is introduced.
const RARITIES = ["common", "rare", "epic", "legendary"];
const CONTRAST_PAIRS = [
  ["--color-text", "--color-surface"],
  ["--color-text", "--color-surface-muted"],
  ["--color-text", "--color-map"],
  ["--color-text-muted", "--color-surface"],
  ["--color-text-muted", "--color-surface-muted"],
  ["--color-text-muted", "--color-map"],
  ["--color-text-faint", "--color-surface"],
  ["--color-accent", "--color-surface"],
  ["--color-on-accent", "--color-accent"],
  ["--color-on-inverse", "--color-text"],
  ["--color-danger", "--color-surface"],
  ["--color-record-text", "--color-record-surface"],
  ["--color-gold-text", "--color-gold-surface"],
  // Profile and Record pages, panels, the tab bar and the orange summary (premium-look.md)
  ["--color-text", "--color-page"],
  ["--color-text-muted", "--color-page"],
  ["--color-text", "--color-panel"],
  ["--color-text-muted", "--color-panel"],
  ["--color-tab-active", "--color-page"],
  ["--color-tab-active", "--color-panel"],
  ["--color-on-hero", "--color-hero"],
  ...RARITIES.flatMap((r) => [
    [`--color-rarity-${r}`, "--color-surface"],
    [`--color-rarity-${r}`, `--color-rarity-${r}-soft`],
  ]),
];

// Pairs that already fail 4.5:1 in the light theme. Light is not redesigned in task 1b:
// each keeps its ratio from before the dark theme as a floor it must not drop below.
const LIGHT_FLOORS = {
  "--color-text-muted|--color-map": 4.32,
  "--color-text-faint|--color-surface": 2.63,
  "--color-accent|--color-surface": 2.62,
  "--color-on-accent|--color-accent": 2.62,
  "--color-gold-text|--color-gold-surface": 4.11,
  "--color-rarity-common|--color-surface": 3.75,
  "--color-rarity-common|--color-rarity-common-soft": 3.36,
  "--color-rarity-rare|--color-surface": 4.46,
  "--color-rarity-rare|--color-rarity-rare-soft": 3.94,
  "--color-rarity-legendary|--color-surface": 2.94,
  "--color-rarity-legendary|--color-rarity-legendary-soft": 2.66,
};

const formatFailures = (list) => list.map((f) => `${f.pair}: ${f.ratio} < ${f.min}`).join("\n");

test("dark block only redefines existing color tokens", () => {
  assert.deepEqual(findDarkBlockViolations(STYLE), []);
  const { light, overrides } = readThemes(STYLE);
  assert.ok(Object.keys(overrides).length > 0, "style.css has no dark theme block");
  assert.ok("--color-surface" in light);
});

test("text reaches 4.5:1 in the dark theme", () => {
  const failures = findContrastFailures(readThemes(STYLE).dark, CONTRAST_PAIRS);
  assert.deepEqual(failures, [], `\n${formatFailures(failures)}`);
});

test("text reaches 4.5:1 in the light theme, or its known floor", () => {
  assert.ok(Object.keys(LIGHT_FLOORS).length <= MAX_LIGHT_EXCEPTIONS, "too many light exceptions");
  const failures = findContrastFailures(readThemes(STYLE).light, CONTRAST_PAIRS, LIGHT_FLOORS);
  assert.deepEqual(failures, [], `\n${formatFailures(failures)}`);
});

test("contrastRatio matches known WCAG values", () => {
  assert.equal(contrastRatio("#000", "#fff").toFixed(2), "21.00");
  assert.equal(contrastRatio("#fff", "#ffffff").toFixed(2), "1.00");
  assert.equal(contrastRatio("#767676", "#fff").toFixed(2), "4.54");
  assert.equal(contrastRatio("rgb(118, 118, 118)", "#ffffff").toFixed(2), "4.54");
  assert.equal(contrastRatio("rgba(0, 0, 0, 0)", "#fff").toFixed(2), "1.00");
});

test("findContrastFailures passes good pairs and flags bad or missing ones", () => {
  const theme = { "--fg": "#000000", "--bg": "#ffffff", "--weak": "#aaaaaa" };
  assert.deepEqual(findContrastFailures(theme, [["--fg", "--bg"]]), []);
  assert.equal(findContrastFailures(theme, [["--weak", "--bg"]]).length, 1);
  assert.deepEqual(findContrastFailures(theme, [["--weak", "--bg"]], { "--weak|--bg": 2.3 }), []);
  assert.equal(findContrastFailures(theme, [["--nope", "--bg"]]).length, 1);
});

test("dark block checker rejects new or non-color tokens", () => {
  const light = ":root { --color-text: #111111; --space-8: 8px; }\n";
  const dark = (body) => `${light}:root[data-theme="dark"] { ${body} }\n`;
  assert.deepEqual(findDarkBlockViolations(dark("--color-text: #eeeeee;")), []);
  assert.deepEqual(findDarkBlockViolations(dark("--color-new: #eeeeee;")).map((v) => v.rule), ["dark token not in light"]);
  assert.deepEqual(findDarkBlockViolations(dark("--space-8: 10px;")).map((v) => v.rule), ["dark non-color token"]);
  assert.equal(readThemes(dark("--color-text: #eeeeee;")).dark["--color-text"], "#eeeeee");
  assert.equal(readThemes(dark("--color-text: #eeeeee;")).light["--color-text"], "#111111");
});

// ---------- Colors in JS ----------

test("JS files have no color literals outside exempt lines", () => {
  const dir = new URL("./", import.meta.url);
  const files = readdirSync(dir).filter((f) => f.endsWith(".js") && !f.endsWith(".test.js"));
  let exemptions = 0;
  const report = [];
  for (const f of files) {
    const r = findJsColorLiterals(readFileSync(new URL(f, dir), "utf8"));
    exemptions += r.exemptions;
    for (const v of r.violations) report.push(`${f}:${v.line} ${v.text}`);
  }
  assert.deepEqual(report, [], `\n${report.join("\n")}`);
  assert.ok(exemptions <= MAX_JS_EXEMPTIONS, `${exemptions} exempt JS lines > ${MAX_JS_EXEMPTIONS}`);
});

test("JS color scan accepts tokens and flags literals", () => {
  const ok = [
    'const c = "var(--color-text)";',
    "// the first card is #001",
    "const no = `#${String(n).padStart(3, \"0\")}`;",
    'const url = "https://example.com/#abc";',
    'const x = "#fff"; // tokens: exempt',
  ].join("\n");
  assert.deepEqual(findJsColorLiterals(ok).violations, []);
  assert.equal(findJsColorLiterals(ok).exemptions, 1);
  assert.equal(findJsColorLiterals('const c = "#e8890c";').violations.length, 1);
  assert.equal(findJsColorLiterals("const s = `<path fill=\"#fff\"/>`;").violations.length, 1);
  assert.equal(findJsColorLiterals('el.style.color = "rgba(0, 0, 0, 0.5)";').violations.length, 1);
});

// ---------- Theme choice (theme.js) ----------

test("theme preference resolves to light or dark", async () => {
  const { resolveTheme, normalizePref } = await import("./theme.js");
  assert.equal(resolveTheme("system", true), "dark");
  assert.equal(resolveTheme("system", false), "light");
  assert.equal(resolveTheme("light", true), "light");
  assert.equal(resolveTheme("dark", false), "dark");
  assert.equal(normalizePref("purple"), "system");
  assert.equal(normalizePref(null), "system");
});
