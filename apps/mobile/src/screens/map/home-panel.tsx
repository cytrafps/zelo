import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { ActivityIndicator, BackHandler, Keyboard, PanResponder, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, LinearTransition, useAnimatedKeyboard, useAnimatedStyle } from 'react-native-reanimated';

import type { Place } from '@/api/geocode';
import { IconePleine, PLEINE, type NomIcone } from '@/components/icone';
import { useGeocode } from '@/hooks/use-geocode';
import { espace, police, rayon, texte, type Couleurs } from '@/theme';
import type { Reponse } from '@/utils/accueil';
import type { Duree } from '@/utils/durees';
import { distance, formatDistance, type LatLon } from '@/utils/geo';
import { NOM_LIEU, type Lieux } from '@/utils/lieux';
import { formatDuration } from '@/utils/route';
import { ecouter, voixDisponible } from '../../../modules/zelo-auto';

import { iconeLieu } from './icone-lieu';
import type { Category } from './pins';

const ios = Platform.OS === 'ios';

/** Hauteurs du panneau : le champ seul, l'accueil, ou la recherche en plein écran. */
type Cran = 'reduit' | 'normal' | 'plein';
const CRANS: Cran[] = ['reduit', 'normal', 'plein'];
const cranVoisin = (v: Cran, pas: number) => CRANS[Math.min(CRANS.length - 1, Math.max(0, CRANS.indexOf(v) + pas))]!;
/** L'app est affichée bord à bord : hauteur totale du clavier, barres système comprises. */
const EDGE_TO_EDGE = { isStatusBarTranslucentAndroid: true, isNavigationBarTranslucentAndroid: true };
/** Glissement (pt) qui fait changer de cran. */
const GLISSE = 24;
const RECENTS_VUS = 4;

/** Ce qui passe en premier : un trajet probable, ou la voiture garée. Un chiffre, un nom, une action. */
export type Tete = { chiffre: string; unite: string; nom: string; detail: string; action: string; onPress: () => void };

/** Deux boutons au plus : ce que Zelo propose, une seule fois. */
export type Proposition = { titre: string; detail: string; oui: string; non: string; onOui: () => void; onNon: () => void };

type Props = {
  c: Couleurs;
  /** Hauteur prise en haut par la barre d'état. */
  haut: number;
  bottomInset: number;
  near: LatLon;
  /** Position du conducteur, pour écrire la distance ; null sans GPS. */
  position: LatLon | null;
  tete: Tete | null;
  proposition: Proposition | null;
  /** Minuteur de stationnement en cours (#163), urgent sous 10 min. */
  parking: { label: string; spoken: string; urgent: boolean } | null;
  lieux: Lieux;
  recents: Place[];
  /** Durée en voiture, par identifiant de lieu (`maison`, `travail`, ou celui d'un récent). */
  durees: Record<string, Duree>;
  /** Une réponse par catégorie ; null : rien autour, undefined : pas encore reçue. */
  reponses: Record<Category, Reponse | null | undefined>;
  voiture: string;
  onSelect: (place: Place) => void;
  onLieu: (k: keyof Lieux) => void;
  onModifier: (k: keyof Lieux) => void;
  onVider: () => void;
  onCategorie: (c: Category) => void;
  onVoiture: () => void;
  /** Le panneau couvre la carte : ses boutons n'ont plus de place. */
  onPlein: (plein: boolean) => void;
  /** Les stations les moins chères, seulement quand « Carburant » est allumé sur la carte. */
  encart?: ReactNode;
  /** Au-dessus de 10 km/h (#373) : pas de clavier, la voix le remplace. */
  enRoulant: boolean;
  /** Sans réseau (#370) : rien de ce qui échouerait n'est proposé. */
  horsLigne: boolean;
};

/**
 * Accueil et recherche (maquette premium.html V5) : le même panneau. En bas, une seule chose en grand,
 * Maison et Travail, et trois réponses. Tiré vers le haut ou touché, il devient la recherche.
 */
