import { requireOptionalNativeModule, type EventSubscription } from 'expo';

/** Une notification suivie (Live Update d'Android 16, notification ordinaire avant). */
export type LiveUpdate = {
  kind: 'stationnement' | 'trajet';
  title: string;
  text: string;
  /** Puce de la barre d'état, Android 16 : la distance de la prochaine manœuvre. */
  chip?: string;
  /** Échéance (ms) : la notification décompte seule jusqu'à elle. */
  endsAt?: number;
  /** La notification disparaît d'elle-même à cette heure (ms). */
  timeoutAt?: number;
  promoted?: boolean;
  /** `value` sur `max` ; `points` : repères (alerte, fin) sur la même échelle. */
  progress?: { max: number; value: number; points?: number[] };
  actions?: { id: string; label: string }[];
};

type Native = {
  show(u: LiveUpdate): void;
  clear(kind: LiveUpdate['kind']): void;
  takeAction(kind: LiveUpdate['kind']): string | null;
  addListener(event: 'onLiveAction', listener: (e: { action: string }) => void): EventSubscription;
};

// Android seulement ; ailleurs, rien n'est affiché.
const native = requireOptionalNativeModule<Native>('ZeloLive');

export const showLive = (u: LiveUpdate) => native?.show(u);

export const clearLive = (kind: LiveUpdate['kind']) => native?.clear(kind);

/**
 * Boutons de la notification `kind` : « prolonger », « arreter »… L'action qui a lancé l'app est
 * rendue une fois au montage, puis chaque nouvelle à l'écouteur.
 */
export function onLiveAction(kind: LiveUpdate['kind'], listener: (action: string) => void) {
  const prefix = `${kind}:`;
  const first = native?.takeAction(kind);
  if (first) listener(first.slice(prefix.length));
  const sub = native?.addListener('onLiveAction', (e) => {
    if (e.action.startsWith(prefix)) listener(e.action.slice(prefix.length));
  });
  return () => sub?.remove();
}
