import { ViewAnnotation } from '@maplibre/maplibre-react-native';
import { SymbolView } from 'expo-symbols';
import { StyleSheet, Text, View } from 'react-native';

import type { TripTarget } from '@/hooks/use-trip';
import { police, type Couleurs } from '@/theme';
import type { LatLon } from '@/utils/geo';

import { iconeLieu } from './icone-lieu';

const ENCRE = '#15181D';

// Deux marqueurs au plus : des vues React suffisent (les centaines de points restent en couches GeoJSON).

/** Arrivée des maquettes : pastille encre, l'icône du lieu en blanc. Encre aussi de nuit, son bord blanc la détache. */
export function DestinationMarker({ at }: { at: LatLon & { category?: string } }) {
  return (
    <ViewAnnotation id="destination" lngLat={[at.lon, at.lat]} anchor="bottom">
      <View style={styles.pinWrap}>
        <View style={styles.pin}>
          <SymbolView name={at.category ? iconeLieu(at.category) : { ios: 'circle.fill', android: 'circle' }} tintColor="#FFFFFF" size={at.category ? 18 : 12} />
        </View>
        <View style={[styles.tip, { borderTopColor: ENCRE }]} />
      </View>
    </ViewAnnotation>
  );
}

/** Départ choisi ailleurs que sa position : le même rond que dans la carte du haut. */
export function DepartMarker({ at, c }: { at: LatLon; c: Couleurs }) {
  return (
    <ViewAnnotation id="depart" lngLat={[at.lon, at.lat]}>
      <View style={[styles.depart, { borderColor: c.trajet.trait }]} />
    </ViewAnnotation>
  );
}

/** Repère « Ma voiture » des maquettes : pastille encre, voiture blanche, pointe vers le sol. */
export function CarMarker({ at, c, onPress }: { at: LatLon; c: Couleurs; onPress: () => void }) {
  return (
    <ViewAnnotation id="voiture" lngLat={[at.lon, at.lat]} anchor="bottom" onPress={onPress}>
      <View style={styles.pinWrap}>
        <View style={[styles.car, { backgroundColor: c.texte.principal }]}>
          <SymbolView name={{ ios: 'car.fill', android: 'directions_car' }} tintColor={c.texte.inverse} size={18} />
        </View>
        <View style={[styles.tip, { borderTopColor: c.texte.principal }]} />
      </View>
    </ViewAnnotation>
  );
}

/** Point d'arrêt du trajet (parking ou borne choisi), comme le repère sélectionné des maquettes. */
export function StopMarker({ target, c }: { target: Exclude<TripTarget, { kind: 'dropoff' }>; c: Couleurs }) {
  const parking = target.kind !== 'charge'; // parking ou parking relais
  return (
    <ViewAnnotation id="arret" lngLat={[target.item.lon, target.item.lat]}>
      <View style={[styles.stop, { backgroundColor: parking ? c.stationnement.base : c.recharge.base }]}>
        {parking ? (
          <Text style={styles.stopLetter}>P</Text>
        ) : (
          <SymbolView name={{ ios: 'bolt.fill', android: 'bolt' }} tintColor="#FFFFFF" size={18} />
        )}
      </View>
    </ViewAnnotation>
  );
}

const shadow = {
  shadowColor: '#000',
  shadowOpacity: 0.2,
  shadowRadius: 6,
  shadowOffset: { width: 0, height: 2 },
  elevation: 4,
};

const styles = StyleSheet.create({
  stop: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 2.5,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow,
  },
  stopLetter: { color: '#FFFFFF', fontFamily: police, fontSize: 18, fontWeight: '700' },
  pinWrap: { alignItems: 'center' },
  depart: { width: 22, height: 22, borderRadius: 11, borderWidth: 6, backgroundColor: '#FFFFFF', ...shadow },
  pin: {
    backgroundColor: ENCRE,
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 2.5,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow,
  },
  tip: {
    width: 0,
    height: 0,
    marginTop: -2,
    borderLeftWidth: 6,
    borderRightWidth: 6,
    borderTopWidth: 8,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
  },
  car: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 2,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow,
  },
});
