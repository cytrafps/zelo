import * as Calendar from 'expo-calendar';
import { useEffect, useEffectEvent, useState } from 'react';

import { geocodeAddress, type Place } from '@/api/geocode';
import { getRoutes, type Avoid, type Vehicle } from '@/api/zelo';
import { useNow } from '@/hooks/use-now';
import { useStored } from '@/hooks/use-stored';
import { surveiller } from '@/partir/recalcul';
import { stopFor, type TripTarget } from '@/hooks/use-trip';
import { surPlace } from '@/utils/extremites';
import type { LatLon } from '@/utils/geo';
import {
  adresseUtile,
  atDoor,
  CLE_AGENDAS,
  alleger,
  CLE_ECARTES,
  CLE_PREVU,
  CLE_PREVUS,
  CLE_REGLAGES,
  departAt,
  HORIZON_H,
  nextRdv,
  PREVU,
  prevusAVenir,
  rdvKey,
  REGLAGES_PARTIR,
  worthReminding,
  type Prevu,
  type TrajetPrevu,
  type ReglagesPartir,
} from '@/utils/partir';
import { needsWalk, targetPoint } from '@/utils/targets';
import { CLE_PROFIL, type ProfilVehicule } from '@/utils/vehicules';

export type RdvAgenda = { id: string; start: number; place: Place; agenda: string; /** Départ choisi d'un trajet prévu ; sinon la position. */ depuis?: Place };
/** Heure de départ et heure à la porte (ms) pour le prochain rendez-vous. */
export type Suggestion = { rdv: RdvAgenda; depart: number; door: number; prevu: Prevu };

/** L'agenda est relu toutes les 5 min, le trajet recalculé toutes les 10 min. */
const RELIRE_MS = 5 * 60_000;
const RECALCUL_MS = 10 * 60_000;

// Une adresse n'est géocodée qu'une fois par lancement ; un échec réseau sera retenté.
const lieux = new Map<string, Promise<Place | null>>();
function lieu(adresse: string) {
  let p = lieux.get(adresse);
  if (!p) {
    p = geocodeAddress(adresse).catch(() => {
      lieux.delete(adresse);
      return null;
    });
    lieux.set(adresse, p);
  }
  return p;
}

/** Les rendez-vous avec adresse des agendas choisis, dans les HORIZON_H heures. Ni titre ni invités. */
async function rendezVous(ids: readonly string[], now: number): Promise<RdvAgenda[]> {
  if (ids.length === 0 || !(await Calendar.getCalendarPermissions()).granted) return [];
  const [agendas, events] = await Promise.all([
    Calendar.getCalendars(),
    Calendar.listEvents([...ids], new Date(now), new Date(now + HORIZON_H * 3_600_000)),
  ]);
  const noms = new Map(agendas.map((a) => [a.id, a.title]));
  const out = await Promise.all(
    events.map(async (e) => {
      if (e.allDay || !adresseUtile(e.location)) return null;
      const place = await lieu(e.location.trim());
      return place && { id: e.id, start: new Date(e.startDate).getTime(), place, agenda: noms.get(e.calendarId) ?? 'Agenda' };
    }),
  );
  return out.filter((r) => r !== null);
}

/**
 * « Quand partir » sur l'accueil (maquette partir.html, #344) : le prochain rendez-vous des agendas
 * choisis, et l'heure de départ pour être à la porte 3 min avant. Le trajet est celui que « Partir »
 * proposera : même arrêt par défaut, même véhicule, mêmes évitements.
 */
