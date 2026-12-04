// En el móvil, el panel lateral se convierte en una "hoja" que sube desde abajo,
// como en Google Maps: se arrastra desde el asa y se queda en una de tres alturas.
//   0 = mínima (solo la cabecera, para ver el mapa)
//   1 = media  (mapa arriba, contenido abajo)
//   2 = casi pantalla completa
// En el ordenador no hace nada: el panel sigue siendo la tarjeta de la izquierda.

const MOBILE = matchMedia("(max-width: 720px)");

export function initSheet(sheet, handle) {
  let state = 1;
  // The sheet runs under the floating tab bar (docs/specs/premium-look.md): CSS adds the bar's
  // space (--tabbar-space) to --sheet-h, so heights here count from the bar's top edge
  const space = () => {
    const bar = document.getElementById("tabbar");
    return MOBILE.matches && bar ? Math.max(0, innerHeight - bar.getBoundingClientRect().top) : 0;
  };
  const room = () => innerHeight - space();
  // Low height ("peek", docs/specs/route-sheet.md): fits the route's .detail-peek block,
  // capped at 40 % of the room; 104 px when the panel has no such block
  const peek = () => {
    const el = sheet.querySelector(".detail-peek");
    if (!el) return 104;
    const scroll = el.parentElement.scrollTop; // #panel scrolls inside the sheet
    const bottom = el.getBoundingClientRect().bottom - sheet.getBoundingClientRect().top + scroll;
    return Math.min(Math.round(bottom + 12), Math.round(room() * 0.4)); // 12 < the panel gap: no sliver of the next block
  };
  const snaps = () => [peek(), Math.round(room() * 0.46), room() - 64];
  const apply = (px) => sheet.style.setProperty("--sheet-h", `${px}px`);

  function setState(i) {
    state = i;
    sheet.dataset.snap = i; // CSS shows the peek summary only at the low height
    apply(snaps()[i]);
  }

  // Arrastrar el asa: la hoja sigue al dedo y al soltar se va a la altura más cercana
  // (o a la siguiente si el gesto ha sido rápido, como un "lanzamiento")
  let start = null;
  handle.addEventListener("pointerdown", (e) => {
    if (!MOBILE.matches) return;
    start = { y: e.clientY, h: sheet.getBoundingClientRect().height - space(), t: performance.now() };
    handle.setPointerCapture(e.pointerId);
    sheet.classList.add("dragging");
  });
  handle.addEventListener("pointermove", (e) => {
    if (!start) return;
    const max = snaps()[2];
    apply(Math.min(Math.max(start.h - (e.clientY - start.y), 80), max));
  });
  const end = (e) => {
    if (!start) return;
    sheet.classList.remove("dragging");
    const dy = e.clientY - start.y;
    const speed = dy / (performance.now() - start.t); // píxeles por milisegundo
    start = null;
    if (Math.abs(dy) < 6) return setState(state === 1 ? 2 : 1); // un toque: alterna media / grande
    if (speed < -0.5) return setState(Math.min(state + 1, 2));
    if (speed > 0.5) return setState(Math.max(state - 1, 0));
    const h = sheet.getBoundingClientRect().height - space();
    const s = snaps();
    setState(s.indexOf(s.reduce((a, b) => (Math.abs(b - h) < Math.abs(a - h) ? b : a))));
  };
  handle.addEventListener("pointerup", end);
  handle.addEventListener("pointercancel", end);

  addEventListener("resize", () => setState(state));
  document.fonts?.ready.then(() => setState(state)); // re-measure the peek block once fonts are ready
  setState(state);

  return {
    isMobile: () => MOBILE.matches,
    setState,
    state: () => state,
    // Altura que tendrá la hoja (sin esperar a que acabe la animación), sin la barra de pestañas
    height: () => (MOBILE.matches ? snaps()[state] : 0),
    // Space the floating tab bar keeps at the bottom of the screen (0 on desktop)
    space,
  };
}
