// Large page titles (docs/specs/premium-look.md): on mobile each page opens with a big
// title; once it scrolls out of view, a compact glass bar at the top shows it instead,
// and scrolling back up hides the bar again. On desktop nothing happens.

const MOBILE = matchMedia("(max-width: 720px)");

export function initLargeTitles(bar, containers) {
  const label = bar.querySelector("span");

  function update() {
    let text = "";
    if (MOBILE.matches) {
      for (const c of containers) {
        if (c.hidden) continue;
        const title = [...c.querySelectorAll(".large-title")].find((t) => t.offsetParent !== null);
        if (!title) continue;
        // The bar shows once the title has slid under the top edge of the screen
        if (title.getBoundingClientRect().bottom < c.getBoundingClientRect().top + 8) text = title.textContent.trim();
      }
    }
    if (label.textContent !== text && text) label.textContent = text;
    bar.classList.toggle("shown", Boolean(text));
  }

  for (const c of containers) c.addEventListener("scroll", update, { passive: true });
  MOBILE.addEventListener?.("change", update);
  return { update };
}
