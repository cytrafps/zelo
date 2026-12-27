import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { ApiError, getVehicule } from '@/api/zelo';
import { espace, rayon, texte, useTheme } from '@/theme';
import {
  critairDe,
  formatConso,
  formatMetres,
  libelleCritair,
  lireAnnee,
  lireK,
  profilDe,
  type Carburant,
  type Fiche as FicheVehicule,
  type ProfilVehicule,
} from '@/utils/vehicules';

const CARBURANT: Record<Carburant, string> = { essence: 'Essence', diesel: 'Diesel', hybride: 'Hybride', electrique: 'Électrique' };
const ENERGIE: Record<NonNullable<FicheVehicule['energie']>, string> = { ...CARBURANT, gpl: 'GPL', gnv: 'GNV' };
/** Couleurs officielles des vignettes (arrêté du 21 juin 2016) ; 0 = verte. */
const VIGNETTE: Record<number, [fond: string, texte: string]> = {
  0: ['#2E9E48', '#FFFFFF'],
  1: ['#7A3D9B', '#FFFFFF'],
  2: ['#F2C200', '#1A1A1A'],
  3: ['#EF8A17', '#1A1A1A'],
  4: ['#8A2B3B', '#FFFFFF'],
  5: ['#6B6E73', '#FFFFFF'],
};

type Etat = { vue: 'saisie' | 'main' } | { vue: 'fiche'; fiche: FicheVehicule };

/**
 * Véhicule depuis la carte grise (maquette vehicule-revelation.html, #462) : au premier lancement et
 * dans Réglages › Véhicule › Modèle. Les cases K et D.2 donnent la fiche du modèle ; la plaque (A), le
 * titulaire (C) et le numéro de série (E) ne sont jamais demandés. Le profil s'enregistre dès que la
 * fiche arrive ; le bouton du bas ne fait que passer à la suite.
 */
export function ChoixVehicule({ profil, onChoix, suite, onSuite }: { profil: ProfilVehicule | null; onChoix: (p: ProfilVehicule) => void; suite: string; onSuite: () => void }) {
  const { c } = useTheme();
  const [etat, setEtat] = useState<Etat>(() => (profil?.fiche ? { vue: 'fiche', fiche: profil.fiche } : { vue: profil?.modele === 'saisie' ? 'main' : 'saisie' }));
  const [k, setK] = useState('');
  const [d2, setD2] = useState('');
  const [b, setB] = useState(profil?.annee ? String(profil.annee) : '');
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const appel = useRef<AbortController | null>(null);
  useEffect(() => () => appel.current?.abort(), []);

  const chercher = async () => {
    const kk = lireK(k);
    if (!kk) {
      setErreur('Case K mal recopiée. Elle ressemble à e1*2001/116*0510*25.');
      return;
    }
    appel.current?.abort();
    const ac = new AbortController();
    appel.current = ac;
    setEnCours(true);
    setErreur(null);
    try {
      const fiche = await getVehicule(kk, d2, ac.signal);
      const p = profilDe(fiche, lireAnnee(b));
      if (!p) {
        setErreur('Hauteur absente du registre pour ce modèle. Elle peut se saisir à la main.');
        return;
      }
      onChoix(p);
      setEtat({ vue: 'fiche', fiche });
    } catch (e) {
      if (ac.signal.aborted) return;
      setErreur(
        e instanceof ApiError && e.status === 404
          ? 'Modèle absent du registre. La hauteur peut se saisir à la main.'
          : e instanceof ApiError && e.status === 400
            ? 'Case K mal recopiée. Elle ressemble à e1*2001/116*0510*25.'
            : 'Registre des véhicules injoignable. Réessayer dans un instant.',
      );
    } finally {
      if (!ac.signal.aborted) setEnCours(false);
    }
  };

  if (etat.vue === 'fiche' && profil) {
    return (
      <>
        <ScrollView contentContainerStyle={s.corps}>
          <Revelation fiche={etat.fiche} profil={profil} />
          <Pressable accessibilityRole="button" onPress={() => setEtat({ vue: 'saisie' })} style={s.lien} hitSlop={4}>
            <Text style={[texte.corpsFort, { color: c.action }]}>Modifier la carte grise</Text>
          </Pressable>
        </ScrollView>
        <Bouton label={suite} actif onPress={onSuite} />
      </>
    );
  }

  if (etat.vue === 'main') {
    return <SaisieMain profil={profil} onChoix={onChoix} suite={suite} onSuite={onSuite} onCarteGrise={() => setEtat({ vue: 'saisie' })} />;
  }

  const kValide = lireK(k) !== null;
  return (
    <>
      <ScrollView contentContainerStyle={s.corps} keyboardShouldPersistTaps="handled">
        <Text style={[s.titre, { color: c.texte.principal }]} accessibilityRole="header">
          Carte grise
        </Text>
        <Text style={[texte.corps, { color: c.texte.secondaire, marginBottom: espace[2] }]}>
          Trois cases suffisent pour connaître la hauteur, le Crit’Air et la consommation. La plaque, le titulaire et le numéro de série ne sont jamais demandés.
        </Text>
        {profil && (
          <Text style={[texte.secondaire, { color: c.texte.secondaire, marginBottom: espace[2] }]}>
            Véhicule actuel : {profil.nom}, {formatMetres(profil.hauteur)}
          </Text>
        )}
        <Champ libelle="K, numéro de réception" valeur={k} onChange={setK} exemple="e1*2001/116*0510*25" />
        <Champ libelle="D.2, type, variante, version" valeur={d2} onChange={setD2} exemple="6R ABCHZB FM5FM5DF002E2VR67MM64" />
        <Champ libelle="B, première immatriculation (facultatif)" valeur={b} onChange={setB} exemple="14/03/2016" clavier="numbers-and-punctuation" />
        {erreur && (
          <Text accessibilityLiveRegion="polite" style={[texte.secondaire, { color: c.alerte.base, marginTop: espace[3] }]}>
            {erreur}
          </Text>
        )}
        <Text style={[texte.secondaire, { color: c.texte.secondaire, marginTop: espace[4] }]}>
          Seuls K et D.2 servent à la recherche : ils désignent un modèle, pas une voiture.
        </Text>
        <Pressable accessibilityRole="button" onPress={() => setEtat({ vue: 'main' })} style={s.lien} hitSlop={4}>
          <Text style={[texte.corpsFort, { color: c.action }]}>Saisir la hauteur à la main</Text>
        </Pressable>
      </ScrollView>
      <Bouton label={enCours ? 'Recherche du modèle' : 'Voir la voiture'} actif={kValide && !enCours} onPress={chercher} chargement={enCours} />
    </>
  );
}

