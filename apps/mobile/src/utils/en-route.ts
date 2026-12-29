// Le trajet en cours (maquette en-route.html V4, #345) : ce qui attend sur la route, dans l'ordre, et
// l'alerte d'un signalement qui approche. Sans dépendance, testé avec `npm test`.
import type { RoadKind } from './annonces.ts';
import { ZONE_AHEAD_M, type DangerZone, type Incident, type WeatherSegment } from './dangers.ts';
import type { PointSurTrajet } from './toujours-la.ts';

/** Au plus cinq : au-delà, une liste ne se lit plus en roulant. */
const MAX = 5;

type Nature =
  | { nature: 'signalement'; kind: string; street?: string }
  | { nature: 'incident'; kind: Incident['kind'] }
  | { nature: 'zone' }
  | { nature: 'meteo'; hazard: WeatherSegment['hazard'] };

/** `dans` : mètres jusqu'à l'événement, 0 si l'on y est ; `sur` : ce qu'il en reste, pour une section. */
export type Etape = Nature & { cle: string; dans: number; sur?: number };

/** Les événements encore devant, du plus proche au plus loin. */
export function etapes(
  o: { signalements: readonly PointSurTrajet[]; incidents: readonly Incident[]; zones: readonly DangerZone[]; meteo: readonly WeatherSegment[] },
  traveled: number,
  max = MAX,
): Etape[] {
  const point = (at: number) => ({ dans: at - traveled });
  const section = (s: { fromM: number; toM: number }) => ({ dans: Math.max(0, s.fromM - traveled), sur: s.toM - Math.max(s.fromM, traveled) });
  const devant = (m: number) => m > traveled;
  return [
    ...o.signalements.filter((s) => devant(s.at)).map((s): Etape => ({ nature: 'signalement', cle: `s${s.id}`, kind: s.kind, street: s.street, ...point(s.at) })),
    ...o.incidents.filter((i) => devant(i.at)).map((i): Etape => ({ nature: 'incident', cle: `i${i.id}`, kind: i.kind, ...point(i.at) })),
    ...o.zones.filter((z) => devant(z.toM)).map((z): Etape => ({ nature: 'zone', cle: `z${z.id}`, ...section(z) })),
    ...o.meteo.filter((m) => devant(m.toM)).map((m): Etape => ({ nature: 'meteo', cle: `m${m.hazard}${m.fromM}`, hazard: m.hazard, ...section(m) })),
  ]
    .sort((a, b) => a.dans - b.dans)
    .slice(0, max);
}

/** Part du chemin déjà faite entre la première annonce et l'événement : la barre se remplit à l'approche. */
export const approche = (dans: number, annonce: number) => Math.min(1, Math.max(0, 1 - dans / annonce));

/** Le signalement qui approche, à la même distance qu'une zone de danger ; null : rien. Sans voix. */
export function signalementDevant(points: readonly PointSurTrajet[], traveled: number, road: RoadKind) {
  const s = points.find((x) => x.at > traveled);
  if (!s || s.at - traveled > ZONE_AHEAD_M[road]) return null;
  return { ...s, dans: s.at - traveled, fait: approche(s.at - traveled, ZONE_AHEAD_M[road]) };
}

/** L'API refuse une zone de plus d'un degré de côté : le tracé est couvert par morceaux, avec cette marge (~200 m). */
const COTE_MAX = 0.95;
const MARGE = 0.002;

/** Les zones [ouest, sud, est, nord] à demander pour couvrir tout le tracé. */
export function morceaux(coords: readonly [number, number][]): [number, number, number, number][] {
  const out: [number, number, number, number][] = [];
  let b: [number, number, number, number] | null = null;
  for (const [lon, lat] of coords) {
    const n: [number, number, number, number] = b ? [Math.min(b[0], lon), Math.min(b[1], lat), Math.max(b[2], lon), Math.max(b[3], lat)] : [lon, lat, lon, lat];
    if (b && (n[2] - n[0] > COTE_MAX || n[3] - n[1] > COTE_MAX)) {
      out.push(b);
      b = [lon, lat, lon, lat];
    } else b = n;
  }
  if (b) out.push(b);
  return out.map(([w, s, e, n]) => [w - MARGE, s - MARGE, e + MARGE, n + MARGE]);
}
