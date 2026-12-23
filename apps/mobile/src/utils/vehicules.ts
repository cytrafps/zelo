// Véhicule du conducteur : hauteur (parkings), Crit'Air (ZFE), carburant (prix).
// Maquette : docs/maquettes/premier.html. Cotes tirées du registre RDW (docs/produit/recherches/rdw-dimensions.py).

export type Carburant = 'essence' | 'diesel' | 'hybride' | 'electrique';

/** Une génération d'un modèle : les cotes changent d'une génération à l'autre. */
export type Generation = { de: number; a: number | null; hauteur: number; longueur: number };

export type Modele = { id: string; nom: string; carburants: Carburant[]; generations: Generation[] };

/** Ce que Zelo garde sur le téléphone, une fois le modèle choisi. */
export type ProfilVehicule = { modele: string; nom: string; annee: number; hauteur: number; longueur: number; carburant: Carburant };

export const CLE_PROFIL = 'zelo.vehicule.profil';
export const CLE_PREMIER = 'zelo.premier-lancement';

// shortcut: catalogue embarqué des modèles les plus courants, en attendant un endpoint de l'API sur le
// registre RDW complet (AGENTS.md : l'API est la seule source de données). À remplacer dès que l'endpoint existe.
export const MODELES: Modele[] = [
  { id: 'renault-clio', nom: 'Renault Clio', carburants: ['essence', 'diesel', 'hybride'], generations: [{ de: 2019, a: null, hauteur: 1.44, longueur: 4.05 }] },
  { id: 'peugeot-208', nom: 'Peugeot 208', carburants: ['essence', 'diesel', 'electrique'], generations: [{ de: 2019, a: null, hauteur: 1.44, longueur: 4.06 }] },
  {
    id: 'volkswagen-polo',
    nom: 'Volkswagen Polo',
    carburants: ['essence', 'diesel'],
    generations: [
      // 6R et 6C, même réception CE (e1*2001/116*0510) : 1,44 ou 1,46 m selon la version, on garde 1,46.
      { de: 2009, a: 2017, hauteur: 1.46, longueur: 3.97 },
      { de: 2017, a: 2021, hauteur: 1.43, longueur: 4.05 },
      { de: 2022, a: null, hauteur: 1.44, longueur: 4.07 },
    ],
  },
  { id: 'renault-trafic-l1h1', nom: 'Renault Trafic L1H1', carburants: ['diesel'], generations: [{ de: 2014, a: null, hauteur: 1.94, longueur: 5.08 }] },
  { id: 'renault-trafic-l2h2', nom: 'Renault Trafic L2H2', carburants: ['diesel'], generations: [{ de: 2014, a: null, hauteur: 2.48, longueur: 5.48 }] },
];

const sansAccents = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

/** Modèles dont le nom contient chaque mot tapé, accents et casse ignorés. */
export function chercher(requete: string, modeles = MODELES): Modele[] {
  const mots = sansAccents(requete).split(/\s+/).filter(Boolean);
  return modeles.filter((m) => mots.every((w) => sansAccents(m.nom).includes(w)));
}

/** Libellé d'une génération : « 2017 à 2021 », « 2022 et après ». */
/**
 * Génération proposée avant que le conducteur choisisse son année : la plus haute (la plus récente
 * à hauteur égale). Zelo ne présélectionne jamais une hauteur plus basse que la vraie.
 */
export const plusHaute = (m: Modele): Generation =>
  m.generations.reduce((h, g) => (g.hauteur >= h.hauteur ? g : h));

export const periode = (g: Generation) => (g.a === null ? `${g.de} et après` : `${g.de} à ${g.a}`);

/**
 * Vignette Crit'Air d'une voiture particulière d'après le carburant et l'année de première immatriculation
 * (arrêté du 21 juin 2016). 0 = vignette verte (électrique). L'année approche la date exacte de la carte grise.
 */
export function critair(carburant: Carburant, annee: number): 0 | 1 | 2 | 3 | 4 | 5 | null {
  if (carburant === 'electrique') return 0;
  if (carburant === 'diesel') return annee >= 2011 ? 2 : annee >= 2006 ? 3 : annee >= 2001 ? 4 : annee >= 1997 ? 5 : null;
  return annee >= 2011 ? 1 : annee >= 2006 ? 2 : annee >= 1997 ? 3 : null;
}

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

/**
 * Ligne « Hauteur max. » d'un parking ou d'une borne : la limite seule tant que le véhicule est
 * inconnu, sinon le verdict (« Trop bas » comme dans la maquette apercu.html).
 */
export function ligneHauteur(profil: Pick<ProfilVehicule, 'hauteur'> | null, limite: number): { valeur: string; bas: boolean } {
  const h = formatMetres(limite);
  const passe = passeSous(profil, limite);
  if (passe === null) return { valeur: h, bas: false };
  return passe ? { valeur: `${h} · ta voiture passe`, bas: false } : { valeur: `Trop bas · ${h}`, bas: true };
}
