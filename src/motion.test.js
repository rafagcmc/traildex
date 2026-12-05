// Tests for the count-up and easing maths (docs/specs/premium-motion.md).
import { test } from "node:test";
import assert from "node:assert/strict";
import { easeOutCubic, parseFigure, formatFigure, countText } from "./motion.js";

test("easeOutCubic starts at 0, ends at 1, never goes back and clamps", () => {
  assert.equal(easeOutCubic(0), 0);
  assert.equal(easeOutCubic(1), 1);
  assert.equal(easeOutCubic(-1), 0);
  assert.equal(easeOutCubic(2), 1);
  let prev = 0;
  for (let i = 1; i <= 100; i++) {
    const v = easeOutCubic(i / 100);
    assert.ok(v >= prev, `monotonic at ${i}`);
    prev = v;
  }
  assert.ok(easeOutCubic(0.5) > 0.5, "ease-out is ahead of linear");
});

test("parseFigure reads prefix, number, decimals, grouping and suffix", () => {
  assert.deepEqual(parseFigure("1,228"), { pre: "", value: 1228, decimals: 0, grouped: true, post: "" });
  assert.deepEqual(parseFigure("+107 m"), { pre: "+", value: 107, decimals: 0, grouped: false, post: " m" });
  assert.deepEqual(parseFigure("15.5 km"), { pre: "", value: 15.5, decimals: 1, grouped: false, post: " km" });
  assert.deepEqual(parseFigure("12,345.6 km"), { pre: "", value: 12345.6, decimals: 1, grouped: true, post: " km" });
  assert.equal(parseFigure("—"), null);
  assert.equal(parseFigure(""), null);
});

test("formatFigure and countText keep the figure's look and end on the exact text", () => {
  for (const text of ["1,228", "+107 m", "15.5 km", "12,345.6 km", "0.4 km", "3"]) {
    const fig = parseFigure(text);
    assert.equal(formatFigure(fig, fig.value), text);
    assert.equal(countText(fig, 1), text, `final ${text}`);
  }
  const fig = parseFigure("15.5 km");
  assert.equal(countText(fig, 0), "0.0 km");
  assert.match(countText(fig, 0.5), /^\d+\.\d km$/, "decimals kept while counting");
  assert.equal(countText(parseFigure("1,228"), 0), "0");
});
