/** État publié d'une station ou d'une aire : `available` et `outOfOrder` sont null sans état récent. */
export type ChargeCount = { total: number; available: number | null; outOfOrder?: number | null };

/** Tous les points sont hors service : la station est en panne, elle n'est pas pleine. */
export const allOutOfOrder = (c: ChargeCount) => c.available === 0 && (c.outOfOrder ?? 0) >= c.total;

/** « · 1 en panne » quand une partie des points est hors service, rien sinon. */
export const outOfOrderSuffix = (c: ChargeCount) =>
  c.outOfOrder && !allOutOfOrder(c) ? ` · ${c.outOfOrder} en panne` : '';
