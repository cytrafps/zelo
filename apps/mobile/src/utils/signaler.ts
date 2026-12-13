import type { ReportKind } from '@/api/zelo';

/** En roulant : sept tuiles (maquette Signaler V4). Trois ouvrent un second niveau. */
export const TOP = ['accident', 'bouchon', 'danger', 'travaux', 'route', 'meteo', 'zone_danger'] as const;
export type Tile = (typeof TOP)[number];

export const SUB: Partial<Record<Tile, readonly ReportKind[]>> = {
  danger: ['objet', 'vehicule', 'vehicule_bascote', 'nid', 'animal', 'feu'],
  route: ['route_fermee', 'voie'],
  meteo: ['verglas', 'inondation', 'neige', 'brouillard'],
};

/** Sans choix au second niveau, le type général part tel quel. « Route » : voie bloquée, la moins radicale. */
export const DEFAUT: Record<Tile, ReportKind> = {
  accident: 'accident',
  bouchon: 'bouchon',
  danger: 'danger',
  travaux: 'travaux',
  route: 'voie',
  meteo: 'meteo',
  zone_danger: 'zone_danger',
};

/** À l'arrêt, depuis une fiche, ou en repartant. */
export const FICHE = ['place_liberee', 'borne_hs', 'borne_bloquee', 'station_sec'] as const satisfies readonly ReportKind[];

/** Délai avant l'envoi du type général au second niveau, et pour annuler un envoi. */
export const AUTO_MS = 4000;
export const UNDO_MS = 5000;

/** Libellé d'une tuile : « Route » n'est pas un type de l'API. */
export const tileLabel = (t: Tile, label: (k: ReportKind) => string) => (t === 'route' ? 'Route' : label(DEFAUT[t]));
