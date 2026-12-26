import { useEffect, useState } from 'react';

import { ARRET_MS, enRoulant } from '@/utils/en-roulant';

/** Dernier point GPS : vitesse (km/h, null si inconnue) et heure de réception (ms). */
export type Allure = { kmh: number | null; at: number };

/** Vrai tant que la voiture roule (voir `enRoulant`) ; repasse à faux 20 s après le dernier point. */
export function useEnRoulant(allure: Allure | null) {
  // Recalculé à chaque nouveau point, pendant le rendu : l'état précédent sert de seuil.
  const [etat, setEtat] = useState<{ roule: boolean; pour: Allure | null }>({ roule: false, pour: null });
  if (allure !== etat.pour) setEtat({ roule: allure ? enRoulant(etat.roule, allure.kmh, 0) : false, pour: allure });
  // Plus de point depuis 20 s : la voiture est arrêtée.
  const [arrete, setArrete] = useState<Allure | null>(null);
  useEffect(() => {
    if (!allure) return;
    const t = setTimeout(() => setArrete(allure), Math.max(0, ARRET_MS - (Date.now() - allure.at)));
    return () => clearTimeout(t);
  }, [allure]);
  return etat.roule && arrete !== allure;
}
