import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { espace, rayon, texte, useTheme } from '@/theme';
import { chercher, critair, formatMetres, MODELES, periode, plusHaute, type Carburant, type Modele, type ProfilVehicule } from '@/utils/vehicules';

const CARBURANT: Record<Carburant, string> = { essence: 'Essence', diesel: 'Diesel', hybride: 'Hybride', electrique: 'Électrique' };

/**
 * Choix du véhicule (maquette premier.html) : au premier lancement et dans Réglages › Ton véhicule.
 * Le profil s'enregistre dès le choix ; le bouton ne fait que passer à la suite.
 */
export function ChoixVehicule({ profil, onChoix, suite, onSuite }: { profil: ProfilVehicule | null; onChoix: (p: ProfilVehicule) => void; suite: string; onSuite: () => void }) {
  const { c } = useTheme();
  const [requete, setRequete] = useState('');
  const [modele, setModele] = useState<Modele | null>(() => MODELES.find((m) => m.id === profil?.modele) ?? null);
  const liste = requete.trim() ? chercher(requete) : MODELES;

  const choisir = (m: Modele, gen = plusHaute(m), carburant = m.carburants[0]!) => {
    setModele(m);
    onChoix({ modele: m.id, nom: m.nom, annee: gen.de, hauteur: gen.hauteur, longueur: gen.longueur, carburant });
  };

  return (
    <>
      <ScrollView contentContainerStyle={s.corps} keyboardShouldPersistTaps="handled">
        <Text style={[s.titre, { color: c.texte.principal }]} accessibilityRole="header">
          Quel est ton véhicule ?
        </Text>
        <Text style={[texte.corps, { color: c.texte.secondaire, marginBottom: espace[5] }]}>
          Pour te proposer les parkings où il passe, et te prévenir avant une zone à faibles émissions.
        </Text>
        <TextInput
          value={requete}
          onChangeText={setRequete}
          placeholder="Modèle, par exemple « Polo »"
          placeholderTextColor={c.texte.tertiaire}
          accessibilityLabel="Chercher un modèle"
          style={[texte.corps, s.champ, { backgroundColor: c.fond.attenue, color: c.texte.principal }]}
        />
        {modele && profil && !requete.trim() ? (
          <Fiche modele={modele} profil={profil} onChoix={(g, carb) => choisir(modele, g, carb)} />
        ) : (
          <View accessibilityRole="radiogroup">
            <Text style={[texte.secondaire, s.groupe, { color: c.texte.secondaire }]}>{requete.trim() ? 'Résultats' : 'Les plus courants'}</Text>
            {liste.map((m) => (
              <Pressable key={m.id} accessibilityRole="radio" accessibilityState={{ checked: false }} onPress={() => choisir(m)} style={[s.ligne, { borderColor: c.fond.separateur }]}>
                <Text style={[texte.corpsFort, { color: c.texte.principal }]}>{m.nom}</Text>
                <Text style={[texte.secondaire, { color: c.texte.secondaire }]}>
                  {[...new Set(m.generations.map((g) => formatMetres(g.hauteur)))].join(' ou ')} · {m.carburants.map((k) => CARBURANT[k].toLowerCase()).join(', ')}
                </Text>
              </Pressable>
            ))}
            {liste.length === 0 && (
              <Text style={[texte.secondaire, { color: c.texte.secondaire, marginTop: espace[3] }]}>{'Modèle introuvable pour l’instant : passe cette étape, Zelo te demandera la hauteur au moment utile.'}</Text>
            )}
          </View>
        )}
      </ScrollView>
      <Bouton label={suite} actif={!!profil} onPress={onSuite} />
    </>
  );
}

