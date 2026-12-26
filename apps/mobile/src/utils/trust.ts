// Moteur de confiance des bornes (ADR 0022) côté app : badge, phrase d'état, preuves (#161).
// Seuils écrits dans docs/produit/jury/borne.md.
import { formatAgo } from './format.ts';

export type TrustState = 'libre' | 'occupee' | 'en_panne' | 'incertain';

export type Trust = {
  pFree: number;
  pWorks: number;
  state: TrustState;
  /** Preuves qui comptent encore, statut officiel compris. */
  evidence: number;
  lastSeenAt: string | null;
  /** Preuves terrain seules (conducteurs, caméra) ; absentes d'une ancienne API. */
  checks?: number;
  lastCheckAt?: string | null;
};

/** ok : vérifiée ; doute : douteuse ; inc : inconnue ; null : statut de l'opérateur seul. */
export type Badge = 'ok' | 'doute' | 'inc';

export const VERIFIED_P = 0.8;
export const VERIFIED_AGE_MS = 30 * 60_000;

/** Probabilité de l'état décidé : libre, prise, ou en panne. */
const confidence = (t: Trust) => (t.state === 'libre' ? t.pFree : t.state === 'en_panne' ? 1 - t.pWorks : 1 - t.pFree);

export function badge(t: Trust | undefined, now = Date.now()): Badge | null {
  if (!t || t.evidence === 0) return 'inc';
  const checks = t.checks ?? 0;
  // Incertain malgré des preuves terrain : elles contredisent l'opérateur, ou se contredisent.
  if (t.state === 'incertain') return checks > 0 ? 'doute' : null;
  const fresh = !!t.lastCheckAt && now - Date.parse(t.lastCheckAt) <= VERIFIED_AGE_MS;
  return checks > 0 && fresh && confidence(t) >= VERIFIED_P ? 'ok' : null;
}

export const BADGE_LABEL: Record<Badge, string> = { ok: 'Vérifiée', doute: 'Douteuse', inc: 'Inconnue' };

/** Le mot en tête de fiche. */
export function headline(t: Trust | undefined, b: Badge | null): string {
  if (b === 'inc' || !t) return 'État inconnu';
  switch (t.state) {
    case 'libre':
      return 'Libre';
    case 'occupee':
      return 'Occupée';
    case 'en_panne':
      return 'En panne';
    default:
      return b === 'doute' ? (t.pWorks < 0.5 ? 'Peut-être en panne' : 'Peut-être occupée') : 'État incertain';
  }
}

/** « Vue il y a 6 min, 3 confirmations » : l'état est déjà dans le titre, pas de pourcentage (#364). */
export function proofLine(t: Trust | undefined, now = Date.now()): string {
  if (!t || t.evidence === 0) return 'Aucune information depuis plus de 24 h, ni de l’opérateur, ni d’un conducteur.';
  const parts: string[] = [];
  if (t.lastSeenAt) parts.push(`Vue ${formatAgo(t.lastSeenAt, now)}`);
  const n = t.checks ?? 0;
  if (n > 0) parts.push(`${n} confirmation${n > 1 ? 's' : ''}`);
  const ligne = parts.join(', ') || 'Selon l’opérateur';
  return ligne.charAt(0).toUpperCase() + ligne.slice(1);
}

/**
 * Preuves terrain à partir desquelles le taux de justesse décrit vraiment l'opérateur : en dessous,
 * il reste surtout la moyenne européenne (a priori de 20 preuves, ADR 0022), on ne l'affiche pas.
 */
export const RELIABILITY_MIN_CHECKS = 20;

/** Un mot plutôt qu'un taux (#364) : « Informations fiables », « souvent justes », « souvent fausses ». */
export const reliabilityLine = (r: number) => (r >= 0.9 ? 'Informations fiables' : r >= 0.7 ? 'Informations souvent justes' : 'Informations souvent fausses');

/**
 * Points libres affichés sur le repère : ceux de l'opérateur, sauf quand des preuves terrain
 * disent le contraire (douteuse, prise ou en panne) : 0, comme la fiche.
 */
export function freeShown(available: number | null, t: Trust | undefined, b: Badge | null): number | null {
  if (available === null || !t) return available;
  if (b === 'doute' || ((t.checks ?? 0) > 0 && (t.state === 'occupee' || t.state === 'en_panne'))) return 0;
  return available;
}

export const POINT_STATE: Record<TrustState, string> = { libre: 'Libre', occupee: 'Occupé', en_panne: 'En panne', incertain: 'Incertain' };

/**
 * Point auquel rattacher « elle marche ? » : personne ne connaît le numéro de sa prise, on prend
 * celui que Zelo donne le plus sûrement libre, celui où le conducteur s'est sans doute branché.
 */
export function pointToConfirm<P extends { id: string; trust: Trust }>(points: readonly P[]): P | null {
  return points.reduce<P | null>((best, p) => (!best || p.trust.pFree > best.trust.pFree ? p : best), null);
}
