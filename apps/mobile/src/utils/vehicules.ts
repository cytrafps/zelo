// Véhicule du conducteur : hauteur (parkings), Crit'Air (ZFE), carburant (prix).
// Fiche lue sur la carte grise (cases K et D.2), complétée par l'API d'après le registre RDW (ADR 0038).
// Maquette : docs/maquettes/vehicule-revelation.html.

export type Carburant = 'essence' | 'diesel' | 'hybride' | 'electrique';

/** Réponse de GET /v1/vehicules. Une valeur absente est inconnue. */
export type Fiche = {
  marque: string;
  modele: string;
  hauteur?: number;
  longueur?: number;
  largeur?: number;
  empattement?: number;
  masseVide?: number;
  ptac?: number;
  places?: number;
  cylindree?: number;
  puissanceKw?: number;
  energie?: 'essence' | 'diesel' | 'hybride' | 'electrique' | 'gpl' | 'gnv';
  co2?: number;
  consommation?: number;
  euro?: string;
  /** La variante et la version de D.2 ont été retrouvées ; sinon, fiche de tout le numéro de réception. */
  exact: boolean;
};

/**
 * Ce que Zelo garde sur le téléphone. `modele` vaut « carte-grise » quand la fiche vient de la carte
 * grise, « saisie » pour une hauteur tapée à la main ; les profils des versions précédentes gardent
 * l'identifiant de l'ancien catalogue.
 */
export type ProfilVehicule = {
  modele: string;
  nom: string;
  /** Année de première immatriculation (case B), si connue. */
  annee: number | null;
  hauteur: number;
  longueur: number;
  carburant: Carburant;
  /** Norme Euro (case V.9 ou registre) : donne le Crit'Air exact. */
  euro?: number;
  fiche?: Fiche;
};

export const CLE_PROFIL = 'zelo.vehicule.profil';
export const CLE_PREMIER = 'zelo.premier-lancement';

const RE_K = /^E[0-9]{1,2}\*[0-9]{2,4}\/[0-9]{2,4}(\*[0-9]{2,4}\/[0-9]{2,4})?\*[0-9]{3,5}(\*[0-9]{1,3})?$/;

/** Case K recopiée : espaces retirés, « e » minuscule ; null si elle n'a pas la forme d'une réception CE. */
export function lireK(k: string): string | null {
  const s = k.replace(/\s+/g, '').toUpperCase();
  return RE_K.test(s) ? 'e' + s.slice(1) : null;
}

/** Année d'une date JJ/MM/AAAA (case B), ou null. */
export function lireAnnee(b: string): number | null {
  const m = /(?:^|\D)((?:19|20)\d{2})\s*$/.exec(b.trim());
  const a = m ? Number(m[1]) : NaN;
  return a >= 1950 && a <= new Date().getFullYear() ? a : null;
}

const CARB: Record<NonNullable<Fiche['energie']>, Carburant> = { essence: 'essence', diesel: 'diesel', hybride: 'hybride', electrique: 'electrique', gpl: 'essence', gnv: 'essence' };

/** Le profil d'une fiche ; null sans hauteur (le seul chiffre dont dépend un parking). */
export function profilDe(f: Fiche, annee: number | null): ProfilVehicule | null {
  if (!f.hauteur) return null;
  const euro = Number.parseInt(f.euro ?? '', 10);
  return {
    modele: 'carte-grise',
    nom: [f.marque, f.modele].filter(Boolean).join(' '),
    annee,
    hauteur: f.hauteur,
    longueur: f.longueur ?? 0,
    carburant: CARB[f.energie ?? 'essence'],
    euro: euro >= 1 && euro <= 7 ? euro : undefined,
    fiche: f,
  };
}

/**
 * Vignette Crit'Air d'une voiture particulière d'après le carburant et l'année de première immatriculation
 * (arrêté du 21 juin 2016). 0 = vignette verte (électrique). L'année approche la date exacte de la carte grise.
 */
export function critair(carburant: Carburant, annee: number): 0 | 1 | 2 | 3 | 4 | 5 | null {
  if (carburant === 'electrique') return 0;
  if (carburant === 'diesel') return annee >= 2011 ? 2 : annee >= 2006 ? 3 : annee >= 2001 ? 4 : annee >= 1997 ? 5 : null;
  return annee >= 2011 ? 1 : annee >= 2006 ? 2 : annee >= 1997 ? 3 : null;
}

/**
 * Crit'Air d'une voiture particulière : d'après la norme Euro quand elle est connue (arrêté du 21 juin
 * 2016, annexe 1), sinon d'après l'année. Le GPL, le GNV et l'hybride rechargeable ont la vignette 1.
 */
export function critairDe(p: Pick<ProfilVehicule, 'carburant' | 'annee' | 'euro' | 'fiche'>): 0 | 1 | 2 | 3 | 4 | 5 | null {
  if (p.carburant === 'electrique') return 0;
  if (p.carburant === 'hybride' || p.fiche?.energie === 'gpl' || p.fiche?.energie === 'gnv') return 1;
  const e = p.euro;
  if (e) {
    if (p.carburant === 'diesel') return e >= 5 ? 2 : e === 4 ? 3 : e === 3 ? 4 : e === 2 ? 5 : null;
    return e >= 5 ? 1 : e === 4 ? 2 : e >= 2 ? 3 : null;
  }
  return p.annee ? critair(p.carburant, p.annee) : null;
}

export const libelleCritair = (v: ReturnType<typeof critairDe>) => (v === null ? null : v === 0 ? 'Crit’Air verte' : `Crit’Air ${v}`);

/** Marge sous une barre de hauteur, comme dans les maquettes. */
export const MARGE = 0.05;

/**
 * Le véhicule passe-t-il sous une hauteur limite ? null quand le véhicule est inconnu : Zelo demande,
 * il ne suppose jamais une petite hauteur.
 */
export function passeSous(profil: Pick<ProfilVehicule, 'hauteur'> | null, limite: number): boolean | null {
  if (!profil) return null;
  return profil.hauteur + MARGE <= limite + 1e-9;
}

export const formatMetres = (m: number) => `${m.toFixed(2).replace('.', ',')} m`;

/** « 4,1 L/100 km » */
export const formatConso = (l: number) => `${l.toFixed(1).replace('.', ',')} L/100 km`;

/**
 * Ligne « Hauteur max. » d'un parking ou d'une borne : la limite seule tant que le véhicule est
 * inconnu, sinon le verdict (« Trop bas » comme dans la maquette apercu.html).
 */
export function ligneHauteur(profil: Pick<ProfilVehicule, 'hauteur'> | null, limite: number): { valeur: string; bas: boolean } {
  const h = formatMetres(limite);
  const passe = passeSous(profil, limite);
  if (passe === null) return { valeur: h, bas: false };
  return passe ? { valeur: `${h}, compatible`, bas: false } : { valeur: `Trop bas, ${h}`, bas: true };
}
