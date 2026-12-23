import * as Notifications from 'expo-notifications';
import { useEffect, useEffectEvent } from 'react';

import type { Place } from '@/api/geocode';
import type { RdvAgenda, Suggestion } from '@/hooks/use-partir';
import { readStored, useStored } from '@/hooks/use-stored';
import { ACTION_PAS_AUJOURDHUI, CATEGORY, CLE_RAPPEL, preparerRappels, programmerRappel, type Data, type Rappel } from '@/partir/notifications';
import { CLE_REGLAGES, rdvKey, REGLAGES_PARTIR, remindAt, type ReglagesPartir } from '@/utils/partir';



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
  const [rappel, setRappel] = useStored<Rappel | null>(CLE_RAPPEL, null);

  const cle = s && reglages.rappel ? `${rdvKey(s.rdv)}:${s.depart}:${s.door}:${reglages.avant}` : null;
  // Sans suggestion, le rappel déjà programmé reste, sauf si son rendez-vous a quitté l'agenda lu
  // (supprimé, déplacé, écarté) ou si le rappel est coupé : hors ligne, il doit encore partir.
  const perime = rappel !== null && (!reglages.rappel || (rdvs !== null && !rdvs.some((r) => rdvKey(r) === rappel.rdv)));

  const appliquer = useEffectEvent(async () => {
    // Relu sur le disque : la tâche de fond a pu le reprogrammer pendant que l'app tournait.
    const actuel = readStored<Rappel | null>(CLE_RAPPEL, null);
    if (actuel?.cle === cle && cle !== null) return actuel;
    if (actuel && (perime || cle !== null)) await Notifications.cancelScheduledNotificationAsync(actuel.id).catch(() => {});
    if (!s || cle === null) return perime ? null : undefined;
    const at = remindAt(s.depart, Date.now(), reglages.avant);
    if (at === null || !(await Notifications.getPermissionsAsync()).granted || !(await preparerRappels())) return null;
    const id = await programmerRappel(
      { rdv: rdvKey(s.rdv), agenda: s.rdv.agenda, nom: s.rdv.place.name, place: s.rdv.place, depart: s.depart, door: s.door },
      at,
    );
    return { id, rdv: rdvKey(s.rdv), cle };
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
      else partir({ ...data.place, id: `agenda:${data.rdv}`, label: data.place.name, detail: '' });
    };
    // App fermée : « Partir » la relance, mais l'écouteur arrive après la réponse ; on la reprend.
    const last = Notifications.getLastNotificationResponse();
    if (last) handle(last);
    const sub = Notifications.addNotificationResponseReceivedListener(handle);
    return () => sub.remove();
  }, []);
}
