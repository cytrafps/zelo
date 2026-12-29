// « Toujours là ? » (maquette notifications) : une fois un signalement passé, Zelo demande s'il y
// est toujours. C'est ce qui garde la carte juste : une confirmation le prolonge, deux « Non » le
// retirent. Une seule question par signalement, jamais sur les siens, jamais près d'une manœuvre.

import { zonesOn } from './dangers.ts';
import { along, type Route } from './route.ts';

type ReportLike = { id: number; kind: string; lat: number; lon: number; zoneM?: number };

export type Passed = PointSurTrajet;

/** Signalé depuis une fiche, à l'arrêt : pas sur la chaussée, rien à demander en roulant. */
const OFF_ROAD = new Set(['place_liberee', 'borne_hs', 'borne_bloquee', 'station_sec']);

/** Écart au tracé (m) au-delà duquel le signalement est sur une autre route. */
const ON_ROUTE_M = 30;
/** Demander une fois le signalement dépassé de 50 m, pas après 2 km : on ne s'en souvient plus. */
export const AFTER_M = 50;
export const FORGET_M = 2000;
/** Aucune manœuvre à moins de 150 m : la question ne doit jamais la couvrir. */
export const CLEAR_M = 150;
/** Sans réponse, la carte disparaît et rien n'est envoyé. */
export const ASK_MS = 12_000;

export type PointSurTrajet = { id: number; kind: string; at: number; street?: string };

/** Signalements posés sur le tracé, hors zones de danger (une section, voir `zonesOn`), dans l'ordre de passage. */
export function pointsOn(route: Route, cum: readonly number[], reports: readonly ReportLike[]): PointSurTrajet[] {
  return along(route, cum, reports.filter((r) => r.kind !== 'zone_danger' && !OFF_ROAD.has(r.kind)), ON_ROUTE_M)
    .map(({ item, along: at, street }) => ({ id: item.id, kind: item.kind, at, street }))
    .sort((a, b) => a.at - b.at);
}

/** Signalements des autres sur le tracé, avec l'endroit où on les a passés (fin de section pour une zone). */
export function passedOn(route: Route, cum: readonly number[], reports: readonly ReportLike[], mine: ReadonlySet<number>): Passed[] {
  const theirs = reports.filter((r) => !mine.has(r.id));
  const points = pointsOn(route, cum, theirs);
  const zones = zonesOn(route, cum, theirs).map((z) => ({ id: z.id, kind: 'zone_danger', at: z.toM }));
  return [...points, ...zones].sort((a, b) => a.at - b.at);
}

/** Le signalement à demander maintenant, ou null. */
export function toAsk(passed: readonly Passed[], asked: ReadonlySet<number>, traveled: number, toNext: number): Passed | null {
  if (toNext < CLEAR_M) return null;
  return passed.find((p) => !asked.has(p.id) && traveled - p.at >= AFTER_M && traveled - p.at <= FORGET_M) ?? null;
}
