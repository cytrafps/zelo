import { BottomSheet, Host, RNHostView } from '@expo/ui';
import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { NomIcone } from '@/components/icone';
import { espace, rayon, texte, useTheme } from '@/theme';
import { NIVEAUX, type Niveau } from '@/utils/voix';

export const ICONE_VOIX: Record<Niveau, NomIcone> = {
  complete: { ios: 'speaker.wave.2.fill', android: 'volume_up' },
  reduite: { ios: 'speaker.wave.1.fill', android: 'volume_down' },
  alertes: { ios: 'megaphone.fill', android: 'campaign' },
  coupee: { ios: 'speaker.slash.fill', android: 'volume_off' },
};

/** Les quatre niveaux de la voix (maquette en-route.html V4) : un choix referme la feuille. */
export function FeuilleVoix({ ouverte, niveau, onChoisir, onFermer }: { ouverte: boolean; niveau: Niveau; onChoisir: (n: Niveau) => void; onFermer: () => void }) {
  const { c, dark } = useTheme();
  return (
    <Host matchContents colorScheme={dark ? 'dark' : 'light'} seedColor={c.action}>
      <BottomSheet isPresented={ouverte} onDismiss={onFermer} contentPadding={0}>
        <RNHostView matchContents={{ vertical: true }} style={{ width: '100%' }}>
          <View style={styles.corps} accessibilityRole="radiogroup">
            <Text accessibilityRole="header" style={[texte.titre, styles.titre, { color: c.texte.principal }]}>
              Voix
            </Text>
            {NIVEAUX.map((n) => {
              const on = n.niveau === niveau;
              return (
                <Pressable
                  key={n.niveau}
                  onPress={() => {
                    onChoisir(n.niveau);
                    onFermer();
                  }}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={`${n.titre}. ${n.sous}`}
                  style={({ pressed }) => [styles.choix, { backgroundColor: on ? c.choisi : pressed ? c.fond.attenue : 'transparent' }]}
                >
                  <SymbolView name={ICONE_VOIX[n.niveau]} tintColor={c.texte.principal} size={24} />
                  <View style={styles.flex}>
                    <Text style={[texte.corpsFort, { color: c.texte.principal }]}>{n.titre}</Text>
                    <Text style={[texte.corps, { color: c.texte.secondaire }]}>{n.sous}</Text>
                  </View>
                  {on && <SymbolView name={{ ios: 'checkmark', android: 'check' }} tintColor={c.action} size={24} />}
                </Pressable>
              );
            })}
          </View>
        </RNHostView>
      </BottomSheet>
    </Host>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  corps: { paddingHorizontal: espace[4], paddingBottom: espace[6] },
  titre: { paddingHorizontal: espace[2], paddingTop: espace[2], paddingBottom: espace[3] },
  choix: { flexDirection: 'row', alignItems: 'center', gap: espace[4], minHeight: 72, paddingHorizontal: espace[4], paddingVertical: espace[3], borderRadius: rayon.l },
});
