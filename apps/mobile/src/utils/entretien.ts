// Carnet d'entretien (maquette entretien.html, V2) : contrôle technique, révision, kilométrage, un
// rappel par échéance. Règles du contrôle technique d'une voiture ou d'un utilitaire léger
// (service-public.fr F33354, DGCCRF) : le premier dans les 6 mois avant les 4 ans de la première
// immatriculation, puis tous les 2 ans ; après une défaillance majeure ou critique, contre-visite dans
// les 2 mois (critique : la voiture ne doit plus rouler). Tout reste sur le téléphone.

export const CLE_ENTRETIEN = 'zelo.entretien';

export type Resultat = 'favorable' | 'majeure' | 'critique';

export type Entretien = {
  /** Dernier contrôle technique (AAAA-MM-JJ) et son résultat. */
  ct?: { date: string; resultat: Resultat };
  /** Première immatriculation (case B de la carte grise), quand aucun contrôle n'a encore eu lieu. */
  immat?: string;
  /** Prochaine révision d'après le carnet : mois (AAAA-MM) et/ou kilométrage. */
  revision?: { mois?: string; km?: number };
  /** Kilométrage noté et sa date (AAAA-MM-JJ). */
  km?: { valeur: number; date: string };
  /** Un rappel un mois avant chaque échéance. */
  rappel: boolean;
};

export type Echeance =
  | { type: 'periodique'; fin: Date }
  | { type: 'premier'; debut: Date; fin: Date }
  | { type: 'contre'; fin: Date; rouler: boolean };

/** « 2026-05-14 » → date locale (pas UTC). */
export const jour = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y!, m! - 1, d!);
};

/** Ajoute des mois en restant dans le mois visé (31 décembre + 2 mois : 28 ou 29 février). */
export function ajouterMois(d: Date, n: number): Date {
  const cible = new Date(d.getFullYear(), d.getMonth() + n, 1);
  const dernier = new Date(cible.getFullYear(), cible.getMonth() + 1, 0).getDate();
  return new Date(cible.getFullYear(), cible.getMonth(), Math.min(d.getDate(), dernier));
}

/** La prochaine échéance du contrôle technique, ou null si rien n'est noté. */
export function echeance(e: Pick<Entretien, 'ct' | 'immat'>): Echeance | null {
  if (e.ct) {
    const d = jour(e.ct.date);
    if (e.ct.resultat === 'favorable') return { type: 'periodique', fin: ajouterMois(d, 24) };
    return { type: 'contre', fin: ajouterMois(d, 2), rouler: e.ct.resultat === 'majeure' };
  }
  if (e.immat) {
    const fin = ajouterMois(jour(e.immat), 48);
    return { type: 'premier', debut: ajouterMois(fin, -6), fin };
  }
  return null;
}

const nomJour = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
const nomMois = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' });

/** « 14 mai 2028 », « 1er février 2027 ». */
export function formatJour(d: Date) {
  const s = nomJour.format(d);
  return d.getDate() === 1 ? s.replace(/^1 /, '1er ') : s;
}

/** « Mars 2027 ». */
export const formatMois = (iso: string) => {
  const s = nomMois.format(jour(`${iso}-01`));
  return s.charAt(0).toUpperCase() + s.slice(1);
};

const km = new Intl.NumberFormat('fr-FR');
export const formatKm = (n: number) => `${km.format(n)} km`;

/**
 * « 14/05/2026 » ou « 14052026 » (pavé numérique) → « 2026-05-14 » ; null si la date n'existe pas ou
 * est dans le futur.
 */
export function lireJour(texte: string, aujourdhui = new Date()): string | null {
  const m = /^\s*(\d{2})(\d{2})(\d{4})\s*$/.exec(texte) ?? /^\s*(\d{1,2})\s*[/.\s-]\s*(\d{1,2})\s*[/.\s-]\s*(\d{4})\s*$/.exec(texte);
  if (!m) return null;
  const [d, mo, y] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(y, mo - 1, d);
  if (date.getFullYear() !== y || date.getMonth() !== mo - 1 || date.getDate() !== d || date > aujourdhui) return null;
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/** « 03/2027 » ou « 032027 » → « 2027-03 » ; null sinon. */
export function lireMois(texte: string): string | null {
  const m = /^\s*(\d{2})(\d{4})\s*$/.exec(texte) ?? /^\s*(\d{1,2})\s*[/.\s-]\s*(\d{4})\s*$/.exec(texte);
  if (!m || Number(m[1]) < 1 || Number(m[1]) > 12) return null;
  return `${m[2]}-${m[1]!.padStart(2, '0')}`;
}

/** Ce que montre la ligne du contrôle technique. */
export function ligneCT(e: Pick<Entretien, 'ct' | 'immat'>): { titre: string; sous: string; valeur: string; alerte: boolean } | null {
  const ech = echeance(e);
  if (!ech) return null;
  if (ech.type === 'premier')
    return {
      titre: 'Premier contrôle technique',
      sous: `Voiture immatriculée le ${formatJour(jour(e.immat!))}`,
      valeur: `Entre le ${formatJour(ech.debut)} et le ${formatJour(ech.fin)}`,
      alerte: false,
    };
  const fait = formatJour(jour(e.ct!.date));
  if (ech.type === 'periodique') return { titre: 'Contrôle technique', sous: `Dernier le ${fait}, favorable`, valeur: `Avant le ${formatJour(ech.fin)}`, alerte: false };
  return {
    titre: 'Contre-visite',
    sous: ech.rouler ? `Défaillance majeure le ${fait}. Circulation autorisée d’ici là.` : `Défaillance critique le ${fait}. Circulation interdite avant la contre-visite.`,
    valeur: `Avant le ${formatJour(ech.fin)}`,
    alerte: true,
  };
}

export type Rappel = { id: 'ct' | 'revision'; at: Date; title: string; body: string };

/** Les rappels à programmer : un mois avant chaque échéance (deux semaines pour une contre-visite), à 9 h. */
export function rappels(e: Entretien, maintenant = new Date()): Rappel[] {
  if (!e.rappel) return [];
  const out: Rappel[] = [];
  const ech = echeance(e);
  if (ech) {
    const at = ech.type === 'contre' ? new Date(ech.fin.getFullYear(), ech.fin.getMonth(), ech.fin.getDate() - 14) : ajouterMois(ech.fin, -1);
    const quand = formatJour(ech.fin).replace(/ \d{4}$/, '');
    out.push(
      ech.type === 'contre'
        ? { id: 'ct', at, title: `Contre-visite avant le ${quand}`, body: 'Dans un centre agréé au choix. Sans contrôle valide, 135 € d’amende.' }
        : { id: 'ct', at, title: `Contrôle technique avant le ${quand}`, body: 'Rendez-vous à prendre dans un centre agréé. Sans contrôle valide, 135 € d’amende.' },
    );
  }
  if (e.revision?.mois) {
    const debut = jour(`${e.revision.mois}-01`);
    out.push({
      id: 'revision',
      at: ajouterMois(debut, -1),
      title: `Révision en ${formatMois(e.revision.mois).toLowerCase()}`,
      body: e.revision.km ? `Selon le carnet d’entretien, ou à ${formatKm(e.revision.km)}.` : 'Selon le carnet d’entretien.',
    });
  }
  return out.map((r) => ({ ...r, at: new Date(r.at.getFullYear(), r.at.getMonth(), r.at.getDate(), 9) })).filter((r) => r.at > maintenant);
}
