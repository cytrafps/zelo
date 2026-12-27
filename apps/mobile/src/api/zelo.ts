// Client de l'API Zelo (services/api). Les formes suivent services/api/internal/store.
import { deviceId } from '@/utils/device';
import { fetchWithin } from '@/utils/net';
import type { LatLon } from '@/utils/geo';
import type { RoadEvent, WeatherSegment } from '@/utils/dangers';
import type { Lieu } from '@/utils/recherche';
import type { Route } from '@/utils/route';
import type { EvModel } from '@/utils/ev';
import type { Fermeture } from '@/utils/partir';
import type { Trust } from '@/utils/trust';
import type { Fiche } from '@/utils/vehicules';
import type { Zone } from '@/utils/zfe';

export const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:8080').replace(/\/$/, '');
export const LIVE_URL = API_URL.replace(/^http/, 'ws') + '/v1/live';

export type BBox = [west: number, south: number, east: number, north: number];

export type FuelStation = {
  id: string;
  lat: number;
  lon: number;
  address: string;
  city: string;
  /** Carburants disponibles : un carburant en rupture n'y figure pas. */
  prices: Record<string, number>;
  /** Carburants en rupture de stock, avec le début de la rupture (absent sur une ancienne API). */
  outOfStock?: Record<string, string>;
  /** Date de chaque prix de `prices` : le flux date chaque carburant à part (absent sur une ancienne API). */
  pricedAt?: Record<string, string>;
  updatedAt: string;
  /** Délivre du carburant maintenant ; null si les horaires du moment ne sont pas publiés (absent sur une ancienne API). */
  open?: boolean | null;
  /** Automate 24/24 : carburant disponible même boutique fermée. */
  automate?: boolean;
  /** Prochaine ouverture d'une station fermée, si ses horaires la donnent. */
  opensAt?: string | null;
};

export type ChargeStation = {
  id: string;
  name: string;
  operator: string;
  lat: number;
  lon: number;
  maxPowerKw: number;
  sockets: string[];
  total: number;
  /** null : aucun état publié depuis 24 h. */
  available: number | null;
  /** Points déclarés hors service (même fraîcheur) ; null sans état, absent d'une ancienne API. */
  outOfOrder?: number | null;
  observedAt: string | null;
  /** Prix annoncé par l'opérateur ; null s'il ne le publie pas lisiblement. */
  price: { free: boolean; kwh: number; from: boolean } | null;
  /** Au moins un point se paie par carte bancaire à la borne (absent sur une ancienne API). */
  card?: boolean;
  /** Tous les points en « accès réservé » (clients, flotte) : pas pour le public. */
  reserved: boolean;
  /** Accessible en fauteuil ; null : inconnu. */
  pmr: boolean | null;
  /** Hauteur maximale (m), null si non publiée. */
  maxHeight: number | null;
  /** Adaptée aux scooters et motos électriques. */
  twoWheels: boolean;
  placement: '' | 'voirie' | 'parking' | 'parking-clients' | 'recharge-rapide';
  bookable: boolean;
  /** Moteur de confiance résumé par station (ADR 0022) ; absent d'une ancienne API. */
  trust?: Trust;
};

/** Un point de charge et ce qu'en dit le moteur de confiance. */
export type ChargePoint = {
  id: string;
  powerKw: number;
  sockets: string[];
  /** Part des annonces de l'opérateur confirmées sur le terrain. */
  operatorReliability: number;
  /** Preuves terrain derrière operatorReliability ; peu nombreuses, le taux est surtout la moyenne européenne. */
  operatorChecks?: number;
  trust: Trust;
};

export type Parking = {
  id: string;
  name: string;
  operator: string;
  kind: 'surface' | 'multi-storey' | 'underground' | 'street';
  lat: number;
  lon: number;
  capacity: number | null;
  disabled: number | null;
  charging: number | null;
  /** null : non renseigné dans OpenStreetMap. */
  fee: boolean | null;
  /** Hauteur maximale en mètres. */
  maxHeight: number | null;
  openingHours: string;
  parkRide: boolean;
  /** car : parking ; moto : places deux-roues motorisés ; bike : arceaux vélo. */
  vehicle: Vehicle;
  /** Abrité (vélos, motos). */
  covered: boolean;
  /** Tarifs relevés sur le site de l'exploitant ; null si non relevés. */
  tariff: Tariff | null;
  /** Plateforme où le parking se réserve à l'avance ; null sinon, absent d'une API plus ancienne. */
  booking?: Booking | null;
};

