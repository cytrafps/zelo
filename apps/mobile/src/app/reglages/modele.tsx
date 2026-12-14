import { router, Stack } from 'expo-router';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useStored } from '@/hooks/use-stored';
import { ChoixVehicule } from '@/screens/vehicule';
import { espace, useTheme } from '@/theme';
import { CLE_PROFIL, type ProfilVehicule } from '@/utils/vehicules';

/** Réglages › Ton véhicule › modèle : le même choix qu'au premier lancement. Sa hauteur décide des parkings où il passe. */
export default function Modele() {
  const { c } = useTheme();
  const bas = useSafeAreaInsets().bottom;
  const [profil, setProfil] = useStored<ProfilVehicule | null>(CLE_PROFIL, null);
  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: 'Modèle', headerBackTitle: 'Ton véhicule' }} />
      <View style={{ flex: 1, backgroundColor: c.fond.surface, paddingHorizontal: espace[6], paddingBottom: bas + espace[4] }}>
        <ChoixVehicule profil={profil} onChoix={setProfil} suite="Terminé" onSuite={() => router.back()} />
      </View>
    </>
  );
}
