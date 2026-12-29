import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';

import { useConduite } from '@/hooks/use-conduite';
import { espace, police, type Couleurs } from '@/theme';
import { kmh, VITESSE_PERIMEE_MS } from '@/utils/vitesse';

/** Rouge fixe du panneau, et du compteur au-dessus de la limite : 4,9:1 avec le blanc. */
const ROUGE_EXCES = '#D62B20';
const PANNEAU_CHANGE = ZoomIn.duration(260).withInitialValues({ transform: [{ scale: 0.78 }] });

/** Vitesse à afficher (km/h), ou null sans nouvelle position depuis 3 s (tunnel) : « – » plutôt qu'une vitesse figée. */
export function useVitesse(metresParSeconde: number | null | undefined, at: number | undefined) {
  // perimeeA : la position (son heure) restée sans suite ; une nouvelle position l'annule d'elle-même.
  const [perimeeA, setPerimeeA] = useState<number | null>(null);
  useEffect(() => {
    if (at === undefined) return;
    const t = setTimeout(() => setPerimeeA(at), VITESSE_PERIMEE_MS);
    return () => clearTimeout(t);
  }, [at]);
  return at === undefined || perimeeA === at ? null : kmh(metresParSeconde);
}

/** Limitation en grand, vitesse dessous (maquette premium.html). `compteur` à false : la limitation seule. */
export function Compteur({ vitesse, limite, auDessus, compteur, c }: { vitesse: number | null; limite: number | null; auDessus: boolean; compteur: boolean; c: Couleurs }) {
  if (!compteur && limite === null) return null;
  return (
    <View
      style={[styles.compteur, { backgroundColor: auDessus ? ROUGE_EXCES : c.bandeau }]}
      accessible
      accessibilityLabel={[compteur && (vitesse !== null ? `Vitesse ${vitesse} km/h` : 'Vitesse inconnue'), limite !== null && `limitation ${limite}`].filter(Boolean).join(', ')}
    >
      {limite !== null && (
        // `key` : à chaque nouvelle limitation, le panneau revient avec un petit mouvement.
        <Animated.View key={limite} entering={PANNEAU_CHANGE} style={[styles.panneau, auDessus && styles.panneauExces]}>
          <Text maxFontSizeMultiplier={1.2} style={[styles.panneauV, limite > 99 && styles.panneauCent]}>{limite}</Text>
        </Animated.View>
      )}
      {compteur && (
        <View style={styles.compteurBas}>
          <Text style={[styles.compteurV, vitesse !== null && vitesse > 99 && styles.compteurCent]}>{vitesse ?? '–'}</Text>
          <Text style={[styles.compteurU, auDessus && { color: '#FFFFFF' }]}>km/h</Text>
        </View>
      )}
    </View>
  );
}

/** Le compteur sur la carte d'accueil, sans trajet : dès que la voiture roule, et il reste aux feux. */
export function CompteurAccueil({ c, bottom }: { c: Couleurs; bottom: number }) {
  const { position, enVoiture } = useConduite();
  const vitesse = useVitesse(position?.coords.speed, position?.timestamp);
  if (!enVoiture) return null;
  return (
    <View pointerEvents="none" style={[styles.accueil, { bottom }]}>
      <Compteur compteur vitesse={vitesse} limite={null} auDessus={false} c={c} />
    </View>
  );
}

const styles = StyleSheet.create({
  accueil: { position: 'absolute', left: espace[3] },
  compteur: {
    alignSelf: 'flex-start',
    marginLeft: espace[1],
    minWidth: 84,
    padding: espace[2],
    paddingBottom: espace[3],
    borderRadius: 28,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    gap: espace[2],
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  compteurBas: { alignItems: 'center' },
  compteurV: { fontFamily: police, fontSize: 40, lineHeight: 42, fontWeight: '600', letterSpacing: -1, color: '#FFFFFF', fontVariant: ['tabular-nums'] },
  compteurCent: { fontSize: 35 },
  compteurU: { fontFamily: police, fontSize: 13, lineHeight: 15, fontWeight: '500', color: '#B4BCC8' },
  // Panneau B14 : blanc cerclé de rouge, le même en clair et en sombre.
  panneau: { width: 62, height: 62, borderRadius: 31, borderWidth: 7, borderColor: ROUGE_EXCES, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  panneauExces: { boxShadow: '0 0 0 3px #FFFFFF' },
  panneauV: { fontFamily: police, fontSize: 25, lineHeight: 30, fontWeight: '700', color: '#15181D', fontVariant: ['tabular-nums'] },
  panneauCent: { fontSize: 20 },
});
