/** Toutes les données que Zelo garde sur le téléphone sont sous ce préfixe (stockage local). */
export const PREFIXE = 'zelo.';

/** Ce que « Tout effacer » touche, injecté pour être testé sans le téléphone. */
export type Effaceur = {
  /** Clés du stockage local. */
  cles(): string[];
  retirer(cle: string): void;
  /** Arrête le suivi du guidage s'il tourne. */
  arreterGuidage(): Promise<unknown>;
  /** Alertes de stationnement programmées et notifications affichées. */
  annulerNotifications(): Promise<unknown>;
  /** Voiture Bluetooth retenue et événements de connexion pas encore lus (module natif). */
  oublierVoiture(): void;
  /** Cartes gardées hors ligne : leur zone dit où l'on habite. */
  supprimerCartes(): Promise<unknown>;
  /** Oublie l'identifiant d'appareil gardé en mémoire : le prochain sera tiré au hasard (#284). */
  oublierAppareil(): void;
};

/**
 * « Tout effacer de ce téléphone » (#285) : rien de ce que Zelo a noté ne survit. Le guidage et
 * les alertes s'arrêtent d'abord, pour qu'aucun d'eux ne réécrive une clé juste après. Un échec
 * sur l'un n'empêche pas l'effacement du reste. Renvoie le nombre de clés effacées.
 */
export async function effacerTout(e: Effaceur): Promise<number> {
  await Promise.allSettled([e.arreterGuidage(), e.annulerNotifications(), e.supprimerCartes()]);
  try {
    e.oublierVoiture();
  } catch {
    // Module natif absent (iOS, web) : rien à oublier.
  }
  const cles = e.cles().filter((k) => k.startsWith(PREFIXE));
  for (const k of cles) e.retirer(k);
  e.oublierAppareil();
  return cles.length;
}