export function HomePanel(props: Props) {
  const { c, haut, bottomInset, near, position, tete, proposition, parking, lieux, recents, durees, reponses, voiture, encart, enRoulant, horsLigne } = props;
  const { onSelect, onLieu, onModifier, onVider, onCategorie, onVoiture, onPlein } = props;
  const { height } = useWindowDimensions();
  const [query, setQuery] = useState('');
  const [cran, setCran] = useState<Cran>('normal');
  const champ = useRef<ComponentRef<typeof TextInput>>(null);
  const plein = cran === 'plein';
  const { places, loading, failed } = useGeocode(plein ? query : '', near);

  useEffect(() => onPlein(plein), [plein, onPlein]);

  // La voiture se met à rouler : le clavier se range, le champ passe à la voix.
  useEffect(() => {
    if (!enRoulant) return;
    champ.current?.blur();
    Keyboard.dismiss();
  }, [enRoulant]);

  const parler = async () => {
    setCran('plein');
    const dit = await ecouter();
    if (dit) setQuery(dit);
  };

  const ferme = () => {
    Keyboard.dismiss();
    setQuery('');
    setCran('normal');
  };
  // Android : « retour » referme la recherche avant de quitter l'app.
  useEffect(() => {
    if (!plein) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      ferme();
      return true;
    });
    return () => sub.remove();
  }, [plein]);

  // Le champ est en haut du panneau ouvert : seul le bas de la liste passe sous le clavier.
  const keyboard = useAnimatedKeyboard(EDGE_TO_EDGE);
  const sousClavier = useAnimatedStyle(() => ({ height: keyboard.height.value }));

  const geste = useMemo(
    () =>
      PanResponder.create({
        // Un glissement vertical, où qu'il commence ; un appui reste au bouton touché.
        onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dy) > 8 && Math.abs(g.dy) > Math.abs(g.dx),
        onPanResponderRelease: (_, g) => {
          const pas = g.dy < -GLISSE ? 1 : g.dy > GLISSE ? -1 : 0;
          if (pas < 0) Keyboard.dismiss();
          setCran((v) => cranVoisin(v, pas));
        },
      }),
    [],
  );

  const choisir = (place: Place) => {
    ferme();
    onSelect(place);
  };
  const cherche = (mots: string) => {
    setQuery(mots);
    Keyboard.dismiss();
  };
  const categorie = (k: Category) => {
    ferme();
    onCategorie(k);
  };

  const tape = plein && query.trim().length > 0;
  const seul = !tete && !proposition && !encart && !plein;

  return (
    <Animated.View
      layout={LinearTransition.duration(260)}
      style={[
        styles.panneau,
        ios && styles.panneauIos,
        { backgroundColor: c.fond.surface, paddingBottom: plein ? 0 : espace[4] + (ios ? 0 : bottomInset) },
        ios && { marginBottom: plein ? 0 : Math.max(espace[2], bottomInset - espace[3]) },
        plein && { height: height - haut - espace[3], borderBottomLeftRadius: 0, borderBottomRightRadius: 0 },
      ]}
      {...(plein ? undefined : geste.panHandlers)}
    >
      <View {...(plein ? geste.panHandlers : undefined)}>
        <Pressable
          onPress={() => (plein ? ferme() : setCran(cran === 'normal' ? 'plein' : 'normal'))}
          style={styles.zonePoignee}
          accessibilityRole="adjustable"
          accessibilityLabel="Hauteur du panneau"
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={(e) => setCran((v) => cranVoisin(v, e.nativeEvent.actionName === 'increment' ? 1 : -1))}
        >
          <View style={[styles.poignee, { backgroundColor: c.texte.secondaire }]} />
        </Pressable>
      </View>

      {!plein && encart}
      {!plein && !encart && proposition && <CarteProposition p={proposition} c={c} />}
      {!plein && !encart && !proposition && tete && cran !== 'reduit' && <CarteTete t={tete} c={c} />}
      {!plein && parking && (
        <Pressable
          onPress={onVoiture}
          accessibilityRole="button"
          accessibilityLabel={parking.spoken}
          style={({ pressed }) => [styles.minuteur, { backgroundColor: c.fond.attenue, opacity: pressed ? 0.7 : 1 }]}
        >
          <SymbolView name={{ ios: 'timer', android: 'timer' }} tintColor={parking.urgent ? c.alerte.base : c.action} size={20} />
          <Text numberOfLines={1} style={[styles.minuteurTexte, { color: parking.urgent ? c.alerte.base : c.texte.principal }]}>
            {parking.label}
          </Text>
        </Pressable>
      )}

      <View style={styles.rang}>
        <View style={[styles.champ, seul && styles.champSeul, { backgroundColor: c.fond.attenue }]}>
          <SymbolView name={{ ios: 'magnifyingglass', android: 'search' }} tintColor={c.texte.secondaire} size={24} />
          {horsLigne ? (
            <Text accessibilityRole="text" style={[styles.saisie, styles.saisieAbsente, { color: c.texte.secondaire }]}>
              Recherche indisponible sans réseau
            </Text>
          ) : enRoulant ? (
            // Maquette recherche.html, « En roulant » : un appui lance la voix, jamais le clavier.
            <Pressable
              onPress={voixDisponible ? () => void parler() : undefined}
              disabled={!voixDisponible}
              accessibilityRole="button"
              accessibilityLabel="Dire où aller"
              style={styles.parler}
            >
              <Text numberOfLines={1} style={[styles.saisie, seul && styles.saisieSeule, { color: c.texte.principal }]}>
                {query || 'Dire où aller'}
              </Text>
              {voixDisponible && (
                <View style={[styles.micro, { backgroundColor: c.action }]}>
                  <SymbolView name={{ ios: 'mic.fill', android: 'mic' }} tintColor={c.surAction} size={22} />
                </View>
              )}
            </Pressable>
          ) : (
            <TextInput
              ref={champ}
              value={query}
              onChangeText={setQuery}
              onFocus={() => setCran('plein')}
              placeholder="Rechercher une destination"
              placeholderTextColor={seul ? c.texte.principal : c.texte.secondaire}
              returnKeyType="search"
              onSubmitEditing={() => !loading && places[0] && choisir(places[0])}
              autoCorrect={false}
              style={[styles.saisie, seul && styles.saisieSeule, { color: c.texte.principal }]}
              accessibilityLabel="Rechercher une destination"
            />
          )}
          {loading ? <ActivityIndicator size="small" color={c.texte.secondaire} /> : null}
        </View>
        {plein && (
          <Pressable
            onPress={() => (query ? (setQuery(''), !enRoulant && champ.current?.focus()) : ferme())}
            accessibilityRole="button"
            accessibilityLabel={query ? 'Effacer la recherche' : 'Fermer la recherche'}
            style={({ pressed }) => [styles.fermer, { opacity: pressed ? 0.5 : 1 }]}
          >
            <SymbolView name={{ ios: 'xmark', android: 'close' }} tintColor={c.texte.principal} size={24} />
          </Pressable>
        )}
      </View>

      {cran === 'normal' && (
        <>
          <View style={styles.lieux}>
            {(['maison', 'travail'] as const).map((k, i) => (
              <Pressable
                key={k}
                onPress={() => onLieu(k)}
                onLongPress={() => onModifier(k)}
                disabled={horsLigne}
                accessibilityState={{ disabled: horsLigne }}
                accessibilityRole="button"
                accessibilityLabel={lieux[k] ? `${NOM_LIEU[k]}${durees[k] ? `, ${formatDuration(durees[k].secondes)}` : ''}` : `Ajouter l’adresse ${NOM_LIEU[k]}`}
                accessibilityHint={lieux[k] ? 'Appui long pour modifier l’adresse' : undefined}
                style={({ pressed }) => [styles.lieu, { opacity: horsLigne ? 0.5 : pressed ? 0.6 : 1 }]}
              >
                {i > 0 && <View style={[styles.trait, { backgroundColor: c.fond.separateur }]} />}
                <IconePleine nom={k} size={21} color={lieux[k] ? c.texte.principal : c.texte.secondaire} />
                <Text style={[styles.lieuNom, { color: c.texte.principal }]}>{NOM_LIEU[k]}</Text>
                <Text numberOfLines={1} style={[styles.lieuDuree, { color: lieux[k] ? c.texte.secondaire : c.action }]}>
                  {!lieux[k] ? 'Ajouter' : durees[k] ? formatDuration(durees[k].secondes) : ''}
                </Text>
              </Pressable>
            ))}
          </View>
          {!horsLigne && <View style={[styles.reponses, { borderTopColor: c.fond.separateur }]}>
            {CATEGORIES.map(({ cle, icone, nom }) => {
              const r = reponses[cle];
              return (
                <Pressable
                  key={cle}
                  onPress={() => onCategorie(cle)}
                  accessibilityRole="button"
                  accessibilityLabel={r ? `${nom} : ${r.titre}, ${r.valeur}` : nom}
                  style={({ pressed }) => [styles.reponse, { opacity: pressed ? 0.6 : 1 }]}
                >
                  <View style={styles.reponseTitre}>
                    <IconePleine nom={icone} size={17} color={c.texte.secondaire} />
                    <Text numberOfLines={1} style={[styles.reponseNom, { color: c.texte.secondaire }]}>{r?.titre ?? nom}</Text>
                  </View>
                  <Text numberOfLines={1} style={[styles.reponseValeur, { color: r ? c.texte.principal : c.action }]}>{r ? r.valeur : r === null ? 'Voir' : ''}</Text>
                </Pressable>
              );
            })}
          </View>}
        </>
      )}

      {plein && (
        <Animated.View entering={FadeIn.duration(180)} style={styles.fill}>
          <ScrollView
            style={styles.fill}
            contentContainerStyle={{ paddingTop: espace[2], paddingBottom: bottomInset + espace[4] }}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            showsVerticalScrollIndicator={false}
          >
            {tape && !horsLigne ? (
              <Resultats places={places} attente={loading || query.trim().length < 3} failed={failed} position={position} c={c} onChoose={choisir} />
            ) : (
              <>
                {!horsLigne && (['maison', 'travail'] as const).map((k) => (
                  <Ligne
                    key={k}
                    c={c}
                    icone={<IconePleine nom={k} size={20} color={c.texte.principal} />}
                    titre={NOM_LIEU[k]}
                    detail={lieux[k]?.nom ?? 'Ajouter une adresse'}
                    accent={!lieux[k]}
                    duree={durees[k]}
                    onPress={() => {
                      if (lieux[k]) ferme();
                      onLieu(k);
                    }}
                    modifier={lieux[k] ? { label: `Modifier l’adresse ${NOM_LIEU[k]}`, onPress: () => onModifier(k) } : undefined}
                  />
                ))}
                {!horsLigne && recents.length > 0 && (
                  <Titre c={c} label="Récents" action="Effacer" onAction={onVider} />
                )}
                {!horsLigne && recents.slice(0, RECENTS_VUS).map((p) => (
                  <Ligne
                    key={p.id}
                    c={c}
                    icone={<SymbolView name={iconeLieu(p.category)} tintColor={c.texte.secondaire} size={20} />}
                    titre={p.name}
                    detail={p.detail}
                    duree={durees[p.id]}
                    onPress={() => choisir(p)}
                  />
                ))}
                {!horsLigne && <Titre c={c} label="À proximité" />}
                {!horsLigne && <View style={styles.tuiles}>
                  {CATEGORIES.map(({ cle, icone, nom }) => (
                    <Tuile key={cle} c={c} icone={icone} nom={nom} onPress={() => categorie(cle)} />
                  ))}
                  {ENSEIGNES.map(({ icone, nom, mots }) => (
                    <Tuile key={nom} c={c} icone={icone} nom={nom} onPress={() => cherche(mots)} />
                  ))}
                </View>}
                <View style={styles.reglages}>
                  <Ligne c={c} icone={<IconePleine nom="voiture" size={20} color={c.texte.secondaire} />} titre="Voiture" detail={voiture} onPress={onVoiture} suite />
                  <Ligne
                    c={c}
                    icone={<SymbolView name={{ ios: 'gearshape', android: 'settings' }} tintColor={c.texte.secondaire} size={20} />}
                    titre="Réglages"
                    detail=""
                    onPress={() => router.push('/reglages')}
                    suite
                  />
                </View>
              </>
            )}
          </ScrollView>
          <Animated.View style={sousClavier} />
        </Animated.View>
      )}
    </Animated.View>
  );
}

