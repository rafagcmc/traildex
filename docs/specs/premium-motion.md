# Spec · Premium motion
Status: draft · 2026-12-05

## Problem
After the premium look (PR 15) every tab works, but the app still feels static: screens swap instantly, numbers appear already final and nothing reacts with weight. Rafa liked the motion of the animated prototype but not its new layout. This task adds that motion on top of the current app, without changing what each screen shows or where.

## Scope
- Tab bar: the active tab's highlight slides to the new tab with a spring instead of jumping.
- Screen change: the incoming tab fades in with a short rise (opacity, 12 px translate, light blur); replaces the current plain fade.
- Staggered entrance: on opening a tab, its main items rise in one after another (Routes rows, Collection cards, Profile blocks), at most the first 12 items staggered, the rest at once.
- Count-up: big figures count from 0 to their value when their screen opens (Profile total km and per-activity km; route detail distance and gain; Globe stats if present). Formatting during the count matches the final value.
- Profile: month bars grow from the bottom one after another; route lines on the drawn globe draw themselves in.
- Globe tab: on first app load the real MapLibre globe eases in from a wider zoom with a slight turn (one camera animation, under 1.6 s). Map content, layers and controls stay as they are.
- Record: the round start button breathes slowly (soft halo) while idle and morphs to a rounded square when recording starts.
- Press feedback: buttons, rows and cards keep the existing scale on press; also apply it to tab bar buttons and settings rows where missing.
- New pure module `src/motion.js` with the easing and count-up value maths, tested in `src/motion.test.js`.
- All motion uses tokens in `src/style.css` (durations, easings); `prefers-reduced-motion: reduce` turns every animation above off and shows final values at once.

## Out of scope
- Any layout, colour, content or navigation change. The globe, Collection, Routes, Profile and Record stay as in PR 15.
- The prototype's dotted globe, route silhouettes and minimalist screens.
- Shared-element flight from a list row to the route detail.
- New dependencies.

## Risks
- Frame drops on mid-range Android: only animate `transform`, `opacity` and `filter`; never width/height/top. Count-ups use one `requestAnimationFrame` loop per screen.
- Animations replaying on every small re-render: entrance and count-up run only when a tab is opened, not when its data refreshes in the background.
- Globe intro fighting the saved or route-fitted camera: it runs only on the first load with no route selected, and any touch cancels it.
- Assumptions to confirm: (a) the globe intro is wanted; (b) count-up lasts about 0.9 s; (c) staggering caps at 12 items.

## Acceptance criteria
| # | Criterion | How to check | Type |
|---|---|---|---|
| 1 | The app builds | `npm run build` exits 0 | cmd |
| 2 | Existing checks still pass | checks 2–5 of AGENTS.md exit 0 | cmd |
| 3 | Easing and count-up maths are correct (start 0, end exact value, monotonic, decimals kept, reduced motion gives final value) | `node --test src/motion.test.js` exits 0 | cmd |
| 4 | The new test is in Checks | AGENTS.md Checks has row 6 `node --test src/motion.test.js`, and `motion.js` is in Project structure | cmd |
| 5 | Motion values are tokens, no literals outside `:root` | `node --test src/tokens.test.js` exits 0 | cmd |
| 6 | Tab highlight slides and screens rise in | On a phone, tap Collection → Routes → Profile: the highlight slides between tabs and each screen fades and rises in, its items staggered | manual |
| 7 | Numbers count up | Open Profile and a route detail: km and gain count up to the same values shown before this change | manual |
| 8 | Profile bars and globe lines animate | Open Profile: the 12 bars grow in order and the route lines draw on the small globe | manual |
| 9 | Globe intro | Reload the app on the Globe tab: the globe eases in and settles in under 2 s; touching the map during it stops it | manual |
| 10 | Record button | On Record, the start button breathes; tapping start morphs it to a square and recording works as before | manual |
| 11 | Nothing else changed | Side by side with the PR 15 preview, every tab shows the same content and layout once animations finish | manual |
| 12 | Reduced motion | With "Remove animations" on (Android) or reduced motion emulated in the browser, no element animates and final numbers show at once | manual |
