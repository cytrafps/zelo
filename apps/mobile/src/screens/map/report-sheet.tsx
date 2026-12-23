import { BottomSheet, Host, RNHostView } from '@expo/ui';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, Pressable, Text as RNText, View } from 'react-native';

import { ApiError, type ReportKind } from '@/api/zelo';
import { REPORT_META, espace, rayon, texte, useTheme, type Couleurs } from '@/theme';
import { CASES, PRECISER, UNDO_MS } from '@/utils/signaler';

import { ICON } from './report-icons';

type Props = {
  isPresented: boolean;
  onDismiss: () => void;
  /** Position du signalement : celle de l'utilisateur, sinon le centre de la carte. */
  position: { lat: number; lon: number; source: 'gps' | 'carte' };
  /** Envoie le signalement (ou le met en attente du réseau) ; rejette si l'API le refuse. */
  send: (kind: ReportKind, lat: number, lon: number) => Promise<unknown>;
};

const label = (k: ReportKind) => REPORT_META[k].label;
const sent = (k: ReportKind) => `${label(k)} ${REPORT_META[k].feminin ? 'signalée' : 'signalé'}`;

/**
 * Signaler (maquette epure.html V2) : huit cases visibles d'un coup, un appui envoie. L'envoi attend
 * 5 s, le temps d'annuler ou de préciser : rien n'est parti tant que la barre n'est pas vide.
 */
export function ReportSheet({ isPresented, onDismiss, position, send: submit }: Props) {
  const { c, dark } = useTheme();
  /** `general` : la case touchée, dont viennent les précisions ; `kind` : ce qui partira. */
  const [pending, setPending] = useState<{ general: ReportKind; kind: ReportKind } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const waiting = useRef<{ kind: ReportKind; lat: number; lon: number } | null>(null);

  const stop = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  useEffect(() => stop, []);

  const commit = async () => {
    const w = waiting.current;
    stop();
    waiting.current = null;
    if (!w) return;
    try {
      await submit(w.kind, w.lat, w.lon);
      close();
    } catch (e) {
      setPending(null);
      setNotice(e instanceof ApiError ? e.message : 'Pas de connexion. Réessaie dans un instant.');
    }
  };

  const pick = (kind: ReportKind) => {
    stop();
    setNotice(null);
    setPending({ general: kind, kind });
    waiting.current = { kind, lat: position.lat, lon: position.lon };
    timer.current = setTimeout(() => void commit(), UNDO_MS);
  };

  /** Préciser garde la position du premier appui et le même délai : l'envoi n'est pas retardé. */
  const preciser = (kind: ReportKind) => {
    if (!waiting.current) return;
    waiting.current = { ...waiting.current, kind };
    setPending((p) => p && { ...p, kind });
  };

  const cancel = () => {
    stop();
    waiting.current = null;
    setPending(null);
    setNotice('Signalement annulé');
  };

  function close() {
    stop();
    setPending(null);
    setNotice(null);
    onDismiss();
  }

  // Fermer pendant le délai d'annulation : le conducteur n'a pas annulé, le signalement part.
  const dismiss = () => (waiting.current ? void commit() : close());

  // La position n'est dite que si elle surprend : sans GPS, c'est le centre de la carte.
  const message = notice ?? (position.source === 'gps' ? null : 'Position indisponible : le centre de la carte sera signalé');

  return (
    <Host matchContents colorScheme={dark ? 'dark' : 'light'} seedColor={c.action}>
      {/* Sans cran : la feuille s'ouvre à la hauteur de son contenu, il n'y a rien à faire glisser. */}
      <BottomSheet isPresented={isPresented} onDismiss={dismiss} contentPadding={0} scrimColor="transparent">
        <RNHostView matchContents={{ vertical: true }} style={{ width: '100%' }}>
          <View style={{ paddingHorizontal: espace[4], paddingBottom: espace[5] }}>
            {message && !pending && (
              <RNText accessibilityLiveRegion="polite" style={[texte.secondaire, { color: notice && notice !== 'Signalement annulé' ? c.alerte.base : c.texte.secondaire, marginBottom: espace[2] }]}>
                {message}
              </RNText>
            )}
            {pending ? (
              <Sending general={pending.general} kind={pending.kind} c={c} onCancel={cancel} onPreciser={preciser} />
            ) : (
              <Grid>
                {CASES.map((k) => (
                  <TileButton key={k} kind={k} c={c} onPress={() => pick(k)} />
                ))}
              </Grid>
            )}
          </View>
        </RNHostView>
      </BottomSheet>
    </Host>
  );
}

