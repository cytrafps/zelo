// Moteur du guidage, sans écran (ADR 0037) : une position entre, ce qu'il faut montrer et dire sort.
// Sans dépendance à React ni au natif : le téléphone et la voiture peuvent lire le même. Testé avec `npm test`.
import { consigne, enToutesLettres, suivante } from './consigne.ts';
import { distance, type Fix } from './geo.ts';
import { arrival, cumulative, deviation, progress, segmentBearing, voiceDue, type Progress, type Route } from './route.ts';
import { kmh, limiteA } from './vitesse.ts';

/** Au départ, le tracé peut commencer par un demi-tour : le contresens ne compte qu'ensuite (m parcourus). */
const CONTRESENS_APRES_M = 100;
/** Au-delà de cet écart (m), la flèche montre la vraie position : la voiture a quitté le trajet. */
const COLLE_M = 40;
/** « Puis » : la manœuvre d'après est annoncée si elle suit d'aussi près (m). */
const PUIS_M = 260;

export type Suivi = {
  route: Route;
  cum: readonly number[];
  p: Progress | null;
  /** Hors du trajet depuis (ms), ou null. */
  hors: number | null;
  /** Annonces déjà traitées pour la manœuvre `etape`. */
  voix: { etape: number; faites: number };
};

/** Ce qu'un écran affiche. Distances en mètres. */
export type Vue = {
  /** Type de manœuvre de Valhalla. */
  type: number;
  /** Numéro de la sortie du rond-point. */
  sortie: number | null;
  texte: string;
  dans: number;
  puis: { type: number; sortie: number | null; texte: string } | null;
  reste: number;
  /** Secondes jusqu'à l'arrivée. */
  duree: number;
  vitesse: number | null;
  limite: number | null;
  /** Position (ramenée sur le tracé quand la voiture y est) et cap (°). */
  lat: number;
  lon: number;
  cap: number;
};

export const suivre = (route: Route): Suivi => ({ route, cum: cumulative(route.coordinates), p: null, hors: null, voix: { etape: -1, faites: 0 } });

/** Avance d'une position. `dire` : la phrase à prononcer maintenant ; `recalculer` : le trajet est quitté. */
export function avancer(s: Suivi, fix: Fix, maintenant: number): { suivi: Suivi; vue: Vue; dire?: string; recalculer: boolean; arrive: boolean } {
  const { route, cum } = s;
  const p = progress(route, cum, fix, s.p?.segment);
  const total = cum.at(-1) ?? 0;
  const parcouru = total - p.remaining;
  const [lonFin, latFin] = route.coordinates.at(-1) ?? [fix.lon, fix.lat];
  const ou = arrival('drive', p.remaining, distance(fix, { lat: latFin, lon: lonFin }), fix.accuracy);

  const annonce = voiceDue(route.steps[p.next]?.voice, p.toNext, s.voix.etape === p.next ? s.voix.faites : 0);
  const cap = segmentBearing(route.coordinates, p.segment);
  const d = deviation(s.hors, p.offRoute, fix, parcouru > CONTRESENS_APRES_M ? cap : null, maintenant);

  const ici = consigne(route.steps, p.next);
  const apres = suivante(route.steps, p.next);
  // La position ramenée sur le tracé : la flèche ne quitte pas la route quand le GPS tremble.
  const colle = p.offRoute <= COLLE_M;
  const a = route.coordinates[p.segment];
  const b = route.coordinates[p.segment + 1] ?? a;
  const t = (parcouru - cum[p.segment]) / (cum[p.segment + 1] - cum[p.segment] || 1);
  return {
    suivi: { route, cum, p, hors: d.since, voix: annonce ? { etape: p.next, faites: annonce.next } : s.voix },
    vue: {
      type: ici?.step.type ?? 0,
      sortie: ici?.sortie ?? null,
      texte: ici ? enToutesLettres(ici) : '',
      dans: p.toNext,
      puis: apres && apres.distance < PUIS_M ? { type: apres.consigne.step.type, sortie: apres.consigne.sortie ?? null, texte: enToutesLettres(apres.consigne) } : null,
      reste: p.remaining,
      duree: p.remainingTime,
      vitesse: kmh(fix.speed),
      // Les distances de l'API (Valhalla) et du tracé local diffèrent de quelques mètres par kilomètre.
      limite: limiteA(route.limits, total > 0 ? (parcouru * route.distance) / total : 0),
      lat: colle ? a[1] + (b[1] - a[1]) * t : fix.lat,
      lon: colle ? a[0] + (b[0] - a[0]) * t : fix.lon,
      cap: (colle ? cap : fix.heading) ?? cap ?? 0,
    },
    dire: annonce?.text || undefined,
    // Près du bout, hors du réseau routier (allées d'un parking), un recalcul échouerait ou tournerait en rond.
    recalculer: d.reroute && ou === 'en-route',
    arrive: ou === 'arrived',
  };
}
