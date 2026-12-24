import { describe, expect, it } from 'vitest';

import type { Activite, Donnees, Incident, Source } from './api';
import { aRegler, consignePanne, consignes, jours, journal, rappel, serie, services } from './etat';

const NOW = Date.parse('2026-12-24T14:40:00Z'); // 15 h 40 à Paris
const il = (min: number) => new Date(NOW - min * 60_000).toISOString();
const texte = (s: string) => s.replace(/\u00a0/g, ' ');

const source = (nom: string, x: Partial<Source> = {}): Source => ({ source: nom, state: 'a_jour', everyS: 86_400, items: 10, okAt: il(40), runs: [], ...x });
const activite = (x: Partial<Activite> = {}): Activite => ({
  from: il(1440),
  to: il(0),
  since: il(100_000),
  step: 'hour',
  trips: [],
  fastPct: 98,
  incidents: [],
  ...x,
});
const donnees = (x: Partial<Donnees> = {}): Donnees => ({
  session: { name: 'Luka', team: [] },
  sources: [source('parkings'), source('lieux')],
  periode: 1,
  activite: activite(),
  serveur: {
    version: 'sha-abc1234',
    startedAt: il(60),
    mapAt: il(3000),
    disk: { total: 40 * 1024 ** 3, free: 20 * 1024 ** 3 },
    memory: { total: 10 * 1024 ** 3, free: 4 * 1024 ** 3 },
    backupAt: il(760),
    weather: { calls: 400, perDay: 9000 },
  },
  actions: [],
  interdictions: [],
  signalements: [],
  ...x,
});

describe('bandeau', () => {
  it('dit que tout roule, avec le rappel des péages en hiver', () => {
    const { bandeau, puis } = consignes(donnees(), NOW);
    expect([bandeau.panneau, bandeau.titre, puis?.[0]]).toEqual(['droit', 'Tout roule', 'Nouveaux prix des péages le 1er février']);
    expect(rappel(Date.parse('2027-01-31T12:00:00Z'))).not.toBeNull();
    expect(rappel(Date.parse('2027-02-01T12:00:00Z'))).toBeNull();
    expect(rappel(Date.parse('2026-12-14T12:00:00Z'))).toBeNull();
  });

  it('met les trajets en échec avant les données qui manquent', () => {
    const incident: Incident = { service: 'itineraires', from: il(30), to: il(2) };
    const d = donnees({ sources: [source('lieux', { okAt: null, state: 'manquante', items: null })], activite: activite({ incidents: [incident] }) });
    const { bandeau, puis } = consignes(d, NOW);
    expect([bandeau.titre, puis?.[0]]).toEqual(['Trajets en échec', 'Données manquantes']);
    expect(texte(bandeau.texte)).toContain('depuis 15 h 10');
  });

  it('oublie un incident terminé', () => {
    const d = donnees({ activite: activite({ incidents: [{ service: 'itineraires', from: il(90), to: il(60) }] }) });
    expect(aRegler(d, NOW)).toEqual([]);
  });

  it('propose de relancer une source, et de les voir s’il y en a plusieurs', () => {
    const manque = (nom: string) =>
      source(nom, { okAt: null, state: 'manquante', items: null, runs: [{ startedAt: il(5), endedAt: il(4), items: null, error: 'HTTP 404' }] });
    expect(aRegler(donnees({ sources: [manque('lieux')] }), NOW)[0]).toMatchObject({
      texte: 'Restaurants et commerces. Le dernier essai a échoué.',
      bouton: ['Relancer', { source: 'lieux' }],
    });
    expect(aRegler(donnees({ sources: [manque('lieux'), manque('parkings')] }), NOW)[0]).toMatchObject({
      texte: 'Restaurants et commerces, parkings. Le dernier essai a échoué.',
      bouton: ['Voir', { vue: 'donnees' }],
    });
    expect(aRegler(donnees({ sources: [manque('lieux')] }), NOW, new Set(['lieux']))[0]).toMatchObject({ panneau: 'attente', titre: 'Chargement en cours' });
  });

  it('surveille le disque, la mémoire, la météo et la sauvegarde', () => {
    const s = donnees().serveur;
    const titres = (x: Partial<typeof s>) => aRegler(donnees({ serveur: { ...s, ...x } }), NOW).map((c) => c.titre);
    expect(titres({ disk: { total: 40 * 1024 ** 3, free: 3 * 1024 ** 3 } })).toEqual(['Disque presque plein']);
    expect(titres({ memory: { total: 10 * 1024 ** 3, free: 0.5 * 1024 ** 3 } })).toEqual(['Mémoire presque pleine']);
    expect(titres({ weather: { calls: 8100, perDay: 9000 } })).toEqual(['Météo bientôt épuisée']);
    expect(titres({ backupAt: null })).toEqual(['Sauvegarde à vérifier']);
    expect(titres({ disk: null, memory: null })).toEqual([]); // illisible n'est pas plein
  });

  it('distingue le serveur muet, le serveur en erreur et l’appareil hors ligne', () => {
    expect(texte(consignePanne(NOW - 240_000, NOW, true, false).texte)).toBe(
      'Aucune nouvelle du serveur depuis 4 min. Les conducteurs en route gardent leur trajet.',
    );
    expect(consignePanne(null, NOW, true, false).texte).toContain('Aucune nouvelle du serveur.');
    expect(consignePanne(NOW, NOW, false, false).titre).toBe('Zelo répond mal');
    expect(consignePanne(NOW, NOW, true, true).titre).toBe('Pas de connexion');
  });
});