/** La fiche du modèle : le nom en grand, quatre chiffres, puis le détail. */
function Revelation({ fiche, profil }: { fiche: FicheVehicule; profil: ProfilVehicule }) {
  const { c } = useTheme();
  const vignette = critairDe(profil);
  const ch = fiche.puissanceKw ? Math.round(fiche.puissanceKw * 1.35962) : null;
  const lignes: [string, string | null][] = [
    ['Longueur', fiche.longueur ? formatMetres(fiche.longueur) : null],
    ['Largeur', fiche.largeur ? formatMetres(fiche.largeur) : null],
    ['Énergie', fiche.energie ? ENERGIE[fiche.energie] : null],
    ['Cylindrée', fiche.cylindree ? `${fiche.cylindree} cm³` : null],
    ['Norme', fiche.euro ? `Euro ${fiche.euro}` : null],
    ['CO2', fiche.co2 ? `${fiche.co2} g/km` : null],
    ['Poids à vide', fiche.masseVide ? `${fiche.masseVide.toLocaleString('fr-FR')} kg` : null],
    ['Places', fiche.places ? String(fiche.places) : null],
  ];
  return (
    <View style={{ marginTop: espace[4] }}>
      <Text style={[texte.secondaire, { color: c.texte.secondaire, textAlign: 'center' }]}>{fiche.marque}</Text>
      <Text style={[s.nom, { color: c.texte.principal }]} accessibilityRole="header">
        {fiche.modele}
      </Text>
      {!fiche.exact && (
        <Text style={[texte.secondaire, { color: c.texte.secondaire, textAlign: 'center', marginTop: espace[1] }]}>
          Version non retrouvée : valeurs les plus courantes du modèle, hauteur la plus grande.
        </Text>
      )}
      <View style={s.tuiles}>
        <Tuile valeur={formatMetres(profil.hauteur)} libelle="de haut" />
        {vignette !== null ? (
          <View style={[s.tuile, s.tuileVignette, { backgroundColor: c.fond.attenue }]} accessible accessibilityLabel={libelleCritair(vignette) ?? undefined}>
            <View style={[s.vignette, { backgroundColor: VIGNETTE[vignette]![0] }]}>
              <Text style={[s.vignetteN, { color: VIGNETTE[vignette]![1] }]}>{vignette === 0 ? 'EL' : vignette}</Text>
            </View>
            <Text style={[texte.secondaire, { color: c.texte.secondaire, flex: 1 }]}>{vignette === 0 ? 'Crit’Air verte' : `Crit’Air ${vignette}`}</Text>
          </View>
        ) : (
          <Tuile valeur="À vérifier" libelle="Crit’Air" />
        )}
        {fiche.consommation ? <Tuile valeur={formatConso(fiche.consommation)} libelle="en moyenne" /> : <Tuile valeur={ENERGIE[fiche.energie ?? 'essence']} libelle="énergie" />}
        {ch ? <Tuile valeur={`${ch} ch`} libelle={`${Math.round(fiche.puissanceKw!)} kW`} /> : null}
      </View>
      <View style={[s.fiche, { backgroundColor: c.fond.attenue }]}>
        {lignes
          .filter((l): l is [string, string] => l[1] !== null)
          .map(([t, v]) => (
            <View key={t} style={s.fl}>
              <Text style={[texte.corps, { color: c.texte.secondaire }]}>{t}</Text>
              <Text style={[texte.corpsFort, { color: c.texte.principal }]}>{v}</Text>
            </View>
          ))}
      </View>
      <Text style={[texte.secondaire, { color: c.texte.secondaire, marginTop: espace[3] }]}>D’après le registre néerlandais RDW. Gardé sur ce téléphone.</Text>
    </View>
  );
}

