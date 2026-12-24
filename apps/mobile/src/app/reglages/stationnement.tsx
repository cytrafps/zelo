import { FieldGroup, Host, ListItem, Text } from '@expo/ui';
import { Stack } from 'expo-router';

import { useStored } from '@/hooks/use-stored';
import { texte, useTheme } from '@/theme';
import { CLE_APPLI, NOM_APPLI, type Appli } from '@/utils/paiement';

const CHOIX: [Appli, string | null][] = [
  ['easypark', null],
  ['paybyphone', null],
  ['horodateur', 'Ticket papier, heure de fin à saisir dans Zelo'],
];

/**
 * Réglages › Stationnement (maquette reglages.html, V6) : l'appli retenue pour payer dans la rue, la
 * même que dans la fiche voiture. Zelo ne paie pas : il ouvre l'appli et donne le code de zone.
 */
export default function Stationnement() {
  const { c, dark } = useTheme();
  const [appli, setAppli] = useStored<Appli | null>(CLE_APPLI, null);
  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: 'Stationnement', headerBackTitle: 'Réglages' }} />
      <Host style={{ flex: 1 }} colorScheme={dark ? 'dark' : 'light'} seedColor={c.action}>
        <FieldGroup>
          <FieldGroup.Section title="Paiement en voirie">
            {CHOIX.map(([k, sous]) => (
              <ListItem
                key={k}
                onPress={() => setAppli(k)}
                supportingText={sous ?? undefined}
                trailing={appli === k ? <Text textStyle={{ ...texte.corpsFort, color: c.action }}>✓</Text> : undefined}
              >
                <Text textStyle={{ ...texte.corps, color: c.texte.principal }}>{NOM_APPLI[k]}</Text>
              </ListItem>
            ))}
            <FieldGroup.SectionFooter>
              <Text textStyle={{ ...texte.secondaire, color: c.texte.secondaire }}>
                L’application choisie s’ouvre avec le code de la zone, dans les villes dont les codes sont connus (Reims pour le moment).
              </Text>
            </FieldGroup.SectionFooter>
          </FieldGroup.Section>
        </FieldGroup>
      </Host>
    </>
  );
}
