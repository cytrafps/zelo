import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useMemo, useState, type ReactNode } from 'react';
import { ActivityIndicator, Keyboard, PanResponder, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, { FadeIn, FadeOut, LinearTransition, useAnimatedKeyboard, useAnimatedStyle } from 'react-native-reanimated';

import type { Place } from '@/api/geocode';
import { useGeocode } from '@/hooks/use-geocode';
import { espace, rayon, texte, type Couleurs } from '@/theme';
import { distance, formatDistance, type LatLon } from '@/utils/geo';
import { NOM_LIEU, type Lieux } from '@/utils/lieux';

import { iconeLieu, type Icone } from './icone-lieu';

const ios = Platform.OS === 'ios';
const FIELD_HEIGHT = ios ? 52 : 56;

/** Hauteurs de la feuille : le champ seul, avec les récents en pastilles, ou en liste. */
type Detent = 'reduit' | 'normal' | 'grand';
const DETENTS: Detent[] = ['reduit', 'normal', 'grand'];
/** L'app est affichée bord à bord : hauteur totale du clavier, barres système comprises. */
const EDGE_TO_EDGE = { isStatusBarTranslucentAndroid: true, isNavigationBarTranslucentAndroid: true };

/** Glissement (pt) sur la poignée qui fait changer de hauteur. */
const SWIPE = 24;

type Props = {
  c: Couleurs;
  bottomInset: number;
  near: LatLon;
  /** Position du conducteur, pour écrire la distance ; null sans GPS. */
  position: LatLon | null;
  recents: Place[];
  carParked: boolean;
  /** Minuteur de stationnement en cours (#163) : « 52 min · fin 15 h 45 », urgent sous 10 min. */
  parking: { label: string; spoken: string; urgent: boolean } | null;
  /** Garée dans un parking couvert, niveau et place pas encore demandés (#162) : son nom. */
  carPrompt: string | null;
  onCarDetails: () => void;
  onCarLater: () => void;
  onSelect: (place: Place) => void;
  lieux: Lieux;
  /** Maison ou Travail : y aller, ou choisir l'adresse si elle manque. */
  onLieu: (k: keyof Lieux) => void;
  onCar: () => void;
  /** « Quand partir » (#344) : le prochain rendez-vous de l'agenda et l'heure de départ. */
  partir: { kick: string; nom: string; heure: string; porte: string } | null;
  onPartir: () => void;
  /** Un trajet se répète : proposer de lire l'agenda (« Tu vas à Bezannes chaque lundi »). */
  demande: string | null;
  onDemandeOui: () => void;
  onDemandeNon: () => void;
  /** Les stations les moins chères, seulement quand « Carburant » est allumé sur la carte. */
  encart?: ReactNode;
};

/**
 * Feuille d'accueil des maquettes (01 · Accueil, 02 · Recherche) : « Où vas-tu ? », bouton
 * Ma voiture et destinations récentes. La saisie fait monter la feuille au-dessus du clavier ; la
 * poignée se glisse (ou se touche) pour passer d'une hauteur à l'autre.
 */
export function HomePanel(props: Props) {
  const { c, bottomInset, near, position, recents, carParked, parking, carPrompt, onCarDetails, onCarLater, onSelect, onCar, lieux, onLieu } = props;
  const { partir, onPartir, demande, onDemandeOui, onDemandeNon, encart } = props;
  const [query, setQuery] = useState('');
  const [focused, setFocused] = useState(false);
  const [detent, setDetent] = useState<Detent>('normal');
  const { places, loading, failed } = useGeocode(focused ? query : '', near);

  // Le clavier, suivi image par image côté natif (y compris en plein écran sur Android, où la
  // fenêtre ne se redimensionne plus) : la feuille monte de ce qu'il recouvre.
  const keyboard = useAnimatedKeyboard(EDGE_TO_EDGE);
  // Android : la marge basse de la carte (barre de gestes) passe sous le clavier. iOS : la carte
  // flotte, à espace[2] au-dessus du clavier comme au-dessus du bord.
  const rest = ios ? (bottomInset > 0 ? bottomInset - espace[3] : espace[2]) : 0;
  const reach = ios ? rest - espace[2] : bottomInset;
  const lift = useAnimatedStyle(() => {
    const k = keyboard.height.value;
    return { transform: [{ translateY: k > 0 ? -Math.max(0, k - reach) : 0 }] };
  });

  const handle = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dy) > 4,
        onPanResponderRelease: (_, g) => {
          const step = g.dy < -SWIPE ? 1 : g.dy > SWIPE ? -1 : 0;
          setDetent((d) => {
            const i = DETENTS.indexOf(d);
            // Une simple touche agrandit, ou revient à la hauteur normale.
            if (step === 0) return d === 'normal' ? 'grand' : 'normal';
            return DETENTS[Math.min(DETENTS.length - 1, Math.max(0, i + step))];
          });
        },
      }),
    [],
  );

  const choose = (place: Place) => {
    Keyboard.dismiss();
    setQuery('');
    setFocused(false);
    onSelect(place);
  };

  const searching = focused && query.trim().length >= 3;

  return (
    <Animated.View style={[styles.avoid, lift]} pointerEvents="box-none">
      <Animated.View
        layout={LinearTransition.duration(220)}
        style={[
          ios ? styles.cardIos : styles.cardAndroid,
          { backgroundColor: c.fond.surface, paddingBottom: (ios ? espace[4] : espace[4] + bottomInset) },
          ios && { marginBottom: rest },
        ]}
      >
        <View
          {...handle.panHandlers}
          style={styles.handleArea}
          accessibilityRole="adjustable"
          accessibilityLabel="Taille du panneau"
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={(e) =>
            setDetent((d) => DETENTS[Math.min(2, Math.max(0, DETENTS.indexOf(d) + (e.nativeEvent.actionName === 'increment' ? 1 : -1)))])
          }
        >
          <View style={[styles.handle, { backgroundColor: c.fond.separateur }]} />
        </View>

        {searching && (
          <Results places={places} position={position} loading={loading} failed={failed} c={c} onChoose={choose} />
        )}
        {(focused ? !searching : detent === 'grand') && recents.length > 0 && (
          <Animated.View entering={FadeIn.duration(160)} exiting={FadeOut.duration(120)} style={styles.section}>
            <Text style={[texte.corpsFort, styles.sectionTitle, { color: c.texte.principal }]}>Récents</Text>
            {recents.map((p) => (
              <Row key={p.id} place={p} icon={{ ios: 'clock', android: 'history' }} c={c} onPress={() => choose(p)} />
            ))}
          </Animated.View>
        )}
        {!focused && detent === 'grand' && (
          <Pressable onPress={() => router.push('/reglages')} accessibilityRole="button" style={styles.row}>
            <View style={[styles.rowIcon, { backgroundColor: c.fond.attenue }]}>
              <SymbolView name={{ ios: 'gearshape', android: 'settings' }} tintColor={c.texte.secondaire} size={18} />
            </View>
            <Text style={[texte.corps, { color: c.texte.principal }]}>Réglages</Text>
          </Pressable>
        )}

        {demande && !encart && !focused && (
          <View style={[styles.prompt, { backgroundColor: c.fond.attenue }]} accessibilityRole="summary">
            <View style={styles.promptText}>
              <Kick c={c} label={demande} />
              <Text style={[texte.titre, { color: c.texte.principal }]}>Te dire quand partir ?</Text>
              <Text style={[texte.secondaire, { color: c.texte.secondaire }]}>
                {"Zelo lit l'heure et l'adresse des rendez-vous des agendas que tu choisis. Jamais le titre."}
              </Text>
            </View>
            <Pressable
              onPress={onDemandeOui}
              accessibilityRole="button"
              style={({ pressed }) => [styles.promptGo, { backgroundColor: c.action, opacity: pressed ? 0.85 : 1 }]}
            >
              <Text style={[texte.corpsFort, { color: '#fff' }]}>Choisir les agendas</Text>
            </Pressable>
            <Pressable onPress={onDemandeNon} accessibilityRole="button" style={styles.lien}>
              <Text style={[texte.corpsFort, { color: c.action }]}>Pas maintenant</Text>
            </Pressable>
          </View>
        )}

        {partir && !encart && !demande && !focused && (
          <View style={styles.partir}>
            <Kick c={c} label={partir.kick} />
            <View style={styles.sugg}>
              <View style={[styles.suggIcon, { backgroundColor: c.fond.attenue }]}>
                <SymbolView name={{ ios: 'mappin.and.ellipse', android: 'place' }} tintColor={c.texte.principal} size={22} />
              </View>
              <View style={styles.rowText}>
                <Text numberOfLines={1} style={[texte.corpsFort, { color: c.texte.principal }]}>{partir.nom}</Text>
                <Text style={[texte.corpsFort, styles.chiffres, { color: c.action }]}>{partir.heure}</Text>
                <Text style={[texte.petit, { color: c.texte.secondaire }]}>{partir.porte}</Text>
              </View>
              <Pressable
                onPress={onPartir}
                accessibilityRole="button"
                accessibilityLabel={`Partir vers ${partir.nom}, ${partir.heure}`}
                style={({ pressed }) => [styles.suggGo, { backgroundColor: c.action, opacity: pressed ? 0.85 : 1 }]}
              >
                <Text style={[texte.corpsFort, { color: '#fff' }]}>Partir</Text>
              </Pressable>
            </View>
          </View>
        )}

        {/* Un seul bouton bleu : la voiture garée attend que « Partir » ou la demande d'agenda soit passé. */}
        {carPrompt && !encart && !partir && !demande && !focused && (
          <View style={[styles.prompt, { backgroundColor: c.fond.attenue }]}>
            <View style={styles.promptText}>
              <Text numberOfLines={1} style={[texte.corpsFort, { color: c.texte.principal }]}>{`Garée au ${carPrompt}`}</Text>
              <Text style={[texte.secondaire, { color: c.texte.secondaire }]}>
                Ajoute le niveau et la place : tu les retrouveras sans réseau.
              </Text>
            </View>
            <View style={styles.promptActions}>
              <Pressable
                onPress={onCarDetails}
                accessibilityRole="button"
                style={({ pressed }) => [styles.promptGo, { backgroundColor: c.action, opacity: pressed ? 0.85 : 1 }]}
              >
                <Text style={[texte.corpsFort, { color: '#fff' }]}>Ajouter</Text>
              </Pressable>
              <Pressable
                onPress={onCarLater}
                accessibilityRole="button"
                style={({ pressed }) => [styles.promptLater, { backgroundColor: c.fond.surface, opacity: pressed ? 0.85 : 1 }]}
              >
                <Text style={[texte.corpsFort, { color: c.texte.principal }]}>Plus tard</Text>
              </Pressable>
            </View>
          </View>
        )}

        {encart && !focused && detent !== 'reduit' && encart}

        {parking && !focused && (
          <Pressable
            onPress={onCar}
            accessibilityRole="button"
            accessibilityLabel={parking.spoken}
            style={({ pressed }) => [styles.timer, { backgroundColor: c.fond.attenue, opacity: pressed ? 0.8 : 1 }]}
          >
            <SymbolView name={{ ios: 'timer', android: 'timer' }} tintColor={parking.urgent ? c.alerte.base : c.action} size={20} />
            <Text numberOfLines={1} style={[texte.corpsFort, styles.chipText, { color: parking.urgent ? c.alerte.base : c.texte.principal }]}>
              {parking.label}
            </Text>
          </Pressable>
        )}

        <View style={styles.searchRow}>
          <View style={[styles.field, { backgroundColor: c.fond.attenue }]}>
            <SymbolView name={{ ios: 'magnifyingglass', android: 'search' }} tintColor={c.texte.secondaire} size={20} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              onFocus={() => {
                setFocused(true);
                setQuery('');
              }}
              onBlur={() => setFocused(false)}
              placeholder="Où vas-tu ?"
              placeholderTextColor={c.texte.secondaire}
              returnKeyType="search"
              onSubmitEditing={() => !loading && places[0] && choose(places[0])}
              autoCorrect={false}
              style={[texte.corps, styles.input, { color: c.texte.principal }]}
              accessibilityLabel="Rechercher une destination"
            />
            {loading && <ActivityIndicator size="small" color={c.texte.tertiaire} />}
            {query && !loading ? (
              <Pressable onPress={() => setQuery('')} hitSlop={12} accessibilityRole="button" accessibilityLabel="Effacer">
                <SymbolView name={{ ios: 'xmark.circle.fill', android: 'close' }} tintColor={c.texte.tertiaire} size={20} />
              </Pressable>
            ) : null}
          </View>
          <Pressable
            onPress={onCar}
            accessibilityRole="button"
            accessibilityLabel={carParked ? 'Ma voiture' : 'Enregistrer où je me suis garé'}
            style={({ pressed }) => [
              styles.car,
              { borderColor: carParked ? c.action : c.fond.separateur, backgroundColor: c.fond.attenue, opacity: pressed ? 0.8 : 1 },
            ]}
          >
            <SymbolView name={{ ios: 'car.fill', android: 'directions_car' }} tintColor={carParked ? c.action : c.texte.principal} size={22} />
          </Pressable>
        </View>

        {!focused && detent === 'normal' && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} keyboardShouldPersistTaps="handled">
            {(['maison', 'travail'] as const).map((k) => (
              <Pressable
                key={k}
                onPress={() => onLieu(k)}
                accessibilityRole="button"
                accessibilityLabel={lieux[k] ? `Aller à ${NOM_LIEU[k]}` : `Ajouter l’adresse : ${NOM_LIEU[k]}`}
                style={({ pressed }) => [styles.chip, { backgroundColor: c.fond.attenue, opacity: pressed ? 0.7 : 1 }]}
              >
                <SymbolView
                  name={k === 'maison' ? { ios: 'house.fill', android: 'home' } : { ios: 'briefcase.fill', android: 'work' }}
                  tintColor={lieux[k] ? c.texte.principal : c.texte.secondaire}
                  size={16}
                />
                <Text style={[texte.corpsFort, { color: lieux[k] ? c.texte.principal : c.texte.secondaire }]}>{NOM_LIEU[k]}</Text>
              </Pressable>
            ))}
            {recents.map((p) => (
              <Pressable
                key={p.id}
                onPress={() => choose(p)}
                accessibilityRole="button"
                style={({ pressed }) => [styles.chip, { backgroundColor: c.fond.attenue, opacity: pressed ? 0.7 : 1 }]}
              >
                <SymbolView name={{ ios: 'clock', android: 'history' }} tintColor={c.texte.principal} size={16} />
                <Text numberOfLines={1} style={[texte.corpsFort, styles.chipText, { color: c.texte.principal }]}>
                  {p.name}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        )}
      </Animated.View>
    </Animated.View>
  );
}

