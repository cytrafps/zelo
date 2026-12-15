// Quand partir : heure de départ, rappel et trajet qui se répète (maquette partir.html V2, ticket #344).
// Sans dépendance, testé avec `npm test`.

import { distance, type LatLon } from './geo.ts';

/** Minutes d'avance sur l'heure du rendez-vous : l'heure « à la porte ». Réglable. */
export const AVANCE_MIN = 3;
/** Le rappel arrive autant de minutes avant le départ. Réglable. */
export const RAPPEL_MIN = 10;
/** « Partir plus tôt » seulement si le départ avance d'au moins autant de minutes. */
export const PLUS_TOT_MIN = 5;
/** Pas de rappel pour un trajet plus court (secondes, conduite et marche). */
export const TRAJET_MIN_S = 5 * 60;
/** À moins de cette distance de l'adresse, on y est déjà : rien à proposer. */
export const SUR_PLACE_M = 300;
/** Un rendez-vous plus lointain que ces heures attend : la durée du trajet changera d'ici là. */
export const HORIZON_H = 12;
/** Même destination à moins de ces mètres : c'est le même trajet. */
export const MEME_LIEU_M = 200;
/** La demande d'agenda arrive au 3e trajet vers le même lieu en 14 jours. */
export const REPETE = 3;
export const REPETE_JOURS = 14;

const MIN = 60_000;
const floorMin = (t: number) => Math.floor(t / MIN) * MIN;

/** Heure à la porte : celle du rendez-vous moins l'avance. */
export const atDoor = (start: number, avanceMin = AVANCE_MIN) => start - avanceMin * MIN;

/** Heure de départ, à la minute inférieure : la porte moins la conduite et la marche (en secondes). */
export const departAt = (start: number, driveS: number, walkS: number, avanceMin = AVANCE_MIN) =>
  floorMin(atDoor(start, avanceMin) - (driveS + walkS) * 1000);

/** Heure du rappel : avant le départ, jamais dans le passé (null s'il est déjà trop tard pour prévenir). */
export function remindAt(depart: number, now: number, beforeMin = RAPPEL_MIN) {
  const t = depart - beforeMin * MIN;
  return t > now ? t : null;
}

export type Rdv = { start: number; place: LatLon | null };

/** Un rendez-vous de l'agenda peut donner une suggestion : une adresse, à venir dans l'horizon, et pas déjà sur place. */
export function candidate(rdv: Rdv, here: LatLon | null, now: number, horizonH = HORIZON_H) {
  if (!rdv.place || rdv.start <= now || rdv.start - now > horizonH * 3_600_000) return false;
  return !here || distance(here, rdv.place) > SUR_PLACE_M;
}

/** Le prochain rendez-vous à suggérer, par heure de début. */
export const nextRdv = <T extends Rdv>(rdvs: readonly T[], here: LatLon | null, now: number) =>
  rdvs.filter((r) => candidate(r, here, now)).sort((a, b) => a.start - b.start)[0] ?? null;

/** Un trajet assez long pour mériter un rappel. */
export const worthReminding = (driveS: number, walkS: number) => driveS + walkS >= TRAJET_MIN_S;

/**
 * « Partir plus tôt » : de combien de minutes le départ avance, si une raison connue le justifie
 * (route fermée, alerte météo) et que l'écart compte. Sans raison, rien : Zelo n'a pas de trafic en
 * direct autour de Reims (ADR 0019) et ne prévient pas pour un écart qu'il ne sait pas expliquer.
 */
export function earlier(prev: number, next: number, raison: string | null) {
  const m = Math.round((prev - next) / MIN);
  return raison && m >= PLUS_TOT_MIN ? m : null;
}

export type Trajet = { at: number; place: LatLon };

/** Le trajet vers `dest` se répète : c'est au moins le REPETE-ième vers le même lieu en REPETE_JOURS jours. */
export function repeated(history: readonly Trajet[], dest: LatLon, now: number) {
  const depuis = now - REPETE_JOURS * 86_400_000;
  const n = history.filter((t) => t.at >= depuis && t.at < now && distance(t.place, dest) <= MEME_LIEU_M).length;
  return n + 1 >= REPETE;
}

/** Les trajets lancés, sur ce téléphone seulement : de quoi reconnaître un trajet qui se répète. */
export const CLE_TRAJETS = 'zelo.trajets';
const MAX_TRAJETS = 60;

/** Ajoute un trajet lancé et oublie ceux de plus de REPETE_JOURS jours. */
export function pushTrajet(history: readonly Trajet[], t: Trajet) {
  const depuis = t.at - REPETE_JOURS * 86_400_000;
  return [...history.filter((h) => h.at >= depuis), t].slice(-MAX_TRAJETS);
}
