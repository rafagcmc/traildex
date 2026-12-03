# Spec · Design tokens (1a: tokens and style.css migration)
Status: approved · 2026-12-02

## Problem
`src/style.css` (985 lines) hardcodes 44 distinct colors, 18 font sizes, about 20 border radii and about 250 spacing values. Only 10 custom properties exist in `:root`. Every later UI task in Phase 1 (tab bar, card reveal, progress hooks, dark theme) would have to copy loose values, so the app drifts instead of looking coherent.

## Scope
- All tokens live in the existing `:root` block at the top of `src/style.css` (no new file, no new dependency), grouped by category with a one-line English comment per group.
- **Color.** Every distinct color literal becomes a `--color-*` token with the **exact same value** (colors are never rounded). The 10 existing variables are renamed to `--color-*` (`--map` → `--color-map`, `--surface` → `--color-surface`, `--text` → `--color-text`, etc.); no JS file references them. Names describe the role when it is clear (`--color-on-accent`, `--color-rarity-gold-soft`), otherwise hue + step (`--color-amber-100`). `#fff` and `#ffffff` are the same token. Runtime variables set from JS (`--rc`, `--rs`, `--sheet-h`) stay as they are.
- **Type.** `--font-sans` (current stack); font sizes `--font-size-2xs` 10px, `xs` 12, `sm` 14, `md` 16, `lg` 18, `xl` 20, `2xl` 22, `3xl` 24, `4xl` 26, `5xl` 32, `display-sm` 44, `display` 52. Odd sizes round **up** by 1px (11→12, 13→14, 15→16, 17→18, 19→20). Weights `--font-weight-medium` 500, `semibold` 600, `bold` 700. Line heights `--line-height-none` 1, `tight` 1.25, `snug` 1.45, `normal` 1.5. Letter spacing `--letter-spacing-tight` -0.02em, `wide` 0.06em, `wider` 0.08em.
- **Spacing.** `--space-2`, `-4`, `-6`, `-8`, `-10`, `-12`, `-14`, `-16`, `-18`, `-20`, `-24`, `-28`, `-32` (name = px). Used for every `padding*`, `margin*`, `gap`, `row-gap`, `column-gap`. Values off the scale move to the nearest step only if it is ≤1px away (1→2, 3→4, 5→6, 7→8, 9→10); ties go up.
- **Radius.** `--radius-2xs` 2px, `xs` 4, `sm` 6, `md` 8, `lg` 10, `xl` 12, `2xl` 14, `3xl` 16, `4xl` 18, `5xl` 20, `--radius-full` 999px, `--radius-round` 50%. Same ≤1px rule (3→4, 7→8, 9→10, 19→20). The old `--radius` (10px) becomes `--radius-lg`.
- **Elevation.** `--shadow-sm` (0 1px 3px .08), `--shadow-md` (current `--shadow`), `--shadow-lg` (0 8px 30px .14), `--shadow-xl` (0 12px 40px .18), `--shadow-sheet` (0 -4px 24px .12). Shadow colors use color tokens.
- **Motion.** Exact current values, no new easing: `--duration-fast` 150ms, `--duration-base` 200ms, `--duration-slow` 300ms, `--duration-slower` 350ms, `--duration-pulse` 1.6s, `--ease-out` cubic-bezier(0.2, 0.8, 0.2, 1). Every `transition` and `animation` uses them.
- **Escape hatch.** A declaration that is layout, not design (e.g. `padding: 120px`, `margin-right: 424px`, `26px`) may keep its literal if the line ends with `/* tokens: exempt */`. At most 8 exemptions in the whole file.
- **New check** `src/tokens.test.js` (node:test, no dependencies). It reads `src/style.css`, strips comments except the exempt marker, ignores the `:root` block, and fails when any other line has:
  - a color literal (`#hex`, `rgb(`, `rgba(`, `hsl(`, `hsla(`, or the keywords `white`/`black`);
  - a `px`/`rem`/`em` value in `font-size`, `border-radius`, `padding*`, `margin*`, `gap`, `row-gap`, `column-gap`;
  - a literal value in `font-weight` or `line-height`, or in `letter-spacing` other than `0`/`normal`;
  - a literal time (`ms`/`s`) or `cubic-bezier(` in `transition`/`animation`.
  It also fails when a `var(--x)` used in the file is not defined in `:root` (runtime vars `--rc`, `--rs`, `--sheet-h` allowed), and when there are more than 8 exemptions. The scanning logic is an exported pure function tested with small CSS strings (one passing, one per rule failing).
- `AGENTS.md` Checks table gets row 3: `node --test src/tokens.test.js` · "style.css uses design tokens only".

## Out of scope
- Dark theme, `prefers-color-scheme` and a theme switch (task 1b).
- Colors hardcoded in JS (45 hex values in `main.js`, `collectionView.js`, `rarity.js`, etc.) and MapLibre layer colors (task 1b).
- Spring easing and new animations (task 2 and 3). Media-query breakpoints (CSS variables cannot be used there). `z-index`, `border-width`, `top/left/right/bottom`, `width/height`.
- Translating the existing Spanish comments.

## Risks
- Rounding 13px → 14px (22 rules) can make some text wrap or overflow in narrow places (cards, chips, sheet header). The manual check looks at those at 390px wide.
- A renamed variable missed somewhere renders as unset (transparent color, 0 radius). The "every var is defined" rule of the test catches it.
- The test is regex-based, not a real CSS parser: it only needs to understand this file's style (one declaration per line or simple `{ a: b; c: d; }` one-liners).
- Assumptions to confirm: odd sizes round up, not down; existing variables are renamed to `--color-*`; tokens stay in `style.css` instead of a separate `tokens.css`.

## Acceptance criteria
| # | Criterion | How to check | Type |
|---|---|---|---|
| 1 | The app builds | `npm run build` exits 0 | cmd |
| 2 | Backup logic unchanged | `node --test src/backup.test.js` exits 0 | cmd |
| 3 | style.css uses only tokens outside `:root`, every used var is defined, ≤8 exemptions, and the checker rejects each forbidden pattern | `node --test src/tokens.test.js` exits 0 | cmd |
| 4 | The new check is in the list | `AGENTS.md` Checks table has row 3 `node --test src/tokens.test.js` | manual |
| 5 | No visual regressions | `npm run dev`, load the sample routes, take screenshots before (on `main`) and after at 390×844 and 1280×800 of: home with globe, route detail, collection map, cards, achievements, record view. Colors and shadows identical; sizes differ by ≤1px; no text wraps or overflows that did not before | manual |
