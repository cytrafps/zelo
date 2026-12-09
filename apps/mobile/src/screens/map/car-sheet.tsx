import { BottomSheet, Button, Column, Host, List, ListItem, Row, Switch, Text, TextInput } from '@expo/ui';
import { useEffect, useState } from 'react';

import { getEvModels } from '@/api/zelo';
import { useStored } from '@/hooks/use-stored';
import { evName, searchModels, type EvModel } from '@/utils/ev';
import { Linking, Platform } from 'react-native';

import type { ParkedCar } from '@/hooks/use-parked-car';
import type { useParkingTimer } from '@/hooks/use-parking-timer';
import {
  formatHeure,
  inReims,
  isPaid,
  nextPaid,
  offertAlert,
  spotKey,
  ticketAlert,
  ZONES,
  maxEnd,
  type Alerte,
  type ZoneVoirie,
} from '@/utils/stationnement';
import { useParkingMemory } from '@/hooks/use-parking-memory';
import { texte, useTheme } from '@/theme';
import { formatAgo } from '@/utils/format';
import { distance, formatDistance, walkingMinutes, type LatLon } from '@/utils/geo';

type Props = {
  isPresented: boolean;
  onDismiss: () => void;
  car: ParkedCar | null;
  /** Position GPS de l'utilisateur ; null si refusée ou pas encore connue. */
  me: LatLon | null;
  /** Où enregistrer la voiture : GPS si dispo, sinon centre de la carte. */
  here: LatLon & { source: 'gps' | 'carte' };
  onPark: (at: LatLon) => void;
  onForget: () => void;
  onShow: (car: ParkedCar) => void;
  /** Place quittée récemment (reconnexion à Android Auto), à signaler libre. */
  freed: LatLon | null;
  onReportFreed: (at: LatLon) => Promise<void>;
  parking: ReturnType<typeof useParkingTimer>;
  now: number;
};

/** Itinéraire à pied dans l'app de cartes du système (Plans sur iOS, Google Maps ailleurs). */
export function walkTo({ lat, lon }: LatLon) {
  const url = Platform.select({
    ios: `https://maps.apple.com/?daddr=${lat},${lon}&dirflg=w`,
    default: `https://www.google.com/maps/dir/?api=1&destination=${lat},${lon}&travelmode=walking`,
  });
  void Linking.openURL(url);
}

