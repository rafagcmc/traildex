// Tipos de actividad: etiqueta y color (los mismos que en el diseño de Figma)
export const ACTIVITIES = {
  hiking: { label: "Hiking", color: "#2F855A" }, // tokens: exempt (also used by map lines, task 1c)
  bike: { label: "Bike", color: "#2B6CB0" }, // tokens: exempt (also used by map lines, task 1c)
  camino: { label: "Camino", color: "#C05621" }, // tokens: exempt (also used by map lines, task 1c)
};

export function activityOf(key) {
  return ACTIVITIES[key] ?? ACTIVITIES.hiking;
}
