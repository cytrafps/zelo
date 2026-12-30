import { Camera, Map, type CameraRef, type GeoJSONSourceProps, type TrackUserLocation } from '@maplibre/maplibre-react-native';
import * as Calendar from 'expo-calendar';
import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Place } from '@/api/geocode';
import { getChargeStations, getParkings, getParkRides, getZones, type BBox, type ChargeStation, type ReportContext, type ReportKind } from '@/api/zelo';
import { Glass } from '@/components/glass';
import { useLive } from '@/hooks/use-live';
import { useMapData, type DataStatus, type Place as DataPlace } from '@/hooks/use-map-data';
import { useHorsZone } from '@/hooks/use-zone';
import { useCarEvents } from '@/hooks/use-car-events';
import { useAutour } from '@/hooks/use-autour';
import { useAttenteWifi, useCartes } from '@/hooks/use-cartes';
import { useDurees } from '@/hooks/use-durees';
import { useNow } from '@/hooks/use-now';
import { useChargePoints } from '@/hooks/use-charge-points';
import { useCompass } from '@/hooks/use-compass';
import { useConfirmations, useOutbox } from '@/hooks/use-outbox';
import { useParkedCar, type ParkPlace } from '@/hooks/use-parked-car';
import { usePartir } from '@/hooks/use-partir';
import { useReseau } from '@/hooks/use-reseau';
import { useRappelDepart } from '@/hooks/use-rappel-depart';
import { preparerRappels } from '@/partir/notifications';
import { ID_POSITION, inverse, maPosition, surPlace } from '@/utils/extremites';
import { reponseBorne, reponseCarburant, reponseParking, versOu } from '@/utils/accueil';
import { isCovered, levelLabel, nearestCovered } from '@/utils/parked';
import { ACTION_PIED, useParkingTimer } from '@/hooks/use-parking-timer';
import { useStored } from '@/hooks/use-stored';
import { afterDrive, useTrip, type Trip, type TripTarget } from '@/hooks/use-trip';
import { useEnRoulant } from '@/hooks/use-en-roulant';
import { useUserLocation } from '@/hooks/use-user-location';
import { espace, rayon, texte, useTheme, type Couleurs } from '@/theme';
import { FREED_FOR_MS } from '@/utils/car-events';
import { fitsCar, stationName } from '@/utils/charge';
import {
  CLE_DEMANDE,
  CLE_ECARTES,
  CLE_PREVUS,
  CLE_REGLAGES,
  CLE_TRAJETS,
  ecarter,
  habitude,
  jour,
  prevusAVenir,
  pushTrajet,
  REGLAGES_PARTIR,
  repeated,
  type Demande,
  type ReglagesPartir,
  type Trajet,
  type TrajetPrevu,
} from '@/utils/partir';
import { pointToConfirm } from '@/utils/trust';
import { FUELS, fuelLabel, type Combustion, type Fuel } from '@/utils/cost';
import { CLE_DEMO, demoPermise } from '@/utils/demo';
import { CLE_PLEIN, PLEIN_DEFAUT } from '@/utils/detour';
import { CLE_CARBURANT, CLE_MODE, moinsChere, pourTonPlein, type Mode } from '@/utils/prix-carte';
import type { EvModel } from '@/utils/ev';
import type { Zone } from '@/utils/zfe';
import { distance, walkingMinutes, type Fix, type LatLon } from '@/utils/geo';
import { contient, coupureNotable } from '@/utils/hors-ligne';
import type { RoadKind } from '@/utils/annonces';
import { pushRecent } from '@/utils/recents';
import { bounds, formatClock, formatDuration, segmentBearing } from '@/utils/route';
import { targets } from '@/utils/targets';
import { CLE_LIEUX, NOM_LIEU, type Lieu, type Lieux } from '@/utils/lieux';
import { CLE_PROFIL, type ProfilVehicule } from '@/utils/vehicules';

import { CarSheet, walkTo } from './car-sheet';
import { formatHeure } from '@/utils/stationnement';
import { PARKING_GRACE_MS, parkingLive } from '@/utils/live';

import { rappelArrivee } from '../../../modules/zelo-auto';
import { clearLive, onLiveAction, showLive } from '../../../modules/zelo-live';
import { Filters } from './filters';
import { CompteurAccueil } from './compteur';
import { Guidance } from './guidance';
import { cameraGuidage, CLE_CAMERA, VueCamera } from './vue-camera';
import { ExtremiteRecherche } from './extremite-recherche';
import { ExtremitesCarte, HAUTEUR_EXTREMITES, type Extremite } from './extremites-carte';
import { HomePanel, type Proposition, type Tete } from './home-panel';
import { ChargeLayer, FuelLayer, ParkingLayer, ReportLayer } from './layers';
import { mapStyle } from './map-style';
import { CarMarker, DepartMarker, DestinationMarker, StopMarker } from './markers';
import { PinImages, type Category } from './pins';
import { CarburantSheet, PourTonPlein } from './prix-carte';
import { ConfirmSheet } from './confirm-sheet';
import { PlaceSheet, type Selection } from './place-sheet';
import { PrevoirSheet } from './prevoir-sheet';
import { ReportDetailSheet } from './report-detail-sheet';
import { ReportSheet } from './report-sheet';
import type { Arrivee } from './trajet-en-cours';
import { TransitCard } from './transit-card';
import { ControlLayer, DrivingPuck, HomePuck, RouteLayer, TollLayer, ZoneLayer } from './route-layer';
import { TripPanel } from './trip-panel';

const REIMS: [number, number] = [4.0317, 49.2583];