export function CarSheet({ isPresented, onDismiss, car, me, here, onPark, onForget, onShow, freed, onReportFreed, parking, now }: Props) {
  const { c, dark } = useTheme();
  const meters = car && me ? distance(me, car) : null;
  // Garé en voirie à Reims sans minuteur : programmer l'alerte devient l'action principale.
  const spot = car && inReims(car) ? spotKey(car) : null;
  const askTimer = spot !== null && !parking.timer && parking.zones[spot] !== 'gratuite' && sameDayPaid(new Date(now));

  return (
    <Host matchContents colorScheme={dark ? 'dark' : 'light'} seedColor={c.action}>
      <BottomSheet isPresented={isPresented} onDismiss={onDismiss}>
        <Column spacing={16} style={{ paddingHorizontal: 20, paddingTop: 24, paddingBottom: 32 }}>
          {car ? (
            <>
              <Column spacing={4}>
                <Text textStyle={{ ...texte.titre, color: c.texte.principal }}>Ta voiture</Text>
                <Text textStyle={{ ...texte.secondaire, color: c.texte.secondaire }}>
                  {`Garée ${formatAgo(car.parkedAt)}` +
                    (meters !== null ? ` · à ${formatDistance(meters)}, ${walkingMinutes(meters)} min à pied` : '')}
                </Text>
              </Column>
              {spot && <StreetParking key={spot} car={car} spot={spot} parking={parking} now={now} />}
              <Button label="Y aller à pied" variant={askTimer ? 'outlined' : 'filled'} onPress={() => walkTo(car)} />
              <Button label="Voir sur la carte" variant={askTimer ? 'text' : 'outlined'} onPress={() => onShow(car)} />
              <Button
                label="Oublier cet emplacement"
                variant="text"
                onPress={() => {
                  parking.stop();
                  onForget();
                  onDismiss();
                }}
              />
            </>
          ) : freed ? (
            <>
              <Column spacing={4}>
                <Text textStyle={{ ...texte.titre, color: c.texte.principal }}>Tu as libéré ta place</Text>
                <Text textStyle={{ ...texte.secondaire, color: c.texte.secondaire }}>
                  Signale-la : un conducteur qui cherche autour la trouvera tout de suite.
                </Text>
              </Column>
              <Button label="Signaler la place libre" onPress={() => void onReportFreed(freed).then(onDismiss)} />
              <Button
                label="J'ai garé ma voiture ici"
                variant="outlined"
                onPress={() => {
                  onPark(here);
                  onDismiss();
                }}
              />
            </>
          ) : (
            <>
              <Column spacing={4}>
                <Text textStyle={{ ...texte.titre, color: c.texte.principal }}>Où est ta voiture ?</Text>
                <Text textStyle={{ ...texte.secondaire, color: c.texte.secondaire }}>
                  {(here.source === 'gps'
                    ? 'Enregistre ta position actuelle'
                    : 'Position indisponible : le centre de la carte sera enregistré') +
                    ". Elle reste sur ce téléphone, Zelo ne l'envoie nulle part."}
                </Text>
              </Column>
              <Button
                label="J'ai garé ma voiture ici"
                onPress={() => {
                  onPark(here);
                  onDismiss();
                }}
              />
            </>
          )}
          <ElectricCar />
          <ParkingMemory />
        </Column>
      </BottomSheet>
    </Host>
  );
}

/** Option « Retenir où je me gare » (Android) : la voiture est un appareil Bluetooth appairé. */
function ParkingMemory() {
  const { c } = useTheme();
  const m = useParkingMemory();
  if (!m.available) return null;
  return (
    <Column spacing={8}>
      <Switch label="Retenir où je me gare" value={m.on} onValueChange={(on) => void (on ? m.enable() : m.disable())} />
      <Text textStyle={{ ...texte.petit, color: m.error ? c.alerte.base : c.texte.tertiaire }}>
        {m.error ??
          (m.on
            ? `Quand ton téléphone quitte le Bluetooth de « ${m.name} », Zelo note la place, même fermée. Elle reste sur ce téléphone.`
            : "Quand ton téléphone quitte le Bluetooth de la voiture, Zelo note la place, même fermée. Il faut autoriser la position « Toujours » ; elle reste sur ce téléphone.")}
      </Text>
      {m.on && !m.choices && <Button label="Changer de voiture" variant="text" onPress={m.change} />}
      {m.choices && (
        <List>
          {m.choices.map((d) => (
            <ListItem key={d.address} onPress={() => m.choose(d)}>
              <Text textStyle={{ ...texte.corps, color: c.texte.principal }}>{d.name}</Text>
            </ListItem>
          ))}
        </List>
      )}
    </Column>
  );
}

