import { SymbolView } from 'expo-symbols';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { IconePleine } from '@/components/icone';
import { useGeocode } from '@/hooks/use-geocode';
import { useStored } from '@/hooks/use-stored';
import { espace, police, rayon, useTheme } from '@/theme';
import { CLE_LIEUX, NOM_LIEU, type Lieux } from '@/utils/lieux';

import { Ligne } from './map/home-panel';
import { iconeLieu } from './map/icone-lieu';

/**
 * Maison et Travail : au premier lancement, puis depuis l'accueil et les réglages. Les adresses restent
 * sur le téléphone. `ouvre` : le lieu à modifier tout de suite ; `onFini` : l'adresse est choisie.
 */
export function ChoixLieux({ ouvre = null, onFini }: { ouvre?: keyof Lieux | null; onFini?: () => void }) {
  const { c } = useTheme();
  const [lieux, setLieux] = useStored<Lieux>(CLE_LIEUX, {});
  const [edite, setEdite] = useState<keyof Lieux | null>(ouvre);
  const [requete, setRequete] = useState('');
  // La ville regardée en dernier sur la carte ; au premier lancement, aucune : toute la France se vaut.
  const [centre] = useStored<[number, number] | null>('zelo.carte.centre', null);
  const { places, loading, failed } = useGeocode(edite ? requete : '', centre && { lat: centre[1], lon: centre[0] });

  const [fait, setFait] = useState(false);
  const fini = () => {
    setEdite(null);
    setRequete('');
    setFait(true);
  };
  // Après l'écriture de l'adresse (effet de useStored, déclaré plus haut) : fermer l'écran avant la perdrait.
  useEffect(() => {
    if (fait) onFini?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fait]);

  if (edite) {
    const actuelle = lieux[edite];
    return (
      <>
        <View style={[s.champ, { backgroundColor: c.fond.attenue }]}>
          <IconePleine nom={edite} size={21} color={c.texte.secondaire} />
          <TextInput
            autoFocus
            value={requete}
            onChangeText={setRequete}
            placeholder={actuelle ? 'Nouvelle adresse' : 'Adresse'}
            placeholderTextColor={c.texte.secondaire}
            autoCorrect={false}
            returnKeyType="search"
            accessibilityLabel={`Adresse ${NOM_LIEU[edite]}`}
            style={[s.saisie, { color: c.texte.principal }]}
          />
          {loading ? <ActivityIndicator size="small" color={c.texte.secondaire} /> : null}
        </View>
        {!loading && places.length === 0 && requete.trim().length >= 3 && (
          <Text style={[s.note, { color: c.texte.secondaire }]}>{failed ? 'Recherche indisponible pour le moment' : 'Aucun résultat'}</Text>
        )}
        {places.map((p) => (
          <Ligne
            key={p.id}
            c={c}
            icone={<SymbolView name={iconeLieu(p.category)} tintColor={c.texte.secondaire} size={20} />}
            titre={p.name}
            detail={p.detail}
            onPress={() => {
              setLieux((l) => ({ ...l, [edite]: { nom: p.name, detail: p.detail, lat: p.lat, lon: p.lon } }));
              fini();
            }}
          />
        ))}
        {actuelle && requete === '' && (
          <>
            <Text style={[s.sous, { color: c.texte.secondaire }]}>Adresse actuelle</Text>
            <Text style={[s.adresse, { color: c.texte.principal }]}>{[actuelle.nom, actuelle.detail].filter(Boolean).join('\n')}</Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setLieux(({ [edite]: _, ...reste }) => reste);
                fini();
              }}
              style={({ pressed }) => [s.retirer, { opacity: pressed ? 0.5 : 1 }]}
            >
              <Text style={[s.retirerTexte, { color: c.alerte.base }]}>Supprimer cette adresse</Text>
            </Pressable>
          </>
        )}
      </>
    );
  }

  return (
    <>
      {(['maison', 'travail'] as const).map((k) => (
        <Ligne
          key={k}
          c={c}
          icone={<IconePleine nom={k} size={20} color={c.texte.principal} />}
          titre={NOM_LIEU[k]}
          detail={lieux[k]?.nom ?? 'Ajouter une adresse'}
          accent={!lieux[k]}
          suite
          onPress={() => setEdite(k)}
        />
      ))}
      <Text style={[s.note, { color: c.texte.secondaire }]}>Adresses gardées sur ce téléphone uniquement.</Text>
    </>
  );
}

const s = StyleSheet.create({
  champ: { height: 54, borderRadius: rayon.pilule, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', gap: espace[3], marginBottom: espace[2] },
  saisie: { flex: 1, paddingVertical: 0, fontFamily: police, fontSize: 17 },
  note: { fontFamily: police, fontSize: 14, lineHeight: 20, marginTop: espace[4] },
  sous: { fontFamily: police, fontSize: 14, lineHeight: 19, marginTop: espace[5] },
  adresse: { fontFamily: police, fontSize: 17, lineHeight: 24, fontWeight: '500', marginTop: 2 },
  retirer: { minHeight: 48, justifyContent: 'center', marginTop: espace[3] },
  retirerTexte: { fontFamily: police, fontSize: 16, lineHeight: 22, fontWeight: '600' },
});
