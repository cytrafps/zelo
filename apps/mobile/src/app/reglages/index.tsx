import { FieldGroup, Host, ListItem, Text } from '@expo/ui';
import { router, Stack } from 'expo-router';

import { CLE_ATTENTE, useCartes, type Attente } from '@/hooks/use-cartes';
import { useStored } from '@/hooks/use-stored';
import { texte, useTheme } from '@/theme';
import { CLE_APPLI, NOM_APPLI, type Appli } from '@/utils/paiement';
import { CLE_PROFIL, type ProfilVehicule } from '@/utils/vehicules';

/**
 * Réglages (maquette docs/maquettes/reglages.html, V6). Pas de compte : tout ce qui est réglé ici reste
 * sur le téléphone. Seules les lignes dont l'écran existe sont montrées ; notifications et
 * accessibilité arriveront avec le leur.
 */
export default function Reglages() {
  const { c, dark } = useTheme();
  const [profil] = useStored<ProfilVehicule | null>(CLE_PROFIL, null);
  const [appli] = useStored<Appli | null>(CLE_APPLI, null);
  const cartes = useCartes();
  const [attente] = useStored<Attente | null>(CLE_ATTENTE, null);
  const encours = cartes.find((x) => !x.prete);
  const horsLigne = encours ? `${encours.pourcent}\u00a0%` : cartes.length > 1 ? `${cartes.length} zones` : (cartes[0]?.nom ?? (attente ? 'En attente du Wi-Fi' : 'Aucune'));
  const titre = (t: string) => <Text textStyle={{ ...texte.corps, color: c.texte.principal }}>{t}</Text>;
  const valeur = (v: string) => <Text textStyle={{ ...texte.secondaire, color: c.texte.secondaire }}>{v}</Text>;
  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: 'Réglages', headerBackTitle: 'Carte' }} />
      <Host style={{ flex: 1 }} colorScheme={dark ? 'dark' : 'light'} seedColor={c.action}>
        <FieldGroup>
          <FieldGroup.Section>
            <ListItem onPress={() => router.push('/reglages/vehicule')} trailing={valeur(profil?.nom ?? 'À choisir')}>
              {titre('Véhicule')}
            </ListItem>
            <ListItem onPress={() => router.push('/reglages/lieux')}>{titre('Maison et Travail')}</ListItem>
          </FieldGroup.Section>
          <FieldGroup.Section>
            <ListItem onPress={() => router.push('/reglages/guidage')}>{titre('Guidage')}</ListItem>
            <ListItem onPress={() => router.push('/reglages/partir')}>{titre('Quand partir')}</ListItem>
            <ListItem onPress={() => router.push('/reglages/stationnement')} trailing={valeur(appli ? NOM_APPLI[appli] : 'À choisir')}>
              {titre('Stationnement')}
            </ListItem>
            <ListItem
              onPress={() => router.push(cartes.length > 0 || attente ? '/reglages/hors-ligne' : '/reglages/hors-ligne-zone')}
              trailing={valeur(horsLigne)}
            >
              {titre('Carte hors ligne')}
            </ListItem>
            <ListItem onPress={() => router.push('/reglages/vie-privee')} supportingText="Données du téléphone, effacement">
              {titre('Vie privée')}
            </ListItem>
          </FieldGroup.Section>
        </FieldGroup>
      </Host>
    </>
  );
}
