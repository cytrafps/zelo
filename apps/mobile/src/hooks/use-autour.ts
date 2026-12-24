import { useEffect, useState } from 'react';

import { getChargeStations, getFuelStations, getParkings, type BBox, type ChargeStation, type FuelStation, type Parking } from '@/api/zelo';
import type { LatLon } from '@/utils/geo';

/** null : pas encore reçu. */
type Autour = { fuel: FuelStation[] | null; charge: ChargeStation[] | null; parkings: Parking[] | null };

/** Les prix changent toutes les 10 min côté API. */
const FRAIS_MS = 10 * 60_000;
const boite = (p: LatLon, d: number): BBox => [p.lon - d, p.lat - d * 0.66, p.lon + d, p.lat + d * 0.66];

/** Stations, parkings et bornes autour d'un point, pour les réponses de l'accueil ; null pendant un trajet. Une source en échec garde ses données précédentes. */
export function useAutour(ici: LatLon | null, now: number): Autour {
  const [autour, setAutour] = useState<Autour>({ fuel: null, charge: null, parkings: null });
  // Relu si l'on a bougé d'environ 1 km, ou toutes les 10 min.
  const cle = ici && `${ici.lat.toFixed(2)},${ici.lon.toFixed(2)},${Math.floor(now / FRAIS_MS)}`;
  useEffect(() => {
    if (!ici) return;
    const ctl = new AbortController();
    const lire = <K extends keyof Autour>(k: K, reponse: Promise<Autour[K]>) =>
      reponse.then(
        (v) => !ctl.signal.aborted && setAutour((a) => ({ ...a, [k]: v })),
        () => !ctl.signal.aborted && setAutour((a) => (a[k] ? a : { ...a, [k]: [] })),
      );
    void lire('fuel', getFuelStations(boite(ici, 0.08), ctl.signal));
    void lire('parkings', getParkings(boite(ici, 0.02), ctl.signal));
    void lire('charge', getChargeStations(boite(ici, 0.05), ctl.signal));
    return () => ctl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cle]);
  return autour;
}
