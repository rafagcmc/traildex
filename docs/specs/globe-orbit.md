# Spec · Globe tab: view from orbit
Status: approved · 2026-12-05

## Problem
Globe is the main tab, but today it is a detailed globe on a flat dark background with nothing else: it does not invite you in. Rafa wants it to be the most eye-catching screen of the app while staying minimal: enjoy a view of your routes and find them on the 3D globe. He chose option C of the prototypes (`globe-tab/screenshots/proto-C-orbita.jpg` in the project files): a big globe rising from the bottom of the screen "as seen from orbit", in space, with your total distance large above it.

## Scope
Applies to the Globe tab with no route open (`ui.screen === "globe"`), mobile and desktop.
- **Space backdrop.** Behind the MapLibre canvas: a deep space gradient with a starfield (small white and slightly tinted stars, a faint diagonal Milky Way band). Stars are drawn once to a canvas; two star layers fade in and out slowly in CSS so they twinkle without redrawing. Same in light and dark theme (Rafa's choice).
- **Atmosphere.** The map gets a sky with atmosphere (`map.setSky`) so the globe has a soft glowing rim, plus a faint blue glow behind the globe in CSS. The map style, terrain, hillshade, labels and all route layers stay as they are.
- **Orbit framing.** At rest the camera keeps the globe big and low: map padding pushes the centre down so the globe fills the lower ~60 % of the screen and its horizon curves across the middle; the top is open space.
- **Your planet.** Top left over the space: a small label "Your planet", the total distance large (same km as Profile, `routeKm`), and below it "N routes · M countries" (same counts as Profile). Plain text on space, no box. Numbers count up when the tab opens (existing `countUp`). With no routes: "0 km" and "Add or record your first route".
- **Slow spin.** At rest the globe turns slowly west to east, about one turn every 4 minutes (1.5° of longitude per second), latitude unchanged.
- **Explore mode.** The first drag, pinch, wheel zoom or rotation: the spin stops, the camera eases the padding back to the centre (globe rises to the middle, 0.8 s spring-like ease) and "Your planet" fades out. Tapping a route pin opens the route as today.
- **Back to orbit.** After 6 s with no touch on the Globe tab and no route open, or when you come back to the Globe tab, the camera eases back to the orbit framing at the current zoom capped to the orbit zoom, "Your planet" fades in and the spin resumes.
- **Glowing routes.** Under each route line a wider blurred line in the route colour, so routes glow on the globe; the start pins get a soft halo that pulses slowly (2 s period) while the globe spins.
- **Entrance.** On app load on the Globe tab the globe fades and scales in from slightly smaller while turning into place (under 2.5 s), then "Your planet" rises in. Replaces the current `globeIntro` of premium-motion.
- **Pure logic** in a new `src/globeScene.js`, tested in `src/globeScene.test.js`: star generation from a seed (count from screen area, positions inside the canvas, a share inside the band), spin step (longitude advance from elapsed ms, wrapped to −180..180, zero under reduced motion), orbit padding from screen size, and the idle timer decision (when to return to orbit).
- All new colours and durations are tokens in `src/style.css` (space colours in `:root` only, the same in both themes).
- `prefers-reduced-motion: reduce`: no spin, no twinkle, no pulse, no entrance; the orbit framing and figures show at once; explore mode switches framing without animation.

## Out of scope
- Changing the map style (that is roadmap item 4, "stylized globe"), terrain, labels or the route detail.
- Other tabs: Collection, Routes, Record and Profile stay as in PR 16.
- Day/night shading, real star catalogues, clouds.
- New dependencies.

## Risks
- **Battery and frame rate on mid-range Android:** the spin re-renders the map every frame. The spin runs only while the Globe tab is visible, no route is open, the page is visible (`document.hidden` false) and no recording is in progress; stars never redraw per frame (CSS opacity only); the pulse is a paint property changed at most 30 times a second.
- **Camera fights:** spin, explore mode, route fly-to and recording follow all move the camera. Only one owner at a time: any user gesture or route open stops the spin and cancels the return timer; the return to orbit never runs while a route is open.
- **Readability:** "Your planet" sits on space, never over the globe at rest; when the globe rises it fades out first.
- **Transparent map background:** the area around the globe must show the space backdrop; route detail at high zoom is unchanged because the globe fills the screen.
- Assumptions to confirm: (a) 1.5°/s spin; (b) 6 s back to orbit; (c) labels in English like the rest of the app.

## Acceptance criteria
| # | Criterion | How to check | Type |
|---|---|---|---|
| 1 | The app builds | `npm run build` exits 0 | cmd |
| 2 | Existing checks still pass | checks 2–6 of AGENTS.md exit 0 | cmd |
| 3 | Scene maths are correct: same seed gives the same stars, all stars inside the canvas, about a third in the band; spin advances 1.5° per second, wraps past 180°, is 0 under reduced motion; orbit padding puts the centre in the lower part of the screen; return-to-orbit fires only after 6 s idle on Globe with no route | `node --test src/globeScene.test.js` exits 0 | cmd |
| 4 | The new test is in Checks | AGENTS.md Checks has row 7 `node --test src/globeScene.test.js`, and `globeScene.js` is in Project structure | cmd |
| 5 | New colours and durations are tokens | `node --test src/tokens.test.js` exits 0 | cmd |
| 6 | Orbit view | On a phone, open the app on Globe: the globe enters, settles big in the lower part with a glowing rim on a starry background; above it "Your planet", the km and "N routes · M countries", with the same numbers as Profile | manual |
| 7 | Spin | Leave the phone still for 20 s: the globe turns slowly and smoothly, the stars twinkle, the route starts pulse | manual |
| 8 | Explore and return | Drag the globe: it stops, rises to the centre and the figures fade; pinch and tap a pin: the route opens as before; close the route, wait 6 s: the globe goes back to orbit, figures return, spin resumes | manual |
| 9 | Other tabs untouched | Open Collection, Routes, Record and Profile: they look and behave as in the PR 16 preview, and the globe does not spin while they are open | manual |
| 10 | Light theme and desktop | Switch to light theme and open on a desktop browser: Globe still shows space and the orbit view; figures are readable | manual |
| 11 | Reduced motion | With "Remove animations" (Android) or reduced motion emulated: no spin, twinkle, pulse or entrance; orbit view and figures show at once | manual |
| 12 | Empty state | With no routes: "0 km" and "Add or record your first route" show, and the globe still spins | manual |