describe('services', () => {
  it('donne l’état du moment sur 24 h et le bilan au-delà', () => {
    const incidents: Incident[] = [
      { service: 'signalements', from: il(300), to: il(290) },
      { service: 'rapidite', from: il(20), to: il(3), fastPct: 81 },
    ];
    const mots = (periode: 1 | 7) => Object.fromEntries(services(donnees({ periode, activite: activite({ incidents }) })).map((l) => [l.service, l.mot]));
    expect(mots(1)).toMatchObject({ serveur: 'Marche', signalements: 'Marche', rapidite: '98 %', donnees: 'À jour', sauvegarde: 'Faite' });
    expect(services(donnees(), 'panne').map((l) => l.mot)).toEqual(['Sans réponse', 'Sans réponse', 'Sans réponse', 'Sans réponse', 'Sans réponse', 'Faite']);
    expect(mots(7)).toMatchObject({ serveur: 'Sans incident', signalements: '1 incident', rapidite: '98 %' });
  });

  it('laisse vides les jours d’avant le suivi, et remplit chaque jour touché', () => {
    const trips = Array.from({ length: 7 }, (_, k) => ({
      at: new Date(Date.parse('2026-12-17T23:00:00Z') + k * 86_400_000).toISOString(),
      trips: 0,
      before: 0,
    }));
    const a = activite({ step: 'day', trips, since: '2026-12-20T08:00:00Z' });
    const cases = jours([{ service: 'serveur', from: '2026-12-21T22:30:00Z', to: '2026-12-21T23:30:00Z' }], a);
    expect(cases.map((c) => c.etat)).toEqual(['vide', 'vide', 'bon', 'panne', 'panne', 'bon', 'bon']);
    expect(texte(cases[3]!.texte)).toBe('Lundi 21 décembre : aucune réponse du 21 déc. à 23 h 30 au 22 déc. à 0 h 30');
  });
});

describe('journal', () => {
  it('réunit les sources en retard ensemble et signe les actions', () => {
    const d = donnees({
      activite: activite({
        incidents: [
          { service: 'donnees', source: 'parkings', from: il(200), to: il(100) },
          { service: 'donnees', source: 'aires', from: il(198), to: il(100) },
        ],
      }),
      actions: [
        { at: il(10), author: 'Alex', action: 'interdiction', target: '3', detail: { radiusM: 2000, minutes: 120 } },
        { at: il(3000), author: 'Alex', action: 'interdiction_levee', target: '2', detail: {} },
      ],
    });
    expect(journal(d).map((x) => [x.titre, x.detail])).toEqual([
      ['Zone interdite', '2 km pendant 2 h, par Alex'],
      ['Application démarrée', 'Version abc1234'],
      ['2 sources en retard', 'Parkings, Aires d’autoroute'],
      ['Base de données sauvegardée', ''],
    ]);
  });
});

describe('trajets', () => {
  it('ne montre ni l’avenir, ni un zéro pour ce qu’on ne sait pas', () => {
    const trips = [-2, -1, 0, 1].map((h) => ({ at: new Date(Date.parse('2026-12-24T14:00:00Z') + h * 3_600_000).toISOString(), trips: 5, before: 7 }));
    const s = serie(activite({ trips, since: '2026-12-24T13:20:00Z' }), 1);
    expect(s.a).toEqual([null, 5, 5, null]);
    expect(s.avant).toEqual([null, null, null, null]);
    expect(s.max).toBe(10);
  });
});
