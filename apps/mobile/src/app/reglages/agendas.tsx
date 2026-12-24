import { FieldGroup, Host, ListItem, Switch, Text } from '@expo/ui';
import * as Calendar from 'expo-calendar';
import { Stack } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking } from 'react-native';

import { useStored } from '@/hooks/use-stored';
import { texte, useTheme } from '@/theme';
import { adresseUtile, CLE_AGENDAS } from '@/utils/partir';

type Agenda = { id: string; titre: string; compte: string; adresses: number };
const SEMAINE = 7 * 86_400_000;

/** Les agendas du téléphone, par compte, avec le nombre de rendez-vous à adresse des 7 prochains jours. */
async function lister(): Promise<Agenda[] | 'refuse'> {
  const { granted } = await Calendar.requestCalendarPermissions();
  if (!granted) return 'refuse';
  const agendas = await Calendar.getCalendars();
  const now = Date.now();
  const events = agendas.length ? await Calendar.listEvents(agendas.map((a) => a.id), new Date(now), new Date(now + SEMAINE)) : [];
  const n = new Map<string, number>();
  for (const e of events) if (!e.allDay && adresseUtile(e.location)) n.set(e.calendarId, (n.get(e.calendarId) ?? 0) + 1);
  return agendas
    .map((a) => ({ id: a.id, titre: a.title, compte: a.source?.name || 'Sur ce téléphone', adresses: n.get(a.id) ?? 0 }))
    .sort((a, b) => a.compte.localeCompare(b.compte) || a.titre.localeCompare(b.titre));
}

const sous = (n: number) =>
  n === 0 ? 'Aucune adresse cette semaine' : `${n} rendez-vous avec adresse cette semaine`;

/**
 * Réglages › Agendas lus (maquette partir.html, « Quels agendas ») : chaque agenda se choisit un
 * par un, aucun ne l'est d'office. Zelo n'en lit que l'heure et l'adresse.
 */
export default function Agendas() {
  const { c, dark } = useTheme();
  const [choisis, setChoisis] = useStored<string[]>(CLE_AGENDAS, []);
  const [agendas, setAgendas] = useState<Agenda[] | 'refuse' | null>(null);

  useEffect(() => {
    lister().then(setAgendas, () => setAgendas([]));
  }, []);

  const titre = (t: string) => <Text textStyle={{ ...texte.corps, color: c.texte.principal }}>{t}</Text>;
  const pied = (t: string) => <Text textStyle={{ ...texte.secondaire, color: c.texte.secondaire }}>{t}</Text>;
  const comptes = Array.isArray(agendas) ? [...new Set(agendas.map((a) => a.compte))] : [];

  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: 'Agendas lus', headerBackTitle: 'Réglages' }} />
      <Host style={{ flex: 1 }} colorScheme={dark ? 'dark' : 'light'} seedColor={c.action}>
        <FieldGroup>
          {agendas === 'refuse' && (
            <FieldGroup.Section>
              <ListItem onPress={() => void Linking.openSettings()} supportingText="Accès à l’agenda à autoriser dans les réglages du téléphone">
                {titre("Ouvrir les réglages")}
              </ListItem>
            </FieldGroup.Section>
          )}
          {comptes.map((compte, i) => (
            <FieldGroup.Section key={compte} title={compte}>
              {(agendas as Agenda[])
                .filter((a) => a.compte === compte)
                .map((a) => (
                  <ListItem
                    key={a.id}
                    supportingText={sous(a.adresses)}
                    trailing={
                      <Switch
                        value={choisis.includes(a.id)}
                        onValueChange={(v) => setChoisis((l) => (v ? [...l.filter((x) => x !== a.id), a.id] : l.filter((x) => x !== a.id)))}
                      />
                    }
                  >
                    {titre(a.titre)}
                  </ListItem>
                ))}
              {i === comptes.length - 1 && (
                <FieldGroup.SectionFooter>
                  {pied("Seules l’heure et l’adresse sont lues, jamais le titre ni les invités. Un rendez-vous sans adresse est ignoré.")}
                </FieldGroup.SectionFooter>
              )}
            </FieldGroup.Section>
          ))}
        </FieldGroup>
      </Host>
    </>
  );
}
