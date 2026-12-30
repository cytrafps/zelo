import { OfflineManager, type OfflinePack, type OfflinePackStatus } from '@maplibre/maplibre-react-native';
import { useEffect, useSyncExternalStore } from 'react';

import { API_URL } from '@/api/zelo';
import { useStored } from '@/hooks/use-stored';
import { TUILES, USER_AGENT } from '@/screens/map/map-style';
import type { LatLon } from '@/utils/geo';
import { bornes, COTES, plusGrandCarre, tuiles, versionDe, ZOOM_MAX, ZOOM_PESEE, type Bornes } from '@/utils/hors-ligne';
import { fetchWithin } from '@/utils/net';

/** Ce que l'on demande : un carré et son nom. */
export type Zone = { nom: string; centre: LatLon; cote: number };
/** Rangé avec le téléchargement, dans la base de MapLibre : la seule source de vérité. */
type Fiche = Zone & { version: string; le: number; /** La carte que celle-ci remplacera une fois complète. */ remplace?: string };
export type Carte = Fiche & { id: string; bornes: Bornes; prete: boolean; pourcent: number; octets: number; /** Le serveur a répondu en erreur. */ echec: boolean };

/** « Attendre le Wi-Fi » : la zone choisie, en attendant. */
export const CLE_ATTENTE = 'zelo.hors-ligne.attente';
export type Attente = Zone & { mo: number };

// Un téléchargement continue quand l'écran change : son état vit ici, hors des composants.
let cartes: Carte[] = [];
let lecture: Promise<void> | null = null;
const abonnes = new Set<() => void>();

function changer(suivant: Carte[]) {
  cartes = suivant;
  for (const f of abonnes) f();
}
const modifier = (id: string, m: Partial<Carte>) => changer(cartes.map((c) => (c.id === id ? { ...c, ...m } : c)));

const mesure = (s: OfflinePackStatus) => ({ prete: s.state === 'complete', pourcent: Math.min(100, Math.floor(s.percentage)), octets: s.completedResourceSize, echec: false });

function avance({ id }: OfflinePack, s: OfflinePackStatus) {
  const c = cartes.find((x) => x.id === id);
  if (!c || c.prete) return;
  modifier(id, mesure(s));
  // L'ancienne n'est effacée qu'une fois la nouvelle complète : jamais de moment sans carte.
  if (s.state === 'complete' && c.remplace) void supprimer(c.remplace);
}
const echoue = ({ id }: OfflinePack) => modifier(id, { echec: true });

const ficheDe = (p: OfflinePack): Fiche | null => {
  const f = p.metadata as Partial<Fiche>;
  return f.nom && f.centre && f.cote && f.version && f.le ? (f as Fiche) : null;
};
const carteDe = (p: OfflinePack, f: Fiche): Carte => ({ ...f, id: p.id, bornes: bornes(f.centre, f.cote), prete: false, pourcent: 0, octets: 0, echec: false });

/** Lit les cartes gardées une fois par lancement, et reprend celles qui n'étaient pas finies. */
function lire() {
  lecture ??= (async () => {
    const lues: Carte[] = [];
    for (const p of await OfflineManager.getPacks()) {
      const f = ficheDe(p);
      if (f) lues.push({ ...carteDe(p, f), ...mesure(await p.status()) });
    }
    changer([...lues, ...cartes.filter((c) => !lues.some((l) => l.id === c.id))].sort((a, b) => a.le - b.le));
    // Poser l'écoute relance le téléchargement côté natif.
    for (const c of lues) if (!c.prete) await OfflineManager.addListener(c.id, avance, echoue);
    // Fermée entre la fin d'une mise à jour et l'effacement de l'ancienne carte.
    for (const c of lues) if (c.prete && c.remplace && lues.some((l) => l.id === c.remplace)) await supprimer(c.remplace);
  })().catch(() => {
    lecture = null;
  });
  return lecture;
}

