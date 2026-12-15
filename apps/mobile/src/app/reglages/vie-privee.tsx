import { BottomSheet, Button, Column, FieldGroup, Host, List, ListItem, Text } from '@expo/ui';
import * as Calendar from 'expo-calendar';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import { Storage } from 'expo-sqlite/kv-store';
import { router, Stack } from 'expo-router';
import { useEffect, useState } from 'react';
import { AppState, Linking } from 'react-native';

import { API_URL } from '@/api/zelo';
import { useNow } from '@/hooks/use-now';
import { useStored } from '@/hooks/use-stored';
import { stopNavigationUpdates } from '@/location/navigation-task';
import { texte, useTheme, type Couleurs } from '@/theme';
import { deviceId, forgetDeviceId } from '@/utils/device';
import { effacerTout } from '@/utils/effacer';
import type { EvModel } from '@/utils/ev';
import { parseCar } from '@/utils/parked';
import { CLE_LIEUX, type Lieu } from '@/utils/lieux';
import { CLE_AGENDAS, CLE_PREVUS, prevusAVenir, type TrajetPrevu } from '@/utils/partir';
import { CLE_PROFIL, type ProfilVehicule } from '@/utils/vehicules';
import { carBluetoothAvailable, carDevice, setCarDevice, takeCarEvents } from '../../../modules/zelo-auto';

type Etat = 'autorisee' | 'toujours' | 'refusee' | 'jamais';
const LIBELLE: Record<Etat, string> = {
  autorisee: 'Pendant l’utilisation',
  toujours: 'Toujours',
  refusee: 'Refusée',
  jamais: 'Jamais demandée',
};

function etat(p: { granted: boolean; status: string }): Etat {
  if (p.granted) return 'autorisee';
  return p.status === 'undetermined' ? 'jamais' : 'refusee';
}

/** État des autorisations, relu au retour des réglages du système. */
function useAutorisations() {
  const [position, setPosition] = useState<Etat | null>(null);
  const [notif, setNotif] = useState<Etat | null>(null);
  const [agenda, setAgenda] = useState<Etat | null>(null);
  useEffect(() => {
    const lire = async () => {
      const [avant, fond, n, a] = await Promise.all([
        Location.getForegroundPermissionsAsync(),
        Location.getBackgroundPermissionsAsync(),
        Notifications.getPermissionsAsync(),
        Calendar.getCalendarPermissions(),
      ]).catch(() => [null, null, null, null] as const);
      if (avant) setPosition(fond?.granted ? 'toujours' : etat(avant));
      if (n) setNotif(n.granted ? 'autorisee' : etat(n));
      if (a) setAgenda(etat(a));
    };
    void lire();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && void lire());
    return () => sub.remove();
  }, []);
  return { position, notif, agenda };
}

/**
 * Réglages › Vie privée (maquette reglages.html, V3 de la vie privée) : ce qui reste sur le téléphone, ce qui part sans
 * nom, les autorisations, puis « Tout effacer de ce téléphone » (#285). Seul ce que l'app garde vraiment
 * est listé : pas de ligne pour une fonction qui n'existe pas encore.
 */
