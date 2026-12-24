// Quand partir : heure de départ, rappel et trajet qui se répète (maquette partir.html V2, ticket #344).
// Sans dépendance, testé avec `npm test`.

import { distance, type LatLon } from './geo.ts';
import { cumulative, snap } from './route.ts';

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

/** Les trajets passés vers `dest` (à MEME_LIEU_M près) dans les REPETE_JOURS derniers jours. */
const memes = (history: readonly Trajet[], dest: LatLon, now: number) => {
  const depuis = now - REPETE_JOURS * 86_400_000;
  return history.filter((t) => t.at >= depuis && t.at < now && distance(t.place, dest) <= MEME_LIEU_M);
};

/** Le trajet vers `dest` se répète : c'est au moins le REPETE-ième vers le même lieu en REPETE_JOURS jours. */
export const repeated = (history: readonly Trajet[], dest: LatLon, now: number) => memes(history, dest, now).length + 1 >= REPETE;

const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];

/** « chaque lundi » si tous ces trajets, celui-ci compris, tombent le même jour ; sinon « souvent ». */
export function habitude(history: readonly Trajet[], dest: LatLon, now: number) {
  const jour = new Date(now).getDay();
  return memes(history, dest, now).every((t) => new Date(t.at).getDay() === jour) ? `chaque ${JOURS[jour]}` : 'souvent';
}

/** Un lieu de rendez-vous qui peut être une adresse : pas un lien de visio ni un numéro. */
export const adresseUtile = (lieu: string | null | undefined): lieu is string =>
  !!lieu && /\p{L}{3}/u.test(lieu) && !/https?:|www\.|teams|zoom|meet\.|visio|webex|t[ée]l[ée]phone/i.test(lieu);

/** Agendas choisis un par un (identifiants du téléphone). */
export const CLE_AGENDAS = 'zelo.partir.agendas';
/** Demande d'accès à l'agenda : à proposer (lieu et habitude), refusée, ou faite. */
export const CLE_DEMANDE = 'zelo.partir.demande';
export type Demande = { nom: string; habitude: string } | 'non' | 'oui' | null;

/** Les trajets lancés, sur ce téléphone seulement : de quoi reconnaître un trajet qui se répète. */
export const CLE_TRAJETS = 'zelo.trajets';
const MAX_TRAJETS = 60;

/** Ajoute un trajet lancé et oublie ceux de plus de REPETE_JOURS jours. */
export function pushTrajet(history: readonly Trajet[], t: Trajet) {
  const depuis = t.at - REPETE_JOURS * 86_400_000;
  return [...history.filter((h) => h.at >= depuis), t].slice(-MAX_TRAJETS);
}

/** Réglages › Quand partir : le rappel, combien de minutes avant le départ, et l'avance. */
export type ReglagesPartir = { rappel: boolean; avant: number; avance: number; plusTot?: boolean };
export const CLE_REGLAGES = 'zelo.partir.reglages';
export const REGLAGES_PARTIR: ReglagesPartir = { rappel: true, avant: RAPPEL_MIN, avance: AVANCE_MIN, plusTot: true };

/** Rendez-vous écartés par « Pas aujourd'hui » : `rdvKey`, oubliés une fois passés. */
export const CLE_ECARTES = 'zelo.partir.ecartes';
export const rdvKey = (r: { id: string; start: number }) => `${r.id}@${r.start}`;
export const ecarter = (ecartes: readonly string[], cle: string, now: number) => [
  ...ecartes.filter((k) => k !== cle && Number(k.slice(k.lastIndexOf('@') + 1)) > now),
  cle,
];

/** Le trajet prévu, gardé pour le recalcul en tâche de fond : tout ce qu'il faut pour redemander l'itinéraire. */
export type Prevu = {
  rdv: string;
  agenda: string;
  nom: string;
  place: LatLon;
  from: LatLon;
  stop: LatLon;
  vehicle: 'car' | 'moto' | 'bike';
  avoid: string[];
  start: number;
  walk: number;
  depart: number;
  door: number;
  /** Tracé prévu [lon, lat], allégé : de quoi reconnaître une fermeture qui le coupe. */
  coords: [number, number][];
};
export const CLE_PREVU = 'zelo.partir.prevu';

