import { BottomSheet, Column, Host, RNHostView, Text } from '@expo/ui';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, Pressable, Text as RNText, View, type ImageSourcePropType } from 'react-native';

import { ApiError, type ReportKind } from '@/api/zelo';
import { REPORT_META, espace, texte, useTheme, type Couleurs } from '@/theme';
import { AUTO_MS, DEFAUT, FICHE, SUB, TOP, UNDO_MS, tileLabel, type Tile } from '@/utils/signaler';

type Props = {
  isPresented: boolean;
  onDismiss: () => void;
  /** Position du signalement : celle de l'utilisateur, sinon le centre de la carte. */
  position: { lat: number; lon: number; source: 'gps' | 'carte' };
  /** Envoie le signalement (ou le met en attente du réseau) ; rejette si l'API le refuse. */
  send: (kind: ReportKind, lat: number, lon: number) => Promise<unknown>;
};

/** Objets 3D de la maquette V4 (Blender, docs/maquettes/signaler/icones3d), 216 px. */
const ICON: Record<ReportKind | 'route', ImageSourcePropType> = {
  accident: require('../../../assets/signaler/accident.webp'),
  bouchon: require('../../../assets/signaler/bouchon.webp'),
  travaux: require('../../../assets/signaler/travaux.webp'),
  zone_danger: require('../../../assets/signaler/zone_danger.webp'),
  danger: require('../../../assets/signaler/danger.webp'),
  objet: require('../../../assets/signaler/objet.webp'),
  vehicule: require('../../../assets/signaler/vehicule.webp'),
  vehicule_bascote: require('../../../assets/signaler/vehicule_bascote.webp'),
  nid: require('../../../assets/signaler/nid.webp'),
  animal: require('../../../assets/signaler/animal.webp'),
  feu: require('../../../assets/signaler/feu.webp'),
  route: require('../../../assets/signaler/route.webp'),
  route_fermee: require('../../../assets/signaler/route_fermee.webp'),
  voie: require('../../../assets/signaler/voie.webp'),
  meteo: require('../../../assets/signaler/meteo.webp'),
  verglas: require('../../../assets/signaler/verglas.webp'),
  inondation: require('../../../assets/signaler/inondation.webp'),
  neige: require('../../../assets/signaler/neige.webp'),
  brouillard: require('../../../assets/signaler/brouillard.webp'),
  place_liberee: require('../../../assets/signaler/place_liberee.webp'),
  borne_hs: require('../../../assets/signaler/borne_hs.webp'),
  borne_bloquee: require('../../../assets/signaler/borne_bloquee.webp'),
  station_sec: require('../../../assets/signaler/station_sec.webp'),
  obstacle: require('../../../assets/signaler/danger.webp'),
};

const label = (k: ReportKind) => REPORT_META[k].label;
const sent = (k: ReportKind) => `${label(k)} ${REPORT_META[k].feminin ? 'signalée' : 'signalé'}`;

/**
 * Signaler (maquette V4) : un appui envoie. Danger, Route et Météo ouvrent un second niveau ; sans
 * choix au bout de 4 s, le type général part. L'envoi attend 5 s, le temps d'annuler : rien n'est
 * parti tant que la barre n'est pas vide.
 */