const CATEGORIES: { cle: Category; icone: keyof typeof PLEINE; nom: string }[] = [
  { cle: 'carburant', icone: 'carburant', nom: 'Carburant' },
  { cle: 'stationnement', icone: 'parking', nom: 'Parkings' },
  { cle: 'recharge', icone: 'recharge', nom: 'Bornes' },
];
/** Une tuile qui lance la recherche de ces mots autour de la carte. */
const ENSEIGNES: { icone: keyof typeof PLEINE; nom: string; mots: string }[] = [
  { icone: 'restaurants', nom: 'Restaurants', mots: 'restaurant' },
  { icone: 'courses', nom: 'Courses', mots: 'supermarché' },
  { icone: 'pharmacies', nom: 'Pharmacies', mots: 'pharmacie' },
  { icone: 'cafes', nom: 'Cafés', mots: 'café' },
  { icone: 'hotels', nom: 'Hôtels', mots: 'hôtel' },
];

function CarteTete({ t, c }: { t: Tete; c: Couleurs }) {
  return (
    <Pressable onPress={t.onPress} accessibilityRole="button" accessibilityLabel={`${t.nom}, ${t.chiffre} ${t.unite}, ${t.detail}. ${t.action}`} style={styles.tete}>
      {({ pressed }) => (
        <>
          <View style={styles.fill}>
            <Text numberOfLines={1} style={[styles.chiffre, { color: c.texte.principal }]}>
              {t.chiffre}
              <Text style={styles.unite}>{t.unite && ` ${t.unite}`}</Text>
            </Text>
            <Text numberOfLines={1} style={[styles.teteNom, { color: c.texte.principal }]}>{t.nom}</Text>
            <Text numberOfLines={2} style={[styles.teteDetail, { color: c.texte.secondaire }]}>{t.detail}</Text>
          </View>
          <View style={[styles.aller, { backgroundColor: c.action, opacity: pressed ? 0.85 : 1 }]}>
            <Text style={[styles.allerTexte, { color: c.surAction }]}>{t.action}</Text>
          </View>
        </>
      )}
    </Pressable>
  );
}

