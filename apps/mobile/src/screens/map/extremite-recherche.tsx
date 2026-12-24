import { SymbolView } from 'expo-symbols';
import { useEffect, useEffectEvent, useState } from 'react';
import { ActivityIndicator, BackHandler, Keyboard, Platform, Pressable, ScrollView, StyleSheet, TextInput, useWindowDimensions, View } from 'react-native';
import Animated, { FadeInDown, useAnimatedKeyboard, useAnimatedStyle } from 'react-native-reanimated';

import type { Place } from '@/api/geocode';
import { IconePleine } from '@/components/icone';
import { MIN_QUERY, useGeocode } from '@/hooks/use-geocode';
import { espace, police, rayon, type Couleurs } from '@/theme';
import type { LatLon } from '@/utils/geo';
import { NOM_LIEU, type Lieux } from '@/utils/lieux';

import type { Extremite } from './extremites-carte';
import { Ligne, Resultats, Titre } from './home-panel';
import { iconeLieu } from './icone-lieu';

const TITRE: Record<Extremite, string> = { depart: 'Point de départ', arrivee: 'Destination' };

type Props = {
  c: Couleurs;
  haut: number;
  bottomInset: number;
  quoi: Extremite;
  near: LatLon;
  position: LatLon | null;
  /** « Ma position » : pas quand l'autre bout du trajet l'est déjà. */
  avecPosition: boolean;
  lieux: Lieux;
  recents: Place[];
  onPosition: () => void;
  onLieu: (k: keyof Lieux) => void;
  onChoisir: (p: Place) => void;
  onFermer: () => void;
};

/** Changer le départ ou l'arrivée (maquette depart.html) : la recherche de l'accueil, sans ce qui ne sert pas ici. */
export function ExtremiteRecherche(props: Props) {
  const { c, haut, bottomInset, quoi, near, position, avecPosition, lieux, recents, onPosition, onLieu, onChoisir, onFermer } = props;
  const { height } = useWindowDimensions();
  const [query, setQuery] = useState('');
  const { places, loading, failed } = useGeocode(query, near);
  const court = query.trim().length < MIN_QUERY;

  // Bord à bord : hauteur totale du clavier, barres système comprises. La liste s'arrête au-dessus.
  const clavier = useAnimatedKeyboard({ isStatusBarTranslucentAndroid: true, isNavigationBarTranslucentAndroid: true });
  const sousClavier = useAnimatedStyle(() => ({ height: clavier.height.value }));

  const retour = useEffectEvent(onFermer);
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      retour();
      return true;
    });
    return () => sub.remove();
  }, []);
  const puis = (f: () => void) => () => {
    Keyboard.dismiss();
    f();
  };

  return (
    <Animated.View entering={FadeInDown.duration(220)} style={[styles.panneau, { height: height - haut - espace[3], backgroundColor: c.fond.surface }]}>
      <View style={styles.rang}>
        <View style={[styles.champ, { backgroundColor: c.fond.attenue }]}>
          <SymbolView name={{ ios: 'magnifyingglass', android: 'search' }} tintColor={c.texte.secondaire} size={24} />
          <TextInput
            autoFocus
            value={query}
            onChangeText={setQuery}
            placeholder={TITRE[quoi]}
            placeholderTextColor={c.texte.secondaire}
            returnKeyType="search"
            onSubmitEditing={() => !loading && places[0] && onChoisir(places[0])}
            autoCorrect={false}
            accessibilityLabel={TITRE[quoi]}
            style={[styles.saisie, { color: c.texte.principal }]}
          />
          {loading ? <ActivityIndicator size="small" color={c.texte.secondaire} /> : null}
        </View>
        <Pressable onPress={puis(onFermer)} accessibilityRole="button" accessibilityLabel="Fermer" style={({ pressed }) => [styles.fermer, { opacity: pressed ? 0.5 : 1 }]}>
          <SymbolView name={{ ios: 'xmark', android: 'close' }} tintColor={c.texte.principal} size={24} />
        </Pressable>
      </View>
      <ScrollView
        style={styles.liste}
        contentContainerStyle={{ paddingTop: espace[2], paddingBottom: bottomInset + espace[4] }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
      >
        {query.trim() ? (
          <Resultats places={places} attente={loading || court} failed={failed} position={position} c={c} onChoose={(p) => puis(() => onChoisir(p))()} />
        ) : (
          <>
            {avecPosition && (
              <Ligne c={c} icone={<SymbolView name={{ ios: 'location.fill', android: 'my_location' }} tintColor={c.action} size={20} />} titre="Ma position" detail="" onPress={puis(onPosition)} />
            )}
            {(['maison', 'travail'] as const).map(
              (k) =>
                lieux[k] && (
                  <Ligne key={k} c={c} icone={<IconePleine nom={k} size={20} color={c.texte.principal} />} titre={NOM_LIEU[k]} detail={lieux[k].nom} onPress={puis(() => onLieu(k))} />
                ),
            )}
            {recents.length > 0 && <Titre c={c} label="Récents" />}
            {recents.map((p) => (
              <Ligne
                key={p.id}
                c={c}
                icone={<SymbolView name={iconeLieu(p.category)} tintColor={c.texte.secondaire} size={20} />}
                titre={p.name}
                detail={p.detail}
                onPress={puis(() => onChoisir(p))}
              />
            ))}
          </>
        )}
      </ScrollView>
      <Animated.View style={sousClavier} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  panneau: { borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: espace[5], paddingTop: espace[5], marginHorizontal: Platform.OS === 'ios' ? espace[2] : 0, elevation: 12 },
  liste: { flex: 1 },
  rang: { flexDirection: 'row', alignItems: 'center' },
  champ: { flex: 1, height: 54, borderRadius: rayon.pilule, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', gap: espace[3] },
  saisie: { flex: 1, paddingVertical: 0, fontFamily: police, fontSize: 17 },
  fermer: { width: 48, height: 54, marginRight: -espace[3], alignItems: 'center', justifyContent: 'center' },
});