export default function ViePrivee() {
  const { c, dark } = useTheme();
  const [recents] = useStored<unknown[]>('zelo.recents', []);
  // Zone payante retenue par rue (arrondie à 100 m), pour ne pas reposer la question (use-parking-timer).
  const [rues] = useStored<Record<string, string>>('zelo.zones', {});
  const [lieux] = useStored<{ maison?: Lieu; travail?: Lieu }>(CLE_LIEUX, {});
  const [profil] = useStored<ProfilVehicule | null>(CLE_PROFIL, null);
  // Modèle électrique choisi dans la fiche voiture, quand le premier lancement a été passé.
  const [ve] = useStored<EvModel | null>('zelo.ve', null);
  const [voiture] = useState(() => parseCar(Storage.getItemSync('zelo.voiture')));
  const { position, notif, agenda } = useAutorisations();
  const [agendas] = useStored<string[]>(CLE_AGENDAS, []);
  const [prevus] = useStored<TrajetPrevu[]>(CLE_PREVUS, []);
  const now = useNow(60_000);
  const nbPrevus = prevusAVenir(prevus, now).length;
  const [confirmer, setConfirmer] = useState(false);
  const [efface, setEfface] = useState(false);
  const nbLieux = [lieux.maison, lieux.travail].filter(Boolean).length;
  const reliee = carBluetoothAvailable ? carDevice() : null;
  const [id] = useState(deviceId);

  const valeur = (v: string) => <Text textStyle={{ ...texte.secondaire, color: c.texte.secondaire }}>{v}</Text>;
  const titre = (t: string, couleur = c.texte.principal) => <Text textStyle={{ ...texte.corps, color: couleur }}>{t}</Text>;
  const systeme = () => void Linking.openSettings();

  const toutEffacer = async () => {
    setEfface(true);
    await effacerTout({
      cles: () => Storage.getAllKeysSync(),
      retirer: (k) => void Storage.removeItemSync(k),
      arreterGuidage: stopNavigationUpdates,
      annulerNotifications: () => Promise.all([Notifications.cancelAllScheduledNotificationsAsync(), Notifications.dismissAllNotificationsAsync()]),
      oublierVoiture: () => {
        setCarDevice(null);
        takeCarEvents();
      },
      oublierAppareil: forgetDeviceId,
    });
    setConfirmer(false);
    // Repart du premier lancement : chaque écran relit un stockage vide, rien de l'ancien état ne reste en mémoire.
    router.dismissAll();
    router.replace('/premier');
  };

  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: 'Vie privée', headerBackTitle: 'Réglages' }} />
      <Host style={{ flex: 1 }} colorScheme={dark ? 'dark' : 'light'} seedColor={c.action}>
        <FieldGroup>
          <FieldGroup.Section title="Sur ce téléphone seulement">
            <ListItem trailing={valeur(voiture ? (voiture.place ?? 'Notée') : 'Aucune')}>{titre('Ta voiture garée')}</ListItem>
            <ListItem trailing={valeur(String(Object.keys(rues).length))}>{titre('Rues où tu t’es garé')}</ListItem>
            <ListItem trailing={valeur(String(recents.length))}>{titre('Recherches récentes')}</ListItem>
            <ListItem trailing={valeur(nbLieux ? String(nbLieux) : 'Aucun')}>{titre('Maison et Travail')}</ListItem>
            <ListItem trailing={valeur(profil?.nom ?? (ve ? `${ve.brand} ${ve.model}` : 'Aucun'))}>{titre('Ton véhicule')}</ListItem>
            <ListItem
              onPress={() => router.push('/reglages/partir')}
              supportingText="Agendas lus, trajets prévus"
              trailing={valeur(agendas.length ? `${agendas.length} agenda${agendas.length > 1 ? 's' : ''}` : nbPrevus ? `${nbPrevus} prévu${nbPrevus > 1 ? 's' : ''}` : 'Aucun')}
            >
              {titre('Quand partir')}
            </ListItem>
            <FieldGroup.SectionFooter>
              <Note c={c}>Rien de tout cela n’est envoyé à Zelo. De l’agenda, seuls l’heure et le lieu sont lus.</Note>
            </FieldGroup.SectionFooter>
          </FieldGroup.Section>

          <FieldGroup.Section title="Partagé sans ton nom">
            <ListItem trailing={valeur('Sans compte')} supportingText="Un par un, quand tu les envoies">
              {titre('Signalements')}
            </ListItem>
            <ListItem supportingText={id}>{titre('Identifiant de ce téléphone')}</ListItem>
            <FieldGroup.SectionFooter>
              <Note c={c}>Ni vidéo, ni photo, ni trajet. L’identifiant change tous les 30 jours ; donne-le seulement pour demander l’accès à tes signalements ou leur effacement.</Note>
            </FieldGroup.SectionFooter>
          </FieldGroup.Section>

          <FieldGroup.Section title="Autorisations">
            <ListItem onPress={systeme} trailing={valeur(position ? LIBELLE[position] : '…')}>{titre('Position')}</ListItem>
            <ListItem onPress={systeme} trailing={valeur(notif ? (notif === 'autorisee' ? 'Autorisées' : LIBELLE[notif]) : '…')}>
              {titre('Notifications')}
            </ListItem>
            {carBluetoothAvailable && <ListItem trailing={valeur(reliee ? '1 voiture' : 'Aucune')}>{titre('Voiture reliée')}</ListItem>}
            <ListItem onPress={systeme} supportingText="Lecture seule" trailing={valeur(agenda ? (agenda === 'autorisee' ? 'Autorisé' : LIBELLE[agenda]) : '…')}>
              {titre('Agenda')}
            </ListItem>
            <FieldGroup.SectionFooter>
              <Note c={c}>Chacune se change dans les réglages du téléphone.</Note>
            </FieldGroup.SectionFooter>
          </FieldGroup.Section>

          <FieldGroup.Section>
            <ListItem onPress={() => void Linking.openURL(`${API_URL}/confidentialite`)} supportingText="Ce qui part, à qui, combien de temps">
              {titre('Politique de confidentialité')}
            </ListItem>
          </FieldGroup.Section>

          <FieldGroup.Section>
            <ListItem onPress={() => setConfirmer(true)}>{titre('Tout effacer de ce téléphone', c.alerte.base)}</ListItem>
          </FieldGroup.Section>
        </FieldGroup>
      </Host>

      {/* Hôte à part, comme les autres feuilles de l'app : la feuille ne partage pas la mise en page de la liste. */}
      <Host matchContents colorScheme={dark ? 'dark' : 'light'} seedColor={c.action}>
        <BottomSheet isPresented={confirmer} onDismiss={() => !efface && setConfirmer(false)} snapPoints={['half']}>
          <Column spacing={8} style={{ paddingHorizontal: 20, paddingTop: 20 }}>
            <Text textStyle={{ ...texte.titre, color: c.texte.principal }}>Tout effacer de ce téléphone ?</Text>
            <Text textStyle={{ ...texte.corps, color: c.texte.secondaire }}>
              {'Ta voiture garée, les rues où tu t’es garé, tes recherches récentes, Maison et Travail, ton véhicule, tes trajets prévus et tes réglages.'}
            </Text>
            <Note c={c}>Les signalements déjà envoyés restent sur la carte, sans lien avec toi.</Note>
          </Column>
          <List>
            <ListItem onPress={efface ? undefined : () => void toutEffacer()}>{titre(efface ? 'Effacement…' : 'Tout effacer', c.alerte.base)}</ListItem>
          </List>
          <Button label="Annuler" variant="text" disabled={efface} onPress={() => setConfirmer(false)} />
        </BottomSheet>
      </Host>
    </>
  );
}

function Note({ c, children }: { c: Couleurs; children: string }) {
  return <Text textStyle={{ ...texte.secondaire, color: c.texte.secondaire }}>{children}</Text>;
}
