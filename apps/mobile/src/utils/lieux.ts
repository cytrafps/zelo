/** Lieux habituels : les raccourcis de l'accueil. Ils restent sur le téléphone. */
export type Lieu = { nom: string; lat: number; lon: number };
export type Lieux = { maison?: Lieu; travail?: Lieu };
export const CLE_LIEUX = 'zelo.lieux';
export const NOM_LIEU = { maison: 'Maison', travail: 'Travail' } as const;