/** « Ma voiture électrique » : le modèle donne la batterie et la consommation, pour l'autonomie. */
function ElectricCar() {
  const { c } = useTheme();
  const [ev, setEv] = useStored<EvModel | null>('zelo.ve', null);
  const [picking, setPicking] = useState(false);
  /** null : en chargement ; 'error' : liste indisponible, on peut réessayer. */
  const [models, setModels] = useState<EvModel[] | null | 'error'>(null);
  const [query, setQuery] = useState('');
  useEffect(() => {
    if (picking && models === null) getEvModels().then(setModels, () => setModels('error'));
  }, [picking, models]);

  if (!picking)
    return (
      <Column spacing={4}>
        <Text textStyle={{ ...texte.corpsFort, color: c.texte.principal }}>Voiture électrique</Text>
        <Text textStyle={{ ...texte.secondaire, color: c.texte.secondaire }}>
          {ev ? `${evName(ev)} · ${ev.batteryKwh} kWh utiles` : "Indique ton modèle : Zelo estime ta batterie à l'arrivée."}
        </Text>
        <Button label={ev ? 'Changer de modèle' : 'Choisir mon modèle'} variant="text" onPress={() => setPicking(true)} />
      </Column>
    );

  const found = Array.isArray(models) ? searchModels(models, query, 8) : [];
  return (
    <Column spacing={8}>
      <TextInput placeholder="Marque, modèle (ex. Zoé 52)" autoFocus onChangeText={setQuery} />
      {models === null ? (
        <Text textStyle={{ ...texte.secondaire, color: c.texte.tertiaire }}>Chargement des modèles…</Text>
      ) : models === 'error' ? (
        <Column spacing={4}>
          <Text textStyle={{ ...texte.secondaire, color: c.alerte.base }}>Liste des modèles indisponible, vérifie ta connexion.</Text>
          <Button label="Réessayer" variant="text" onPress={() => setModels(null)} />
        </Column>
      ) : (
        <List>
          {found.map((m) => (
            <ListItem
              key={m.id}
              onPress={() => {
                setEv(m);
                setPicking(false);
              }}
            >
              <Text textStyle={{ ...texte.corps, color: c.texte.principal }}>{evName(m)}</Text>
            </ListItem>
          ))}
        </List>
      )}
      <Text textStyle={{ ...texte.petit, color: c.texte.tertiaire }}>Données Open EV Data (github.com/KilowattApp/open-ev-data)</Text>
      <Button label="Annuler" variant="text" onPress={() => setPicking(false)} />
      {ev && (
        <Button
          label="Retirer ma voiture électrique"
          variant="text"
          onPress={() => {
            setEv(null);
            setPicking(false);
          }}
        />
      )}
    </Column>
  );
}

const MIN = 60_000;
const dureeMax = (z: ZoneVoirie) => `${Math.floor(ZONES[z].maxMin / 60)}\u00a0h\u00a0${ZONES[z].maxMin % 60}`;
/** Encore du temps payant aujourd'hui : sinon (soir, dimanche, férié), rien à surveiller. */
function sameDayPaid(d: Date) {
  const next = nextPaid(d);
  return next.toDateString() === d.toDateString();
}
/** Quart d'heure suivant, au moins 30 min après `t` : jamais une fin plus tardive que le vrai ticket. */
const defaultEnd = (t: number) => new Date(Math.ceil((t + 30 * MIN) / (15 * MIN)) * 15 * MIN);

/**
 * Stationnement en voirie à Reims (#163, maquette stationnement V2) : la couleur de la zone
 * (retenue pour la rue), l'heure de fin du ticket, puis une alerte 10 min avant, ou avant la durée
 * maximale de la zone si elle tombe plus tôt. Zelo ne recalcule pas le ticket : il reprend l'heure
 * de fin affichée par l'horodateur ou l'appli de paiement.
 */
