// Horaires OpenStreetMap (opening_hours) : lus une fois, pour savoir si c'est ouvert (ZFE) et pour
// les écrire en français (fiche parking, #364). Sans dépendance, testé avec `npm test`.

const JOURS_OSM = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const JOURS_FR = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
/** Ordre d'affichage : la semaine commence le lundi. */
const SEMAINE = [1, 2, 3, 4, 5, 6, 0];
const NBSP = '\u00a0';

/** Une règle : des jours (0 : dimanche) et des plages en minutes depuis minuit. */
export type Regle = { jours: Set<number>; plages: [number, number][] };

/**
 * « Mo-Fr 07:00-20:00; Sa 08:00-12:00 » → règles. null si le format n'est pas compris (« PH off »,
 * « sunrise-sunset », mois…) : on ne devine pas. « 24/7 » : tous les jours, toute la journée.
 */
export function lireHoraires(oh: string): Regle[] | null {
  if (oh.trim() === '24/7') return [{ jours: new Set(SEMAINE), plages: [[0, 1440]] }];
  const regles: Regle[] = [];
  for (const part of oh.split(';').map((x) => x.trim()).filter(Boolean)) {
    const m = /^(?:([A-Za-z,\- ]+?)\s+)?((?:\d{2}:\d{2}-\d{2}:\d{2})(?:\s*,\s*\d{2}:\d{2}-\d{2}:\d{2})*)$/.exec(part);
    if (!m) return null;
    let jours = new Set(SEMAINE);
    if (m[1]) {
      jours = new Set();
      for (const spec of m[1].split(',').map((x) => x.trim())) {
        const [a, b] = spec.split('-').map((x) => JOURS_OSM.indexOf(x.trim()));
        if (a < 0 || (b !== undefined && b < 0)) return null;
        for (let i = a; ; i = (i + 1) % 7) {
          jours.add(i);
          if (b === undefined || i === b) break;
        }
      }
    }
    const plages = m[2].split(',').map((r) => r.trim().split('-').map((t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))) as [number, number]);
    regles.push({ jours, plages });
  }
  return regles;
}

/** Ouvert à ce jour de la semaine et à cette minute ? Une plage qui passe minuit a commencé la veille. */
export function ouvert(regles: readonly Regle[], jour: number, minutes: number) {
  return regles.some(({ jours, plages }) =>
    plages.some(([de, a]) => (a > de ? jours.has(jour) && minutes >= de && minutes < a : (jours.has(jour) && minutes >= de) || (jours.has((jour + 6) % 7) && minutes < a))),
  );
}

const heure = (m: number) => {
  const h = Math.floor(m / 60) % 24;
  return m % 60 ? `${h}${NBSP}h${NBSP}${String(m % 60).padStart(2, '0')}` : `${h}${NBSP}h`;
};

/** « lun.–ven. », « sam. », « lun., mer. » ; « tous les jours » pour la semaine entière. */
function jours(set: Set<number>) {
  if (set.size === 7) return 'tous les jours';
  const suites: number[][] = [];
  for (const j of SEMAINE.filter((d) => set.has(d))) {
    const der = suites.at(-1);
    if (der && SEMAINE.indexOf(der.at(-1)!) === SEMAINE.indexOf(j) - 1) der.push(j);
    else suites.push([j]);
  }
  return suites.map((s) => (s.length > 2 ? `${JOURS_FR[s[0]]}–${JOURS_FR[s.at(-1)!]}` : s.map((d) => JOURS_FR[d]).join(', '))).join(', ');
}

/**
 * Horaires écrits pour l'écran : « 24 h/24 », « Lun.–ven. 7 h–20 h ; sam. 8 h–12 h ». null si le
 * format n'est pas compris : l'écran n'affiche alors rien plutôt que le texte brut d'OSM.
 */
export function formatHoraires(oh: string): string | null {
  const regles = lireHoraires(oh);
  if (!regles) return null;
  if (regles.length === 1 && regles[0].jours.size === 7 && regles[0].plages.every(([de, a]) => de === 0 && a >= 1440)) return '24\u00a0h/24';
  const txt = regles
    .map(({ jours: j, plages }) => {
      const p = plages.map(([de, a]) => (de === 0 && a >= 1440 ? '24\u00a0h/24' : `${heure(de)}–${heure(a)}`)).join(', ');
      return `${jours(j)} ${p}`;
    })
    .join(' ; ');
  return txt.charAt(0).toUpperCase() + txt.slice(1);
}
