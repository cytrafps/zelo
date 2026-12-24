import { Button, FieldGroup, Host, ListItem, Text } from '@expo/ui';
import { Stack } from 'expo-router';

import { useNow } from '@/hooks/use-now';
import { useStored } from '@/hooks/use-stored';
import { texte, useTheme } from '@/theme';
import { CLE_PREVUS, jour, prevusAVenir, type TrajetPrevu } from '@/utils/partir';
import { formatClock } from '@/utils/route';

/** Réglages › Quand partir › Trajets prévus : ceux à venir, chacun retirable. Les passés s'effacent seuls. */
export default function TrajetsPrevus() {
  const { c, dark } = useTheme();
  const now = useNow(60_000);
  const [tous, setTous] = useStored<TrajetPrevu[]>(CLE_PREVUS, []);
  const prevus = prevusAVenir(tous, now);
  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: 'Trajets prévus', headerBackTitle: 'Quand partir' }} />
      <Host style={{ flex: 1 }} colorScheme={dark ? 'dark' : 'light'} seedColor={c.action}>
        <FieldGroup>
          <FieldGroup.Section>
            {prevus.map((p) => (
              <ListItem
                key={p.id}
                supportingText={`${p.depuis ? `Depuis ${p.depuis.name}, arrivée` : 'Arrivée'} ${jour(p.porte, now)} à ${formatClock(new Date(p.porte))}`}
                trailing={<Button label="Retirer" variant="text" onPress={() => setTous((l) => prevusAVenir(l, Date.now()).filter((x) => x.id !== p.id))} />}
              >
                <Text textStyle={{ ...texte.corps, color: c.texte.principal }}>{p.place.name}</Text>
              </ListItem>
            ))}
            <FieldGroup.SectionFooter>
              <Text textStyle={{ ...texte.secondaire, color: c.texte.secondaire }}>
                {prevus.length
                  ? 'Un rappel indique l’heure de départ, comme pour un rendez-vous de l’agenda.'
                  : 'Aucun trajet prévu. Pour en ajouter un : aperçu d’un trajet, menu « Départ », « Prévoir ce trajet ».'}
              </Text>
            </FieldGroup.SectionFooter>
          </FieldGroup.Section>
        </FieldGroup>
      </Host>
    </>
  );
}
