# Spec · Dark theme (1b: interface)
Status: approved · 2026-12-03

## Problem
Traildex only has a light palette. On a phone set to dark mode the app is a bright white screen at night, and the colors written in JS (rarity, medals, tiers, collection maps) cannot follow a theme because they are hex literals. Task 1a put every color of `style.css` behind `--color-*` tokens; this task gives those tokens a dark value and moves the JS colors onto them.

## Scope
- **Theme selection.** Follows the system only: `@media (prefers-color-scheme: dark)` with a second `:root { … }` block right after the main `:root` in `src/style.css`. It switches live when the system theme changes, without a reload. No manual switch (it comes with the Profile tab, task 2).
- **Dark palette.** Dark gray with the same green tint as the light neutrals (about `#141816` for the page/map background and `#1d2220` for surfaces; exact values are chosen while implementing and must pass the contrast check). Accent, danger, record, GPS, rarity and tier hues keep their identity; they may be lightened in dark only where needed to reach the contrast threshold.
- **Dark block rules.** The dark block only redefines `--color-*` tokens that already exist in the light `:root`; it defines no new tokens and no non-color values. Shadows keep their tokens (their color tokens may change in dark).
- **Role names where a token flips.** Tokens named by value that play different roles (e.g. `--color-white`, used both as a surface and as text on a dark/accent fill) are split into role tokens (`--color-on-accent`, `--color-on-inverse`, `--color-surface`, …) so each can get its own dark value. In light every role token keeps its current value, so the light theme does not change.
- **Cards and medals go dark too.** Rarity soft backgrounds, legendary art and frame gradients, card art, medals (including locked medals), achievement tiers and the collection maps (country/region shading and legend) all get dark values.
- **Colors in JS become tokens.** Every color literal in `src/*.js` that ends up in the DOM or in inline SVG (`rarity.js`, `collectionView.js` tiers and `shade()`, `medals.js`, `cards.js`, `detail.js`, `ui.js`, the achievement toast in `main.js`) is replaced by a `var(--color-*)` string pointing to a new token defined in both themes, with the light value equal to today's literal. Where a value goes into an SVG presentation attribute, it moves to a `style="fill: …"`/`stroke` or a class if `var()` does not work there.
- **Exempt JS colors.** Colors that feed MapLibre (layer paints in `main.js`, the activity colors in `activities.js`, which are also used for map lines) stay as literals until task 1c. Each such line ends with `// tokens: exempt`. At most 15 exempt JS lines.
- **Browser chrome.** `:root` gets `color-scheme: light dark` (native inputs, scrollbars). `index.html` gets a second `<meta name="theme-color">` with `media="(prefers-color-scheme: dark)"` and the dark background color; the existing one gets `media="(prefers-color-scheme: light)"`.
- **Checks, in `src/tokens.test.js` (Check 3), logic as exported pure functions in `src/tokenLint.js`:**
  - The CSS lint accepts the dark `:root` block like the light one, and fails if the dark block defines a token missing from the light `:root` or a non-`--color-*` token.
  - `contrastRatio(a, b)` per WCAG 2.x relative luminance (hex and `rgb()/rgba()` on an opaque background), unit-tested with known values (`#000`/`#fff` = 21, `#fff`/`#fff` = 1, one mid pair).
  - A list of text/background token pairs taken from how `style.css` uses them (at least: text, text-muted and text-faint on surface, surface-muted and map; accent link text on surface; on-accent on accent; danger and record text on their surfaces; gold text on gold surface; each rarity color on surface and on its soft color). Each pair must reach **4.5:1** in the dark theme. In the light theme each pair must reach 4.5:1 or be listed as a known light exception with its current ratio as a floor it must not drop below (at most 12 exceptions; light is not redesigned here).
  - A JS scan of `src/*.js` (tests excluded) fails on any `#hex`, `rgb(`, `rgba(`, `hsl(` literal on a line without `// tokens: exempt`, and when there are more than 15 exempt lines. Hex inside text such as `#001` card numbers is not a color and must not match (only 3, 4, 6 or 8 hex digits inside a quote or template, followed by a non-word character).
  - Each check has a passing and a failing case on small inputs.
- `AGENTS.md` Checks row 3 description becomes: "Design tokens in style.css and JS; text contrast in light and dark".

## Out of scope
- The map: basemap style (OpenFreeMap), hillshade, route lines, markers and labels in MapLibre stay light until task 1c. In dark mode the globe is still the light map.
- A manual theme switch (task 2, Profile tab).
- Fixing contrast problems that exist today in the light theme (they are listed as exceptions; possible follow-up).
- New animations or a transition when the theme changes.

## Risks
- **Light theme changes by accident** when splitting `--color-white` and moving JS colors. Limited by: every light value equals today's literal, and the before/after screenshot check.
- **`var()` inside SVG attributes** may not resolve in every WebView. Limited by moving those values to `style` or classes; checked on the Android app or Chrome at 390 px.
- **Mixed look until 1c**: dark UI over a light globe. Accepted; 1c follows.
- **Contrast pair list is hand-written**: a new text color added later is not covered unless someone adds its pair. The list lives next to the test so it is easy to extend.
- **Assumptions to confirm:** the light exceptions start as the 7 pairs that fail today (text-faint on surface 2.64, accent on surface 2.62, on-accent on accent 2.62, gold text on gold surface 4.12, common/rare/legendary rarity on their soft 3.37/3.94/2.67); the dark block lives in `style.css`, not a separate file; activity colors stay the same in both themes for now.

## Acceptance criteria
| # | Criterion | How to check | Type |
|---|---|---|---|
| 1 | The app builds | `npm run build` exits 0 | cmd |
| 2 | Backup logic unchanged | `node --test src/backup.test.js` exits 0 | cmd |
| 3 | CSS uses only tokens; dark block only redefines existing `--color-*` tokens; every listed pair reaches 4.5:1 in dark and its floor in light; no color literal in JS outside ≤15 exempt lines; each checker has passing and failing unit cases | `node --test src/tokens.test.js` exits 0 | cmd |
| 4 | Check 3 description updated | `AGENTS.md` Checks row 3 reads "Design tokens in style.css and JS; text contrast in light and dark" | manual |
| 5 | Light theme unchanged | `npm run dev` with sample routes, system theme light. Screenshots on `main` and on the branch at 390×844 and 1280×800 of: home, route detail, collection map, cards, achievements, record view. They look identical | manual |
| 6 | Dark theme complete | Same views with DevTools "Emulate prefers-color-scheme: dark" at 390×844 and 1280×800: no white or light-gray panels outside the map, all text readable, cards/medals/collection maps dark, native inputs and scrollbars dark. Toggling the emulation switches the open screen without a reload. The globe stays light (task 1c) | manual |
