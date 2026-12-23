// Géocodage de la Géoplateforme (IGN), successeur de l'API Adresse : gratuit, sans clé.
// Index « address » (Base Adresse Nationale) et « poi » (lieux : gare, cathédrale, parking…).
import { rankByProximity } from '@/utils/geo';
import { fetchWithin } from '@/utils/net';

const SEARCH_URL = 'https://data.geopf.fr/geocodage/search';

export type Place = {
  id: string;
  /** Libellé complet, pour le champ de recherche : « Gare de Reims, Reims ». */
  label: string;
  /** Ligne principale : « Gare de Reims », « 12 Rue de Vesle ». */
  name: string;
  /** Ligne secondaire : « 51100 Reims ». */
  detail: string;
  lat: number;
  lon: number;
};

type AddressProps = { _type: 'address'; id: string; label: string; name: string; postcode?: string; city?: string; type: string; score: number };
type PoiProps = { _type: 'poi'; toponym: string; postcode?: string[]; city?: string[]; score: number };
type Feature = { geometry: { coordinates: [number, number] }; properties: AddressProps | PoiProps };

function toPlace({ geometry, properties: p }: Feature) {
  const [lon, lat] = geometry.coordinates;
  if (p._type === 'poi') {
    const city = p.city?.[0] ?? '';
    const detail = [p.postcode?.[0], city].filter(Boolean).join(' ');
    return { id: `poi:${p.toponym}:${lon}:${lat}`, label: city ? `${p.toponym}, ${city}` : p.toponym, name: p.toponym, detail, lat, lon, score: p.score };
  }
  const detail = p.type === 'municipality' ? (p.postcode ?? '') : [p.postcode, p.city].filter(Boolean).join(' ');
  return { id: p.id, label: p.label, name: p.name, detail, lat, lon, score: p.score, municipality: p.type === 'municipality' };
}

export async function searchPlaces(query: string, near: { lat: number; lon: number }, signal: AbortSignal): Promise<Place[]> {
  const params = new URLSearchParams({
    q: query,
    index: 'address,poi',
    limit: '10',
    autocomplete: '1',
    // Arrondi au centième (environ 1 km) : assez pour que l'IGN favorise les résultats proches, sans
    // lui donner la position précise du conducteur à chaque lettre tapée. Le tri fin par distance
    // se fait ensuite ici, avec la vraie position (rankByProximity).
    lat: near.lat.toFixed(2),
    lon: near.lon.toFixed(2),
  });
  const { features } = await fetchWithin(`${SEARCH_URL}?${params}`, { signal, headers: { Accept: 'application/json' } }, (res) => {
    if (!res.ok) throw new Error(`géocodage : HTTP ${res.status}`);
    return res.json() as Promise<{ features: Feature[] }>;
  });
  return rankByProximity(features.map(toPlace), near, 5).map(
    (p): Place => ({ id: p.id, label: p.label, name: p.name, detail: p.detail, lat: p.lat, lon: p.lon }),
  );
}

/** Sous ce score, l'IGN a deviné plus qu'il n'a trouvé : on n'y emmène personne. */
const MIN_SCORE = 0.5;

/**
 * Le lieu d'un rendez-vous de l'agenda : la meilleure correspondance, ou null. Seule l'adresse part
 * à l'IGN, comme une recherche tapée à la main ; jamais le titre ni l'heure.
 */
export async function geocodeAddress(address: string, signal?: AbortSignal): Promise<Place | null> {
  const params = new URLSearchParams({ q: address.slice(0, 200), index: 'address,poi', limit: '1' });
  const { features } = await fetchWithin(`${SEARCH_URL}?${params}`, { signal, headers: { Accept: 'application/json' } }, (res) => {
    if (!res.ok) throw new Error(`géocodage : HTTP ${res.status}`);
    return res.json() as Promise<{ features: Feature[] }>;
  });
  const p = features[0] && toPlace(features[0]);
  return p && p.score >= MIN_SCORE ? { id: p.id, label: p.label, name: p.name, detail: p.detail, lat: p.lat, lon: p.lon } : null;
}
