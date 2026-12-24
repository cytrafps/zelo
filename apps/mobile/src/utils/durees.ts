// Durées en voiture vers les lieux de l'accueil : gardées 10 min. Sans dépendance, testé avec `npm test`.
import type { LatLon } from './geo.ts';

export type Duree = { secondes: number; metres: number };

const TTL_MS = 10 * 60_000;

/** Départ arrondi au centième de degré (environ 1 km) : rouler sans guidage ne relance pas tout tous les 100 m. */
export const cleDuree = (depuis: LatLon, vers: LatLon) =>
  [depuis.lat.toFixed(2), depuis.lon.toFixed(2), vers.lat.toFixed(4), vers.lon.toFixed(4)].join(',');

export class Durees {
  private vues = new Map<string, Duree & { at: number }>();

  lire(cle: string, now: number): Duree | null {
    const d = this.vues.get(cle);
    return d && now - d.at < TTL_MS ? d : null;
  }

  garder(cle: string, d: Duree, now: number) {
    for (const [k, v] of this.vues) if (now - v.at >= TTL_MS) this.vues.delete(k);
    this.vues.set(cle, { ...d, at: now });
  }
}
