import { Storage } from 'expo-sqlite/kv-store';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useGeocode } from '@/hooks/use-geocode';
import { useStored } from '@/hooks/use-stored';
import { espace, rayon, texte, useTheme } from '@/theme';
import { CLE_LIEUX, type Lieu } from '@/utils/lieux';
import { chercher, CLE_PREMIER, CLE_PROFIL, critair, formatMetres, MODELES, periode, type Carburant, type Modele, type ProfilVehicule } from '@/utils/vehicules';

const REIMS = { lat: 49.2583, lon: 4.0317 };
const CARBURANT: Record<Carburant, string> = { essence: 'Essence', diesel: 'Diesel', hybride: 'Hybride', electrique: 'Électrique' };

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
        <Vehicule profil={profil} onChoix={setProfil} onSuite={() => setEtape(2)} />
      ) : (
        <Lieux onFin={finir} />
      )}
    </View>
  );
}

function Vehicule({ profil, onChoix, onSuite }: { profil: ProfilVehicule | null; onChoix: (p: ProfilVehicule) => void; onSuite: () => void }) {
  const { c } = useTheme();
  const [requete, setRequete] = useState('');
  const [modele, setModele] = useState<Modele | null>(() => MODELES.find((m) => m.id === profil?.modele) ?? null);
  const liste = requete.trim() ? chercher(requete) : MODELES;

  const choisir = (m: Modele, gen = m.generations[m.generations.length - 1]!, carburant = m.carburants[0]!) => {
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
        {modele && profil ? (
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
      <Bouton label="Continuer" actif={!!profil} onPress={onSuite} />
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

function Bouton({ label, actif, onPress }: { label: string; actif: boolean; onPress: () => void }) {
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
  ecran: { flex: 1, paddingHorizontal: espace[6] },
  tete: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 44 },
  passer: { minHeight: 44, justifyContent: 'center', paddingHorizontal: espace[1] },
  corps: { paddingBottom: espace[6] },
  titre: { ...texte.titre, fontSize: 28, lineHeight: 34, marginTop: espace[4], marginBottom: espace[2] },
  champ: { minHeight: 52, borderRadius: 26, paddingHorizontal: espace[4] },
  groupe: { marginTop: espace[5], marginBottom: espace[1] },
  ligne: { minHeight: 60, justifyContent: 'center', paddingVertical: espace[2], borderBottomWidth: StyleSheet.hairlineWidth, gap: 2 },
  resultat: { minHeight: 48, justifyContent: 'center', paddingVertical: espace[1] },
  fiche: { borderRadius: rayon.m, padding: espace[4], gap: espace[3] },
  fl: { flexDirection: 'row', justifyContent: 'space-between', gap: espace[3] },
  pastilles: { flexDirection: 'row', flexWrap: 'wrap', gap: espace[2] },
  pastille: { minHeight: 44, paddingHorizontal: espace[4], borderRadius: rayon.pilule, borderWidth: 1, justifyContent: 'center' },
  bouton: { minHeight: rayon.hauteurBouton, borderRadius: rayon.bouton, alignItems: 'center', justifyContent: 'center', marginTop: espace[3] },
});
