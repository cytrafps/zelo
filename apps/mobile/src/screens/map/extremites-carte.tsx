import { SymbolView } from 'expo-symbols';
import { useEffect, useEffectEvent } from 'react';
import { BackHandler, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInUp, FadeOutUp, useAnimatedStyle, withTiming } from 'react-native-reanimated';

import { espace, police, type Couleurs } from '@/theme';

export type Extremite = 'depart' | 'arrivee';

/** Hauteur de la carte : ce qui est posé en haut de l'écran commence dessous. */
export const HAUTEUR_EXTREMITES = 105;

type Props = {
  c: Couleurs;
  top: number;
  depart: string;
  arrivee: string;
  /** Nombre d'inversions : l'icône fait un demi-tour à chacune. */
  tours: number;
  onRetour: () => void;
  onChanger: (e: Extremite) => void;
  onInverser: () => void;
};

/** Départ et arrivée du trajet, en haut de l'aperçu (maquette depart.html) : chacun se change, et ils s'inversent. */
export function ExtremitesCarte({ c, top, depart, arrivee, tours, onRetour, onChanger, onInverser }: Props) {
  // Android : « retour » ferme l'aperçu avant de quitter l'app.
  const retour = useEffectEvent(onRetour);
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      retour();
      return true;
    });
    return () => sub.remove();
  }, []);
  const tourne = useAnimatedStyle(() => ({ transform: [{ rotate: withTiming(`${tours * 180}deg`, { duration: 260 }) }] }));

  return (
    <Animated.View entering={FadeInUp.duration(220)} exiting={FadeOutUp.duration(160)} style={[styles.carte, { top, backgroundColor: c.fond.surface }]}>
      <Pressable onPress={onRetour} accessibilityRole="button" accessibilityLabel="Retour" style={({ pressed }) => [styles.bord, { opacity: pressed ? 0.5 : 1 }]}>
        <SymbolView name={{ ios: 'chevron.left', android: 'arrow_back' }} tintColor={c.texte.principal} size={24} />
      </Pressable>
      <View style={styles.lieux}>
        <Lieu c={c} label="Départ" nom={depart} onPress={() => onChanger('depart')}>
          <View style={[styles.rond, { borderColor: c.action }]} />
        </Lieu>
        <View style={[styles.trait, { backgroundColor: c.fond.separateur }]} />
        <Lieu c={c} label="Arrivée" nom={arrivee} onPress={() => onChanger('arrivee')}>
          <SymbolView name={{ ios: 'mappin.circle.fill', android: 'location_on' }} tintColor={c.texte.principal} size={22} />
        </Lieu>
      </View>
      <Pressable onPress={onInverser} accessibilityRole="button" accessibilityLabel="Inverser le départ et l’arrivée" style={({ pressed }) => [styles.bord, { opacity: pressed ? 0.5 : 1 }]}>
        <Animated.View style={tourne}>
          <SymbolView name={{ ios: 'arrow.up.arrow.down', android: 'swap_vert' }} tintColor={c.texte.principal} size={24} />
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
}

function Lieu({ c, label, nom, onPress, children }: { c: Couleurs; label: string; nom: string; onPress: () => void; children: React.ReactNode }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${label} : ${nom}`}
      accessibilityHint="Changer"
      style={({ pressed }) => [styles.lieu, { opacity: pressed ? 0.5 : 1 }]}
    >
      <View style={styles.repere}>{children}</View>
      <Text numberOfLines={1} style={[styles.nom, { color: c.texte.principal }]}>{nom}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  carte: {
    position: 'absolute',
    left: espace[3],
    right: espace[3],
    height: HAUTEUR_EXTREMITES,
    borderRadius: 26,
    flexDirection: 'row',
    alignItems: 'center',
    shadowColor: '#151B2A',
    shadowOpacity: 0.16,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  bord: { width: 50, height: 56, alignItems: 'center', justifyContent: 'center' },
  lieux: { flex: 1 },
  lieu: { height: 52, flexDirection: 'row', alignItems: 'center', gap: espace[3] },
  repere: { width: 22, alignItems: 'center' },
  rond: { width: 14, height: 14, borderRadius: 7, borderWidth: 4 },
  trait: { height: 1 },
  nom: { flex: 1, fontFamily: police, fontSize: 17, lineHeight: 22, fontWeight: '500' },
});
