import { useEffect, useState } from 'react';

import { ARRET_MS, enRoulant } from '@/utils/en-roulant';

/** Dernier point GPS : vitesse (km/h, null si inconnue) et heure de réception (ms). */
export type Allure = { kmh: number | null; at: number };

/** Vrai tant que la voiture roule (voir `enRoulant`) ; repasse à faux 20 s après le dernier point. */
export function useEnRoulant(allure: Allure | null) {
  const [roule, setRoule] = useState(false);
  useEffect(() => {
    if (!allure) return;
    setRoule((avant) => enRoulant(avant, allure.kmh, Date.now() - allure.at));
    const t = setTimeout(() => setRoule(false), Math.max(0, ARRET_MS - (Date.now() - allure.at)));
    return () => clearTimeout(t);
  }, [allure]);
  return roule;
}
