import { Camera, Map, type CameraRef, type MapRef } from '@maplibre/maplibre-react-native';
import { router, Stack } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View, type LayoutChangeEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Glass } from '@/components/glass';
import { CLE_ATTENTE, peser, telecharger, type Attente } from '@/hooks/use-cartes';
import { useReseau } from '@/hooks/use-reseau';
import { readStored, useStored } from '@/hooks/use-stored';
import { mapStyle } from '@/screens/map/map-style';
import { espace, police, rayon, texte, useTheme } from '@/theme';
import type { LatLon } from '@/utils/geo';
import { COTES, nomDuCentre, zoomPour, type Localite } from '@/utils/hors-ligne';

const REIMS: [number, number] = [4.0317, 49.2583];
/** Le panneau du bas recouvre la carte de la hauteur de son arrondi. */
const ARRONDI = 28;
const CALME_MS = 350;

/**
 * Réglages › Carte hors ligne, choix de la zone (maquette hors-ligne.html V2) : le carré ne bouge pas, la
 * carte glisse dessous. Son côté se réduit là où la ville pèse trop lourd, et la taille affichée est la sienne.
 */
export default function ChoisirZone() {
  const { c, dark } = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const reseau = useReseau();
  const [, setAttente] = useStored<Attente | null>(CLE_ATTENTE, null);
  const carte = useRef<MapRef>(null);
  const camera = useRef<CameraRef>(null);
  const [hauteur, setHauteur] = useState(0);
  const [depart] = useState<LatLon>(() => {
    const [lon, lat] = readStored('zelo.carte.centre', REIMS);
    return { lat, lon };
  });
  const [centre, setCentre] = useState(depart);
  const [nom, setNom] = useState<string | null>(null);
  /** `pour` : le centre pesé ; un autre centre, et la taille est à refaire. null : échec. */
  const [pesee, setPesee] = useState<{ pour: LatLon; cote: number; mo: number } | { pour: LatLon; cote: null } | null>(null);
  const [glisse, setGlisse] = useState(false);
  const [envoi, setEnvoi] = useState<'non' | 'en-cours' | 'echec'>('non');
  const style = useMemo(() => mapStyle(dark), [dark]);

  const cadre = Math.min(336, width - 56, Math.max(160, hauteur - insets.top - 120));
  const vue = pesee?.pour === centre && !glisse ? pesee : null;
  const taille = vue?.cote != null ? vue : null;
  const cote = pesee?.cote ?? COTES[0];

  // Pesé une fois la carte posée, pas pendant le glissement. Le réseau revenu, on réessaie.
  useEffect(() => {
    if (reseau.horsLigne) return;
    const ctl = new AbortController();
    const t = setTimeout(() => {
      peser(centre, ctl.signal).then(
        (p) => setPesee({ pour: centre, ...p }),
        () => !ctl.signal.aborted && setPesee({ pour: centre, cote: null }),
      );
    }, CALME_MS);
    return () => {
      clearTimeout(t);
      ctl.abort();
    };
  }, [centre, reseau.horsLigne]);

  // Le carré garde sa taille à l'écran : c'est la carte qui zoome quand le côté change.
  useEffect(() => {
    if (hauteur > 0) camera.current?.zoomTo(zoomPour(cote, centre.lat, cadre), { duration: 400 });
  }, [cote, centre.lat, cadre, hauteur]);

  /** Le nom vient des villes affichées dans le carré : aucune requête, et le même que sur la carte. */
  const nommer = async () => {
    const x = (width - cadre) / 2;
    const y = (hauteur - cadre) / 2;
    const vues = await carte.current?.queryRenderedFeatures([[x, y], [x + cadre, y + cadre]], { layers: ['villes'] }).catch(() => []);
    const localites = (vues ?? []).flatMap((f): Localite[] =>
      f.geometry.type === 'Point' && f.properties?.name
        ? [{ nom: String(f.properties.name), classe: String(f.properties.class), lon: f.geometry.coordinates[0]!, lat: f.geometry.coordinates[1]! }]
        : [],
    );
    setNom(nomDuCentre(localites, centre));
  };

  const titre = nom ?? 'Zone choisie';
  const demander = async () => {
    if (!taille) return;
    setEnvoi('en-cours');
    try {
      await telecharger({ nom: titre, centre, cote: taille.cote });
      router.replace('/reglages/hors-ligne');
    } catch {
      setEnvoi('echec');
    }
  };
  const attendre = () => {
    if (!taille) return;
    setAttente({ nom: titre, centre, cote: taille.cote, mo: taille.mo });
    router.replace('/reglages/hors-ligne');
  };

  const detail = reseau.horsLigne
    ? 'Le téléchargement demande le réseau'
    : envoi === 'echec'
      ? 'Téléchargement impossible pour le moment'
      : taille
        ? `${taille.cote}\u00a0km de côté, environ ${taille.mo}\u00a0Mo`
        : vue
          ? 'Taille inconnue pour le moment'
          : 'Calcul de la taille…';
  const pret = taille !== null && !reseau.horsLigne && envoi !== 'en-cours';

  return (
    <View style={[styles.fill, { backgroundColor: c.fond.sol }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={styles.fill} onLayout={(e: LayoutChangeEvent) => setHauteur(e.nativeEvent.layout.height)}>
        {hauteur > 0 && (
          <Map
            ref={carte}
            style={styles.fill}
            mapStyle={style}
            logo={false}
            compass={false}
            attributionPosition={{ top: insets.top + espace[4], right: espace[3] }}
            touchZoom={false}
            doubleTapZoom={false}
            doubleTapHoldZoom={false}
            touchRotate={false}
            touchPitch={false}
            onRegionWillChange={(e) => e.nativeEvent.userInteraction && setGlisse(true)}
            onRegionDidChange={(e) => {
              setGlisse(false);
              if (!e.nativeEvent.userInteraction) return;
              const [lon, lat] = e.nativeEvent.center;
              setCentre({ lat, lon });
              setEnvoi('non');
            }}
            onDidFinishRenderingMapFully={() => void nommer()}
          >
            <Camera ref={camera} initialViewState={{ center: [depart.lon, depart.lat], zoom: zoomPour(COTES[0], depart.lat, cadre) }} />
          </Map>
        )}
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.centre]}>
          <View style={{ width: cadre, height: cadre, borderRadius: rayon.l, borderWidth: 3, borderColor: c.action, boxShadow: `0 0 0 1200px ${dark ? '#000000AA' : '#14171C66'}` }} />
        </View>
        <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Retour" style={[styles.retour, { top: insets.top + espace[2] }]}>
          <Glass interactive style={styles.rond}>
            <SymbolView name={{ ios: 'chevron.left', android: 'arrow_back' }} tintColor={c.texte.principal} size={24} />
          </Glass>
        </Pressable>
      </View>

      <View style={[styles.bas, { backgroundColor: c.fond.surface, paddingBottom: insets.bottom + espace[5] }]}>
        <View accessible accessibilityLiveRegion="polite">
          <Text numberOfLines={1} style={[texte.titre, { color: c.texte.principal }]}>{titre}</Text>
          <Text style={[texte.corps, { color: envoi === 'echec' ? c.alerte.base : c.texte.secondaire }]}>{detail}</Text>
        </View>
        <Pressable
          onPress={() => void demander()}
          disabled={!pret}
          accessibilityRole="button"
          accessibilityState={{ disabled: !pret, busy: envoi === 'en-cours' }}
          style={({ pressed }) => [styles.plein, { backgroundColor: c.action, opacity: !pret ? 0.4 : pressed ? 0.85 : 1 }]}
        >
          <Text style={[styles.pleinTexte, { color: c.surAction }]}>{reseau.mobile ? 'Télécharger avec les données mobiles' : 'Télécharger'}</Text>
        </Pressable>
        {reseau.mobile && (
          <Pressable onPress={attendre} disabled={!pret} accessibilityRole="button" style={({ pressed }) => [styles.second, { opacity: !pret ? 0.4 : pressed ? 0.6 : 1 }]}>
            <Text style={[texte.corpsFort, { color: c.action }]}>Attendre le Wi-Fi</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  centre: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  retour: { position: 'absolute', left: espace[4] },
  rond: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  bas: { marginTop: -ARRONDI, borderTopLeftRadius: ARRONDI, borderTopRightRadius: ARRONDI, paddingHorizontal: espace[5], paddingTop: espace[5] },
  plein: { minHeight: rayon.hauteurBouton, borderRadius: rayon.bouton, marginTop: espace[4], paddingHorizontal: espace[5], paddingVertical: espace[2], alignItems: 'center', justifyContent: 'center' },
  pleinTexte: { fontFamily: police, fontSize: 17, lineHeight: 22, fontWeight: '600', textAlign: 'center' },
  second: { minHeight: 48, alignItems: 'center', justifyContent: 'center', marginTop: espace[1] },
});
