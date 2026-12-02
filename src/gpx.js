// Pure GPX 1.1 serializer: route -> XML string. No DOM access, so it is testable in Node.
// Each point is { lat, lon, ele, t } where ele is metres or null and t is epoch ms or null.

const xmlEscape = (value) =>
  String(value).replace(/[<>&"']/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" })[c]);

function trkpt(p) {
  const parts = [];
  if (Number.isFinite(p.ele)) parts.push(`<ele>${p.ele}</ele>`);
  if (Number.isFinite(p.t)) {
    const d = new Date(p.t);
    if (!Number.isNaN(d.getTime())) parts.push(`<time>${d.toISOString()}</time>`);
  }
  const open = `<trkpt lat="${p.lat}" lon="${p.lon}"`;
  return parts.length ? `      ${open}>${parts.join("")}</trkpt>` : `      ${open}/>`;
}

export function routeToGpx(route) {
  const points = route.points.filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lon));
  return [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<gpx version="1.1" creator="Traildex" xmlns="http://www.topografix.com/GPX/1/1">`,
    `  <trk>`,
    `    <name>${xmlEscape(route.name ?? "Route")}</name>`,
    `    <trkseg>`,
    ...points.map(trkpt),
    `    </trkseg>`,
    `  </trk>`,
    `</gpx>`,
    ``,
  ].join("\n");
}

// Safe file name: letters, digits, dash and underscore only.
export function gpxFileName(route) {
  const base = String(route.name ?? "").trim().replace(/[^\p{L}\p{N}_-]+/gu, "-").replace(/^-+|-+$/g, "");
  return `${base || "route"}.gpx`;
}

// Browser only: triggers a download of the route as a .gpx file.
export function downloadGpx(route) {
  const blob = new Blob([routeToGpx(route)], { type: "application/gpx+xml" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = gpxFileName(route);
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