function Tuile({ valeur, libelle }: { valeur: string; libelle: string }) {
  const { c } = useTheme();
  return (
    <View style={[s.tuile, { backgroundColor: c.fond.attenue }]} accessible accessibilityLabel={`${valeur}, ${libelle}`}>
      <Text style={[s.tuileN, { color: c.texte.principal }]} numberOfLines={1} adjustsFontSizeToFit>
        {valeur}
      </Text>
      <Text style={[texte.secondaire, { color: c.texte.secondaire }]}>{libelle}</Text>
    </View>
  );
}

/** Modèle absent du registre : la hauteur et le carburant à la main, comme avant la carte grise. */
function SaisieMain({ profil, onChoix, suite, onSuite, onCarteGrise }: { profil: ProfilVehicule | null; onChoix: (p: ProfilVehicule) => void; suite: string; onSuite: () => void; onCarteGrise: () => void }) {
  const { c } = useTheme();
  const [hauteur, setHauteur] = useState(profil ? profil.hauteur.toFixed(2).replace('.', ',') : '');
  const [carburant, setCarburant] = useState<Carburant>(profil?.carburant ?? 'essence');
  const [b, setB] = useState(profil?.annee ? String(profil.annee) : '');
  const h = Number(hauteur.replace(',', '.'));
  const valide = h >= 1 && h <= 4.5;

  const enregistrer = () => {
    onChoix({ modele: 'saisie', nom: 'Véhicule', annee: lireAnnee(b), hauteur: Math.round(h * 100) / 100, longueur: 0, carburant });
    onSuite();
  };

  return (
    <>
      <ScrollView contentContainerStyle={s.corps} keyboardShouldPersistTaps="handled">
        <Text style={[s.titre, { color: c.texte.principal }]} accessibilityRole="header">
          Hauteur du véhicule
        </Text>
        <Text style={[texte.corps, { color: c.texte.secondaire, marginBottom: espace[2] }]}>Hauteur totale, coffre de toit compris. Elle décide des parkings proposés.</Text>
        <Champ libelle="Hauteur en mètres" valeur={hauteur} onChange={setHauteur} exemple="1,46" clavier="decimal-pad" />
        <Text style={[texte.secondaire, s.groupe, { color: c.texte.secondaire }]}>Carburant</Text>
        <View style={s.pastilles} accessibilityRole="radiogroup" accessibilityLabel="Carburant">
          {(Object.keys(CARBURANT) as Carburant[]).map((k) => {
            const on = k === carburant;
            return (
              <Pressable
                key={k}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                onPress={() => setCarburant(k)}
                style={[s.pastille, { borderColor: on ? c.texte.principal : c.fond.separateur, backgroundColor: on ? c.texte.principal : 'transparent' }]}
              >
                <Text style={[texte.corpsFort, { color: on ? c.texte.inverse : c.texte.principal }]}>{CARBURANT[k]}</Text>
              </Pressable>
            );
          })}
        </View>
        <Champ libelle="B, première immatriculation (facultatif)" valeur={b} onChange={setB} exemple="14/03/2016" clavier="numbers-and-punctuation" />
        <Pressable accessibilityRole="button" onPress={onCarteGrise} style={s.lien} hitSlop={4}>
          <Text style={[texte.corpsFort, { color: c.action }]}>Utiliser la carte grise</Text>
        </Pressable>
      </ScrollView>
      <Bouton label={suite} actif={valide} onPress={enregistrer} />
    </>
  );
}

