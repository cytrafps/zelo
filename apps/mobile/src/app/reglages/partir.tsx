import { FieldGroup, Host, ListItem, Picker, Switch, Text } from '@expo/ui';
import * as Notifications from 'expo-notifications';
import { router, Stack } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking } from 'react-native';

import { preparerRappels } from '@/partir/notifications';
import { useNow } from '@/hooks/use-now';
import { useStored } from '@/hooks/use-stored';
import { texte, useTheme } from '@/theme';
import { CLE_AGENDAS, CLE_PREVUS, CLE_REGLAGES, jour, prevusAVenir, REGLAGES_PARTIR, type ReglagesPartir, type TrajetPrevu } from '@/utils/partir';
import { formatClock } from '@/utils/route';

const AVANT = [5, 10, 15, 20, 30];
const AVANCE = [0, 3, 5, 10, 15];

/**
 * Réglages › Quand partir (maquette partir.html, « Réglages ») : les agendas lus, le rappel,
 * « Partir plus tôt », l'avance et les trajets prévus.
 */
export default function QuandPartir() {
  const { c, dark } = useTheme();
  const [agendas] = useStored<string[]>(CLE_AGENDAS, []);
  const [r, setR] = useStored<ReglagesPartir>(CLE_REGLAGES, REGLAGES_PARTIR);
  const now = useNow(60_000);
  const [tous] = useStored<TrajetPrevu[]>(CLE_PREVUS, []);
  const prevus = prevusAVenir(tous, now);
  // Rappel allumé mais notifications refusées : le dire plutôt que de laisser croire qu'il partira.
  const [refuse, setRefuse] = useState(false);
  useEffect(() => {
    Notifications.getPermissionsAsync().then(
      (p) => setRefuse(r.rappel && p.status === 'denied'),
      () => {},
    );
  }, [r.rappel]);
  const titre = (t: string) => <Text textStyle={{ ...texte.corps, color: c.texte.principal }}>{t}</Text>;
  const valeur = (v: string) => <Text textStyle={{ ...texte.secondaire, color: c.texte.secondaire }}>{v}</Text>;
  const minutes = (liste: number[], v: number, set: (n: number) => void, label: string) => (
    <Picker selectedValue={v} onValueChange={set} accessibilityLabel={label}>
      {liste.map((n) => (
        <Picker.Item key={n} label={n === 0 ? 'Aucune' : `${n} min`} value={n} />
      ))}
    </Picker>
  );
  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: 'Quand partir', headerBackTitle: 'Réglages' }} />
      <Host style={{ flex: 1 }} colorScheme={dark ? 'dark' : 'light'} seedColor={c.action}>
        <FieldGroup>
          <FieldGroup.Section>
            <ListItem onPress={() => router.push('/reglages/agendas')} trailing={valeur(agendas.length ? String(agendas.length) : 'Aucun')}>
              {titre('Agendas lus')}
            </ListItem>
            <ListItem
              onPress={refuse ? () => void Linking.openSettings() : undefined}
              supportingText={refuse ? 'Notifications refusées : ouvrir les réglages du téléphone' : 'Une notification par rendez-vous'}
              trailing={
                <Switch
                  value={r.rappel && !refuse}
                  onValueChange={async (v) => {
                    // L'interrupteur ne reste allumé que si le téléphone laisse vraiment partir le rappel.
                    const ok = !v || (await preparerRappels());
                    setRefuse(!ok);
                    setR((x) => ({ ...x, rappel: v && ok }));
                  }}
                />
              }
            >
              {titre('Me prévenir avant de partir')}
            </ListItem>
            {r.rappel && (
              <ListItem trailing={minutes(AVANT, r.avant, (n) => setR((x) => ({ ...x, avant: n })), 'Combien de temps avant')}>
                {titre('Combien de temps avant')}
              </ListItem>
            )}
            <ListItem
              supportingText="Route fermée sur le trajet"
              trailing={<Switch value={r.plusTot !== false} onValueChange={(v) => setR((x) => ({ ...x, plusTot: v }))} />}
            >
              {titre('Partir plus tôt si besoin')}
            </ListItem>
          </FieldGroup.Section>
          <FieldGroup.Section title="L'heure de départ">
            <ListItem
              supportingText="Arriver avant l'heure du rendez-vous"
              trailing={minutes(AVANCE, r.avance, (n) => setR((x) => ({ ...x, avance: n })), 'Avance')}
            >
              {titre('Avance')}
            </ListItem>
            <ListItem
              onPress={() => router.push('/reglages/trajets-prevus')}
              supportingText={prevus[0] ? `${prevus[0].place.name} ${jour(prevus[0].porte, now)} à ${formatClock(new Date(prevus[0].porte))}` : 'Depuis l’aperçu d’un trajet, menu Départ'}
              trailing={valeur(String(prevus.length))}
            >
              {titre('Trajets prévus')}
            </ListItem>
            <FieldGroup.SectionFooter>
              <Text textStyle={{ ...texte.secondaire, color: c.texte.secondaire }}>
                {"Durée du trajet, marche jusqu'à la porte, rues fermées, plus ton avance. Pas de trafic en direct à Reims pour l'instant."}
              </Text>
            </FieldGroup.SectionFooter>
          </FieldGroup.Section>
        </FieldGroup>
      </Host>
    </>
  );
}
