import { Camera, Map } from '@maplibre/maplibre-react-native';
import { router, Stack } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CLE_ATTENTE, mettreAJour, supprimer, telecharger, useCartes, type Attente, type Carte, type Zone } from '@/hooks/use-cartes';
import { useReseau } from '@/hooks/use-reseau';
import { useStored } from '@/hooks/use-stored';
import { mapStyle } from '@/screens/map/map-style';
import { espace, texte, useTheme, type Couleurs } from '@/theme';
import { zoomPour } from '@/utils/hors-ligne';

const jour = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long' });
const HAUTEUR_VUE = 196;

/** Réglages › Carte hors ligne (maquette hors-ligne.html V2) : les zones gardées, leur taille et leur date. */
export default function HorsLigne() {
  const { c } = useTheme();
  const bas = useSafeAreaInsets().bottom;
  const cartes = useCartes();
  const reseau = useReseau();
  const [attente, setAttente] = useStored<Attente | null>(CLE_ATTENTE, null);
  // Une mise à jour s'affiche dans la carte qu'elle remplace.
  const vues = cartes.filter((x) => !cartes.some((y) => y.id === x.remplace));
  /** Plus rien à montrer : l'écran suivant serait vide. */
  const retirer = (carte: Carte) => {
    void supprimer(carte.id);
    if (vues.length === 1 && !attente) router.back();
  };
  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: 'Carte hors ligne', headerBackTitle: 'Réglages' }} />
      <ScrollView style={{ flex: 1, backgroundColor: c.fond.sol }} contentContainerStyle={{ padding: espace[4], gap: espace[3], paddingBottom: bas + espace[6] }}>
        {vues.map((x) => (
          <Gardee key={x.id} carte={x} maj={cartes.find((y) => y.remplace === x.id)} horsLigne={reseau.horsLigne} c={c} onSupprimer={() => retirer(x)} />
        ))}
        {attente && (
          <Cadre
            zone={attente}
            c={c}
            etat={`En attente du Wi-Fi, environ ${attente.mo}\u00a0Mo`}
            actions={[
              {
                nom: 'Télécharger maintenant',
                // La demande n'est retirée qu'une fois le téléchargement parti.
                onPress: () => void telecharger(attente).then(() => setAttente(null), () => {}),
              },
              {
                nom: 'Annuler',
                onPress: () => {
                  setAttente(null);
                  if (vues.length === 0) router.back();
                },
              },
            ]}
          />
        )}
        <Pressable
          onPress={() => router.push('/reglages/hors-ligne-zone')}
          accessibilityRole="button"
          style={({ pressed }) => [styles.ajout, { backgroundColor: c.fond.surface, opacity: pressed ? 0.7 : 1 }]}
        >
          <SymbolView name={{ ios: 'plus', android: 'add' }} tintColor={c.action} size={24} />
          <Text style={[texte.corps, { color: c.texte.principal }]}>Ajouter une zone</Text>
        </Pressable>
        <Text style={[texte.secondaire, styles.pied, { color: c.texte.secondaire }]}>
          Sans réseau, la carte, le trajet en cours et la voiture garée restent disponibles. La recherche, les prix et les bornes demandent le réseau.
        </Text>
      </ScrollView>
    </>
  );
}

type Action = { nom: string; onPress: () => void };

