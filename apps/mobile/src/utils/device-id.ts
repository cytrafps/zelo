// Identifiant d'appareil tournant (#284) : sans dépendance, testé avec `npm test`.

/** Un nouvel identifiant tous les 30 jours : plus rien ne relie ce que le téléphone envoie d'un mois à l'autre. */
export const ROTATION_MS = 30 * 24 * 3600_000;

export type StoredId = { id: string; since: number };

/** 32 caractères hexadécimaux. Pas besoin d'aléa cryptographique : l'identifiant n'est pas un secret. */
export const freshId = () => Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join('');

/**
 * L'identifiant à utiliser à `now`, à partir de ce qui est stocké (null, l'ancien format : l'identifiant
 * seul, ou le JSON { id, since }). Renvoie `changed` quand il faut réécrire le stockage.
 */
export function currentId(raw: string | null, now: number, fresh: () => string = freshId): StoredId & { changed: boolean } {
  let stored: StoredId | null = null;
  if (raw?.startsWith('{')) {
    try {
      const v = JSON.parse(raw) as Partial<StoredId>;
      if (typeof v.id === 'string' && /^[0-9a-f]{32}$/.test(v.id) && typeof v.since === 'number') stored = { id: v.id, since: v.since };
    } catch {
      // illisible : on repart d'un identifiant neuf
    }
  } else if (raw && /^[0-9a-f]{32}$/.test(raw)) {
    // Ancien format, sans date : l'horloge démarre maintenant, pas de rotation surprise au premier lancement.
    return { id: raw, since: now, changed: true };
  }
  // Une date dans le futur (horloge du téléphone reculée) compte comme expirée.
  if (stored && stored.since <= now && now - stored.since < ROTATION_MS) return { ...stored, changed: false };
  return { id: fresh(), since: now, changed: true };
}