function CarteProposition({ p, c }: { p: Proposition; c: Couleurs }) {
  return (
    <View style={styles.proposition}>
      <Text style={[texte.titre, { color: c.texte.principal }]}>{p.titre}</Text>
      <Text style={[styles.teteDetail, { color: c.texte.secondaire }]}>{p.detail}</Text>
      <View style={styles.choix}>
        <Pressable onPress={p.onOui} accessibilityRole="button" style={({ pressed }) => [styles.bouton, { backgroundColor: c.action, opacity: pressed ? 0.85 : 1 }]}>
          <Text style={[texte.corpsFort, { color: c.surAction }]}>{p.oui}</Text>
        </Pressable>
        <Pressable onPress={p.onNon} accessibilityRole="button" style={({ pressed }) => [styles.bouton, { backgroundColor: c.fond.attenue, opacity: pressed ? 0.7 : 1 }]}>
          <Text style={[texte.corpsFort, { color: c.texte.principal }]}>{p.non}</Text>
        </Pressable>
      </View>
    </View>
  );
}

export function Resultats(props: { places: Place[]; attente: boolean; failed: boolean; position: LatLon | null; c: Couleurs; onChoose: (p: Place) => void }) {
  const { places, attente, failed, position, c, onChoose } = props;
  if (places.length === 0) {
    if (attente) return null;
    return <Text style={[styles.vide, { color: c.texte.secondaire }]}>{failed ? 'Recherche indisponible pour le moment' : 'Aucun résultat'}</Text>;
  }
  return places.map((p) => (
    <Ligne
      key={p.id}
      c={c}
      icone={<SymbolView name={iconeLieu(p.category)} tintColor={c.texte.secondaire} size={20} />}
      titre={p.name}
      detail={p.detail}
      loin={position ? formatDistance(distance(position, p)) : undefined}
      onPress={() => onChoose(p)}
    />
  ));
}

