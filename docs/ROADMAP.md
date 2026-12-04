# Roadmap · from side project to Google Play

Goal: make Traildex feel like a polished native app, publish it on Google Play, and find its first users through short videos.

How to use this file:
- Every numbered item is **one task = one chat session**. Start it with a spec interview (`docs/specs/<name>.md`), build it, run the checks in `AGENTS.md`, get `VERDICT: PASS` from the verifier, then close the session.
- Tick the box and link the spec when an item is done. Order matters inside a phase; phases 1 and 2 can overlap.
- Anything external (uploading to Play, paying for anything, posting videos) is done by the repo owner.

## Product principle: engaging, not manipulative

People hike once a week or less, so the app must reward that rhythm instead of punishing it.

- **Yes:** the card reveal after a route, rarity, "next achievement" progress, filling the collection map, weekly/monthly goals, seasonal achievements, sharing a card.
- **No:** daily streaks that break, guilt notifications, fake scarcity, anything that makes a user feel bad for not hiking today.

"Apple-like" here means coherence, not imitation: one type scale, one spacing scale, one motion language (spring easing, short durations), few elements per screen, and transitions that show where each screen comes from. On Android it must still respect platform habits (system back button, edge-to-edge, safe areas).

## Phase 1 · UI that feels native

- [x] **1. Design tokens.** CSS custom properties for color (light + dark), type scale, spacing, radius, elevation and motion; migrate `style.css` to use them with no visual regressions. Foundation for everything below. Specs: [design tokens](specs/design-tokens.md), [dark theme](specs/dark-theme.md). The map stays light in both themes by design.
- [ ] **2. Mobile shell and navigation.** Bottom tab bar (Globe · Collection · Record · Profile), Android back button, safe areas and edge-to-edge, screen transitions. Spec: [route detail sheet on mobile](specs/route-sheet.md) (2c: a route opens with a low sheet so the globe stays visible).
- [ ] **3. Card reveal.** After saving or importing a route: the new card appears with an animation that scales with rarity, plus haptic feedback in the Android app. Includes "share card as image".
- [ ] **4. Stylized globe.** A custom MapLibre style that looks designed rather than like a satellite/atlas map, keeping terrain in route detail.
- [ ] **5. Progress hooks.** "Next achievement" and "next badge level" progress on home and collection; weekly/monthly goal.
- [ ] **6. First run.** Onboarding (3 screens max) and empty states: what to do with zero routes.

Remaining rename: screenshots in `docs/screenshots` still show "Trail Globe"; retake them after phase 1.

## Phase 2 · Accounts and sync

Needed before inviting strangers: a user who changes phone must not lose the collection.

- [ ] **7. Backend decision.** Spec comparing options (e.g. Supabase vs Firebase) on cost at 0 € budget, auth providers, offline-first sync and data export. Decision only, no code.
- [ ] **8. Sign-in.** Google sign-in, optional: the app keeps working without an account.
- [ ] **9. Cloud sync.** Routes, folders, stages, notes and photos; conflict rules; works offline.
- [ ] **10. Privacy policy and account deletion.** Public privacy policy page and in-app "delete my account and data" (both required by Google Play when there are accounts).

## Phase 3 · Google Play

- [ ] **11. Release build.** Release signing set up locally (keystore never in the repo), version code/name, app icon and splash, target API level that Play currently requires.
- [ ] **12. Store listing.** Short and long description, feature graphic, phone screenshots, data safety answers, content rating.
- [ ] **13. Closed test.** New personal Play accounts must run a closed test with at least 12 testers opted in for 14 continuous days before applying for production, and Google looks at whether testers actually used the app. Recruit 15–20 real hikers, ship the best build on day 1, collect feedback in one place.
- [ ] **14. Production release.** Apply for production access, fix review findings, publish.

## Phase 4 · First users

- [ ] **15. Content plan.** 10 short vertical videos that show the app, not ads: the globe spinning to a route, opening a legendary card, the collection map filling up. Start posting during the closed test to recruit testers.
- [ ] **16. Measure before paying.** Privacy-friendly basic analytics: installs, routes added per user, 7-day and 30-day retention. Paid ads only once retention is good enough that paid users would stay.
