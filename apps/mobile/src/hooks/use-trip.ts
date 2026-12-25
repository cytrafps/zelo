import { useCallback, useRef, useState } from 'react';

import type { Place } from '@/api/geocode';
import { ApiError, getRoutes, type Avoid, type ChargeStation, type Parking, type ParkRide, type Vehicle } from '@/api/zelo';
import { useStored } from '@/hooks/use-stored';
import type { Fix } from '@/utils/geo';
import type { Route } from '@/utils/route';
import { defaultStop, needsWalk, stopNeedsOptions, targetPoint, type Target } from '@/utils/targets';
import { relayDuration } from '@/utils/transit';
import { CLE_PROFIL, type ProfilVehicule } from '@/utils/vehicules';

export type TripTarget = Target<Parking, ChargeStation, ParkRide>;

/**
 * aperçu (03) → en voiture (04) → à pied (05c) ; fin quand on arrive.
 * Par un parking relais : en voiture → en tram (horaires, sans guidage) → à pied depuis l'arrêt.
 */
export type Phase = 'preview' | 'drive' | 'transit' | 'walk';

export type Trip = {
  /** Départ choisi ; null : la position du téléphone. */
  origine: Place | null;
  destination: Place;
  target: TripTarget;
  options: TripTarget[];
  phase: Phase;
  /** En aperçu : le meilleur puis les alternatives. En guidage : le trajet suivi. */
  routes: Route[];
  selected: number;
  /** Du point d'arrêt (ou de l'arrêt de tram) à la destination ; null pour une dépose. */
  walk: Route | null;
  /** Heure de départ choisie (ms) ; null : maintenant. */
  depart: number | null;
  /** Guidage lancé sur un tracé calculé pour un départ plus tard ou d'un autre endroit : à recalculer. */
  stale: boolean;
  loading: boolean;
  error: string | null;
  /** Destination hors de la zone guidée : la zone couverte (vide si l'API ne la nomme pas). */
  horsZone?: string | null;
};

type Request = {
  from: Fix;
  destination: Place;
  target: TripTarget;
  depart: number | null;
  avoid: readonly Avoid[];
  vehicle: Vehicle;
};

/** L'arrêt proposé par défaut pour ce véhicule (defaultStop), sinon la destination. */
export const stopFor = (vehicle: Vehicle, options: TripTarget[], hauteur: number | null): TripTarget =>
  defaultStop(options, vehicle, hauteur) ?? { kind: 'dropoff' };

/**
 * Après la conduite (s) : la marche, ou par le relais la marche au quai, l'attente, le tram et la
 * marche finale ; null s'il n'y a plus de départ à l'arrivée au relais (l'heure serait fausse).
 */
export function afterDrive({ target, walk }: Trip, r: Route, start: number): number | null {
  const marche = walk?.duration ?? 0;
  return target.kind === 'parkride' ? relayDuration(target.relay.journeys, start + r.duration * 1000, marche) : marche;
}

const message = (e: unknown) =>
  e instanceof ApiError && e.status === 422 ? e.message : 'Itinéraire indisponible. Connexion requise.';

/**
 * Trajet en cours : calcule les itinéraires voiture (avec alternatives) jusqu'au point d'arrêt,
 * et le trajet à pied du point d'arrêt à la destination.
 */
