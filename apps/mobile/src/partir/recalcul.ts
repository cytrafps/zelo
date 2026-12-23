import * as BackgroundTask from 'expo-background-task';
import * as Notifications from 'expo-notifications';
import { Storage } from 'expo-sqlite/kv-store';
import * as TaskManager from 'expo-task-manager';

import { getClosures, getReports, getRoutes, type Avoid, type BBox } from '@/api/zelo';
import { readStored as lire } from '@/hooks/use-stored';
import { CLE_RAPPEL, prevenirPlusTot, programmerRappel, type Rappel } from '@/partir/notifications';
import {
  alleger,
  CLE_ECARTES,
  CLE_PREVU,
  CLE_PREVUS,
  CLE_REGLAGES,
  departAt,
  earlier,
  fermetureSurTrajet,
  PLUS_TOT_MIN,
  PREVU,
  REGLAGES_PARTIR,
  remindAt,
  type Prevu,
  type TrajetPrevu,
  type ReglagesPartir,
} from '@/utils/partir';

/**
 * « Partir plus tôt » (#344, ADR 0019) : app fermée, le système relance cette tâche au mieux toutes
 * les 15 min. Dans les 3 h avant le départ prévu, elle redemande l'itinéraire à la même heure ;
 * s'il faut partir au moins 5 min plus tôt ET qu'une rue fermée coupe le trajet prévu, elle prévient
 * et avance le rappel. Sans raison connue, rien : pas de trafic en direct autour de Reims.
 *
 * Définie au chargement du module, avant tout rendu : `app/_layout` l'importe.
 */
const TASK = 'zelo-partir';
const FENETRE_MS = 3 * 3_600_000;
const MIN = 60_000;

const ecrire = (key: string, v: unknown) => Storage.setItemSync(key, JSON.stringify(v));

const autour = (coords: readonly [number, number][]): BBox => {
  const lons = coords.map((c) => c[0]);
  const lats = coords.map((c) => c[1]);
  return [Math.min(...lons) - 0.005, Math.min(...lats) - 0.005, Math.max(...lons) + 0.005, Math.max(...lats) + 0.005];
};

export async function recalculer(now: number) {
  const r = lire<ReglagesPartir>(CLE_REGLAGES, REGLAGES_PARTIR);
  const p = lire<Prevu | null>(CLE_PREVU, null);
  if (!p || r.plusTot === false || p.depart <= now || p.depart - now > FENETRE_MS) return;
  if (lire<string[]>(CLE_ECARTES, []).includes(p.rdv)) return;
  // Trajet prévu retiré dans les réglages depuis : plus rien à surveiller.
  if (p.rdv.startsWith(PREVU) && !lire<TrajetPrevu[]>(CLE_PREVUS, []).some((t) => p.rdv.startsWith(PREVU + t.id + '@'))) return;

  const [route] = await getRoutes(p.from, p.stop, p.vehicle, { depart: p.depart, avoid: p.avoid as Avoid[] });
  if (!route) return;
  const next = departAt(p.start, route.duration, p.walk, r.avance);
  if (Math.round((p.depart - next) / MIN) < PLUS_TOT_MIN) return;
  const box = autour(p.coords);
  const [fermetures, signalements] = await Promise.all([getClosures(box).catch(() => []), getReports(box).catch(() => [])]);
  const raison = fermetureSurTrajet(p.coords, fermetures, signalements, next);
  const minutes = earlier(p.depart, next, raison);
  if (minutes === null || raison === null) return;

  const d = { ...p, depart: next };
  await prevenirPlusTot(d, minutes, raison);
  // Le rappel suit la nouvelle heure ; le tracé du détour devient la référence.
  const ancien = lire<Rappel | null>(CLE_RAPPEL, null);
  if (ancien) await Notifications.cancelScheduledNotificationAsync(ancien.id).catch(() => {});
  const at = r.rappel ? remindAt(next, Date.now(), r.avant) : null;
  const id = at === null ? null : await programmerRappel(d, at);
  ecrire(CLE_RAPPEL, id && { id, rdv: p.rdv, cle: `${p.rdv}:${next}:${p.door}:${r.avant}` });
  ecrire(CLE_PREVU, { ...d, coords: alleger(route.coordinates) } satisfies Prevu);
}

TaskManager.defineTask(TASK, async () => {
  try {
    await recalculer(Date.now());
    return BackgroundTask.BackgroundTaskResult.Success;
  } catch {
    return BackgroundTask.BackgroundTaskResult.Failed;
  }
});

/** Inscrit la tâche quand un trajet est prévu et « Partir plus tôt » allumé ; la retire sinon. */
export async function surveiller(oui: boolean) {
  const inscrite = await TaskManager.isTaskRegisteredAsync(TASK);
  if (oui && !inscrite) await BackgroundTask.registerTaskAsync(TASK, { minimumInterval: 15 });
  if (!oui && inscrite) await BackgroundTask.unregisterTaskAsync(TASK);
}
