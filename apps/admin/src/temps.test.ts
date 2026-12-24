import { expect, it } from 'vitest';

import { duree, heure, heurePile, intervalle, jourLong, quand } from './temps';

const t = (s: string) => s.replace(/\u00a0/g, ' ');

it('écrit l’heure de Paris, été comme hiver', () => {
  expect(t(heure('2026-12-24T02:00:00Z'))).toBe('3 h 00');
  expect(t(heure('2026-07-14T22:05:00Z'))).toBe('0 h 05');
  expect(t(heurePile('2026-12-24T14:40:00Z'))).toBe('15 h');
});

it('situe un moment par rapport à maintenant', () => {
  const now = Date.parse('2026-12-24T00:30:00Z'); // 1 h 30 à Paris
  expect(t(quand('2026-12-24T00:29:30Z', now))).toBe('À l’instant');
  expect(t(quand('2026-12-24T00:00:00Z', now))).toBe('Il y a 30 min');
  expect(t(quand('2026-12-23T23:10:00Z', now))).toBe('Aujourd’hui à 0 h 10');
  expect(t(quand('2026-12-23T20:14:00Z', now))).toBe('Hier à 21 h 14');
  expect(t(quand('2026-12-01T02:00:00Z', now))).toBe('1er décembre à 3 h 00');
});

it('écrit les durées et les intervalles', () => {
  expect([12_000, 240_000, 7_200_000, 7_500_000, 259_200_000].map((d) => t(duree(d)))).toEqual(['12 s', '4 min', '2 h', '2 h 05', '3 jours']);
  expect(t(intervalle('2026-12-24T13:27:00Z', '2026-12-24T14:01:00Z'))).toBe('de 14 h 27 à 15 h 01');
  expect(jourLong('2027-02-01T12:00:00Z')).toBe('Lundi 1er février');
});
