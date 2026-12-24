import { requireOptionalNativeModule, type EventSubscription } from 'expo';

/** Position donnée par le service de guidage de la voiture ; `at` (horloge du téléphone, ms) est à rendre avec la vue. */
export type VoiturePosition = { lat: number; lon: number; heading: number | null; speed: number | null; accuracy: number | null; at: number };

/** Ce que l'écran de la voiture affiche (`Vue` de `utils/moteur`), avec l'heure de la position dont il vient. */
export type VoitureVue = {
  type: number;
  sortie: number | null;
  texte: string;
  dans: number;
  puis: { type: number; sortie: number | null; texte: string } | null;
  reste: number;
  duree: number;
  vitesse: number | null;
  limite: number | null;
  lat: number;
  lon: number;
  cap: number;
  arrive: boolean;
  at: number;
};

/** Événement noté à la connexion ou à la déconnexion d'Android Auto (horodatages en ms). */
export type CarEvent =
  | { kind: 'parked'; at: number; lat?: number; lon?: number; accuracy?: number; fixAt?: number; via?: 'auto' | 'bluetooth' }
  | { kind: 'departed'; at: number; via?: 'auto' | 'bluetooth' };

/** Appareil Bluetooth appairé ; `car` : autoradio ou kit mains libres. */
export type PairedDevice = { address: string; name: string; car: boolean };

type Native = {
  setApiUrl(url: string): void;
  pairedDevices(): PairedDevice[];
  carDevice(): string | null;
  setCarDevice(address: string | null): void;
  openApp(pkg: string): boolean;
  baisserSon(): void;
  rendreSon(): void;
  takeCarEvents(): CarEvent[];
  poserStyles(clair: string, sombre: string): void;
  poserTrace(points: number[]): void;
  poserVue(vue: VoitureVue): void;
  poserMessage(texte: string): void;
  addListener(event: 'onCarEvent', listener: (e: CarEvent) => void): EventSubscription;
  addListener(event: 'onVoiturePosition', listener: (e: VoiturePosition) => void): EventSubscription;
  addListener(event: 'onVoitureArret', listener: () => void): EventSubscription;
};

// Absent sur iOS et sur le web : Android Auto n'existe que sur Android.
const native = requireOptionalNativeModule<Native>('ZeloAuto');

/** Donne l'adresse de l'API à l'écran Android Auto, qui tourne en natif, sans JavaScript. */
export const setApiUrl = (url: string) => native?.setApiUrl(url);

/** Événements pas encore lus, du plus ancien au plus récent (ils sont effacés). */
export const takeCarEvents = (): CarEvent[] => native?.takeCarEvents() ?? [];

/** Prévient à chaque connexion ou déconnexion pendant que l'app tourne. */
export const onCarEvent = (listener: (e: CarEvent) => void) => native?.addListener('onCarEvent', listener);

/** Android seulement : ailleurs, « Retenir où je me gare » n'existe pas. */
export const carBluetoothAvailable = native !== null;

/** Appareils appairés, voitures d'abord (vide sans la permission Bluetooth). */
export const pairedDevices = (): PairedDevice[] => native?.pairedDevices() ?? [];

/** Adresse de la voiture choisie, ou null : option désactivée. */
export const carDevice = (): string | null => native?.carDevice() ?? null;

export const setCarDevice = (address: string | null) => native?.setCarDevice(address);

/** Ouvre une appli installée par son nom de paquet ; false si elle n'est pas là (ou hors Android). */
export const openApp = (pkg: string): boolean => native?.openApp(pkg) ?? false;

/** Baisse la musique des autres applis le temps d'une consigne (Android) ; `rendreSon` la remet. */
export const baisserSon = () => native?.baisserSon();
export const rendreSon = () => native?.rendreSon();

/** Guidage sur l'écran de la voiture (prototype, ADR 0037) : le calcul est ici, l'affichage en natif. */
export const poserStyles = (clair: string, sombre: string) => native?.poserStyles(clair, sombre);
/** Tracé à plat : lon, lat, lon, lat… */
export const poserTrace = (points: number[]) => native?.poserTrace(points);
export const poserVue = (vue: VoitureVue) => native?.poserVue(vue);
export const poserMessage = (texte: string) => native?.poserMessage(texte);
export const onVoiturePosition = (listener: (e: VoiturePosition) => void) => native?.addListener('onVoiturePosition', listener);
export const onVoitureArret = (listener: () => void) => native?.addListener('onVoitureArret', listener);
