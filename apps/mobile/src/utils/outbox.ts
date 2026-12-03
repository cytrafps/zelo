// File d'attente des envois faits sans réseau (parking souterrain, zone blanche) : signalements et
// réponses « elle marche ? ». Sans dépendance, testé avec `npm test`.

/** Un envoi en attente : ce qu'on envoie, plus quand il a été fait et quand le réessayer. */
export type Queued<T> = T & { at: number; tries: number; nextAt: number };
export type Pending<K extends string = string> = Queued<{ kind: K; lat: number; lon: number }>;

/** Passé ce délai, un signalement ne décrit plus la route : on l'abandonne plutôt que de l'envoyer en retard. */
export const MAX_AGE_MS = 15 * 60_000;
const FIRST_RETRY_MS = 5_000;
const MAX_RETRY_MS = 2 * 60_000;

export const enqueue = <T>(queue: readonly Queued<T>[], p: T, now: number): Queued<T>[] => [
  ...queue,
  { ...p, at: now, tries: 0, nextAt: now },
];

/** Signalements encore valables : à envoyer maintenant (`due`) et à garder (`keep`, rangés pour plus tard). */
export function split<T>(queue: readonly Queued<T>[], now: number) {
  const fresh = queue.filter((p) => now - p.at < MAX_AGE_MS);
  return { due: fresh.filter((p) => p.nextAt <= now), keep: fresh.filter((p) => p.nextAt > now) };
}

/** Nouvel essai plus tard, de plus en plus espacé : 5 s, 10 s, 20 s… jusqu'à 2 min. */
export const retryLater = <T>(p: Queued<T>, now: number): Queued<T> => ({
  ...p,
  tries: p.tries + 1,
  nextAt: now + Math.min(MAX_RETRY_MS, FIRST_RETRY_MS * 2 ** p.tries),
});

/**
 * Un échec vaut d'être réessayé : pas de réponse (status null), serveur en panne (5xx), trop de
 * requêtes (429) ou délai dépassé (408). Les autres refus (400, 422…) ne passeront pas mieux plus tard.
 */
export const retryable = (status: number | null) => status === null || status >= 500 || status === 429 || status === 408;

/** Prochain essai (ms), ou null si la file est vide. */
export const nextAttempt = (queue: readonly Queued<unknown>[]) => (queue.length ? Math.min(...queue.map((p) => p.nextAt)) : null);