export function MapScreen() {
  const { c, dark } = useTheme();
  const insets = useSafeAreaInsets();
  const camera = useRef<CameraRef>(null);
  /** Centre de la carte, à 300 m près : il ne sert qu'à orienter la recherche et à défaut de GPS. */
  // Le dernier endroit regardé, gardé d'un lancement à l'autre : la carte ne rouvre pas sur Reims à Lyon.
  const [center, setCenter] = useStored<[number, number]>('zelo.carte.centre', REIMS);
  // Rien à l'ouverture, et rien de gardé d'un lancement à l'autre : on ne montre que ce qui est demandé.
  const [category, setCategory] = useState<Category | null>(null);
  const [lieux] = useStored<Lieux>(CLE_LIEUX, {});
  /** Maquette etats.html : hors de la zone couverte, la pastille dit ce qui manque. */
  const horsZone = useHorsZone(center);
  // Même clé que la fiche voiture du trajet : la carte montre le prix du carburant de la voiture.
  const [combustion] = useStored<Combustion | null>('zelo.carburant', null);
  // Prix sur la carte (#346) : carburant choisi ici (sinon celui de la voiture), au litre ou le plein.
  const [carteFuel, setCarteFuel] = useStored<Fuel | null>(CLE_CARBURANT, null);
  const [mode, setMode] = useStored<Mode>(CLE_MODE, 'litre');
  const [plein] = useStored<number>(CLE_PLEIN, PLEIN_DEFAUT);
  const [choixCarburant, setChoixCarburant] = useState(false);
  const [ev] = useStored<EvModel | null>('zelo.ve', null);
  // Hauteur de « Mon véhicule » : les parkings trop bas le disent, sur la carte et dans l'aperçu.
  const [profil] = useStored<ProfilVehicule | null>(CLE_PROFIL, null);
  const [recents, setRecents] = useStored<Place[]>('zelo.recents', []);
  const [trajets, setTrajets] = useStored<Trajet[]>(CLE_TRAJETS, []);
  const [demande, setDemande] = useStored<Demande>(CLE_DEMANDE, null);
  const [, setEcartes] = useStored<string[]>(CLE_ECARTES, []);
  const [, setPrevus] = useStored<TrajetPrevu[]>(CLE_PREVUS, []);
  /** Aperçu : le bout du trajet que l'on change, et le nombre d'inversions. */
  const [cherche, setCherche] = useState<Extremite | null>(null);
  const [tours, setTours] = useState(0);
  const [etapesOuvertes, setEtapesOuvertes] = useState(false);
  const [prevoir, setPrevoir] = useState<{ dureeS: number; arret: string } | null>(null);
  const [reglagesPartir] = useStored<ReglagesPartir>(CLE_REGLAGES, REGLAGES_PARTIR);
  const { height } = useWindowDimensions();
  const [panelHeight, setPanelHeight] = useState(0);
  /** La recherche couvre la carte. */
  const [recherche, setRecherche] = useState(false);
  // Aperçu : la carte déplacée à la main depuis le dernier cadrage.
  const [moved, setMoved] = useState(false);
  // Carte inclinée (bouton 3D, maquette aperçu V14) ; zoom courant pour ne pas dézoomer en passant en 3D.
  const [tilted, setTilted] = useState(true);
  const zoomRef = useRef(15);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [reporting, setReporting] = useState(false);
  const [carOpen, setCarOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  /** En guidage, la carte suit la voiture tant qu'on ne la déplace pas à la main. */
  const [following, setFollowing] = useState(true);
  /** Hors guidage, le bouton de position fait comme Plans : centrer et suivre, puis orienter selon la boussole. */
  const [homeTracking, setHomeTracking] = useState<TrackUserLocation | null>(null);
  const parked = useParkedCar();
  const trips = useTrip();
  const trip = trips.trip;
  /** Place quittée en se reconnectant à Android Auto : à signaler libre tant qu'elle est récente. */
  const [freed, setFreed] = useStored<(LatLon & { since: number }) | null>('zelo.place-liberee', null);
  const now = useNow(60_000);
  // Stationnement en voirie (#163) : la notification ouvre la fiche voiture, ou l'itinéraire à pied.
  const parking = useParkingTimer((action) => {
    if (action === ACTION_PIED && parked.car) walkTo(parked.car);
    else setCarOpen(true);
  });
  const parkingLabel = useMemo(() => {
    const t = parking.timer;
    if (!t) return null;
    const left = Math.ceil((new Date(t.end).getTime() - now) / 60_000);
    const end = formatHeure(new Date(t.end));
    // Deux heures après la fin, le rappel n'a plus d'intérêt sur l'accueil.
    if (left < -120) return null;
    if (left <= 0) return { label: `Terminé à ${end}`, spoken: `Stationnement terminé à ${end}`, urgent: true };
    const time = left < 60 ? `${left} min` : `${Math.floor(left / 60)} h ${String(left % 60).padStart(2, '0')}`;
    return { label: `${time}, fin à ${end}`, spoken: `Stationnement : reste ${time}, fin à ${end}`, urgent: left <= 10 };
  }, [parking.timer, now]);
  // Live Update du stationnement (#222) : l'échéance décompte d'elle-même dans la notification.
  useEffect(() => {
    const t = parking.timer;
    if (!t) return void clearLive('stationnement');
    const live = parkingLive(t);
    showLive({
      kind: 'stationnement',
      ...live,
      timeoutAt: live.endsAt + PARKING_GRACE_MS,
      actions: [
        { id: 'voiture', label: 'Retour à la voiture' },
        // Zelo ne paie pas le stationnement : « Prolonger » ouvre le minuteur (décision du 13/12).
        { id: 'prolonger', label: 'Prolonger' },
      ],
    });
  }, [parking.timer]);
  const onParkingAction = useEffectEvent((action: string) => {
    if (action === 'voiture' && parked.car) walkTo(parked.car);
    else if (action === 'prolonger') setCarOpen(true);
  });
  useEffect(() => onLiveAction('stationnement', onParkingAction), []);
  /** Nouvelle place ou voiture repartie : l'ancien minuteur ne vaut plus. */
  const park = (at: LatLon, place?: ParkPlace) => {
    parking.stop();
    parked.park(at, place);
    if (place) return;
    // Garé sans destination connue : le parking couvert le plus proche, si le réseau répond.
    getParkings(around(at, 0.002)).then((list) => {
      const p = nearestCovered(at, list);
      if (p) parked.locate(at, { name: p.name || 'Parking', covered: true });
    }, () => {});
  };
  /** Fiche voiture ouverte sur la saisie du niveau, de la place et de la note (#162). */
  const [carEdit, setCarEdit] = useState(false);
  /** Zones à faibles émissions autour de la destination du trajet en cours. */
  // Rangées avec leur destination : celles du trajet précédent ne s'affichent pas le temps de la requête.
  const [zonesDe, setZonesDe] = useState<{ pour: Place; zones: Zone[] } | null>(null);
  const destination = trip?.destination;
  const zones = zonesDe && zonesDe.pour === destination ? zonesDe.zones : [];
  useEffect(() => {
    if (!destination) return;
    const ctl = new AbortController();
    getZones(around(destination, 0.05), ctl.signal).then(
      (z) => setZonesDe({ pour: destination, zones: z }),
      () => setZonesDe({ pour: destination, zones: [] }),
    );
    return () => ctl.abort();
  }, [destination]);
  // Trajet rejoué (#362) : la carte et la flèche suivent la position du guidage, le GPS du téléphone ne bouge pas.
  const [demo] = useStored(CLE_DEMO, false);
  const rejoue = demoPermise && demo && trip?.phase === 'drive';
  const [positionDemo, setPositionDemo] = useState<Fix | null>(null);
  // Guidage sur la carte en voiture et à pied ; en tram, une carte d'horaires suffit.
  const guiding = trip !== null && (trip.phase === 'drive' || trip.phase === 'walk');
  // En voiture, le cap GPS (le téléphone est fixé n'importe comment) ; à pied, la boussole (le cap GPS est trop bruité à 5 km/h).
  const tracking: TrackUserLocation | undefined = guiding
    ? following && !rejoue
      ? trip.phase === 'walk'
        ? 'heading'
        : 'course'
      : undefined
    : trip
      ? undefined
      : (homeTracking ?? undefined);

  const data = useMapData(trip || !category ? null : PLACE[category]);
  // Sans réseau, dans une zone gardée (#370) : le style vise les tuiles de cette version-là.
  const reseau = useReseau();
  useAttenteWifi(reseau.wifi);
  const cartes = useCartes();
  const horsLigne = reseau.horsLigne || data.status === 'offline';
  const gardee = cartes.find((x) => x.prete && contient(x.bornes, at(center)))?.version ?? null;
  const version = horsLigne ? gardee : null;
  const style = useMemo(() => mapStyle(dark, version), [dark, version]);
  // Proposée une fois, au retour du réseau, après une vraie coupure là où aucune carte n'est gardée.
  const [carteProposee, setCarteProposee] = useStored<'non' | 'oui' | 'vue'>('zelo.hors-ligne.proposee', 'non');
  const coupure = useRef<number | null>(null);
  useEffect(() => {
    if (reseau.horsLigne) {
      if (!gardee) coupure.current ??= Date.now();
      return;
    }
    if (carteProposee === 'non' && coupureNotable(coupure.current, Date.now())) setCarteProposee('oui');
    coupure.current = null;
  }, [reseau.horsLigne, gardee, carteProposee, setCarteProposee]);
  const live = useLive(data.upsertReport, data.removeReport, data.reloadReports);
  const [reportId, setReportId] = useState<number | null>(null);
  const openReport = data.reports.find((r) => r.id === reportId) ?? null;
  // Pendant le guidage, la position vient du suivi précis de Guidance : pas de second abonnement.
  const location = useUserLocation(!guiding);
  // #373 : au-dessus de 10 km/h, la recherche passe à la voix.
  const enRoulant = useEnRoulant(location.allure);
  // Boussole pour le faisceau de la position, hors guidage seulement (le guidage suit le cap GPS).
  const compass = useCompass(location.granted && !guiding);
  /** Dernière position du guidage (un ref : la carte ne se redessine pas à chaque position). */
  const guideFix = useRef<{ at: Fix; road: RoadKind } | null>(null);
  // Mode caméra du guidage (#129) : choisi une fois, gardé pour les trajets suivants.
  const [modeCamera, setModeCamera] = useStored(CLE_CAMERA, false);
  const vueCamera = guiding && trip?.phase === 'drive' && modeCamera && cameraGuidage;
  const [reglageCamera, setReglageCamera] = useState(false);
  const [infoCamera, setInfoCamera] = useState<string | null>(null);
  useEffect(() => {
    if (!infoCamera) return;
    const t = setTimeout(() => setInfoCamera(null), 6000);
    return () => clearTimeout(t);
  }, [infoCamera]);
  /** Position figée à l'ouverture de la feuille de signalement, prise du guidage s'il est en cours. */
  const [reportFrom, setReportFrom] = useState<LatLon | null>(null);
  /** Route et cap au moment de signaler : ils placent une zone de danger (ADR 0027). */
  const [reportCtx, setReportCtx] = useState<ReportContext>({});

  const select =
    (kind: Selection['kind']): NonNullable<GeoJSONSourceProps['onPress']> =>
    (e) => {
      e.stopPropagation();
      const id = e.nativeEvent.features[0]?.properties?.id;
      const next =
        kind === 'fuel'
          ? pick(kind, data.fuel, id)
          : kind === 'charge'
            ? pick(kind, data.charge, id)
            : pick(kind, data.parkings, id);
      if (next) setSelection(next);
    };

  const locate = async () => {
    if (guiding) return setFollowing(true);
    if (homeTracking === 'heading') {
      setHomeTracking('default');
      return void camera.current?.setStop({ bearing: 0, duration: 400 });
    }
    if (homeTracking) return setHomeTracking('heading');
    if (await location.locate().catch(() => null)) setHomeTracking('default');
  };

  const fuel: Fuel = carteFuel ?? combustion?.fuel ?? 'Gazole';
  const depuis = location.position ?? { lat: center[1], lon: center[0] };
  const moins = category === 'carburant' ? (moinsChere(data.fuel, fuel, now, depuis)?.id ?? null) : null;
  const pourTonPleinLignes =
    category === 'carburant'
      ? pourTonPlein(data.fuel, { fuel, plein, litresPer100: combustion?.fuel === fuel ? combustion.litresPer100 : (FUELS.find((f) => f.fuel === fuel)?.litresPer100 ?? 6.5), depuis, now })
      : [];
  const here = location.position
    ? { ...location.position, source: 'gps' as const }
    : { lat: center[1], lon: center[0], source: 'carte' as const };

  const flash = (message: string) => {
    setNotice(message);
    setTimeout(() => setNotice((n) => (n === message ? null : n)), 4000);
  };

  useCarEvents(parked.car, (a) => {
    if (a.kind === 'freed') {
      parking.stop();
      parked.forget();
      setFreed({ ...a.at, since: a.since });
      return;
    }
    // Pendant le guidage (et à pied ou en tram après l'arrivée), l'arrivée enregistre déjà la
    // voiture au bon endroit : la déconnexion ne doit ni la déplacer ni ouvrir une feuille.
    const phase = trips.trip?.phase;
    if (phase && phase !== 'preview') return;
    const from = a.via === 'bluetooth' ? 'Voiture déconnectée' : 'Android Auto déconnecté';
    if (a.kind === 'park') {
      park(a.at);
      flash(`${from}. Emplacement de la voiture enregistré.`);
    } else {
      flash(`${from}. Emplacement de la voiture à indiquer.`);
      setCarOpen(true);
    }
  });

  const outbox = useOutbox(data.upsertReport);
  const confirmations = useConfirmations();
  // « Elle marche ? » (#160) : posée une fois, garé à la borne visée. Les points sont chargés dès le
  // départ, pour pouvoir répondre sans réseau (parking souterrain).
  const [ask, setAsk] = useState<ChargeStation | null>(null);
  /** Signalement envoyé, ou gardé jusqu'au retour du réseau. */
  /** Signalements envoyés depuis ce téléphone (session) : jamais de « toujours là ? » à leur auteur. */
  const [mine, setMine] = useState<ReadonlySet<number>>(new Set());
  const sendReport = async (kind: ReportKind, lat: number, lon: number, ctx?: ReportContext) => {
    const r = await outbox.send(kind, lat, lon, ctx);
    if (r) {
      data.upsertReport(r);
      setMine((m) => new Set(m).add(r.id));
    }
    else flash('Pas de réseau. Signalement envoyé à son retour, abandonné après 15 min.');
    return r;
  };

  const reportFreed = (at: LatLon) =>
    sendReport('place_liberee', at.lat, at.lon).then(
      (r) => {
        setFreed(null);
        if (r) flash('Place signalée libre');
      },
      () => flash('Signalement refusé. Nouvel essai possible dans un instant.'),
    );

  /** Parkings et bornes autour de la destination, et parkings relais : les arrêts possibles. */
  const optionsFor = (place: Place, de: LatLon | null = location.position) => {
    const box = around(place, 0.012);
    // Tous véhicules : changer de véhicule dans l'aperçu ne relance pas la recherche des arrêts.
    return Promise.all([
      getParkings(box).catch(() => []),
      getParkings(box, undefined, 'moto').catch(() => []),
      getParkings(box, undefined, 'bike').catch(() => []),
      getChargeStations(box).catch(() => []),
      getParkRides(place, de).catch(() => []),
    ]).then(([cars, motos, bikes, charge, relays]) =>
      // Une borne réservée aux clients, ou sans prise pour la voiture, n'est pas un arrêt à proposer.
      targets(place, [...cars, ...motos, ...bikes], charge.filter((b) => !b.reserved && fitsCar(b.sockets, ev?.ports)), relays, profil?.hauteur ?? null),
    );
  };

  /** Destination choisie : aperçu du trajet, avec les parkings et bornes autour d'elle. */
  const goTo = (place: Place, origine: Place | null = null) => {
    setRecents((list) => pushRecent(list, place));
    return startTrip(place, optionsFor(place, origine ?? undefined), origine);
  };

  /** « Y aller » depuis la fiche d'un lieu : on s'y arrête, sans proposer d'autre parking. */
  const goToSelection = (s: Selection) => {
    setSelection(null);
    const place = { id: `${s.kind}-${s.item.id}`, lat: s.item.lat, lon: s.item.lon, detail: '' };
    if (s.kind === 'fuel') {
      const name = s.item.address || 'Station-service';
      return startTrip({ ...place, name, label: name, detail: s.item.city }, [{ kind: 'dropoff' }]);
    }
    const name = s.kind === 'parking' ? s.item.name || 'Parking' : stationName(s.item.name, s.item.operator);
    const stop: TripTarget = s.kind === 'parking' ? { kind: 'parking', item: s.item, walk: 0 } : { kind: 'charge', item: s.item, walk: 0 };
    return startTrip({ ...place, name, label: name }, [stop]);
  };

  /** Le point de départ : celui qui est choisi, sinon la position et son cap. null : position introuvable. */
  const partirDe = async (origine: Place | null): Promise<Fix | null> => {
    if (origine) return { lat: origine.lat, lon: origine.lon };
    const from = await location.locate().catch(() => null);
    return from && { ...from, heading: location.heading() };
  };

  /** L'aperçu s'ouvre aussitôt ; le calcul part dès la position connue, pendant que les arrêts possibles se cherchent. */
  const startTrip = async (place: Place, options: TripTarget[] | Promise<TripTarget[]>, origine: Place | null = null) => {
    setHomeTracking(null);
    setMoved(false);
    setCherche(null);
    const token = trips.open(place, origine);
    const from = await partirDe(origine);
    if (!from) {
      trips.cancel(token);
      return flash('Position introuvable. La localisation doit être activée.');
    }
    void trips.start(token, from, place, options, origine);
  };

  /** Un bout du trajet change : l'autre reste, et l'arrêt déjà choisi pour cette arrivée aussi. */
  const relier = (origine: Place | null, place: Place) =>
    startTrip(place, place.id === ID_POSITION ? [{ kind: 'dropoff' }] : trip?.destination.id === place.id && trip.options.length === 1 ? trip.options : optionsFor(place, origine ?? undefined), origine);
  const changer = (quoi: Extremite, p: Place | null) => {
    if (!trip) return;
    if (quoi === 'depart') return void relier(p, trip.destination);
    if (p) return void relier(trip.origine, p);
    if (location.position) void relier(trip.origine, maPosition(location.position));
  };
  const inverser = () => {
    const r = trip && inverse(trip.origine, trip.destination, location.position);
    if (!r) return;
    setTours((n) => n + 1);
    void relier(r.origine, r.destination);
  };

  // « Quand partir » (#344) : l'heure de départ du prochain rendez-vous, sur l'accueil.
  const { suggestion: partir, rdvs } = usePartir(location.position, optionsFor);
  useRappelDepart(partir, rdvs, goTo, (cle) => setEcartes((l) => ecarter(l, cle, Date.now())));
  /** Un trajet se répète : l'accueil proposera de lire l'agenda, sauf s'il est déjà permis. */
  const proposerAgenda = (nom: string, quand: string) =>
    void Calendar.getCalendarPermissions().then(
      (p) => setDemande(p.granted ? 'oui' : { nom, habitude: quand }),
      () => {},
    );
  const lireAgenda = async () => {
    const { granted } = await Calendar.requestCalendarPermissions().catch(() => ({ granted: false }));
    setDemande(granted ? 'oui' : 'non');
    if (granted && reglagesPartir.rappel) void preparerRappels();
    if (granted) router.push('/reglages/agendas');
    else flash('Agenda non autorisé, modifiable dans les réglages du téléphone');
  };

  // L'accueil (maquette premium.html V5) : une seule chose en grand, Maison et Travail, trois réponses.
  const versLesLieux = useMemo(
    () => [
      ...(['maison', 'travail'] as const).flatMap((k) => (lieux[k] ? [{ id: k, lat: lieux[k].lat, lon: lieux[k].lon }] : [])),
      ...(recherche ? recents.slice(0, 4) : []),
    ],
    [lieux, recents, recherche],
  );
  const durees = useDurees(trip ? null : location.position, versLesLieux);
  const autour = useAutour(trip ? null : depuis, now);
  const reponses = useMemo(
    () => ({
      carburant: autour.fuel ? reponseCarburant(autour.fuel, { code: fuel, nom: fuelLabel(fuel) }, depuis, now) : undefined,
      stationnement: autour.parkings ? reponseParking(autour.parkings, depuis) : undefined,
      recharge: autour.charge ? reponseBorne(autour.charge, ev?.ports, depuis) : undefined,
    }),
    // `depuis` est refait à chaque rendu : ses coordonnées suffisent.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [autour, fuel, depuis.lat, depuis.lon, now, ev],
  );
  const modifierLieu = (k: keyof Lieux) => router.push({ pathname: '/reglages/lieux', params: { lieu: k } });
  const allerLieu = (k: keyof Lieux) => {
    const l = lieux[k];
    if (!l) return modifierLieu(k);
    const place = lieuEnregistre(k, l);
    void startTrip(place, optionsFor(place));
  };
  /** Une réponse touchée montre d'où elle vient : la carte s'ouvre à plat, autour de soi. */
  const montrer = (k: Category) => {
    setCategory(k);
    void camera.current?.setStop({ center: [depuis.lon, depuis.lat], zoom: 13.5, pitch: 0, bearing: 0, duration: 700 });
  };
  const fermerCategorie = () => {
    setCategory(null);
    vueAccueil(depuis);
  };
  const voiture = parked.car;
  const voitureGaree = voiture
    ? [voiture.place ?? 'Emplacement enregistré', voiture.level != null ? (voiture.level === 0 ? 'rez-de-chaussée' : `niveau\u00a0${levelLabel(voiture.level)}`) : null, voiture.spot ? `place\u00a0${voiture.spot}` : null]
        .filter(Boolean)
        .join(', ')
    : null;
  const tete = ((): Tete | null => {
    const en = (secondes: number) => {
      const t = formatDuration(secondes);
      return t.endsWith(' min') ? { chiffre: t.slice(0, -4), unite: 'min' } : { chiffre: t, unite: '' };
    };
    // Sans réseau, « Y aller » n'aboutirait pas : seule la voiture garée reste proposée.
    if (partir && !reseau.horsLigne) {
      const depart = partir.depart <= now ? 'Départ conseillé maintenant' : `Départ à ${formatClock(new Date(partir.depart))}`;
      const arrivee = `arrivée à ${formatClock(new Date(partir.door + Math.max(0, now - partir.depart)))}`;
      const { place, depuis: origine } = partir.rdv;
      const loin = origine && !surPlace(origine, location.position) ? origine : null;
      return {
        ...en((partir.door - partir.depart) / 1000),
        nom: place.name,
        detail: `${loin ? `Depuis ${loin.name}. ` : ''}${depart}, ${arrivee}`,
        action: loin ? 'Voir' : 'Y aller',
        onPress: () => goTo(place, loin),
      };
    }
    const k = versOu(lieux, location.position, new Date(now));
    const d = k && durees[k];
    if (k && d && !reseau.horsLigne) return { ...en(d.secondes), nom: NOM_LIEU[k], detail: `Arrivée à ${formatClock(new Date(now + d.secondes * 1000))}`, action: 'Y aller', onPress: () => allerLieu(k) };
    // À moins de 100 m, la voiture est sous les yeux.
    const m = voiture && location.position ? distance(location.position, voiture) : 0;
    if (voitureGaree && m > 100) return { chiffre: String(walkingMinutes(m)), unite: 'min à pied', nom: 'Voiture', detail: voitureGaree, action: 'Retrouver', onPress: () => setCarOpen(true) };
    return null;
  })();
  const proposition: Proposition | null =
    demande !== null && typeof demande === 'object'
      ? {
          titre: 'Heure de départ conseillée',
          detail: `Trajet vers ${demande.nom} ${demande.habitude}. Heure calculée à partir de l’horaire et de l’adresse des rendez-vous, jamais de leur titre.`,
          oui: 'Choisir les agendas',
          non: 'Pas maintenant',
          onOui: lireAgenda,
          onNon: () => setDemande('non'),
        }
      : voiture?.covered && !voiture.asked && !partir
        ? {
            titre: `Voiture garée, ${voiture.place ?? 'parking couvert'}`,
            detail: 'Niveau et place à préciser, pour la retrouver même sans réseau.',
            oui: 'Préciser',
            non: 'Plus tard',
            onOui: () => {
              setCarEdit(true);
              setCarOpen(true);
            },
            onNon: parked.later,
          }
        : carteProposee === 'oui' && !reseau.horsLigne
          ? {
              titre: 'Garder la carte de cette zone ?',
              detail: 'Le réseau a manqué ici. La carte s’affichera même sans lui.',
              oui: 'Choisir la zone',
              non: 'Non merci',
              onOui: () => {
                setCarteProposee('vue');
                router.push('/reglages/hors-ligne-zone');
              },
              onNon: () => setCarteProposee('vue'),
            }
          : null;

  const vueAccueil = (p: LatLon) =>
    void camera.current?.setStop({ center: [p.lon, p.lat], ...VUE_ACCUEIL, padding: { ...NO_PADDING, top: insets.top, bottom: panelHeight }, duration: 1200 });
  // La carte s'ouvre sur soi, inclinée sur la ville, et y revient après un trajet ; ensuite, elle reste où on la laisse.
  const centree = useRef(false);
  useEffect(() => {
    if (trip) centree.current = false;
    else if (!centree.current && location.position && panelHeight > 0) {
      centree.current = true;
      vueAccueil(location.position);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.position, trip, panelHeight > 0]);

  // Aperçu : la carte cadre tous les itinéraires au-dessus de la feuille.
  const routesKey = trip?.phase === 'preview' ? trip.routes.length + ':' + (trip.routes[0]?.distance ?? 0) : '';
  const fit = () => {
    if (!trip || trip.phase !== 'preview' || trip.routes.length === 0) return;
    const lines = [...trip.routes.map((r) => r.coordinates), ...(trip.walk ? [trip.walk.coordinates] : [])];
    camera.current?.fitBounds(bounds(...lines), {
      padding: { top: insets.top + HAUTEUR_EXTREMITES + 64, bottom: panelHeight + 40, left: 48, right: 48 },
      pitch: 0,
      bearing: 0,
      duration: 700,
    });
  };
  // Recadrage quand les itinéraires ou la hauteur de la feuille changent, sauf si la carte a été déplacée
  // à la main ou si les options la recouvrent.
  useEffect(() => {
    if (!moved && panelHeight < height * 0.6) fit();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routesKey, panelHeight]);
  const overview = () => {
    fit();
    setMoved(false);
  };

  // Guidage : vue inclinée prise derrière la voiture, qui se trouve aux trois quarts bas de l'écran
  // pour montrer la route devant ; la marge haute décale le point suivi vers le bas. Pendant un signalement,
  // la voiture remonte au-dessus de la feuille.
  // En sortant du guidage, la marge est retirée (l'aperçu cadre avec la sienne).
  const wasGuiding = useRef(false);
  useEffect(() => {
    if (guiding) {
      void camera.current?.setStop({ ...vueGuidage(trip?.phase, height, reporting), duration: reporting ? 300 : 600 });
    } else if (wasGuiding.current) {
      void camera.current?.setStop({ padding: NO_PADDING, duration: 300 });
    }
    wasGuiding.current = guiding;
  }, [guiding, trip?.phase, height, reporting]);
  // Trajet rejoué : même vue, déplacée à la main d'une position à l'autre. Tout est redonné, un arrêt remplaçant le précédent.
  useEffect(() => {
    if (!rejoue || !following || !positionDemo) return;
    void camera.current?.setStop({
      center: [positionDemo.lon, positionDemo.lat],
      bearing: positionDemo.heading ?? undefined,
      ...vueGuidage(trip?.phase, height, reporting),
      duration: 1000,
      easing: 'linear',
    });
  }, [rejoue, following, positionDemo, trip?.phase, height, reporting]);

  const arrive = (at: LatLon) => {
    if (!trip) return;
    if (trip.phase === 'drive' && trip.target.kind === 'charge') setAsk(trip.target.item);
    if (trip.phase === 'drive' && trip.target.kind !== 'dropoff') {
      // Seule la voiture est retenue : un vélo ou une moto garés ne la remplacent pas.
      const car = trips.vehicle === 'car';
      const t = trip.target;
      if (car) rappelArrivee(`Voiture garée : ${finEnVoiture(trip).nom}`);
      if (car) park(at, t.kind === 'parking' ? { name: t.item.name || 'Parking', covered: isCovered(t.item.kind) } : undefined);
      trips.parked();
      if (!trip.walk && trip.target.kind !== 'parkride') flash(car ? 'Arrivée. Emplacement de la voiture enregistré.' : 'Arrivée');
      return;
    }
    if (trip.phase === 'drive' && trips.vehicle === 'car') rappelArrivee(`Arrivée : ${trip.destination.name}`);
    trips.end();
    flash('Arrivée');
  };

  const askPoints = useChargePoints(trip?.target.kind === 'charge' ? trip.target.item.id : (ask?.id ?? null));
  const askPoint = ask ? pointToConfirm(askPoints ?? []) : null;

  const top = insets.top + espace[2];
  const route = trip?.routes[trip.selected];
  const apercu = trip?.phase === 'preview';
  /** Sous ce qui est posé en haut : les catégories sur l'accueil, le départ et l'arrivée en aperçu. */
  const sousLeHaut = apercu ? top + HAUTEUR_EXTREMITES + espace[2] : trip || !category ? top : top + 52;

  return (
    <View style={styles.fill}>
      <Map
        style={styles.fill}
        mapStyle={style}
        logo={false}
        compass
        compassPosition={{ top: top + (apercu ? HAUTEUR_EXTREMITES + espace[3] : 100), right: espace[4] }}
        onRegionDidChange={(e) => {
          // Aucun état React à chaque mouvement : la carte qui suit la voiture ne redessine pas l'écran.
          const { bounds, center: next, userInteraction, pitch, zoom } = e.nativeEvent;
          zoomRef.current = zoom;
          setTilted(pitch >= 30);
          if (userInteraction && trip?.phase === 'preview') setMoved(true);
          if (userInteraction && rejoue) setFollowing(false);
          data.look(bounds);
          if (distance(at(center), at(next)) > 300) setCenter(next);
        }}
      >
        <Camera
          ref={camera}
          initialViewState={{ center, ...VUE_ACCUEIL }}
          minZoom={3.5}
          maxZoom={19}
          trackUserLocation={tracking}
          onTrackUserLocationChange={(e) => {
            // La carte déplacée à la main : on arrête de suivre.
            if (e.nativeEvent.trackUserLocation !== null) return;
            if (guiding) setFollowing(false);
            else setHomeTracking(null);
          }}
        />
        {!trip && category === 'stationnement' && <ParkingLayer parkings={data.parkings} hauteur={profil?.hauteur ?? null} c={c} onPress={select('parking')} />}
        {!trip && category === 'carburant' && (
          <FuelLayer stations={data.fuel} fuel={fuel} mode={mode} plein={plein} moins={moins} now={now} c={c} onPress={select('fuel')} />
        )}
        {!trip && category === 'recharge' && <ChargeLayer stations={data.charge} ports={ev?.ports} now={now} c={c} onPress={select('charge')} />}
        {trip && route && (
          <RouteLayer
            routes={trip.phase === 'preview' ? trip.routes : [route]}
            selected={trip.phase === 'preview' ? trip.selected : 0}
            walk={trip.phase === 'drive' || trip.phase === 'preview' ? trip.walk : null}
            c={c}
            durations={trip.phase === 'preview' && trip.routes.length > 1 ? trip.routes.map((r) => r.duration + (afterDrive(trip, r, trip.depart ?? now) ?? 0)) : undefined}
            onSelect={trip.phase === 'preview' ? trips.select : undefined}
          />
        )}
        {trip && route?.controls && trip.phase === 'drive' && <ControlLayer controls={route.controls} />}
        {trip && route && (trip.phase === 'preview' || trip.phase === 'drive') && <ZoneLayer route={route} reports={data.reports} />}
        {trip && route?.toll?.stops && (trip.phase === 'preview' || trip.phase === 'drive') && <TollLayer stops={route.toll.stops} c={c} />}
        <ReportLayer
          reports={data.reports}
          pause={horsLigne}
          onPress={(e) => {
            e.stopPropagation();
            const id = e.nativeEvent.features[0]?.properties?.id;
            if (typeof id === 'number') setReportId(id);
          }}
        />
        <PinImages dark={dark} />
        {/* En voiture, la flèche 3D au-dessus du tracé et des panneaux ; sinon le point bleu. */}
        {location.granted &&
          (trip?.phase === 'drive' && route ? (
            <DrivingPuck initialCourse={segmentBearing(route.coordinates, 0) ?? 0} rejouee={rejoue ? positionDemo : null} />
          ) : (
            <HomePuck heading={compass} color={c.action} />
          ))}
        {trip && trip.target.kind !== 'dropoff' && (trip.phase === 'preview' || trip.phase === 'drive') && (
          <StopMarker target={trip.target} c={c} />
        )}
        {trip?.origine && <DepartMarker at={trip.origine} c={c} />}
        {trip && <DestinationMarker at={trip.destination} />}
        {parked.car && <CarMarker at={parked.car} c={c} onPress={() => setCarOpen(true)} />}
      </Map>

      {/* La ville s'efface vers l'horizon, et l'heure du téléphone reste lisible. */}
      {!trip && tilted && (
        <View
          pointerEvents="none"
          style={[styles.brume, { height: insets.top + 96, backgroundImage: `linear-gradient(to bottom, ${c.fond.surface}E6, ${c.fond.surface}00)` }]}
        />
      )}

      {!guiding && (
        <StatusPill status={reseau.horsLigne ? 'offline' : data.status === 'zoom-out' && !category ? 'idle' : data.status} carteGardee={gardee !== null} live={live} notice={notice} onPreciser={location.approximative ? location.preciser : null} horsZone={horsZone && !trip} c={c} top={sousLeHaut} onRetry={data.reload} />
      )}
      {!trip && category && !recherche && <Filters value={category} onChange={(k) => (k ? montrer(k) : fermerCategorie())} fuel={fuelLabel(fuel)} c={c} top={top} />}

      {trip && apercu && !cherche && !etapesOuvertes && (
        <ExtremitesCarte
          c={c}
          top={top}
          depart={trip.origine?.name ?? 'Ma position'}
          arrivee={trip.destination.name}
          tours={tours}
          onRetour={trips.end}
          onChanger={setCherche}
          onInverser={inverser}
        />
      )}

      {vueCamera && (
        <VueCamera
          onReglage={setReglageCamera}
          onIndisponible={(m) => {
            setModeCamera(false);
            setInfoCamera(m);
          }}
        />
      )}

      {!trip && !recherche && location.granted && <CompteurAccueil c={c} bottom={panelHeight + espace[3]} />}

      {!(trip ? cherche || etapesOuvertes : recherche) && <View style={[styles.mapButtons, { bottom: (guiding ? 104 + insets.bottom : panelHeight) + espace[3] }]} pointerEvents="box-none">
        {trip?.phase !== 'preview' && (
          <MapButton
            c={c}
            label="Signaler un événement"
            onPress={async () => {
              // Sans autorisation, signaler est le geste qui la justifie : on la demande ici, pas au lancement.
              const g = guiding ? guideFix.current : null;
              const from = guiding ? (g && { lat: g.at.lat, lon: g.at.lon }) : location.granted ? null : await location.locate().catch(() => null);
              setReportFrom(from);
              setReportCtx(g ? { road: g.road, heading: g.at.heading != null ? Math.round(g.at.heading) % 360 : undefined } : {});
              setReporting(true);
            }}
          >
            <SymbolView name={{ ios: 'exclamationmark.triangle.fill', android: 'warning' }} tintColor="#E8A10C" size={22} />
          </MapButton>
        )}
        {!guiding && (
          <MapButton
            c={c}
            label={tilted ? 'Vue à plat' : 'Vue en 3D'}
            onPress={() => {
              setMoved(trip?.phase === 'preview');
              // 60° : le plafond de MapLibre sur Android (#228).
              void camera.current?.setStop(
                tilted ? { pitch: 0, bearing: 0, duration: 600 } : { pitch: 60, zoom: Math.max(zoomRef.current, 16.5), duration: 700 },
              );
            }}
          >
            <Text style={[styles.troisD, { color: tilted ? c.action : c.texte.principal }]}>3D</Text>
          </MapButton>
        )}
        {trip?.phase === 'preview' && moved && (
          <MapButton c={c} label="Vue d’ensemble du trajet" onPress={overview}>
            <SymbolView name={{ ios: 'arrow.up.left.and.arrow.down.right', android: 'fit_screen' }} tintColor={c.action} size={22} />
          </MapButton>
        )}
        {guiding && trip?.phase === 'drive' && cameraGuidage && (
          <MapButton c={c} label={modeCamera ? 'Revenir à la carte' : 'Vue caméra'} onPress={() => setModeCamera(!modeCamera)}>
            <SymbolView name={modeCamera ? { ios: 'map', android: 'map' } : { ios: 'camera', android: 'photo_camera' }} tintColor={c.action} size={22} />
          </MapButton>
        )}
        {(!guiding || (!following && !vueCamera)) && (
          <MapButton c={c} label={guiding ? 'Reprendre le suivi' : LOCATE[homeTracking ?? 'none'].label} onPress={locate}>
            <SymbolView name={guiding ? LOCATE.none.icon : LOCATE[homeTracking ?? 'none'].icon} tintColor={c.action} size={22} />
          </MapButton>
        )}
      </View>}

      {guiding && route && trip ? (
        <Guidance
          route={route}
          reports={data.reports}
          mine={mine}
          onVoted={(r, removed) => (removed ? data.removeReport(r.id) : data.upsertReport(r))}
          phase={trip.phase === 'walk' ? 'walk' : 'drive'}
          target={trip.target}
          arrivee={finEnVoiture(trip)}
          c={c}
          top={top}
          bottomInset={insets.bottom}
          rerouting={trip.loading}
          stale={trip.stale}
          onReroute={trips.reroute}
          onFix={(at, road) => {
            guideFix.current = { at, road };
            if (rejoue) setPositionDemo(at);
          }}
          onArrive={arrive}
          onClose={trips.end}
          camera={vueCamera}
          infoCamera={reglageCamera ? 'reglage' : infoCamera}
        />
      ) : (
        <View onLayout={(e) => setPanelHeight(e.nativeEvent.layout.height)} style={styles.panelMeasure} pointerEvents="box-none">
          {trip?.phase === 'transit' && trip.target.kind === 'parkride' ? (
            <TransitCard relay={trip.target.relay} destination={trip.destination} c={c} bottomInset={insets.bottom} onAlighted={trips.alighted} onClose={trips.end} />
          ) : trip && apercu && cherche ? (
            <ExtremiteRecherche
              key={cherche}
              c={c}
              haut={insets.top}
              bottomInset={insets.bottom}
              quoi={cherche}
              near={{ lat: center[1], lon: center[0] }}
              position={location.position}
              avecPosition={cherche === 'depart' ? trip.destination.id !== ID_POSITION : trip.origine !== null && location.position !== null}
              lieux={lieux}
              recents={recents}
              onPosition={() => changer(cherche, null)}
              onLieu={(k) => lieux[k] && changer(cherche, lieuEnregistre(k, lieux[k]))}
              onChoisir={(p) => {
                setRecents((list) => pushRecent(list, p));
                changer(cherche, p);
              }}
              onFermer={() => setCherche(null)}
            />
          ) : trip ? (
            <TripPanel
              trip={trip}
              reports={data.reports}
              c={c}
              bottomInset={insets.bottom}
              avoid={trips.avoid}
              vehicle={trips.vehicle}
              zones={zones}
              onSelect={trips.select}
              onGo={(i) => {
                guideFix.current = null;
                setFollowing(true);
                const d = trip.destination;
                const t = { at: Date.now(), place: { lat: d.lat, lon: d.lon } };
                if (demande === null && repeated(trajets, t.place, t.at)) proposerAgenda(d.name, habitude(trajets, t.place, t.at));
                setTrajets((h) => pushTrajet(h, t));
                trips.go(i);
              }}
              onChange={async (change) => {
                const from = await partirDe(trip.origine);
                if (from) trips.update(from, change);
              }}
              onPrevoir={(dureeS, arret) => setPrevoir({ dureeS, arret })}
              surPlace={surPlace(trip.origine, location.position)}
              haut={insets.top}
              onPlein={setEtapesOuvertes}
            />
          ) : (
            <HomePanel
              c={c}
              haut={insets.top}
              bottomInset={insets.bottom}
              near={{ lat: center[1], lon: center[0] }}
              position={location.position}
              tete={tete}
              proposition={proposition}
              parking={parkingLabel}
              lieux={lieux}
              recents={recents}
              durees={durees}
              reponses={reponses}
              voiture={voitureGaree ?? 'Enregistrer son emplacement'}
              onSelect={goTo}
              onLieu={allerLieu}
              onModifier={modifierLieu}
              onVider={() => setRecents([])}
              onCategorie={montrer}
              onVoiture={() => setCarOpen(true)}
              onPlein={setRecherche}
              enRoulant={enRoulant}
              horsLigne={reseau.horsLigne}
              encart={
                category === 'carburant' && (
                  <PourTonPlein lignes={pourTonPleinLignes} fuel={fuel} now={now} c={c} onChanger={() => setChoixCarburant(true)} onOpen={(item) => setSelection({ kind: 'fuel', item })} />
                )
              }
            />
          )}
        </View>
      )}

      <CarburantSheet
        isPresented={choixCarburant}
        fuel={fuel}
        mode={mode}
        onMode={setMode}
        onChoose={(f) => {
          // Le carburant de la voiture : on revient à « celui de Ton véhicule », qui suit ses changements.
          setCarteFuel(f === combustion?.fuel ? null : f);
          setChoixCarburant(false);
        }}
        onDismiss={() => setChoixCarburant(false)}
      />
      <PlaceSheet
        selection={selection}
        nearby={data.charge}
        fuelNearby={data.fuel}
        from={location.position}
        onDismiss={() => setSelection(null)}
        onGo={goToSelection}
        onReport={(kind, lieu) => {
          setSelection(null);
          sendReport(kind, lieu.lat, lieu.lon).then(
            (r) => r && flash('Signalement envoyé'),
            () => flash('Signalement refusé. Nouvel essai possible dans un instant.'),
          );
        }}
      />
      <CarSheet
        isPresented={carOpen}
        onDismiss={() => {
          setCarOpen(false);
          setCarEdit(false);
        }}
        car={parked.car}
        me={location.position}
        heading={compass}
        editing={carEdit}
        onEdit={setCarEdit}
        onDetails={(d) => {
          parked.details(d);
          setCarEdit(false);
        }}
        here={here}
        onPark={async (at) => {
          // Sans autorisation, noter sa voiture est le geste qui la justifie : sinon, le centre de la carte.
          const gps = location.granted ? null : await location.locate().catch(() => null);
          park(gps ?? at);
        }}
        onForget={parked.forget}
        parking={parking}
        now={now}
        freed={freed && now - freed.since < FREED_FOR_MS ? freed : null}
        onReportFreed={reportFreed}
        onShow={(car) => {
          setCarOpen(false);
          camera.current?.flyTo({ center: [car.lon, car.lat], zoom: 17, duration: 800 });
        }}
      />
      <PrevoirSheet
        place={prevoir && trip ? trip.destination : null}
        depuis={trip?.origine ?? null}
        dureeS={prevoir?.dureeS ?? 0}
        arret={prevoir?.arret ?? ''}
        onSave={(porte) => {
          if (!trip) return;
          const { destination: place, origine } = trip;
          setPrevus((l) => [...prevusAVenir(l, Date.now()), { id: String(Date.now()), place: place.id === ID_POSITION ? { ...place, name: 'Position enregistrée' } : place, depuis: origine ?? undefined, porte }]);
          if (reglagesPartir.rappel) void preparerRappels();
          flash(`Trajet prévu ${jour(porte, Date.now())} à ${formatClock(new Date(porte))}`);
        }}
        onClose={() => setPrevoir(null)}
      />
      <ConfirmSheet key={ask?.id ?? ''} station={ask} point={askPoint} send={confirmations.send} onClose={() => setAsk(null)} />
      <ReportSheet
        isPresented={reporting}
        onDismiss={() => setReporting(false)}
        position={reportFrom ? { ...reportFrom, source: 'gps' } : here}
        send={(kind, lat, lon) => sendReport(kind, lat, lon, reportCtx)}
      />
      <ReportDetailSheet
        report={openReport}
        onDismiss={() => setReportId(null)}
        onVoted={(r, removed) => (removed ? data.removeReport(r.id) : data.upsertReport(r))}
      />
    </View>
  );
}

const PLACE: Record<Category, DataPlace> = { carburant: 'fuel', recharge: 'charge', stationnement: 'parkings' };

const at = ([lon, lat]: [number, number]): LatLon => ({ lat, lon });

const lieuEnregistre = (k: keyof Lieux, l: Lieu): Place => ({ id: k, name: NOM_LIEU[k], label: l.nom, detail: l.nom, lat: l.lat, lon: l.lon });

/** Zone carrée de ±`d` degrés autour d'un point. */
const around = (p: LatLon, d: number): BBox => [p.lon - d, p.lat - d * 0.66, p.lon + d, p.lat + d * 0.66];

function pick<K extends Selection['kind']>(kind: K, list: { id: string }[], id: unknown) {
  const item = list.find((x) => x.id === id);
  return item ? ({ kind, item } as Extract<Selection, { kind: K }>) : null;
}

const MESSAGES: Partial<Record<DataStatus, string>> = {
  loading: 'Chargement…',
  error: 'Connexion impossible. Réessayer',
  // Rien à toucher : l'app réessaie seule toutes les 15 s, et signaler part au retour du réseau.
  offline: 'Pas de réseau, signalements en pause',
  'zoom-out': 'Zoom insuffisant pour afficher les stations',
};

function StatusPill(props: { status: DataStatus; /** Zone gardée hors ligne. */ carteGardee: boolean; live: boolean; notice: string | null; /** Position approximative : demander l'exacte. */ onPreciser: (() => void) | null; horsZone: boolean; c: Couleurs; top: number; onRetry: () => void }) {
  const { status, carteGardee, live, notice, onPreciser, horsZone, c, top, onRetry } = props;
  // Avant tout le reste, sauf une erreur : sans position exacte, rien de ce qui suit n'est juste.
  const preciser = notice === null && status !== 'error' ? onPreciser : null;
  // Hors zone passe après le chargement et les erreurs, avant le direct : sans zone, pas de direct à attendre.
  const message = notice ?? (preciser ? 'Position approximative : activer la position exacte' : null) ?? (status === 'offline' && carteGardee ? 'Pas de réseau, carte enregistrée' : MESSAGES[status]) ?? (horsZone ? 'Seuls les prix des carburants sont disponibles ici' : live ? null : 'Signalements en direct indisponibles');
  if (!message) return null;
  return (
    <Pressable
      disabled={status !== 'error' && !preciser}
      onPress={preciser ?? onRetry}
      style={[styles.pillPosition, { top }]}
      accessibilityRole={status === 'error' || preciser ? 'button' : 'text'}
    >
      <Glass style={[styles.pill, styles.pillRow]}>
        {status === 'loading' && !notice && !preciser && <ActivityIndicator size="small" color={c.texte.secondaire} />}
        <Text style={[texte.petit, { color: status === 'error' ? c.alerte.base : preciser ? c.action : c.texte.secondaire }]}>{message}</Text>
      </Glass>
    </Pressable>
  );
}

/** Bouton de position : état actuel → icône et action proposée. */
const LOCATE = {
  none: { icon: { ios: 'location', android: 'location_searching' }, label: 'Centrer sur ma position' },
  default: { icon: { ios: 'location.fill', android: 'my_location' }, label: 'Orienter selon la boussole' },
  heading: { icon: { ios: 'location.north.line.fill', android: 'explore' }, label: 'Garder le nord en haut' },
  course: { icon: { ios: 'location.fill', android: 'my_location' }, label: 'Centrer sur ma position' },
} as const;

function MapButton(props: { c: Couleurs; label: string; onPress: () => void; children: React.ReactNode }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={props.label}
      onPress={props.onPress}
      style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}
    >
      <Glass interactive style={styles.mapButton}>
        {props.children}
      </Glass>
    </Pressable>
  );
}

