# Spec · Route detail sheet on mobile (task 2c)
Status: approved · 2026-12-04

## Problem
On a phone (≤ 720 px), opening a route on the Globe tab raises the detail sheet to half the screen (46 % of the space above the tab bar), so the route and the globe are squeezed into the top half. Rafa wants the globe to be the star on mobile, where most users will be. Since the Routes tab (task 2a, PR 13) the Globe tab shows the globe alone, and the detail sheet is the only panel left over it. Desktop stays as it is.

## Scope
- **Starts low.** On mobile, opening a route (from Routes, from a folder, by tapping it on the globe, after import, save or edit) opens the sheet at a new low height ("peek") instead of half height.
- **What the peek shows:** the drag handle, the back button, the route name, the activity/rarity/date line, and one summary line with three numbers: distance · duration · elevation gain (for example `15.5 km · 4 h 04 min · +107 m`). Nothing is cut in half at the bottom edge.
- **Peek height is measured, not fixed:** it is the height of that block (a long name on two lines makes it taller), capped at 40 % of the space above the tab bar.
- **Three heights stay:** peek → half → almost full, with today's gestures (drag the handle, flick, tap the handle). Tapping the peek block (outside the back button) raises the sheet to half height.
- **The summary line only shows at peek height**; at half and full height the six-stat grid shows the same numbers, so the line is hidden to avoid repeating them.
- **The route is framed in the free space:** the camera fits the route between the top of the screen and the top of the peek sheet (existing `mapPadding()`), so the whole route is visible above the sheet.
- **Keeps the height while you stay on the route:** choosing a day of a multi-day route keeps the current height; "Split into days" / edit stages raises it to half if it is at peek (the editor needs the profile).
- Roadmap: add this as part of item 2 in `docs/ROADMAP.md` with a link to this spec.

## Out of scope
- Desktop layout (> 720 px): the left panel does not change.
- The Routes, Collection, Record and Profile tabs, and the tab bar itself (task 2a).
- Floating search or summary over the empty globe (Rafa chose not to for now).
- Map style (task 4) and screen transitions (task 2b).

## Risks
- **Fly-to before the sheet settles:** the camera padding must use the peek height, not the old half height, or the route is framed too high. `sheet.height()` returns the target height, so this works if the peek is measured before `flyToRoute`.
- **Measuring before fonts load:** if Inter is not loaded yet the block can be shorter than after. Re-measure on resize and when fonts finish loading.
- **Small phones (≤ 640 px tall):** the cap keeps the peek at no more than 40 % of the free space.
- Assumptions to confirm: the three numbers are distance, duration and elevation gain; tapping the peek block raises to half height; the back button stays in the peek.

## Acceptance criteria
| # | Criterion | How to check | Type |
|---|---|---|---|
| 1 | The app builds | `npm run build` exits 0 | cmd |
| 2 | Backup logic still passes | `node --test src/backup.test.js` exits 0 | cmd |
| 3 | Tokens and contrast still pass (new CSS uses tokens only) | `node --test src/tokens.test.js` exits 0 | cmd |
| 4 | Navigation still passes | `node --test src/nav.test.js` exits 0 | cmd |
| 5 | At 390 × 844, opening a route from Routes shows the globe with the route above a peek sheet with back, name, meta line and the three-number line; the sheet top is at least 55 % of the screen height from the top; nothing is cut at its bottom edge | `npm run dev`, DevTools 390 × 844, light and dark, screenshot | manual |
| 6 | Dragging up goes peek → half → full and back down; at half and full the summary line is hidden and the six-stat grid shows; tapping the peek block raises to half | Same setup, drag and tap the handle and the block | manual |
| 7 | A route with a two-line name gets a taller peek, still showing the whole block | Same setup, open a sample route with a long name (or rename one) | manual |
| 8 | Choosing a day keeps the height; "Split into days" from peek raises to half | Same setup, multi-day sample route | manual |
| 9 | Desktop at 1280 × 800 looks and behaves as before | `npm run dev` at 1280 px, open a route | manual |
| 10 | On a real phone (Vercel preview), the route is framed above the sheet and the gestures feel the same as before | PR preview on Rafa's phone | manual |
