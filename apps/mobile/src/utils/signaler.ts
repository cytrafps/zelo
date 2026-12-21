import type { ReportKind } from '@/api/zelo';

/** En roulant (maquette epure.html V2) : huit cases visibles d'un coup, chacune envoie en un appui. */
export const CASES = ['accident', 'bouchon', 'travaux', 'danger', 'vehicule', 'route_fermee', 'meteo', 'zone_danger'] as const satisfies readonly ReportKind[];

/** Après l'appui, ce qu'on peut préciser tant que rien n'est parti. Sans réponse, le type général part tel quel. */
export const PRECISER: Partial<Record<ReportKind, readonly ReportKind[]>> = {
  danger: ['objet', 'animal', 'nid', 'feu'],
  vehicule: ['vehicule_bascote'],
  route_fermee: ['voie'],
  meteo: ['verglas', 'brouillard', 'inondation', 'neige'],
};

/** À l'arrêt, depuis la fiche du lieu ; « Place libérée » est proposée en repartant. */
export const FICHE = {
  charge: ['borne_hs', 'borne_bloquee'],
  fuel: ['station_sec'],
} as const satisfies Record<string, readonly ReportKind[]>;

/** Délai pour annuler ou préciser avant l'envoi. */
export const UNDO_MS = 5000;
