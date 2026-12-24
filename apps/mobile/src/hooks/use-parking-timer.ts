import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { useEffect, useEffectEvent } from 'react';
import { Platform } from 'react-native';

import { useStored } from '@/hooks/use-stored';
import { FPS_EUROS, formatHeure, ZONES, type Alerte, type ZoneVoirie } from '@/utils/stationnement';

/** Minuteur du stationnement en voirie (#163). Tout reste sur le téléphone. */
export type ParkingTimer = {
  /** null : alerte de fin de gratuité, sans zone choisie. */
  zone: ZoneVoirie | null;
  cause: Alerte['cause'];
  /** ISO : l'échéance (fin du ticket, durée max ou 15 min offertes) et l'heure de l'alerte. */
  end: string;
  at: string;
  /** Notification programmée ; null si refusée ou si l'échéance était trop proche. */
  notif: string | null;
};

/** Zone retenue par emplacement (clé `spotKey`) ; `gratuite` : rue sans horodateur. */
export type ZonesRetenues = Record<string, ZoneVoirie | 'gratuite'>;

const CHANNEL = 'stationnement';
const CATEGORY = 'stationnement';
export const ACTION_PIED = 'pied';
export const ACTION_PROLONGE = 'prolonge';

// Au premier plan aussi, l'alerte s'affiche : le conducteur peut être dans Zelo à ce moment-là.
Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

let ready: Promise<boolean> | null = null;
/** Canal Android, deux réponses et autorisation : une seule fois par lancement. */
function prepare() {
  ready ??= (async () => {
    if (Platform.OS === 'android')
      await Notifications.setNotificationChannelAsync(CHANNEL, {
        name: 'Fin de stationnement',
        importance: AndroidImportance.HIGH,
      });
    await Notifications.setNotificationCategoryAsync(CATEGORY, [
      { identifier: ACTION_PROLONGE, buttonTitle: 'Ticket prolongé', options: { opensAppToForeground: true } },
      { identifier: ACTION_PIED, buttonTitle: 'Itinéraire à pied', options: { opensAppToForeground: true } },
    ]);
    const { granted } = await Notifications.requestPermissionsAsync();
    return granted;
  })().catch(() => {
    ready = null;
    return false;
  });
  return ready;
}

function message(t: Omit<ParkingTimer, 'notif'>) {
  const title = 'Stationnement : 10 min restantes';
  const end = formatHeure(new Date(t.end));
  if (t.cause === 'max')
    return {
      title,
      body: `La zone ${t.zone ? ZONES[t.zone].nom.toLowerCase() : 'payante'} a une durée limitée. Véhicule à déplacer avant ${end}, sinon forfait post-stationnement de ${FPS_EUROS} €.`,
    };
  if (t.cause === 'gratuit')
    return { title: 'Bientôt payant', body: `Le stationnement redevient payant à ${end}. Sans ticket, forfait post-stationnement de ${FPS_EUROS} €.` };
  if (t.cause === 'offert')
    return { title, body: `Les 15 minutes offertes se terminent à ${end}. Sans ticket ensuite, forfait post-stationnement de ${FPS_EUROS} €.` };
  return { title, body: `Le ticket se termine à ${end}. Ensuite, forfait post-stationnement de ${FPS_EUROS} €.` };
}

/**
 * Minuteur et alerte locale : programmée sur le téléphone, elle part sans réseau (parking souterrain,
 * zone blanche). `onResponse` reçoit l'action choisie dans la notification.
 */
export function useParkingTimer(onResponse: (action: string) => void) {
  const [timer, setTimer] = useStored<ParkingTimer | null>('zelo.stationnement', null);
  const [zones, setZones] = useStored<ZonesRetenues>('zelo.zones', {});
  const respond = useEffectEvent(onResponse);

  useEffect(() => {
    // Une réponse n'est traitée qu'une fois, même si l'écouteur et la reprise la voient tous deux.
    const done = new Set<string>();
    const handle = (r: Notifications.NotificationResponse) => {
      const key = `${r.notification.request.identifier}:${r.actionIdentifier}`;
      if (r.notification.request.content.data?.type !== CATEGORY || done.has(key)) return;
      done.add(key);
      Notifications.clearLastNotificationResponse();
      respond(r.actionIdentifier);
    };
    // App fermée : le bouton de la notification la relance, mais l'écouteur arrive après la
    // réponse. On la reprend au montage, sinon « J'y vais à pied » ouvre Zelo sans rien faire.
    const last = Notifications.getLastNotificationResponse();
    if (last) handle(last);
    const sub = Notifications.addNotificationResponseReceivedListener(handle);
    return () => sub.remove();
  }, []);

  const start = async (alert: Alerte, zone: ZoneVoirie | null) => {
    const base = { zone, cause: alert.cause, end: alert.end.toISOString(), at: alert.at.toISOString() };
    if (timer?.notif) await Notifications.cancelScheduledNotificationAsync(timer.notif).catch(() => {});
    let notif: string | null = null;
    if (alert.at.getTime() > Date.now() && (await prepare()))
      notif = await Notifications.scheduleNotificationAsync({
        content: { ...message(base), categoryIdentifier: CATEGORY, data: { type: CATEGORY } },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: alert.at, channelId: CHANNEL },
      }).catch(() => null);
    setTimer({ ...base, notif });
    return notif !== null;
  };

  const stop = () => {
    if (timer?.notif) void Notifications.cancelScheduledNotificationAsync(timer.notif).catch(() => {});
    setTimer(null);
  };

  /** Retient la zone de l'emplacement ; null l'oublie. */
  const remember = (spot: string, zone: ZoneVoirie | 'gratuite' | null) =>
    setZones(({ [spot]: _, ...rest }) => (zone ? { ...rest, [spot]: zone } : rest));

  return { timer, start, stop, zones, remember };
}
