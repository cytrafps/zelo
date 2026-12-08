import * as Location from 'expo-location';
import { useEffect, useState } from 'react';

/** En dessous, un changement de cap ne redessine pas la carte. */
const STEP_DEG = 4;
/** Boussole non étalonnée (0 sur 3, plus de 50° d'erreur) : on ne montre pas de direction. */
const MIN_ACCURACY = 1;

/**
 * Cap de la boussole du téléphone, en degrés depuis le nord ; null sans permission, sans capteur ou
 * quand la boussole n'est pas fiable. Abonné seulement quand `on` (hors guidage, app au premier plan).
 */
export function useCompass(on: boolean) {
  const [heading, setHeading] = useState<number | null>(null);
  useEffect(() => {
    if (!on) return;
    let sub: Location.LocationSubscription | null = null;
    let stop = false;
    Location.watchHeadingAsync((h) => {
      const deg = h.trueHeading >= 0 ? h.trueHeading : h.magHeading;
      const sure = h.accuracy >= MIN_ACCURACY;
      setHeading((prev) => {
        if (!sure) return null;
        if (prev !== null && Math.abs(((deg - prev + 540) % 360) - 180) < STEP_DEG) return prev;
        return Math.round(deg);
      });
    })
      .then((s) => (stop ? s.remove() : (sub = s)))
      .catch(() => {});
    return () => {
      stop = true;
      sub?.remove();
    };
  }, [on]);
  return on ? heading : null;
}
