import type { Donnees, Source } from './api';
import type { NomIcone } from './dessins';

type Fiche = { nom: string; icone: NomIcone; unite: string; origine: string; tache?: boolean; ailleurs?: string };

/**
 * Les collectes de l'API (services/api/cmd/api/main.go), dans l'ordre de l'écran. tache : un calcul ou un ménage, pas
 * une donnée. ailleurs : l'API ne fait que lire sa date, elle ne peut donc pas la relancer.
 */
const FICHES: Record<string, Fiche> = {
  lieux: { nom: 'Restaurants et commerces', icone: 'restaurant', unite: 'lieux', origine: 'OpenStreetMap' },
  bornes_dynamique: { nom: 'Bornes libres ou occupées', icone: 'bolt', unite: 'prises', origine: 'transport.data.gouv.fr' },
  carburant: { nom: 'Prix du carburant', icone: 'local_gas_station', unite: 'stations', origine: 'prix-carburants.gouv.fr' },
  bornes_statique: { nom: 'Bornes de recharge', icone: 'ev_station', unite: 'prises', origine: 'transport.data.gouv.fr' },
  parkings: { nom: 'Parkings', icone: 'local_parking', unite: 'parkings', origine: 'OpenStreetMap' },
  tarifs: { nom: 'Tarifs des parkings', icone: 'payments', unite: 'parkings', origine: 'Sites des exploitants' },
  feux_stops: { nom: 'Feux et stops', icone: 'traffic', unite: 'feux et stops', origine: 'OpenStreetMap' },
  peages: { nom: 'Péages', icone: 'toll', unite: 'postes', origine: 'OpenStreetMap, APRR, Sanef' },
  aires: { nom: 'Aires d’autoroute', icone: 'rest_area', unite: 'aires', origine: 'OpenStreetMap' },
  panneaux_vitesse: { nom: 'Panneaux de vitesse', icone: 'speed', unite: 'panneaux', origine: 'Sécurité routière' },
  fermetures: { nom: 'Rues fermées', icone: 'do_not_disturb_on', unite: 'arrêtés', origine: 'DiaLog' },
  evenements_routes: { nom: 'Routes nationales', icone: 'campaign', unite: 'événements', origine: 'Bison Futé' },
  zones_danger: { nom: 'Zones de danger', icone: 'campaign', unite: 'emplacements', origine: 'Ministère de l’Intérieur' },
  zfe: { nom: 'Zones à faibles émissions', icone: 'eco', unite: 'zones', origine: 'data.gouv.fr' },
  vigilance: { nom: 'Vigilance météo', icone: 'thunderstorm', unite: 'alertes', origine: 'Météo-France' },
  transports: { nom: 'Tram et bus de Reims', icone: 'tram', unite: 'arrêts', origine: 'transport.data.gouv.fr' },
  carte_valhalla: {
    nom: 'Carte des routes',
    icone: 'route',
    unite: '',
    origine: 'OpenStreetMap',
    ailleurs: 'Construite chaque semaine par GitHub, puis envoyée au serveur.',
  },
  fiabilite_operateurs: { nom: 'Fiabilité des bornes', icone: 'monitoring', unite: '', origine: 'Calcul de Zelo', tache: true },
  durees_bornes: { nom: 'Durée des recharges', icone: 'monitoring', unite: '', origine: 'Calcul de Zelo', tache: true },
  purge_signalements: { nom: 'Signalements expirés', icone: 'cleaning_services', unite: 'effacés', origine: 'Ménage de la base', tache: true },
  purge_historique_bornes: { nom: 'Historique des bornes', icone: 'cleaning_services', unite: 'lignes effacées', origine: 'Ménage de la base', tache: true },
  purge_historique_carburant: {
    nom: 'Historique du carburant',
    icone: 'cleaning_services',
    unite: 'lignes effacées',
    origine: 'Ménage de la base',
    tache: true,
  },
  purge_journaux: { nom: 'Journaux', icone: 'cleaning_services', unite: 'lignes effacées', origine: 'Ménage de la base', tache: true },
};
const ORDRE = Object.keys(FICHES);

/** Une collecte ajoutée à l'API s'affiche aussitôt, sous son nom technique. */
export const ficheDe = (source: string): Fiche => FICHES[source] ?? { nom: source, icone: 'database', unite: 'éléments', origine: 'Inconnue' };
/** Quand cette donnée a changé : sa dernière lecture, ou sa construction si elle se fait ailleurs. */
export const dateDe = (s: Source, d: Donnees) => (ficheDe(s.source).ailleurs ? d.serveur.mapAt : s.okAt);
export const nomSource = (source: string) => ficheDe(source).nom;

const GRAVITE = { manquante: 0, en_retard: 1, en_cours: 2, a_jour: 2 };
const rang = (s: Source) => (ORDRE.indexOf(s.source) + 1 || ORDRE.length + 1) + 100 * GRAVITE[s.state];
/** Ce qui manque d'abord, puis l'ordre de l'écran. */
export const ranger = (l: Source[]) => [...l].sort((a, b) => rang(a) - rang(b));

const nb = new Intl.NumberFormat('fr-FR');
export const nombre = (n: number) => nb.format(n);

export function volume(s: Source) {
  const f = ficheDe(s.source);
  if (s.source === 'carte_valhalla') return 'France entière';
  if (!f.unite || s.items === null) return '';
  return `${nombre(s.items)} ${f.unite}`;
}

export function rythme({ source, everyS }: Source) {
  if (ficheDe(source).ailleurs) return 'Chaque semaine';
  if (everyS % 604_800 === 0) return everyS === 604_800 ? 'Chaque semaine' : `Toutes les ${everyS / 604_800} semaines`;
  if (everyS % 86_400 === 0) return everyS === 86_400 ? 'Chaque jour' : `Tous les ${everyS / 86_400} jours`;
  if (everyS % 3600 === 0) return everyS === 3600 ? 'Chaque heure' : `Toutes les ${everyS / 3600} h`;
  return `Toutes les ${Math.round(everyS / 60)} min`;
}