function Gardee({ carte, maj, horsLigne, c, onSupprimer }: { carte: Carte; maj?: Carte; horsLigne: boolean; c: Couleurs; onSupprimer: () => void }) {
  const [message, setMessage] = useState<string | null>(null);
  const encours = maj ?? (carte.prete ? null : carte);
  if (encours) {
    const etat = horsLigne
      ? `En pause à ${encours.pourcent}\u00a0%, reprise au retour du réseau`
      : encours.echec
        ? `Le serveur de cartes ne répond pas, ${encours.pourcent}\u00a0%`
        : `${maj ? 'Mise à jour' : 'Téléchargement'}, ${encours.pourcent}\u00a0%`;
    return <Cadre zone={carte} c={c} pourcent={encours.pourcent} pause={horsLigne || encours.echec} etat={etat} actions={[{ nom: 'Annuler', onPress: maj ? () => void supprimer(maj.id) : onSupprimer }]} />;
  }
  const actualiser = () => {
    setMessage('Vérification…');
    mettreAJour(carte).then(
      (neuve) => setMessage(neuve ? null : 'Carte déjà à jour'),
      () => setMessage('Mise à jour impossible pour le moment'),
    );
  };
  const confirmer = () =>
    Alert.alert(`Supprimer la carte de ${carte.nom} ?`, 'Sans réseau, elle ne pourra pas être téléchargée à nouveau.', [
      { text: 'Annuler', style: 'cancel' },
      { text: 'Supprimer', style: 'destructive', onPress: onSupprimer },
    ]);
  return (
    <Cadre
      zone={carte}
      version={carte.version}
      c={c}
      etat={message ?? `${Math.max(1, Math.round(carte.octets / 1e6))}\u00a0Mo, téléchargée le ${jour.format(carte.le)}`}
      actions={[...(horsLigne ? [] : [{ nom: 'Mettre à jour', onPress: actualiser }]), { nom: 'Supprimer', onPress: confirmer }]}
    />
  );
}

/** Une zone : sa vraie carte, son nom, où elle en est, et ce qu'on peut en faire. */
function Cadre({ zone, version, etat, pourcent, pause, actions, c }: { zone: Zone; version?: string; etat: string; pourcent?: number; pause?: boolean; actions: Action[]; c: Couleurs }) {
  const { dark } = useTheme();
  const style = useMemo(() => mapStyle(dark, version ?? null), [dark, version]);
  return (
    <View style={[styles.carte, { backgroundColor: c.fond.surface }]}>
      <View pointerEvents="none" style={styles.vue} importantForAccessibility="no-hide-descendants">
        <Map
          style={{ flex: 1 }}
          androidView="texture"
          mapStyle={style}
          logo={false}
          compass={false}
          attribution={false}
        >
          <Camera initialViewState={{ center: [zone.centre.lon, zone.centre.lat], zoom: zoomPour(zone.cote, zone.centre.lat, HAUTEUR_VUE) }} />
        </Map>
      </View>
      <View style={styles.info} accessible accessibilityLiveRegion="polite">
        <Text style={[texte.titre, { color: c.texte.principal }]}>{zone.nom}</Text>
        {pourcent !== undefined && (
          <View style={[styles.jauge, { backgroundColor: c.fond.separateur }]} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: pourcent }}>
            <View style={[styles.fait, { width: `${pourcent}%`, backgroundColor: pause ? c.texte.secondaire : c.action }]} />
          </View>
        )}
        <Text style={[texte.corps, { color: c.texte.secondaire }]}>{etat}</Text>
      </View>
      <View style={styles.actions}>
        {actions.map((a) => (
          <Pressable key={a.nom} onPress={a.onPress} accessibilityRole="button" accessibilityLabel={`${a.nom}, ${zone.nom}`} style={({ pressed }) => [styles.action, { opacity: pressed ? 0.6 : 1 }]}>
            <Text style={[texte.corpsFort, { color: c.action }]}>{a.nom}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  carte: { borderRadius: 24, overflow: 'hidden' },
  vue: { height: HAUTEUR_VUE },
  info: { paddingHorizontal: espace[5], paddingTop: espace[4] },
  jauge: { height: 6, borderRadius: 3, marginTop: espace[3], marginBottom: espace[2], overflow: 'hidden' },
  fait: { height: '100%', borderRadius: 3 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: espace[2], paddingBottom: espace[2] },
  action: { minHeight: 48, paddingHorizontal: espace[3], justifyContent: 'center' },
  ajout: { flexDirection: 'row', alignItems: 'center', gap: espace[3], minHeight: 60, borderRadius: 24, paddingHorizontal: espace[5] },
  pied: { paddingHorizontal: espace[5], paddingTop: espace[1] },
});
