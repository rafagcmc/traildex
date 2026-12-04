# Spec · Tab bar and Android back button (task 2a)
Status: approved · 2026-12-04

## Problem
Traildex has no app-level navigation: home is a panel with buttons (Import, Record, gear, "My collection" card), the collection is a full-window overlay, and settings live in a dialog. On Android the system back button only closes the collection; from route detail, a folder or the record screen it leaves the app. Task 2 of the roadmap asks for a native-feeling shell; this first part (2a) adds the tab bar, the Profile tab and back-button handling. Edge-to-edge, safe areas and screen transitions are task 2b.

## Scope
- **Tab bar** with four tabs, in this order: Collection · Globe · Record · Profile (superseded below: final order Collection · Routes · Globe · Record · Profile; the app opens on Globe). Each tab has an icon and a text label; the active tab is marked (`aria-current="page"` and a visible style using existing tokens). Built as one `<nav>` element in `index.html`, positioned by CSS only:
  - mobile (≤ 720 px): fixed at the bottom of the window, below the sheet; the sheet's snap heights and `#panel` bottom padding leave room for it so no content is hidden behind it;
  - desktop (> 720 px): a row at the top of the left panel area, above the panel content. It stays visible and clickable while Collection is open, and does not cover collection content.
- **Globe** = today's home panel, minus the Record button, the gear button and the "My collection" card. The header keeps "Traildex" and Import; search, totals, List/Folders tabs, list and the recording banner stay.
- **Collection** = today's collection overlay (`openAlbum`). Its close button goes away; leaving is done with another tab or back.
- **Record** = a full page without the globe behind (`#page` in `index.html`): a small flat map at the top that follows your position and draws the recorded line, then today's record controls. Leaving the Record tab while not recording stops watching GPS (today's `onBack` behaviour). While a recording is active, the Record tab shows a small recording dot.
- **Profile** = a full page without the globe behind (`#page`), content centered:
  - summary at the top: number of routes, total km, total ascent and countries visited (sample routes count the same way the home totals do today);
  - Appearance: System / Light / Dark (moved from the Settings dialog, same behaviour);
  - Backup: Export backup (web only, as today);
  - Sample routes: Load / Remove sample routes (moved from the home footer).
- The Settings dialog (`#settingsDialog`, `openSettings`) and the gear button are removed; `settings.js` becomes the Profile renderer (or is replaced by `profileView.js`; AGENTS.md project structure is updated to match).
- **History and back button.** Every navigation step pushes one browser history entry: switching tab, opening a folder, opening route detail, and moving down a level in Collection (continent, country, region panel). Back (Android back button, browser back, or `history.back()`) restores the previous entry, including the previous tab. So back retraces tabs visited in reverse order, and exits the app only when there is no earlier entry. Tapping the tab that is already active does not push an entry. The in-app back buttons (detail, folder) go up one level: with `history.back()` when the previous entry is that level, so they and the system button behave the same; otherwise (for example a route opened from Collection) they replace the current entry with the level above, so back never returns to a screen that the in-app button just left. Deleting a route or a folder goes up the same way.
- **Pure navigation logic** in a new `src/nav.js` (no DOM, no map): describes a screen as a history entry, decides whether a step pushes an entry, and turns an entry back into a screen. Tested by a new `src/nav.test.js`, added to Checks in AGENTS.md as check 4.

## Changes after the first review (2026-12-04)
- Rafa tried the preview: Profile and Record must be real full-screen tabs focused on their job, like Collection, not a window over the globe. Globe stays the main tab with the full globe and the route list. Record keeps a small map of the track (Rafa's choice). Tab order changed to Collection · Globe · Record · Profile. Second round: an odd number of tabs so Globe sits in the middle and stands out (Rafa's choice: a fifth Routes tab). Final order Collection · Routes · Globe · Record · Profile; Globe has a round accent button that rises above the bar on mobile. Routes is a full page with the route list, filters, folders and Import; Globe shows the globe alone (no panel) and opens the route detail panel over it when a route is opened. In-app back from a route goes up to its folder or the Routes list.

## Out of scope
- Edge-to-edge, safe-area work beyond keeping the tab bar clear of the existing bottom inset, and screen transitions (task 2b).
- New Profile features: account, sign-in, goals, progress (tasks 5 and 8).
- New dependencies: no `@capacitor/app`. Capacitor's default back handling (WebView history, then exit) is used.
- Changing how Esc works on desktop, the recording logic, or the collection's maps, cards and achievements themselves.

## Risks
- **Capacitor back without the App plugin.** Assumption: Capacitor 8's default back button goes back in WebView history when `pushState` entries exist and exits otherwise. If it does not on the phone, the fix (adding `@capacitor/app`) needs Rafa's OK as a new dependency; the spec does not add it pre-emptively.
- **Long back chains.** Retracing every visited tab can take many presses after a long session. Accepted by Rafa's choice; tapping the active tab never adds entries.
- **Recording.** Leaving the Record tab during a recording must not stop it. Only the "not recording" case stops GPS watching.
- **Desktop collection overlay** covers the whole window today; the tab row must sit above it (z-index) without hiding the collection header.
- Assumptions to confirm: recording dot on the Record tab; Profile summary uses the same totals as home plus countries; the "My collection" card's summary text is not moved anywhere else.

## Acceptance criteria
| # | Criterion | How to check | Type |
|---|---|---|---|
| 1 | The app builds | `npm run build` exits 0 | cmd |
| 2 | Existing backup logic still passes | `node --test src/backup.test.js` exits 0 | cmd |
| 3 | Tokens and contrast still pass (new CSS uses tokens only) | `node --test src/tokens.test.js` exits 0 | cmd |
| 4 | Navigation logic: switching tab pushes an entry, tapping the active tab does not, folder/detail/collection levels push, and every entry maps back to the same screen | `node --test src/nav.test.js` exits 0 | cmd |
| 5 | `src/nav.test.js` is check 4 in AGENTS.md, and the project structure lists the new/changed files | Read AGENTS.md: Checks table has row 4 with `node --test src/nav.test.js` | manual |
| 6 | Mobile layout: four tabs at the bottom at 390 × 844 in the order Collection · Globe · Record · Profile, active one marked, no list item hidden behind the bar at any sheet height; home has no Record, gear or "My collection" card; Profile and Record cover the whole screen above the bar with no globe visible, and Record shows its small map | `npm run dev`, 390 px in DevTools, light and dark, screenshot each tab | manual |
| 7 | Desktop layout: tab row at the top of the left panel at 1280 × 800, visible and clickable over the open collection | `npm run dev` at 1280 px, open Collection, click Profile and back to Globe | manual |
| 8 | Profile shows routes, km, ascent and countries; theme choice works and persists after reload; Export (web) downloads a backup; Load/Remove sample routes works | `npm run dev`, Profile tab, try each control, reload | manual |
| 9 | Browser back retraces: Globe → Collection → country → Profile → open route from Globe → back ×N returns route list, Profile, country, Collection world, Globe, in that order | `npm run dev`, follow the steps with the browser back button | manual |
| 10 | Record: leaving the tab without recording stops GPS watching; during a recording, switching tabs keeps recording and the Record tab shows the dot | `npm run dev` (or phone), start/stop as described | manual |
| 11 | Android back button behaves like criterion 9 and exits only at the first entry | `npm run android`, on a phone or emulator | manual |
