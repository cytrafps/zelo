import type { StyleSpecification } from '@maplibre/maplibre-react-native';

import { mapStyle } from '@/screens/map/map-style';

/** L'écran de la voiture se lit de plus loin : la chaussée s'élargit, le trajet tient dedans (maquette android-auto.html). */
const LARGE = 1.9;

/** Le style de l'app pour l'écran de la voiture : aucun nom en roulant, façades éclairées de face. */
export function styleVoiture(dark: boolean): StyleSpecification {
  const s = mapStyle(dark);
  return {
    ...s,
    light: { anchor: 'viewport', color: '#FFFFFF', intensity: dark ? 0.3 : 0.22, position: [1.5, 200, 40] },
    layers: s.layers
      .filter((l) => l.type !== 'symbol')
      .map((l) => {
        if (l.type !== 'line' || !/^(rues|routes|axes|autoroutes)/.test(l.id)) return l;
        // ['interpolate', courbe, ['zoom'], zoom, largeur, zoom, largeur…]
        const w = l.paint?.['line-width'] as unknown[];
        return { ...l, paint: { ...l.paint, 'line-width': [...w.slice(0, 3), ...w.slice(3).map((x, i) => (i % 2 ? Number(x) * LARGE : x))] as never } };
      }),
  };
}
