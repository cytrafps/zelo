// Recherche en roulant (#373, maquette recherche.html) : au-dessus de 10 km/h, la voix remplace le
// clavier. Deux seuils pour ne pas clignoter autour de 10 km/h. Sans dépendance, testé avec `npm test`.

/** Au-delà, plus de clavier (km/h). */
export const VERROU_KMH = 10;
/** En dessous, le clavier revient (km/h). */
export const LIBRE_KMH = 5;
/** Sans nouvelle position depuis ce délai, la voiture est à l'arrêt (le suivi n'envoie qu'un point tous les 20 m). */
export const ARRET_MS = 20_000;

/**
 * Faut-il remplacer le clavier par la voix ? `kmh` null : vitesse inconnue, l'état ne change pas.
 * Entre les deux seuils, l'état précédent reste.
 */
export function enRoulant(avant: boolean, kmh: number | null, ageMs: number): boolean {
  if (ageMs >= ARRET_MS) return false;
  if (kmh === null) return avant;
  if (kmh > VERROU_KMH) return true;
  if (kmh < LIBRE_KMH) return false;
  return avant;
}

/** Après le dernier point roulant, la voiture est encore là : un feu, un bouchon. */
export const EN_VOITURE_MS = 120_000;
/** Au-delà (m), la position vient du Wi-Fi ou des antennes : sa vitesse ne prouve rien. */
const PRECISION_MAX_M = 50;

/** Ce point prouve-t-il que la voiture roule ? Vitesse connue, au-dessus du verrou, et position précise. */
export const roule = (kmh: number | null, precision: number | null) => kmh !== null && kmh > VERROU_KMH && precision !== null && precision <= PRECISION_MAX_M;

/** Vitesse d'un point GPS en km/h ; null si le téléphone ne la donne pas (Android : -1 ou absente). */
export const kmhDe = (mps: number | null | undefined) => (mps == null || mps < 0 ? null : mps * 3.6);