type LigneProps = {
  c: Couleurs;
  icone: ReactNode;
  titre: string;
  detail: string;
  /** Le détail est une action à faire (« Ajouter une adresse »). */
  accent?: boolean;
  duree?: Duree;
  loin?: string;
  suite?: boolean;
  modifier?: { label: string; onPress: () => void };
  onPress: () => void;
};

/** Une ligne de la recherche, partout la même : icône, nom, adresse, et le temps pour y aller. */
export function Ligne({ c, icone, titre, detail, accent, duree, loin, suite, modifier, onPress }: LigneProps) {
  return (
    <View style={[styles.ligne, { borderBottomColor: c.fond.separateur }]}>
      <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.ligneAppui, { opacity: pressed ? 0.5 : 1 }]}>
        <View style={[styles.rond, { backgroundColor: c.fond.attenue }]}>{icone}</View>
        <View style={styles.fill}>
          <Text numberOfLines={1} style={[styles.ligneTitre, { color: c.texte.principal }]}>{titre}</Text>
          {detail ? <Text numberOfLines={1} style={[styles.ligneDetail, { color: accent ? c.action : c.texte.secondaire }]}>{detail}</Text> : null}
        </View>
        {duree ? (
          <View style={styles.fin}>
            <Text style={[styles.ligneDuree, { color: c.texte.principal }]}>{formatDuration(duree.secondes)}</Text>
            <Text style={[styles.ligneDetail, { color: c.texte.secondaire }]}>{formatDistance(duree.metres)}</Text>
          </View>
        ) : loin ? (
          <Text style={[styles.ligneDetail, { color: c.texte.secondaire }]}>{loin}</Text>
        ) : null}
        {suite ? <SymbolView name={{ ios: 'chevron.right', android: 'chevron_right' }} tintColor={c.texte.secondaire} size={20} /> : null}
      </Pressable>
      {modifier ? (
        <Pressable onPress={modifier.onPress} accessibilityRole="button" accessibilityLabel={modifier.label} style={({ pressed }) => [styles.modifier, { opacity: pressed ? 0.5 : 1 }]}>
          <SymbolView name={CRAYON} tintColor={c.texte.secondaire} size={20} />
        </Pressable>
      ) : null}
    </View>
  );
}
const CRAYON: NomIcone = { ios: 'pencil', android: 'edit' };