/** L'accueil vu d'en haut et de biais, comme dans la maquette (60° : le plafond de MapLibre sur Android). */
const VUE_ACCUEIL = { zoom: 16.3, pitch: 58, bearing: 45 };

const NO_PADDING = { top: 0, bottom: 0, left: 0, right: 0 };
/** Où finit le trajet en voiture : le stationnement choisi et la marche qui suit, sinon la destination. */
function finEnVoiture({ target: t, walk, destination }: Trip): Arrivee {
  if (t.kind === 'dropoff') return { nom: destination.name, lieu: null };
  const apres = walk && t.kind !== 'parkride' ? `${formatDuration(walk.duration)} à pied` : undefined;
  return t.kind === 'charge'
    ? { nom: stationName(t.item.name, t.item.operator), lieu: 'recharge', apres }
    : { nom: t.item.name || 'Parking', lieu: 'parking', apres };
}

const vueGuidage = (phase: string | undefined, height: number, signale: boolean) => ({
  zoom: phase === 'walk' ? 18 : 17.5,
  pitch: 60,
  padding: { ...NO_PADDING, top: Math.round(height * (signale ? 0.12 : 0.45)) },
});

const styles = StyleSheet.create({
  brume: { position: 'absolute', top: 0, left: 0, right: 0 },
  fill: { flex: 1 },
  mapButtons: { position: 'absolute', right: espace[4], gap: espace[3] },
  mapButton: { width: 48, height: 48, borderRadius: rayon.m, alignItems: 'center', justifyContent: 'center' },
  panelMeasure: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  troisD: { fontSize: 15, fontWeight: '700', letterSpacing: 0.2 },
  pillPosition: { position: 'absolute', alignSelf: 'center' },
  pill: { paddingHorizontal: espace[4], paddingVertical: espace[2], borderRadius: rayon.pilule },
  pillRow: { flexDirection: 'row', alignItems: 'center', gap: espace[2] },
});
