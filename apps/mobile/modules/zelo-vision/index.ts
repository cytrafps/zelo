import { requireNativeView, requireOptionalNativeModule, type EventSubscription } from 'expo';
import type { ComponentType } from 'react';
import type { ViewProps } from 'react-native';

export type Classe = 'voiture' | 'camion' | 'bus' | 'moto' | 'velo' | 'pieton' | 'feu' | 'stop';

/** Un objet vu par la caméra. `boite` : coordonnées normalisées dans l'image (0 à 1). */
export type Objet = {
  id: number;
  classe: Classe;
  conf: number;
  boite: [number, number, number, number];
  /** Position au sol en mètres : x à droite de la caméra, z devant. Absente pour les feux et les panneaux. */
  sol: [number, number] | null;
};

/** Ligne de la voie : x = a·z² + b·z + c, en mètres. */
export type Ligne = [number, number, number];

/** Résultat d'une image analysée. Aucune image ne quitte le module natif. */
export type Analyse = {
  t: number;
  objets: Objet[];
  voie: [Ligne | null, Ligne | null];
  ms: { prep: number; inference: number; post: number; voie: number };
};

/** Constantes de la caméra en pixels pour une image de l × haut, données par le réglage du support. */
export type Reglage = { f: number; h: number; yHorizon: number; xFuite: number; l: number; haut: number; yCapot: number };

type Native = {
  demanderPermission(): Promise<{ granted: boolean }>;
  regler(r: Reglage): void;
  demarrer(options: { acceleration?: 'gpu' | 'cpu'; cadence?: number }): Promise<void>;
  arreter(): void;
  guider(metres: number | null, sens: number): void;
  addListener(event: 'onObjets', listener: (a: Analyse) => void): EventSubscription;
  addListener(event: 'onErreur', listener: (e: { message: string }) => void): EventSubscription;
};

// Android seulement pour la version 1 : iOS aura son propre module (Core ML), avec la même interface (ADR 0014).
const native = requireOptionalNativeModule<Native>('ZeloVision');

export const visionDisponible = native !== null;

/**
 * Vue route 3D, rendue en natif (Filament) d'après ce que voit la caméra : la voiture, la voie, les véhicules,
 * les vélos et les piétons. Elle lit la vision sans passer par le JavaScript ; elle s'anime dès `demarrer()`.
 */
export const VueRoute3D: ComponentType<ViewProps> | null = native ? requireNativeView<ViewProps>('ZeloVision') : null;

export const demanderPermission = async () => (await native?.demanderPermission())?.granted ?? false;

export const regler = (r: Reglage) => native?.regler(r);

/** Démarre la caméra et la détection : 15 images/s par défaut, sur le GPU. */
export const demarrer = (options: { acceleration?: 'gpu' | 'cpu'; cadence?: number } = {}) =>
  native?.demarrer(options) ?? Promise.resolve();

export const arreter = () => native?.arreter();

/**
 * Guidage en cours pour la vue 3D : distance du prochain virage en mètres et sens (−1 gauche, 1 droite, 0 tout
 * droit). Le trajet bleu suit notre voie et tourne au virage s'il est à moins de 60 m. null : plus de trajet.
 */
export const guider = (metres: number | null, sens: -1 | 0 | 1 = 0) => native?.guider(metres, sens);

export const onAnalyse = (listener: (a: Analyse) => void) => native?.addListener('onObjets', listener);

export const onErreur = (listener: (e: { message: string }) => void) => native?.addListener('onErreur', listener);

/** Abscisse d'une ligne de la voie à la distance z, en mètres. */
export const xLigne = ([a, b, c]: Ligne, z: number) => (a * z + b) * z + c;
