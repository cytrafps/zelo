import { BottomSheet, Button, Column, Host, List, ListItem, Picker, Text } from '@expo/ui';
import { useState } from 'react';

import type { Place } from '@/api/geocode';
import { useNow } from '@/hooks/use-now';
import { useStored } from '@/hooks/use-stored';
import { texte, useTheme } from '@/theme';
import { CLE_REGLAGES, jour, QUARTS, quartSuivant, REGLAGES_PARTIR, type ReglagesPartir } from '@/utils/partir';
import { formatClock } from '@/utils/route';

/** Aujourd'hui et les 6 jours suivants. */
const JOURS = 7;

type Props = {
  /** La destination de l'aperçu ; null : feuille fermée. */
  place: Place | null;
  /** Départ choisi ; null : la position. */
  depuis: Place | null;
  /** Conduite et marche jusqu'à la porte, en secondes, pour le trajet affiché dans l'aperçu. */
  dureeS: number;
  /** « Parking d'Erlon, puis 4 min à pied ». */
  arret: string;
  onSave: (porte: number) => void;
  onClose: () => void;
};

const heure = (m: number) => `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`;

/**
 * « Prévoir un trajet » (maquette partir.html, écran « Prévoir ») : le jour et l'heure à la porte,
 * l'heure de départ et du rappel qui en découlent, puis « Enregistrer ». Le trajet rejoint ceux de
 * l'agenda : suggestion sur l'accueil, rappel, « Partir plus tôt ».
 */
export function PrevoirSheet({ place, depuis, dureeS, arret, onSave, onClose }: Props) {
  const { c, dark } = useTheme();
  const now = useNow(60_000);
  const [r] = useStored<ReglagesPartir>(CLE_REGLAGES, REGLAGES_PARTIR);
  const [j, setJ] = useState(() => quartSuivant(Date.now()).j);
  const [m, setM] = useState(() => quartSuivant(Date.now()).m);

  const debut = new Date(now);
  debut.setHours(0, 0, 0, 0);
  const porte = new Date(debut.getFullYear(), debut.getMonth(), debut.getDate() + j, 0, m).getTime();
  const depart = Math.floor((porte - dureeS * 1000) / 60_000) * 60_000;
  const passe = porte <= now;

  const fermer = () => {
    const q = quartSuivant(Date.now());
    setJ(q.j);
    setM(q.m);
    onClose();
  };

  return (
    <Host matchContents colorScheme={dark ? 'dark' : 'light'} seedColor={c.action}>
      <BottomSheet isPresented={place !== null} onDismiss={fermer} snapPoints={['half']}>
        <Column spacing={4} style={{ paddingHorizontal: 20, paddingTop: 20, paddingBottom: 8 }}>
          <Text textStyle={{ ...texte.titre, color: c.texte.principal }}>{place?.name ?? ''}</Text>
          {(depuis || !!place?.detail) && (
            <Text textStyle={{ ...texte.secondaire, color: c.texte.secondaire }}>{depuis ? `Depuis ${depuis.name}` : place!.detail}</Text>
          )}
        </Column>
        <List>
          <ListItem
            trailing={
              <Picker selectedValue={j} onValueChange={setJ} accessibilityLabel="Jour">
                {Array.from({ length: JOURS }, (_, i) => {
                  const t = new Date(debut.getFullYear(), debut.getMonth(), debut.getDate() + i, 12).getTime();
                  const l = jour(t, now);
                  return <Picker.Item key={i} label={l.charAt(0).toUpperCase() + l.slice(1)} value={i} />;
                })}
              </Picker>
            }
          >
            <Text textStyle={{ ...texte.corps, color: c.texte.principal }}>Jour</Text>
          </ListItem>
          <ListItem
            trailing={
              <Picker selectedValue={m} onValueChange={setM} accessibilityLabel="Être à la porte">
                {QUARTS.map((q) => (
                  <Picker.Item key={q} label={heure(q)} value={q} />
                ))}
              </Picker>
            }
          >
            <Text textStyle={{ ...texte.corps, color: c.texte.principal }}>Être à la porte</Text>
          </ListItem>
        </List>
        <Column spacing={4} style={{ paddingHorizontal: 20, paddingTop: 12 }}>
          {passe ? (
            <Text textStyle={{ ...texte.corpsFort, color: c.texte.secondaire }}>Cette heure est passée</Text>
          ) : (
            <>
              <Text textStyle={{ ...texte.titre, color: c.texte.principal }}>
                {depart <= now ? 'Partir maintenant' : `Partir à ${formatClock(new Date(depart))}`}
              </Text>
              <Text textStyle={{ ...texte.secondaire, color: c.texte.secondaire }}>{arret}</Text>
              {r.rappel && depart - r.avant * 60_000 > now && (
                <Text textStyle={{ ...texte.secondaire, color: c.texte.secondaire }}>
                  {`Rappel à ${formatClock(new Date(depart - r.avant * 60_000))}`}
                </Text>
              )}
            </>
          )}
        </Column>
        <Column style={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 8 }}>
          <Button
            label="Enregistrer"
            onPress={() => {
              if (passe) return;
              onSave(porte);
              fermer();
            }}
          />
        </Column>
      </BottomSheet>
    </Host>
  );
}
