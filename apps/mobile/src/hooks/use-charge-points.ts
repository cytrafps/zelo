import { useEffect, useState } from 'react';

import { getChargePoints, type ChargePoint } from '@/api/zelo';

/** Points d'une station avec leur état selon le moteur ; null le temps du chargement, sans réseau ou sans station. */
export function useChargePoints(station: string | null) {
  const [points, setPoints] = useState<{ station: string; items: ChargePoint[] } | null>(null);
  useEffect(() => {
    if (!station) return;
    const ctl = new AbortController();
    getChargePoints(station, ctl.signal)
      .then((items) => setPoints({ station, items }))
      .catch(() => {});
    return () => ctl.abort();
  }, [station]);
  return station && points?.station === station ? points.items : null;
}