function Results(props: { places: Place[]; position: LatLon | null; loading: boolean; failed: boolean; c: Couleurs; onChoose: (p: Place) => void }) {
  const { places, position, loading, failed, c, onChoose } = props;
  if (places.length === 0) {
    if (loading) return null;
    return (
      <Text style={[texte.secondaire, styles.empty, { color: failed ? c.alerte.base : c.texte.secondaire }]}>
        {failed ? 'Recherche indisponible, vérifie ta connexion.' : 'Aucun résultat.'}
      </Text>
    );
  }
  return (
    <View style={styles.section}>
      {places.slice(0, 5).map((p) => (
        <Row
          key={p.id}
          place={p}
          icon={iconeLieu(p.category)}
          distance={position ? formatDistance(distance(position, p)) : null}
          c={c}
          onPress={() => onChoose(p)}
        />
      ))}
    </View>
  );
}

function Row(props: {
  place: Place;
  icon: Icone;
  distance?: string | null;
  c: Couleurs;
  onPress: () => void;
}) {
  const { place, icon, distance: loin, c, onPress } = props;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.row, pressed && { backgroundColor: c.fond.attenue }]}>
      <View style={[styles.rowIcon, { backgroundColor: c.fond.attenue }]}>
        <SymbolView name={icon} tintColor={c.texte.secondaire} size={18} />
      </View>
      <View style={styles.rowText}>
        <Text numberOfLines={1} style={[texte.corps, { color: c.texte.principal }]}>
          {place.name}
        </Text>
        {place.detail ? (
          <Text numberOfLines={1} style={[texte.secondaire, { color: c.texte.secondaire }]}>
            {place.detail}
          </Text>
        ) : null}
      </View>
      {loin ? <Text style={[texte.secondaire, styles.chiffres, { color: c.texte.secondaire }]}>{loin}</Text> : null}
    </Pressable>
  );
}