const abonner = (f: () => void) => {
  abonnes.add(f);
  return () => void abonnes.delete(f);
};
const actuelles = () => cartes;

export function useCartes() {
  useEffect(() => void lire(), []);
  return useSyncExternalStore(abonner, actuelles);
}

const lisTuiles = (signal?: AbortSignal) =>
  fetchWithin(`${TUILES}/planet`, { signal, headers: { 'User-Agent': USER_AGENT } }, async (r) => {
    const v = r.ok ? versionDe(((await r.json()) as { tiles?: string[] }).tiles?.[0] ?? '') : null;
    if (!v) throw new Error(`plan OpenFreeMap : HTTP ${r.status}`);
    return v;
  });

export async function telecharger(zone: Zone, remplace?: Carte) {
  await lire();
  const version = await lisTuiles();
  const fiche: Fiche = { nom: zone.nom, centre: zone.centre, cote: zone.cote, version, le: Date.now(), ...(remplace && { remplace: remplace.id }) };
  const p = await OfflineManager.createPack(
    { mapStyle: `${API_URL}/v1/carte/style?v=${version}`, bounds: bornes(zone.centre, zone.cote), minZoom: 0, maxZoom: ZOOM_MAX, metadata: fiche },
    // Le premier avancement peut précéder la réponse : `avance` ignore une carte qu'il ne connaît pas encore.
    avance,
    echoue,
  );
  changer([...cartes, carteDe(p, fiche)]);
  avance(p, await p.status());
}

/** false : le plan n'a pas changé depuis. */
export async function mettreAJour(carte: Carte) {
  if ((await lisTuiles()) === carte.version) return false;
  await telecharger(carte, carte);
  return true;
}

export async function supprimer(id: string) {
  OfflineManager.removeListener(id);
  await OfflineManager.deletePack(id);
  changer(cartes.filter((c) => c.id !== id));
}

/** « Tout effacer de ce téléphone » : les zones gardées disent où l'on habite. */
export async function supprimerTout() {
  await lire();
  await Promise.allSettled(cartes.map((c) => supprimer(c.id)));
}

/** À poser une fois, sur la carte : lance la zone qui attendait le Wi-Fi. */
export function useAttenteWifi(wifi: boolean) {
  const [attente, setAttente] = useStored<Attente | null>(CLE_ATTENTE, null);
  useEffect(() => {
    if (!wifi || !attente) return;
    // Un échec garde la demande : elle repartira au prochain Wi-Fi.
    telecharger(attente).then(
      () => setAttente(null),
      () => {},
    );
  }, [wifi, attente, setAttente]);
}

// Poids des tuiles déjà demandés, pour ne pas les redemander en glissant la carte.
const poids = new Map<string, number>();
let versionPesee: string | null = null;

/** Le plus grand carré possible ici et sa taille. Le serveur donne le poids d'une tuile sans l'envoyer. */
export async function peser(centre: LatLon, signal: AbortSignal) {
  const v = (versionPesee ??= await lisTuiles(signal));
  const reste = tuiles(bornes(centre, COTES[0]), ZOOM_PESEE).filter((t) => !poids.has(t));
  const suivante = async () => {
    for (let t = reste.pop(); t; t = reste.pop()) {
      const cle = t;
      const octets = await fetchWithin(`${TUILES}/planet/${v}/${cle}.pbf`, { method: 'HEAD', signal, headers: { 'User-Agent': USER_AGENT } }, async (r) => (r.ok ? Number(r.headers.get('content-length')) : 0));
      // Sans le poids, pas de taille : mieux vaut le dire qu'annoncer un chiffre faux.
      if (!octets) throw new Error('poids de tuile inconnu');
      poids.set(cle, octets);
    }
  };
  // Quatre requêtes à la fois, la limite d'OpenFreeMap.
  await Promise.all([suivante(), suivante(), suivante(), suivante()]);
  return plusGrandCarre(centre, poids);
}
