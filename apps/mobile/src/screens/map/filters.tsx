import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Glass } from '@/components/glass';
import { espace, police, rayon, texte, type Couleurs } from '@/theme';

import { CATEGORY_ICON, type Category } from './pins';

const ORDER: { key: Category; label: string }[] = [
  { key: 'carburant', label: 'Carburant' },
  { key: 'stationnement', label: 'Parkings' },
  { key: 'recharge', label: 'Bornes' },
];

type Props = {
  /** Ce que la carte montre ; null : rien, comme à l'ouverture de l'app. */
  value: Category | null;
  onChange: (c: Category | null) => void;
  /** Carburant affiché, écrit sur la pastille quand elle est allumée. */
  fuel: string;
  c: Couleurs;
  top: number;
};

/** Trois pastilles en haut de la carte (maquette epure.html) : un appui allume, un second éteint. */
export function Filters({ value, onChange, fuel, c, top }: Props) {
  return (
    <View style={[styles.row, { top }]} pointerEvents="box-none">
      {ORDER.map(({ key, label }) => {
        const on = key === value;
        const ink = on ? c.fond.surface : c.texte.principal;
        return (
          <Pressable
            key={key}
            onPress={() => onChange(on ? null : key)}
            accessibilityRole="switch"
            accessibilityState={{ checked: on }}
            accessibilityLabel={on && key === 'carburant' ? `Carburant, ${fuel}` : label}
            style={styles.flex}
          >
            <Glass style={[styles.pill, on && { backgroundColor: c.texte.principal }]}>
              {key === 'stationnement' ? (
                <Text style={[styles.letter, { color: ink }]}>P</Text>
              ) : (
                <SymbolView name={CATEGORY_ICON[key]} tintColor={ink} size={18} />
              )}
              <Text numberOfLines={1} style={[texte.corpsFort, styles.label, { color: ink }]}>
                {on && key === 'carburant' ? fuel : label}
              </Text>
            </Glass>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { position: 'absolute', left: espace[4], right: espace[4], flexDirection: 'row', gap: espace[2] },
  flex: { flexGrow: 1, flexShrink: 1 },
  pill: { minHeight: 44, paddingHorizontal: espace[3], borderRadius: rayon.pilule, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: espace[1] + 2 },
  label: { flexShrink: 1 },
  letter: { fontFamily: police, fontSize: 18, fontWeight: '700' },
});
