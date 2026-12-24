import { SymbolView } from 'expo-symbols';
import { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import type { NomIcone } from '@/components/icone';
import { espace, police, texte, type Couleurs } from '@/theme';
import { etapes } from '@/utils/etapes';
import { formatDistance } from '@/utils/geo';
import { formatDuration, type Route } from '@/utils/route';

import { maneuverIcon } from './maneuver';

/** Les étapes d'un trajet (maquette depart.html) : une ligne par route, avec sa longueur. */
export function EtapesFeuille(props: { c: Couleurs; route: Route; depart: string; arrivee: string; hauteur: number; onFermer: () => void }) {
  const { c, route, depart, arrivee, hauteur, onFermer } = props;
  const l = useMemo(() => etapes(route.steps), [route]);
  return (
    <View style={{ height: hauteur }}>
      <View style={styles.haut}>
        <Text numberOfLines={2} accessibilityRole="header" style={[texte.titre, styles.fill, { color: c.texte.principal }]}>{`${depart} vers ${arrivee}`}</Text>
        <Pressable onPress={onFermer} accessibilityRole="button" accessibilityLabel="Fermer les étapes" style={({ pressed }) => [styles.fermer, { opacity: pressed ? 0.5 : 1 }]}>
          <SymbolView name={{ ios: 'xmark', android: 'close' }} tintColor={c.texte.principal} size={24} />
        </Pressable>
      </View>
      <Text style={[texte.corps, styles.resume, { color: c.texte.secondaire }]}>{`${formatDuration(route.duration)}, ${formatDistance(route.distance)}`}</Text>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: espace[6] }}>
        <Etape c={c} icone={{ ios: 'location.fill', android: 'trip_origin' }} titre={depart} detail={l.depart} />
        {l.etapes.map((e, i) => (
          <Etape key={i} c={c} icone={maneuverIcon(e.type) as NomIcone} titre={e.route} detail={e.detail} fin={formatDistance(e.metres)} />
        ))}
        <Etape c={c} icone={{ ios: 'flag.fill', android: 'flag' }} titre={arrivee} detail={l.arrivee} dernier />
      </ScrollView>
    </View>
  );
}

function Etape({ c, icone, titre, detail, fin, dernier }: { c: Couleurs; icone: NomIcone; titre: string; detail: string; fin?: string; dernier?: boolean }) {
  return (
    <View accessible style={[styles.etape, !dernier && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.fond.separateur }]}>
      <View style={[styles.rond, { backgroundColor: c.fond.attenue }]}>
        <SymbolView name={icone} tintColor={c.texte.principal} size={22} />
      </View>
      <View style={styles.fill}>
        <Text style={[styles.titre, { color: c.texte.principal }]}>{titre}</Text>
        {detail && detail !== titre ? <Text style={[styles.detail, { color: c.texte.secondaire }]}>{detail}</Text> : null}
      </View>
      {fin ? <Text style={[styles.fin, { color: c.texte.principal }]}>{fin}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  haut: { flexDirection: 'row', alignItems: 'center', gap: espace[2] },
  fermer: { width: 48, height: 48, marginRight: -espace[3], alignItems: 'center', justifyContent: 'center' },
  resume: { marginBottom: espace[2] },
  etape: { minHeight: 66, paddingVertical: espace[2], flexDirection: 'row', alignItems: 'center', gap: 14 },
  rond: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  titre: { fontFamily: police, fontSize: 17, lineHeight: 22, fontWeight: '500' },
  detail: { fontFamily: police, fontSize: 14, lineHeight: 19 },
  fin: { fontFamily: police, fontSize: 17, lineHeight: 22, fontWeight: '600' },
});
