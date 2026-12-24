// Ce que dit l'écran « État » : la prochaine chose à régler, l'état de chaque service, le journal.
import type { Activite, Donnees, Incident, Service, Source, Usage } from './api';
import { nomGenre } from './genres';
import { nomSource } from './sources';
import { cleJour, duree, heure, intervalle, jourCourt, jourLong, majuscule, ms, quand } from './temps';

const MIN = 60_000;
const HEURE = 60 * MIN;
const JOUR = 24 * HEURE;
const GO = 1024 ** 3;
/** Une carte par semaine : au-delà, sa livraison est bloquée (l'alerte ZeloCarteAncienne dit la même chose). */
const CARTE_ANCIENNE = 9 * JOUR;

export type Vue = 'etat' | 'donnees' | 'signalements' | 'serveur';
export type Geste = { type: 'relancer' | 'source'; source: string } | { type: 'vue'; vue: Vue } | { type: 'aide' };
export type Consigne = { panneau: 'droit' | 'attention' | 'attente' | 'interdit'; titre: string; texte: string; bouton?: [string, Geste] };

/** L'incident dure encore : sa fin est à moins de deux tranches de 5 min de la lecture. */
export const enCours = (i: Incident, a: Activite) => ms(a.to) - ms(i.to) < 10 * MIN;
const part = (u: Usage) => u.free / u.total;
export const giga = (octets: number) => {
  const g = octets / GO;
  return `${g.toLocaleString('fr-FR', { maximumFractionDigits: g < 10 ? 1 : 0 })} Go`;
};

/** « Parkings, feux et stops, aires et péages » sans confondre les noms entre eux : une virgule partout. */
const enumere = (l: Source[]) => l.map((s, i) => (i ? nomSource(s.source).toLowerCase() : nomSource(s.source))).join(', ');
const parSource = (l: Source[]): [string, Geste] =>
  l.length === 1 ? ['Relancer', { type: 'relancer', source: l[0]!.source }] : ['Voir', { type: 'vue', vue: 'donnees' }];

