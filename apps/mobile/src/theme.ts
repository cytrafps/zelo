// Jetons de l'interface de l'app (variables Figma « Zelo »).
// La palette de marque (encre + vert) est réservée au logo et aux stores : ne pas l'utiliser ici.
import { Platform, useColorScheme, type TextStyle } from 'react-native';

import type { ReportKind } from '@/api/zelo';

const ios = Platform.OS === 'ios';

const clair = {
  // Les mêmes gris que la carte (maquette premium.html V5).
  fond: { sol: '#E3E6EB', surface: '#FFFFFF', attenue: '#F1F3F6', separateur: '#E8EBEF' },
  texte: { principal: '#15181D', secondaire: '#565D68', tertiaire: '#6F7784', inverse: '#FFFFFF' },
  // Bleu système : iOS systemBlue, Android Material 3 primary.
  action: ios ? '#007AFF' : '#0B57D0',
  surAction: '#FFFFFF',
  /** Fond de ce qui est choisi, avec un contour `action` (maquette premium.html). */
  choisi: '#E8F0FE',
  /** Tracé (maquette epure.html V2) : un contour plus foncé que le trait, les autres routes en pâle. */
  trajet: { trait: '#1B6EF3', bord: '#083C94', autre: '#B4C7E4', autreBord: '#7C97BF' },
  /** Bandeau du guidage et compteur de vitesse (maquette premium.html), texte blanc : plus de 16:1. */
  bandeau: '#14171C',
  carburant: { base: '#C2570C', doux: '#FCEFDF', texte: '#9A4508' },
  recharge: { base: '#0B7A61', doux: '#DDF2EA', texte: '#0A6650' },
  stationnement: { base: '#1D5FD1', doux: '#E1EAFB', texte: '#1A4FAF' },
  alerte: { base: '#C8361F', doux: '#FBE4DF' },
  // Borne douteuse (#161) : ambre, distinct de l'alerte.
  doute: { base: '#8F5300', doux: '#FBEEDB' },
  // Signalements V4 (maquette Signaler) : météo sur le trajet, zone de danger (ADR 0027).
  meteo: { base: '#4B6B8F', doux: '#E3EAF2' },
  zone: { base: '#A3195B', doux: '#F8E1EC' },
  // « Le moins cher » des prix sur la carte (maquette prix-carte V2) : la seule couleur forte des pastilles.
  moinsCher: { base: '#0B7A61', texte: '#FFFFFF' },
  indisponible: '#7E8693',
};

const sombre: typeof clair = {
  fond: { sol: '#0B0D11', surface: '#17191E', attenue: '#24272E', separateur: '#2A2E36' },
  texte: { principal: '#F1F3F6', secondaire: '#AEB4BE', tertiaire: '#8A919D', inverse: '#15181D' },
  action: ios ? '#0A84FF' : '#A8C7FA',
  // Material 3 en sombre : bleu pâle, texte foncé.
  surAction: ios ? '#FFFFFF' : '#0B1F40',
  choisi: '#1C2B45',
  trajet: { trait: '#5C9BFF', bord: '#0A2A66', autre: '#3C5371', autreBord: '#5B7699' },
  bandeau: '#1D2128',
  carburant: { base: '#F97316', doux: '#3A2412', texte: '#FDBA74' },
  recharge: { base: '#2BD46A', doux: '#0F2E25', texte: '#7DDBB6' },
  stationnement: { base: '#5B8DEF', doux: '#16233D', texte: '#A8C2F7' },
  alerte: { base: '#FF6B57', doux: '#3D1A15' },
  doute: { base: '#F5B041', doux: '#3A2B12' },
  meteo: { base: '#8FA9C7', doux: '#1B2733' },
  zone: { base: '#E35A9B', doux: '#3A1527' },
  moinsCher: { base: '#5FD3B0', texte: '#0F1114' },
  indisponible: '#7E8693',
};

export type Couleurs = typeof clair;

