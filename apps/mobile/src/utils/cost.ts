// Coût d'un trajet en voiture : énergie (carburant ou électricité) au prix relevé autour du
// départ, divisée entre les passagers. Sans dépendance, testé avec `npm test`.

/** Carburants du flux officiel des prix (data.gouv.fr). */
export type Fuel = 'Gazole' | 'E10' | 'SP95' | 'SP98' | 'E85' | 'GPLc';

export const FUELS: readonly { fuel: Fuel; label: string; litresPer100: number }[] = [
  // Consommation proposée au départ, à ajuster dans la fiche voiture : l'E85 et le GPL brûlent
  // environ 25 % de volume en plus que l'essence pour la même distance.
  { fuel: 'Gazole', label: 'Gazole', litresPer100: 5.5 },
  { fuel: 'E10', label: 'SP95-E10', litresPer100: 6.5 },
  { fuel: 'SP95', label: 'SP95', litresPer100: 6.5 },
  { fuel: 'SP98', label: 'SP98', litresPer100: 6.5 },
  { fuel: 'E85', label: 'E85', litresPer100: 8 },
  { fuel: 'GPLc', label: 'GPL', litresPer100: 8 },
];

export const fuelLabel = (f: Fuel) => FUELS.find((x) => x.fuel === f)?.label ?? f;

/** Voiture thermique telle que réglée dans la fiche voiture. */
export type Combustion = { fuel: Fuel; litresPer100: number };

/** Consommations proposées (L/100 km). */
export const LITRE_STEPS = [4, 4.5, 5, 5.5, 6, 6.5, 7, 7.5, 8, 9, 10];

/**
 * Prix du kWh pour une voiture électrique. Chez soi : tarif réglementé EDF (Tarif Bleu, 6 kVA),
 * en vigueur au 1er août 2026 ; en borne : la moyenne des prix fermes publiés autour du départ.
 */
export type ChargeAt = 'base' | 'creuses' | 'borne';
export const HOME_KWH: Record<Exclude<ChargeAt, 'borne'>, number> = { base: 0.2001, creuses: 0.1589 };

/** Énergie consommée sur `meters` : litres, ou kWh. */
export const energyUsed = (per100: number, meters: number) => (meters / 100_000) * per100;

/** Coût (euros) pour `meters`, à `per100` unités aux 100 km et `price` euros l'unité. */
export const tripCost = (per100: number, price: number, meters: number) => energyUsed(per100, meters) * price;

/** Un montant en euros, au centime : « 14,60 ». */
export const euros = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Un montant estimé, à l'euro : « 65 ». */
const wholeEuros = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 });

/** « environ 4,20 € » : une énergie se déduit d'une consommation, jamais au centime près. */
const environ = (total: number, format = euros) => (total < 0.1 ? 'moins de 0,10 €' : `environ ${format.format(total)} €`);

/**
 * Grille de péage périmée : les tarifs changent chaque 1er février. Un an après son entrée en
 * vigueur, sans nouvelle grille, le coût dit de quelle année date le péage : « tarif 2026 ».
 */
export function tollYear(asOf: string | undefined, now: number) {
  if (!asOf) return '';
  const nextYear = `${Number(asOf.slice(0, 4)) + 1}${asOf.slice(4)}`;
  return new Date(now).toISOString().slice(0, 10) >= nextYear ? `tarif ${asOf.slice(0, 4)}` : '';
}

/** La ligne de coût de l'aperçu : « Péage, 12,60 € », ou « Coût du trajet, environ 33 €, dont 12,60 € de péage ». */
export type Cout = {
  /** Renseigné seulement si tout est chiffré : c'est lui qui compare les itinéraires, jamais une estimation. */
  total: number | null;
  nom: string;
  valeur: string;
  detail: string;
};

/**
 * Coût d'un itinéraire : énergie et péage, avec la part de chacun à plusieurs. Avec un péage estimé,
 * tout s'affiche à l'euro. null quand on ne connaît ni l'un ni l'autre.
 */
export function routeCost(
  energy: number | null,
  toll: { price: number; complete: boolean; estimate?: number; asOf?: string } | undefined,
  people = 1,
  now = Date.now(),
): Cout | null {
  if (energy === null && !toll) return null;
  const estimate = toll?.complete ? undefined : toll?.estimate;
  const unpriced = toll !== undefined && !toll.complete && !estimate && toll.price === 0;
  const format = estimate ? wholeEuros : euros;
  const peage = !toll
    ? ''
    : unpriced
      ? 'prix inconnu'
      : `${estimate ? 'environ ' : toll.complete ? '' : 'au moins '}${format.format(estimate ?? toll.price)} €`;
  const annee = toll && !unpriced ? tollYear(toll.asOf, now) : '';
  if (energy === null) return { total: null, nom: 'Péage', valeur: peage, detail: annee };
  const somme = energy + (estimate ?? toll?.price ?? 0);
  const detail = [
    unpriced ? 'hors péage, de prix inconnu' : toll ? `dont ${peage} de péage${annee && `, ${annee}`}` : '',
    people > 1 ? `${format.format(somme / people)} € par personne` : '',
  ];
  return {
    total: !toll || toll.complete ? somme : null,
    nom: 'Coût du trajet',
    valeur: environ(somme, format),
    detail: detail.filter(Boolean).join(', '),
  };
}

/** Index de l'itinéraire le moins cher, s'il l'est d'au moins 50 centimes et que tous sont chiffrés ; sinon -1. */
export function cheapestRoute(totals: readonly (number | null)[]) {
  if (totals.length < 2 || totals.some((t) => t === null)) return -1;
  const all = totals as number[];
  const lo = Math.min(...all);
  return Math.max(...all) - lo >= 0.5 ? all.indexOf(lo) : -1;
}

/** Moyenne des prix au kWh fermes (sans « dès », qui n'est qu'un minimum) ; null sans aucun. */
export function averageKwh(stations: readonly { price: { free: boolean; kwh: number; from: boolean } | null }[]) {
  const prices = stations.flatMap((s) => (s.price && !s.price.free && !s.price.from && s.price.kwh > 0 ? [s.price.kwh] : []));
  return prices.length ? prices.reduce((a, b) => a + b, 0) / prices.length : null;
}
