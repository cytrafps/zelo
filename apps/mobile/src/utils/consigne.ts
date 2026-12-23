// Ce que le bandeau du guidage écrit pour une manœuvre : sans dépendance, testé avec `npm test`.
import type { Step } from './route.ts';

/** Types Valhalla : entrée et sortie d'un rond-point. */
const ROND_ENTREE = 26;
const ROND_SORTIE = 27;

export type Consigne = {
  step: Step;
  /** Numéro de la sortie du rond-point à prendre. */
  sortie?: number;
  /** Ce que dit le panneau : numéro de sortie (« 23 ») et directions, trois au plus. */
  panneau?: { numero?: string; vers?: string };
};

/** « 1ʳᵉ sortie », « 2ᵉ sortie ». */
export const sortieTexte = (n: number) => `${n === 1 ? '1ʳᵉ' : `${n}ᵉ`} sortie`;

/**
 * Consigne de l'étape `i`. Dans le rond-point, la manœuvre suivante est « quittez » : elle garde le
 * numéro et le panneau de l'entrée, pour que rien ne disparaisse au moment de compter les sorties.
 */
export function consigne(steps: readonly Step[], i: number): Consigne | null {
  const step = steps[i];
  if (!step) return null;
  const entree = step.type === ROND_SORTIE && steps[i - 1]?.type === ROND_ENTREE ? steps[i - 1] : step;
  const numero = step.exit ?? entree.exit;
  const vers = (step.toward ?? entree.toward)?.join(', ');
  return { step, sortie: entree.roundaboutExit, panneau: numero || vers ? { numero, vers } : undefined };
}

/** Manœuvre qui suit l'étape `i` et sa distance ; la sortie d'un rond-point fait partie de son entrée. */
export function suivante(steps: readonly Step[], i: number): { consigne: Consigne; distance: number } | null {
  let j = i + 1;
  let distance = steps[i]?.distance ?? 0;
  if (steps[i]?.type === ROND_ENTREE && steps[j]?.type === ROND_SORTIE) distance += steps[j++].distance;
  const c = consigne(steps, j);
  return c && { consigne: c, distance };
}

/** En une ligne, pour « puis… » : le rond-point et sa sortie, le numéro de sortie, sinon la rue. */
export function enUneLigne({ step, sortie, panneau }: Consigne) {
  if (sortie) return `au rond-point, ${sortieTexte(sortie)}`;
  if (panneau?.numero) return `sortie ${panneau.numero}`;
  return step.street || panneau?.vers || step.instruction;
}

/** Où aller : la sortie du rond-point puis le panneau, sinon la rue (notification, lecteur d'écran). */
export function enToutesLettres({ step, sortie, panneau }: Consigne) {
  const lieu = panneau
    ? [panneau.numero && `sortie ${panneau.numero}`, panneau.vers && `direction ${panneau.vers}`].filter(Boolean).join(', ')
    : step.street;
  return [sortie && sortieTexte(sortie), lieu].filter(Boolean).join(', ') || step.instruction;
}
