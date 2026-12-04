// Tipos de actividad: etiqueta y color (los mismos que en el diseño de Figma)
export const ACTIVITIES = {
  hiking: { label: "Hiking", color: "#2F855A" }, // tokens: exempt (also used by map lines; the map stays light by design)
  bike: { label: "Bike", color: "#2B6CB0" }, // tokens: exempt (also used by map lines; the map stays light by design)
  camino: { label: "Camino", color: "#C05621" }, // tokens: exempt (also used by map lines; the map stays light by design)
};

export function activityOf(key) {
  return ACTIVITIES[key] ?? ACTIVITIES.hiking;
}
