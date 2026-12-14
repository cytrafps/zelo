import { Storage } from 'expo-sqlite/kv-store';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useGeocode } from '@/hooks/use-geocode';
import { useStored } from '@/hooks/use-stored';
import { Bouton, ChoixVehicule } from '@/screens/vehicule';
import { espace, texte, useTheme } from '@/theme';
import { CLE_LIEUX, type Lieu } from '@/utils/lieux';
import { CLE_PREMIER, CLE_PROFIL, type ProfilVehicule } from '@/utils/vehicules';

const REIMS = { lat: 49.2583, lon: 4.0317 };

/**
 * Premier lancement (maquette docs/maquettes/premier.html) : deux écrans, chacun se passe.
 * Aucune autorisation ici : la position est demandée au premier « Partir », les notifications au premier
 * stationnement noté.
 */
export default function Premier() {
  const { c } = useTheme();
  const haut = useSafeAreaInsets();
  const [profil, setProfil] = useStored<ProfilVehicule | null>(CLE_PROFIL, null);
  const [etape, setEtape] = useState<1 | 2>(1);
  const finir = () => {
    // Écrit avant de quitter : l'accueil relit la clé dès son montage.
    Storage.setItemSync(CLE_PREMIER, 'true');
    router.replace('/');
  };

  return (
    <View style={[s.ecran, { backgroundColor: c.fond.surface, paddingTop: haut.top + espace[2], paddingBottom: haut.bottom + espace[4] }]}>
      <View style={s.tete}>
        <Text style={[texte.secondaire, { color: c.texte.secondaire }]}>Étape {etape} sur 2</Text>
        <Pressable accessibilityRole="button" onPress={etape === 1 ? () => setEtape(2) : finir} style={s.passer} hitSlop={8}>
          <Text style={[texte.corpsFort, { color: c.texte.principal }]}>Plus tard</Text>
        </Pressable>
      </View>
      {etape === 1 ? (
        <ChoixVehicule profil={profil} onChoix={setProfil} suite="Continuer" onSuite={() => setEtape(2)} />
      ) : (
        <Lieux onFin={finir} />
      )}
    </View>
  );
}

function Lieux({ onFin }: { onFin: () => void }) {
  const { c } = useTheme();
  const [lieux, setLieux] = useStored<{ maison?: Lieu; travail?: Lieu }>(CLE_LIEUX, {});
  const [edite, setEdite] = useState<'maison' | 'travail' | null>(null);
  const [requete, setRequete] = useState('');
  const { places, loading, failed } = useGeocode(edite ? requete : '', REIMS);

  return (
    <>
      <ScrollView contentContainerStyle={s.corps} keyboardShouldPersistTaps="handled">
        <Text style={[s.titre, { color: c.texte.principal }]} accessibilityRole="header">
          Où vas-tu souvent ?
        </Text>
        <Text style={[texte.corps, { color: c.texte.secondaire, marginBottom: espace[5] }]}>Zelo te proposera de partir au bon moment, en un appui.</Text>
        {(['maison', 'travail'] as const).map((k) => (
          <View key={k}>
            <Pressable accessibilityRole="button" onPress={() => { setEdite(edite === k ? null : k); setRequete(''); }} style={[s.ligne, { borderColor: c.fond.separateur }]}>
              <Text style={[texte.corpsFort, { color: c.texte.principal }]}>{k === 'maison' ? 'Maison' : 'Travail'}</Text>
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
      </ScrollView>
      <Bouton label="Terminer" actif onPress={onFin} />
    </>
  );
}

const s = StyleSheet.create({
  ecran: { flex: 1, paddingHorizontal: espace[6] },
  tete: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 44 },
  passer: { minHeight: 44, justifyContent: 'center', paddingHorizontal: espace[1] },
  corps: { paddingBottom: espace[6] },
  titre: { ...texte.titre, fontSize: 28, lineHeight: 34, marginTop: espace[4], marginBottom: espace[2] },
  champ: { minHeight: 52, borderRadius: 26, paddingHorizontal: espace[4] },
  ligne: { minHeight: 60, justifyContent: 'center', paddingVertical: espace[2], borderBottomWidth: StyleSheet.hairlineWidth, gap: 2 },
  resultat: { minHeight: 48, justifyContent: 'center', paddingVertical: espace[1] },
});
