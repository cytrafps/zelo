// Zones à faibles émissions (voir l'API /v1/zfe) : sans dépendance, testé avec `npm test`.
import type { LatLon } from './geo.ts';
import { lireHoraires, ouvert } from './horaires.ts';

/** Vignettes, de la plus propre à la plus polluante (NC : sans vignette). */
export const CRITAIR = ['EL', 'V1', 'V2', 'V3', 'V4', 'V5', 'NC'] as const;
export type Critair = (typeof CRITAIR)[number];

export type ZoneRule = { banned: Critair; hours?: string };
export type Zone = {
  id: string;
  name: string;
  /** AAAA-MM-JJ, inclus. */
  from: string;
  to?: string;
  url?: string;
  car?: ZoneRule;
  moto?: ZoneRule;
  /** Multipolygone [lon, lat]. */
  polygons: [number, number][][][];
};

/** Intérieur d'un anneau (lancer de rayon). */
function inRing(ring: readonly [number, number][], p: LatLon) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > p.lat !== yj > p.lat && p.lon < ((xj - xi) * (p.lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Dans le polygone : dans l'anneau extérieur, hors des trous. */
const inPolygon = (poly: readonly [number, number][][], p: LatLon) =>
  poly.length > 0 && inRing(poly[0], p) && !poly.slice(1).some((hole) => inRing(hole, p));

/** La zone en vigueur ce jour-là (AAAA-MM-JJ) qui contient le point, la plus récente d'abord. */
export function zoneAt(zones: readonly Zone[], p: LatLon, day: string) {
  return zones
    .filter((z) => z.from <= day && (!z.to || z.to >= day) && z.polygons.some((poly) => inPolygon(poly, p)))
    .sort((a, b) => b.from.localeCompare(a.from))[0];
}

/** La vignette est-elle refusée par la règle ? (« V4 » refuse Crit'Air 4, 5 et sans vignette.) */
export const refused = (vignette: Critair, rule: ZoneRule) => CRITAIR.indexOf(vignette) >= CRITAIR.indexOf(rule.banned);

/** Libellé d'une vignette : « Crit'Air 3 », « électrique », « sans vignette ». */
export const critairLabel = (v: Critair) => (v === 'EL' ? 'électrique' : v === 'NC' ? 'sans vignette' : `Crit’Air ${v.slice(1)}`);

/**
 * Heure de Paris d'un instant, quel que soit le fuseau du téléphone : heure d'été du dernier
 * dimanche de mars au dernier dimanche d'octobre, à 1 h UTC (règle européenne).
 */
export function paris(ms: number) {
  const year = new Date(ms).getUTCFullYear();
  const lastSunday = (month: number) => {
    const d = new Date(Date.UTC(year, month + 1, 0, 1)); // dernier jour du mois, 1 h UTC
    return d.getTime() - d.getUTCDay() * 86_400_000;
  };
  const summer = ms >= lastSunday(2) && ms < lastSunday(9);
  const d = new Date(ms + (summer ? 2 : 1) * 3_600_000);
  return {
    day: `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`,
    weekday: d.getUTCDay(), // 0 : dimanche
    minutes: d.getUTCHours() * 60 + d.getUTCMinutes(),
  };
}

/**
 * La règle s'applique-t-elle à cet instant ? `hours` suit opening_hours d'OSM : « 24/7 »,
 * « Mo-Fr 07:00-20:00 », « Mo-Fr 07:00-20:00; Sa 08:00-12:00 ». null si le format n'est pas
 * compris : on ne devine pas, la règle est alors tenue pour permanente par l'appelant.
 */
export function ruleActive(hours: string | undefined, ms: number): boolean | null {
  if (!hours || hours.trim() === '24/7') return true;
  const regles = lireHoraires(hours);
  if (!regles) return null;
  const { weekday, minutes } = paris(ms);
  return ouvert(regles, weekday, minutes);
}

/**
 * La première zone (en vigueur ce jour-là) où passe le tracé, s'il y passe. Les points de Valhalla
 * sont rapprochés en ville : tester les sommets suffit.
 */
export function zoneCrossed(zones: readonly Zone[], line: readonly [number, number][], day: string) {
  for (const [lon, lat] of line) {
    const z = zoneAt(zones, { lat, lon }, day);
    if (z) return z;
  }
  return undefined;
}
