// Textes des Live Updates (#222, maquette docs/maquettes/live-updates.html) : sans dépendance, testés.
import { formatDistance } from './geo.ts';
import { formatHeure, ZONES, type Alerte, type ZoneVoirie } from './stationnement.ts';

/** La notification disparaît 2 h après la fin, comme le rappel de l'accueil. */
export const PARKING_GRACE_MS = 2 * 3600_000;

/**
 * Titre et texte du stationnement en cours ; l'échéance décompte d'elle-même dans la notification.
 * « Ticket », pas « Payé » : Zelo ne sait pas si le paiement a eu lieu.
 */
export function parkingLive(t: { zone: ZoneVoirie | null; cause: Alerte['cause']; end: string }) {
  const end = formatHeure(new Date(t.end));
  const title =
    t.cause === 'max'
      ? `À déplacer avant ${end}`
      : t.cause === 'gratuit'
        ? `Payant à partir de ${end}`
        : t.cause === 'offert'
          ? `15 min offertes, jusqu’à ${end}`
          : `Ticket jusqu’à ${end}`;
  const text = t.zone ? `Zone ${ZONES[t.zone].nom.toLowerCase()}` : 'Stationnement en voirie';
  return { title, text, endsAt: new Date(t.end).getTime() };
}

/** Trajet : la puce donne la distance de la prochaine manœuvre, le volet l'heure d'arrivée (décisions du 13/12). */
export function tripLive(toNext: number, street: string | undefined, eta: string, to: string | undefined) {
  const chip = formatDistance(toNext);
  return {
    chip,
    title: street ? `${chip}, ${street}` : chip,
    text: to ? `Arrivée à ${eta}, ${to}` : `Arrivée à ${eta}`,
  };
}
