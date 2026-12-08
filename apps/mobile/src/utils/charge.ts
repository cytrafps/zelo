/** État publié d'une station ou d'une aire : `available` et `outOfOrder` sont null sans état récent. */
export type ChargeCount = { total: number; available: number | null; outOfOrder?: number | null };

/** Tous les points sont hors service : la station est en panne, elle n'est pas pleine. */
export const allOutOfOrder = (c: ChargeCount) => c.available === 0 && (c.outOfOrder ?? 0) >= c.total;

/** « · 1 en panne » quand une partie des points est hors service, rien sinon. */
export const outOfOrderSuffix = (c: ChargeCount) =>
  c.outOfOrder && !allOutOfOrder(c) ? ` · ${c.outOfOrder} en panne` : '';

/**
 * Prise de la voiture (Open EV Data) → prise de borne qui la charge (IRVE). Type 1 : le câble
 * Type 1 vers Type 2, fourni avec ces voitures. Tesla européennes : Type 2 ou CCS.
 */
const PLUG: Record<string, string> = {
  ccs: 'ccs',
  tesla_ccs: 'ccs',
  type2: 'type2',
  tesla_suc: 'type2',
  type1: 'type2',
  chademo: 'chademo',
};

/**
 * La station a-t-elle une prise pour cette voiture ? Oui sans voiture choisie ou si la borne ne
 * publie pas ses prises : on ne cache pas ce qu'on ne sait pas. La prise domestique (« ef ») ne
 * compte pas : ce n'est pas une borne où s'arrêter.
 */
export function fitsCar(sockets: readonly string[], ports: readonly string[] | null | undefined) {
  if (!ports?.length || sockets.length === 0) return true;
  return ports.some((p) => PLUG[p] && sockets.includes(PLUG[p]));
}

/**
 * Nom affiché d'une station. Beaucoup d'opérateurs publient leur identifiant technique comme nom
 * (« LFR3077EVCP03 ») : on lui préfère « Borne Lidl France ».
 */
export function stationName(name: string, operator: string) {
  const technical = /^[A-Z0-9*_\-]{6,}$/.test(name.replace(/\s/g, '')) && /\d/.test(name);
  if (name && !technical) return name;
  return operator ? `Borne ${operator}` : 'Borne de recharge';
}
