import { Images } from '@maplibre/maplibre-react-native';
import type { SymbolViewProps } from 'expo-symbols';
import { Platform } from 'react-native';

export type Category = 'carburant' | 'recharge' | 'stationnement';

/** À partir de ce zoom, les ronds deviennent les pastilles des maquettes (icône + valeur). */
export const PIN_MIN_ZOOM = 14.5;

export const CATEGORY_ICON: Record<Category, SymbolViewProps['name']> = {
  carburant: { ios: 'fuelpump.fill', android: 'local_gas_station' },
  recharge: { ios: 'ev.charger.fill', android: 'ev_station' },
  stationnement: { ios: 'parkingsign', android: 'local_parking' },
};

/**
 * Pastilles dessinées par la carte elle-même (couche « symbol »), pas par des vues React :
 * le moteur natif les place et les déclutte à chaque image, sans passer par JavaScript.
 * Une image par forme et par thème ; la valeur (prix, places libres) est un texte de la couche.
 */
const LIGHT = {
  'pin-parking': require('../../../assets/map/pin-parking-light.png'),
  'pin-fuel-icon': require('../../../assets/map/pin-fuel-icon-light.png'),
  // Prix sur la carte (#346) : plus larges (« 1,709 », « 68,36 € »), en vert pour le moins cher.
  'pin-fuel-l': require('../../../assets/map/pin-fuel-l-light.png'),
  'pin-fuel-l-moins': require('../../../assets/map/pin-fuel-l-moins-light.png'),
  'pin-fuel-p': require('../../../assets/map/pin-fuel-p-light.png'),
  'pin-fuel-p-moins': require('../../../assets/map/pin-fuel-p-moins-light.png'),
  'pin-ev': require('../../../assets/map/pin-ev-light.png'),
  'pin-ev-s': require('../../../assets/map/pin-ev-s-light.png'),
  'pin-ev-l': require('../../../assets/map/pin-ev-l-light.png'),
  'pin-ev-s-off': require('../../../assets/map/pin-ev-s-off-light.png'),
  'pin-ev-l-off': require('../../../assets/map/pin-ev-l-off-light.png'),
  'badge-ok': require('../../../assets/map/badge-ok-light.png'),
  'badge-doute': require('../../../assets/map/badge-doute-light.png'),
  'badge-inc': require('../../../assets/map/badge-inc-light.png'),
};

const DARK: typeof LIGHT = {
  'pin-parking': require('../../../assets/map/pin-parking-dark.png'),
  'pin-fuel-icon': require('../../../assets/map/pin-fuel-icon-dark.png'),
  // Prix sur la carte (#346) : plus larges (« 1,709 », « 68,36 € »), en vert pour le moins cher.
  'pin-fuel-l': require('../../../assets/map/pin-fuel-l-dark.png'),
  'pin-fuel-l-moins': require('../../../assets/map/pin-fuel-l-moins-dark.png'),
  'pin-fuel-p': require('../../../assets/map/pin-fuel-p-dark.png'),
  'pin-fuel-p-moins': require('../../../assets/map/pin-fuel-p-moins-dark.png'),
  'pin-ev': require('../../../assets/map/pin-ev-dark.png'),
  'pin-ev-s': require('../../../assets/map/pin-ev-s-dark.png'),
  'pin-ev-l': require('../../../assets/map/pin-ev-l-dark.png'),
  'pin-ev-s-off': require('../../../assets/map/pin-ev-s-off-dark.png'),
  'pin-ev-l-off': require('../../../assets/map/pin-ev-l-off-dark.png'),
  'badge-ok': require('../../../assets/map/badge-ok-dark.png'),
  'badge-doute': require('../../../assets/map/badge-doute-dark.png'),
  'badge-inc': require('../../../assets/map/badge-inc-dark.png'),
};

/** Panneaux sur le tracé et flèche du guidage : les mêmes en clair et en sombre (bordés de blanc). */
const CONTROLS = {
  'control-feu': require('../../../assets/map/control-feu.png'),
  'control-stop': require('../../../assets/map/control-stop.png'),
  'control-cédez': require('../../../assets/map/control-cedez.png'),
  'puck-arrow': Platform.OS === 'ios' ? require('../../../assets/map/puck-arrow-ios.png') : require('../../../assets/map/puck-arrow-android.png'),
  // Position hors guidage (maquette aperçu V14), scripts/position-puck.py.
  'puck-me': Platform.OS === 'ios' ? require('../../../assets/map/puck-me-ios.png') : require('../../../assets/map/puck-me-android.png'),
  'puck-me-search':
    Platform.OS === 'ios' ? require('../../../assets/map/puck-me-search-ios.png') : require('../../../assets/map/puck-me-search-android.png'),
  'puck-beam': Platform.OS === 'ios' ? require('../../../assets/map/puck-beam-ios.png') : require('../../../assets/map/puck-beam-android.png'),
};

export type PinImage = keyof typeof LIGHT;

const LIGHT_ALL = { ...LIGHT, ...CONTROLS };
const DARK_ALL = { ...DARK, ...CONTROLS };

export function PinImages({ dark }: { dark: boolean }) {
  return <Images images={dark ? DARK_ALL : LIGHT_ALL} />;
}

/**
 * Le texte commence juste après la tuile de couleur, à 34 px du bord gauche de la pastille :
 * décalage en em (police de 15 px) depuis le centre de l'image, selon la largeur de la pastille.
 */
const offset = (width: number): [number, number] => [(34 - width / 2) / 15, 0];

/** Expression de la couche : décalage du texte selon l'image de la pastille. */
export const TEXT_OFFSET = [
  'match',
  ['get', 'pin'],
  ['pin-fuel-l', 'pin-fuel-l-moins'],
  ['literal', offset(92)],
  ['pin-fuel-p', 'pin-fuel-p-moins'],
  ['literal', offset(112)],
  ['pin-ev-s', 'pin-ev-s-off'],
  ['literal', offset(68)],
  ['pin-ev-l', 'pin-ev-l-off'],
  ['literal', offset(84)],
  ['literal', [0, 0]],
];

/**
 * Badge de confiance d'une borne (#161), posé au coin haut droit de la pastille : décalage en
 * points depuis le centre de la pastille, selon sa largeur visible (32, 68 ou 84 pt sur 32 pt de haut).
 */
export const BADGE_OFFSET = [
  'match',
  ['get', 'pin'],
  'pin-ev',
  ['literal', [12, -14]],
  ['pin-ev-l', 'pin-ev-l-off'],
  ['literal', [38, -14]],
  ['literal', [30, -14]],
];

/**
 * Pastille d'une station : l'icône seule sans prix ; sinon la largeur du mode (au litre, le plein),
 * en vert pour la moins chère.
 */
export function fuelPin(label: string, mode: 'litre' | 'plein', moins: boolean): PinImage {
  if (!label) return 'pin-fuel-icon';
  return `pin-fuel-${mode === 'litre' ? 'l' : 'p'}${moins ? '-moins' : ''}`;
}

/** Pastille d'une borne : icône seule sans état publié, grise si aucun point n'est libre. */
export function chargePin(label: string, free: boolean): PinImage {
  if (!label) return 'pin-ev';
  return `pin-ev-${label.length > 3 ? 'l' : 's'}${free ? '' : '-off'}`;
}
