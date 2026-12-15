import { FieldGroup, Host, ListItem, Picker, Switch, Text } from '@expo/ui';
import { router, Stack } from 'expo-router';

import { preparerRappels } from '@/partir/notifications';
import { useStored } from '@/hooks/use-stored';
import { texte, useTheme } from '@/theme';
import { CLE_AGENDAS, CLE_REGLAGES, REGLAGES_PARTIR, type ReglagesPartir } from '@/utils/partir';

const AVANT = [5, 10, 15, 20, 30];
const AVANCE = [0, 3, 5, 10, 15];

/**
 * Réglages › Quand partir (maquette partir.html, « Réglages ») : les agendas lus, le rappel,
 * « Partir plus tôt » et l'avance. Les trajets prévus arriveront avec « Prévoir un trajet ».
 */
export default function QuandPartir() {
  const { c, dark } = useTheme();
  const [agendas] = useStored<string[]>(CLE_AGENDAS, []);
  const [r, setR] = useStored<ReglagesPartir>(CLE_REGLAGES, REGLAGES_PARTIR);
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
              supportingText="Une notification par rendez-vous"
              trailing={
                <Switch
                  value={r.rappel}
                  onValueChange={(v) => {
                    if (v) void preparerRappels();
                    setR((x) => ({ ...x, rappel: v }));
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