/** Réservation à l'avance (maquette reserver.html) : Zelo ouvre la page, il ne réserve ni n'encaisse. */
export type Booking = {
  platform: string;
  url: string;
  /** Horaires, quand OpenStreetMap ne les donne pas. */
  hours?: string;
  /** Fermeture de nuit : la voiture reste enfermée. */
  night?: string;
  /** Entrée, quand l'adresse de la plateforme trompe. */
  entrance?: string;
  checked: string;
};

export type Tariff = {
  /** Minutes offertes. */
  free: number;
  /** Prix (centimes) pour 1 h, 3 h, 24 h. */
  prices: { minutes: number; cents: number }[];
  /** Prix pour les durées sur place de l'aperçu (1 h, 2 h, 2 h 30, 3 h, 4 h) ; absent d'une API plus ancienne. */
  stays?: { minutes: number; cents: number }[];
  source: string;
  /** Date du relevé (AAAA-MM-JJ). */
  checked: string;
};

/** Types acceptés par l'API (V4, ADR 0027). `obstacle` : ancien type, encore affiché. */
export const REPORT_KINDS = [
  'accident',
  'bouchon',
  'travaux',
  'zone_danger',
  'danger',
  'objet',
  'vehicule',
  'vehicule_bascote',
  'nid',
  'animal',
  'feu',
  'route_fermee',
  'voie',
  'meteo',
  'verglas',
  'inondation',
  'neige',
  'brouillard',
  'place_liberee',
  'borne_hs',
  'borne_bloquee',
  'station_sec',
  'obstacle',
] as const;
export type ReportKind = (typeof REPORT_KINDS)[number];

export type Report = {
  id: number;
  kind: ReportKind;
  lat: number;
  lon: number;
  createdAt: string;
  expiresAt: string;
  /** Votes « toujours là » (le signalement initial n'en fait pas partie). */
  confirmations: number;
  denials: number;
  /** Zone de danger : longueur de la section autour du point (lui-même tiré au hasard), en mètres. */
  zoneM?: number;
};

/** « report » : nouveau ou mis à jour (votes) ; « report_removed » : retiré après des « plus là ». */
export type LiveEvent =
  | { type: 'report'; report: Report }
  | { type: 'report_removed'; id: number }
  /** Battement du serveur toutes les 25 s : prouve que la connexion vit. */
  | { type: 'hb' }
  /** Le serveur a pu perdre des événements (base reconnectée) : recharger les signalements. */
  | { type: 'resync' };

export class ApiError extends Error {
  readonly status: number;
  /** Erreur nommée par l'API (« hors_zone ») et la zone couverte, si elle les donne. */
  readonly code: string | null;
  readonly zone: string | null;
  constructor(status: number, message: string, code: string | null = null, zone: string | null = null) {
    super(message);
    this.status = status;
    this.code = code;
    this.zone = zone;
  }
}

async function request<T>(path: string, init: RequestInit = {}, anonymous = false, ms?: number): Promise<T> {
  // L'identifiant de l'appareil ne sert qu'aux signalements et aux votes : envoyé avec un
  // itinéraire ou une météo, il relierait départs et arrivées d'une même personne.
  const headers: Record<string, string> = { Accept: 'application/json', 'Content-Type': 'application/json' };
  if (init.method === 'POST' && !anonymous) headers['X-Zelo-Device'] = deviceId();
  return fetchWithin(API_URL + path, { ...init, headers }, async (res) => {
    const body = await res.json().catch(() => null);
    if (!res.ok) throw new ApiError(res.status, body?.error ?? `HTTP ${res.status}`, body?.code ?? null, body?.zone || null);
    return body as T;
  }, ms);
}

const list = <T>(path: string, bbox: BBox, signal?: AbortSignal) =>
  request<{ items: T[] }>(`${path}${path.includes('?') ? '&' : '?'}bbox=${bbox.join(',')}`, { signal }).then((r) => r.items);

export const getFuelStations = (b: BBox, s?: AbortSignal) => list<FuelStation>('/v1/fuel-stations', b, s);
/** Accidents, véhicules arrêtés, chantiers… des routes nationales, publiés par la DIR (Bison Futé). */
export const getRoadEvents = (b: BBox, s?: AbortSignal) => list<RoadEvent>('/v1/road-events', b, s);
/** Tronçons du tracé où la météo est dangereuse ; envoyé sans l'identifiant de l'appareil. */
export const getRouteConditions = (coordinates: [number, number][], signal?: AbortSignal) =>
  request<{ segments: WeatherSegment[]; checkedM: number; complete: boolean }>(
    '/v1/route/conditions',
    { method: 'POST', body: JSON.stringify({ coordinates }), signal },
    true,
  );
