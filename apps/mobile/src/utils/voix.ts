// La voix du guidage (maquette en-route.html V4, #345) : quatre niveaux, et un appui long qui la
// coupe ou la rend. Sans dépendance, testé avec `npm test`.
import type { Voice } from './route.ts';

export type Niveau = 'complete' | 'reduite' | 'alertes' | 'coupee';
/** `avant` : le niveau à rendre après « Coupée ». */
export type Voix = { niveau: Niveau; avant: Exclude<Niveau, 'coupee'> };

export const CLE_VOIX = 'zelo.voix.niveau';
/** Réglage des versions d'avant : la voix, oui ou non. */
export const CLE_VOIX_ANCIENNE = 'zelo.voix';
export const voixInitiale = (allumee: boolean): Voix => ({ niveau: allumee ? 'complete' : 'coupee', avant: 'complete' });

export const NIVEAUX: { niveau: Niveau; titre: string; sous: string }[] = [
  { niveau: 'complete', titre: 'Complète', sous: 'À l’avance, puis juste avant de tourner' },
  { niveau: 'reduite', titre: 'Réduite', sous: 'Juste avant de tourner' },
  { niveau: 'alertes', titre: 'Alertes seulement', sous: 'Accidents et secours sur la route' },
  { niveau: 'coupee', titre: 'Coupée', sous: 'Tout reste à l’écran' },
];
export const titreVoix = (n: Niveau) => NIVEAUX.find((x) => x.niveau === n)!.titre;

export const choisir = (v: Voix, niveau: Niveau): Voix => ({ niveau, avant: niveau === 'coupee' ? (v.niveau === 'coupee' ? v.avant : v.niveau) : niveau });
/** Coupe la voix, ou rend le niveau d'avant. */
export const basculer = (v: Voix): Voix => choisir(v, v.niveau === 'coupee' ? v.avant : 'coupee');

/**
 * Faut-il dire cette consigne ? `next` : son rang plus un (voir `voiceDue`). Valhalla donne la plus
 * lointaine d'abord : la dernière est celle d'avant de tourner, la seule que « Réduite » garde.
 */
export function consigneDite(niveau: Niveau, voice: readonly Voice[] | undefined, next: number) {
  return niveau === 'complete' || (niveau === 'reduite' && next === (voice?.length ?? 0));
}
