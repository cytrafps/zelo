import { FieldGroup, Host, ListItem, Text } from '@expo/ui';
import { router, Stack } from 'expo-router';

import { texte, useTheme } from '@/theme';

/**
 * Réglages (maquette docs/maquettes/reglages.html, V6). Pas de compte : tout ce qui est réglé ici reste
 * sur le téléphone. Seules les lignes dont l'écran existe sont montrées ; véhicules, stationnement,
 * notifications et accessibilité arriveront avec le leur.
 */
export default function Reglages() {
  const { c, dark } = useTheme();
  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: 'Réglages', headerBackTitle: 'Carte' }} />
      <Host style={{ flex: 1 }} colorScheme={dark ? 'dark' : 'light'} seedColor={c.action}>
        <FieldGroup>
          <FieldGroup.Section>
            <ListItem onPress={() => router.push('/reglages/vie-privee')} supportingText="Ce qui reste sur le téléphone, tout effacer">
              <Text textStyle={{ ...texte.corps, color: c.texte.principal }}>Vie privée</Text>
            </ListItem>
          </FieldGroup.Section>
        </FieldGroup>
      </Host>
    </>
  );
}
