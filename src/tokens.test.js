import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { findTokenViolations, EXEMPT_MARKER, MAX_EXEMPTIONS } from "./tokenLint.js";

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
