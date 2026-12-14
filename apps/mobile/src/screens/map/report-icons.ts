import type { ImageSourcePropType } from 'react-native';

import type { ReportKind } from '@/api/zelo';

/** Objets 3D de la maquette V4 (Blender, docs/maquettes/signaler/icones3d), 216 px. */
export const ICON: Record<ReportKind | 'route', ImageSourcePropType> = {
  accident: require('../../../assets/signaler/accident.webp'),
  bouchon: require('../../../assets/signaler/bouchon.webp'),
  travaux: require('../../../assets/signaler/travaux.webp'),
  zone_danger: require('../../../assets/signaler/zone_danger.webp'),
  danger: require('../../../assets/signaler/danger.webp'),
  objet: require('../../../assets/signaler/objet.webp'),
  vehicule: require('../../../assets/signaler/vehicule.webp'),
  vehicule_bascote: require('../../../assets/signaler/vehicule_bascote.webp'),
  nid: require('../../../assets/signaler/nid.webp'),
  animal: require('../../../assets/signaler/animal.webp'),
  feu: require('../../../assets/signaler/feu.webp'),
  route: require('../../../assets/signaler/route.webp'),
  route_fermee: require('../../../assets/signaler/route_fermee.webp'),
  voie: require('../../../assets/signaler/voie.webp'),
  meteo: require('../../../assets/signaler/meteo.webp'),
  verglas: require('../../../assets/signaler/verglas.webp'),
  inondation: require('../../../assets/signaler/inondation.webp'),
  neige: require('../../../assets/signaler/neige.webp'),
  brouillard: require('../../../assets/signaler/brouillard.webp'),
  place_liberee: require('../../../assets/signaler/place_liberee.webp'),
  borne_hs: require('../../../assets/signaler/borne_hs.webp'),
  borne_bloquee: require('../../../assets/signaler/borne_bloquee.webp'),
  station_sec: require('../../../assets/signaler/station_sec.webp'),
  obstacle: require('../../../assets/signaler/danger.webp'),
};