/** Ce que le modèle remplit tout seul ; la génération et le carburant se corrigent d'un appui. */
function Fiche({ modele, profil, onChoix }: { modele: Modele; profil: ProfilVehicule; onChoix: (g: Modele['generations'][number], carb: Carburant) => void }) {
  const { c } = useTheme();
  const gen = modele.generations.find((g) => g.de === profil.annee) ?? modele.generations[0]!;
  const vignette = critair(profil.carburant, profil.annee);
  const lignes: [string, string][] = [
    ['Hauteur', formatMetres(profil.hauteur)],
    ['Longueur', formatMetres(profil.longueur)],
    ['Carburant', CARBURANT[profil.carburant]],
    ['Vignette', vignette === null ? 'À vérifier sur la carte grise' : vignette === 0 ? "Crit'Air verte" : `Crit'Air ${vignette}`],
  ];
  return (
    <View style={{ marginTop: espace[5], gap: espace[3] }}>
      <Text style={[texte.corpsFort, { color: c.texte.principal }]}>{modele.nom}</Text>
      {modele.generations.length > 1 && (
        <Pastilles options={modele.generations.map((g) => [periode(g), g === gen, () => onChoix(g, profil.carburant)])} libelle="Année" />
      )}
      {modele.carburants.length > 1 && (
        <Pastilles options={modele.carburants.map((k) => [CARBURANT[k], k === profil.carburant, () => onChoix(gen, k)])} libelle="Carburant" />
      )}
      <View style={[s.fiche, { backgroundColor: c.fond.attenue }]}>
        {lignes.map(([k, v]) => (
          <View key={k} style={s.fl}>
            <Text style={[texte.corps, { color: c.texte.secondaire }]}>{k}</Text>
            <Text style={[texte.corpsFort, { color: c.texte.principal }]}>{v}</Text>
          </View>
        ))}
      </View>
      <Text style={[texte.secondaire, { color: c.texte.secondaire }]}>Coffre de toit, caravane, plaque : dans la fiche du véhicule, quand tu veux.</Text>
    </View>
  );
}

function Pastilles({ options, libelle }: { options: [string, boolean, () => void][]; libelle: string }) {
  const { c } = useTheme();
  return (
    <View style={s.pastilles} accessibilityRole="radiogroup" accessibilityLabel={libelle}>
      {options.map(([t, on, f]) => (
        <Pressable key={t} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={f} style={[s.pastille, { borderColor: on ? c.texte.principal : c.fond.separateur, backgroundColor: on ? c.texte.principal : 'transparent' }]}>
          <Text style={[texte.corpsFort, { color: on ? c.texte.inverse : c.texte.principal }]}>{t}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export function Bouton({ label, actif, onPress }: { label: string; actif: boolean; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !actif }}
      disabled={!actif}
      onPress={onPress}
      style={[s.bouton, { backgroundColor: c.action, opacity: actif ? 1 : 0.4 }]}
    >
      <Text style={[texte.corpsFort, { color: '#FFFFFF' }]}>{label}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  corps: { paddingBottom: espace[6] },
  titre: { ...texte.titre, fontSize: 28, lineHeight: 34, marginTop: espace[4], marginBottom: espace[2] },
  champ: { minHeight: 52, borderRadius: 26, paddingHorizontal: espace[4] },
  groupe: { marginTop: espace[5], marginBottom: espace[1] },
  ligne: { minHeight: 60, justifyContent: 'center', paddingVertical: espace[2], borderBottomWidth: StyleSheet.hairlineWidth, gap: 2 },
  fiche: { borderRadius: rayon.m, padding: espace[4], gap: espace[3] },
  fl: { flexDirection: 'row', justifyContent: 'space-between', gap: espace[3] },
  pastilles: { flexDirection: 'row', flexWrap: 'wrap', gap: espace[2] },
  pastille: { minHeight: 44, paddingHorizontal: espace[4], borderRadius: rayon.pilule, borderWidth: 1, justifyContent: 'center' },
  bouton: { minHeight: rayon.hauteurBouton, borderRadius: rayon.bouton, alignItems: 'center', justifyContent: 'center', marginTop: espace[3] },
});
