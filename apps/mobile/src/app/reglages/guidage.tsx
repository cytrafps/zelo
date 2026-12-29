import { FieldGroup, Host, ListItem, Switch, Text } from '@expo/ui';
import * as Notifications from 'expo-notifications';
import { Stack } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking } from 'react-native';

import { useStored } from '@/hooks/use-stored';
import { useVoix } from '@/hooks/use-voix';
import { FeuilleVoix } from '@/screens/map/feuille-voix';
import { texte, useTheme } from '@/theme';
import { ALERTES, CLE_ALERTES, type Alertes } from '@/utils/dangers';
import { CLE_DEMO, demoPermise } from '@/utils/demo';
import { CLE_VITESSE, VITESSE, type ReglagesVitesse } from '@/utils/vitesse';
import { titreVoix } from '@/utils/voix';

import { carBluetoothAvailable, carDevice, rappelActif, reglerRappel } from '../../../modules/zelo-auto';

/**
 * Réglages › Guidage (maquettes guidage-reglages.html V2 et en-route.html V4) : la voix, la vitesse,
 * les alertes qui se coupent et le rappel à l'arrivée.
 * Accidents et secours restent affichés (arrêté du 24 mars 2026).
 */
export default function Guidage() {
  const { c, dark } = useTheme();
  // Le même réglage que le bouton haut-parleur du guidage.
  const voix = useVoix();
  const [choixVoix, setChoixVoix] = useState(false);
  const [alertes, setAlertes] = useStored<Alertes>(CLE_ALERTES, ALERTES);
  const [vitesse, setVitesse] = useStored<ReglagesVitesse>(CLE_VITESSE, VITESSE);
  const rappel = useRappel();
  const [demo, setDemo] = useStored(CLE_DEMO, false);
  const titre = (t: string) => <Text textStyle={{ ...texte.corps, color: c.texte.principal }}>{t}</Text>;
  const alerte = (k: keyof Alertes, nom: string, sous?: string) => (
    <ListItem supportingText={sous} trailing={<Switch value={alertes[k] !== false} onValueChange={(v) => setAlertes((a) => ({ ...a, [k]: v }))} />}>
      {titre(nom)}
    </ListItem>
  );
  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: 'Guidage', headerBackTitle: 'Réglages' }} />
      <Host style={{ flex: 1 }} colorScheme={dark ? 'dark' : 'light'} seedColor={c.action}>
        <FieldGroup>
          <FieldGroup.Section>
            <ListItem
              onPress={() => setChoixVoix(true)}
              trailing={<Text textStyle={{ ...texte.secondaire, color: c.texte.secondaire }}>{titreVoix(voix.niveau)}</Text>}
            >
              {titre('Voix')}
            </ListItem>
          </FieldGroup.Section>
          <FieldGroup.Section title="Vitesse">
            <ListItem
              supportingText="Quand elle est connue"
              trailing={<Switch value={vitesse.limite} onValueChange={(v) => setVitesse((x) => ({ ...x, limite: v }))} />}
            >
              {titre('Afficher la limitation')}
            </ListItem>
            <ListItem
              supportingText="Compteur en rouge et son bref"
              trailing={<Switch value={vitesse.exces} onValueChange={(v) => setVitesse((x) => ({ ...x, exces: v }))} />}
            >
              {titre('Alerte de dépassement')}
            </ListItem>
          </FieldGroup.Section>
          <FieldGroup.Section title="Alertes">
            {alerte('signalements', 'Signalements sur le trajet', 'Travaux, bouchon, objet, route fermée')}
            {alerte('zones', 'Zones de danger')}
            {alerte('meteo', 'Météo sur la route')}
            {alerte('question', 'Confirmation des signalements', 'Au passage d’un signalement')}
            <FieldGroup.SectionFooter>
              <Text textStyle={{ ...texte.secondaire, color: c.texte.secondaire }}>Les accidents et les secours restent toujours affichés.</Text>
            </FieldGroup.SectionFooter>
          </FieldGroup.Section>
          {carBluetoothAvailable && (
            <FieldGroup.Section title="À l’arrivée">
              <ListItem
                onPress={rappel.refuse ? () => void Linking.openSettings() : undefined}
                supportingText={
                  rappel.refuse
                    ? 'Notifications refusées, à autoriser dans les réglages du téléphone'
                    : carDevice()
                      ? 'Notification une fois la voiture garée'
                      : 'Notification à la fin du guidage'
                }
                trailing={<Switch value={rappel.actif && !rappel.refuse} onValueChange={(v) => void rappel.regler(v)} />}
              >
                {titre('Rien oublié à l’arrière')}
              </ListItem>
            </FieldGroup.Section>
          )}
          {demoPermise && (
            <FieldGroup.Section title="Démonstration">
              <ListItem
                supportingText="La position suit le trajet, sans GPS. Version de test seulement."
                trailing={<Switch value={demo} onValueChange={setDemo} />}
              >
                {titre('Trajet rejoué')}
              </ListItem>
            </FieldGroup.Section>
          )}
        </FieldGroup>
      </Host>
      <FeuilleVoix ouverte={choixVoix} niveau={voix.niveau} onChoisir={voix.choisir} onFermer={() => setChoixVoix(false)} />
    </>
  );
}

/** « Rien oublié à l'arrière » : le réglage vit dans le module natif, qui prévient même app fermée. */
function useRappel() {
  const [actif, setActif] = useState(rappelActif);
  // Allumé mais notifications refusées : le dire plutôt que de laisser croire qu'il partira.
  const [refuse, setRefuse] = useState(false);
  useEffect(() => {
    Notifications.getPermissionsAsync().then(
      (p) => setRefuse(actif && !p.granted),
      () => {},
    );
  }, [actif]);
  const regler = async (v: boolean) => {
    const ok = !v || (await Notifications.requestPermissionsAsync().catch(() => null))?.granted === true;
    reglerRappel(v && ok);
    setActif(v && ok);
    setRefuse(!ok);
  };
  return { actif, refuse, regler };
}
