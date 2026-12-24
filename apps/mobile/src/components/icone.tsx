import { SymbolView, type AndroidSymbol } from 'expo-symbols';
import type { ColorValue } from 'react-native';
import type { SFSymbol } from 'sf-symbols-typescript';

export type NomIcone = { ios: SFSymbol; android: AndroidSymbol };

/**
 * Icônes pleines de l'accueil et de la recherche. La police entière pèse 1,4 Mo : on n'embarque que
 * les glyphes utilisés (assets/fonts/ZeloIcones.ttf, Material Symbols, licence Apache 2.0).
 */
const PLEINES = { name: 'ZeloIcones', font: require('../../assets/fonts/ZeloIcones.ttf') as number };

export const PLEINE = {
  maison: { ios: 'house.fill', android: 'home' },
  travail: { ios: 'briefcase.fill', android: 'work' },
  carburant: { ios: 'fuelpump.fill', android: 'local_gas_station' },
  parking: { ios: 'parkingsign', android: 'local_parking' },
  recharge: { ios: 'ev.charger.fill', android: 'ev_station' },
  restaurants: { ios: 'fork.knife', android: 'restaurant' },
  courses: { ios: 'cart.fill', android: 'shopping_cart' },
  pharmacies: { ios: 'pills.fill', android: 'medication' },
  cafes: { ios: 'cup.and.saucer.fill', android: 'local_cafe' },
  hotels: { ios: 'bed.double.fill', android: 'hotel' },
  voiture: { ios: 'car.fill', android: 'directions_car' },
} as const satisfies Record<string, NomIcone>;

export function IconePleine({ nom, size, color }: { nom: keyof typeof PLEINE; size: number; color: ColorValue }) {
  return <SymbolView name={PLEINE[nom]} weight={{ ios: 'regular', android: PLEINES }} size={size} tintColor={color} />;
}
