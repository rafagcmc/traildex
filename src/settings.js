// Settings window, opened from the gear button on home: color theme and backup export.
// More settings (and the Profile tab, task 2) can grow from here.

import { THEME_PREFS, currentThemePref, setThemePref } from "./theme.js";

const dialog = document.getElementById("settingsDialog");
const THEME_LABELS = { system: "System", light: "Light", dark: "Dark" };

// onExport is optional: without it (native app) there is no backup section.
export function openSettings({ onExport, canExport = false } = {}) {
  const pref = currentThemePref();
  dialog.innerHTML = `
    <form method="dialog" class="dialog-form">
      <h2>Settings</h2>
      <section class="setting">
        <div class="setting-text">
          <strong id="themeLabel">Appearance</strong>
          <span>System follows your device's light or dark mode.</span>
        </div>
        <div class="segmented" role="radiogroup" aria-labelledby="themeLabel">
          ${THEME_PREFS.map((p) => `<button type="button" role="radio" data-theme-pref="${p}" aria-checked="${p === pref}">${THEME_LABELS[p]}</button>`).join("")}
        </div>
      </section>
      ${onExport ? `<section class="setting">
        <div class="setting-text">
          <strong>Backup</strong>
          <span>${canExport ? "Download a file with all your routes, folders and photos." : "Nothing to back up yet: sample routes are not exported."}</span>
        </div>
        <button type="button" class="btn secondary" data-action="export"${canExport ? "" : " disabled"}>Export backup</button>
      </section>` : ""}
      <div class="dialog-actions">
        <button class="btn primary" value="close">Done</button>
      </div>
    </form>`;

  const buttons = dialog.querySelectorAll("[data-theme-pref]");
  for (const b of buttons) {
    b.addEventListener("click", () => {
      setThemePref(b.dataset.themePref);
      for (const o of buttons) o.setAttribute("aria-checked", String(o === b));
    });
  }
  dialog.querySelector('[data-action="export"]')?.addEventListener("click", () => { dialog.close(); onExport(); });
  dialog.showModal();
}