/** Ce qu'il y a à régler, du plus urgent au moins urgent. occupees : les sources qu'on vient de relancer. */
export function aRegler(d: Donnees, now: number, occupees: ReadonlySet<string> = new Set()): Consigne[] {
  const { activite: a, serveur, sources } = d;
  const actif = (service: Service) => a.incidents.find((i) => i.service === service && enCours(i, a));
  const occupee = (s: Source) => s.state === 'en_cours' || occupees.has(s.source);
  const manquantes = sources.filter((s) => s.okAt === null && s.state !== 'a_jour');
  const retards = sources.filter((s) => s.state === 'en_retard' && !occupee(s));
  const serveurVue: [string, Geste] = ['Voir', { type: 'vue', vue: 'serveur' }];
  const out: Consigne[] = [];

  const trajets = actif('itineraires');
  if (trajets)
    out.push({
      panneau: 'attention',
      titre: 'Trajets en échec',
      texte: `Plus d’un trajet sur cinq reste sans réponse depuis ${heure(trajets.from)}.`,
      bouton: serveurVue,
    });
  const refuses = actif('signalements');
  if (refuses)
    out.push({ panneau: 'attention', titre: 'Signalements refusés', texte: `L’API répond par une erreur depuis ${heure(refuses.from)}.`, bouton: serveurVue });
  if (serveur.disk && part(serveur.disk) < 0.1)
    out.push({
      panneau: 'attention',
      titre: 'Disque presque plein',
      texte: `Il reste ${giga(serveur.disk.free)} sur ${giga(serveur.disk.total)}.`,
      bouton: serveurVue,
    });

  const chargees = manquantes.filter(occupee);
  const vides = manquantes.filter((s) => !occupee(s));
  if (vides.length > 0) {
    const echec = vides.some((s) => s.runs[0]?.error);
    out.push({
      panneau: 'attention',
      titre: 'Données manquantes',
      texte: `${enumere(vides)}. ${echec ? 'Le dernier essai a échoué.' : 'Rien n’a encore été chargé.'}`,
      bouton: parSource(vides),
    });
  }
  if (chargees.length > 0) out.push({ panneau: 'attente', titre: 'Chargement en cours', texte: `${enumere(chargees)}.` });
  if (retards.length > 0) {
    const texte =
      retards.length === 1
        ? `${nomSource(retards[0]!.source)}, dernière réussite : ${bas(quand(retards[0]!.okAt!, now))}. Les données d’avant restent affichées.`
        : `${enumere(retards)}. Les données d’avant restent affichées.`;
    out.push({ panneau: 'attention', titre: 'Données en retard', texte, bouton: parSource(retards) });
  }

  if (serveur.mapAt && now - ms(serveur.mapAt) > CARTE_ANCIENNE)
    out.push({
      panneau: 'attention',
      titre: 'Carte des routes ancienne',
      texte: `Elle date du ${jourCourt(serveur.mapAt)}, alors que GitHub en construit une chaque semaine.`,
    });
  if (actif('sauvegarde'))
    out.push({
      panneau: 'attention',
      titre: 'Sauvegarde en retard',
      texte: `La dernière réussie date du ${jourCourt(serveur.backupAt!)}, à ${heure(serveur.backupAt!)}.`,
      bouton: serveurVue,
    });
  else if (serveur.backupAt === null)
    out.push({ panneau: 'attention', titre: 'Sauvegarde à vérifier', texte: 'Aucune sauvegarde réussie n’a encore été notée.', bouton: serveurVue });
  const lents = actif('rapidite');
  if (lents)
    out.push({
      panneau: 'attention',
      titre: 'Trajets lents',
      texte: `${lents.fastPct} % en moins de 1 s depuis ${heure(lents.from)}. L’objectif est de 95 %.`,
    });
  if (serveur.memory && part(serveur.memory) < 0.08)
    out.push({
      panneau: 'attention',
      titre: 'Mémoire presque pleine',
      texte: `Il reste ${giga(serveur.memory.free)} sur ${giga(serveur.memory.total)}.`,
      bouton: serveurVue,
    });
  if (serveur.weather.perDay && serveur.weather.calls >= 0.9 * serveur.weather.perDay)
    out.push({
      panneau: 'attention',
      titre: 'Météo bientôt épuisée',
      texte: `${serveur.weather.calls} appels gratuits utilisés aujourd’hui sur ${serveur.weather.perDay}.`,
      bouton: serveurVue,
    });
  return out;
}

const bas = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/** Les tarifs des péages changent chaque 1er février : à préparer dès la mi-décembre. */
export function rappel(now: number): [string, Geste] | null {
  const [, m, j] = cleJour(now).split('-').map(Number) as [number, number, number];
  return m === 1 || (m === 12 && j >= 15) ? ['Nouveaux prix des péages le 1er février', { type: 'source', source: 'peages' }] : null;
}

const TOUT_VA: Consigne = { panneau: 'droit', titre: 'Tout roule', texte: 'Rien à régler. Toutes les données sont à jour.' };

/** Le bandeau, puis la chose suivante. */
export function consignes(d: Donnees, now: number, occupees?: ReadonlySet<string>): { bandeau: Consigne; puis: [string, [string, Geste] | null] | null } {
  const [un, deux] = aRegler(d, now, occupees);
  const r = rappel(now);
  return { bandeau: un ?? TOUT_VA, puis: deux ? [deux.titre, deux.bouton ?? null] : r ? [r[0], ['Voir', r[1]]] : null };
}