export function usePartir(here: LatLon | null, optionsFor: (p: Place) => Promise<TripTarget[]>) {
  const [ids] = useStored<string[]>(CLE_AGENDAS, []);
  const [vehicle] = useStored<Vehicle>('zelo.trajet.vehicule', 'car');
  const [avoid] = useStored<Avoid[]>('zelo.trajet.eviter', []);
  const [profil] = useStored<ProfilVehicule | null>(CLE_PROFIL, null);
  const [{ avance, plusTot = true }] = useStored<ReglagesPartir>(CLE_REGLAGES, REGLAGES_PARTIR);
  const [ecartes] = useStored<string[]>(CLE_ECARTES, []);
  const [prevus] = useStored<TrajetPrevu[]>(CLE_PREVUS, []);
  // Le trajet prévu, relu par la tâche de fond (src/partir/recalcul.ts).
  const [, setPrevu] = useStored<Prevu | null>(CLE_PREVU, null);
  const now = useNow(60_000);
  /** null : agenda pas encore lu. */
  const [rdvs, setRdvs] = useState<RdvAgenda[] | null>(null);
  const [suggestion, setSuggestion] = useState<Suggestion | null>(null);

  // Tâche de fond « Partir plus tôt » : inscrite tant qu'un agenda est lu et l'option allumée.
  const surveille = (ids.length > 0 || prevus.length > 0) && plusTot;
  useEffect(() => {
    surveiller(surveille).catch(() => {
      // Tâches de fond indisponibles (restreintes par le système) : le rappel reste celui calculé.
    });
  }, [surveille]);

  const lecture = Math.floor(now / RELIRE_MS);
  useEffect(() => {
    let off = false;
    rendezVous(ids, Date.now()).then(
      (r) => {
        if (off) return;
        setRdvs(r);
        // Rendez-vous retiré ou déplacé dans l'agenda : la tâche de fond n'a plus rien à surveiller.
        setPrevu((p) => (p && !p.rdv.startsWith(PREVU) && !r.some((x) => rdvKey(x) === p.rdv) ? null : p));
      },
      () => !off && setRdvs([]),
    );
    return () => {
      off = true;
    };
  }, [ids, lecture, setPrevu]);

  // Les trajets prévus à la main passent comme des rendez-vous : à la porte à l'heure choisie.
  const tous =
    rdvs &&
    rdvs.concat(
      prevusAVenir(prevus, now).map((p) => ({ id: PREVU + p.id, start: p.porte + avance * 60_000, place: p.place, depuis: p.depuis, agenda: 'Trajet prévu' })),
    );
  const rdv = nextRdv((tous ?? []).filter((r) => !ecartes.includes(rdvKey(r))), here, now);

  /** null : pas de suggestion (trajet trop court) ; undefined : position inconnue, rien de changé. */
  const calculer = useEffectEvent(async (r: RdvAgenda, signal: AbortSignal): Promise<Suggestion | null | undefined> => {
    const de = surPlace(r.depuis, here) ? here : r.depuis;
    if (!de) return undefined;
    // shortcut: le parking relais (tram ou bus) n'est jamais l'arrêt supposé ici, sa durée dépend des horaires.
    const options = (await optionsFor(r.place)).filter((o) => o.kind !== 'parkride');
    const target = stopFor(vehicle, options, vehicle === 'car' ? (profil?.hauteur ?? null) : null);
    const stop = targetPoint(target, r.place);
    // Valhalla tient compte des fermetures prévues à l'heure demandée : celle d'un départ probable.
    const depart = Math.max(Date.now(), atDoor(r.start, avance) - 30 * 60_000);
    const [routes, walk] = await Promise.all([
      getRoutes(de, stop, vehicle, { depart, avoid: vehicle === 'bike' ? [] : avoid }, signal),
      needsWalk(target) ? getRoutes(stop, r.place, 'walk', {}, signal).then((w) => w[0]?.duration ?? 0) : 0,
    ]);
    const route = routes[0];
    if (!route || !worthReminding(route.duration, walk)) return null;
    const s = { rdv: r, depart: departAt(r.start, route.duration, walk, avance), door: atDoor(r.start, avance) };
    const prevu: Prevu = {
      ...s,
      rdv: rdvKey(r),
      agenda: r.agenda,
      nom: r.place.name,
      place: { lat: r.place.lat, lon: r.place.lon },
      from: { lat: de.lat, lon: de.lon },
      stop: { lat: stop.lat, lon: stop.lon },
      vehicle,
      avoid: vehicle === 'bike' ? [] : avoid,
      start: r.start,
      walk,
      coords: alleger(route.coordinates),
    };
    return { ...s, prevu };
  });

  const cle = rdv ? `${rdv.id}:${rdv.start}:${avance}:${here !== null}:${surPlace(rdv.depuis, here)}:${Math.floor(now / RECALCUL_MS)}` : null;
  useEffect(() => {
    if (!rdv) return;
    const ctl = new AbortController();
    calculer(rdv, ctl.signal).then(
      (s) => {
        if (ctl.signal.aborted || s === undefined) return;
        setSuggestion(s);
        setPrevu(s?.prevu ?? null);
      },
      () => {
        // Hors ligne ou hors zone : la suggestion précédente reste, ou rien.
      },
    );
    return () => ctl.abort();
    // Recalcul au changement de rendez-vous, et toutes les 10 min ; pas à chaque mètre parcouru.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cle]);

  // Une suggestion calculée pour un autre rendez-vous (passé, écarté, retiré de l'agenda) ne vaut plus.
  const actuelle = suggestion && rdv && rdvKey(suggestion.rdv) === rdvKey(rdv) ? suggestion : null;
  return { suggestion: actuelle, rdvs: tous };
}
