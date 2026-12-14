import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';

import { useStored } from '@/hooks/use-stored';
import { CLE_ENTRETIEN, rappels, type Entretien } from '@/utils/entretien';

const CHANNEL = 'entretien';

/** Rappels programmés : leur empreinte (pour ne rien refaire au lancement) et leurs identifiants. */
type Programmes = { cle: string; ids: string[] };

/**
 * Carnet d'entretien et ses rappels locaux : chaque changement annule les rappels programmés et
 * programme les nouveaux, sans serveur. L'autorisation n'est demandée qu'au premier rappel à poser.
 * « Tout effacer » vide la clé et annule toutes les notifications programmées.
 */
export function useEntretien() {
  const [entretien, setEntretien] = useStored<Entretien>(CLE_ENTRETIEN, { rappel: true });
  const [programmes, setProgrammes] = useStored<Programmes>('zelo.entretien-rappels', { cle: '', ids: [] });
  const courant = useRef(programmes);
  // Une mise à jour à la fois : la suivante annule ce que la précédente vient de programmer.
  const file = useRef(Promise.resolve());

  useEffect(() => {
    const voulus = rappels(entretien);
    const cle = JSON.stringify(voulus.map((r) => [r.id, r.at.getTime(), r.title]));
    file.current = file.current.then(async () => {
      const avant = courant.current;
      if (cle === avant.cle) return;
      await Promise.all(avant.ids.map((id) => Notifications.cancelScheduledNotificationAsync(id).catch(() => {})));
      const ids: string[] = [];
      if (voulus.length && (await autoriser()))
        for (const r of voulus) {
          const id = await Notifications.scheduleNotificationAsync({
            content: { title: r.title, body: r.body, data: { type: CHANNEL } },
            trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: r.at, channelId: CHANNEL },
          }).catch(() => null);
          if (id) ids.push(id);
        }
      courant.current = { cle, ids };
      setProgrammes(courant.current);
    });
  }, [entretien, setProgrammes]);

  return [entretien, setEntretien] as const;
}

async function autoriser() {
  if (Platform.OS === 'android')
    await Notifications.setNotificationChannelAsync(CHANNEL, { name: 'Entretien du véhicule', importance: AndroidImportance.DEFAULT }).catch(() => {});
  const { granted } = await Notifications.requestPermissionsAsync().catch(() => ({ granted: false }));
  return granted;
}
