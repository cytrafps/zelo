import { Redirect } from 'expo-router';

import { useStored } from '@/hooks/use-stored';
import { MapScreen } from '@/screens/map';
import { CLE_PREMIER } from '@/utils/vehicules';

export default function Index() {
  // Premier lancement : véhicule, puis Maison et Travail (docs/maquettes/premier.html).
  const [fait] = useStored(CLE_PREMIER, false);
  if (!fait) return <Redirect href="/premier" />;
  return <MapScreen />;
}
