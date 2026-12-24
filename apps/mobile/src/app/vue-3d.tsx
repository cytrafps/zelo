import { useKeepAwake } from 'expo-keep-awake';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Glass } from '@/components/glass';
import { espace, rayon, texte, useTheme } from '@/theme';

import { arreter, demanderPermission, demarrer, onErreur, visionDisponible, VueRoute3D } from '../../modules/zelo-vision';

type Etat = 'demarrage' | 'actif' | 'refus' | 'erreur';

/**
 * Vue route 3D (maquette docs/maquettes/mode-camera.html) : ce que voit la caméra, dessiné autour de la voiture.
 * La vidéo n'est jamais affichée (article R412-6-2 du code de la route) et aucune image ne sort du téléphone.
 */
export default function Vue3DScreen() {
  useKeepAwake();
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const [etat, setEtat] = useState<Etat>('demarrage');
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!visionDisponible) return;
    let fini = false;
    const echec = (m: string) => { if (!fini) { setEtat('erreur'); setMessage(m); } };
    const abonnement = onErreur((e) => echec(e.message));
    (async () => {
      if (!(await demanderPermission())) { if (!fini) setEtat('refus'); return; }
      await demarrer();
      if (!fini) setEtat('actif');
    })().catch((e: unknown) => echec(e instanceof Error ? e.message : String(e)));
    return () => { fini = true; abonnement?.remove(); arreter(); };
  }, []);

  const quitter = () => (router.canGoBack() ? router.back() : router.replace('/'));

  if (!VueRoute3D) {
    return (
      <View style={[styles.centre, { backgroundColor: c.fond.sol, padding: espace[6] }]}>
        <Text style={[texte.corps, { color: c.texte.principal, textAlign: 'center' }]}>
          {"La vue 3D nécessite Android et une version de développement de l’application."}
        </Text>
      </View>
    );
  }

  const statut = {
    demarrage: 'Démarrage de la caméra',
    actif: "Caméra, aucune image envoyée",
    refus: 'Caméra refusée, à autoriser dans les réglages',
    erreur: message,
  }[etat];

  return (
    <View style={styles.plein}>
      <VueRoute3D style={StyleSheet.absoluteFill} />
      <Glass style={[styles.statut, { top: insets.top + espace[3] }]} accessibilityRole="text" accessibilityLiveRegion="polite">
        <View style={[styles.point, { backgroundColor: etat === 'actif' ? c.recharge.base : c.texte.tertiaire }]} />
        <Text style={[texte.petit, { color: c.texte.secondaire }]} numberOfLines={2}>{statut}</Text>
      </Glass>
      <Pressable
        onPress={quitter}
        accessibilityRole="button"
        style={[styles.arreter, { bottom: insets.bottom + espace[6], backgroundColor: c.texte.principal }]}>
        <Text style={[texte.corpsFort, { color: c.texte.inverse }]}>Arrêter</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  plein: { flex: 1, backgroundColor: '#ECEAE6' },
  centre: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  statut: {
    position: 'absolute', right: espace[3], maxWidth: 280, minHeight: 36, borderRadius: rayon.pilule,
    paddingHorizontal: espace[3], flexDirection: 'row', alignItems: 'center', gap: espace[2],
  },
  point: { width: 8, height: 8, borderRadius: 4 },
  arreter: {
    position: 'absolute', alignSelf: 'center', height: rayon.hauteurBouton, borderRadius: rayon.bouton,
    paddingHorizontal: espace[8], alignItems: 'center', justifyContent: 'center',
  },
});