/** Garde un point tous les `pasM` mètres au moins (le dernier toujours) : un tracé de 20 km tient en ~400 points. */
export function alleger(coords: readonly [number, number][], pasM = 50): [number, number][] {
  if (coords.length < 3) return [...coords];
  const out: [number, number][] = [coords[0]];
  const pt = (c: [number, number]) => ({ lat: c[1], lon: c[0] });
  for (let i = 1; i < coords.length - 1; i++) if (distance(pt(out[out.length - 1]), pt(coords[i])) >= pasM) out.push(coords[i]);
  out.push(coords[coords.length - 1]);
  return out;
}

/** Fermeture publiée dans DiaLog (`/v1/closures`). */
export type Fermeture = { name: string; active: boolean; periodic: boolean; from: string | null; to: string | null; lines: [number, number][][] };
/** Écart au tracé sous lequel une fermeture ou un signalement le coupe. */
const SUR_TRAJET_M = 30;

/** Elle s'applique à `at` : en ce moment si elle n'a lieu qu'à certains créneaux, sinon selon ses dates. */
const enVigueur = (f: Fermeture, at: number) =>
  f.periodic ? f.active : (!f.from || Date.parse(f.from) <= at) && (!f.to || Date.parse(f.to) > at);

/**
 * La raison d'un départ plus tôt : une rue fermée (DiaLog, ou signalée et pas plus infirmée que
 * confirmée) sur le tracé prévu, à l'heure du départ. null : rien de connu, Zelo ne prévient pas.
 */
export function fermetureSurTrajet(
  coords: readonly [number, number][],
  fermetures: readonly Fermeture[],
  signalements: readonly { kind: string; lat: number; lon: number; confirmations: number; denials: number }[],
  at: number,
) {
  if (coords.length < 2) return null;
  const cum = cumulative(coords);
  const coupe = (p: LatLon) => snap(coords, cum, p).offRoute <= SUR_TRAJET_M;
  // Dans les deux sens : un point de la rue près du tracé, ou un point du tracé près de la rue (qui le croise).
  const croise = (l: [number, number][]) => {
    if (l.some(([lon, lat]) => coupe({ lat, lon }))) return true;
    if (l.length < 2) return false;
    const cl = cumulative(l);
    return coords.some(([lon, lat]) => snap(l, cl, { lat, lon }).offRoute <= SUR_TRAJET_M);
  };
  for (const f of fermetures) if (enVigueur(f, at) && f.lines.some(croise)) return `${f.name} : route fermée`;
  const s = signalements.find((r) => r.kind === 'route_fermee' && r.confirmations >= r.denials && coupe(r));
  return s ? 'Route fermée signalée sur ton trajet' : null;
}

type LieuPrevu = { id: string; label: string; name: string; detail: string; lat: number; lon: number };
/** « Prévoir un trajet » : un lieu et l'heure à la porte, sans passer par l'agenda. `depuis` : départ choisi, sinon la position. */
export type TrajetPrevu = { id: string; place: LieuPrevu; depuis?: LieuPrevu; porte: number };
export const CLE_PREVUS = 'zelo.partir.prevus';
/** Les trajets prévus deviennent des rendez-vous : l'heure à la porte plus l'avance. */
export const PREVU = 'prevu:';

/** Garde les trajets à venir ; le plus proche d'abord. */
export const prevusAVenir = (prevus: readonly TrajetPrevu[], now: number) =>
  prevus.filter((p) => p.porte > now).sort((a, b) => a.porte - b.porte);

const JOUR_COURT = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
const minuit = (t: number) => new Date(t).setHours(0, 0, 0, 0);

/** « aujourd'hui », « demain », puis « mer. 17 » : le jour de `t` vu depuis `now`, en heure locale. */
export function jour(t: number, now: number) {
  const n = Math.round((minuit(t) - minuit(now)) / 86_400_000);
  if (n === 0) return "aujourd'hui";
  if (n === 1) return 'demain';
  const d = new Date(t);
  return `${JOUR_COURT[d.getDay()]} ${d.getDate()}`;
}

/** Les quarts d'heure de 6 h à 23 h 45, en minutes depuis minuit. */
export const QUARTS = Array.from({ length: 72 }, (_, i) => 360 + i * 15);
/** Le premier quart d'heure qui laisse au moins `marge` minutes : aujourd'hui (j = 0), sinon demain matin. */
export function quartSuivant(now: number, marge = 60) {
  const d = new Date(now);
  const m = Math.ceil((d.getHours() * 60 + d.getMinutes() + marge) / 15) * 15;
  if (m <= QUARTS[QUARTS.length - 1]) return { j: 0, m: Math.max(m, QUARTS[0]) };
  return { j: 1, m: Math.max(m - 1440, QUARTS[0]) };
}