export const getChargeStations = (b: BBox, s?: AbortSignal) => list<ChargeStation>('/v1/charge-stations', b, s);
export const getChargePoints = (station: string, signal?: AbortSignal) =>
  request<{ items: ChargePoint[] }>(`/v1/charge-stations/${encodeURIComponent(station)}/points`, { signal }).then((r) => r.items);
/** Parkings voiture par défaut ; `vehicle` : places motos (moto) ou arceaux vélo (bike). */
export const getParkings = (b: BBox, s?: AbortSignal, vehicle: Vehicle = 'car') =>
  list<Parking>(vehicle === 'car' ? '/v1/parkings' : `/v1/parkings?vehicle=${vehicle}`, b, s);
export const getReports = (b: BBox, s?: AbortSignal) => list<Report>('/v1/reports', b, s);
/** Rues fermées publiées dans DiaLog dans la zone, pas encore terminées. */
export const getClosures = (b: BBox, s?: AbortSignal) => list<Fermeture>('/v1/closures', b, s);
/** Le temps à l'arrivée : pluie (plus de 0,2 mm en un quart d'heure), froid (1 °C ou moins). */
export type Outlook = { rain: boolean; cold: boolean; temperature: number; rainMm: number };

/** Vigilance Météo-France en cours dans le département (à partir du jaune). */
export type Vigilance = { color: 'jaune' | 'orange' | 'rouge'; level: number; phenomena: string[]; department: string };

/** Météo à `at` vers l'heure `time` (ms) : prévision (null sans) et vigilance (null si verte). */
export const getWeather = (at: LatLon, time: number, signal?: AbortSignal) =>
  request<{ outlook: Outlook | null; vigilance: Vigilance | null }>(
    `/v1/weather?at=${at.lat},${at.lon}&time=${Math.round(time / 1000)}`,
    { signal },
  );

/** Prix moyen d'un carburant aujourd'hui sur la zone (prix officiels) ; null sans station qui le vend. */
export const getFuelPrice = (b: BBox, fuel: string, signal?: AbortSignal) =>
  list<{ day: string; avg: number; stations: number }>(`/v1/fuel-trend?fuel=${fuel}&days=1`, b, signal).then((d) => d.at(-1) ?? null);

/** Voitures électriques (Open EV Data) : batterie et consommation, pour estimer l'autonomie. */
export const getEvModels = () => request<{ updated: string; models: EvModel[] }>('/v1/ev-models').then((r) => r.models);

/**
 * Fiche du modèle désigné par les cases K et D.2 de la carte grise (ADR 0038). Rien d'autre ne part :
 * ni plaque, ni numéro de série, ni titulaire.
 */
export const getVehicule = (k: string, d2: string, signal?: AbortSignal) =>
  request<Fiche>(`/v1/vehicules?k=${encodeURIComponent(k)}&d2=${encodeURIComponent(d2)}`, { signal }, false, 25_000);

/** Zones à faibles émissions qui touchent la zone, en vigueur ou à venir. */
export const getZones = (b: BBox, s?: AbortSignal) => list<Zone>('/v1/zfe', b, s);

/** Un signalement du même type à moins de 150 m n'est pas dupliqué : il est confirmé et renvoyé. */
/** Zone de danger : la route sous la voiture fixe la longueur de la section, le cap la place. */
export type ReportContext = { road?: 'autoroute' | 'horsAgglo' | 'agglo'; heading?: number };

export const postReport = (kind: ReportKind, lat: number, lon: number, ctx: ReportContext = {}) =>
  request<Report>('/v1/reports', {
    method: 'POST',
    body: JSON.stringify(kind === 'zone_danger' ? { kind, lat, lon, ...ctx } : { kind, lat, lon }),
  });

/** Réponse à « elle marche ? » (#160) : ce qu'un conducteur constate sur un point de charge. */
export type ConfirmationKind = 'marche' | 'en_panne' | 'paiement_refuse' | 'libre' | 'occupee';

/** Le point réévalué par le moteur. Un renvoi (file hors ligne, double appui) n'est pas compté deux fois. */
export const postConfirmation = (pointId: string, kind: ConfirmationKind) =>
  request<ChargePoint | null>('/v1/confirmations', { method: 'POST', body: JSON.stringify({ pointId, kind }) });

