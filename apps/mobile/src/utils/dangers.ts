// Dangers sur le trajet, pendant le guidage (#223, #209) :
// - un accident ou un véhicule arrêté publié par la DIR (Bison Futé, `GET /v1/road-events`),
//   annoncé aux distances de l'arrêté du 24 mars 2026 (`annonces.ts`) ;
// - un tronçon de brouillard, de neige, de verglas ou de pluie forte (`POST /v1/route/conditions`),
//   annoncé 3 km avant sur route, 300 m en ville, sans son : aucune action n'est exigée.
// Rien n'est inventé : sans réponse de l'API, aucune alerte.

import { SEUILS, type RoadKind } from './annonces.ts';
import { along, type Route } from './route.ts';

export type RoadEvent = {
  id: string;
  kind: string;
  road: string;
  /** Un point, ou début et fin du tronçon, [lon, lat]. */
  line: [number, number][];
};

export type WeatherSegment = { hazard: 'brouillard' | 'neige' | 'verglas' | 'pluie forte'; fromM: number; toM: number };

export type Incident = { id: string; kind: 'accident' | 'vehicule_arrete'; at: number };

/** Événements de la DIR annoncés comme une zone d'intervention. */
const INCIDENTS = new Set(['accident', 'vehicule_arrete']);

/** Écart au tracé (m) au-delà duquel l'événement est sur une autre route (ou l'autre chaussée). */
const ON_ROUTE_M = 30;

/** Première annonce d'un tronçon de météo dangereuse, avant d'y entrer (décision du 13/12). */
export const WEATHER_AHEAD_M: Record<RoadKind, number> = { autoroute: 3000, horsAgglo: 3000, agglo: 300 };

/** Accidents et véhicules arrêtés sur le tracé, avec leur distance depuis le départ, dans l'ordre de passage. */
export function incidentsOn(route: Route, cum: readonly number[], events: readonly RoadEvent[]): Incident[] {
  const points = events
    .filter((e) => INCIDENTS.has(e.kind) && e.line.length > 0)
    .map((e) => ({ e, lat: e.line[0][1], lon: e.line[0][0] }));
  return along(route, cum, points, ON_ROUTE_M)
    .map(({ item, along: at }) => ({ id: item.e.id, kind: item.e.kind as Incident['kind'], at }))
    .sort((a, b) => a.at - b.at);
}

/** Premier accident encore devant la voiture, à `traveled` mètres du départ ; null s'il n'y en a pas. */
export function nextIncident(incidents: readonly Incident[], traveled: number) {
  return incidents.find((i) => i.at > traveled) ?? null;
}

/**
 * Classe de la route sous la voiture pour les seuils de l'arrêté. Sans donnée d'agglomération,
 * hors autoroute vaut « hors agglomération » : les annonces arrivent plus tôt qu'en ville, jamais plus tard.
 */
export function roadKindOf(street: string | undefined): RoadKind {
  return street && /^(A ?\d|Autoroute\b)/i.test(street.trim()) ? 'autoroute' : 'horsAgglo';
}

export type WeatherAlert =
  | { phase: 'avant'; hazard: WeatherSegment['hazard']; dans: number; sur: number }
  | { phase: 'dedans'; hazard: WeatherSegment['hazard']; reste: number; fait: number };

/** Le tronçon de météo dangereuse à afficher, à `traveled` mètres du départ ; null : rien. */
export function weatherAlert(segments: readonly WeatherSegment[], traveled: number, road: RoadKind): WeatherAlert | null {
  for (const s of [...segments].sort((a, b) => a.fromM - b.fromM)) {
    if (traveled >= s.toM) continue;
    const sur = s.toM - s.fromM;
    if (traveled >= s.fromM) return { phase: 'dedans', hazard: s.hazard, reste: s.toM - traveled, fait: sur > 0 ? (traveled - s.fromM) / sur : 1 };
    const dans = s.fromM - traveled;
    return dans <= WEATHER_AHEAD_M[road] ? { phase: 'avant', hazard: s.hazard, dans, sur } : null;
  }
  return null;
}

/** Plus grand seuil d'annonce d'un accident, toutes routes confondues : au-delà, rien à faire. */
export const INCIDENT_RANGE_M = Math.max(...Object.values(SEUILS).map((s) => s[0]));
