import { useEffect, useState } from 'react';

import { getDurations } from '@/api/zelo';
import { cleDuree, Durees, type Duree } from '@/utils/durees';
import type { LatLon } from '@/utils/geo';

const memoire = new Durees();

/**
 * Durée en voiture vers chaque lieu, par identifiant, en une seule requête. Sans réponse, le lieu
 * s'affiche sans durée.
 */
export function useDurees(depuis: LatLon | null, lieux: readonly (LatLon & { id: string })[]) {
  const [durees, setDurees] = useState<Record<string, Duree>>({});
  const cles = depuis ? lieux.map((l) => `${l.id}|${cleDuree(depuis, l)}`).join(';') : '';

  useEffect(() => {
    if (!depuis || !cles) return;
    const ctl = new AbortController();
    void (async () => {
      const now = Date.now();
      const connues: Record<string, Duree> = {};
      const manquants = lieux.filter((l) => {
        const d = memoire.lire(cleDuree(depuis, l), now);
        if (d) connues[l.id] = d;
        return !d;
      });
      setDurees((v) => ({ ...v, ...connues }));
      if (manquants.length === 0) return;
      const recues = await getDurations(depuis, manquants, ctl.signal).catch(() => []);
      if (ctl.signal.aborted) return;
      const nouvelles: Record<string, Duree> = {};
      manquants.forEach((l, i) => {
        const r = recues[i];
        if (!r) return;
        nouvelles[l.id] = { secondes: r.duration, metres: r.distance };
        memoire.garder(cleDuree(depuis, l), nouvelles[l.id], Date.now());
      });
      setDurees((v) => ({ ...v, ...nouvelles }));
    })();
    return () => ctl.abort();
    // `cles` dit tout ce qui change une durée : le départ à 1 km près et chaque lieu.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cles]);

  return durees;
}
