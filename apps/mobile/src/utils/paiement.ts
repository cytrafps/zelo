// « Payer avec » (Reims) : Zelo ne paie pas, il ouvre l'appli choisie et donne le code de zone.
// Codes de la Ville : https://www.reims.fr/fileadmin/reims/MEDIA/13_Qualite_Vie_Environnement/Stationner_a_Reims/liste_codes_operateurs_mobiles.pdf
// (relevé le 13/12/2026). Depuis le 5 janvier 2026, Reims accepte EasyPark et PayByPhone dans la rue.
import type { ZoneVoirie } from './stationnement.ts';

export type Appli = 'easypark' | 'paybyphone' | 'horodateur';

/** Choix retenu sur le téléphone (fiche voiture et Réglages › Stationnement). */
export const CLE_APPLI = 'zelo.appli-paiement';

export const NOM_APPLI: Record<Appli, string> = { easypark: 'EasyPark', paybyphone: 'PayByPhone', horodateur: 'Horodateur' };

export const APPLIS: Record<Exclude<Appli, 'horodateur'>, { nom: string; paquet: string }> = {
  easypark: { nom: 'EasyPark', paquet: 'net.easypark.android' },
  paybyphone: { nom: 'PayByPhone', paquet: 'com.paybyphone' },
};

/** Codes visiteur PayByPhone : un par couleur, quel que soit le secteur. */
const PAYBYPHONE: Record<ZoneVoirie, string> = { rouge: '51101', orange: '51102', verte: '51103' };

/** 15 minutes gratuites, PayByPhone. */
export const PAYBYPHONE_15_MIN = '51100';

/**
 * Code à saisir dans l'appli pour cette zone ; null quand il dépend du secteur (EasyPark : un code
 * par secteur, affiché sur l'horodateur). Toujours montré avec le nom de l'appli : le même numéro
 * désigne autre chose dans l'autre appli (51121, 51111).
 */
export function codeZone(appli: Appli, zone: ZoneVoirie): string | null {
  return appli === 'paybyphone' ? PAYBYPHONE[zone] : null;
}
