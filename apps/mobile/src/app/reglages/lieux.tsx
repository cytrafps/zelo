import { Stack } from 'expo-router';
import { ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ChoixLieux } from '@/screens/lieux';
import { espace, useTheme } from '@/theme';

/** Réglages › Maison et Travail : les deux raccourcis de l'accueil. */
export default function Lieux() {
  const { c } = useTheme();
  const bas = useSafeAreaInsets().bottom;
  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: 'Maison et Travail', headerBackTitle: 'Retour' }} />
      <ScrollView
        style={{ flex: 1, backgroundColor: c.fond.surface }}
        contentContainerStyle={{ paddingHorizontal: espace[6], paddingBottom: bas + espace[6] }}
        keyboardShouldPersistTaps="handled"
      >
        <ChoixLieux />
      </ScrollView>
    </>
  );
}
