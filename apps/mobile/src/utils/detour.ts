// Fiche station (maquette prix-justes.html, V6) : faut-il faire le détour, ce prix est-il encore
// vrai. Sans dépendance, testé avec `npm test`.
import { distance, type LatLon } from './geo.ts';

/** Ce que la fiche lit d'une station (forme de l'API /v1/fuel-stations). */
type Station = LatLon & { id: string; prices: Record<string, number>; pricedAt?: Record<string, string>; updatedAt: string; open?: boolean | null };

/** Plein habituel (L), réglé dans Ton véhicule. */
export const CLE_PLEIN = 'zelo.plein';
export const PLEIN_DEFAUT = 40;
export const PLEINS = [20, 30, 40, 50, 60, 70];

const JOUR = 86_400_000;
/** Au-delà, un prix s'affiche en gris et ne sert plus à comparer. */
export const JOURS_ANCIEN = 7;
/** Le trajet réel est plus long que le vol d'oiseau. */
const DETOUR_ROUTE = 1.3;
/** En dessous de cet écart net (euros), le détour revient au même : la fiche ne dit rien. */
const SEUIL = 1;

/** Date du prix d'un carburant : la sienne, sinon (ancienne API) la dernière de la station. */
export const datePrix = (s: Station, fuel: string) => s.pricedAt?.[fuel] ?? s.updatedAt;

/** Jours entiers écoulés depuis `iso`. */
export const ageJours = (iso: string, now: number) => Math.floor((now - Date.parse(iso)) / JOUR);

export const ancien = (iso: string, now: number) => ageJours(iso, now) > JOURS_ANCIEN;

/**
 * Prix utilisable pour comparer : publié, vendu (pas en rupture), de moins de 7 jours, et station
 * ouverte. `open` vaut déjà vrai pour un automate 24/24 ; inconnu (null), la station reste comparée.
 */
function prixFrais(s: Station, fuel: string, now: number) {
  const p = s.prices[fuel];
  return p === undefined || s.open === false || ancien(datePrix(s, fuel), now) ? undefined : p;
}

/**
 * Fiche d'une station fermée (#367) : la station ouverte la plus proche de `depuis` qui vend `fuel`
 * (n'importe quel carburant si `fuel` est null). Une station aux horaires inconnus (open null) compte
 * comme ouverte, comme dans le verdict.
 */
export function ouverteProche<S extends Station>(ici: S, autour: readonly S[], fuel: string | null, depuis: LatLon): { s: S; metres: number } | null {
  let best: { s: S; metres: number } | null = null;
  for (const s of autour) {
    if (s.id === ici.id || s.open === false) continue;
    if (fuel ? s.prices[fuel] === undefined : Object.keys(s.prices).length === 0) continue;
    const metres = distance(depuis, s);
    if (!best || metres < best.metres) best = { s, metres };
  }
  return best;
}

export type Verdict<S extends Station = Station> = { vaut: true; gain: number } | { vaut: false; plutot: S; metres: number };

/**
 * Comparée à la station la plus proche de `depuis` qui vend `fuel` à un prix frais : l'écart au
 * litre sur un plein, moins le carburant de l'aller-retour en plus. null quand la fiche ne doit rien
 * dire : pas de comparaison possible, cette station est déjà la plus proche, ou l'écart est sous 1 €.
 */
export function verdictDetour<S extends Station>(
  ici: S,
  autour: readonly S[],
  o: { fuel: string; litresPer100: number; plein: number; depuis: LatLon; now: number },
): Verdict<S> | null {
  const prix = prixFrais(ici, o.fuel, o.now);
  if (prix === undefined) return null;
  let ref: { s: S; p: number; d: number } | undefined;
  for (const s of autour) {
    if (s.id === ici.id) continue;
    const p = prixFrais(s, o.fuel, o.now);
    const d = distance(o.depuis, s);
    if (p !== undefined && (!ref || d < ref.d)) ref = { s, p, d };
  }
  if (!ref) return null;
  const enPlus = distance(o.depuis, ici) - ref.d;
  if (enPlus <= 0) return null;
  const litres = (2 * enPlus * DETOUR_ROUTE * o.litresPer100) / 100_000;
  const gain = (ref.p - prix) * o.plein - litres * prix;
  if (gain >= SEUIL) return { vaut: true, gain };
  if (gain <= -SEUIL) return { vaut: false, plutot: ref.s, metres: ref.d };
  return null;
}
