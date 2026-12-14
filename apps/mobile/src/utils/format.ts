// Hermes (le moteur JavaScript de l'app) fournit Intl.NumberFormat mais pas Intl.RelativeTimeFormat :
// les durées relatives sont donc formatées à la main.
const euro = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 3, maximumFractionDigits: 3 });

export const formatPrice = (value: number) => `${euro.format(value)} €`;

const cents = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Prix en centimes : « 1,20 € », « Gratuit ». */
export const formatCents = (c: number) => (c === 0 ? 'Gratuit' : `${cents.format(c / 100)} €`);

/** Durée de stationnement : « 30 min », « 1 h », « 2 h 30 », « 24 h ». */
export function formatStay(minutes: number) {
  if (minutes < 60) return `${minutes} min`;
  const m = minutes % 60;
  return m ? `${Math.floor(minutes / 60)} h ${String(m).padStart(2, '0')}` : `${minutes / 60} h`;
}

const kwh = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 3 });

/** Prix de recharge : « 0,59 €/kWh », « dès 0,36 €/kWh », « Gratuite ». */
export function formatChargePrice(p: { free: boolean; kwh: number; from: boolean }) {
  if (p.free) return 'Gratuite';
  return `${p.from ? 'dès ' : ''}${kwh.format(p.kwh)} €/kWh`;
}

/** « il y a 5 min », « dans 2 h », « hier », « à l'instant »… */
export function formatAgo(iso: string, now = Date.now()) {
  const minutes = Math.round((new Date(iso).getTime() - now) / 60_000);
  const past = minutes <= 0;
  const m = Math.abs(minutes);
  if (m < 1) return 'à l’instant';
  const rel = (n: number, unit: string) => (past ? `il y a ${n} ${unit}` : `dans ${n} ${unit}`);
  if (m < 60) return rel(m, 'min');
  const h = Math.round(m / 60);
  if (h < 24) return rel(h, 'h');
  const d = Math.round(h / 24);
  if (d === 1) return past ? 'hier' : 'demain';
  return rel(d, 'jours');
}

/** Ordre d'affichage des carburants, du plus courant au plus rare. */
export const FUEL_ORDER = ['Gazole', 'E10', 'SP95', 'SP98', 'E85', 'GPLc'];

/**
 * Carburant dont on affiche le prix pour une station : celui de la voiture (fiche voiture) ; sans
 * fiche, le plus courant vendu. Si la station ne vend pas celui de la voiture, aucun : afficher le
 * prix du gazole à une voiture essence l'induirait en erreur.
 */
export function pickFuel(prices: Record<string, number>, mine?: string | null) {
  if (mine) return mine in prices ? mine : undefined;
  return FUEL_ORDER.find((f) => f in prices);
}

export const SOCKET_LABEL: Record<string, string> = {
  type2: 'Type 2',
  ccs: 'CCS',
  chademo: 'CHAdeMO',
  ef: 'Domestique',
  autre: 'Autre',
};