export const espace = { 1: 4, 2: 8, 3: 12, 4: 16, 5: 20, 6: 24, 8: 32 } as const;

export const rayon = {
  s: 12,
  m: 16,
  l: 20,
  pilule: 999,
  bouton: ios ? 26 : 28,
  hauteurBouton: ios ? 52 : 56,
} as const;

/**
 * Police de l'interface : SF Pro sur iOS (système), Google Sans Flex sur Android, la police
 * d'Android 16 (fichier variable embarqué, voir app.json et assets/fonts).
 */
export const police = ios ? undefined : 'GoogleSansFlex';

export const texte = {
  titre: { fontFamily: police, fontSize: 22, lineHeight: 28, fontWeight: '700' },
  corps: { fontFamily: police, fontSize: ios ? 17 : 16, lineHeight: ios ? 22 : 24, fontWeight: '400' },
  corpsFort: { fontFamily: police, fontSize: ios ? 17 : 16, lineHeight: ios ? 22 : 24, fontWeight: '600' },
  secondaire: { fontFamily: police, fontSize: ios ? 15 : 14, lineHeight: 20, fontWeight: '400' },
  petit: { fontFamily: police, fontSize: ios ? 13 : 12, lineHeight: ios ? 18 : 16, fontWeight: '500' },
} as const satisfies Record<string, TextStyle>;

/** Couleurs de catégorie : celles des icônes de signalement (docs/maquettes/premium/panneaux.js). */
const CAT = {
  rouge: '#E5322B',
  bouchon: '#FF7A12',
  jaune: '#F0A400',
  ardoise: '#39424F',
  petrole: '#148A8F',
  meteo: '#2E97F2',
  parking: '#1D5FD1',
  recharge: '#0B7A61',
  carburant: '#C2570C',
  gris: '#5F5B54',
};

/** feminin : « signalée » plutôt que « signalé ». */
export const REPORT_META: Record<ReportKind, { label: string; couleur: string; feminin?: boolean }> = {
  accident: { label: 'Accident', couleur: CAT.rouge },
  bouchon: { label: 'Bouchon', couleur: CAT.bouchon },
  travaux: { label: 'Travaux', couleur: CAT.ardoise },
  zone_danger: { label: 'Zone de danger', couleur: CAT.rouge, feminin: true },
  danger: { label: 'Danger', couleur: CAT.jaune },
  objet: { label: 'Objet sur la voie', couleur: CAT.jaune },
  vehicule: { label: 'Véhicule arrêté', couleur: CAT.petrole },
  vehicule_bascote: { label: 'Véhicule sur le bas-côté', couleur: CAT.petrole },
  nid: { label: 'Nid-de-poule', couleur: CAT.jaune },
  animal: { label: 'Animal', couleur: CAT.jaune },
  feu: { label: 'Feu en panne', couleur: CAT.jaune },
  route_fermee: { label: 'Route fermée', couleur: CAT.rouge, feminin: true },
  voie: { label: 'Voie bloquée', couleur: CAT.rouge, feminin: true },
  meteo: { label: 'Météo', couleur: CAT.meteo, feminin: true },
  verglas: { label: 'Verglas', couleur: CAT.meteo },
  inondation: { label: 'Inondation', couleur: CAT.meteo, feminin: true },
  neige: { label: 'Neige non déneigée', couleur: CAT.meteo, feminin: true },
  brouillard: { label: 'Brouillard', couleur: CAT.meteo },
  place_liberee: { label: 'Place libérée', couleur: CAT.parking, feminin: true },
  borne_hs: { label: 'Borne hors service', couleur: CAT.gris, feminin: true },
  borne_bloquee: { label: 'Borne bloquée par un thermique', couleur: CAT.recharge, feminin: true },
  station_sec: { label: 'Station à sec', couleur: CAT.carburant, feminin: true },
  obstacle: { label: 'Obstacle sur la route', couleur: CAT.jaune },
};

export function useTheme() {
  const dark = useColorScheme() === 'dark';
  return { c: dark ? sombre : clair, dark };
}
