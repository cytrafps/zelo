import { useEffect, useRef, useState } from 'react';

import { getRoadEvents, getRouteConditions } from '@/api/zelo';
import type { RoadEvent, WeatherSegment } from '@/utils/dangers';
import type { Fix } from '@/utils/geo';
import type { Route } from '@/utils/route';

/** Événements de la DIR relus en roulant : le serveur les garde 2 min en cache. */
const EVENTS_EVERY_MS = 120_000;
/** Sans nouvelle de l'API depuis ce délai, un accident n'est plus une information. */
const EVENTS_MAX_AGE_MS = 10 * 60_000;
/** Autour de la voiture (degrés, environ 5 km) : au-delà du plus grand seuil d'annonce. */
const AROUND_LAT = 0.05;
const AROUND_LON = 0.08;

const NO_EVENTS: RoadEvent[] = [];
const NO_SEGMENTS: WeatherSegment[] = [];

/**
 * Dangers du trajet pendant le guidage en voiture : la météo du tracé, lue une fois par tracé, et
 * les événements de la DIR autour de la voiture, relus toutes les 2 min. Sans réponse, rien.
 */
export function useRouteDangers(route: Route, fix: Fix | null, active: boolean) {
  // La météo garde le tracé qui l'a demandée : celle d'avant un recalcul ne s'affiche jamais.
  const [weather, setWeather] = useState<{ route: Route; segments: WeatherSegment[] } | null>(null);
  const [events, setEvents] = useState<RoadEvent[]>(NO_EVENTS);
  const fixRef = useRef(fix);
  useEffect(() => {
    fixRef.current = fix;
  }, [fix]);
  const hasFix = fix != null;

  useEffect(() => {
    if (!active) return;
    const ac = new AbortController();
    getRouteConditions(route.coordinates, ac.signal)
      .then((r) => setWeather({ route, segments: r.segments }))
      .catch(() => {});
    return () => ac.abort();
  }, [route, active]);

  useEffect(() => {
    if (!active || !hasFix) return;
    let ac: AbortController | undefined;
    let lastOk = Date.now();
    const load = () => {
      const f = fixRef.current;
      if (!f) return;
      ac?.abort();
      ac = new AbortController();
      getRoadEvents([f.lon - AROUND_LON, f.lat - AROUND_LAT, f.lon + AROUND_LON, f.lat + AROUND_LAT], ac.signal)
        .then((items) => {
          lastOk = Date.now();
          setEvents(items);
        })
        .catch(() => {
          if (Date.now() - lastOk > EVENTS_MAX_AGE_MS) setEvents(NO_EVENTS);
        });
    };
    load();
    const t = setInterval(load, EVENTS_EVERY_MS);
    return () => {
      clearInterval(t);
      ac?.abort();
    };
  }, [active, hasFix]);

  return {
    segments: active && weather?.route === route ? weather.segments : NO_SEGMENTS,
    events: active ? events : NO_EVENTS,
  };
}
