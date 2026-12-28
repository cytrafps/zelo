import { FieldGroup, Host, ListItem, Switch, Text } from '@expo/ui';
import { Stack } from 'expo-router';

import { useStored } from '@/hooks/use-stored';
import { texte, useTheme } from '@/theme';
import { ALERTES, CLE_ALERTES, type Alertes } from '@/utils/dangers';
import { CLE_DEMO, demoPermise } from '@/utils/demo';
import { taire } from '@/utils/dire';
import { CLE_VITESSE, VITESSE, type ReglagesVitesse } from '@/utils/vitesse';

/**
 * Réglages › Guidage (maquettes guidage-reglages.html V2 et en-route.html) : la voix, la vitesse, et
 * les alertes qui se coupent.
 * Accidents et secours restent affichés (arrêté du 24 mars 2026).
 */
export default function Guidage() {
  const { c, dark } = useTheme();
  // Le même réglage que le bouton haut-parleur du guidage.
  const [voix, setVoix] = useStored('zelo.voix', true);
  const [alertes, setAlertes] = useStored<Alertes>(CLE_ALERTES, ALERTES);
  const [vitesse, setVitesse] = useStored<ReglagesVitesse>(CLE_VITESSE, VITESSE);
  const [demo, setDemo] = useStored(CLE_DEMO, false);
  const titre = (t: string) => <Text textStyle={{ ...texte.corps, color: c.texte.principal }}>{t}</Text>;
  const alerte = (k: keyof Alertes, nom: string, sous?: string) => (
    <ListItem supportingText={sous} trailing={<Switch value={alertes[k]} onValueChange={(v) => setAlertes((a) => ({ ...a, [k]: v }))} />}>
      {titre(nom)}
    </ListItem>
  );
  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: 'Guidage', headerBackTitle: 'Réglages' }} />
      <Host style={{ flex: 1 }} colorScheme={dark ? 'dark' : 'light'} seedColor={c.action}>
        <FieldGroup>
          <FieldGroup.Section>
            <ListItem
              trailing={
                <Switch
                  value={voix}
                  onValueChange={(v) => {
                    if (!v) taire();
                    setVoix(v);
                  }}
                />
              }
            >
              {titre('Voix')}
            </ListItem>
          </FieldGroup.Section>
          <FieldGroup.Section title="Vitesse">
            <ListItem
              supportingText="Quand elle est connue"
              trailing={<Switch value={vitesse.limite} onValueChange={(v) => setVitesse((x) => ({ ...x, limite: v }))} />}
            >
              {titre('Afficher la limitation')}
            </ListItem>
            <ListItem
              supportingText="Compteur en rouge et son bref"
              trailing={<Switch value={vitesse.exces} onValueChange={(v) => setVitesse((x) => ({ ...x, exces: v }))} />}
            >
              {titre('Alerte de dépassement')}
            </ListItem>
          </FieldGroup.Section>
          <FieldGroup.Section title="Alertes">
            {alerte('zones', 'Zones de danger')}
            {alerte('meteo', 'Météo sur la route')}
            {alerte('question', 'Confirmation des signalements', 'Au passage d’un signalement')}
            <FieldGroup.SectionFooter>
              <Text textStyle={{ ...texte.secondaire, color: c.texte.secondaire }}>Les accidents et les secours restent toujours affichés.</Text>
            </FieldGroup.SectionFooter>
          </FieldGroup.Section>
          {demoPermise && (
            <FieldGroup.Section title="Démonstration">
              <ListItem
                supportingText="La position suit le trajet, sans GPS. Version de test seulement."
                trailing={<Switch value={demo} onValueChange={setDemo} />}
              >
                {titre('Trajet rejoué')}
              </ListItem>
            </FieldGroup.Section>
          )}
        </FieldGroup>
      </Host>
    </>
  );
}
