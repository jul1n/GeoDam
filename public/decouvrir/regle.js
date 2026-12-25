// Règle de score du jeu, reprise de public/js/shared.js (distanceKm, mapPoints, hintFactor) pour une partie mondiale.
const RAD = Math.PI / 180;

export const MANCHES = 5;
export const INDICES_MAX = 3;
const ECHELLE_KM = 1500;

export function distanceKm(la1, lo1, la2, lo2) {
  const a = Math.sin(((la2 - la1) * RAD) / 2) ** 2 +
    Math.cos(la1 * RAD) * Math.cos(la2 * RAD) * Math.sin(((lo2 - lo1) * RAD) / 2) ** 2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(a)));
}

export const points = (km, indices = 0) =>
  Math.round(Math.round(5000 * Math.exp(-km / ECHELLE_KM)) * (1 - 0.1 * Math.min(INDICES_MAX, indices)));
