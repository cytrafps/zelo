// Feuille de route d'un trajet : une ligne par route, pas par manœuvre. Sans dépendance, testé avec `npm test`.
import type { Step } from './route.ts';

export type Etape = {
  /** Manœuvre Valhalla qui ouvre la route, pour son icône. */
  type: number;
  route: string;
  /** « Sortie 23, Les Sohettes », « Lyon, Beaune ». */
  detail: string;
  metres: number;
};

type Pas = Pick<Step, 'type' | 'distance' | 'instruction' | 'street' | 'exit' | 'toward'>;

const ARRIVEES = [4, 5, 6];
const NUMERO = /\b(?:RN|RD|[ANMDE])\s?\d+[a-z]?\b/;
/** Sous ce seuil, une bretelle ou un giratoire rejoint la route qu'il ouvre ; en ville, 1 % du trajet. */
const COURT_M = 1000;

/** Le numéro de la route, celui que portent les panneaux, sinon son nom. */
const nom = (p: Pas) => p.instruction.split(' vers ')[0]!.match(NUMERO)?.[0].replace(/\s/, '\u00a0') ?? p.street ?? '';
const directions = (p: Pas) => (p.toward ?? []).filter((t) => !NUMERO.test(t));
const sortie = (p: Pas) => (p.exit && /^\d/.test(p.exit) ? `Sortie ${p.exit}` : null);

/** Les routes du trajet avec leur longueur, et les rues où il commence et finit. */
export function etapes(steps: readonly Pas[]): { depart: string; etapes: Etape[]; arrivee: string } {
  const roule = steps.filter((p) => !ARRIVEES.includes(p.type));
  const court = Math.min(COURT_M, roule.reduce((m, p) => m + p.distance, 0) / 100);

  // Rester sur la même route n'est pas une étape.
  const groupes: (Etape & { sortie: boolean })[] = [];
  for (const p of roule) {
    const route = nom(p);
    const detail = [sortie(p), ...directions(p)].filter(Boolean).join(', ');
    const avant = groupes.at(-1);
    if (avant && ((route && avant.route === route) || p.instruction.includes(' rester sur '))) {
      avant.metres += p.distance;
      avant.detail ||= detail;
    } else groupes.push({ type: p.type, route, detail, metres: p.distance, sortie: sortie(p) !== null });
  }

  const lignes: Etape[] = [];
  let bretelle: (typeof groupes)[number] | null = null;
  for (const g of groupes) {
    if (g.metres < court) {
      // La première bretelle porte le panneau de sortie : elle garde son icône et sa direction.
      bretelle = bretelle ? { ...(bretelle.sortie ? bretelle : g), metres: bretelle.metres + g.metres } : g;
      continue;
    }
    const ouvre = bretelle?.sortie ? bretelle : g;
    const metres = g.metres + (bretelle?.metres ?? 0);
    const avant = lignes.at(-1);
    if (avant && g.route && avant.route === g.route) avant.metres += metres;
    else lignes.push({ type: ouvre.type, route: g.route || (g.detail ? `Direction ${g.detail.split(', ')[0]}` : 'Bretelle'), detail: ouvre.detail, metres });
    bretelle = null;
  }
  return { depart: nom(roule[0] ?? steps[0]!), etapes: lignes, arrivee: nom(roule.at(-1) ?? steps[0]!) };
}
