// Départ et arrivée d'un trajet (maquette depart.html). Sans dépendance, testé avec `npm test`.
import { distance, type LatLon } from './geo.ts';

type Lieu = LatLon & { id: string; label: string; name: string; detail: string };

/** L'arrivée « Ma position », après avoir inversé un trajet : un lieu comme un autre, jamais un récent. */
export const ID_POSITION = 'position';
export const maPosition = (p: LatLon): Lieu => ({ id: ID_POSITION, label: 'Ma position', name: 'Ma position', detail: '', lat: p.lat, lon: p.lon });

/** Assez près du départ choisi pour partir : le guidage recalcule depuis la position. */
const SUR_PLACE_M = 1000;
export const surPlace = (origine: LatLon | null | undefined, position: LatLon | null) =>
  !origine || (position !== null && distance(origine, position) <= SUR_PLACE_M);

/** Départ et arrivée échangés ; `origine` null : la position. null si elle est inconnue. */
export function inverse<T extends Lieu>(origine: T | null, destination: T, position: LatLon | null): { origine: T | null; destination: T | Lieu } | null {
  const arrivee = origine ?? (position && maPosition(position));
  return arrivee && { origine: destination.id === ID_POSITION ? null : destination, destination: arrivee };
}
