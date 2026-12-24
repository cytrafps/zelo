import { useEffect, useState } from 'react';

import { getRoutes } from '@/api/zelo';
import { cleDuree, Durees, type Duree } from '@/utils/durees';
import type { LatLon } from '@/utils/geo';

const memoire = new Durees();

/**
 * Durée en voiture vers chaque lieu, par identifiant. Une requête à la fois : l'API en accorde une
 * par seconde. Sans réponse, le lieu s'affiche sans durée.
 */
export function useDurees(depuis: LatLon | null, lieux: readonly (LatLon & { id: string })[]) {
  const [durees, setDurees] = useState<Record<string, Duree>>({});
  const cles = depuis ? lieux.map((l) => `${l.id}|${cleDuree(depuis, l)}`).join(';') : '';

  useEffect(() => {
    if (!depuis || !cles) return;
    const ctl = new AbortController();
    void (async () => {
      const now = Date.now();
      const connues = lieux.flatMap((l) => {
        const d = memoire.lire(cleDuree(depuis, l), now);
        return d ? [[l.id, d] as const] : [];
      });
      if (connues.length) setDurees((v) => ({ ...v, ...Object.fromEntries(connues) }));
      for (const l of lieux) {
        const cle = cleDuree(depuis, l);
        if (memoire.lire(cle, now)) continue;
        const r = await getRoutes(depuis, l, 'car', {}, ctl.signal).catch(() => []);
        if (ctl.signal.aborted) return;
        if (!r[0]) continue;
        const d = { secondes: r[0].duration, metres: r[0].distance };
        memoire.garder(cle, d, Date.now());
        setDurees((v) => ({ ...v, [l.id]: d }));
      }
    })();
    return () => ctl.abort();
    // `cles` dit tout ce qui change une durée : le départ à 1 km près et chaque lieu.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cles]);

  return durees;
}