export function consignePanne(depuis: number | null, now: number, muet: boolean, horsLigne: boolean): Consigne {
  if (horsLigne) return { panneau: 'attention', titre: 'Pas de connexion', texte: 'Cet appareil n’a plus Internet. Zelo marche peut-être très bien.' };
  const temps = depuis === null ? '' : ` depuis ${duree(now - depuis)}`;
  if (!muet)
    return {
      panneau: 'interdit',
      titre: 'Zelo répond mal',
      texte: `L’API ne renvoie que des erreurs${temps}. La base de données est sans doute arrêtée.`,
      bouton: ['Que vérifier', { type: 'aide' }],
    };
  return {
    panneau: 'interdit',
    titre: 'Zelo ne répond plus',
    texte: `Aucune nouvelle du serveur${temps}. Les conducteurs en route gardent leur trajet.`,
    bouton: ['Que vérifier', { type: 'aide' }],
  };
}

/** « Parkings en retard de 14 h 27 à 15 h 01 ». */
export function dire(i: Incident, a: Activite): string {
  const temps = enCours(i, a)
    ? `depuis ${cleJour(i.from) === cleJour(a.to) ? heure(i.from) : `le ${jourCourt(i.from)} à ${heure(i.from)}`}`
    : intervalle(i.from, i.to);
  const quoi: Record<Service, string> = {
    serveur: 'Aucune réponse',
    itineraires: 'Trajets en échec',
    rapidite: 'Trajets lents',
    signalements: 'Signalements refusés',
    donnees: `${i.source ? nomSource(i.source) : 'Données'} en retard`,
    sauvegarde: 'Sauvegarde en retard',
  };
  return `${quoi[i.service]} ${temps}${i.fastPct === undefined ? '' : `, ${i.fastPct} % en moins de 1 s`}`;
}

/** Le serveur ne répond plus, ou c'est cet appareil qui n'a plus Internet. */
export type Coupure = 'panne' | 'hors_ligne' | null;
export type Ton = 'ok' | 'manque' | 'panne';
export type Ligne = { service: Service; nom: string; sous?: string; ton: Ton; mot: string; incidents: Incident[] };

/**
 * Les services, avec leur état du moment (sur 24 h) ou leur bilan (sur 7 ou 30 jours). coupure : pourquoi on n'en sait
 * plus rien. Le dernier « Marche » reçu ne vaut alors plus rien, sauf la sauvegarde, déjà faite.
 */
export function services(d: Donnees, coupure: Coupure = null): Ligne[] {
  const { activite: a, sources, serveur, periode } = d;
  const de = (s: Service) => a.incidents.filter((i) => i.service === s);
  const bilan = (l: Incident[]) => (l.length === 0 ? 'Sans incident' : `${l.length} incident${l.length > 1 ? 's' : ''}`);
  const etat = (s: Service, mauvais: string): { ton: Ton; mot: string } =>
    de(s).some((i) => enCours(i, a)) ? { ton: 'panne', mot: mauvais } : { ton: 'ok', mot: 'Marche' };
  const manquantes = sources.filter((s) => s.okAt === null && s.state !== 'a_jour').length;
  const retards = sources.filter((s) => s.state === 'en_retard').length;
  const donnees: { ton: Ton; mot: string } = manquantes
    ? { ton: 'manque', mot: `${manquantes} manque${manquantes > 1 ? 'nt' : ''}` }
    : retards
      ? { ton: 'manque', mot: `${retards} en retard` }
      : { ton: 'ok', mot: 'À jour' };
  const lent = de('rapidite').some((i) => enCours(i, a));
  const lignes: Ligne[] = [
    { service: 'serveur', nom: 'Application', ton: 'ok', mot: 'Marche', incidents: de('serveur') },
    { service: 'itineraires', nom: 'Itinéraires', ...etat('itineraires', 'En échec'), incidents: de('itineraires') },
    {
      service: 'rapidite',
      nom: 'Rapidité',
      sous: 'Trajets en moins de 1 s',
      ton: lent ? 'manque' : 'ok',
      mot: a.fastPct === null ? 'Aucun trajet' : `${a.fastPct} %`,
      incidents: de('rapidite'),
    },
    { service: 'donnees', nom: 'Données', ...donnees, incidents: de('donnees') },
    { service: 'signalements', nom: 'Signalements', ...etat('signalements', 'Refusés'), incidents: de('signalements') },
    {
      service: 'sauvegarde',
      nom: 'Sauvegarde',
      ...(serveur.backupAt === null
        ? { ton: 'manque' as const, mot: 'À vérifier' }
        : de('sauvegarde').some((i) => enCours(i, a))
          ? { ton: 'manque' as const, mot: 'En retard' }
          : { ton: 'ok' as const, mot: 'Faite' }),
      incidents: de('sauvegarde'),
    },
  ];
  if (coupure) {
    const muet = coupure === 'panne' ? { ton: 'panne' as const, mot: 'Sans réponse' } : { ton: 'manque' as const, mot: 'Inconnu' };
    return lignes.map((l) => (l.service === 'sauvegarde' ? l : { ...l, ...muet }));
  }
  return periode === 1 ? lignes : lignes.map((l) => (l.service === 'rapidite' ? l : { ...l, mot: bilan(l.incidents) }));
}

