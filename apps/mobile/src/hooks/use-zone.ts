import { useEffect, useRef, useState } from 'react';

import { getZone } from '@/api/zelo';

/** Une réponse vaut pour la case de 0,1° (une dizaine de kilomètres) : la carte qui bouge ne rappelle pas l'API. */
const cle = (lon: number, lat: number) => `${Math.round(lat * 10)},${Math.round(lon * 10)}`;

/**
 * Le centre de la carte est-il hors de la zone que Zelo couvre ? true seulement sur réponse de
 * l'API : sans réseau, ou avec une API qui ne connaît pas /v1/zone, la carte reste comme avant.
 */
export function useHorsZone([lon, lat]: readonly [number, number]) {
  const vu = useRef(new Map<string, boolean>());
  const [hors, setHors] = useState(false);
  const k = cle(lon, lat);
  useEffect(() => {
    const connu = vu.current.get(k);
    if (connu !== undefined) return void setHors(connu);
    const ctl = new AbortController();
    getZone(lat, lon, ctl.signal)
      .then((z) => {
        vu.current.set(k, !z.covered);
        setHors(!z.covered);
      })
      .catch(() => {});
    return () => ctl.abort();
    // lat et lon ne changent la réponse qu'en changeant de case (k).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [k]);
  return hors;
}