export function ReportSheet({ isPresented, onDismiss, position, send: submit }: Props) {
  const { c, dark } = useTheme();
  const [level, setLevel] = useState<Tile | null>(null);
  const [pending, setPending] = useState<ReportKind | null>(null);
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
    setLevel(null);
    setNotice(null);
    setPending(kind);
    waiting.current = { kind, lat: position.lat, lon: position.lon };
    timer.current = setTimeout(() => void commit(), UNDO_MS);
  };

  const open = (t: Tile) => {
    if (!SUB[t]) return pick(DEFAUT[t]);
    stop();
    setLevel(t);
    timer.current = setTimeout(() => pick(DEFAUT[t]), AUTO_MS);
  };

  const cancel = () => {
    stop();
    waiting.current = null;
    setPending(null);
    setNotice('Signalement annulé');
  };

  const back = () => {
    stop();
    setLevel(null);
  };

  function close() {
    stop();
    setLevel(null);
    setPending(null);
    setNotice(null);
    onDismiss();
  }

  // Fermer pendant le délai d'annulation : le conducteur n'a pas annulé, le signalement part.
  const dismiss = () => (waiting.current ? void commit() : close());

  const where = position.source === 'gps' ? 'À ta position actuelle' : 'Au centre de la carte (position non disponible)';
  const subtitle = notice ?? (level ? `Sans choix, « ${label(DEFAUT[level])} » part dans 4 s` : where);

  return (
    <Host matchContents colorScheme={dark ? 'dark' : 'light'} seedColor={c.action}>
      <BottomSheet isPresented={isPresented} onDismiss={dismiss} snapPoints={['half', 'full']}>
        <Column spacing={4} style={{ paddingHorizontal: 20, paddingTop: 20, paddingBottom: 4 }}>
          <Text textStyle={{ ...texte.titre, color: c.texte.principal }}>{level ? tileLabel(level, label) : 'Signaler'}</Text>
          <Text textStyle={{ ...texte.secondaire, color: notice && notice !== 'Signalement annulé' ? c.alerte.base : c.texte.secondaire }}>
            {subtitle}
          </Text>
        </Column>
        <RNHostView matchContents={{ vertical: true }} style={{ width: '100%' }}>
          <View style={{ paddingHorizontal: espace[3], paddingBottom: espace[5] }}>
            {pending ? (
              <Sending kind={pending} c={c} onCancel={cancel} />
            ) : level ? (
              <>
                <Bar key={level} ms={AUTO_MS} color={REPORT_META[DEFAUT[level]].couleur} c={c} />
                <Grid>
                  {SUB[level]!.map((k) => (
                    <TileButton key={k} icon={ICON[k]} label={label(k)} couleur={REPORT_META[k].couleur} c={c} onPress={() => pick(k)} />
                  ))}
                </Grid>
                <Pressable accessibilityRole="button" onPress={back} style={{ alignSelf: 'center', padding: espace[3] }}>
                  <RNText style={[texte.corpsFort, { color: c.action }]}>Retour</RNText>
                </Pressable>
              </>
            ) : (
              <>
                <Grid>
                  {TOP.map((t) => (
                    <TileButton
                      key={t}
                      icon={ICON[t]}
                      label={tileLabel(t, label)}
                      couleur={REPORT_META[DEFAUT[t]].couleur}
                      c={c}
                      onPress={() => open(t)}
                    />
                  ))}
                </Grid>
                <RNText style={[texte.petit, { color: c.texte.tertiaire, marginTop: espace[3], marginLeft: espace[2] }]}>À l’arrêt</RNText>
                <Grid>
                  {FICHE.map((k) => (
                    <TileButton key={k} icon={ICON[k]} label={label(k)} couleur={REPORT_META[k].couleur} c={c} onPress={() => pick(k)} />
                  ))}
                </Grid>
              </>
            )}
          </View>
        </RNHostView>
      </BottomSheet>
    </Host>
  );
}

function Grid({ children }: { children: React.ReactNode }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{children}</View>;
}

/** Tuile carrée aux coins continus, l'objet 3D sur la couleur de sa catégorie à 18 %. */
function TileButton(p: { icon: ImageSourcePropType; label: string; couleur: string; c: Couleurs; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={p.label}
      onPress={p.onPress}
      style={({ pressed }) => ({ width: '25%', alignItems: 'center', paddingVertical: espace[2], opacity: pressed ? 0.6 : 1 })}
    >
      <View style={{ width: 72, height: 72, borderRadius: 22, borderCurve: 'continuous', backgroundColor: `${p.couleur}2E`, alignItems: 'center', justifyContent: 'center' }}>
        <Image source={p.icon} style={{ width: 60, height: 60 }} />
      </View>
      <RNText numberOfLines={2} style={[texte.petit, { color: p.c.texte.principal, textAlign: 'center', marginTop: 6, paddingHorizontal: 2 }]}>
        {p.label}
      </RNText>
    </Pressable>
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
    <View style={{ height: 4, borderRadius: 2, backgroundColor: c.fond.attenue, overflow: 'hidden', marginHorizontal: espace[2], marginBottom: espace[2] }}>
      <Animated.View style={{ flex: 1, backgroundColor: color, transformOrigin: 'left', transform: [{ scaleX: left }] }} />
    </View>
  );
}

function Sending({ kind, c, onCancel }: { kind: ReportKind; c: Couleurs; onCancel: () => void }) {
  return (
    <View style={{ paddingTop: espace[2] }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: espace[3], paddingHorizontal: espace[2] }}>
        <View style={{ width: 56, height: 56, borderRadius: 17, borderCurve: 'continuous', backgroundColor: `${REPORT_META[kind].couleur}2E`, alignItems: 'center', justifyContent: 'center' }}>
          <Image source={ICON[kind]} style={{ width: 46, height: 46 }} />
        </View>
        <View style={{ flex: 1 }}>
          <RNText style={[texte.corpsFort, { color: c.texte.principal }]}>{sent(kind)}</RNText>
          <RNText style={[texte.secondaire, { color: c.texte.secondaire }]}>Visible pour ceux qui te suivent</RNText>
        </View>
      </View>
      <Pressable accessibilityRole="button" onPress={onCancel} style={{ marginTop: espace[4], marginHorizontal: espace[2], borderRadius: 14, borderCurve: 'continuous', backgroundColor: c.fond.attenue, overflow: 'hidden' }}>
        <Bar key={kind} ms={UNDO_MS} color={c.texte.tertiaire} c={c} />
        <RNText style={[texte.corpsFort, { color: c.texte.principal, textAlign: 'center', paddingVertical: espace[3] }]}>Annuler</RNText>
      </Pressable>
    </View>
  );
}
