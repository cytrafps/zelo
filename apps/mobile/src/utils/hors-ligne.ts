// Carte hors ligne (#370, maquette hors-ligne.html V2, ADR 0039) : le carré gardé, sa taille et son nom.
// Sans dépendance, testé avec `npm test`.
import { distance, type LatLon } from './geo.ts';

/** [ouest, sud, est, nord] */
export type Bornes = [number, number, number, number];

/** Côtés possibles du carré, en km : le plus grand qui tient sous la limite. */
export const COTES = [50, 40, 30, 20, 15] as const;
export const ZOOM_MAX = 14;
/** Zoom dont on pèse les tuiles pour estimer tout le reste. */
export const ZOOM_PESEE = 12;
/** OpenFreeMap : 50 Mo au plus par téléchargement. L'estimation se trompe de 15 % au pire. */
export const LIMITE_MO = 43;
/** Les deux polices de la carte, sans les idéogrammes. */
const POLICES_MO = 4;

const KM_PAR_DEGRE = 111.32;

export function bornes(centre: LatLon, cote: number): Bornes {
  const dLat = cote / 2 / KM_PAR_DEGRE;
  const dLon = dLat / Math.cos((centre.lat * Math.PI) / 180);
  return [centre.lon - dLon, centre.lat - dLat, centre.lon + dLon, centre.lat + dLat];
}

export const contient = ([w, s, e, n]: Bornes, p: LatLon) => p.lon >= w && p.lon <= e && p.lat >= s && p.lat <= n;

/** Adresses (z/x/y) des tuiles qui couvrent la zone à ce zoom. */
export function tuiles([w, s, e, n]: Bornes, z: number): string[] {
  const cote = 2 ** z;
  const x = (lon: number) => Math.floor(((lon + 180) / 360) * cote);
  const y = (lat: number) => Math.floor(((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * cote);
  const out: string[] = [];
  for (let i = x(w); i <= x(e); i++) for (let j = y(n); j <= y(s); j++) out.push(`${z}/${i}/${j}`);
  return out;
}

/**
 * Taille du téléchargement, d'après le poids des tuiles de zoom 12. Plus la ville est dense, plus les
 * zooms suivants pèsent : 11 fois le zoom 12 à la campagne, 23 fois au centre de Paris. Calé le
 * 30/12/2026 sur 13 carrés mesurés (docs/produit/jury/hors-ligne.md).
 */
export function estimeMo(poids: readonly number[]): number {
  const total = poids.reduce((a, b) => a + b, 0);
  const moyenKo = total / 1000 / Math.max(1, poids.length);
  return (total / 1e6) * Math.min(23, 11 + 0.11 * moyenKo) + POLICES_MO;
}

/** Le plus grand carré sous la limite. `poids` : octets par tuile de zoom 12, pour le plus grand carré. */
export function plusGrandCarre(centre: LatLon, poids: ReadonlyMap<string, number>): { cote: number; mo: number } {
  let dernier = { cote: 0, mo: 0 };
  for (const cote of COTES) {
    const mo = estimeMo(tuiles(bornes(centre, cote), ZOOM_PESEE).map((t) => poids.get(t) ?? 0));
    dernier = { cote, mo: Math.round(mo) };
    if (mo <= LIMITE_MO) break;
  }
  return dernier;
}

/** Zoom de MapLibre (tuiles de 512) qui fait tenir `cote` km dans `points` de l'écran. */
export const zoomPour = (cote: number, lat: number, points: number) =>
  Math.log2((40_075.016686 * Math.cos((lat * Math.PI) / 180) * points) / (512 * cote));

export type Localite = LatLon & { nom: string; classe: string };
/** Une ville donne son nom à un carré dont elle n'est pas tout à fait le centre ; un village, non. */
const POIDS: Record<string, number> = { city: 6, town: 3, village: 1 };

export function nomDuCentre(localites: readonly Localite[], centre: LatLon): string | null {
  let mieux: { nom: string; score: number } | null = null;
  for (const l of localites) {
    const score = distance(centre, l) / (POIDS[l.classe] ?? 1);
    if (!mieux || score < mieux.score) mieux = { nom: l.nom, score };
  }
  return mieux?.nom ?? null;
}

/** Version du plan dans l'adresse des tuiles : elle change à chaque mise à jour d'OpenFreeMap. */
export const versionDe = (adresse: string) => /\/planet\/(\d{8}_\d{6}_[a-z]{2})\//.exec(adresse)?.[1] ?? null;

/** Coupure assez longue pour proposer de garder la carte : un tunnel ou un ascenseur ne compte pas. */
export const COUPURE_MS = 2 * 60_000;
export const coupureNotable = (depuis: number | null, retour: number) => depuis !== null && retour - depuis >= COUPURE_MS;
