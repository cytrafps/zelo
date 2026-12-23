// Vitesse et limitation pendant le guidage (maquette en-route.html, #345). Sans dépendance, testé
// avec `npm test`.

/** Limitation à partir de `at` mètres depuis le départ (API, OpenStreetMap) ; 0 : inconnue. */
export type Limite = { at: number; kmh: number };

export type ReglagesVitesse = { limite: boolean; exces: boolean };
export const CLE_VITESSE = 'zelo.vitesse';
export const VITESSE: ReglagesVitesse = { limite: true, exces: true };

/** Sous cette vitesse (km/h), le GPS ne donne qu'un bruit : le compteur affiche 0. */
const ARRET_KMH = 3;
/** Sans nouvelle position depuis ce délai (tunnel, GPS perdu), la vitesse n'est plus sûre : « – ». */
export const VITESSE_PERIMEE_MS = 3000;

/**
 * Limitation au point `metres` du tracé de Valhalla, ou null si OpenStreetMap ne la donne pas :
 * Zelo n'en invente pas.
 */
export function limiteA(limites: readonly Limite[] | undefined, metres: number): number | null {
  if (!limites?.length) return null;
  let kmh = 0;
  for (const l of limites) {
    if (l.at > metres) break;
    kmh = l.kmh;
  }
  return kmh > 0 ? kmh : null;
}

/** Vitesse du GPS en km/h arrondis, 0 à l'arrêt, ou null si le téléphone ne la donne pas. */
export function kmh(metresParSeconde: number | null | undefined): number | null {
  if (metresParSeconde == null || metresParSeconde < 0) return null;
  const v = Math.round(metresParSeconde * 3.6);
  return v < ARRET_KMH ? 0 : v;
}

/**
 * Un seul son par dépassement : au premier passage au-dessus de la limite, puis plus rien tant que
 * la vitesse ne repasse pas à la limite ou en dessous. Un seul seuil, la limite elle-même.
 */
export function exces(arme: boolean, vitesse: number | null, limite: number | null): { sonner: boolean; arme: boolean } {
  if (vitesse === null || limite === null) return { sonner: false, arme };
  if (vitesse <= limite) return { sonner: false, arme: true };
  return { sonner: arme, arme: false };
}
