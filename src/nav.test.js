// Navigation logic for the tab bar and the back button (docs/specs/tab-bar.md).
// Run: node --test src/nav.test.js
import { test } from "node:test";
import assert from "node:assert/strict";
import { TABS, entryFor, sameEntry, navStep, parseEntry } from "./nav.js";

test("switching to another tab pushes an entry", () => {
  for (const from of TABS) {
    for (const to of TABS) {
      if (from === to) continue;
      assert.equal(navStep({ tab: from }, { tab: to }), "push", `${from} → ${to}`);
    }
  }
});

test("tapping the tab that is already open does not push", () => {
  for (const tab of TABS) assert.equal(navStep({ tab }, { tab }), "none", tab);
  // Same collection screen, written with and without its default fields
  assert.equal(navStep({ tab: "collection" }, { tab: "collection", view: "map", continent: null }), "none");
});

test("opening a folder or a route pushes; re-rendering the same one does not", () => {
  assert.equal(navStep({ tab: "routes" }, { tab: "routes", folder: "f1" }), "push");
  assert.equal(navStep({ tab: "routes" }, { tab: "routes", folder: null }), "push"); // "No folder"
  assert.equal(navStep({ tab: "routes", folder: "f1" }, { tab: "globe", folder: "f1", route: "r1" }), "push");
  assert.equal(navStep({ tab: "globe" }, { tab: "globe", route: "r1" }), "push");
  assert.equal(navStep({ tab: "globe", route: "r1" }, { tab: "globe", route: "r1" }), "none");
  assert.equal(navStep({ tab: "routes", folder: "f1" }, { tab: "routes", folder: "f1" }), "none");
});

test("going home from a route inside the globe tab pushes", () => {
  assert.equal(navStep({ tab: "globe", route: "r1" }, { tab: "globe" }), "push");
});

test("collection levels push; view and rarity filters replace", () => {
  const world = { tab: "collection" };
  const europe = { tab: "collection", continent: "Europe" };
  const spain = { tab: "collection", continent: "Europe", iso: "ESP" };
  const region = { ...spain, regionId: "ESP-AN" };
  assert.equal(navStep(world, europe), "push");
  assert.equal(navStep(europe, spain), "push");
  assert.equal(navStep(spain, region), "push");
  assert.equal(navStep(region, spain), "push"); // closing the region panel
  assert.equal(navStep(world, { tab: "collection", view: "cards" }), "replace");
  assert.equal(navStep({ tab: "collection", view: "cards" }, { tab: "collection", view: "cards", rarity: 2 }), "replace");
});

test("every entry maps back to the same screen through history.state", () => {
  const screens = [
    { tab: "globe" },
    { tab: "routes" },
    { tab: "routes", folder: "f1" },
    { tab: "routes", folder: null },
    { tab: "globe", folder: "f1", route: "r1" },
    { tab: "globe", folder: null, route: "r1" },
    { tab: "globe", route: "r1" },
    { tab: "collection", view: "map", continent: "Europe", iso: "ESP", regionId: "ESP-AN" },
    { tab: "collection", view: "cards", rarity: 3 },
    { tab: "record" },
    { tab: "profile" },
  ];
  for (const screen of screens) {
    const stored = structuredClone(entryFor(screen)); // what pushState keeps
    const back = parseEntry(stored);
    assert.ok(sameEntry(back, screen), JSON.stringify(screen));
    assert.deepEqual(back, entryFor(screen));
  }
});

test("unknown or missing history state is globe home", () => {
  for (const state of [null, undefined, "x", 3, {}, { tab: "settings" }, { collection: true }]) {
    assert.deepEqual(parseEntry(state), { tab: "globe" }, JSON.stringify(state));
  }
});

test("entries drop fields that do not belong to their tab", () => {
  assert.deepEqual(entryFor({ tab: "profile", route: "r1" }), { tab: "profile" });
  assert.deepEqual(entryFor({ tab: "globe", view: "cards" }), { tab: "globe" });
  assert.deepEqual(entryFor({ tab: "globe", folder: "f1" }), { tab: "globe" }); // a folder lives in Routes
  assert.deepEqual(entryFor({ tab: "routes", route: "r1" }), { tab: "routes" }); // a route opens on the globe
  assert.equal(entryFor({ tab: "collection", view: "nope" }).view, "map");
});
