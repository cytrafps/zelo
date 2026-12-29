import { useCallback, useEffect, useMemo, useState } from 'react';

import { getReports, type Report } from '@/api/zelo';
import { morceaux } from '@/utils/en-route';
import type { Route } from '@/utils/route';

const RELU_MS = 120_000;
/** Sans réponse depuis plus longtemps, on ne peut plus dire « aucun signalement ». */
const FRAIS_MS = 10 * 60_000;

/**
 * Signalements de tout le trajet : la carte ne charge que les environs de la voiture. Relus toutes les
 * 2 min ; ceux de la carte (`autour`, tenus à jour en direct) l'emportent. `complet` : tout ce tracé a
 * répondu récemment ; sinon, l'absence de signalement ne veut rien dire. `retirer` : « plus là ».
 */
export function useRouteReports(route: Route, autour: readonly Report[], active: boolean, now: number) {
  const [lus, setLus] = useState<{ route: Route; at: number; reports: Report[] } | null>(null);
  useEffect(() => {
    if (!active) return;
    let ac: AbortController | undefined;
    const load = () => {
      ac?.abort();
      const ctl = (ac = new AbortController());
      Promise.all(morceaux(route.coordinates).map((b) => getReports(b, ctl.signal))).then(
        (l) => setLus({ route, at: Date.now(), reports: l.flat() }),
        () => {
          // Réseau ou serveur : la dernière lecture reste, la suivante réessaiera.
        },
      );
    };
    load();
    const t = setInterval(load, RELU_MS);
    return () => {
      clearInterval(t);
      ac?.abort();
    };
  }, [route, active]);

  // Après un recalcul, les signalements déjà lus valent encore : ils sont replacés sur le nouveau tracé.
  const minute = Math.floor(now / 60_000);
  const reports = useMemo(
    () =>
      active && lus
        ? [...new Map([...lus.reports.filter((r) => Date.parse(r.expiresAt) > minute * 60_000), ...autour].map((r) => [r.id, r])).values()]
        : autour,
    [active, lus, autour, minute],
  );
  const retirer = useCallback((id: number) => setLus((l) => l && { ...l, reports: l.reports.filter((r) => r.id !== id) }), []);
  return { reports, complet: active && lus?.route === route && now - lus.at < FRAIS_MS, retirer };
}