function Grid({ children }: { children: React.ReactNode }) {
  // Marges négatives : 8 pt entre les cases, et les bords alignés sur la feuille.
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', margin: -espace[1] }}>{children}</View>;
}

/** Une case : l'objet 3D et son nom, sur 112 pt de haut. */
function TileButton({ kind, on, c, onPress }: { kind: ReportKind; on?: boolean; c: Couleurs; onPress: () => void }) {
  return (
    <View style={{ width: '25%', padding: espace[1] }}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={on === undefined ? undefined : { selected: on }}
        accessibilityLabel={label(kind)}
        onPress={onPress}
        style={({ pressed }) => ({
          minHeight: 112,
          borderRadius: 20,
          borderCurve: 'continuous',
          borderWidth: 2,
          borderColor: on ? c.texte.principal : 'transparent',
          backgroundColor: c.fond.attenue,
          alignItems: 'center',
          paddingTop: espace[2],
          paddingHorizontal: 2,
          paddingBottom: espace[2],
          opacity: pressed ? 0.6 : 1,
        })}
      >
        <Image source={ICON[kind]} style={{ width: 60, height: 60 }} />
        <RNText numberOfLines={2} style={[texte.petit, { color: c.texte.principal, textAlign: 'center' }]}>
          {label(kind)}
        </RNText>
      </Pressable>
    </View>
  );
}

/** Barre qui se vide en `ms` : le temps qui reste avant l'envoi. */
function Bar({ ms, color, c }: { ms: number; color: string; c: Couleurs }) {
  const [left] = useState(() => new Animated.Value(1));
  useEffect(() => {
    const a = Animated.timing(left, { toValue: 0, duration: ms, easing: Easing.linear, useNativeDriver: true });
    a.start();
    return () => a.stop();
  }, [left, ms]);
  return (
    <View style={{ height: 4, borderRadius: 2, backgroundColor: c.fond.attenue, overflow: 'hidden' }}>
      <Animated.View style={{ flex: 1, backgroundColor: color, transformOrigin: 'left', transform: [{ scaleX: left }] }} />
    </View>
  );
}

function Sending(p: { general: ReportKind; kind: ReportKind; c: Couleurs; onCancel: () => void; onPreciser: (k: ReportKind) => void }) {
  const { general, kind, c, onCancel, onPreciser } = p;
  const precisions = PRECISER[general];
  return (
    <View style={{ gap: espace[3] }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: espace[3] }}>
        <Image source={ICON[kind]} style={{ width: 60, height: 60 }} />
        <RNText accessibilityLiveRegion="polite" style={[texte.titre, { flex: 1, color: c.texte.principal }]}>
          {sent(kind)}
        </RNText>
        <Pressable
          accessibilityRole="button"
          onPress={onCancel}
          style={({ pressed }) => ({ minHeight: 56, paddingHorizontal: espace[5], borderRadius: rayon.pilule, backgroundColor: c.fond.attenue, justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}
        >
          <RNText style={[texte.corpsFort, { color: c.texte.principal }]}>Annuler</RNText>
        </Pressable>
      </View>
      <Bar ms={UNDO_MS} color={c.texte.principal} c={c} />
      {precisions && (
        <Grid>
          {precisions.map((k) => (
            <TileButton key={k} kind={k} on={k === kind} c={c} onPress={() => onPreciser(k)} />
          ))}
        </Grid>
      )}
    </View>
  );
}
