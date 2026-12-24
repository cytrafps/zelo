// Péages du trajet, pendant le guidage : où ils sont sur le tracé, lequel annoncer, et quoi dire.

import type { RoadKind } from './annonces.ts';
import { euros } from './cost.ts';
import { ZONE_AHEAD_M } from './dangers.ts';
import { along, type Route, type TollStop } from './route.ts';

/** L'API donne la position d'un poste posé sur le tracé (15 m au plus) : la marge couvre la largeur du péage. */
const ON_ROUTE_M = 40;

export type Toll = TollStop & { at: number };

/** Les péages du trajet, avec leur distance depuis le départ. */
export const tollsOn = (route: Route, cum: readonly number[]): Toll[] =>
  along(route, cum, route.toll?.stops ?? [], ON_ROUTE_M)
    .map(({ item, along: at }) => ({ ...item, at }))
    .sort((a, b) => a.at - b.at);

/**
 * Le péage à annoncer dans le bandeau, à `traveled` mètres du départ : le prochain, s'il approche
 * (mêmes distances qu'une zone de danger) et s'il vient avant la prochaine manœuvre, à `toNext` mètres.
 */
export function nextToll(tolls: readonly Toll[], traveled: number, toNext: number, road: RoadKind) {
  const toll = tolls.find((t) => t.at > traveled);
  if (!toll) return null;
  const dans = toll.at - traveled;
  return dans <= ZONE_AHEAD_M[road] && dans < toNext ? { toll, dans } : null;
}

/** « 14,60 € », ou rien quand le prix à payer là n'est pas sûr. */
export const tollPrice = (t: TollStop) => (t.price ? `${euros.format(t.price)} €` : '');

/** « Péage, ticket à prendre », « Péage, 14,60 € », ou « Péage » seul quand on n'en sait pas plus. */
export const tollText = (t: TollStop) => ['Péage', t.kind === 'ticket' ? 'ticket à prendre' : tollPrice(t)].filter(Boolean).join(', ');
