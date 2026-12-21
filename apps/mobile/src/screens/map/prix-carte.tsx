// Les prix sur la carte (maquette prix-carte.html V3, #346, #367) : le carburant et « Au litre / Le plein »
// en haut de la carte, le choix du carburant, et « Pour ton plein » dans la feuille d'accueil.
import { BottomSheet, Column, Host, RNHostView, Text } from '@expo/ui';
import { SymbolView } from 'expo-symbols';
import { Pressable, Text as RNText, StyleSheet, View } from 'react-native';

import type { FuelStation } from '@/api/zelo';
import { Glass } from '@/components/glass';
import { espace, rayon, texte, useTheme, type Couleurs } from '@/theme';
import { FUELS, fuelLabel, type Fuel } from '@/utils/cost';
import { ageJours, datePrix } from '@/utils/detour';
import { formatPrice } from '@/utils/format';
import { formatDistance } from '@/utils/geo';
import { fermee, type Ligne, type Mode } from '@/utils/prix-carte';

const euros = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** En haut à gauche de la carte, à côté des catégories : le carburant, au litre ou le plein. */
export function PrixPills(props: { fuel: Fuel; mode: Mode; c: Couleurs; top: number; onFuel: () => void; onMode: (m: Mode) => void }) {
  const { fuel, mode, c, top, onFuel, onMode } = props;
  const pill = (label: string, on: boolean, onPress: () => void, a11y: object) => (
    <Pressable key={label} onPress={onPress} {...a11y}>
      <Glass style={[styles.pill, on && { backgroundColor: c.texte.principal }]}>
        <RNText style={[texte.corpsFort, { color: on ? c.fond.surface : c.texte.principal }]}>{label}</RNText>
      </Glass>
    </Pressable>
  );
  return (
    <View style={[styles.pills, { top }]} pointerEvents="box-none">
      <Pressable onPress={onFuel} accessibilityRole="button" accessibilityLabel={`Carburant : ${fuelLabel(fuel)}. Changer`}>
        <Glass style={styles.pill}>
          <RNText style={[texte.corpsFort, { color: c.texte.principal }]}>{fuelLabel(fuel)}</RNText>
          <SymbolView name={{ ios: 'chevron.down', android: 'expand_more' }} tintColor={c.texte.secondaire} size={14} />
        </Glass>
      </Pressable>
      <View style={styles.seg} accessibilityRole="radiogroup">
        {(['litre', 'plein'] as const).map((m) =>
          pill(m === 'litre' ? 'Au litre' : 'Le plein', mode === m, () => onMode(m), {
            accessibilityRole: 'radio',
            accessibilityState: { selected: mode === m },
          }),
        )}
      </View>
    </View>
  );
}

/** Choix du carburant de la carte : celui de Ton véhicule, sauf si on change ici. */
export function CarburantSheet(props: { isPresented: boolean; fuel: Fuel; onChoose: (f: Fuel) => void; onDismiss: () => void }) {
  const { isPresented, fuel, onChoose, onDismiss } = props;
  const { c, dark } = useTheme();
  return (
    <Host matchContents colorScheme={dark ? 'dark' : 'light'} seedColor={c.action}>
      <BottomSheet isPresented={isPresented} onDismiss={onDismiss} snapPoints={['half']}>
        <Column spacing={4} style={{ paddingHorizontal: 20, paddingTop: 20, paddingBottom: 4 }}>
          <Text textStyle={{ ...texte.titre, color: c.texte.principal }}>Carburant</Text>
          <Text textStyle={{ ...texte.secondaire, color: c.texte.secondaire }}>Celui de ton véhicule, sauf si tu changes ici.</Text>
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
      </BottomSheet>
    </Host>
  );
}

/**
 * « Pour ton plein » dans la feuille d'accueil : les 3 stations où le plein, détour compris, coûte
 * le moins, face à la plus proche. Un appui ouvre la fiche de la station.
 */
export function PourTonPlein(props: { lignes: Ligne<FuelStation>[]; fuel: Fuel; plein: number; now: number; c: Couleurs; onOpen: (s: FuelStation) => void }) {
  const { lignes, fuel, plein, now, c, onOpen } = props;
  if (lignes.length === 0) return null;
  // La nuit : un automate 24/24 le dit, puisque d'autres sont fermées.
  const nuit = lignes.some((l) => l.ferme);
  return (
    <View style={styles.section}>
      <RNText style={[texte.corpsFort, { color: c.texte.principal }]}>Pour ton plein</RNText>
      <RNText style={[texte.secondaire, { color: c.texte.secondaire }]}>{`${plein} L de ${fuelLabel(fuel)}, détour compris, face à la plus proche`}</RNText>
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
                : `à ${formatDistance(l.metres)}${nuit && l.s.automate ? ' · automate 24/24' : ''}${l.ancien ? ` · prix d’il y a ${ageJours(datePrix(l.s, fuel), now)} jours` : ''}`}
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
  // À gauche des catégories (48 pt + marges, en haut à droite).
  pills: { position: 'absolute', left: espace[4], right: espace[4] + 56 + espace[2], flexDirection: 'row', flexWrap: 'wrap', gap: espace[2] },
  seg: { flexDirection: 'row', gap: espace[1] },
  pill: { minHeight: 44, paddingHorizontal: 14, borderRadius: rayon.pilule, flexDirection: 'row', alignItems: 'center', gap: espace[1] + 2 },
  choix: { paddingHorizontal: espace[3], paddingBottom: espace[5] },
  opt: { minHeight: 52, borderRadius: rayon.m, paddingHorizontal: espace[4], flexDirection: 'row', alignItems: 'center' },
  section: { marginBottom: espace[3] },
  ligne: { flexDirection: 'row', alignItems: 'center', gap: espace[3], paddingVertical: espace[3], borderTopWidth: StyleSheet.hairlineWidth },
  droite: { alignItems: 'flex-end' },
  chiffres: { fontVariant: ['tabular-nums'] },
  gras: { fontWeight: '600' },
  flex: { flex: 1 },
});
