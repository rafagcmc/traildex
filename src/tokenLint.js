// Pure checker for design tokens in style.css (see docs/specs/design-tokens.md).
// No DOM, no file access: it takes the CSS text and returns a list of violations.

export const EXEMPT_MARKER = "/* tokens: exempt */";
export const MAX_EXEMPTIONS = 8;
// Custom properties set at runtime from JS (inline style or setProperty).
export const RUNTIME_VARS = ["--rc", "--rs", "--ac", "--sheet-h"];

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

  // :root blocks define tokens and are not checked.
  const rootRanges = [];
  for (const m of text.matchAll(/:root\s*\{([^{}]*)\}/g)) {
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
