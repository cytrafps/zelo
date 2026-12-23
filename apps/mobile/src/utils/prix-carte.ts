// Les prix sur la carte (maquette prix-carte.html V3, #346, #367) : la station la moins chère en vert,
// au litre ou en euros du plein, la liste triée par le plein plus le détour. Sans dépendance,
// testé avec `npm test`.
import { distance, type LatLon } from './geo.ts';
import { ancien, datePrix } from './detour.ts';

/** Ce que la carte lit d'une station (forme de l'API /v1/fuel-stations). */
type Station = LatLon & { id: string; prices: Record<string, number>; pricedAt?: Record<string, string>; updatedAt: string; open?: boolean | null; opensAt?: string | null };

export type Mode = 'litre' | 'plein';
/** Au litre ou le plein : gardé d'un lancement à l'autre. */
export const CLE_MODE = 'zelo.carte.prix';
/** Carburant choisi sur la carte ; null : celui de Ton véhicule. */
export const CLE_CARBURANT = 'zelo.carte.carburant';

/** Le trajet réel est plus long que le vol d'oiseau (même facteur que la fiche station). */
const DETOUR_ROUTE = 1.3;
/** Le gain face à la plus proche ne s'affiche qu'au-delà (euros), comme dans prix-justes. */
const SEUIL = 1;

const litre = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 3, maximumFractionDigits: 3 });
const euros = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Texte de la pastille : « 1,709 » au litre, « 68,36 € » le plein. */
export const etiquette = (prix: number, mode: Mode, plein: number) => (mode === 'litre' ? litre.format(prix) : `${euros.format(prix * plein)} €`);

/** Peut être « le moins cher » : vend ce carburant, prix de moins de 7 jours, pas fermée. */
export function comparable(s: Station, fuel: string, now: number) {
  return s.prices[fuel] !== undefined && s.open !== false && !ancien(datePrix(s, fuel), now);
}

/** La station la moins chère (à égalité, la plus proche de `depuis`), ou null. */
export function moinsChere<S extends Station>(stations: readonly S[], fuel: string, now: number, depuis: LatLon): S | null {
  let best: S | null = null;
  for (const s of stations) {
    if (!comparable(s, fuel, now)) continue;
    const d = !best ? 0 : s.prices[fuel] - best.prices[fuel];
    if (!best || d < 0 || (d === 0 && distance(depuis, s) < distance(depuis, best))) best = s;
  }
  return best;
}

export type Ligne<S> = { s: S; prix: number; metres: number; ancien: boolean; ferme: boolean; gain: number | null };

/**
 * « Pour ton plein » : les stations triées par le plein plus le carburant de l'aller-retour,
 * les prix de plus de 7 jours puis les stations fermées en fin de liste. gain : euros de moins que la
 * plus proche ouverte, seulement au-delà de 1 € ; 0 pour la plus proche elle-même ; null sinon.
 */
export function pourTonPlein<S extends Station>(
  stations: readonly S[],
  o: { fuel: string; plein: number; litresPer100: number; depuis: LatLon; now: number },
  n = 3,
): Ligne<S>[] {
  const cout = (prix: number, metres: number) => prix * o.plein + (prix * o.litresPer100 * 2 * metres * DETOUR_ROUTE) / 100_000;
  const lignes = stations
    .filter((s) => s.prices[o.fuel] !== undefined)
    .map((s) => {
      const prix = s.prices[o.fuel];
      const metres = distance(o.depuis, s);
      return { s, prix, metres, ancien: ancien(datePrix(s, o.fuel), o.now), ferme: s.open === false, cout: cout(prix, metres) };
    });
  const proche = lignes.filter((l) => !l.ancien && !l.ferme).sort((a, b) => a.metres - b.metres)[0];
  return lignes
    .sort((a, b) => Number(a.ferme) - Number(b.ferme) || Number(a.ancien) - Number(b.ancien) || a.cout - b.cout)
    .slice(0, n)
    .map(({ cout: c, ...l }) => {
      if (!proche || l.ancien || l.ferme) return { ...l, gain: null };
      const g = proche.cout - c;
      return { ...l, gain: l.s === proche.s ? 0 : g >= SEUIL ? g : null };
    });
}

const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const NBSP = '\u00a0';

/** « Fermée · ouvre à 7 h », « Fermée · ouvre lundi à 7 h 30 » au-delà de 24 h, « Fermée » sans horaire. */
export function fermee(opensAt: string | null | undefined, now: number) {
  const t = opensAt ? Date.parse(opensAt) : NaN;
  if (Number.isNaN(t) || t <= now) return 'Fermée';
  const d = new Date(t);
  const m = d.getMinutes();
  const h = `${d.getHours()}${NBSP}h${m ? `${NBSP}${String(m).padStart(2, '0')}` : ''}`;
  return `Fermée · ouvre ${t - now > 86_400_000 ? `${JOURS[d.getDay()]} ` : ''}à ${h}`;
}
