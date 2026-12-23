/* Zelo Admin : le bandeau dit la prochaine chose à régler, puis la suivante. Tout le reste sert à comprendre ou à agir. */
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)], ic = n => `<svg class="i" viewBox="0 -960 960 960" aria-hidden="true"><path d="${SVG[n]}"/></svg>`;
const h = s => String(s ?? '').replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`), nb = n => n.toLocaleString('fr-FR'), hm = m => `${Math.floor(((m % 1440) + 1440) % 1440 / 60)} h ${String(((m % 60) + 60) % 60).padStart(2, '0')}`;
const NOW = 15 * 60 + 40, calme = matchMedia('(prefers-reduced-motion:reduce)').matches, E = { c: 'auj', v: 'etat', nuit: matchMedia('(prefers-color-scheme:dark)').matches, prep: false, cours: new Set(), refait: new Set(), sel: null, zone: null, zones: [], retires: new Set(), actes: [], per: 1, porte: null };
const MOI = 'Luka', panne = () => E.c === 'panne', manque = k => E.c === 'auj' && k === 'lieux';

/* ————— ce que l'API mesure déjà. Volumes et heures du 23 décembre 2026 ————— */
const SOURCES = [
  { k: 'lieux', n: 'Restaurants et commerces', ic: 'restaurant', nb: 792863, u: 'lieux', t: 'Chaque semaine', q: 15 * 60 + 1, d: 'OpenStreetMap', runs: [[NOW - 39, 0], [NOW - 65, 0]] },
  { k: 'bornes', n: 'Bornes libres ou occupées', ic: 'bolt', nb: 102478, u: 'prises', t: 'Toutes les 5 min', q: NOW - 2, d: 'data.gouv.fr', runs: [[NOW - 2, 1], [NOW - 7, 1], [NOW - 12, 1], [NOW - 17, 1]] },
  { k: 'carburant', n: 'Prix du carburant', ic: 'local_gas_station', nb: 9852, u: 'stations', t: 'Toutes les 10 min', q: NOW - 4, d: 'data.gouv.fr', runs: [[NOW - 4, 1], [NOW - 14, 1], [NOW - 24, 1], [NOW - 34, 1]] },
  { k: 'irve', n: 'Bornes de recharge', ic: 'ev_station', nb: 181805, u: 'prises', t: 'Chaque jour', q: 901, d: 'data.gouv.fr', runs: [[901, 1], [867, 1]] },
  { k: 'parkings', n: 'Parkings', ic: 'local_parking', nb: 191329, u: 'parkings', t: 'Chaque jour', q: 901, d: 'OpenStreetMap', runs: [[901, 1], [867, 0]] },
  { k: 'feux', n: 'Feux et stops', ic: 'traffic', nb: 895117, u: 'feux et stops', t: 'Chaque jour', q: 901, d: 'OpenStreetMap', runs: [[901, 1], [867, 0]] },
  { k: 'peages', n: 'Péages', ic: 'toll', nb: 1452, u: 'postes', t: 'Chaque jour', q: 901, d: 'OpenStreetMap, APRR, Sanef', runs: [[901, 1], [867, 0]] },
  { k: 'aires', n: 'Aires d’autoroute', ic: 'rest_area', nb: 1916, u: 'aires', t: 'Chaque jour', q: 901, d: 'OpenStreetMap', runs: [[901, 1], [867, 0]] },
  { k: 'limites', n: 'Panneaux de vitesse', ic: 'speed', nb: 482627, u: 'panneaux', t: 'Chaque semaine', q: 901, d: 'Sécurité routière', runs: [[901, 1]] },
  { k: 'rues', n: 'Rues fermées', ic: 'do_not_disturb_on', nb: 607, u: 'arrêtés', t: 'Chaque jour', q: 901, d: 'DiaLog', runs: [[901, 1], [867, 1]] },
  { k: 'graphe', n: 'Carte des routes', ic: 'route', nb: null, u: 'France entière', t: 'Chaque semaine', q: 897, d: 'OpenStreetMap', runs: [[897, 1]] },
];
const S = k => SOURCES.find(s => s.k === k);
/* Signalements inventés pour la maquette, posés dans de vraies rues. */
const SIG = [
  { i: 1, t: 'bouchon', n: 'Bouchon', ou: 'Chaussée Bocquaine, Reims', p: [4.0215, 49.2465], m: 14, oui: 2, non: 1 },
  { i: 2, t: 'accident', n: 'Accident', ou: 'Quai Saint-Antoine, Lyon', p: [4.8322, 45.7625], m: 6, oui: 5, non: 0 },
  { i: 3, t: 'travaux', n: 'Travaux', ou: 'Rue Sainte-Barbe, Strasbourg', p: [7.7455, 48.5815], m: 95, oui: 12, non: 1 },
  { i: 4, t: 'zone_danger', n: 'Zone de danger', ou: 'Grande Rue de la Guillotière, Lyon', p: [4.8560, 45.7480], m: 21, oui: 3, non: 0 },
  { i: 5, t: 'objet', n: 'Objet sur la route', ou: 'Rue de Chevigné, Reims', p: [4.0480, 49.2560], m: 12, oui: 1, non: 0 },
];
/* Ce que la loi interdit de cacher, même dans une zone interdite (ADR 0027). */
const SECURITE = ['accident', 'objet'];
const sigs = () => panne() ? [] : SIG.filter(s => !E.retires.has(s.i) && (SECURITE.includes(s.t) || !E.zones.some(z => dist(z.p, s.p) < z.r * 1000))), dist = (a, b) => Math.hypot((a[0] - b[0]) * 111320 * Math.cos(a[1] * Math.PI / 180), (a[1] - b[1]) * 110540), ilya = m => m < 1 ? 'À l’instant' : m < 60 ? `Il y a ${m} min` : `Il y a ${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`;

/* ————— les jours passés : exemples, sauf aujourd'hui. « j » compte les jours en arrière ————— */
const SEM = { s: ['donnees'], t: 'Fichiers de la semaine en échec', d: 'Relancés à la main, par Luka' }, TOUS = ['app', 'itin', 'rapide', 'donnees', 'sig'];
const PASSE = [{ j: 1, t: 'Zone interdite', d: 'Reims, 2 km pendant 2 h, par le binôme' }, { j: 2, s: ['rapide'], t: 'Trajets lents pendant 25 min', d: '84 % en moins de 1 s' }, { j: 4, t: 'Signalement retiré', d: 'Accident, Reims, par Luka' }, { j: 7, ...SEM }, { j: 9, t: 'Application mise à jour', d: 'Par le binôme' }, { j: 11, s: TOUS, c: 'panne', t: 'Serveur arrêté pendant 18 min', d: 'Coupure de courant' }, { j: 14, ...SEM }, { j: 21, ...SEM }];
const jour = j => new Date(Date.UTC(2026, 11, 23 - j)), dit1 = s => s.replace(/(^| )1 /, '$11er '), dateL = j => { const s = dit1(jour(j).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })); return s[0].toUpperCase() + s.slice(1); }, dateC = j => dit1(jour(j).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' })), sem = j => jour(j).toLocaleDateString('fr-FR', { weekday: 'short', timeZone: 'UTC' });
const LENT = 'Trajets lents de 12 h 10 à 12 h 35, 81 % en moins de 1 s', NONCH = 'Parkings, feux, aires et péages non chargés, de 14 h 27 à 15 h 01';
/** Les jours à problème d'un service, aujourd'hui compris. */
const soucis = s => [...(panne() && TOUS.includes(s) ? [{ j: 0, c: 'panne', t: `Sans réponse depuis ${hm(NOW - 4)}` }] : E.c !== 'ok' && s === 'donnees' ? [{ j: 0, t: NONCH }] : E.c !== 'ok' && s === 'rapide' ? [{ j: 0, t: LENT }] : []), ...PASSE.filter(p => p.s?.includes(s))].filter(p => p.j < E.per);
const acte = (a, b, id) => E.actes.unshift({ t: NOW, a, b: `${b}, par ${MOI}`, id });

/* ————— l'état d'une source : une icône et un mot ————— */
const MOT = { ok: ['ok', 'check_circle', 'À jour'], manque: ['manque', 'warning', 'Manque'], panne: ['panne', 'error', 'Sans réponse'] };
const etat = k => { if (E.cours.has(k) || (k === 'lieux' && E.prep)) return `<span class="e cours"><i class="tourne"></i>En cours</span>`; const [c, i, t] = MOT[panne() ? 'panne' : manque(k) ? 'manque' : 'ok']; return `<span class="e ${c}">${ic(i)}${t}</span>`; };
const quand = s => E.refait.has(s.k) ? 'À l’instant' : manque(s.k) ? 'Jamais' : NOW - s.q < 30 ? ilya(NOW - s.q) : `Aujourd’hui à ${hm(s.q)}`;

/* ————— les panneaux du bandeau : ceux de la route ————— */
const PAN = {
  droit: '<svg viewBox="0 0 80 80" aria-hidden="true"><circle cx="40" cy="40" r="38" fill="#fff"/><circle cx="40" cy="40" r="34.500" fill="#1B6EF3"/><path d="M40 62V26" stroke="#fff" stroke-width="9"/><path d="M40 13 57 35H23z" fill="#fff" stroke="#fff" stroke-width="2" stroke-linejoin="round"/></svg>',
  attention: '<svg viewBox="0 0 80 80" aria-hidden="true"><path d="M40 13 70 66H10z" fill="#fff" stroke="#fff" stroke-width="16" stroke-linejoin="round"/><path d="M40 13 70 66H10z" fill="#fff" stroke="#D9341C" stroke-width="9" stroke-linejoin="round"/><path d="M40 30v17" stroke="#15181D" stroke-width="7" stroke-linecap="round"/><circle cx="40" cy="57.500" r="4.200" fill="#15181D"/></svg>',
  travaux: '<svg viewBox="0 0 80 80" aria-hidden="true"><circle cx="40" cy="40" r="34" fill="none" stroke="#ffffff33" stroke-width="8"/><path d="M40 6a34 34 0 0 1 34 34" fill="none" stroke="#fff" stroke-width="8" stroke-linecap="round"><animateTransform attributeName="transform" type="rotate" from="0 40 40" to="360 40 40" dur="1.400s" repeatCount="indefinite"/></path></svg>',
  interdit: '<svg viewBox="0 0 80 80" aria-hidden="true"><circle cx="40" cy="40" r="38" fill="#fff"/><circle cx="40" cy="40" r="34.500" fill="#D9341C"/><rect x="17" y="33" width="46" height="14" rx="2" fill="#fff"/></svg>',
};
function consigne() {
  const peages = ['Nouveaux prix des péages le 1er février', 'Voir', 'peages'];
  if (panne()) return { p: 'interdit', t: 'Zelo ne répond plus', s: 'Aucune nouvelle du serveur depuis 4 min. Les conducteurs en route gardent leur trajet.', b: ['Que vérifier', 'aide'] };
  if (E.c === 'ok') return { p: 'droit', t: 'Tout roule', s: 'Rien à régler. Toutes les données sont à jour.' };
  if (E.prep) return { p: 'travaux', t: 'Préparation en cours', s: 'Les restaurants et commerces seront sur la carte dans 15 min environ.', puis: peages };
  return { p: 'attention', t: 'Restaurants manquants', s: 'Leur fichier n’a pas pu être téléchargé. Il faut relancer sa préparation.', b: ['Relancer', 'lieux'], puis: peages };
}

/* ————— pages ————— */
const VUES = [['etat', 'État', 'speed'], ['donnees', 'Données', 'database'], ['signalements', 'Signalements', 'warning'], ['serveur', 'Serveur', 'dns']];
const entete = t => `<div class="titre"><h1>${t}</h1><span class="frais"></span></div>`, pos = m => (1 - (NOW - m) / 1440) * 100;
function piste(evts) { return `<div class="piste">${evts.map(([a, b, c, t]) => `<button class="${c}" style="left:${pos(a)}%;width:calc(${pos(b) - pos(a)}% + 4px)" data-b="${h(t)}" aria-label="${h(t)}"></button>`).join('')}</div>`; }
function jours(s) { const l = soucis(s); return `<div class="jours" style="--n:${E.per}">${Array.from({ length: E.per }, (_, k) => { const p = l.find(x => x.j === E.per - 1 - k), t = p && `${dateL(p.j)} : ${p.t[0].toLowerCase()}${p.t.slice(1)}`; return p ? `<button class="${p.c ?? ''}" data-b="${h(t)}" aria-label="${h(t)}"></button>` : '<i></i>'; }).join('')}</div>`; }
const periode = () => `<div class="periode"><div class="seg" role="group" aria-label="Période">${[[1, '24 heures'], [7, '7 jours'], [30, '30 jours']].map(([n, t]) => `<button data-per="${n}" aria-pressed="${E.per === n}">${t}</button>`).join('')}</div><span class="frais"></span></div>`;
function vueEtat() {
  const K = consigne(), P = panne(), fin = P ? [[NOW - 4, NOW, 'panne', `Sans réponse depuis ${hm(NOW - 4)}`]] : [], auj = E.c !== 'ok', M = (c, t) => `<span class="e ${c}">${ic({ ok: 'check_circle', manque: 'warning', panne: 'error' }[c])}${t}</span>`, okp = P ? M('panne', 'Panne') : M('ok', 'Marche');
  const L = [['app', 'Application', fin, okp], ['itin', 'Itinéraires', fin, okp], ['rapide', 'Rapidité<small>Trajets en moins de 1 s</small>', [...(auj ? [[730, 755, 'manque', LENT]] : []), ...fin], P ? okp : M('ok', auj ? '97 %' : '98 %')], ['donnees', 'Données', [...(auj ? [[867, 901, 'manque', NONCH]] : []), ...fin], P ? okp : E.c === 'auj' ? M('manque', '1 manque') : okp], ['sig', 'Signalements', fin, okp], ['sauv', 'Sauvegarde', [[180, 184, 'fait', 'Base de données sauvegardée à 3 h 00']], M('ok', 'Faite')]];
  const bilan = s => s === 'rapide' ? (E.per === 7 ? '96 %' : '97 %') : s === 'sauv' ? `${E.per} sur ${E.per}` : (n => n ? `${n} incident${n > 1 ? 's' : ''}` : 'Sans incident')(soucis(s).length);
  const J = [...(P ? [[NOW - 4, 'Le serveur ne répond plus', '', 1]] : []), ...(auj ? [...(E.prep ? [[NOW, 'Préparation des lieux relancée', `Par ${MOI}`]] : []), [901, 'Parkings, feux, aires et péages chargés', 'France entière'], [897, 'Nouvelle carte des routes', 'France entière'], [867, 'Parkings, feux, aires et péages non chargés', 'Relancés au redémarrage suivant', 1], [861, 'Application mise à jour', 'Couvre toute la France, par Luka'], [731, 'Fichiers de la semaine prêts', '']] : [[901, 'Données du jour chargées', 'France entière'], [731, 'Fichiers de la semaine prêts', '']]), [180, 'Base de données sauvegardée', '']];
  const JR = E.per === 1 ? [...E.actes.map(x => [x.t, x.a, x.b]), ...J].map(([t, ...x]) => [hm(t), ...x]) : [...J.filter(x => x[3] || /mise à jour/.test(x[1])).map(([, ...x]) => [dateC(0), ...x]), ...E.actes.map(x => [dateC(0), x.a, x.b]), ...PASSE.filter(p => p.j < E.per).map(p => [dateC(p.j), p.t, p.d, p.s])];
  const reps = E.per === 7 ? [6, 5, 4, 3, 2, 1, 0] : [29, 22, 15, 8, 0];
  $('#v-etat').innerHTML = `<div id="bandeau" aria-live="polite"><div class="p">${PAN[K.p]}</div><div class="tx"><h1>${K.t}</h1><p>${K.s}</p></div>${K.b ? `<button class="bt blanc" data-go="${K.b[1]}">${K.b[0]}</button>` : ''}</div>
    ${K.puis ? `<div class="puis"><span><i>Puis</i>&ensp;${K.puis[0]}</span><button data-f="${K.puis[2]}">${K.puis[1]}</button></div>` : ''}
    ${periode()}<div class="g"><div><section class="c"><h2>Services</h2><div class="jour">${L.map(([k, n, e, m]) => `<div class="sv"><b>${n}</b>${E.per === 1 ? piste(e) : jours(k)}${E.per === 1 ? m : `<span class="e">${bilan(k)}</span>`}</div>`).join('')}</div><div class="axe ${E.per > 1 ? 'mil' : ''}"><div>${E.per > 1 ? reps.map(j => `<span style="left:${(E.per - j - .5) / E.per * 100}%">${j ? E.per === 7 ? sem(j) : dateC(j) : 'Auj.'}</span>`).join('') : [NOW - 1440, 1260 - 1440, 180, 540, NOW].map((m, i) => `<span style="left:${pos(m)}%">${i === 4 ? 'Maintenant' : `${Math.floor(((m % 1440) + 1440) % 1440 / 60)} h`}</span>`).join('')}</div></div><p class="gris petit note">${E.per > 1 ? 'Jours passés et rapidité : exemples' : 'Rapidité : chiffres d’exemple'}</p></section>
      <section class="c"><div class="th"><h2>Trajets calculés</h2><div class="leg">${serie().noms.map(([n], i) => `<span style="--k:${i ? '#9AA3B0' : 'var(--bleu)'}">${n}</span>`).join('')}</div></div><p class="gris petit">Par ${E.per > 1 ? 'jour' : 'heure'}. Chiffres d’exemple</p><div id="trafic" tabindex="0" role="img"></div></section></div>
      <section class="c"><h2>Journal</h2><ul class="journal" style="margin-top:8px">${JR.map(([t, a, b, x]) => `<li class="${x ? 'pb' : ''}"><time>${t}</time><span><b>${a}</b>${b ? `<span class="gris">${b}</span>` : ''}</span></li>`).join('')}</ul></section></div>`;
  trafic();
}
function vueDonnees() {
  const ordre = [...SOURCES].sort((a, b) => manque(b.k) - manque(a.k));
  $('#v-donnees').innerHTML = `${entete('Données')}<section class="c tab">${ordre.map(s => `<div class="l"><span class="pic">${ic(s.ic)}</span><button class="nom" data-f="${s.k}">${s.n}</button><span class="nb">${manque(s.k) ? '<span class="gris">Aucun</span>' : s.nb ? `${nb(s.nb)} ${s.u}` : s.u}</span><span class="quand">${panne() ? `Aujourd’hui à ${hm(Math.min(s.q, NOW - 6))}` : quand(s)}<span class="gris petit rythme" style="display:block">${s.t}</span></span>${etat(s.k)}<button class="bt s ${manque(s.k) && !E.prep ? '' : 'doux'}" data-go="${s.k}" aria-label="Relancer, ${s.n}" ${panne() || E.cours.has(s.k) || (s.k === 'lieux' && E.prep) ? 'disabled' : ''}>Relancer</button></div>`).join('')}</section>`;
}
function vueServeur() {
  const P = panne(), J = (n, g, u, f, d) => `<section class="c jauge"><h2>${n}</h2><strong>${g}<small>${u}</small></strong><div class="barre"><i style="width:${f}%"></i></div><p class="gris petit">${d}</p></section>`, lien = (a, b, u) => `<div><dt>${a}</dt><dd>${u ? `<a href="${u}" target="_blank" rel="noopener" style="color:var(--bleu)">${b}</a>` : b}</dd></div>`, G = 'https://github.com/cytrafps/zelo';
  $('#v-serveur').innerHTML = `${entete('Serveur')}${P ? `<section class="c"><p><b>Ces chiffres datent de ${hm(NOW - 5)}.</b> Le serveur ne répond plus depuis.</p></section>` : ''}<div class="g3">${J('Disque', '21 Go', 'libres', 49, '21 Go utilisés sur 42')}${J('Mémoire', '1,4 Go', 'libre', 77, '4,8 Go utilisés sur 6,2')}${J('Météo gratuite', '9 588', 'appels restants', 4, '412 appels aujourd’hui sur 10 000. Chiffre d’exemple')}</div>
    <div class="g3"><section class="c"><h2>En ligne</h2><dl class="info" style="margin-top:14px">${lien('Application', '23 décembre, 14 h 58', `${G}/commit/4b30283`)}${lien('Carte des routes', '23 décembre, 14 h 57', `${G}/commit/01a777d`)}${lien('Panneaux et feux', '23 décembre, 15 h 01')}</dl></section>
    <section class="c"><h2>Sauvegarde</h2><dl class="info" style="margin-top:14px">${lien('Dernière', 'Cette nuit à 3 h 00')}${lien('Gardées', '14 jours')}${lien('Copie hors de la maison', 'Google Drive, chiffrée')}</dl></section>
    <section class="c"><h2>Accès</h2><dl class="info" style="margin-top:14px">${lien(MOI, 'Connecté')}${lien('Binôme', 'Vu hier à 21 h 14')}${lien('Connexion', 'Compte GitHub')}</dl><button class="bt doux s" data-porte="entree" style="width:100%;margin-top:18px">Se déconnecter</button></section></div>`;
}

/* ————— trajets par heure : aujourd'hui, et le même jour la semaine d'avant ————— */
const AUJ = [6, 3, 2, 2, 5, 18, 64, 142, 168, 97, 74, 83, 121, 109, 92, 104], AV = [8, 4, 2, 1, 4, 15, 58, 131, 151, 90, 70, 78, 112, 101, 88, 97, 138, 176, 149, 86, 52, 38, 27, 14];
let tr = null;
/** Un jour type par jour de la semaine, un peu moins chaque semaine en arrière. Le mercredi d'avant vaut la somme de AV. */
const PARJ = [1040, 1600, 1650, 1720, 1680, 1860, 1400], total = j => Math.round(PARJ[jour(j).getUTCDay()] * (1 - .0025 * j) * (1 + .03 * Math.sin(j * 3 * Math.PI / 7)));
function serie() {
  const a = panne() ? AUJ.slice(0, 15) : AUJ, n = E.per; if (n === 1) return { a, v: AV, n: 24, max: 200, g: 38, reps: [0, 6, 12, 18, 23], rep: k => `${k} h`, titre: k => `${k} h à ${k + 1} h`, noms: [['Aujourd’hui', 'aujourd’hui'], ['Mercredi dernier', 'mercredi dernier']] };
  const J = k => n - 1 - k, avant = n === 7 ? 7 : 28; return { a: Array.from({ length: n }, (_, k) => J(k) ? total(J(k)) : a.reduce((x, y) => x + y)), v: Array.from({ length: n }, (_, k) => total(J(k) + avant)), n, max: 2000, g: 48, encours: true, reps: n === 7 ? [0, 1, 2, 3, 4, 5, 6] : innerWidth < 500 ? [0, 14, 29] : [0, 7, 14, 21, 29], rep: k => J(k) ? n === 7 ? sem(J(k)) : dateC(J(k)) : 'Auj.', titre: k => `${dateL(J(k))}${J(k) ? '' : ', en cours'}`, noms: [[`${n} derniers jours`, 'trajets'], n === 7 ? ['Semaine d’avant', 'la semaine d’avant'] : ['4 semaines plus tôt', '4 semaines plus tôt']] };
}
function trafic(i = null) {
  const z = $('#trafic'); if (!z) return; const Q = serie(), { a, v: AV, g } = Q, W = z.clientWidth, H = z.clientHeight, d = 8, b = 26, x = k => g + (W - g - d) * k / (Q.n - 1), y = v => 8 + (H - b - 8) * (1 - v / Q.max), L = l => l.map((v, k) => `${k ? 'L' : 'M'}${x(k).toFixed(1)},${y(v).toFixed(1)}`).join(''), f = a.length - 1; tr = { x, W, g, d, n: Q.n };
  z.setAttribute('aria-label', `Trajets calculés par ${Q.n === 24 ? 'heure' : 'jour'}. ${Q.noms[0][0]} : ${a.map((v, k) => `${Q.titre(k)}, ${v}`).join(' ; ')}. Chiffres d’exemple.`);
  z.innerHTML = `<svg aria-hidden="true">${[0, Q.max / 2, Q.max].map(v => `<path d="M${g} ${y(v)}H${W - d}" stroke="var(--sep)"/><text x="${g - 10}" y="${y(v) + 4}" text-anchor="end">${nb(v)}</text>`).join('')}${Q.reps.map(k => `<text x="${x(k)}" y="${H - 4}" text-anchor="${k === Q.n - 1 ? 'end' : k ? 'middle' : 'start'}">${Q.rep(k)}</text>`).join('')}
    <path d="${L(AV)}" fill="none" stroke="#9AA3B0" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/><path d="${L(Q.encours ? a.slice(0, -1) : a)}" fill="none" stroke="var(--bleu)" stroke-width="2.500" stroke-linejoin="round" stroke-linecap="round"/>${Q.encours ? `<path d="M${x(f - 1)} ${y(a[f - 1])}L${x(f)} ${y(a[f])}" stroke="var(--bleu)" stroke-width="2.500" stroke-linecap="round" stroke-dasharray="1 6"/>` : ''}${i === null ? '' : `<path d="M${x(i)} 8V${H - b}" stroke="var(--t2)" stroke-opacity=".5"/><circle cx="${x(i)}" cy="${y(AV[i])}" r="4.500" fill="#9AA3B0" stroke="var(--surface)" stroke-width="2"/>`}${(i === null ? [f] : a[i] !== undefined ? [i] : []).map(k => `<circle cx="${x(k)}" cy="${y(a[k])}" r="5" fill="var(--bleu)" stroke="var(--surface)" stroke-width="2"/>`).join('')}</svg>`;
  if (i !== null) { const r = z.getBoundingClientRect(); bulle(`<span class="v"></span>`, r.left + x(i), r.top + 4); const B = $('#bulle'); B.innerHTML = ''; const t = document.createElement('span'); t.textContent = Q.titre(i); B.append(t); for (const [v, n, k] of [[a[i], Q.noms[0][1], 'var(--bleu)'], [AV[i], Q.noms[1][1], '#9AA3B0']]) if (v !== undefined) { const e = document.createElement('div'); e.style.setProperty('--k', k); const s = document.createElement('b'); s.textContent = nb(v); e.append(s, n); B.append(e); } }
}
function bulle(t, x, y) { const b = $('#bulle'); if (t === null) return b.classList.remove('la'); b.textContent = t.startsWith('<') ? '' : t; b.classList.add('la'); requestAnimationFrame(() => { const w = b.offsetWidth; b.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, x - w / 2))}px`; b.style.top = `${Math.max(8, y - b.offsetHeight - 10)}px`; }); }

