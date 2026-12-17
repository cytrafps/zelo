import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';

import type { LatLon } from '@/utils/geo';
import { formatClock } from '@/utils/route';

// Notifications de « Quand partir » (#344), partagées par l'app et la tâche de fond.

const CHANNEL = 'depart';
export const CATEGORY = 'depart';
const ACTION_PARTIR = 'partir';
export const ACTION_PAS_AUJOURDHUI = 'pas-aujourdhui';

/** Rappel programmé : son identifiant, le rendez-vous, et ce qui l'a fixé (départ, réglages). */
export type Rappel = { id: string; rdv: string; cle: string };
export const CLE_RAPPEL = 'zelo.partir.rappel';

/** Ce que porte la notification : de quoi ouvrir le trajet (« Partir ») ou écarter le rendez-vous. */
export type Data = { type: typeof CATEGORY; rdv: string; place: LatLon & { name: string } };

/** Ce qu'il faut pour écrire un rappel. */
export type Depart = { rdv: string; agenda: string; nom: string; place: LatLon; depart: number; door: number };

let canal: Promise<void> | null = null;
/** Canal Android et boutons « Partir », « Pas aujourd'hui » : une fois par lancement, sans rien demander. */
function preparerCanal() {
  canal ??= (async () => {
    if (Platform.OS === 'android')
      await Notifications.setNotificationChannelAsync(CHANNEL, { name: 'Heure de départ', importance: AndroidImportance.HIGH });
    await Notifications.setNotificationCategoryAsync(CATEGORY, [
      { identifier: ACTION_PARTIR, buttonTitle: 'Partir', options: { opensAppToForeground: true } },
      // shortcut: ouvre l'app aussi ; sans elle, l'écart ne serait lu qu'au prochain lancement sur Android.
      { identifier: ACTION_PAS_AUJOURDHUI, buttonTitle: "Pas aujourd'hui", options: { opensAppToForeground: true } },
    ]);
  })().catch(() => {
    canal = null;
  });
  return canal;
}

let ready: Promise<boolean> | null = null;
/** Canal, boutons et autorisation. Appelé quand le conducteur choisit d'être prévenu, jamais d'office. */
export function preparerRappels() {
  ready ??= preparerCanal()
    .then(() => Notifications.requestPermissionsAsync())
    .then((p) => {
      // Refusée : on redemandera la prochaine fois (le conducteur a pu l'accorder dans les réglages).
      if (!p.granted) ready = null;
      return p.granted;
    })
    .catch(() => {
      ready = null;
      return false;
    });
  return ready;
}

const data = (d: Depart): Data => ({ type: CATEGORY, rdv: d.rdv, place: { lat: d.place.lat, lon: d.place.lon, name: d.nom } });

/** « Départ à 7 h 49 · Alternance ADM », à l'heure `at` ; programmé sur le téléphone. */
export async function programmerRappel(d: Depart, at: number) {
  await preparerCanal();
  return Notifications.scheduleNotificationAsync({
    content: {
      title: `Départ à ${formatClock(new Date(d.depart))} · ${d.agenda}`,
      body: `À la porte à ${formatClock(new Date(d.door))} · ${d.nom}`,
      categoryIdentifier: CATEGORY,
      data: data(d),
    },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(at), channelId: CHANNEL },
  });
}

/** « Partir à 7 h 40, 9 min plus tôt », tout de suite, avec sa raison (maquette, écran « Plus tôt »). */
export async function prevenirPlusTot(d: Depart, minutes: number, raison: string) {
  await preparerCanal();
  return Notifications.scheduleNotificationAsync({
    content: {
      title: `Partir à ${formatClock(new Date(d.depart))}, ${minutes} min plus tôt`,
      body: `${raison}. Par un détour, à la porte à ${formatClock(new Date(d.door))}.`,
      categoryIdentifier: CATEGORY,
      data: data(d),
    },
    trigger: { channelId: CHANNEL },
  });
}