function StreetParking({ car, spot, parking, now }: { car: ParkedCar; spot: string; parking: Props['parking']; now: number }) {
  const { c } = useTheme();
  const remembered = parking.zones[spot];
  const [zone, setZone] = useState<ZoneVoirie | null>(remembered && remembered !== 'gratuite' ? remembered : null);
  const [end, setEnd] = useState(() => defaultEnd(now));
  const [refused, setRefused] = useState(false);
  const t = parking.timer;
  const nowD = new Date(now);
  const arrival = new Date(car.parkedAt);

  const schedule = async (alert: Alerte, z: ZoneVoirie | null) => {
    if (z) parking.remember(spot, z);
    setRefused(!(await parking.start(alert, z)));
  };

  if (t)
    return (
      <Column spacing={4}>
        <Text textStyle={{ ...texte.corpsFort, color: c.texte.principal }}>
          {`${t.zone ? `Zone ${ZONES[t.zone].nom.toLowerCase()}` : 'Stationnement'} · ${t.cause === 'offert' ? '15 min offertes' : t.cause === 'max' ? 'durée max' : 'ticket'} jusqu'à ${formatHeure(new Date(t.end))}`}
        </Text>
        <Text textStyle={{ ...texte.secondaire, color: t.notif || refused ? c.texte.secondaire : c.alerte.base }}>
          {t.notif
            ? `Zelo te prévient à ${formatHeure(new Date(t.at))}, même sans réseau.`
            : new Date(t.at).getTime() <= now
              ? 'Moins de 10 min : il est temps de revenir.'
              : 'Notifications refusées : Zelo ne pourra pas te prévenir. Autorise-les dans les réglages.'}
        </Text>
        <Button label="Arrêter le minuteur" variant="text" onPress={parking.stop} />
      </Column>
    );

  if (remembered === 'gratuite')
    return <Button label="Cette rue est payante ?" variant="text" onPress={() => parking.remember(spot, null)} />;

  if (!sameDayPaid(nowD)) return null;

  if (!isPaid(nowD)) {
    const from = nextPaid(nowD);
    return (
      <Column spacing={4}>
        <Text textStyle={{ ...texte.corpsFort, color: c.texte.principal }}>{`Gratuit jusqu'à ${formatHeure(from)}`}</Text>
        <Text textStyle={{ ...texte.secondaire, color: c.texte.secondaire }}>Pas besoin de ticket avant. Si ta voiture est encore là, paie la suite.</Text>
        <Button
          label={`Me prévenir à ${formatHeure(new Date(from.getTime() - 10 * MIN))}`}
          onPress={() => void schedule({ at: new Date(from.getTime() - 10 * MIN), end: from, cause: 'ticket' }, zone)}
        />
      </Column>
    );
  }

  const max = zone ? maxEnd(arrival, zone) : null;
  const alert = zone ? ticketAlert(arrival, end, zone) : null;
  const step = (d: number) => setEnd((e) => new Date(Math.max(defaultEnd(now - 30 * MIN).getTime(), e.getTime() + d * 15 * MIN)));

  return (
    <Column spacing={12}>
      <Text textStyle={{ ...texte.secondaire, color: c.texte.secondaire }}>{"Couleur de la zone, sur l'horodateur"}</Text>
      <Row spacing={8}>
        {(Object.keys(ZONES) as ZoneVoirie[]).map((z) => (
          <Button
            key={z}
            label={ZONES[z].nom}
            variant={zone === z ? 'outlined' : 'text'}
            onPress={() => setZone(z)}
          />
        ))}
      </Row>
      {zone && (
        <>
          <Text textStyle={{ ...texte.petit, color: c.texte.tertiaire }}>{`Durée maximale ${dureeMax(zone)}, en temps payant`}</Text>
          <Text textStyle={{ ...texte.secondaire, color: c.texte.secondaire }}>{"Fin de ton ticket, comme sur l'horodateur ou ton appli"}</Text>
          <Row spacing={12} alignment="center">
            <Button label="−" variant="outlined" onPress={() => step(-1)} />
            <Text textStyle={{ ...texte.titre, color: c.texte.principal }}>{formatHeure(end)}</Text>
            <Button label="+" variant="outlined" onPress={() => step(1)} />
          </Row>
          {alert?.cause === 'max' && max && (
            <Text textStyle={{ ...texte.secondaire, color: c.alerte.base }}>
              {`La zone ${ZONES[zone].nom.toLowerCase()} est limitée à ${dureeMax(zone)}. À ${formatHeure(max)}, déplace ta voiture : au-delà, même payé, le dépassement coûte 25 €.`}
            </Text>
          )}
          {alert && <Button label={`Me prévenir à ${formatHeure(alert.at)}`} onPress={() => void schedule(alert, zone)} />}
          <Button label="Juste 15 min, offertes" variant="text" onPress={() => void schedule(offertAlert(nowD), zone)} />
        </>
      )}
      <Button label="Rue gratuite" variant="text" onPress={() => parking.remember(spot, 'gratuite')} />
    </Column>
  );
}
