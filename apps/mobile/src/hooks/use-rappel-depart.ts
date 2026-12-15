import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { useEffect, useEffectEvent } from 'react';
import { Platform } from 'react-native';

import type { Place } from '@/api/geocode';
import type { RdvAgenda, Suggestion } from '@/hooks/use-partir';
import { useStored } from '@/hooks/use-stored';
import { CLE_REGLAGES, rdvKey, REGLAGES_PARTIR, remindAt, type ReglagesPartir } from '@/utils/partir';
import { formatClock } from '@/utils/route';

const CHANNEL = 'depart';
const CATEGORY = 'depart';
const ACTION_PARTIR = 'partir';
const ACTION_PAS_AUJOURDHUI = 'pas-aujourdhui';

/** Rappel programmé : son identifiant, le rendez-vous, et ce qui l'a fixé (départ, réglages). */
type Rappel = { id: string; rdv: string; cle: string };

let ready: Promise<boolean> | null = null;
/**
 * Canal Android, boutons « Partir » et « Pas aujourd'hui », autorisation : une fois par lancement.
 * Appelé quand le conducteur choisit d'être prévenu, jamais d'office.
 */
export function preparerRappels() {
  ready ??= (async () => {
    if (Platform.OS === 'android')
      await Notifications.setNotificationChannelAsync(CHANNEL, { name: 'Heure de départ', importance: AndroidImportance.HIGH });
    await Notifications.setNotificationCategoryAsync(CATEGORY, [
      { identifier: ACTION_PARTIR, buttonTitle: 'Partir', options: { opensAppToForeground: true } },
      // shortcut: ouvre l'app aussi ; sans elle, l'écart ne serait lu qu'au prochain lancement sur Android.
      { identifier: ACTION_PAS_AUJOURDHUI, buttonTitle: "Pas aujourd'hui", options: { opensAppToForeground: true } },
    ]);
    return (await Notifications.requestPermissionsAsync()).granted;
  })().catch(() => {
    ready = null;
    return false;
  });
  return ready;
}

type Data = { type: typeof CATEGORY; rdv: string; place: Place };

/**
 * Rappel « Départ à 7 h 49 » avant l'heure de départ (maquette partir.html, écran « Le rappel »).
 * Programmé sur le téléphone : il part même app fermée et sans réseau. Reprogrammé quand l'heure de
 * départ ou les réglages changent ; annulé quand le rendez-vous n'est plus dans l'agenda.
 */
export function useRappelDepart(
  s: Suggestion | null,
  rdvs: RdvAgenda[] | null,
  onPartir: (place: Place) => void,
  onPasAujourdhui: (rdv: string) => void,
) {
  const [reglages] = useStored<ReglagesPartir>(CLE_REGLAGES, REGLAGES_PARTIR);
  const [rappel, setRappel] = useStored<Rappel | null>('zelo.partir.rappel', null);

  const cle = s && reglages.rappel ? `${rdvKey(s.rdv)}:${s.depart}:${s.door}:${reglages.avant}` : null;
  // Sans suggestion, le rappel déjà programmé reste, sauf si son rendez-vous a quitté l'agenda lu
  // (supprimé, déplacé, écarté) ou si le rappel est coupé : hors ligne, il doit encore partir.
  const perime = rappel !== null && (!reglages.rappel || (rdvs !== null && !rdvs.some((r) => rdvKey(r) === rappel.rdv)));

  const appliquer = useEffectEvent(async () => {
    if (rappel && (perime || (cle !== null && rappel.cle !== cle)))
      await Notifications.cancelScheduledNotificationAsync(rappel.id).catch(() => {});
    if (!s || cle === null) return perime ? null : undefined;
    const at = remindAt(s.depart, Date.now(), reglages.avant);
    if (at === null || !(await Notifications.getPermissionsAsync()).granted || !(await preparerRappels())) return null;
    const data: Data = { type: CATEGORY, rdv: rdvKey(s.rdv), place: s.rdv.place };
    const id = await Notifications.scheduleNotificationAsync({
      content: {
        title: `Départ à ${formatClock(new Date(s.depart))} · ${s.rdv.agenda}`,
        body: `À la porte à ${formatClock(new Date(s.door))} · ${s.rdv.place.name}`,
        categoryIdentifier: CATEGORY,
        data,
      },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(at), channelId: CHANNEL },
    });
    return { id, rdv: data.rdv, cle };
  });

  const aFaire = perime || (cle !== null && rappel?.cle !== cle);
  useEffect(() => {
    if (!aFaire) return;
    let off = false;
    appliquer().then(
      (r) => !off && r !== undefined && setRappel(r),
      () => {},
    );
    return () => {
      off = true;
    };
    // Rejoué quand le rappel voulu change, pas à chaque rendu.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aFaire, cle, perime]);

  const partir = useEffectEvent(onPartir);
  const ecarter = useEffectEvent(onPasAujourdhui);
  useEffect(() => {
    const done = new Set<string>();
    const handle = (r: Notifications.NotificationResponse) => {
      const data = r.notification.request.content.data as Partial<Data> | undefined;
      const key = `${r.notification.request.identifier}:${r.actionIdentifier}`;
      if (data?.type !== CATEGORY || !data.rdv || !data.place || done.has(key)) return;
      done.add(key);
      Notifications.clearLastNotificationResponse();
      void Notifications.dismissNotificationAsync(r.notification.request.identifier).catch(() => {});
      if (r.actionIdentifier === ACTION_PAS_AUJOURDHUI) ecarter(data.rdv);
      else partir(data.place);
    };
    // App fermée : « Partir » la relance, mais l'écouteur arrive après la réponse ; on la reprend.
    const last = Notifications.getLastNotificationResponse();
    if (last) handle(last);
    const sub = Notifications.addNotificationResponseReceivedListener(handle);
    return () => sub.remove();
  }, []);
}
