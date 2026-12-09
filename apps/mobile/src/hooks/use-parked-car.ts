import { Storage } from 'expo-sqlite/kv-store';
import { useState } from 'react';

import type { LatLon } from '@/utils/geo';
import { parseCar, withDetails, type Details, type ParkedCar } from '@/utils/parked';

export type { ParkedCar } from '@/utils/parked';

/** Parking où l'on vient de se garer : son nom, et s'il est couvert (niveau, place). */
export type ParkPlace = { name: string; covered: boolean };

const KEY = 'zelo.voiture';

/**
 * Où est garée la voiture, avec le niveau, la place et une note (#162). Stocké uniquement sur le
 * téléphone (SQLite local), jamais envoyé à l'API : tout se relit en mode avion.
 */
export function useParkedCar() {
  const [car, setCar] = useState<ParkedCar | null>(() => parseCar(Storage.getItemSync(KEY)));

  const save = (next: ParkedCar) => {
    Storage.setItemSync(KEY, JSON.stringify(next));
    setCar(next);
  };

  const park = (at: LatLon, place?: ParkPlace) => {
    const next: ParkedCar = { lat: at.lat, lon: at.lon, parkedAt: new Date().toISOString() };
    if (place?.name) next.place = place.name;
    if (place?.covered) next.covered = true;
    save(next);
  };

  /**
   * Parking trouvé après coup, quand la requête répond après l'enregistrement de `at`. Relu sur le
   * stockage : l'état capturé au moment de la requête est déjà périmé. Rien si la voiture a bougé
   * depuis ou si le conducteur a déjà répondu.
   */
  const locate = (at: LatLon, place: ParkPlace) => {
    const cur = parseCar(Storage.getItemSync(KEY));
    if (!cur || cur.lat !== at.lat || cur.lon !== at.lon || cur.place || cur.asked) return;
    save({ ...cur, place: place.name, ...(place.covered ? { covered: true } : {}) });
  };

  const details = (d: Details) => car && save(withDetails(car, d));
  /** « Plus tard » : la proposition ne revient pas pour cette place. */
  const later = () => car && save({ ...car, asked: true });

  const forget = () => {
    Storage.removeItemSync(KEY);
    setCar(null);
  };

  return { car, park, locate, details, later, forget };
}
