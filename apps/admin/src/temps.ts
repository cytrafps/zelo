// Dates et heures de Paris, celles de l'équipe, écrites comme dans l'app : « 15 h 40 ».
const NB = '\u00a0';
const MIN = 60_000;
const JOUR = 86_400_000;

const format = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', ...o });
const F = {
  heure: format({ hour: 'numeric', minute: '2-digit', hourCycle: 'h23' }),
  long: format({ weekday: 'long', day: 'numeric', month: 'long' }),
  jour: format({ day: 'numeric', month: 'long' }),
  court: format({ day: 'numeric', month: 'short' }),
  semaine: format({ weekday: 'short' }),
  nomJour: format({ weekday: 'long' }),
};
const CLE = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' });

export type Instant = string | number | Date;
export const ms = (t: Instant) => (typeof t === 'number' ? t : new Date(t).getTime());

/** « 1 décembre » s'écrit « 1er décembre ». */
const premier = (s: string) => s.replace(/(^|\s)1(?=\s)/, '$11er');
export const majuscule = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function heure(t: Instant) {
  const p = F.heure.formatToParts(ms(t));
  const v = (type: string) => p.find((x) => x.type === type)?.value ?? '';
  return `${Number(v('hour'))}${NB}h${NB}${v('minute')}`;
}
/** « 15 h » : pour un axe. */
export const heurePile = (t: Instant) => heure(t).replace(/.\d\d$/, '');
export const jourLong = (t: Instant) => majuscule(premier(F.long.format(ms(t))));
export const jourCourt = (t: Instant) => premier(F.court.format(ms(t)));
export const jourSemaine = (t: Instant) => F.semaine.format(ms(t));
export const nomJour = (t: Instant) => F.nomJour.format(ms(t));
/** Le jour de Paris, « 2026-12-24 » : deux instants du même jour ont la même clé. */
export const cleJour = (t: Instant) => CLE.format(ms(t));

/** « Il y a 4 min », « Aujourd’hui à 3 h 00 », « Hier à 21 h 14 », « 21 décembre à 3 h 00 ». */
export function quand(t: Instant, now: number) {
  const age = now - ms(t);
  if (age < MIN) return 'À l’instant';
  if (age < 60 * MIN) return `Il y a ${Math.floor(age / MIN)}${NB}min`;
  const j = cleJour(t);
  if (j === cleJour(now)) return `Aujourd’hui à ${heure(t)}`;
  if (j === cleJour(now - JOUR)) return `Hier à ${heure(t)}`;
  return `${premier(F.jour.format(ms(t)))} à ${heure(t)}`;
}

/** « 40 s », « 4 min », « 2 h 05 », « 3 jours ». */
export function duree(d: number) {
  if (d < MIN) return `${Math.max(0, Math.round(d / 1000))}${NB}s`;
  const min = Math.round(d / MIN);
  if (min < 60) return `${min}${NB}min`;
  if (min < 48 * 60) return min % 60 ? `${Math.floor(min / 60)}${NB}h${NB}${String(min % 60).padStart(2, '0')}` : `${min / 60}${NB}h`;
  return `${Math.round(min / 1440)}${NB}jours`;
}

/** « de 14 h 27 à 15 h 01 », ou avec les jours si l'intervalle en change. */
export function intervalle(a: Instant, b: Instant) {
  if (cleJour(a) === cleJour(b)) return `de ${heure(a)} à ${heure(b)}`;
  return `du ${jourCourt(a)} à ${heure(a)} au ${jourCourt(b)} à ${heure(b)}`;
}
