// L'accueil (maquette premium.html V5) : une seule chose en grand, et des réponses au lieu de boutons.
// Sans dépendance, testé avec `npm test`.
import { allOutOfOrder, fitsCar } from './charge.ts';
import { formatCents } from './format.ts';
import { distance, formatDistance, type LatLon } from './geo.ts';
import type { Lieux } from './lieux.ts';
import { moinsChere } from './prix-carte.ts';

/** À moins de ces distances (m), on y est déjà. Un lieu de travail peut être un grand site. */
const CHEZ_SOI = 300;
const AU_TRAVAIL = 800;

/** Où l'on va sans doute : au travail le matin depuis la maison, à la maison en fin de journée depuis le travail. */
export function versOu(lieux: Lieux, ici: LatLon | null, now: Date): keyof Lieux | null {
  const { maison, travail } = lieux;
  const jour = now.getDay();
  if (!maison || !travail || !ici || jour === 0 || jour === 6) return null;
  const h = now.getHours();
  if (h >= 5 && h < 11 && distance(ici, maison) < CHEZ_SOI) return 'travail';
  if (h >= 15 && h < 22 && distance(ici, travail) < AU_TRAVAIL) return 'maison';
  return null;
}

export type Reponse = { titre: string; valeur: string };

type Station = Parameters<typeof moinsChere>[0][number];
type Parking = LatLon & { fee: boolean | null; tariff: { stays?: { minutes: number; cents: number }[] } | null };
type Borne = LatLon & { sockets: string[]; total: number; available: number | null; outOfOrder?: number | null; reserved: boolean };

const litre = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 3, maximumFractionDigits: 3 });
const DEUX_HEURES = 120;

const plusProche = <T extends LatLon>(l: readonly T[], ici: LatLon) =>
  l.reduce<T | null>((a, b) => (!a || distance(ici, b) < distance(ici, a) ? b : a), null);

/** Le prix le plus bas autour, pour le carburant du véhicule. */
export function reponseCarburant(stations: readonly Station[], carburant: { code: string; nom: string }, ici: LatLon, now: number): Reponse | null {
  const s = moinsChere(stations, carburant.code, now, ici);
  return s && { titre: carburant.nom, valeur: `${litre.format(s.prices[carburant.code])} €` };
}

/** Deux heures dans le parking le moins cher dont le tarif est connu ; sinon, la distance du plus proche. */
export function reponseParking(parkings: readonly Parking[], ici: LatLon): Reponse | null {
  const prix = parkings.flatMap((p) => p.tariff?.stays?.find((s) => s.minutes === DEUX_HEURES)?.cents ?? []);
  if (prix.length) return { titre: 'Parking 2 h', valeur: formatCents(Math.min(...prix)) };
  const p = plusProche(parkings, ici);
  return p && { titre: 'Parking', valeur: formatDistance(distance(ici, p)) };
}

/** La borne libre la plus proche pour les prises du véhicule ; sinon, la plus proche qui ne soit pas en panne. */
export function reponseBorne(bornes: readonly Borne[], prises: readonly string[] | null | undefined, ici: LatLon): Reponse | null {
  const bonnes = bornes.filter((b) => !b.reserved && fitsCar(b.sockets, prises) && !allOutOfOrder(b));
  const libre = plusProche(bonnes.filter((b) => (b.available ?? 0) > 0), ici);
  const b = libre ?? plusProche(bonnes, ici);
  return b && { titre: libre ? 'Borne libre' : 'Borne', valeur: formatDistance(distance(ici, b)) };
}
