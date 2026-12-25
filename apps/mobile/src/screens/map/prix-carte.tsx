// Les prix sur la carte (maquettes prix-carte.html V3 et epure.html, #346, #367) : la liste des stations les
// moins chères dans la feuille d'accueil, et le choix du carburant.
import { BottomSheet, Column, Host, RNHostView, Text } from '@expo/ui';
import { SymbolView } from 'expo-symbols';
import { Pressable, Text as RNText, StyleSheet, View } from 'react-native';

import type { FuelStation } from '@/api/zelo';
import { espace, rayon, texte, useTheme, type Couleurs } from '@/theme';
import { FUELS, fuelLabel, type Fuel } from '@/utils/cost';
import { ageJours, datePrix } from '@/utils/detour';
import { formatPrice } from '@/utils/format';
import { formatDistance } from '@/utils/geo';
import { fermee, type Ligne, type Mode } from '@/utils/prix-carte';

const euros = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** « Changer » : le carburant de la carte (celui de Ton véhicule, sauf si on change ici), et le prix au litre ou du plein. */
export function CarburantSheet(props: { isPresented: boolean; fuel: Fuel; mode: Mode; onChoose: (f: Fuel) => void; onMode: (m: Mode) => void; onDismiss: () => void }) {
  const { isPresented, fuel, mode, onChoose, onMode, onDismiss } = props;
  const { c, dark } = useTheme();
  return (
    <Host matchContents colorScheme={dark ? 'dark' : 'light'} seedColor={c.action}>
      <BottomSheet isPresented={isPresented} onDismiss={onDismiss}>
        <Column spacing={4} style={{ paddingHorizontal: 20, paddingTop: 20, paddingBottom: 4 }}>
          <Text textStyle={{ ...texte.titre, color: c.texte.principal }}>Carburant</Text>
          <Text textStyle={{ ...texte.secondaire, color: c.texte.secondaire }}>Par défaut, celui du véhicule enregistré.</Text>
        </Column>
        <RNHostView matchContents={{ vertical: true }} style={{ width: '100%' }}>
          <View style={styles.choix} accessibilityRole="radiogroup">
            {FUELS.map((f) => {
              const on = f.fuel === fuel;
              return (
                <Pressable
                  key={f.fuel}
                  onPress={() => onChoose(f.fuel)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  style={({ pressed }) => [styles.opt, (on || pressed) && { backgroundColor: c.fond.attenue }]}
                >
                  <RNText style={[texte.corps, styles.flex, { color: c.texte.principal }]}>{f.label}</RNText>
                  {on && <SymbolView name={{ ios: 'checkmark', android: 'check' }} tintColor={c.texte.principal} size={18} />}
                </Pressable>
              );
            })}
          </View>
        </RNHostView>
        <RNHostView matchContents={{ vertical: true }} style={{ width: '100%' }}>
          <View style={styles.choix} accessibilityRole="radiogroup">
            <RNText style={[texte.corpsFort, styles.sous, { color: c.texte.principal }]}>Prix sur la carte</RNText>
            <View style={styles.seg}>
              {(['litre', 'plein'] as const).map((m) => (
                <Pressable
                  key={m}
                  onPress={() => onMode(m)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: m === mode }}
                  style={[styles.mode, { backgroundColor: m === mode ? c.texte.principal : c.fond.attenue }]}
                >
                  <RNText style={[texte.corpsFort, { color: m === mode ? c.fond.surface : c.texte.principal }]}>{m === 'litre' ? 'Au litre' : 'Le plein'}</RNText>
                </Pressable>
              ))}
            </View>
          </View>
        </RNHostView>
      </BottomSheet>
    </Host>
  );
}

/**
 * Dans la feuille d'accueil, quand « Carburant » est allumé : les 3 stations où le plein, détour compris, coûte
 * le moins, face à la plus proche. Un appui ouvre la fiche de la station.
 */
export function PourTonPlein(props: { lignes: Ligne<FuelStation>[]; fuel: Fuel; now: number; c: Couleurs; onChanger: () => void; onOpen: (s: FuelStation) => void }) {
  const { lignes, fuel, now, c, onChanger, onOpen } = props;
  // La nuit : une station à carte 24 h/24 le dit, puisque d'autres sont fermées.
  const nuit = lignes.some((l) => l.ferme);
  return (
    <View style={styles.section}>
      <View style={styles.entete}>
        <View style={styles.flex}>
          <RNText style={[texte.corpsFort, { color: c.texte.principal }]}>Les moins chers à proximité</RNText>
          <RNText style={[texte.secondaire, { color: c.texte.secondaire }]}>
            {lignes.length ? `${fuelLabel(fuel)}, détour compris` : `Aucune station ne propose du ${fuelLabel(fuel)} ici`}
          </RNText>
        </View>
        <Pressable onPress={onChanger} accessibilityRole="button" accessibilityLabel="Changer de carburant" style={styles.changer}>
          <RNText style={[texte.corpsFort, { color: c.action }]}>Changer</RNText>
        </Pressable>
      </View>
      {lignes.map((l) => (
        <Pressable
          key={l.s.id}
          onPress={() => onOpen(l.s)}
          accessibilityRole="button"
          style={({ pressed }) => [styles.ligne, { borderTopColor: c.fond.separateur }, pressed && { backgroundColor: c.fond.attenue }]}
        >
          <View style={styles.flex}>
            <RNText numberOfLines={1} style={[texte.corpsFort, { color: c.texte.principal }]}>
              {l.s.address || 'Station-service'}
            </RNText>
            <RNText numberOfLines={1} style={[texte.secondaire, { color: c.texte.secondaire }]}>
              {l.ferme
                ? fermee(l.s.opensAt, now)
                : `à ${formatDistance(l.metres)}${nuit && l.s.automate ? ', carte bancaire 24\u00a0h/24' : ''}${l.ancien ? `, prix relevés il y a ${ageJours(datePrix(l.s, fuel), now)} jours` : ''}`}
            </RNText>
          </View>
          <View style={styles.droite}>
            <RNText style={[texte.corpsFort, styles.chiffres, { color: l.ancien || l.ferme ? c.texte.secondaire : c.texte.principal }]}>{formatPrice(l.prix)}</RNText>
            {l.gain !== null && (
              <RNText style={[texte.secondaire, styles.chiffres, { color: l.gain > 0 ? c.moinsCher.base : c.texte.secondaire }, l.gain > 0 && styles.gras]}>
                {l.gain > 0 ? `${euros.format(l.gain)} € de moins` : 'La plus proche'}
              </RNText>
            )}
          </View>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  seg: { flexDirection: 'row', gap: espace[2] },
  mode: { flex: 1, minHeight: 48, borderRadius: rayon.pilule, alignItems: 'center', justifyContent: 'center' },
  sous: { paddingHorizontal: espace[4], paddingBottom: espace[2] },
  entete: { flexDirection: 'row', alignItems: 'center', gap: espace[3], paddingBottom: espace[2] },
  changer: { minHeight: 44, justifyContent: 'center' },
  choix: { paddingHorizontal: espace[3], paddingBottom: espace[5] },
  opt: { minHeight: 52, borderRadius: rayon.m, paddingHorizontal: espace[4], flexDirection: 'row', alignItems: 'center' },
  section: { marginBottom: espace[3] },
  ligne: { flexDirection: 'row', alignItems: 'center', gap: espace[3], paddingVertical: espace[3], borderTopWidth: StyleSheet.hairlineWidth },
  droite: { alignItems: 'flex-end' },
  chiffres: { fontVariant: ['tabular-nums'] },
  gras: { fontWeight: '600' },
  flex: { flex: 1 },
});
