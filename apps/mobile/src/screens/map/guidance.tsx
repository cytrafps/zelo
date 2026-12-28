import { useAudioPlayer } from 'expo-audio';
import * as Location from 'expo-location';
import { useKeepAwake } from 'expo-keep-awake';
import { SymbolView } from 'expo-symbols';
import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { Image, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';

import { voteReport, type Report, type ReportKind } from '@/api/zelo';
import { useNow } from '@/hooks/use-now';
import { useRouteDangers } from '@/hooks/use-route-dangers';
import { useStored } from '@/hooks/use-stored';
import { avancer, CONSIGNE, DEBUT, type Annonce, type Etat, type RoadKind } from '@/utils/annonces';
import { stationName } from '@/utils/charge';
import { consigne, enToutesLettres, enUneLigne, sortieTexte, suivante } from '@/utils/consigne';
import { ALERTES, CLE_ALERTES, incidentsOn, nextIncident, roadKindOf, weatherAlert, zoneAlert, zonesOn, type Alertes, type Incident, type WeatherSegment } from '@/utils/dangers';
import { CLE_DEMO, demoPermise, suivante as positionRejouee } from '@/utils/demo';
import { dire, taire } from '@/utils/dire';
import { tripLive } from '@/utils/live';
import { areaFuel, areaName, nextArea } from '@/utils/areas';
import type { TripTarget } from '@/hooks/use-trip';
import { espace, police, rayon, REPORT_META, type Couleurs } from '@/theme';
import { course, distance, formatDistance, keepFix, type Fix, type LatLon, type TimedFix } from '@/utils/geo';
import { nextToll, tollsOn, tollText } from '@/utils/peages';
import { ASK_MS, passedOn, toAsk, type Passed } from '@/utils/toujours-la';
import { CLE_VITESSE, exces, kmh, limiteA, VITESSE, VITESSE_PERIMEE_MS, type ReglagesVitesse } from '@/utils/vitesse';
import {
  arrival,
  cumulative,
  deviation,
  formatClock,
  formatDuration,
  progress,
  segmentBearing,
  voiceDue,
  type Lane,
  type Progress,
  type Route,
} from '@/utils/route';

import { onNavigationFix, startNavigationUpdates, stopNavigationUpdates } from '@/location/navigation-task';

import { laneIcon, maneuverIcon, maneuverSide } from './maneuver';
import { ICON } from './report-icons';

import { clearLive, onLiveAction, showLive } from '../../../modules/zelo-live';
import { guider } from '../../../modules/zelo-vision';

const ios = Platform.OS === 'ios';

const REROUTE_EVERY_MS = 15_000;
/** Rouge fixe du panneau, et du compteur au-dessus de la limite : 4,9:1 avec le blanc. */
const ROUGE_EXCES = '#D62B20';
const PANNEAU_CHANGE = ZoomIn.duration(260).withInitialValues({ transform: [{ scale: 0.78 }] });
const ROND_POINT = require('../../../assets/guidage/rond-point.png');
const PEAGE = require('../../../assets/signaler/peage.webp');
const SON_EXCES = require('../../../assets/sounds/exces.wav');
/** Au départ, le tracé peut commencer par un demi-tour : le contresens ne compte qu'ensuite (m parcourus). */
const WRONG_WAY_AFTER_M = 100;

/**
 * Position précise pendant le guidage seulement (la carte d'accueil se contente d'une précision
 * moyenne). Le suivi continue en arrière-plan ; s'il ne peut pas démarrer, on se replie sur un
 * suivi au premier plan seulement et `background` le dit.
 */
function useNavigationFix(demo: Route | null) {
  const [fix, setFix] = useState<TimedFix | null>(null);
  const [background, setBackground] = useState(true);
  useEffect(() => {
    // Trajet rejoué (#362) : la position suit le tracé, sans GPS, une fois par seconde.
    if (demo) {
      const cum = cumulative(demo.coordinates);
      let s = 0;
      let avant = Date.now();
      const pas = () => {
        const now = Date.now();
        const r = positionRejouee(demo, cum, s, (now - avant) / 1000, now);
        s = r.s;
        avant = now;
        setFix(r.fix);
      };
      const premier = setTimeout(pas, 0);
      const id = setInterval(pas, 1000);
      return () => {
        clearTimeout(premier);
        clearInterval(id);
      };
    }
    let sub: Location.LocationSubscription | undefined;
    let cancelled = false;
    const take = (l: Location.LocationObject) => {
      const next = {
        lat: l.coords.latitude,
        lon: l.coords.longitude,
        heading: course(l.coords),
        accuracy: l.coords.accuracy,
        speed: l.coords.speed,
        at: l.timestamp,
      };
      // Même objet si la position est écartée : rien ne se recalcule.
      setFix((prev) => keepFix(prev, next));
    };
    const off = onNavigationFix(take);
    void startNavigationUpdates().then(async (ok) => {
      if (cancelled) return void (ok && stopNavigationUpdates());
      if (ok) return;
      setBackground(false);
      try {
        const s = await Location.watchPositionAsync({ accuracy: Location.Accuracy.BestForNavigation, distanceInterval: 0, timeInterval: 1000 }, take);
        if (cancelled) s.remove();
        else sub = s;
      } catch {
        // Localisation coupée : le bandeau garde la dernière manœuvre connue.
      }
    });
    return () => {
      cancelled = true;
      off();
      sub?.remove();
      void stopNavigationUpdates();
    };
  }, [demo]);
  return { fix, background };
}

type Props = {
  route: Route;
  /** Signalements chargés : les zones de danger du tracé en sortent (ADR 0027). */
  reports: readonly Report[];
  /** Signalements envoyés depuis ce téléphone : on ne demande pas « toujours là ? » à leur auteur. */
  mine: ReadonlySet<number>;
  onVoted: (r: Report, removed: boolean) => void;
  phase: 'drive' | 'walk';
  target: TripTarget;
  c: Couleurs;
  top: number;
  bottomInset: number;
  rerouting: boolean;
  /** Tracé calculé pour un départ plus tard : recalculé dès la première position. */
  stale: boolean;
  onReroute: (from: Fix) => void;
  /** Chaque position retenue : les signalements partent d'ici, pas d'une position d'avant le départ. */
  onFix: (at: Fix, road: RoadKind) => void;
  onArrive: (at: LatLon) => void;
  onClose: () => void;
  /** Mode caméra (#129) : le trajet et le prochain virage partent vers la vue 3D de la vision. */
  camera?: boolean;
  /** « reglage » pendant le premier réglage de la caméra, ou un message quand elle s'arrête. */
  infoCamera?: string | null;
};

/** Guidage (maquettes 04 et 05c) : prochaine manœuvre en haut, temps restant en bas. */
export function Guidance(props: Props) {
  const { route, reports, mine, onVoted, phase, target, c, top, bottomInset, rerouting, stale, onReroute, onFix, onArrive, onClose, camera = false, infoCamera = null } = props;
  useKeepAwake();
  const [demo] = useStored(CLE_DEMO, false);
  const { fix, background } = useNavigationFix(demoPermise && demo && phase === 'drive' ? route : null);
  const now = useNow(10_000);
  const cum = useMemo(() => cumulative(route.coordinates), [route]);
  // Chaque position est placée en partant du segment de la précédente (même tracé seulement).
  const [last, setLast] = useState<{ fix: Fix; route: Route; p: Progress } | null>(null);
  const p = !fix
    ? null
    : last?.fix === fix && last.route === route
      ? last.p
      : progress(route, cum, fix, last?.route === route ? last.p.segment : undefined);
  if (fix && p && (last?.fix !== fix || last.route !== route)) setLast({ fix, route, p });
  const end = route.coordinates.at(-1);
  const where = fix && p && end ? arrival(phase, p.remaining, distance(fix, { lat: end[1], lon: end[0] }), fix.accuracy) : 'en-route';
  /** Distance parcourue, sur la même base que `remaining` (le tracé local, pas la distance de Valhalla). */
  const length = cum.at(-1) ?? 0;
  const traveled = length - (p?.remaining ?? length);

  // Dangers du trajet (#223, #209) : accidents publiés par la DIR, météo du tracé.
  const drive = phase === 'drive';
  const { segments, events } = useRouteDangers(route, fix, drive);
  const incidents = useMemo(() => incidentsOn(route, cum, events), [route, cum, events]);
  // La route sous la voiture : la rue de la manœuvre précédente.
  const roadKind = roadKindOf(route.steps[Math.max(0, (p?.next ?? 0) - 1)]?.street);
  // Accident devant : état des annonces avancé à chaque position, pendant le rendu (comme `last`).
  const [suivi, setSuivi] = useState<{ fix: Fix | null; id: string | null; etat: Etat; annonce: Annonce | null; kind: Incident['kind'] | null; reste: number; visible: boolean }>(
    { fix: null, id: null, etat: DEBUT, annonce: null, kind: null, reste: 0, visible: false },
  );
  if (fix && p && suivi.fix !== fix) {
    const inc = rerouting ? null : nextIncident(incidents, traveled);
    if (!inc) setSuivi({ fix, id: null, etat: DEBUT, annonce: null, kind: null, reste: 0, visible: false });
    else {
      const r = avancer(suivi.id === inc.id ? suivi.etat : DEBUT, inc.at - traveled, roadKind);
      setSuivi({ fix, id: inc.id, etat: r.etat, annonce: r.annonce, kind: inc.kind, reste: inc.at - traveled, visible: r.visible });
    }
  }
  const incidentShown = suivi.visible && suivi.kind ? { kind: suivi.kind, reste: suivi.reste } : null;
  // Réglages › Guidage : zones, météo et « Toujours là ? » se coupent ; les accidents, jamais.
  const [alertes] = useStored<Alertes>(CLE_ALERTES, ALERTES);
  const meteo = drive && !rerouting && alertes.meteo ? weatherAlert(segments, traveled, roadKind) : null;
  const [alertHeight, setAlertHeight] = useState(0);
  // Zone de danger : la pastille dit ce qui reste, sans voix (maquette notifications).
  const zones = useMemo(() => zonesOn(route, cum, reports), [route, cum, reports]);
  const zone = drive && !rerouting && alertes.zones ? zoneAlert(zones, traveled, roadKind) : null;
  // Un péage avant la prochaine manœuvre prend sa place dans le bandeau.
  const peages = useMemo(() => tollsOn(route, cum), [route, cum]);
  const peage = drive && !rerouting && p ? nextToll(peages, traveled, p.toNext, roadKind) : null;
  const alertShown = incidentShown != null || zone != null || meteo != null;

  // « Toujours là ? » : un signalement passé, une question, au calme (pas d'alerte, pas de manœuvre proche).
  const passed = useMemo(() => passedOn(route, cum, reports, mine), [route, cum, reports, mine]);
  const [asked, setAsked] = useState<ReadonlySet<number>>(new Set());
  const [question, setQuestion] = useState<Passed | null>(null);
  const candidate = drive && !rerouting && alertes.question && !question && p && !incidentShown && !zone ? toAsk(passed, asked, traveled, p.toNext) : null;
  if (candidate) {
    setQuestion(candidate);
    setAsked(new Set(asked).add(candidate.id));
  }
  useEffect(() => {
    if (!question) return;
    const t = setTimeout(() => setQuestion(null), ASK_MS);
    return () => clearTimeout(t);
  }, [question]);
  const answer = (up: boolean) => {
    const q = question;
    setQuestion(null);
    // En roulant, rien à dire d'un échec (déjà retiré, réseau) : la question ne revient pas.
    if (q) voteReport(q.id, up).then(({ report, removed }) => onVoted(report, removed), () => {});
  };

  /** Hauteur du bandeau (il grandit avec les voies et « puis ») : les alertes se placent dessous. */
  const [bannerHeight, setBannerHeight] = useState(110);
  const offSince = useRef<number | null>(null);
  const lastReroute = useRef(0);
  const arrived = useRef<Route | null>(null);
  const [voiceOn, setVoiceOn] = useStored('zelo.voix', true);
  // Vitesse (maquette en-route) : la limitation d'OpenStreetMap quand on la connaît, un son au dépassement.
  const [reglagesVitesse] = useStored<ReglagesVitesse>(CLE_VITESSE, VITESSE);
  const bip = useAudioPlayer(SON_EXCES);
  const arme = useRef(true);
  // Plus de position depuis 3 s (tunnel) : « – » plutôt qu'une vitesse figée.
  // perimeeA : la position (son heure) restée sans suite ; une nouvelle position l'annule d'elle-même.
  const [perimeeA, setPerimeeA] = useState<number | null>(null);
  const fixAt = fix?.at;
  useEffect(() => {
    if (fixAt === undefined) return;
    const t = setTimeout(() => setPerimeeA(fixAt), VITESSE_PERIMEE_MS);
    return () => clearTimeout(t);
  }, [fixAt]);
  const compteur = phase === 'drive' && fix !== null;
  const vitesse = compteur && perimeeA !== fix.at ? kmh(fix.speed) : null;
  // Les distances de l'API (Valhalla) et du tracé local diffèrent de quelques mètres par kilomètre.
  const limite = phase === 'drive' && reglagesVitesse.limite ? limiteA(route.limits, length > 0 ? (traveled * route.distance) / length : 0) : null;
  const auDessus = reglagesVitesse.exces && vitesse !== null && limite !== null && vitesse > limite;
  /** Annonces déjà traitées pour la manœuvre en cours. */
  const spoken = useRef({ route: null as Route | null, step: -1, done: 0 });
  useEffect(() => () => taire(), []);

  useEffect(() => {
    if (!fix || !p) return;
    onFix(fix, roadKindOf(route.steps[Math.max(0, p.next - 1)]?.street));
    if (where === 'arrived' && arrived.current !== route) {
      arrived.current = route;
      onArrive(fix);
      return;
    }
    const e = exces(arme.current, vitesse, reglagesVitesse.exces ? limite : null);
    arme.current = e.arme;
    if (e.sonner && voiceOn) {
      void bip.seekTo(0);
      bip.play();
    }
    const s = spoken.current;
    const same = s.route === route && s.step === p.next;
    const v = rerouting ? null : voiceDue(route.steps[p.next]?.voice, p.toNext, same ? s.done : 0);
    if (v) {
      spoken.current = { route, step: p.next, done: v.next };
      if (v.text && voiceOn) {
        dire(v.text);
      }
    }
    // Accident devant : annonces aux seuils de l'arrêté, prioritaires sur la manœuvre.
    if (suivi.fix === fix && suivi.annonce && suivi.kind && voiceOn) {
      // La consigne à la première annonce ; à la dernière, la voix de guidage tient lieu de son.
      dire(`${TITRE[suivi.kind]}, à ${spokenDistance(suivi.annonce.seuil)}. ${suivi.annonce.consigne ? CONSIGNE : 'Ralentissez'}.`);
    }
    const bearing = traveled > WRONG_WAY_AFTER_M ? segmentBearing(route.coordinates, p.segment) : null;
    const d = deviation(offSince.current, p.offRoute, fix, bearing, Date.now());
    offSince.current = d.since;
    // Près du bout, hors du réseau routier (allées d'un parking), un recalcul échouerait ou tournerait en rond.
    const due = (stale || (d.reroute && where === 'en-route')) && !rerouting;
    if (due && Date.now() - lastReroute.current > REROUTE_EVERY_MS) {
      offSince.current = null;
      lastReroute.current = Date.now();
      onReroute(fix);
    }
    // Recalcul à chaque nouvelle position seulement.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fix]);

  const index = p?.next ?? 0;
  const ici = consigne(route.steps, index);
  const step = ici?.step;
  // « Puis » : seulement si la manœuvre suivante suit de près (< 260 m), à moins de 300 m du virage,
  // et pas quand la bande de voies prend la place (< 150 m).
  const apres = p && !rerouting ? suivante(route.steps, index) : null;
  // Au péage, « puis » est la manœuvre elle-même, si elle suit d'aussi près.
  const then = peage
    ? p && p.toNext - peage.dans < 260 && peage.dans < 300 ? ici : null
    : apres && p && apres.distance < 260 && p.toNext < 300 && !(step?.lanes && p.toNext < 150) ? apres.consigne : null;
  const remaining = p?.remainingTime ?? route.duration;
  const eta = formatClock(new Date(now + remaining * 1000));
  const km = formatDistance(p?.remaining ?? route.distance);
  // Live Update du trajet (#222) : puce = distance de la prochaine manœuvre, volet = heure d'arrivée.
  const live = tripLive(p?.toNext ?? step?.distance ?? 0, ici ? enToutesLettres(ici) : undefined, eta, targetName(target));
  useEffect(() => {
    if (rerouting) return;
    const total = Math.max(1, Math.round(length));
    showLive({
      kind: 'trajet',
      ...live,
      progress: { max: total, value: Math.round(traveled), points: [total] },
      actions: [
        { id: 'voix', label: voiceOn ? 'Couper la voix' : 'Rétablir la voix' },
        { id: 'arreter', label: 'Arrêter' },
      ],
    });
    // Mise à jour quand la puce, la rue ou l'heure d'arrivée changent, pas à chaque position.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live.chip, live.title, live.text, voiceOn, rerouting]);
  useEffect(() => () => void clearLive('trajet'), []);
  const onTripAction = useEffectEvent((action: string) => {
    if (action === 'voix') {
      if (voiceOn) taire();
      setVoiceOn(!voiceOn);
    } else if (action === 'arreter') onClose();
  });
  useEffect(() => onLiveAction('trajet', onTripAction), []);

  // Mode caméra : distance du virage au mètre près et son sens, pour la vue 3D (une mise à jour par position).
  const metresVirage = camera && p && !rerouting ? Math.round(p.toNext) : null;
  const sensVirage = maneuverSide(step?.type ?? 0);
  useEffect(() => {
    if (!camera) return;
    guider(metresVirage, sensVirage === 'right' ? 1 : sensVirage === 'left' ? -1 : 0);
  }, [camera, metresVirage, sensVirage]);

  // Prochaine aire d'autoroute, à moins de 50 km : de quoi décider où s'arrêter.
  const area = phase === 'drive' ? nextArea(route.areas, traveled) : undefined;
  /** Hauteur de la barre du bas, mesurée : la pile au-dessus la suit en très grand texte. */
  const [barre, setBarre] = useState(72);

  return (
    <>
      <View
        style={[styles.banner, { top, backgroundColor: c.bandeau }]}
        accessibilityLiveRegion="polite"
        onLayout={(e) => setBannerHeight(e.nativeEvent.layout.height)}
      >
        <View style={styles.bannerRow}>
          {peage ? <Image source={PEAGE} style={styles.peage} /> : ici?.sortie ? <RondPoint sortie={ici.sortie} /> : <SymbolView name={maneuverIcon(step?.type ?? 0)} tintColor="#FFFFFF" size={40} />}
          <View style={styles.flex}>
            <Text style={styles.distance}>
              {rerouting
                ? 'Nouvel itinéraire…'
                : peage
                  ? formatDistance(peage.dans)
                  : [formatDistance(p?.toNext ?? step?.distance ?? 0), ici?.sortie ? sortieTexte(ici.sortie) : step?.control && CONTROL[step.control]]
                    .filter(Boolean)
                    .join(', ')}
            </Text>
            {peage ? (
              <Text style={styles.street}>{tollText(peage.toll)}</Text>
            ) : ici?.panneau ? (
              <View style={styles.sign} accessible accessibilityLabel={enToutesLettres({ ...ici, sortie: undefined })}>
                {ici.panneau.numero && <Text style={[styles.signNumber, { color: c.bandeau }]}>{ici.panneau.numero}</Text>}
                {ici.panneau.vers && (
                  <Text numberOfLines={2} style={styles.signText}>
                    {ici.panneau.vers}
                  </Text>
                )}
              </View>
            ) : (
              <Text numberOfLines={2} style={styles.street}>
                {step?.street || step?.instruction || ''}
              </Text>
            )}
          </View>
        </View>
        {!rerouting && !peage && step?.lanes && <Lanes lanes={step.lanes} type={step.type} />}
        {then && (
          <View style={styles.next}>
            <SymbolView name={maneuverIcon(then.step.type)} tintColor="#FFFFFF" size={24} />
            <Text numberOfLines={1} style={styles.nextText}>{`puis ${enUneLigne(then)}`}</Text>
          </View>
        )}
      </View>
      {alertShown && (
        <View
          style={[styles.alert, { top: top + bannerHeight + espace[2], backgroundColor: incidentShown ? ALERT_RED : 'rgba(28,27,25,0.92)' }]}
          onLayout={(e) => setAlertHeight(e.nativeEvent.layout.height)}
          accessible
          accessibilityLiveRegion={incidentShown ? 'assertive' : 'polite'}
        >
          {incidentShown ? (
            <>
              <Image source={INCIDENT_ICON[incidentShown.kind]} style={styles.alertIcon} />
              <View style={styles.flex}>
                <Text style={styles.alertTitle}>{`${TITRE[incidentShown.kind]}, ${formatDistance(incidentShown.reste)}`}</Text>
                <Text style={styles.alertText}>{CONSIGNE}</Text>
              </View>
            </>
          ) : zone ? (
            <>
              <Image source={ICON.zone_danger} style={styles.alertIcon} />
              <View style={styles.flex}>
                <Text style={styles.alertTitle}>{zone.phase === 'avant' ? `Zone de danger dans ${formatDistance(zone.dans)}` : `Zone de danger, encore ${formatDistance(zone.reste)}`}</Text>
                {zone.phase === 'dedans' && (
                  <View style={styles.track}>
                    <View style={[styles.trackDone, { width: `${Math.round(100 * Math.min(1, zone.fait))}%` }]} />
                  </View>
                )}
              </View>
            </>
          ) : (
            meteo && (
              <>
                <Image source={WEATHER_ICON[meteo.hazard]} style={styles.alertIcon} />
                <View style={styles.flex}>
                  <Text style={styles.alertTitle}>
                    {meteo.phase === 'avant'
                      ? `${WEATHER_NAME[meteo.hazard]} dans ${formatDistance(meteo.dans)}`
                      : `${WEATHER_NAME[meteo.hazard]}, encore ${formatDistance(meteo.reste)}`}
                  </Text>
                  {meteo.phase === 'avant' ? (
                    <Text style={styles.alertText}>{`sur ${formatDistance(meteo.sur)}`}</Text>
                  ) : (
                    <View style={styles.track}>
                      <View style={[styles.trackDone, { width: `${Math.round(100 * Math.min(1, meteo.fait))}%` }]} />
                    </View>
                  )}
                </View>
              </>
            )
          )}
        </View>
      )}
      {!background && (
        <View
          style={[
            styles.warning,
            { top: top + bannerHeight + espace[2] + (alertShown ? alertHeight + espace[2] : 0) },
          ]}
        >
          <Text style={styles.warningText}>Le guidage s’arrête en arrière-plan. Zelo doit rester à l’écran.</Text>
        </View>
      )}
      {infoCamera && (
        <View
          accessibilityLiveRegion="polite"
          style={[styles.infoCamera, { top: top + bannerHeight + espace[2], backgroundColor: c.fond.surface }]}
        >
          <SymbolView name={infoCamera === 'reglage' ? { ios: 'camera', android: 'photo_camera' } : { ios: 'video.slash', android: 'no_photography' }} tintColor={c.texte.principal} size={20} />
          <View style={styles.flex}>
            <Text style={[styles.infoTitre, { color: c.texte.principal }]}>{infoCamera === 'reglage' ? 'Réglage de la caméra' : infoCamera}</Text>
            {infoCamera === 'reglage' && <Text style={[styles.infoSous, { color: c.texte.secondaire }]}>Quelques secondes en ligne droite</Text>}
          </View>
        </View>
      )}
      {/* Maquette en-route V3 : en bas à gauche, au-dessus de la barre, la carte du moment (question,
          « Voiture garée » ou l'aire) puis le compteur, empilés : ils suivent la taille du texte. */}
      <View style={[styles.pile, { bottom: barre + espace[3] }]}>
      {question ? (
        <View
          style={[styles.ask, { backgroundColor: c.fond.surface }]}
          accessible={false}
          accessibilityLiveRegion="polite"
        >
          <View style={styles.askHead}>
            <Image source={ICON[question.kind as ReportKind] ?? ICON.danger} style={styles.askIcon} />
            <View style={styles.flex}>
              <Text style={[styles.askTitle, { color: c.texte.principal }]}>{`${REPORT_META[question.kind as ReportKind]?.label ?? 'Signalement'} : toujours présent ?`}</Text>
              {question.street && (
                <Text numberOfLines={1} style={[styles.askSub, { color: c.texte.secondaire }]}>{`${question.street}, à l’instant`}</Text>
              )}
            </View>
          </View>
          <View style={styles.askButtons}>
            <Pressable accessibilityRole="button" onPress={() => answer(false)} style={({ pressed }) => [styles.askButton, { backgroundColor: c.fond.attenue, opacity: pressed ? 0.7 : 1 }]}>
              <Text style={[styles.askLabel, { color: c.texte.principal }]}>Non</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => answer(true)} style={({ pressed }) => [styles.askButton, { backgroundColor: c.action, opacity: pressed ? 0.85 : 1 }]}>
              <Text style={[styles.askLabel, { color: '#FFFFFF' }]}>Oui</Text>
            </Pressable>
          </View>
        </View>
      ) : null}
      {/* Le GPS ne suffit pas toujours à voir qu'on est garé : on peut le dire. */}
      {question ? null : fix && where === 'near' && phase === 'drive' && target.kind !== 'dropoff' ? (
        <Pressable
          onPress={() => {
            arrived.current = route;
            onArrive(fix);
          }}
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.area,
            styles.parked,
            { backgroundColor: c.action, opacity: pressed ? 0.85 : 1 },
          ]}
        >
          <SymbolView name={{ ios: 'parkingsign', android: 'local_parking' }} tintColor="#FFFFFF" size={18} />
          <Text style={styles.parkedText}>Voiture garée</Text>
        </Pressable>
      ) : area && (
        <View
          style={[styles.area, { backgroundColor: c.fond.surface }]}
          accessible
          accessibilityLabel={`Prochaine aire : ${areaName(area)}, dans ${formatDistance(area.along - traveled)}`}
        >
          <Text numberOfLines={2} style={[styles.areaName, { color: c.texte.principal }]}>
            {areaName(area)}
          </Text>
          <Text numberOfLines={2} style={[styles.areaFacts, { color: c.texte.secondaire }]}>
            {[formatDistance(area.along - traveled), areaFuel(area)].filter(Boolean).join(', ')}
          </Text>
        </View>
      )}

      {(compteur || limite !== null) && (
        <View
          style={[styles.compteur, { backgroundColor: auDessus ? ROUGE_EXCES : c.bandeau }]}
          accessible
          accessibilityLabel={[compteur && (vitesse !== null ? `Vitesse ${vitesse} km/h` : 'Vitesse inconnue'), limite !== null && `limitation ${limite}`].filter(Boolean).join(', ')}
        >
          {limite !== null && (
            // `key` : à chaque nouvelle limitation, le panneau revient avec un petit mouvement.
            <Animated.View key={limite} entering={PANNEAU_CHANGE} style={[styles.panneau, auDessus && styles.panneauExces]}>
              <Text maxFontSizeMultiplier={1.2} style={[styles.panneauV, limite > 99 && styles.panneauCent]}>{limite}</Text>
            </Animated.View>
          )}
          {compteur && (
            <View style={styles.compteurBas}>
              <Text style={[styles.compteurV, vitesse !== null && vitesse > 99 && styles.compteurCent]}>{vitesse ?? '–'}</Text>
              <Text style={[styles.compteurU, auDessus && { color: '#FFFFFF' }]}>km/h</Text>
            </View>
          )}
        </View>
      )}
      </View>

      <View onLayout={(e) => setBarre(e.nativeEvent.layout.height)} style={[styles.bar, { backgroundColor: c.fond.surface, paddingBottom: bottomInset + espace[4] }]}>
        <View style={styles.flex}>
          <Text style={[styles.eta, { color: c.texte.principal }]}>{eta}</Text>
          <Text style={[styles.remaining, { color: c.texte.secondaire }]}>{`${formatDuration(remaining)}${phase === 'walk' ? ' à pied' : ''}, ${km}`}</Text>
        </View>
        <Pressable
          onPress={() => {
            if (voiceOn) taire();
            setVoiceOn(!voiceOn);
          }}
          accessibilityRole="switch"
          accessibilityState={{ checked: voiceOn }}
          accessibilityLabel="Annonces vocales"
          hitSlop={8}
          style={({ pressed }) => [styles.close, { backgroundColor: c.fond.attenue, opacity: pressed ? 0.7 : 1 }]}
        >
          <SymbolView
            name={voiceOn ? { ios: 'speaker.wave.2.fill', android: 'volume_up' } : { ios: 'speaker.slash.fill', android: 'volume_off' }}
            tintColor={c.texte.principal}
            size={22}
          />
        </Pressable>
        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Arrêter le guidage"
          hitSlop={8}
          style={({ pressed }) => [styles.close, { backgroundColor: c.fond.attenue, opacity: pressed ? 0.7 : 1 }]}
        >
          <SymbolView name={{ ios: 'xmark', android: 'close' }} tintColor={c.texte.principal} size={22} />
        </Pressable>
      </View>
    </>
  );
}

/** Voies à l'approche (comme sur les panneaux) : celles à prendre en blanc, les autres estompées. */
function Lanes({ lanes, type }: { lanes: Lane[]; type: number }) {
  const toward = maneuverSide(type);
  const take = lanes.filter((l) => l.take).length;
  return (
    <View
      style={styles.lanes}
      accessible
      accessibilityLabel={`${take} voie${take > 1 ? 's' : ''} sur ${lanes.length} pour cette manœuvre`}
    >
      {lanes.map((l, i) => (
        <View key={i} style={[styles.lane, l.take && styles.laneTaken]}>
          <SymbolView name={laneIcon(l.directions, toward)} tintColor={l.take ? '#FFFFFF' : 'rgba(255,255,255,0.4)'} size={32} />
        </View>
      ))}
    </View>
  );
}

/** Rond-point : l'anneau, le chemin à suivre et le numéro de la sortie au centre. Le texte à côté le dit déjà. */
function RondPoint({ sortie }: { sortie: number }) {
  return (
    <View style={styles.rond} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Image source={ROND_POINT} style={StyleSheet.absoluteFill} />
      <Text allowFontScaling={false} style={styles.rondNumber}>
        {sortie}
      </Text>
    </View>
  );
}

const shadow = { shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 14, shadowOffset: { width: 0, height: 4 }, elevation: 6 };

const CONTROL = { feu: 'au feu', stop: 'au stop', cédez: 'au cédez-le-passage' } as const;

const TITRE: Record<Incident['kind'], string> = { accident: 'Accident sur la voie', vehicule_arrete: 'Véhicule arrêté sur la voie' };
const INCIDENT_ICON = { accident: ICON.accident, vehicule_arrete: ICON.vehicule };
/** Rouge de l'alerte (thème clair) : 5:1 avec le blanc, dans les deux apparences. */
const ALERT_RED = '#C8361F';
const WEATHER_NAME: Record<WeatherSegment['hazard'], string> = { brouillard: 'Brouillard', neige: 'Neige', verglas: 'Verglas', 'pluie forte': 'Pluie forte' };
const WEATHER_ICON = { brouillard: ICON.brouillard, neige: ICON.neige, verglas: ICON.verglas, 'pluie forte': ICON.meteo };

/** Nom du stationnement ou de la borne visés, pour le volet de la notification. */
function targetName(target: TripTarget) {
  if (target.kind === 'dropoff') return undefined;
  return target.kind === 'charge' ? stationName(target.item.name, target.item.operator) : target.item.name || 'Parking';
}

/** « 1 kilomètre », « 400 mètres » : à lire, pas à afficher. */
function spokenDistance(m: number) {
  return m >= 1000 ? `${m / 1000} kilomètre${m >= 2000 ? 's' : ''}` : `${m} mètres`;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  banner: {
    position: 'absolute',
    left: espace[2],
    right: espace[2],
    borderRadius: ios ? 28 : 24,
    // La nuit, un liseré détache le noir de la carte sombre.
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.14)',
    paddingHorizontal: espace[5],
    paddingVertical: espace[4],
    ...shadow,
  },
  bannerRow: { flexDirection: 'row', alignItems: 'center', gap: espace[4] },
  distance: { color: '#FFFFFF', fontFamily: police, fontSize: 28, lineHeight: 34, fontWeight: '600', fontVariant: ['tabular-nums'] },
  street: { color: '#FFFFFF', fontFamily: police, fontSize: 20, lineHeight: 26, fontWeight: '500' },
  // Le panneau tel qu'il est sur la route : cadre blanc, numéro de sortie en négatif.
  sign: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: espace[2],
    marginTop: espace[1],
    paddingHorizontal: 10,
    paddingVertical: espace[1],
    borderWidth: 2,
    borderColor: '#FFFFFF',
    borderRadius: 8,
  },
  signNumber: { backgroundColor: '#FFFFFF', borderRadius: 4, paddingHorizontal: 6, fontFamily: police, fontSize: 17, lineHeight: 22, fontWeight: '700', overflow: 'hidden' },
  signText: { color: '#FFFFFF', fontFamily: police, fontSize: 17, lineHeight: 22, fontWeight: '600', flexShrink: 1 },
  peage: { width: 52, height: 52 },
  rond: { width: 60, height: 60, marginHorizontal: -espace[2] },
  // Centre de l'anneau : 22/48 de la hauteur du dessin (assets/guidage/rond-point.svg).
  rondNumber: { position: 'absolute', left: 0, right: 0, top: 16.5, textAlign: 'center', color: '#FFFFFF', fontFamily: police, fontSize: 17, lineHeight: 22, fontWeight: '700' },
  lanes: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: espace[1],
    marginTop: espace[3],
    paddingTop: espace[3],
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255,255,255,0.4)',
  },
  // Six voies ou plus : elles se serrent au lieu de sortir du bandeau.
  lane: { flexShrink: 1, width: 56, height: 48, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  laneTaken: { backgroundColor: 'rgba(255,255,255,0.18)' },
  next: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espace[4],
    marginTop: espace[3],
    paddingTop: espace[3],
    paddingLeft: espace[2],
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255,255,255,0.4)',
  },
  nextText: { color: '#FFFFFF', fontFamily: police, fontSize: 16, lineHeight: 24, flexShrink: 1 },
  pile: { position: 'absolute', pointerEvents: 'box-none', left: espace[2], right: espace[2], flexDirection: 'column-reverse', alignItems: 'flex-start', gap: espace[2] },
  ask: {
    alignSelf: 'stretch',
    borderRadius: 20,
    borderCurve: 'continuous',
    padding: espace[3],
    gap: espace[3],
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  askHead: { flexDirection: 'row', alignItems: 'center', gap: espace[3] },
  askIcon: { width: 44, height: 44 },
  askTitle: { fontFamily: police, fontSize: 20, lineHeight: 26, fontWeight: '700' },
  askSub: { fontFamily: police, fontSize: 16, lineHeight: 22 },
  askButtons: { flexDirection: 'row', gap: espace[2] },
  askButton: { flex: 1, height: 56, borderRadius: 16, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center' },
  askLabel: { fontFamily: police, fontSize: 19, fontWeight: '700' },
  area: {
    maxWidth: '80%',
    borderRadius: rayon.m,
    paddingHorizontal: espace[4],
    paddingVertical: espace[2],
    ...shadow,
  },
  parked: { flexDirection: 'row', alignItems: 'center', gap: espace[2], paddingVertical: espace[3] },
  parkedText: { color: '#FFFFFF', fontFamily: police, fontSize: 17, fontWeight: '600' },
  areaName: { fontFamily: police, fontSize: 16, fontWeight: '600' },
  areaFacts: { fontFamily: police, fontSize: 16, fontVariant: ['tabular-nums'] },
  infoCamera: { position: 'absolute', left: espace[2], right: espace[2], flexDirection: 'row', alignItems: 'center', gap: espace[3], borderRadius: rayon.l, padding: espace[3] },
  infoTitre: { fontFamily: police, fontSize: 16, lineHeight: 21, fontWeight: '600' },
  infoSous: { fontFamily: police, fontSize: 15, lineHeight: 20 },
  warning: { position: 'absolute', left: espace[2], maxWidth: '90%', backgroundColor: 'rgba(160,82,0,0.95)', borderRadius: rayon.s, paddingHorizontal: espace[3], paddingVertical: espace[2] },
  warningText: { color: '#FFFFFF', fontFamily: police, fontSize: 16, fontWeight: '600' },
  alert: {
    position: 'absolute',
    left: espace[2],
    right: espace[2],
    flexDirection: 'row',
    alignItems: 'center',
    gap: espace[3],
    borderRadius: rayon.m,
    paddingHorizontal: espace[4],
    paddingVertical: espace[3],
    ...shadow,
  },
  alertIcon: { width: 40, height: 40 },
  alertTitle: { color: '#FFFFFF', fontFamily: police, fontSize: 20, lineHeight: 26, fontWeight: '700', fontVariant: ['tabular-nums'] },
  alertText: { color: '#FFFFFF', fontFamily: police, fontSize: 16, lineHeight: 21 },
  track: { height: 6, borderRadius: 3, marginTop: espace[2], backgroundColor: 'rgba(255,255,255,0.25)', overflow: 'hidden' },
  trackDone: { height: 6, backgroundColor: '#FFFFFF' },
  bar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    borderTopLeftRadius: ios ? 28 : 24,
    borderTopRightRadius: ios ? 28 : 24,
    paddingHorizontal: espace[4],
    paddingTop: espace[4],
    flexDirection: 'row',
    alignItems: 'center',
    gap: espace[3],
    ...shadow,
  },
  eta: { fontFamily: police, fontSize: 28, lineHeight: 34, fontWeight: '600', fontVariant: ['tabular-nums'] },
  remaining: { fontFamily: police, fontSize: 16, lineHeight: 22, fontVariant: ['tabular-nums'] },
  close: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  // Maquette premium.html : le noir du bandeau, la limitation en grand, la vitesse dessous.
  compteur: { alignSelf: 'flex-start', marginLeft: espace[1], minWidth: 84, padding: espace[2], paddingBottom: espace[3], borderRadius: 28, borderCurve: 'continuous', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.14)', alignItems: 'center', gap: espace[2], ...shadow },
  compteurBas: { alignItems: 'center' },
  compteurV: { fontFamily: police, fontSize: 40, lineHeight: 42, fontWeight: '600', letterSpacing: -1, color: '#FFFFFF', fontVariant: ['tabular-nums'] },
  compteurCent: { fontSize: 35 },
  compteurU: { fontFamily: police, fontSize: 13, lineHeight: 15, fontWeight: '500', color: '#B4BCC8' },
  // Panneau B14 : blanc cerclé de rouge, le même en clair et en sombre.
  panneau: { width: 62, height: 62, borderRadius: 31, borderWidth: 7, borderColor: ROUGE_EXCES, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  panneauExces: { boxShadow: '0 0 0 3px #FFFFFF' },
  panneauV: { fontFamily: police, fontSize: 25, lineHeight: 30, fontWeight: '700', color: '#15181D', fontVariant: ['tabular-nums'] },
  panneauCent: { fontSize: 20 },
});
