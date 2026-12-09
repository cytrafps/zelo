// « Ma voiture » (#162) : sans dépendance, testé avec `npm test`.
import type { LatLon } from './geo.ts';

export type ParkedCar = LatLon & {
  parkedAt: string;
  /** Parking où la voiture est garée, s'il est connu (arrivée guidée ou parking le plus proche). */
  place?: string;
  /** Parking couvert (étages ou souterrain) : niveau et place ont un sens. */
  covered?: boolean;
  /** Niveau : 0 = rez-de-chaussée, négatif = sous-sol. */
  level?: number;
  /** Place, telle qu'écrite au sol ou sur le pilier (« B14 »). */
  spot?: string;
  note?: string;
  /** Proposition « Ajouter le niveau et la place » déjà vue (acceptée ou repoussée). */
  asked?: boolean;
};

export type Details = Pick<ParkedCar, 'level' | 'spot' | 'note'>;

/** Niveaux proposés en un toucher. */
export const LEVELS = [-3, -2, -1, 0, 1, 2, 3] as const;

/** « RDC », « −2 » (signe moins typographique), « 1 ». */
export const levelLabel = (n: number) => (n === 0 ? 'RDC' : n < 0 ? `−${-n}` : String(n));

const text = (v: unknown, max: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined);

/**
 * Lit la voiture enregistrée, quel que soit son format : l'ancien (position et heure seules) reste
 * valable. Un champ abîmé est ignoré, pas toute la voiture ; sans position valable, rien.
 */
export function parseCar(raw: string | null): ParkedCar | null {
  let v: Record<string, unknown>;
  try {
    v = raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
  if (!v || typeof v !== 'object') return null;
  const { lat, lon, parkedAt } = v;
  if (typeof lat !== 'number' || typeof lon !== 'number' || !Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  if (typeof parkedAt !== 'string' || Number.isNaN(Date.parse(parkedAt))) return null;
  const car: ParkedCar = { lat, lon, parkedAt };
  const place = text(v.place, 80);
  if (place) car.place = place;
  if (v.covered === true) car.covered = true;
  if (typeof v.level === 'number' && Number.isInteger(v.level) && Math.abs(v.level) <= 20) car.level = v.level;
  const spot = text(v.spot, 20);
  if (spot) car.spot = spot;
  const note = text(v.note, 200);
  if (note) car.note = note;
  if (v.asked === true) car.asked = true;
  return car;
}

/** Applique une saisie : un champ vidé est retiré. */
export function withDetails(car: ParkedCar, d: Details): ParkedCar {
  const { level: _l, spot: _s, note: _n, ...rest } = car;
  const next: ParkedCar = { ...rest, asked: true };
  if (d.level !== undefined) next.level = d.level;
  const spot = text(d.spot, 20);
  if (spot) next.spot = spot;
  const note = text(d.note, 200);
  if (note) next.note = note;
  return next;
}

const rad = (d: number) => (d * Math.PI) / 180;

/** Cap de `a` vers `b`, en degrés depuis le nord (0–360). */
export function bearing(a: LatLon, b: LatLon) {
  const y = Math.sin(rad(b.lon - a.lon)) * Math.cos(rad(b.lat));
  const x = Math.cos(rad(a.lat)) * Math.sin(rad(b.lat)) - Math.sin(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.cos(rad(b.lon - a.lon));
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

/** Rotation de la flèche à l'écran : cap vers la voiture moins cap du téléphone. */
export const arrowAngle = (toCar: number, heading: number) => (toCar - heading + 360) % 360;

type ParkingLike = LatLon & { name: string; kind: string; vehicle: string };
const COVERED = new Set(['multi-storey', 'underground']);

/** Parking couvert pour voitures le plus proche, à moins de `max` mètres ; null sinon. */
export function nearestCovered<P extends ParkingLike>(at: LatLon, parkings: P[], max = 80): P | null {
  let best: P | null = null;
  let bestD = max;
  for (const p of parkings) {
    if (p.vehicle !== 'car' || !COVERED.has(p.kind)) continue;
    const d = meters(at, p);
    if (d <= bestD) [best, bestD] = [p, d];
  }
  return best;
}

export const isCovered = (kind: string) => COVERED.has(kind);

/** Distance approchée (équirectangulaire), largement assez précise sous le kilomètre. */
function meters(a: LatLon, b: LatLon) {
  const x = rad(b.lon - a.lon) * Math.cos(rad((a.lat + b.lat) / 2));
  const y = rad(b.lat - a.lat);
  return Math.hypot(x, y) * 6_371_000;
}