const shadow = {
  shadowColor: '#000',
  shadowOpacity: 0.14,
  shadowRadius: 20,
  shadowOffset: { width: 0, height: -2 },
  elevation: 8,
};

const styles = StyleSheet.create({
  avoid: { width: '100%' },
  cardIos: { marginHorizontal: espace[2], borderRadius: 34, paddingHorizontal: espace[4], ...shadow },
  cardAndroid: { borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: espace[4], ...shadow },
  // Zone tactile de 28 pt autour de la poignée de 5 pt.
  handleArea: { alignSelf: 'stretch', alignItems: 'center', paddingTop: espace[2], paddingBottom: espace[3] },
  handle: { width: 36, height: 5, borderRadius: 3 },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: espace[3] },
  field: {
    flex: 1,
    height: FIELD_HEIGHT,
    borderRadius: rayon.pilule,
    paddingHorizontal: espace[4],
    flexDirection: 'row',
    alignItems: 'center',
    gap: espace[3],
  },
  input: { flex: 1, paddingVertical: 0 },
  car: { width: FIELD_HEIGHT, height: FIELD_HEIGHT, borderRadius: rayon.pilule, borderWidth: 3, alignItems: 'center', justifyContent: 'center' },
  prompt: { borderRadius: rayon.l, padding: espace[4], marginBottom: espace[3], gap: espace[3] },
  promptText: { gap: 2 },
  promptActions: { flexDirection: 'row', gap: espace[2] },
  lien: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  partir: { marginBottom: espace[3] },
  kick: { flexDirection: 'row', alignItems: 'center', gap: espace[1] + 2 },
  sugg: { flexDirection: 'row', alignItems: 'center', gap: espace[3], marginTop: espace[2] },
  suggIcon: { width: 44, height: 44, borderRadius: rayon.s, alignItems: 'center', justifyContent: 'center' },
  suggGo: { minHeight: 48, paddingHorizontal: espace[5], borderRadius: rayon.pilule, alignItems: 'center', justifyContent: 'center' },
  chiffres: { fontVariant: ['tabular-nums'] },
  promptGo: { flex: 1, minHeight: 48, borderRadius: rayon.pilule, alignItems: 'center', justifyContent: 'center' },
  promptLater: { flex: 1, minHeight: 48, borderRadius: rayon.pilule, alignItems: 'center', justifyContent: 'center' },
  timer: { height: 44, borderRadius: rayon.pilule, paddingHorizontal: espace[4], marginBottom: espace[3], flexDirection: 'row', alignItems: 'center', gap: espace[2] },
  chips: { gap: espace[2], paddingTop: espace[3] },
  chip: { height: 44, borderRadius: rayon.pilule, paddingHorizontal: espace[4], flexDirection: 'row', alignItems: 'center', gap: espace[2], maxWidth: 220 },
  chipText: { flexShrink: 1 },
  section: { paddingBottom: espace[3] },
  sectionTitle: { paddingVertical: espace[2] },
  row: { flexDirection: 'row', alignItems: 'center', gap: espace[3], paddingVertical: espace[2], borderRadius: rayon.s },
  rowIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  rowText: { flex: 1 },
  empty: { paddingVertical: espace[4] },
});

/** Ligne d'introduction : d'où vient la suggestion (« Agenda · Travail · 8 h 15 »). */
function Kick({ c, label }: { c: Couleurs; label: string }) {
  return (
    <View style={styles.kick}>
      <SymbolView name={{ ios: 'calendar', android: 'calendar_today' }} tintColor={c.texte.secondaire} size={14} />
      <Text numberOfLines={1} style={[texte.petit, styles.chipText, { color: c.texte.secondaire }]}>{label}</Text>
    </View>
  );
}
