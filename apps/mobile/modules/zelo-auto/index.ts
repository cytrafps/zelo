import { requireOptionalNativeModule, type EventSubscription } from 'expo';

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
  ecouter(): Promise<string | null>;
  takeCarEvents(): CarEvent[];
  rappelActif(): boolean;
  reglerRappel(actif: boolean): void;
  rappelArrivee(texte: string): void;
  addListener(event: 'onCarEvent', listener: (e: CarEvent) => void): EventSubscription;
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

/** « Rien oublié à l'arrière ? » (#345) : désactivé par défaut. */
export const rappelActif = (): boolean => native?.rappelActif() ?? false;
export const reglerRappel = (actif: boolean) => native?.reglerRappel(actif);

/** Fin du guidage. Téléphone encore relié à la voiture : la notification attend la déconnexion. */
export const rappelArrivee = (texte: string) => native?.rappelArrivee(texte);

/** Ouvre une appli installée par son nom de paquet ; false si elle n'est pas là (ou hors Android). */
export const openApp = (pkg: string): boolean => native?.openApp(pkg) ?? false;

/** Baisse la musique des autres applis le temps d'une consigne (Android) ; `rendreSon` la remet. */
export const baisserSon = () => native?.baisserSon();
export const rendreSon = () => native?.rendreSon();

/** Recherche en roulant (#373) : la reconnaissance vocale du téléphone ; null si annulée ou absente. */
export const ecouter = (): Promise<string | null> => native?.ecouter() ?? Promise.resolve(null);

/** La voix n'existe que là où le module natif est présent (Android). */
export const voixDisponible = native !== null;
