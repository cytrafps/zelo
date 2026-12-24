// Annonces d'un événement sur le trajet, aux distances de l'arrêté du 24 mars 2026, art. 5 (#223) :
// présence de secours ou d'un personnel d'intervention, zone d'accident non sécurisée.
//
// Une annonce par seuil franchi, jamais deux fois le même ; la première rappelle la consigne de
// l'art. R412-11-1 ; la dernière s'accompagne d'un son ; l'information reste affichée de la
// première annonce jusqu'au passage du véhicule à hauteur de l'événement.

export type RoadKind = 'autoroute' | 'horsAgglo' | 'agglo';

/** Distances d'annonce en mètres, de la première à la dernière. */
export const SEUILS: Record<RoadKind, readonly number[]> = {
  autoroute: [1000, 400, 100],
  horsAgglo: [500, 100],
  agglo: [100, 50],
};

/** Consigne de l'art. R412-11-1, dite avec la première annonce. */
export const CONSIGNE = 'Ralentissez, changez de voie si possible, sinon écartez la voiture sans quitter la voie';

export type Annonce = {
  /** Seuil franchi, en mètres. */
  seuil: number;
  /** Première annonce : la consigne l'accompagne. */
  consigne: boolean;
  /** Dernière annonce : un message sonore l'accompagne. */
  son: boolean;
};

export type Etat = {
  /** Plus petit seuil déjà annoncé ; Infinity : rien n'est encore annoncé. */
  annonce: number;
  /** Le véhicule est passé à hauteur de l'événement : plus rien ne s'affiche. */
  passe: boolean;
};

export const DEBUT: Etat = { annonce: Infinity, passe: false };

/**
 * Avance d'une position. `reste` : distance le long du trajet jusqu'à l'événement (négative une
 * fois dépassé). `route` : la route sous la voiture ; ses seuils valent pour cette position, si
 * bien qu'un passage de la ville à la route garde ce qui a déjà été dit.
 *
 * Quand l'événement est connu tard (sous plusieurs seuils à la fois), une seule annonce est faite,
 * au plus petit seuil franchi : elle porte la consigne, et le son si c'est le dernier seuil.
 */
export function avancer(e: Etat, reste: number, route: RoadKind): { etat: Etat; annonce: Annonce | null; visible: boolean } {
  if (e.passe || reste <= 0) return { etat: { ...e, passe: true }, annonce: null, visible: false };
  const seuils = SEUILS[route];
  const franchis = seuils.filter((s) => reste <= s && s < e.annonce);
  if (franchis.length === 0) return { etat: e, annonce: null, visible: e.annonce !== Infinity };
  const seuil = Math.min(...franchis);
  const annonce = { seuil, consigne: e.annonce === Infinity, son: seuil === seuils[seuils.length - 1] };
  return { etat: { annonce: seuil, passe: false }, annonce, visible: true };
}
