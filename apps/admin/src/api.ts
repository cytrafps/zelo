// Ce que l'API donne à l'équipe (services/api/internal/httpapi, ADR 0033 à 0035). Dates en ISO 8601.
export const API: string = import.meta.env.VITE_API ?? 'https://zelo.skadetweaks.com';

export type Session = { name: string; team: { name: string; seenAt: string | null }[] };
export type Passage = { startedAt: string; endedAt: string | null; items: number | null; error: string };
export type EtatSource = 'a_jour' | 'en_cours' | 'en_retard' | 'manquante';
export type Source = { source: string; state: EtatSource; everyS: number; items: number | null; okAt: string | null; runs: Passage[] };
export type Service = 'serveur' | 'itineraires' | 'rapidite' | 'signalements' | 'donnees' | 'sauvegarde';
export type Incident = { service: Service; from: string; to: string; source?: string; fastPct?: number };
export type Point = { at: string; trips: number; before: number };
export type Activite = { from: string; to: string; since: string | null; step: 'hour' | 'day'; trips: Point[]; fastPct: number | null; incidents: Incident[] };
export type Usage = { total: number; free: number };
export type Serveur = {
  version: string;
  startedAt: string;
  mapAt: string | null;
  disk: Usage | null;
  memory: Usage | null;
  backupAt: string | null;
  weather: { calls: number; perDay: number };
};
export type Action = { at: string; author: string; action: string; target: string; detail: { kind?: string; radiusM?: number; minutes?: number } };
export type Interdiction = { id: number; lat: number; lon: number; radiusM: number; createdAt: string; endsAt: string; author: string };
export type Signalement = { id: number; kind: string; lat: number; lon: number; createdAt: string; expiresAt: string; confirmations: number; denials: number };
export type NouvelleInterdiction = { lat: number; lon: number; radiusM: number; minutes: number; agglo: boolean };

export type Periode = 1 | 7 | 30;
export type Donnees = {
  session: Session;
  sources: Source[];
  periode: Periode;
  activite: Activite;
  serveur: Serveur;
  actions: Action[];
  interdictions: Interdiction[];
  signalements: Signalement[];
};

/** Le serveur a répondu, mais pas ce qu'on demandait. Sans réponse du tout, fetch lève une autre erreur. */
export class Refus extends Error {
  constructor(
    readonly code: number,
    message: string,
  ) {
    super(message);
  }
}

/** Personne n'est connecté, ou ce compte n'est plus de l'équipe. */
export class Dehors extends Error {}

async function appel<T>(chemin: string, method = 'GET', corps?: unknown): Promise<T> {
  const res = await fetch(`${API}/v1/admin/${chemin}`, {
    method,
    credentials: 'include',
    signal: AbortSignal.timeout(15_000),
    // Une action lancée juste avant de fermer l'onglet doit partir quand même.
    keepalive: method !== 'GET',
    ...(corps !== undefined && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps) }),
  });
  const texte = await res.text();
  if (!res.ok) {
    let message = '';
    try {
      message = (JSON.parse(texte) as { error?: string }).error ?? '';
    } catch {
      // 404 en texte brut : le code suffit
    }
    throw new Refus(res.status, message);
  }
  return (texte ? JSON.parse(texte) : undefined) as T;
}

const liste = async <T>(chemin: string) => (await appel<{ items: T[] }>(chemin)).items;

export async function toutLire(periode: Periode): Promise<Donnees> {
  // La session d'abord : sans elle, les autres répondraient toutes 404.
  const session = await appel<Session>('session').catch((e: unknown) => {
    throw e instanceof Refus && e.code === 404 ? new Dehors() : e;
  });
  const [sources, activite, serveur, actions, interdictions, signalements] = await Promise.all([
    liste<Source>('sources'),
    appel<Activite>(`activity?days=${periode}`),
    appel<Serveur>('server'),
    liste<Action>('actions'),
    liste<Interdiction>('occultations'),
    liste<Signalement>('reports'),
  ]);
  return { session, sources, periode, activite, serveur, actions, interdictions, signalements };
}

export const relancer = (source: string) => appel<void>(`sources/${encodeURIComponent(source)}/runs`, 'POST');
export const retirer = (id: number) => appel<void>(`reports/${id}`, 'DELETE');
export const interdire = (z: NouvelleInterdiction) => appel<{ id: number }>('occultations', 'POST', z);
export const lever = (id: number) => appel<void>(`occultations/${id}`, 'DELETE');
export const seDeconnecter = () => appel<void>('session', 'DELETE');
export const connexion = (autreCompte: boolean) => `${API}/v1/admin/login${autreCompte ? '?compte=autre' : ''}`;

type Adresse = { features: { properties: { street?: string; name?: string; city?: string } }[] };

async function adresse(lat: number, lon: number) {
  const res = await fetch(`https://data.geopf.fr/geocodage/reverse?lon=${lon}&lat=${lat}&limit=1&index=address`);
  if (!res.ok) throw new Error(`IGN : code ${res.status}`);
  return ((await res.json()) as Adresse).features[0]?.properties;
}

/** « Rue Hincmar, Reims » : l'adresse la plus proche d'un signalement, public par nature. */
export async function rueDe(lat: number, lon: number) {
  const p = await adresse(lat, lon);
  return [p?.street ?? p?.name, p?.city].filter((x, i, l) => x && l.indexOf(x) === i).join(', ') || null;
}

/** La commune d'une interdiction. Position arrondie à 1 km : le lieu d'un contrôle ne sort pas de Zelo. */
export async function communeDe(lat: number, lon: number) {
  return (await adresse(Math.round(lat * 100) / 100, Math.round(lon * 100) / 100))?.city ?? null;
}
