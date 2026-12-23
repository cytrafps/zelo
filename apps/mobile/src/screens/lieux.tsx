import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { useGeocode } from '@/hooks/use-geocode';
import { useStored } from '@/hooks/use-stored';
import { espace, texte, useTheme } from '@/theme';
import { CLE_LIEUX, NOM_LIEU, type Lieux } from '@/utils/lieux';

/** Maison et Travail : au premier lancement, puis dans Réglages. Les adresses restent sur le téléphone. */
export function ChoixLieux() {
  const { c } = useTheme();
  const [lieux, setLieux] = useStored<Lieux>(CLE_LIEUX, {});
  const [edite, setEdite] = useState<keyof Lieux | null>(null);
  const [requete, setRequete] = useState('');
  // La ville regardée en dernier sur la carte ; au premier lancement, aucune : toute la France se vaut.
  const [centre] = useStored<[number, number] | null>('zelo.carte.centre', null);
  const { places, loading, failed } = useGeocode(edite ? requete : '', centre && { lat: centre[1], lon: centre[0] });

  return (
    <>
      {(['maison', 'travail'] as const).map((k) => (
        <View key={k}>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              setEdite(edite === k ? null : k);
              setRequete('');
            }}
            style={[s.ligne, { borderColor: c.fond.separateur }]}
          >
            <Text style={[texte.corpsFort, { color: c.texte.principal }]}>{NOM_LIEU[k]}</Text>
            <Text style={[texte.secondaire, { color: lieux[k] ? c.texte.secondaire : c.action }]}>{lieux[k]?.nom ?? 'Ajouter une adresse'}</Text>
          </Pressable>
          {edite === k && (
            <View style={{ paddingVertical: espace[3], gap: espace[2] }}>
              <TextInput
                autoFocus
                value={requete}
                onChangeText={setRequete}
                placeholder="Adresse"
                placeholderTextColor={c.texte.tertiaire}
                accessibilityLabel={k === 'maison' ? 'Adresse de la maison' : 'Adresse du travail'}
                style={[texte.corps, s.champ, { backgroundColor: c.fond.attenue, color: c.texte.principal }]}
              />
              {loading && <Text style={[texte.secondaire, { color: c.texte.tertiaire }]}>Recherche…</Text>}
              {failed && <Text style={[texte.secondaire, { color: c.alerte.base }]}>Recherche indisponible, vérifie ta connexion.</Text>}
              {places.slice(0, 5).map((p) => (
                <Pressable
                  key={p.id}
                  accessibilityRole="button"
                  onPress={() => {
                    setLieux((l) => ({ ...l, [k]: { nom: p.name, lat: p.lat, lon: p.lon } }));
                    setEdite(null);
                  }}
                  style={s.resultat}
                >
                  <Text style={[texte.corps, { color: c.texte.principal }]}>{p.name}</Text>
                  <Text style={[texte.secondaire, { color: c.texte.secondaire }]}>{p.detail}</Text>
                </Pressable>
              ))}
            </View>
          )}
        </View>
      ))}
      <Text style={[texte.secondaire, { color: c.texte.secondaire, marginTop: espace[4] }]}>Ces adresses restent sur ce téléphone.</Text>
    </>
  );
}

const s = StyleSheet.create({
  champ: { minHeight: 52, borderRadius: 26, paddingHorizontal: espace[4] },
  ligne: { minHeight: 60, justifyContent: 'center', paddingVertical: espace[2], borderBottomWidth: StyleSheet.hairlineWidth, gap: 2 },
  resultat: { minHeight: 48, justifyContent: 'center', paddingVertical: espace[1] },
});