export type Jour = { cle: string; at: number; etat: 'vide' | 'bon' | 'manque' | 'panne'; texte: string };

/** Une case par jour. Avant le début du suivi, on ne sait rien : ni bon, ni mauvais. */
export function jours(incidents: Incident[], a: Activite): Jour[] {
  const debut = a.since === null ? Infinity : cleJour(a.since);
  return a.trips.map((p) => {
    const at = ms(p.at);
    const cle = cleJour(at);
    if (debut === Infinity || cle < debut) return { cle, at, etat: 'vide', texte: '' };
    const l = incidents.filter((i) => cleJour(i.from) <= cle && cleJour(ms(i.to) - 1) >= cle);
    if (l.length === 0) return { cle, at, etat: 'bon', texte: '' };
    const texte = l.length === 1 ? bas(dire(l[0]!, a)) : `${l.length} incidents, le premier à ${heure(Math.max(at, ms(l.at(-1)!.from)))}`;
    return { cle, at, etat: l.some((i) => i.service === 'serveur') ? 'panne' : 'manque', texte: `${jourLong(at)} : ${texte}` };
  });
}

export type Fait = { cle: string; at: number; titre: string; detail: string; souci?: boolean };

const minutes = (n: number) => (n % 60 ? `${n} min` : `${n / 60} h`);

