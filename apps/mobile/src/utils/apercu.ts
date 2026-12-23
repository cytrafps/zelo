// L'autre route de l'aperçu (maquette epure.html V2) : une seule, avec ce qu'on y gagne écrit. Sans
// dépendance, testé avec `npm test`.

/** Un itinéraire : durée totale (s), distance (m) et coût (euros, null s'il n'est pas entièrement connu). */
export type Choix = { duree: number; metres: number; cout: number | null };

/** Une route plus lente ne vaut la peine qu'à moins de ce retard… */
const RETARD_MAX_S = 5 * 60;
/** … et avec au moins l'un de ces gains. */
const GAIN_M = 3_000;
const GAIN_EUROS = 0.5;

const euros = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const minutes = (c: Choix) => Math.round(c.duree / 60);
const km = (c: Choix) => Math.round(c.metres / 1000);

/**
 * La route à proposer sous celle qui est choisie : la plus rapide si l'on n'est pas dessus, sinon
 * celle qui économise le plus pour quelques minutes de plus. null : aucune ne vaut d'être lue.
 */
export function autreRoute(routes: readonly Choix[], selected: number): number | null {
  const ici = routes[selected];
  if (!ici || routes.length < 2) return null;
  const rapide = routes.reduce((best, r, i) => (r.duree < routes[best]!.duree ? i : best), 0);
  if (minutes(routes[rapide]!) < minutes(ici)) return rapide;
  const gain = (r: Choix) => ({ m: ici.metres - r.metres, e: ici.cout !== null && r.cout !== null ? ici.cout - r.cout : 0 });
  const bonnes = routes
    .map((r, i) => ({ i, r, ...gain(r) }))
    .filter((x) => x.i !== selected && x.r.duree - ici.duree <= RETARD_MAX_S && (x.m >= GAIN_M || x.e >= GAIN_EUROS) && x.e >= 0 && x.m >= 0)
    .sort((a, b) => b.e - a.e || b.m - a.m);
  return bonnes[0]?.i ?? null;
}

/** « 1 min de plus, 5 km et 0,61 € de moins » : ce que change `autre` par rapport à `ici`. */
export function difference(ici: Choix, autre: Choix): string {
  const ecarts = [
    { d: minutes(autre) - minutes(ici), dire: (n: number) => `${n} min` },
    { d: km(autre) - km(ici), dire: (n: number) => `${n} km` },
    ...(ici.cout !== null && autre.cout !== null
      ? [{ d: Math.round((autre.cout - ici.cout) * 100) / 100, dire: (n: number) => `${euros.format(n)} €` }]
      : []),
  ];
  const dire = (sens: 1 | -1, mot: string) => {
    const l = ecarts.filter((e) => Math.sign(e.d) === sens).map((e) => e.dire(Math.abs(e.d)));
    if (!l.length) return null;
    return `${l.length > 1 ? `${l.slice(0, -1).join(', ')} et ${l.at(-1)}` : l[0]} ${mot}`;
  };
  const plus = dire(1, 'de plus');
  const moins = dire(-1, 'de moins');
  // Le temps d'abord : c'est par lui qu'on compare.
  return (ecarts[0]!.d < 0 ? [moins, plus] : [plus, moins]).filter(Boolean).join(', ');
}
