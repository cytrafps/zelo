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
/**
 * Alertes du guidage qui se coupent (Réglages › Guidage, maquette guidage-reglages.html V2). Les
 * accidents et les secours n'en font pas partie : l'arrêté du 24 mars 2026 les rend prioritaires.
 */
/** `signalements` manque dans un réglage enregistré avant décembre 2026 : absent vaut allumé. */
export type Alertes = { signalements?: boolean; zones: boolean; meteo: boolean; question: boolean };
export const CLE_ALERTES = 'zelo.alertes';
export const ALERTES: Alertes = { signalements: true, zones: true, meteo: true, question: true };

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

/** Section de zone de danger sur le tracé (ADR 0027), en mètres depuis le départ. `id` négatif : liste publique, sans signalement. */
export type DangerZone = { id: number; fromM: number; toM: number };

/**
 * Le point montré d'une zone est déjà tiré au hasard le long du cap par l'API : il tombe sur la route,
 * à l'erreur du GPS près. Plus loin, la zone est sur une autre route.
 */
const ZONE_ON_ROUTE_M = 60;

/** Zones de danger sur le tracé : la section de `zoneM` centrée sur le point montré. */
export function zonesOn(
  route: Route,
  cum: readonly number[],
  reports: readonly { id: number; kind: string; lat: number; lon: number; zoneM?: number }[],
): DangerZone[] {
  const length = cum.at(-1) ?? 0;
  return along(route, cum, reports.filter((r) => r.kind === 'zone_danger' && r.zoneM), ZONE_ON_ROUTE_M)
    .map(({ item, along: at }) => ({ id: item.id, fromM: Math.max(0, at - item.zoneM! / 2), toM: Math.min(length, at + item.zoneM! / 2) }))
    .sort((a, b) => a.fromM - b.fromM);
}

/**
 * Toutes les zones du tracé : celles des conducteurs et celles de la liste publique, que l'API envoie avec
 * l'itinéraire. Deux sections qui se touchent n'en font qu'une : une seule annonce, une seule entrée.
 */
export function zonesDuTrajet(route: Route, cum: readonly number[], reports: Parameters<typeof zonesOn>[2]): DangerZone[] {
  const publiques = (route.dangers ?? []).map((d, i) => ({ id: -1 - i, fromM: d.fromM, toM: d.toM }));
  const out: DangerZone[] = [];
  for (const z of [...zonesOn(route, cum, reports), ...publiques].sort((a, b) => a.fromM - b.fromM)) {
    const avant = out.at(-1);
    if (avant && z.fromM <= avant.toM) avant.toM = Math.max(avant.toM, z.toM);
    else out.push({ ...z });
  }
  return out;
}

/** Distance à laquelle l'entrée d'une zone est annoncée : une trentaine de secondes à la vitesse de la route. */
export const ZONE_AHEAD_M: Record<RoadKind, number> = { autoroute: 1000, horsAgglo: 600, agglo: 300 };

export type ZoneAlert = { phase: 'avant'; id: number; dans: number } | { phase: 'dedans'; id: number; reste: number; fait: number };

/** La zone où l'on est, sinon celle dont l'entrée approche. Visuel seulement, sans voix (maquette notifications). */
export function zoneAlert(zones: readonly DangerZone[], traveled: number, road: RoadKind): ZoneAlert | null {
  const z = zones.find((s) => traveled < s.toM);
  if (!z) return null;
  if (traveled >= z.fromM) return { phase: 'dedans', id: z.id, reste: z.toM - traveled, fait: (traveled - z.fromM) / (z.toM - z.fromM) };
  const dans = z.fromM - traveled;
  return dans <= ZONE_AHEAD_M[road] ? { phase: 'avant', id: z.id, dans } : null;
}

/** Les coordonnées du tracé entre deux distances depuis le départ, pour dessiner une section. */
export function sliceRoute(coords: readonly [number, number][], cum: readonly number[], fromM: number, toM: number): [number, number][] {
  const at = (m: number): [number, number] => {
    const found = cum.findIndex((d) => d >= m);
    const i = found < 0 ? cum.length - 1 : Math.max(1, found);
    const [a, b] = [coords[i - 1], coords[i]];
    const t = cum[i] > cum[i - 1] ? (m - cum[i - 1]) / (cum[i] - cum[i - 1]) : 0;
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  };
  const inner = coords.filter((_, i) => cum[i] > fromM && cum[i] < toM);
  return [at(fromM), ...inner, at(toM)];
}
