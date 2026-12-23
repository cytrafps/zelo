import type { AndroidSymbol } from 'expo-symbols';
import type { SFSymbol } from 'sf-symbols-typescript';

export type Icone = { ios: SFSymbol; android: AndroidSymbol };

/** Une icône par catégorie de `/v1/places`, la même que dans la maquette ; le repère de carte pour une adresse. */
const ICONES: Record<string, Icone> = {
  manger: { ios: 'fork.knife', android: 'restaurant' },
  courses: { ios: 'cart.fill', android: 'shopping_cart' },
  pharmacie: { ios: 'pills.fill', android: 'medication' },
  boulangerie: { ios: 'birthday.cake.fill', android: 'bakery_dining' },
  cafe: { ios: 'cup.and.saucer.fill', android: 'local_cafe' },
  banque: { ios: 'banknote.fill', android: 'account_balance' },
  garage: { ios: 'wrench.and.screwdriver.fill', android: 'build' },
  lavage: { ios: 'car.fill', android: 'local_car_wash' },
  hotel: { ios: 'bed.double.fill', android: 'hotel' },
  sante: { ios: 'cross.case.fill', android: 'local_hospital' },
  poste: { ios: 'envelope.fill', android: 'mail' },
  culture: { ios: 'theatermasks.fill', android: 'theaters' },
  public: { ios: 'building.columns.fill', android: 'account_balance' },
  ecole: { ios: 'graduationcap.fill', android: 'school' },
  parc: { ios: 'tree.fill', android: 'park' },
  sport: { ios: 'dumbbell.fill', android: 'fitness_center' },
  gare: { ios: 'tram.fill', android: 'train' },
  culte: { ios: 'building.columns.fill', android: 'church' },
  boutique: { ios: 'bag.fill', android: 'local_mall' },
};
const ADRESSE: Icone = { ios: 'mappin.circle.fill', android: 'location_on' };

export const iconeLieu = (category?: string): Icone => (category && ICONES[category]) || ADRESSE;
