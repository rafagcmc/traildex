# Spec · Premium look: shell, Profile and Record (task 2d)
Status: approved · 2026-12-04

## Problem
After 2a–2c every tab works, but the app looks plain and flat: a solid tab bar, Inter everywhere, small titles, no motion, and Profile and Record are loose controls on a white page. Rafa wants an Apple-like, satisfying feel, mobile first. This is the first of three parts: 2d sets the visual language and applies it to the shell, Profile and Record; 2e redesigns Routes; 2f adds a stats card on the Globe tab.

The target look is round 3 ("mix of C and E") of the design canvas reviewed with Rafa on 2026-12-04: dark, immersive backgrounds with glass panels (C) plus a bold orange summary block and colored per-activity cards (E), with a light counterpart.

## Scope
- **Tab bar (mobile ≤ 720 px)**: a floating pill, 16 px from the screen sides and above the bottom safe area, fully rounded, translucent with background blur (`backdrop-filter`), hairline border and soft shadow. Page content scrolls behind it and stays reachable (bottom padding). The active tab is marked by accent color and semibold label, with no grey background. Globe stays the round accent button in the middle, now inside the pill. The recording dot stays. Desktop (> 720 px) keeps the top row with the same colors and active style.
- **Type**: the system font stack (`-apple-system, BlinkMacSystemFont, "SF Pro Text", Roboto, system-ui, sans-serif`) replaces Inter; the Google Fonts `<link>` and preconnects are removed from `index.html`. Numbers in stats use tabular figures.
- **Large titles**: Collection, Routes, Profile and Record open with a 34 px bold title. When the page scrolls more than the title's height, a compact bar appears at the top with the title at 17 px semibold on the same glass material as the tab bar; scrolling back up restores the large title.
- **Motion**: switching tab fades the new screen in with a short upward move (opacity 0→1, 8 px → 0, about 250 ms, ease-out). Buttons, rows and cards scale to about 0.97 while pressed and spring back (existing `--ease-spring`). With `prefers-reduced-motion: reduce` both are off.
- **Surfaces**: new tokens for glass (light and dark: fill, border, blur) and for the page background. In dark, pages use a near-black green-tinted background (about `#0d1210`) with glass panels. Light keeps the light grey page with white panels. Theme choice still follows System/Light/Dark as today.
- **Profile** (light and dark), top to bottom:
  - a drawn globe in the header: country shapes from `public/geo/countries.json` in a soft tone, the user's routes drawn as lines in their activity color, centered on where most route kilometres are. Static SVG, not MapLibre;
  - large title "Profile";
  - an orange summary block: total km (large), a chip with routes and countries, a bar per month for the last 12 months (current month highlighted), and total ascent;
  - three activity cards (Hiking, Bike, Camino): colored icon and km for that activity;
  - a settings group: Appearance (System/Light/Dark segmented control, same behaviour), Export backup (web only, same behaviour), Sample routes (load/remove, same behaviour).
  - With zero routes: the globe shows no lines, numbers show 0 and the bars are empty; nothing breaks.
- **Record** (not recording): large title, the small map in a rounded card (the map stays light by design) with a GPS chip over it, activity choice as three pills (selected one filled in its activity color), a panel with the clock in large type plus distance and ascent at 0, and a round red start button. While recording: same panel layout with live values, Pause/Resume and Finish restyled to match. Recording logic does not change.
- **Pure logic** in a new `src/profileStats.js`, tested by `src/profileStats.test.js`:
  - km per activity;
  - km per month for the last 12 months, given a "today" date (routes without a date are skipped);
  - the globe center: the lon/lat weighted by route km;
  - an orthographic projection of lon/lat to SVG x/y for a given center and radius, returning null for points on the far side.
- `src/profileStats.test.js` is added to AGENTS.md Checks as check 5, and the project structure lists `profileStats.js`.

## Out of scope
- The Routes tab redesign (2e) and the Globe stats card (2f). Routes and Collection only get what comes from the shell: tab bar, font, large title and motion. Collection's maps, cards and achievements keep their look.
- Route detail sheet layout (2c) beyond the font.
- Edge-to-edge and Android status bar color (2b).
- Haptics, new dependencies, a new globe library.

## Risks
- **Blur performance on Android WebView**: `backdrop-filter` can be slow on old phones. Limited to the tab bar and the compact title bar; panels inside pages use a translucent fill without blur in light theme.
- **Contrast**: white text on the orange block must pass 4.5:1 (darker orange `#d9730a` or darker if the token test fails); glass text is checked in both themes by `tokens.test.js`.
- **Profile globe cost**: drawing all countries as SVG paths on every visit. The projected paths are built once per route list change and the countries file is already loaded by the app.
- **Sample data** counts like today in totals, months and activities.
- Confirmed by Rafa (2026-12-04): the System theme stays the default (the dark look is not forced); "last 12 months" ends with the current month; the summary block shows all-time km, not this year.

## Acceptance criteria
| # | Criterion | How to check | Type |
|---|---|---|---|
| 1 | The app builds | `npm run build` exits 0 | cmd |
| 2 | Backup logic still passes | `node --test src/backup.test.js` exits 0 | cmd |
| 3 | New CSS and JS colors are tokens; text contrast passes in light and dark, including the orange block and glass panels | `node --test src/tokens.test.js` exits 0 | cmd |
| 4 | Navigation still passes | `node --test src/nav.test.js` exits 0 | cmd |
| 5 | km per activity, 12 monthly buckets (current month last, undated routes skipped), km-weighted globe center, and projection (center maps to the middle, far side returns null) | `node --test src/profileStats.test.js` exits 0 | cmd |
| 6 | AGENTS.md lists `node --test src/profileStats.test.js` as check 5 and `profileStats.js` in the project structure | Read AGENTS.md | manual |
| 7 | At 390 × 844, light and dark: the tab bar is a floating translucent pill with blurred content visible behind it; the last list item can scroll above it; active tab in accent; Globe button in the middle | `npm run dev`, DevTools 390 px, scroll Routes and Profile | manual |
| 8 | No Inter and no request to fonts.googleapis.com; text renders in the system font | DevTools Network after reload: no Google Fonts request | manual |
| 9 | Collection, Routes, Profile and Record show a 34 px title that turns into a compact glass bar after scrolling, and back | `npm run dev` at 390 px, scroll each tab | manual |
| 10 | Changing tab fades the screen in (~250 ms); buttons and cards shrink slightly while pressed; with reduced motion on, neither happens | `npm run dev`; DevTools Rendering → emulate `prefers-reduced-motion` | manual |
| 11 | Profile matches canvas round 3 in light and dark with real data: globe with the user's routes in activity colors, orange block with km, chip, 12 bars and ascent, three activity cards, settings group working as before; zero routes renders without errors | `npm run dev`, load and remove sample routes, switch theme | manual |
| 12 | Record matches round 3 (map card with GPS chip, activity pills, clock panel, round start button); start, pause, resume and finish still work | `npm run dev` with location allowed (or on the phone) | manual |
