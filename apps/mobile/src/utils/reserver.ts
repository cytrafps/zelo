// « Place garantie à l'avance » (maquette reserver.html, V3) : ce que la fiche d'un parking réservable
// dit avant d'ouvrir la page de la plateforme. Zelo ne réserve pas et n'encaisse rien.
import { formatCents, formatStay } from './format.ts';
import { prixSurPlace } from './stationnement.ts';

type Tarif = Parameters<typeof prixSurPlace>[0];

/** Tarif au guichet pour la durée prévue, pour comparer avec la plateforme ; null s'il n'est pas relevé. */
export function guichet(tarif: Tarif, minutes: number, plateforme: string): string | null {
  const cents = prixSurPlace(tarif, minutes);
  if (cents === null) return null;
  return `Au guichet : ${formatCents(cents)} pour ${formatStay(minutes)}, ta durée prévue. Compare avec le prix ${plateforme} avant de payer.`;
}

/**
 * Comment entrer, et quoi faire si la barrière reste fermée, d'après l'aide de chaque plateforme ;
 * vide pour une plateforme dont l'aide n'a pas été lue (Zelo n'invente pas de consigne).
 */
export function acces(plateforme: string): string[] {
  if (plateforme === 'Onepark')
    return [
      'À l’entrée : les 6 chiffres du code Onepark, puis #, au clavier de la barrière.',
      'Barrière fermée ? Réessaie, puis appelle le numéro de l’e-mail de confirmation : c’est lui qui fait foi, pas le SMS.',
    ];
  return [];
}
