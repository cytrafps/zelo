// Résultats de la recherche : adresses de l'IGN et lieux de Zelo (restaurants, commerces, services) dans une seule liste.
import { distance, rankByProximity, type LatLon } from './geo.ts';

/** Un lieu de `/v1/places` ; un champ inconnu d'OpenStreetMap est vide. */
export type Lieu = LatLon & { id: string; name: string; category: string; kind: string; cuisine: string; address: string; city: string };

export type Trouve = LatLon & {
  id: string;
  /** Libellé complet, pour le champ de recherche : « Gare de Reims, Reims ». */
  label: string;
  /** Ligne principale : « Gare de Reims », « 12 Rue de Vesle ». */
  name: string;
  /** Ligne secondaire : « 51100 Reims », « Restaurant, italien · 30 Rue de Mars ». */
  detail: string;
  /** Catégorie d'un lieu de Zelo (« manger »), pour son icône ; absente pour une adresse. */
  category?: string;
  score: number;
  municipality?: boolean;
};

/**
 * Pertinence d'un lieu de Zelo sur l'échelle de l'IGN (0 à 1) : tous ses mots correspondent déjà. Sous une commune
 * ou une adresse bien tapée (0,9 et plus), au-dessus d'un hameau nommé « Boulangerie » à 300 km.
 */
const SCORE_LIEU = 0.85;

export function lieuTrouve(l: Lieu): Trouve {
  const ville = l.city.replace(/^\d{5}\s*/, '');
  const type = [l.kind, l.cuisine].filter(Boolean).join(', ');
  return {
    id: `osm:${l.id}`,
    label: ville ? `${l.name}, ${ville}` : l.name,
    name: l.name,
    detail: [type, l.address || ville].filter(Boolean).join(' · '),
    category: l.category,
    lat: l.lat,
    lon: l.lon,
    score: SCORE_LIEU,
  };
}

const mots = (s: string) => new Set(s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean));

/** L'IGN et OpenStreetMap nomment le même endroit : « Gare de Reims » et « Reims », à 60 m. */
function memeEndroit(a: Trouve, b: Trouve) {
  if (!a.category === !b.category || distance(a, b) > 300) return false;
  const [court, long] = [mots(a.name), mots(b.name)].sort((x, y) => x.size - y.size);
  return court.size > 0 && [...court].every((m) => long.has(m));
}

/** Une seule liste, la plus pertinente et la plus proche d'abord, sans deux fois le même endroit. */
export function melange(adresses: readonly Trouve[], lieux: readonly Lieu[], near: LatLon | null, limit: number): Trouve[] {
  const tous = [...adresses, ...lieux.map(lieuTrouve)];
  const tri = near ? rankByProximity(tous, near, tous.length) : tous;
  return tri.filter((x, i) => !tri.slice(0, i).some((y) => memeEndroit(x, y))).slice(0, limit);
}