export function useTrip() {
  const [trip, setTrip] = useState<Trip | null>(null);
  /** Péages et autoroutes à éviter : gardés d'un trajet à l'autre, comme dans Plans. */
  const [avoid, setAvoidStored] = useStored<Avoid[]>('zelo.trajet.eviter', []);
  /** Véhicule : gardé d'un trajet à l'autre. */
  const [vehicle, setVehicleStored] = useStored<Vehicle>('zelo.trajet.vehicule', 'car');
  /** Hauteur de « Mon véhicule » : un parking trop bas n'est jamais l'arrêt proposé. */
  const [profil] = useStored<ProfilVehicule | null>(CLE_PROFIL, null);
  const hauteur = vehicle === 'car' ? (profil?.hauteur ?? null) : null;
  const request = useRef<AbortController | null>(null);
  /** Numéro du trajet demandé en dernier : une préparation plus ancienne (position, arrêts) est ignorée. */
  const seq = useRef(0);

  const abortable = () => {
    request.current?.abort();
    const ctl = new AbortController();
    request.current = ctl;
    return ctl;
  };

  /** Aperçu : itinéraires jusqu'au point d'arrêt et marche jusqu'à la destination, ensemble. */
  const load = useCallback(async ({ from, destination, target, depart, avoid, vehicle }: Request, alternates: number) => {
    const ctl = abortable();
    setTrip((t) => (t ? { ...t, target, depart, loading: true, error: null, horsZone: null } : t));
    try {
      const stop = targetPoint(target, destination);
      // Par le tram, la marche part de l'arrêt d'arrivée, pas du parking.
      const walkFrom = target.kind === 'parkride' ? (target.relay.journeys[0]?.legs.at(-1)?.to ?? stop) : stop;
      const [routes, walk] = await Promise.all([
        getRoutes(
          from,
          stop,
          vehicle,
          { alternates, heading: from.heading, depart, avoid: vehicle === 'bike' ? [] : avoid },
          ctl.signal,
        ),
        !needsWalk(target)
          ? Promise.resolve(null)
          : getRoutes(walkFrom, destination, 'walk', {}, ctl.signal).then((r) => r[0]),
      ]);
      if (ctl.signal.aborted) return;
      // Guidage lancé entre-temps : cette réponse ne vaut plus.
      setTrip((t) => (t?.phase === 'preview' ? { ...t, routes, selected: 0, walk, loading: false } : t));
    } catch (e) {
      if (ctl.signal.aborted) return;
      const horsZone = e instanceof ApiError && e.code === 'hors_zone' ? (e.zone ?? '') : null;
      setTrip((t) => (t ? { ...t, loading: false, error: horsZone === null ? message(e) : null, horsZone } : t));
    }
  }, []);

  /**
   * Ouvre l'aperçu tout de suite, en chargement, pendant qu'on cherche la position et les arrêts.
   * Renvoie le numéro à passer à `start` (ou `cancel`).
   */
  const open = useCallback((destination: Place, origine: Place | null = null) => {
    request.current?.abort();
    setTrip({ origine, destination, target: { kind: 'dropoff' }, options: [], phase: 'preview', routes: [], selected: 0, walk: null, depart: null, stale: false, loading: true, error: null });
    return ++seq.current;
  }, []);

  /**
   * Calcule l'aperçu de `from` (le point d'`origine`, ou la position) à `destination`. `options` : les
   * arrêts possibles, stopFor choisit celui par défaut. S'ils se cherchent encore, le calcul part sans
   * les attendre quand ils n'y changent rien ; ils s'ajoutent à leur arrivée.
   */
  const start = useCallback(
    async (token: number, from: Fix, destination: Place, options: TripTarget[] | Promise<TripTarget[]>, origine: Place | null = null) => {
      const connus = Array.isArray(options) ? options : stopNeedsOptions(vehicle) ? await options : null;
      if (token !== seq.current) return; // fermé, ou une autre destination choisie entre-temps
      const target = stopFor(vehicle, connus ?? [], hauteur);
      setTrip({ origine, destination, target, options: connus ?? [], phase: 'preview', routes: [], selected: 0, walk: null, depart: null, stale: false, loading: true, error: null });
      void load({ from, destination, target, depart: null, avoid, vehicle }, 2);
      if (connus) return;
      const trouves = await options;
      if (token === seq.current) setTrip((t) => t && { ...t, options: trouves });
    },
    [load, avoid, vehicle, hauteur],
  );

  /** En aperçu : change l'arrêt, l'heure de départ, les évitements ou le véhicule, puis recalcule. */
  const update = useCallback(
    (from: Fix, change: { target?: TripTarget; depart?: number | null; avoid?: Avoid[]; vehicle?: Vehicle }) => {
      if (!trip) return;
      if (change.avoid) setAvoidStored(change.avoid);
      if (change.vehicle) setVehicleStored(change.vehicle);
      const v = change.vehicle ?? vehicle;
      void load(
        {
          from,
          destination: trip.destination,
          // Changer de véhicule remet l'arrêt proposé pour lui (aucun à vélo).
          target: change.target ?? (change.vehicle ? stopFor(v, trip.options, v === 'car' ? (profil?.hauteur ?? null) : null) : trip.target),
          depart: change.depart !== undefined ? change.depart : trip.depart,
          avoid: change.avoid ?? avoid,
          vehicle: v,
        },
        2,
      );
    },
    [load, trip, avoid, vehicle, profil, setAvoidStored, setVehicleStored],
  );

  const select = useCallback((i: number) => setTrip((t) => (t ? { ...t, selected: i } : t)), []);

  /** Lance le guidage sur l'itinéraire choisi : on part maintenant, de là où l'on est. */
  const go = useCallback(
    (i: number) =>
      setTrip((t) =>
        t && t.routes[i] ? { ...t, phase: 'drive', routes: [t.routes[i]], selected: 0, origine: null, depart: null, stale: t.depart !== null || t.origine !== null } : t,
      ),
    [],
  );

  /**
   * Hors itinéraire (ou tracé périmé) : nouveau calcul depuis la position actuelle, sans
   * alternatives. En voiture, seul le trajet jusqu'au point d'arrêt change : la marche est gardée.
   * Une réponse arrivée après la fin de la phase (garé entre-temps) est ignorée ; un échec garde
   * l'ancien tracé, la position suivante relancera le calcul.
   */
  const reroute = useCallback(
    async (from: Fix) => {
      if (!trip || (trip.phase !== 'drive' && trip.phase !== 'walk')) return;
      const phase = trip.phase;
      const ctl = abortable();
      setTrip((t) => (t?.phase === phase ? { ...t, loading: true } : t));
      try {
        const [route] =
          phase === 'drive'
            ? await getRoutes(
                from,
                targetPoint(trip.target, trip.destination),
                vehicle,
                { alternates: 0, heading: from.heading, avoid: vehicle === 'bike' ? [] : avoid },
                ctl.signal,
              )
            : await getRoutes(from, trip.destination, 'walk', {}, ctl.signal);
        if (ctl.signal.aborted) return;
        setTrip((t) =>
          t?.phase === phase ? { ...t, routes: [route], selected: 0, walk: phase === 'walk' ? route : t.walk, loading: false, stale: false } : t,
        );
      } catch {
        if (!ctl.signal.aborted) setTrip((t) => (t?.phase === phase ? { ...t, loading: false } : t));
      }
    },
    [trip, avoid, vehicle],
  );

  /** Arrivé au point d'arrêt : la suite se fait à pied, s'il y a lieu. */
  const parked = useCallback(() => {
    request.current?.abort();
    setTrip((t) => {
      if (t?.target.kind === 'parkride') return { ...t, phase: 'transit' };
      return t && t.walk ? { ...t, phase: 'walk', routes: [t.walk], selected: 0 } : null;
    });
  }, []);

  /** Descendu du tram : la marche jusqu'à la destination commence. */
  const alighted = useCallback(() => {
    request.current?.abort();
    setTrip((t) => (t && t.phase === 'transit' && t.walk ? { ...t, phase: 'walk', routes: [t.walk], selected: 0 } : null));
  }, []);

  const end = useCallback(() => {
    seq.current++;
    request.current?.abort();
    setTrip(null);
  }, []);

  /** Préparation `token` abandonnée (pas de position) : ferme l'aperçu s'il est toujours le sien. */
  const cancel = useCallback(
    (token: number) => {
      if (token === seq.current) end();
    },
    [end],
  );

  return { trip, avoid, vehicle, open, start, cancel, update, select, go, reroute, parked, alighted, end };
}