/** « Toujours là » (up) ou « Plus là ». 409 : c'est ton propre signalement. */
export const voteReport = (id: number, up: boolean) =>
  request<{ report: Report; removed: boolean }>(`/v1/reports/${id}/votes`, { method: 'POST', body: JSON.stringify({ up }) });

/** Arrêt de tram ou de bus. */
export type TransitStop = { id: string; name: string; lat: number; lon: number };

export type TransitLine = { id: string; name: string; mode: 'tram' | 'bus'; color: string; textColor: string };

/** Un tronçon en tram ou en bus, ou une correspondance à pied (`line` absent). Heures ISO. */
export type TransitLeg = {
  line?: TransitLine;
  headsign?: string;
  from: TransitStop;
  to: TransitStop;
  depart: string;
  arrive: string;
  stops?: number;
  /** Heures du temps réel (sinon : horaires théoriques). */
  realtime?: boolean;
};

/** Du parking relais à la destination ; `arrive` compte la marche finale (à vol d'oiseau). */
export type Journey = { legs: TransitLeg[]; arrive: string; boardWalk: number; finalWalk: number };

/** Se garer au parking relais, puis tram ou bus (correspondances comprises) : prochains trajets. */
export type ParkRide = { parking: Parking; journeys: Journey[] };

/** Parkings relais vers `to` sur le chemin depuis `from`, avec les trajets des deux prochaines heures. */
export function getParkRides(to: LatLon, from: LatLon | null, signal?: AbortSignal) {
  const q = [`to=${to.lat},${to.lon}`];
  if (from) q.push(`from=${from.lat},${from.lon}`);
  return request<{ options: ParkRide[] }>(`/v1/park-ride?${q.join('&')}`, { signal }).then((r) => r.options);
}

/**
 * Restaurants, commerces et services les plus proches qui correspondent au texte. Position arrondie à environ 1 km,
 * comme pour l'IGN. 2,5 s au plus : les adresses n'attendent pas un serveur lent.
 */
export const getPlaces = (q: string, near: LatLon, signal?: AbortSignal) =>
  request<{ items: Lieu[] }>(`/v1/places?near=${near.lat.toFixed(2)},${near.lon.toFixed(2)}&q=${encodeURIComponent(q.slice(0, 80))}`, { signal }, true, 2500).then((r) => r.items);

export type Avoid = 'tolls' | 'highways';

/** Véhicule du trajet : à vélo, ni péage ni autoroute, et on s'arrête à la destination. */
export type Vehicle = 'car' | 'moto' | 'bike';

export type RouteOptions = {
  alternates?: number;
  /** Cap au départ (°) : évite de faire partir à contresens une voiture qui roule. */
  heading?: number | null;
  /** Heure de départ (ms) ; absente : maintenant. */
  depart?: number | null;
  avoid?: readonly Avoid[];
};

/** Le point est-il dans la zone que Zelo couvre (guidage, bornes, parkings) ? name : la zone dite à l'utilisateur. */
export const getZone = (lat: number, lon: number, signal?: AbortSignal) =>
  request<{ covered: boolean; name: string }>(`/v1/zone?at=${lat.toFixed(3)},${lon.toFixed(3)}`, { signal });

/** Itinéraires (Valhalla), du plus rapide au plus lent. 422 : point hors de la zone couverte (code « hors_zone »). */
export function getRoutes(
  from: { lat: number; lon: number },
  to: { lat: number; lon: number },
  mode: Vehicle | 'walk',
  opts: RouteOptions = {},
  signal?: AbortSignal,
) {
  const q = [`from=${from.lat},${from.lon}`, `to=${to.lat},${to.lon}`, `mode=${mode}`, `alternates=${opts.alternates ?? 0}`];
  if (opts.heading != null) q.push(`heading=${Math.round(opts.heading) % 360}`);
  if (opts.depart != null) q.push(`depart=${Math.floor(opts.depart / 1000)}`);
  if (opts.avoid?.length) q.push(`avoid=${opts.avoid.join(',')}`);
  return request<{ routes: Route[] }>(`/v1/route?${q.join('&')}`, { signal }).then((r) => r.routes);
}

/** Durée (s) et distance (m) en voiture vers chaque arrivée, dans l'ordre ; null sans itinéraire. Huit arrivées au plus. */
export function getDurations(from: LatLon, to: readonly LatLon[], signal?: AbortSignal) {
  const q = [`from=${from.lat},${from.lon}`, ...to.map((p) => `to=${p.lat},${p.lon}`), 'mode=car'];
  return request<{ durations: ({ duration: number; distance: number } | null)[] }>(`/v1/durations?${q.join('&')}`, { signal }).then((r) => r.durations);
}