/* ————— signalements : retirer, ou interdire une zone ————— */
let carte = null, rep = [];
/* Dernier nombre : jusqu'où va la ville, en km. Le vrai produit ne le devinera pas : l'ordre du préfet le dit (ADR 0027). */
const VILLES = [['Reims', 4.0317, 49.2583, 5], ['Lyon', 4.8357, 45.764, 10], ['Strasbourg', 7.7521, 48.5734, 7], ['Paris', 2.3488, 48.8534, 15], ['Marseille', 5.3698, 43.2965, 9], ['Bordeaux', -.5792, 44.8378, 9], ['Toulouse', 1.444, 43.6045, 9], ['Nantes', -1.5536, 47.2184, 8], ['Lille', 3.0573, 50.6292, 9]];
/** Où tombe la zone, et ce qu'elle cache : à lire avant d'interdire. */
const proche = p => VILLES.map(([n, a, b, r]) => ({ n, d: dist(p, [a, b]) / 1000, r })).sort((a, b) => a.d - b.d)[0], enVille = p => { const v = proche(p); return v.d < v.r; }, ville = p => { const v = proche(p); return enVille(p) ? v.n : `À ${nb(Math.round(v.d))} km de ${v.n}`; };
/** La loi s'arrête à 2 km en ville. L'ordre dit si on y est ; la carte ne fait que proposer. */
const agglo = z => z.agglo ?? enVille(z.p);
const place = p => { E.zone.p = p; borne(); dessineZones(); listeSig(); };
function borne() { if (E.zone.r > 2 && agglo(E.zone)) { E.zone.r = 2; dit('En ville, 2 km au plus'); } }
const caches = z => { const l = SIG.filter(s => !E.retires.has(s.i) && !SECURITE.includes(s.t) && dist(z.p, s.p) < z.r * 1000); return l.length ? `Cache ${l.length > 1 ? `${l.length} signalements` : `1 signalement : ${l[0].n.toLowerCase()}`}` : 'Ne cache aucun signalement en ce moment'; };
function listeSig() {
  const l = sigs(), z = E.zone, c = $('#v-signalements .c'); if (!c) return;
  if (z) c.innerHTML = `<div class="zone"><div class="haut"><h2>Interdire une zone</h2><button class="rond" data-annule aria-label="Fermer">${ic('close')}</button></div><p class="gris">Sur ordre de la préfecture seulement. Touche la carte pour la placer. Les accidents et les obstacles restent visibles.</p><div class="lieu">${ic('do_not_disturb_on')}<span><b>${ville(z.p)}</b><span>${caches(z)}</span></span></div>
    <div><h3>D’après l’ordre, le contrôle est</h3><div class="choix">${[[1, 'En ville'], [0, 'Hors des villes']].map(([v, t]) => `<button data-agglo="${v}" aria-pressed="${agglo(z) === !!v}">${t}</button>`).join('')}</div></div>
    <div><h3>Rayon</h3><p class="gris petit">${agglo(z) ? '2 km au plus en ville' : '10 km au plus hors des villes'}</p><div class="choix">${[1, 2, 5, 10].map(r => `<button data-r="${r}" aria-pressed="${z.r === r}" ${r > 2 && agglo(z) ? 'disabled' : ''}>${r} km</button>`).join('')}</div></div><div><h3>Durée</h3><p class="gris petit">2 h au plus pour un contrôle d’alcool ou de drogue</p><div class="choix">${[1, 2, 6, 12].map(r => `<button data-d="${r}" aria-pressed="${z.d === r}">${r} h</button>`).join('')}</div></div>
    <button class="bt rouge" data-interdit>Interdire jusqu’à ${hm(NOW + z.d * 60)}</button></div>`;
  else c.innerHTML = `${E.zones.map((q, i) => `<div class="it"><span class="pic" style="width:52px;height:52px">${ic('do_not_disturb_on')}</span><span><b>Zone interdite</b><span>${ville(q.p)}, ${q.r} km, jusqu’à ${hm(NOW + q.d * 60)}</span><span>Par ${MOI}</span></span><button class="bt doux s" data-leve="${i}">Lever</button></div>`).join('')}
    ${l.map(s => `<button class="it" data-s="${s.i}" aria-pressed="${E.sel === s.i}"><img src="${ICONES[s.t]}" alt=""><span><b>${s.n}</b><span>${s.ou}</span><span>${ilya(s.m)}${`, confirmé ${s.oui} fois`}</span></span></button>${E.sel === s.i ? `<div class="sact"><button class="bt s rouge" data-ret="${s.i}">Retirer</button></div>` : ''}`).join('') || `<p class="gris" style="padding:16px 12px">${panne() ? 'Le serveur ne répond plus. Les signalements reviendront avec lui.' : 'Aucun signalement en ce moment.'}</p>`}
    <div class="pied"><button class="bt doux" data-zone ${panne() ? 'disabled' : ''}>Interdire une zone</button></div>`;
}
function vueSig() {
  if (!$('#cadre')) $('#v-signalements').innerHTML = `${entete('Signalements')}<div class="sig"><section class="c"></section><div id="cadre"><div id="carte" role="region" aria-label="Carte des signalements"></div><div id="credit">© OpenStreetMap, OpenFreeMap</div></div></div>`;
  listeSig(); if (!carte) carteInit(); else { carte.resize(); reperes(); }
}
const octets = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
maplibregl.addProtocol('z', async ({ url }) => {
  const [, type, ...r] = url.replace('z://', '/').split('/'); if (type === 'g') return { data: octets(GLYPHES[decodeURIComponent(r.join('/')).replace('.pbf', '')] ?? '').buffer };
  const t = TUILES[r.join('/')]; if (!t) throw Object.assign(new Error('hors zone'), { status: 404 }); return { data: await new Response(new Blob([octets(t)]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() };
});
const TONS = { jour: { sol: '#E4E8EE', mur: '#E9EDF3', toit: '#F6F8FB', vert: '#C4D6C6', eau: '#A6C5E6', rue: '#FFFFFF', bord: '#C0C7D1', vite: '#F7F2E3', nom: '#39404C', halo: '#EDF0F4', pays: '#98A2B1' }, nuit: { sol: '#14171C', mur: '#262B34', toit: '#3A4250', vert: '#121A19', eau: '#0C1622', rue: '#2B3039', bord: '#0D0F13', vite: '#36445A', nom: '#AEB6C2', halo: '#0D0F13', pays: '#4A5362' } };
function style() {
  const s = ZStyle.mapStyle(E.nuit), t = TONS[E.nuit ? 'nuit' : 'jour']; s.glyphs = 'z://g/{fontstack}/{range}.pbf'; s.sources = { omt: { type: 'vector', tiles: ['z://t/{z}/{x}/{y}'], minzoom: 11, maxzoom: 14 }, fr: { type: 'vector', tiles: ['z://t/{z}/{x}/{y}'], minzoom: 3, maxzoom: 6 }, zone: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } } };
  for (const l of s.layers) { if (l.type === 'background') l.paint['background-color'] = t.sol; else if (/parcs|verdure/.test(l.id)) l.paint['fill-color'] = t.vert; else if (/eau/.test(l.id)) l.paint[`${l.type}-color`] = t.eau; else if (l.type === 'line') l.paint['line-color'] = /bord/.test(l.id) ? t.bord : /autoroutes/.test(l.id) ? t.vite : t.rue; else if (l.type === 'symbol') Object.assign(l.paint, { 'text-color': t.nom, 'text-halo-color': t.halo }); else if (l.id === 'batiments') Object.assign(l.paint, { 'fill-extrusion-color': ['interpolate', ['linear'], ['coalesce', ['get', 'render_height'], 6], 0, t.mur, 40, t.toit], 'fill-extrusion-opacity': 1 }); }
  s.layers = s.layers.filter(l => l.id !== 'lieux-reperes' && l.id !== 'villes'); const i = 1, F = (id, type, couche, paint, x = {}) => ({ id, type, source: 'fr', 'source-layer': couche, maxzoom: 11, paint, ...x });
  s.layers.splice(i, 0, F('fr-eau', 'fill', 'water', { 'fill-color': t.eau }), F('fr-routes', 'line', 'transportation', { 'line-color': t.rue, 'line-width': ['interpolate', ['linear'], ['zoom'], 5, 1, 10, 4] }), F('fr-pays', 'line', 'boundary', { 'line-color': t.pays, 'line-width': 1.2 }));
  s.layers.push(F('fr-villes', 'symbol', 'place', { 'text-color': t.nom, 'text-halo-color': t.halo, 'text-halo-width': 1.6 }, { layout: { 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Bold'], 'text-size': 13, 'text-padding': 8 } }), { id: 'z-f', type: 'fill', source: 'zone', paint: { 'fill-color': '#D9341C', 'fill-opacity': .18 } }, { id: 'z-t', type: 'line', source: 'zone', paint: { 'line-color': '#D9341C', 'line-width': 2.5 } });
  return s;
}
const FR = [[-4.6, 42.2], [8.0, 51.0]];
function carteInit() {
  carte = new maplibregl.Map({ container: 'carte', style: style(), bounds: FR, fitBoundsOptions: { padding: 24 }, minZoom: 3.6, maxZoom: 16, attributionControl: false, dragRotate: false, fadeDuration: 100 }); carte.on('error', () => {}); carte.touchZoomRotate.disableRotation();
  carte.on('zoomend', reperes); carte.on('style.load', () => { reperes(); dessineZones(); }); carte.on('click', e => E.zone && place(e.lngLat.toArray()));
}
/** Vus de loin, les signalements d'une même ville tiennent en un seul repère, avec leur nombre. */
function reperes() {
  rep.forEach(m => m.remove()); const g = []; for (const s of sigs()) { const q = carte.project(s.p), v = g.find(x => Math.hypot(x.q.x - q.x, x.q.y - q.y) < 40); v ? v.l.push(s) : g.push({ q, l: [s] }); }
  rep = g.map(({ l }) => {
    const s = l.find(x => x.i === E.sel) ?? l[0], e = document.createElement('button'), i = new Image(); e.className = `mk ${E.sel === s.i ? 'on' : ''}`; e.setAttribute('aria-label', l.length > 1 ? `${l.length} signalements` : `${s.n}, ${s.ou}`); i.src = ICONES[s.t]; i.alt = ''; e.append(i);
    if (l.length > 1) { const n = document.createElement('em'); n.textContent = l.length; e.append(n); } e.onclick = v => { v.stopPropagation(); if (E.zone) return place(s.p); l.length > 1 && E.sel !== s.i ? va(() => carte.jumpTo({ center: s.p, zoom: 11.8 })) : choisit(s.i); };
    return new maplibregl.Marker({ element: e }).setLngLat(s.p).addTo(carte);
  });
}
const cercle = z => ({ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [Array.from({ length: 65 }, (_, k) => { const a = k * Math.PI / 32; return [z.p[0] + z.r * 1000 * Math.cos(a) / (111320 * Math.cos(z.p[1] * Math.PI / 180)), z.p[1] + z.r * 1000 * Math.sin(a) / 110540]; })] } });
function dessineZones() { carte?.getSource('zone')?.setData({ type: 'FeatureCollection', features: [...E.zones, ...(E.zone ? [E.zone] : [])].map(cercle) }); }
/** Entre la France et une ville, la maquette n'a pas toutes les tuiles : on fond au lieu de survoler. */
function va(f) { const c = $('#carte'); c.style.transition = 'opacity .18s'; c.style.opacity = 0; setTimeout(() => { f(); c.style.opacity = 1; }, calme ? 0 : 190); }
function choisit(i) { const loin = E.sel === null || dist(SIG.find(s => s.i === E.sel).p, SIG.find(s => s.i === i).p) > 2e4; E.sel = E.sel === i ? null : i; listeSig(); reperes(); if (E.sel === null) return va(() => carte.fitBounds(FR, { padding: 24, duration: 0 })); const p = SIG.find(s => s.i === i).p; loin ? va(() => carte.jumpTo({ center: p, zoom: 13.4 })) : carte.easeTo({ center: p, zoom: 13.4 }); }

/* ————— fiche d'une source ————— */
let retour = null;
function fiche(k) {
  const s = S(k), m = manque(k), F = $('#fiche'); if (!F.classList.contains('la')) retour = document.activeElement;
  F.innerHTML = `<div class="haut"><span class="pic">${ic(s.ic)}</span><h2>${s.n}</h2><button class="rond" data-ferme aria-label="Fermer">${ic('close')}</button></div>${etat(k)}
    ${m && !E.prep ? '<p>Le fichier de la semaine n’existe pas encore : son téléchargement s’est figé chez Geofabrik.</p><div class="tech">extrait OSM: HTTP 404</div>' : ''}
    <dl class="info"><div><dt>Sur la carte</dt><dd>${m ? 'Aucun' : s.nb ? `${nb(s.nb)} ${s.u}` : s.u}</dd></div>${m ? `<div><dt>Attendus</dt><dd>${nb(s.nb)} ${s.u}</dd></div>` : ''}<div><dt>Rythme</dt><dd>${s.t}</dd></div><div><dt>Source</dt><dd>${s.d}</dd></div></dl>
    <div><h2 style="font:600 17px/24px GSF">Derniers passages</h2><ul class="journal">${[...(E.refait.has(k) ? [[NOW, 1]] : []), ...s.runs].map(([t, ok]) => `<li class="${ok ? '' : 'pb'}"><time>${hm(t)}</time><b>${ok || E.c === 'ok' ? 'Réussi' : 'Échec'}</b></li>`).join('')}</ul></div>
    <button class="bt" data-go="${k}" ${panne() || E.cours.has(k) || (k === 'lieux' && E.prep) ? 'disabled' : ''} style="margin-top:auto">Relancer</button>`;
  F.dataset.k = k; F.classList.add('la'); $('#voile').classList.add('la'); if (!F.contains(document.activeElement)) $('[data-ferme]', F).focus();
}
/** En panne, Grafana et Argo CD sont en panne aussi : ils tournent sur le même serveur. On dit donc où regarder, dans l'ordre. */
function aide() {
  const F = $('#fiche'), l = (a, b) => `<li><span><b>${a}</b><span class="gris">${b}</span></span></li>`; retour = document.activeElement; delete F.dataset.k;
  F.innerHTML = `<div class="haut"><h2>Que vérifier</h2><button class="rond" data-ferme aria-label="Fermer">${ic('close')}</button></div><p class="gris">Dans cet ordre, du plus fréquent au plus rare.</p><ol class="etapes" style="list-style:none;margin:0;padding:0">${l('Internet à la maison', 'La box répond-elle ? Un autre appareil a-t-il du réseau ?')}${l('Proxmox', 'La machine zelo-k3s est-elle allumée ? Sinon, la démarrer.')}${l('Le tunnel', 'Est-il vert dans Cloudflare ? S’il est rouge, le serveur est coupé d’Internet.')}</ol><a class="bt" style="margin-top:auto" href="https://dash.cloudflare.com" target="_blank" rel="noopener">Ouvrir Cloudflare</a>`;
  F.classList.add('la'); $('#voile').classList.add('la'); $('[data-ferme]', F).focus();
}
function ferme() { $('#fiche').classList.remove('la'); $('#voile').classList.remove('la'); retour?.isConnected && retour.focus(); retour = null; }

/* ————— actions ————— */
let ditT = 0; function dit(t, b, f) { const d = $('#dit'); $('span', d).textContent = t; const q = $('button', d); q.textContent = b ?? ''; q.onclick = () => { f?.(); d.classList.remove('la'); }; d.classList.add('la'); clearTimeout(ditT); ditT = setTimeout(() => d.classList.remove('la'), b ? 7000 : 3500); }
function relance(k) {
  if (k === 'aide') return aide();
  if (k === 'lieux' && E.c === 'auj') { E.prep = true; rend(true); return; }
  E.cours.add(k); rend(); setTimeout(() => { E.cours.delete(k); if (panne()) return rend(); E.refait.add(k); acte('Source relancée', S(k).n); rend(); dit(`${S(k).n} : à jour`); }, 2200);
}
function rend(neuf) {
  const n = E.c === 'auj' && !E.prep ? 1 : 0;
  $('nav').querySelectorAll('.n,.bas').forEach(e => e.remove()); const foyer = document.activeElement?.dataset?.v;
  $('nav').insertAdjacentHTML('beforeend', `${VUES.map(([k, t, i]) => `<button class="n" data-v="${k}" ${E.v === k ? 'aria-current="page"' : ''}>${ic(i)}<span>${t}</span>${k === 'donnees' && n ? `<em aria-label="${n} à régler">${n}</em>` : ''}</button>`).join('')}<div class="bas"><button data-jn>${ic(E.nuit ? 'light_mode' : 'dark_mode')}${E.nuit ? 'Jour' : 'Nuit'}</button><a href="https://github.com/cytrafps/zelo" target="_blank" rel="noopener">${ic('open_in_new')}GitHub</a><button data-porte="entree">${ic('logout')}Se déconnecter</button></div>`);
  if (foyer) $(`nav [data-v=${foyer}]`)?.focus();
  for (const v of $$('.vue')) v.classList.toggle('la', v.id === `v-${E.v}`); ({ etat: vueEtat, donnees: vueDonnees, signalements: vueSig, serveur: vueServeur })[E.v](); if (neuf) $('#bandeau')?.classList.add('neuf');
  if ($('#fiche').classList.contains('la') && $('#fiche').dataset.k) fiche($('#fiche').dataset.k); $$('#cas button').forEach(b => b.setAttribute('aria-pressed', E.porte ? b.dataset.porte === (E.porte === 'refus' ? 'refus' : 'entree') : b.dataset.c === E.c)); $('#cas').classList.toggle('porte', !!E.porte); entree(); fraicheur();
}
/* ————— connexion : le tableau de bord n'existe pas pour qui n'est pas de l'équipe ————— */
function entree() {
  const z = $('#entree'), p = E.porte; for (const e of [$('nav'), $('main')]) e.inert = !!p; z.classList.toggle('la', !!p); if (!p) return void (z.innerHTML = '');
  const [t, s, b] = p === 'refus' ? ['Accès refusé', 'Ce compte n’est pas dans l’équipe. Demande à Luka de l’ajouter.', 'Changer de compte'] : ['Zelo Admin', 'Réservé à l’équipe.', 'Continuer avec GitHub'];
  z.innerHTML = `<div class="carte-e"><div class="p">${p === 'refus' ? PAN.interdit : LOGO}</div><h1>${t}</h1><p>${s}</p><button class="bt blanc" data-porte="${p === 'refus' ? 'entree' : 'attente'}" ${p === 'attente' ? 'disabled' : ''}>${p === 'attente' ? '<i class="tourne"></i>Connexion' : b}</button></div>`;
}
function porte(p) { E.porte = p; $('#dit').classList.remove('la'); rend(); $('#entree .bt')?.focus(); if (p === 'attente') setTimeout(() => { if (E.porte !== 'attente') return; E.porte = null; E.v = 'etat'; rend(true); $('nav .n')?.focus({ preventScroll: true }); scrollTo(0, 0); }, 1100); }
let age = 3; const fraicheur = () => $$('.frais').forEach(e => { e.textContent = panne() ? `Dernières nouvelles à ${hm(NOW - 4)}` : `Mis à jour il y a ${age} s`; }); setInterval(() => { age = age >= 29 ? 1 : age + 1; fraicheur(); }, 1000);
addEventListener('click', e => {
  const b = e.target.closest('button,a'); if (e.target.id === 'voile') return ferme(); if (!b) return; const d = b.dataset;
  if (d.v) { E.v = d.v; E.zone = null; $('#dit').classList.remove('la'); rend(); scrollTo(0, 0); } else if (d.go) relance(d.go); else if (d.f) fiche(d.f); else if ('ferme' in d) ferme(); else if (d.c) { Object.assign(E, { c: d.c, prep: false, sel: null, zone: null, zones: [], actes: [], porte: null }); E.cours.clear(); E.refait.clear(); E.retires.clear(); ferme(); rend(true); }
  else if (d.per) { E.per = +d.per; bulle(null); rend(); $(`[data-per="${d.per}"]`).focus(); } else if (d.porte) { ferme(); porte(d.porte); }
  else if ('jn' in d) { E.nuit = !E.nuit; document.documentElement.classList.toggle('nuit', E.nuit); carte?.setStyle(style(), { diff: false }); rend(); }
  else if (d.s) choisit(+d.s); else if (d.ret) { const i = +d.ret, s = SIG.find(q => q.i === i); E.retires.add(i); acte('Signalement retiré', `${s.n}, ${s.ou}`, i); E.sel = null; listeSig(); reperes(); va(() => carte.fitBounds(FR, { padding: 24, duration: 0 })); dit('Signalement retiré', 'Annuler', () => { E.retires.delete(i); E.actes = E.actes.filter(x => x.id !== i); listeSig(); reperes(); }); }
  else if ('zone' in d) { const s = SIG.find(q => q.i === E.sel); E.zone = { p: s ? s.p : [4.0317, 49.2583], r: 2, d: 2 }; E.sel = null; listeSig(); dessineZones(); va(() => carte.jumpTo({ center: E.zone.p, zoom: 11.6 })); }
  else if (d.agglo) { E.zone.agglo = d.agglo === '1'; borne(); dessineZones(); listeSig(); $(`[data-agglo="${d.agglo}"]`).focus(); }
  else if ('annule' in d) { E.zone = null; listeSig(); dessineZones(); va(() => carte.fitBounds(FR, { padding: 24, duration: 0 })); } else if (d.r || d.d) { if (d.r) { E.zone.r = +d.r; dessineZones(); carte.easeTo({ zoom: Math.max(11, 12.6 - Math.log2(E.zone.r)) }); } else E.zone.d = +d.d; listeSig(); $(d.r ? `[data-r="${d.r}"]` : `[data-d="${d.d}"]`).focus(); }
  else if ('interdit' in d) { const z = E.zone; E.zones.push(z); acte('Zone interdite', `${ville(z.p)}, ${z.r} km jusqu’à ${hm(NOW + z.d * 60)}`); E.zone = null; listeSig(); reperes(); dessineZones(); dit('Zone interdite'); } else if (d.leve) { acte('Interdiction levée', ville(E.zones.splice(+d.leve, 1)[0].p)); listeSig(); reperes(); dessineZones(); dit('Interdiction levée'); }
});
addEventListener('keydown', e => {
  if (e.key === 'Escape') { if ($('#fiche').classList.contains('la')) ferme(); else if (E.zone) $('[data-annule]')?.click(); }
  if (e.key === 'Tab' && $('#fiche').classList.contains('la')) { const f = $$('#fiche button:not([disabled]),#fiche a'), a = f[0], z = f.at(-1); if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); } }
  if (e.target.id === 'trafic' && /Arrow(Left|Right)/.test(e.key)) { e.preventDefault(); tr.k = Math.max(0, Math.min(tr.n - 1, (tr.k ?? (tr.n === 24 ? 15 : tr.n - 1)) + (e.key === 'ArrowRight' ? 1 : -1))); const k = tr.k; trafic(k); tr.k = k; }
});
addEventListener('pointermove', e => {
  const z = e.target.closest?.('#trafic'), b = e.target.closest?.('[data-b]'); if (z) { const r = z.getBoundingClientRect(), k = Math.round((e.clientX - r.left - tr.g) / (tr.W - tr.g - tr.d) * (tr.n - 1)); trafic(Math.max(0, Math.min(tr.n - 1, k))); z._on = true; } else if (b) { const r = b.getBoundingClientRect(); bulle(b.dataset.b, r.left + r.width / 2, r.top + 8); } else { bulle(null); const t = $('#trafic'); if (t?._on) { t._on = false; trafic(); } }
});
addEventListener('focusin', e => { const b = e.target.closest?.('[data-b]'); if (b) { const r = b.getBoundingClientRect(); bulle(b.dataset.b, r.left + r.width / 2, r.top + 8); } }); addEventListener('focusout', () => bulle(null)); addEventListener('resize', () => trafic());
document.documentElement.classList.toggle('nuit', E.nuit); rend(); window.Z = { E, rend, carte: () => carte };
