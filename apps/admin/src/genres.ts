/** Les types de signalement, avec les mots de l'app (apps/mobile/src/theme.ts). */
const NOMS: Record<string, string> = {
  accident: 'Accident',
  bouchon: 'Bouchon',
  travaux: 'Travaux',
  zone_danger: 'Zone de danger',
  danger: 'Danger',
  objet: 'Objet sur la voie',
  vehicule: 'Véhicule arrêté',
  vehicule_bascote: 'Véhicule sur le bas-côté',
  nid: 'Nid-de-poule',
  animal: 'Animal',
  feu: 'Feu en panne',
  route_fermee: 'Route fermée',
  voie: 'Voie bloquée',
  meteo: 'Météo',
  verglas: 'Verglas',
  inondation: 'Inondation',
  neige: 'Neige non déneigée',
  brouillard: 'Brouillard',
  place_liberee: 'Place libérée',
  borne_hs: 'Borne hors service',
  borne_bloquee: 'Borne bloquée par un thermique',
  station_sec: 'Station à sec',
  obstacle: 'Obstacle sur la route',
};
export const nomGenre = (kind: string) => NOMS[kind] ?? 'Signalement';

/** Ce qu'une interdiction ne cache jamais (L130-11, II ; neverHidden dans services/api/internal/store/reports.go). */
const JAMAIS_CACHES = new Set(['accident', 'objet', 'obstacle', 'vehicule', 'animal', 'verglas', 'neige', 'inondation', 'brouillard', 'meteo']);
export const cachable = (kind: string) => !JAMAIS_CACHES.has(kind);

const images = import.meta.glob<string>('../../mobile/assets/signaler/*.webp', { eager: true, query: '?url', import: 'default' });
export const imageGenre = (kind: string) => images[`../../mobile/assets/signaler/${kind}.webp`] ?? images['../../mobile/assets/signaler/danger.webp']!;
