import { router, Stack, useLocalSearchParams } from 'expo-router';
import { ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ChoixLieux } from '@/screens/lieux';
import { espace, useTheme } from '@/theme';
import { NOM_LIEU } from '@/utils/lieux';

/** Maison et Travail : la liste depuis les réglages, ou directement un des deux depuis l'accueil (`lieu`). */
export default function Lieux() {
  const { c } = useTheme();
  const bas = useSafeAreaInsets().bottom;
  const { lieu } = useLocalSearchParams<{ lieu?: string }>();
  const ouvre = lieu === 'maison' || lieu === 'travail' ? lieu : null;
  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: ouvre ? NOM_LIEU[ouvre] : 'Maison et Travail', headerBackTitle: 'Retour' }} />
      <ScrollView
        style={{ flex: 1, backgroundColor: c.fond.surface }}
        contentContainerStyle={{ paddingHorizontal: espace[5], paddingTop: espace[3], paddingBottom: bas + espace[6] }}
        keyboardShouldPersistTaps="handled"
      >
        <ChoixLieux ouvre={ouvre} onFini={ouvre ? () => router.back() : undefined} />
      </ScrollView>
    </>
  );
}
