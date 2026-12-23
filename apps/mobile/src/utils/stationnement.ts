// Stationnement payant en voirie à Reims (#163) : sans dépendance, testé avec `npm test`.
// Grille de la Ville du 2 avril 2024 : payant du lundi au samedi, 9 h–12 h et 14 h–19 h, hors fériés ;
// durée maximale 2 h 15 en zones orange et rouge, 5 h 15 en zone verte ; forfait post-stationnement 25 €.
// Toutes les heures sont celles du téléphone (heure de Paris pour un conducteur à Reims).
import type { LatLon } from './geo.ts';

export type ZoneVoirie = 'verte' | 'orange' | 'rouge';

export const ZONES: Record<ZoneVoirie, { nom: string; maxMin: number }> = {
  verte: { nom: 'Verte', maxMin: 315 },
  orange: { nom: 'Orange', maxMin: 135 },
  rouge: { nom: 'Rouge', maxMin: 135 },
};

export const FPS_EUROS = 25;
/** L'alerte part 10 min avant la fin du ticket ou de la durée maximale. */
export const AVANCE_MIN = 10;
/** Minutes offertes une fois par jour et par véhicule, dans toutes les zones payantes. */
export const OFFERT_MIN = 15;

const MIN = 60_000;
/** Plages payantes, en minutes depuis minuit. */
const PLAGES = [
  [9 * 60, 12 * 60],
  [14 * 60, 19 * 60],
] as const;

/** Commune de Reims (approchée) : hors de ce cadre, pas de question sur la zone. */
const REIMS = { south: 49.2, north: 49.3, west: 3.96, east: 4.11 };
export const inReims = (p: LatLon) => p.lat > REIMS.south && p.lat < REIMS.north && p.lon > REIMS.west && p.lon < REIMS.east;

/** Dimanche de Pâques (algorithme de Meeus), à minuit. */
function easter(y: number) {
  const a = y % 19;
  const b = Math.floor(y / 100);
  const c = y % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  return new Date(y, month - 1, ((h + l - 7 * m + 114) % 31) + 1);
}

const dayKey = (d: Date) => `${d.getMonth() + 1}-${d.getDate()}`;

/** Jour férié en métropole (hors Alsace-Moselle), calculé sur le téléphone : marche sans réseau. */
export function holiday(d: Date) {
  const y = d.getFullYear();
  const p = easter(y);
  const afterEaster = (n: number) => dayKey(new Date(y, p.getMonth(), p.getDate() + n));
  const days = ['1-1', '5-1', '5-8', '7-14', '8-15', '11-1', '11-11', '12-25', afterEaster(1), afterEaster(39), afterEaster(50)];
  return days.includes(dayKey(d));
}

/** Cette minute est-elle payante ? */
export function isPaid(d: Date) {
  if (d.getDay() === 0 || holiday(d)) return false;
  const m = d.getHours() * 60 + d.getMinutes();
  return PLAGES.some(([from, to]) => m >= from && m < to);
}

const floorMinute = (d: Date) => new Date(Math.floor(d.getTime() / MIN) * MIN);
/** Garde-fou : une semaine de minutes, plus que la plus longue période gratuite (pont de fériés). */
const LIMIT = 8 * 24 * 60;

/** Première minute payante à partir de `d` (elle-même si elle l'est). */
export function nextPaid(d: Date) {
  let t = floorMinute(d);
  for (let i = 0; i < LIMIT && !isPaid(t); i++) t = new Date(t.getTime() + MIN);
  return t;
}

/** L'instant où `paid` minutes payantes se sont écoulées depuis `start` : le temps gratuit ne compte pas. */
export function afterPaid(start: Date, paid: number) {
  let t = floorMinute(start);
  for (let i = 0; i < LIMIT && paid > 0; i++) {
    if (isPaid(t)) paid--;
    t = new Date(t.getTime() + MIN);
  }
  return t;
}

export type Alerte = {
  /** Quand prévenir. */
  at: Date;
  /**
   * Ce qui arrive à échéance : le ticket, la durée maximale de la zone, les 15 min offertes, ou la
   * fin d'une période gratuite (pause de midi, avant 9 h).
   */
  cause: 'ticket' | 'max' | 'offert' | 'gratuit';
  /** L'échéance elle-même. */
  end: Date;
};

const before = (d: Date) => new Date(d.getTime() - AVANCE_MIN * MIN);

/** Durée maximale de la zone, comptée en temps payant depuis l'arrivée. */
export const maxEnd = (arrival: Date, zone: ZoneVoirie) => afterPaid(arrival, ZONES[zone].maxMin);

/** Alerte d'un ticket qui finit à `ticketEnd` : 10 min avant, ou avant la durée maximale si elle tombe plus tôt. */
export function ticketAlert(arrival: Date, ticketEnd: Date, zone: ZoneVoirie): Alerte {
  const max = maxEnd(arrival, zone);
  const end = ticketEnd > max ? max : ticketEnd;
  return { at: before(end), cause: ticketEnd > max ? 'max' : 'ticket', end };
}

/** Alerte des 15 minutes offertes, sans ticket. */
export function offertAlert(arrival: Date): Alerte {
  const end = afterPaid(arrival, OFFERT_MIN);
  return { at: before(end), cause: 'offert', end };
}

/** Alerte de la fin d'une période gratuite : 10 min avant que la rue redevienne payante. */
export function freeAlert(now: Date): Alerte {
  const end = nextPaid(now);
  return { at: before(end), cause: 'gratuit', end };
}

/** « 15 h 45 », espaces insécables : l'heure ne se coupe jamais en fin de ligne. */
export const formatHeure = (d: Date) => `${d.getHours()} h ${String(d.getMinutes()).padStart(2, '0')}`;

/** Clé d'un emplacement (~100 m) : la zone choisie est retenue pour la rue. */
export const spotKey = (p: LatLon) => `${p.lat.toFixed(3)},${p.lon.toFixed(3)}`;

/** Durées sur place proposées dans l'aperçu du trajet (maquette apercu.html), comme l'API (tarif.Stays). */
export const DUREES_SUR_PLACE = [60, 120, 150, 180, 240] as const;

/** Durée sur place retenue d'un trajet à l'autre. */
export const CLE_DUREE = 'zelo.duree-sur-place';

/**
 * Prix (centimes) d'un parking pour `minutes` sur place, lu dans les durées que l'API a calculées sur
 * la grille de l'exploitant ; null s'il n'est pas publié (jamais d'interpolation ici).
 */
export function prixSurPlace(
  tarif: { free: number; prices: { minutes: number; cents: number }[]; stays?: { minutes: number; cents: number }[] } | null,
  minutes: number,
): number | null {
  if (!tarif) return null;
  if (minutes <= tarif.free) return 0;
  return [...(tarif.stays ?? []), ...tarif.prices].find((p) => p.minutes === minutes)?.cents ?? null;
}