/** Le journal : les actions de l'équipe, les incidents, et les grandes étapes du serveur. */
export function journal(d: Donnees): Fait[] {
  const { activite: a, serveur } = d;
  const out: Fait[] = d.actions.map((x, i) => {
    const par = `par ${x.author}`;
    const base = { cle: `a${x.at}${i}`, at: ms(x.at) };
    switch (x.action) {
      case 'interdiction':
        return { ...base, titre: 'Zone interdite', detail: `${(x.detail.radiusM ?? 0) / 1000} km pendant ${minutes(x.detail.minutes ?? 0)}, ${par}` };
      case 'interdiction_levee':
        return { ...base, titre: 'Interdiction levée', detail: majuscule(par) };
      case 'signalement_retire':
        return { ...base, titre: 'Signalement retiré', detail: `${nomGenre(x.detail.kind ?? '')}, ${par}` };
      case 'source_relancee':
        return { ...base, titre: 'Source relancée', detail: `${nomSource(x.target)}, ${par}` };
      default:
        return { ...base, titre: x.action, detail: majuscule(par) };
    }
  });
  // Plusieurs sources prises de retard ensemble ont une seule cause : une seule ligne.
  const retards = a.incidents.filter((i) => i.service === 'donnees').sort((x, y) => ms(x.from) - ms(y.from));
  for (let k = 0; k < retards.length;) {
    const groupe = [retards[k++]!];
    while (k < retards.length && ms(retards[k]!.from) - ms(groupe[0]!.from) < 10 * MIN) groupe.push(retards[k++]!);
    const [un] = groupe as [Incident];
    out.push(
      groupe.length === 1
        ? {
            cle: `d${un.from}${un.source}`,
            at: ms(un.from),
            titre: `${nomSource(un.source ?? '')} en retard`,
            detail: enCours(un, a) ? 'En cours' : `Pendant ${duree(ms(un.to) - ms(un.from))}`,
            souci: true,
          }
        : {
            cle: `d${un.from}`,
            at: ms(un.from),
            titre: `${groupe.length} sources en retard`,
            detail: groupe.map((i) => nomSource(i.source ?? '')).join(', '),
            souci: true,
          },
    );
  }
  for (const i of a.incidents) {
    if (i.service === 'donnees') continue;
    const titre = {
      serveur: 'Zelo ne répondait plus',
      itineraires: 'Trajets en échec',
      rapidite: 'Trajets lents',
      signalements: 'Signalements refusés',
      sauvegarde: 'Sauvegarde en retard',
    }[i.service];
    const temps = enCours(i, a) ? 'En cours' : `Pendant ${duree(ms(i.to) - ms(i.from))}`;
    out.push({
      cle: `i${i.service}${i.from}`,
      at: ms(i.from),
      titre,
      detail: i.fastPct === undefined ? temps : `${temps}, ${i.fastPct} % en moins de 1 s`,
      souci: true,
    });
  }
  if (serveur.backupAt) out.push({ cle: 'sauvegarde', at: ms(serveur.backupAt), titre: 'Base de données sauvegardée', detail: '' });
  if (serveur.mapAt) out.push({ cle: 'carte', at: ms(serveur.mapAt), titre: 'Nouvelle carte des routes', detail: 'France entière' });
  out.push({ cle: 'demarrage', at: ms(serveur.startedAt), titre: 'Application démarrée', detail: `Version ${version(serveur.version)}` });
  const debut = ms(a.to) - (d.periode === 1 ? JOUR : d.periode * JOUR);
  return out.filter((x) => x.at >= debut).sort((x, y) => y.at - x.at);
}

export const version = (v: string) => v.replace(/^sha-/, '') || 'inconnue';

export type Serie = { a: (number | null)[]; avant: (number | null)[]; noms: [string, string]; max: number };

/** Les deux courbes du graphe : la période, et la même d'avant. Avant le début du suivi, pas de zéro : rien. */
export function serie(a: Activite, periode: Periode): Serie {
  const debut = a.since === null ? Infinity : ms(a.since);
  const pas = a.step === 'hour' ? HEURE : JOUR;
  const recul = (periode === 30 ? 28 : 7) * JOUR;
  const v = (at: number, n: number) => (at + pas > debut ? n : null);
  const courbe = a.trips.map((p) => (ms(p.at) > ms(a.to) ? null : v(ms(p.at), p.trips)));
  const avant = a.trips.map((p) => v(ms(p.at) - recul, p.before));
  const haut = Math.max(4, ...courbe.map((x) => x ?? 0), ...avant.map((x) => x ?? 0));
  // Un maximum rond, dont la moitié se lit aussi : 4, 10, 20, 40, 100, 200…
  const dix = 10 ** Math.floor(Math.log10(haut));
  const max = [1, 2, 4, 10].map((k) => k * dix).find((x) => x >= haut)!;
  return {
    a: courbe,
    avant,
    noms:
      periode === 1
        ? ['Aujourd’hui', 'Même jour, semaine d’avant']
        : periode === 7
          ? ['7 derniers jours', 'Semaine d’avant']
          : ['30 derniers jours', '4 semaines plus tôt'],
    max: max === 1 ? 2 : max,
  };
}
type Periode = Donnees['periode'];
