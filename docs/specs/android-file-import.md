# Spec · Android file import (.gpx and .kml)
Status: approved · 2026-11-29

## Problem
In the Android app (Capacitor 8.6.0, tested on a Samsung Galaxy S24+), tapping **Import** opens the system file picker with `.gpx` and `.kml` files greyed out, so no route can be imported on the phone. The web app is not affected. This blocks M3.

Cause, read in `@capacitor/android` 8.6.0 (`BridgeWebChromeClient.showFilePicker` and `getValidTypes`): when `accept` lists extensions, Capacitor converts each one to a MIME type with Android's `MimeTypeMap`, drops the ones it cannot map, and passes the rest to the picker as `EXTRA_MIME_TYPES`. The picker then only enables files whose MIME type, as reported by the app that serves them, is in that list. Traildex sets `fileInput.accept = ".gpx,.kml"` in the native app (`src/main.js`).

## Scope
- `src/main.js`, native app only (`isNativeApp()`): remove the `accept` attribute from `#fileInput` instead of setting it to `".gpx,.kml"`, so the picker offers every file.
- `src/main.js`, `change` handler of `#fileInput`, native app only: if the file name does not end in `.gpx` or `.kml` (case-insensitive), show `showError(\`${file.name}: only .gpx and .kml files can be imported.\`)` and stop before `parseTrack`. This also covers `.json`, because restore is web only.
- `.gpx` and `.kml` files then follow the current flow unchanged: `parseTrack` → **Add route** dialog → save.

## Out of scope
- Any change to the web app: `index.html` keeps `accept=".gpx,.kml,.json"` and the web handler is unchanged.
- Backup export or restore on Android (later spec).
- Opening `.gpx`/`.kml` files from other apps ("Open with" or "Share to Traildex"): needs an intent filter in `AndroidManifest.xml`.
- Changes to Capacitor (Java override, `patch-package`) or a native picker plugin.
- The photo input in `src/routeDialog.js` (`accept="image/*"`): it uses a MIME type, not an extension, and is not affected.

## Risks
- **The picker shows every file.** A wrong file gives a clear error and no dialog (criterion 5). This is accepted in exchange for not depending on the phone's MIME table.
- **File names without an extension.** The check reads `file.name`, which the WebView takes from the display name given by the file's app. If an app gives a `.gpx` file without its extension, it is rejected. Assumption to confirm: Samsung My Files and Google Drive keep the extension. Criteria 3 and 4 use My Files; Drive is optional.
- **Cause not fully confirmed.** That Android's `MimeTypeMap` on the S24+ has no entry for `gpx`, or that the serving app reports `.gpx` as `application/octet-stream`, has not been checked. The fix works in both cases because it removes the filter.
- **No new automated test.** The extension check is a one-line regex in the handler; criteria 3 to 5 cover it on the phone. Checks stay at two commands.

## Acceptance criteria
| # | Criterion | How to check | Type |
|---|---|---|---|
| 1 | The app builds | `npm run build` exits 0 | cmd |
| 2 | Backup logic unchanged | `node --test src/backup.test.js` exits 0 | cmd |
| 3 | A `.gpx` imports on the S24+ | `npm run android`, run on the S24+. Put a `.gpx` in Downloads. Tap **Import**, open it from My Files > Downloads: the file is not greyed out; the **Add route** dialog opens with the file name and a summary with points and km; **Save** adds the route to the home list | manual |
| 4 | A `.kml` imports on the S24+ | Same steps as 3 with a `.kml` file | manual |
| 5 | Other files are rejected on the S24+ | Tap **Import** and pick a `.jpg` or `.pdf`, then a `.json`: each shows the error `<name>: only .gpx and .kml files can be imported.`, no dialog opens and the app keeps working | manual |
| 6 | Android otherwise unchanged | On the S24+ there is still no **Export** button, and recording a route still starts | manual |
| 7 | Web unchanged | `npm run dev` in desktop Chrome: the picker still filters to `.gpx`, `.kml` and `.json`; a `.gpx` opens the **Add route** dialog and a `.json` backup restores with the `Restored X routes…` message | manual |