function Champ({ libelle, valeur, onChange, exemple, clavier = 'default' }: { libelle: string; valeur: string; onChange: (t: string) => void; exemple: string; clavier?: 'default' | 'decimal-pad' | 'numbers-and-punctuation' }) {
  const { c } = useTheme();
  return (
    <View style={{ marginTop: espace[4] }}>
      <Text style={[texte.secondaire, { color: c.texte.secondaire, marginBottom: espace[2] }]}>{libelle}</Text>
      <TextInput
        value={valeur}
        onChangeText={onChange}
        placeholder={exemple}
        placeholderTextColor={c.texte.tertiaire}
        accessibilityLabel={libelle}
        autoCapitalize="characters"
        autoCorrect={false}
        spellCheck={false}
        keyboardType={clavier}
        style={[texte.corps, s.champ, { backgroundColor: c.fond.attenue, color: c.texte.principal }]}
      />
    </View>
  );
}

export function Bouton({ label, actif, onPress, chargement = false }: { label: string; actif: boolean; onPress: () => void; chargement?: boolean }) {
  const { c } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !actif, busy: chargement }}
      disabled={!actif}
      onPress={onPress}
      style={[s.bouton, { backgroundColor: c.action, opacity: actif || chargement ? 1 : 0.4 }]}
    >
      {chargement && <ActivityIndicator color={c.surAction} style={{ marginRight: espace[2] }} />}
      <Text style={[texte.corpsFort, { color: c.surAction }]}>{label}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  corps: { paddingBottom: espace[6] },
  titre: { ...texte.titre, fontSize: 28, lineHeight: 34, marginTop: espace[4], marginBottom: espace[2] },
  nom: { ...texte.titre, fontSize: 32, lineHeight: 38, textAlign: 'center', marginTop: 2 },
  champ: { minHeight: 52, borderRadius: rayon.s, paddingHorizontal: espace[4] },
  groupe: { marginTop: espace[5], marginBottom: espace[2] },
  lien: { minHeight: 44, justifyContent: 'center', marginTop: espace[3], alignSelf: 'flex-start' },
  tuiles: { flexDirection: 'row', flexWrap: 'wrap', gap: espace[2], marginTop: espace[5] },
  tuile: { flexBasis: '48%', flexGrow: 1, minHeight: 92, borderRadius: rayon.l, padding: espace[4], justifyContent: 'space-between' },
  tuileN: { ...texte.titre, fontSize: 26, lineHeight: 32, fontVariant: ['tabular-nums'] },
  tuileVignette: { flexDirection: 'row', alignItems: 'center', gap: espace[3], justifyContent: 'flex-start' },
  vignette: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: '#FFFFFF' },
  vignetteN: { fontSize: 22, fontWeight: '800' },
  fiche: { borderRadius: rayon.m, padding: espace[4], gap: espace[3], marginTop: espace[4] },
  fl: { flexDirection: 'row', justifyContent: 'space-between', gap: espace[3] },
  pastilles: { flexDirection: 'row', flexWrap: 'wrap', gap: espace[2] },
  pastille: { minHeight: 44, paddingHorizontal: espace[4], borderRadius: rayon.pilule, borderWidth: 1, justifyContent: 'center' },
  bouton: { flexDirection: 'row', minHeight: rayon.hauteurBouton, borderRadius: rayon.bouton, alignItems: 'center', justifyContent: 'center', marginTop: espace[3] },
});
