import { useCurrentPosition } from '@maplibre/maplibre-react-native';
import { useState } from 'react';

import { EN_VOITURE_MS, kmhDe, roule } from '@/utils/en-roulant';

/**
 * Position de la carte et état « en voiture » hors guidage. À appeler dans les petits composants qui
 * s'en servent (pastille, compteur) : une position par seconde, l'écran entier ne doit pas suivre.
 */
export function useConduite() {
  const position = useCurrentPosition();
  const [dernier, setDernier] = useState<number | null>(null);
  if (position && position.timestamp !== dernier && roule(kmhDe(position.coords.speed), position.coords.accuracy)) {
    setDernier(position.timestamp);
  }
  return { position, enVoiture: position !== undefined && dernier !== null && position.timestamp - dernier < EN_VOITURE_MS };
}
