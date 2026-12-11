import { Storage } from 'expo-sqlite/kv-store';

import { currentId, type StoredId } from './device-id';

const KEY = 'zelo.appareil';

/**
 * Identifiant anonyme de l'appareil, tiré au hasard et gardé localement, renouvelé tous les 30 jours
 * (#284). Il sert seulement à compter un vote par appareil et par signalement (le serveur n'en garde
 * qu'une empreinte, ADR 0023) ; il n'est lié à aucun compte ni à aucune donnée personnelle.
 */
let cached: StoredId | null = null;

export function deviceId(): string {
  const now = Date.now();
  const next = currentId(cached ? JSON.stringify(cached) : Storage.getItemSync(KEY), now);
  if (next.changed) Storage.setItemSync(KEY, JSON.stringify({ id: next.id, since: next.since }));
  cached = { id: next.id, since: next.since };
  return next.id;
}

/** Après « Tout effacer » (#285) : la clé est partie, le prochain appel tire un nouvel identifiant. */
export function forgetDeviceId() {
  cached = null;
}