export function Titre({ c, label, action, onAction }: { c: Couleurs; label: string; action?: string; onAction?: () => void }) {
  return (
    <View style={styles.titre}>
      <Text accessibilityRole="header" style={[styles.titreTexte, { color: c.texte.secondaire }]}>{label}</Text>
      {action ? (
        <Pressable onPress={onAction} accessibilityRole="button" accessibilityLabel={`${action} : ${label}`} style={styles.titreAction}>
          <Text style={[styles.titreActionTexte, { color: c.texte.secondaire }]}>{action}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function Tuile({ c, icone, nom, onPress }: { c: Couleurs; icone: keyof typeof PLEINE; nom: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.tuile, { opacity: pressed ? 0.6 : 1 }]}>
      <View style={[styles.tuileRond, { backgroundColor: c.fond.attenue }]}>
        <IconePleine nom={icone} size={25} color={c.texte.principal} />
      </View>
      <Text numberOfLines={1} style={[styles.tuileNom, { color: c.texte.principal }]}>{nom}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  panneau: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: espace[5],
    shadowColor: '#151B2A',
    shadowOpacity: 0.12,
    shadowRadius: 28,
    shadowOffset: { width: 0, height: -6 },
    elevation: 12,
  },
  panneauIos: { marginHorizontal: espace[2], borderRadius: 34 },
  // Zone tactile de 26 pt autour de la poignée de 4 pt.
  zonePoignee: { alignSelf: 'stretch', alignItems: 'center', height: 26, paddingTop: 9 },
  poignee: { width: 36, height: 4, borderRadius: 2, opacity: 0.35 },

  tete: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingTop: 2, paddingBottom: 18 },
  chiffre: { fontFamily: police, fontSize: 42, lineHeight: 46, fontWeight: '600', letterSpacing: -1.2 },
  unite: { fontSize: 21, letterSpacing: -0.1 },
  teteNom: { fontFamily: police, fontSize: 18, lineHeight: 24, fontWeight: '600', marginTop: 2 },
  teteDetail: { fontFamily: police, fontSize: 15, lineHeight: 20 },
  aller: { height: 60, borderRadius: 30, paddingHorizontal: 28, alignItems: 'center', justifyContent: 'center' },
  allerTexte: { fontFamily: police, fontSize: 19, lineHeight: 24, fontWeight: '600' },
  proposition: { gap: espace[1], paddingBottom: 18 },
  choix: { flexDirection: 'row', gap: espace[2] + 2, marginTop: espace[3] },
  bouton: { flex: 1, minHeight: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', paddingHorizontal: espace[3] },
  minuteur: { height: 48, borderRadius: 24, paddingHorizontal: 18, marginBottom: espace[3], flexDirection: 'row', alignItems: 'center', gap: espace[2] + 2 },
  minuteurTexte: { flexShrink: 1, fontFamily: police, fontSize: 16, lineHeight: 22, fontWeight: '600', fontVariant: ['tabular-nums'] },

  rang: { flexDirection: 'row', alignItems: 'center' },
  champ: { flex: 1, height: 54, borderRadius: rayon.pilule, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', gap: espace[3] },
  champSeul: { height: 66, paddingHorizontal: espace[6] - 2 },
  saisie: { flex: 1, paddingVertical: 0, fontFamily: police, fontSize: 17 },
  saisieAbsente: { lineHeight: 22 },
  saisieSeule: { fontSize: 19, fontWeight: '600' },
  parler: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: espace[3], marginRight: -12 },
  micro: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  fermer: { width: 48, height: 54, marginRight: -espace[3], alignItems: 'center', justifyContent: 'center' },

  lieux: { flexDirection: 'row', marginTop: 6 },
  lieu: { flex: 1, height: 52, flexDirection: 'row', alignItems: 'center', gap: 9 },
  trait: { width: 1, height: 24, marginRight: 9 },
  lieuNom: { fontFamily: police, fontSize: 16, lineHeight: 22, fontWeight: '600' },
  lieuDuree: { flexShrink: 1, fontFamily: police, fontSize: 16, lineHeight: 22 },
  reponses: { flexDirection: 'row', borderTopWidth: 1, paddingTop: espace[3], gap: espace[3] },
  reponse: { flex: 1, minHeight: 50 },
  reponseTitre: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  reponseNom: { flexShrink: 1, fontFamily: police, fontSize: 14, lineHeight: 18 },
  reponseValeur: { fontFamily: police, fontSize: 21, lineHeight: 28, fontWeight: '600', letterSpacing: -0.3, marginTop: 2 },

  ligne: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth },
  ligneAppui: { flex: 1, minHeight: 66, flexDirection: 'row', alignItems: 'center', gap: 14 },
  rond: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  ligneTitre: { fontFamily: police, fontSize: 17, lineHeight: 22, fontWeight: '500' },
  ligneDetail: { fontFamily: police, fontSize: 14, lineHeight: 19 },
  ligneDuree: { fontFamily: police, fontSize: 17, lineHeight: 22, fontWeight: '600' },
  fin: { alignItems: 'flex-end' },
  modifier: { width: 44, height: 56, marginRight: -espace[3], marginLeft: espace[1], alignItems: 'center', justifyContent: 'center' },
  titre: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44, marginTop: espace[3] },
  titreTexte: { fontFamily: police, fontSize: 15, lineHeight: 20, fontWeight: '600' },
  titreAction: { height: 44, justifyContent: 'center', paddingLeft: espace[4] },
  titreActionTexte: { fontFamily: police, fontSize: 15, lineHeight: 20, fontWeight: '500' },
  tuiles: { flexDirection: 'row', flexWrap: 'wrap', rowGap: espace[4], marginHorizontal: -6, marginTop: 6 },
  tuile: { width: '25%', alignItems: 'center', gap: espace[2] },
  tuileRond: { width: 58, height: 58, borderRadius: 29, alignItems: 'center', justifyContent: 'center' },
  tuileNom: { fontFamily: police, fontSize: 14, lineHeight: 18, fontWeight: '500' },
  reglages: { marginTop: espace[5] },
  vide: { fontFamily: police, fontSize: 16, lineHeight: 22, paddingVertical: espace[6] },
});
