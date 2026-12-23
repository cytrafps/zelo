/* ————— la recherche : vrais lieux (OpenStreetMap), vraies adresses (BAN), vrais trajets (API de Zelo) ————— */
const plat = s => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[-’'.,&]/g, ' ');
const MIN = m => m % 1440 === 0 ? 'minuit' : m % 60 ? heure(m) : `${Math.floor(m / 60) % 24}${NB}h`;   // « 19 h 30 », « 19 h »
const petit = s => s && s[0].toLowerCase() + s.slice(1);

/* Catégories : nom, icône, mots qui y mènent */
const CATS = {
  carburant: ['Carburant', 'local_gas_station', 'carburant essence station gazole diesel sp95 sp98 e10 plein'],
  parking: ['Parkings', 'local_parking', 'parking stationnement garer stationner'],
  recharge: ['Bornes', 'ev_station', 'borne recharge electrique recharger'],
  manger: ['Restaurants', 'restaurant', 'restaurant resto manger dejeuner diner restaurants'],
  courses: ['Courses', 'shopping_cart', 'supermarche courses epicerie superette hypermarche'],
  pharmacie: ['Pharmacies', 'medication', 'pharmacie pharmacies medicament'],
  boulangerie: ['Boulangeries', 'bakery_dining', 'boulangerie boulangeries pain croissant patisserie'],
  cafe: ['Cafés', 'local_cafe', 'cafe cafes bar terrasse'],
  banque: ['Banques', 'account_balance', 'banque banques distributeur retrait argent billets'],
  garage: ['Garages', 'build', 'garage garages garagiste pneu pneus vidange reparation'],
  lavage: ['Lavage', 'local_car_wash', 'lavage laver'],
  hotel: ['Hôtels', 'hotel', 'hotel hotels dormir chambre'],
};
const GRILLE = ['carburant', 'parking', 'recharge', 'manger', 'courses', 'pharmacie', 'cafe', 'hotel'];
const GLYPHE = { sante: 'local_hospital', poste: 'mail', culture: 'theaters', public: 'account_balance', ecole: 'school', parc: 'park', sport: 'fitness_center', gare: 'train', culte: 'church', boutique: 'local_mall', adresse: 'location_on', ...Object.fromEntries(Object.entries(CATS).map(([k, c]) => [k, c[1]])) };
const PLURIEL = l => l === 'Bureau de poste' ? 'Bureaux de poste' : l === 'Hôpital' ? 'Hôpitaux' : / /.test(l) || /[sxz]$/.test(l) ? l : l + (l.endsWith('eau') ? 'x' : 's');
const VIDES = new Set('un une le la les l d des du de a au aux en et ou je tu veux cherche trouve moi vers chez pres proche autour plus qui est encore maintenant ici aller avec pour'.split(' '));

/* ————— la fiche d'un lieu : le bloc de Google, puis « Partir » —————
   Google n'autorise ses notes, avis et photos à côté de notre carte que dans son propre bloc (Places UI Kit) : on choisit ce qu'il
   montre, ses couleurs, sa police et ses boutons. Le café, sa note et ses avis sont inventés ; photo Rachel Michetti, CC0. Les vrais
   lieux n'ont pas de note ici : on n'en invente pas. Ils montrent la fiche quand Google ne répond pas. */
const JOUR = [0, 1, 2, 3, 4, 5, 6].map(j => [j * 1440 + 450, j * 1440 + 1140]);
const EXEMPLE = { id: 'exemple', nom: 'Café Zelo', cat: 'cafe', aussi: 'manger', lib: 'Café', p: [4.0288, 49.2547], adr: '12 place d’Erlon', ville: 'Reims', h: JOUR, tel: '', cui: '', ico: 'local_cafe', mots: ['cafe', 'zelo'], autres: [], sien: -1,
  google: { note: 4.6, avis: 312, prix: '10 à 20 €', photo: '%PHOTO%', lus: [['Camille', 'il y a 2 semaines', 5, 'Très bon café et un vrai accueil. Il y a de la place en terrasse, même le samedi.'], ['Hugo', 'il y a 1 mois', 4, 'Parfait pour travailler le matin. Un peu bruyant à midi.']] } };
const etoiles = n => `<span class="etoiles" role="img" aria-label="${String(n).replace('.', ',')} sur 5"><i>${svg('star').repeat(5)}</i><i style="width:${n * 20}%">${svg('star').repeat(5)}</i></span>`;
function ficheLieu(l, depuis) {
  const retour = { resultats: () => resultats(resultats.s), recherche: () => recherche({ texte: recherche.q }) }[etape] ?? accueil, G = l.google, h = etat(l);
  debut('lieu'); bandeauFerme(); pastilles(false); efface(); pose('autre'); pose('pied'); garee = null; sortVoiture(); auto.taille = 38; voile.vers(0); auSol(false); const r = prepare(l.r[0]);
  const p = feuille(`<div class="google">${G ? `<img class="photo" src="${G.photo}" alt="Photo du lieu" draggable="false">` : ''}<div class="tete"><div><h2><span data-nom style="display:inline-block">${ech(l.nom)}</span></h2></div><button class="ferme" data-garder aria-label="Garder dans tes favoris" aria-pressed="${favoris.includes(l.id)}">${svg(favoris.includes(l.id) ? 'bookmark_plein' : 'bookmark')}</button><button class="ferme" data-x aria-label="Fermer">${svg('close')}</button></div>
    ${G ? `<p class="note"><b>${String(G.note).replace('.', ',')}</b>${etoiles(G.note)}<span>${G.avis} avis</span></p>` : ''}<p>${[l.lib, G?.prix ?? (l.cui && petit(l.cui))].filter(Boolean).join(', ')}</p>${h ? `<p class="${h.o ? h.vite ? 'tot' : 'ouv' : 'ferm'}">${h.long[0].toUpperCase() + h.long.slice(1)}</p>` : ''}${G ? '<p class="maps" translate="no">Google Maps</p>' : ''}</div>
    <div class="depart" data-cran><span><b>${duree(Math.max(60, l.sec))}</b>Arrivée à ${heure(horloge + minutes(l.sec))}</span><button class="bt" data-go>Partir</button></div>
    <div data-cran><div style="height:30px"></div><div class="regl"><span>${ech(l.adr)}, ${ech(l.ville)}</span>${G || l.tel ? `<button class="puce" data-tel>${svg('call')}Appeler</button>` : ''}</div>
    ${G ? `<div class="st">Avis</div>${G.lus.map(([n, q, e, t]) => `<div class="avis"><i>${n[0]}</i><div><b>${n}</b><span>${etoiles(e)}${q}</span><p>${t}</p></div></div>`).join('')}<p class="maps" translate="no">Google Maps</p>` : ''}</div>`,
    { ferme: retour, apres: p => { glisse(depuis, $('[data-nom]', p), { taille: true }); } });
  pose('trajet', ligne(r.c)); trace(0, 0); cadre(() => autour([[LON, LAT], ...r.c, l.p], { h: 90, m: 56 }), 1000); repere(`<span class="epingle"><i></i>${svg(l.ico)}</span>`, l.p, { bas: true, delai: 260 }); dort(340).then(() => anim(900, k => trace(0, k), vol));
  p.onclick = e => { const b = e.target.closest('button'); if (!b) return; if ('x' in b.dataset) { vib('appui'); return retour(); }
    if ('garder' in b.dataset) { const on = !favoris.includes(l.id); vib(on ? 'reussi' : 'cran'); favoris = on ? [...favoris, l.id] : favoris.filter(x => x !== l.id); if (on) memoire.set(l.id, l); b.setAttribute('aria-pressed', on); b.innerHTML = svg(on ? 'bookmark_plein' : 'bookmark'); }
    if ('tel' in b.dataset) vib('appui'); if ('go' in b.dataset) { trip = { ...l, parking: null, depart: 0 }; route = r; partir(b); } };
}
/** Un commerce ouvre sa fiche ; une adresse ou un favori, directement le trajet. */
const ouvre = (l, depuis) => l.google || l.lib ? ficheLieu(trajets(l), depuis) : apercu(trajets(l), depuis);

/* ————— base ————— */
let LIEUX = [], RUES = [], ARBRE = [], CUIS = [], LIBS = [], MAILLE = new Map(), MADR = new Map();
const PAS = 60 / MX, PASY = 60 / MY, cle = (i, j) => i * 100003 + j;
async function ouvreBase() {
  const b = JSON.parse(await new Response(new Blob([octets(BASE)]).stream().pipeThrough(new DecompressionStream('gzip'))).text().then(x => x.replace(/'/g, '’'))), T = b.txt, vu = new Set();
  ARBRE = b.r.map((r, n) => { const c = []; let x = 0, y = 0; for (let i = 0; i < r.c.length; i += 2) { x += r.c[i]; y += r.c[i + 1]; c.push([x / 1e5, y / 1e5]); if (i) { const p = c.at(-2), q = c.at(-1), k = `${p}|${q}`; if (!vu.has(k)) { vu.add(k); const m = Math.max(1, Math.ceil(ecart(p, q) / 50)); let der; for (let t = 0; t <= m; t++) { const z = cle(Math.floor(mel(p[0], q[0], t / m) / PAS), Math.floor(mel(p[1], q[1], t / m) / PASY)); if (z !== der) { der = z; MAILLE.has(z) ? MAILLE.get(z).push([n, i / 2]) : MAILLE.set(z, [[n, i / 2]]); } } } } }
    return { c, d: r.d, t: r.t, v: r.v, e: r.e.map(e => ({ k: e[0], i: e[1], d: e[2], t: e[3], r: T[e[4]], n: T[e[5]], x: e[6] || null, s: T[e[7]] || null, p: T[e[8]] ? [T[e[8]]] : null, f: T[e[9]] || null })) }; });
  RUES = b.rues.map(([nom, ville, o], k) => { const n = []; let m = 0, x = 0, y = 0; for (let i = 0; i < o.length; i += 4) { m += o[i]; x += o[i + 2]; y += o[i + 3]; const a = { n: m, b: o[i + 1] || '', p: [x / 1e5, y / 1e5], rue: k }; n.push(a); const z = cle(Math.floor(a.p[0] / PAS), Math.floor(a.p[1] / PASY)); MADR.has(z) ? MADR.get(z).push(a) : MADR.set(z, [a]); } return { nom, ville, n, mots: plat(nom).split(' ').filter(w => w && !VIDES.has(w)) }; });
  const CAT8 = { operaims: 'culture', gare: 'gare', chu: 'sante', halles: 'marche', champagne: 'parc', stade: 'sport' }, connus = DATA.lieux.map(l => Object.assign(l, { cat: CAT8[l.id] ?? 'favori', p: l.r[0].c.at(-1), mots: plat(l.nom).split(' ').filter(w => w && !VIDES.has(w)), autres: l.id === 'operaims' ? ['cine'] : [], fixe: 1, sec: l.r[0].t + (l.id === 'operaims' ? 60 : 0), m: l.r[0].d }));
  const deja = connus.filter(l => l.cat !== 'favori');
  LIEUX = [...connus, ...b.lieux.map(([nom, cat, lib, x, y, a, v, h, tel, cui, marque, sien], i) => ({ sien, id: 'o' + i, nom, cat, lib, p: [x, y], adr: a.replace(/^(\d\S*) (\p{Lu})/u, (_, n, c) => `${n} ${c.toLowerCase()}`) || v || lib, ville: v, h, tel, cui, ico: GLYPHE[cat] ?? 'location_on', mots: plat(nom).split(' ').filter(Boolean), autres: plat(`${marque} ${lib} ${cui}`).split(' ').filter(Boolean) })).filter(l => !deja.some(d => ecart(d.p, l.p) < 260 && d.mots.some(m => m.length > 4 && l.mots.includes(m))))];
  // Parkings et stations : ceux de Zelo, avec leur prix. Ils ouvrent leur propre fiche.
  LIEUX.push(...DATA.parkings.map(x => ({ id: `p${x.id}`, nom: `Parking ${x.nom}`, cat: 'parking', p: [x.lon, x.lat], adr: `${x.places} places`, ico: 'local_parking', mots: plat(`parking ${x.nom}`).split(' '), dit: `${euros(x.t.find(t => t.minutes === 120).cents)} pour 2${NB}h`, fiche: () => parking(x), sec: x.r[0].t, m: x.r[0].d, fixe: 1 })),
    ...DATA.stations.map(x => ({ id: `s${x.id}`, nom: enseigne(x), cat: 'carburant', p: [x.lon, x.lat], adr: rueDe(x), ico: 'local_gas_station', mots: ['station', ...plat(`${enseigne(x)} ${joli(x.adr)}`).split(' ')], dit: `${x.p.E10.toFixed(3).replace('.', ',')}${NB}€`, cout: x.p.E10, fiche: () => { const l = [...DATA.stations].sort((a, b) => a.p.E10 - b.p.E10 || a.r[0].t - b.r[0].t); station(x, x === l[0], l.filter(y => y !== x)); }, sec: x.r[0].t, m: x.r[0].d, fixe: 1 })));
  LIEUX.push(EXEMPLE);
  for (const l of LIEUX) if (!l.fixe) temps(l);
  LIEUX = LIEUX.filter(l => l.sec != null); const c = {}; for (const l of LIEUX) if (l.cui) c[l.cui] = (c[l.cui] ?? 0) + 1; CUIS = Object.entries(c).sort((a, b) => b[1] - a[1]).map(x => x[0]); LIBS = [...new Set(LIEUX.filter(l => l.lib && !(l.cat in CATS)).map(l => l.lib))];
}
/** Le départ est toujours le même : un trajet qui passe devant un lieu donne aussi le sien. */
function accroche(p) {
  const X = Math.floor(p[0] / PAS), Y = Math.floor(p[1] / PASY); let m = 1e9, o = null;
  for (let R = 1; R < 5; R++) { for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) { if (R > 1 && Math.max(Math.abs(i), Math.abs(j)) < R) continue; for (const [n, s] of MAILLE.get(cle(X + i, Y + j)) ?? []) { const a = ARBRE[n].c[s - 1], b = ARBRE[n].c[s], L = ecart(a, b) || 1e-9, t = borne((((p[0] - a[0]) * (b[0] - a[0])) * MX * MX + ((p[1] - a[1]) * (b[1] - a[1])) * MY * MY) / L / L, 0, 1), q = [mel(a[0], b[0], t), mel(a[1], b[1], t)], d = ecart(p, q); if (d < m) { m = d; o = { n, s, q, d }; } } } if (m < R * 55) break; }
  return o;
}
function temps(l) {
  let o; if (l.sien >= 0) { const c = ARBRE[l.sien].c; o = { n: l.sien, s: c.length - 1, q: c.at(-1), d: 0 }; } else o = accroche(l.p); if (!o) return l; const r = ARBRE[o.n]; r.s ??= r.c.reduce((a, p, i) => (a.push(i ? a[i - 1] + ecart(r.c[i - 1], p) : 0), a), []);
  const s = r.s[o.s - 1] + ecart(r.c[o.s - 1], o.q); let k = r.e.length - 1; while (k > 0 && r.e[k].i >= o.s) k--; const a = r.s[r.e[k].i], b = r.s[r.e[k + 1]?.i ?? r.c.length - 1], f = borne((s - a) / Math.max(1, b - a), 0, 1);
  l.pos = { ...o, k, f, l: s }; l.sec = r.e.slice(0, k).reduce((x, e) => x + e.t, 0) + r.e[k].t * f; l.m = Math.max(10, s * r.d / (r.s.at(-1) || 1)); return l;
}
/** Le trajet complet d'un lieu, coupé à sa porte. */
function trajets(l) {
  if (l.r) return l; const { n, s, q, k, f } = l.pos, r = ARBRE[n], c = [...r.c.slice(0, s), q].filter((p, i, a) => !i || ecart(p, a[i - 1]) > .3); if (c.length < 2) c.push([q[0] + 1e-5, q[1]]);
  const e = r.e.slice(0, k + 1).map(x => ({ ...x, i: Math.min(x.i, c.length - 1) })); e[k].d = Math.round(e[k].d * f); e.push({ k: 4, i: c.length - 1, d: 0, t: 0, r: '', n: l.nom });
  l.r = [{ c, d: Math.round(l.m), t: Math.max(20, l.sec), v: r.v.filter(([a], i) => !i || a < l.m), e }]; return l;
}
const adresse = (rue, a) => temps({ id: `a${RUES.indexOf(rue)}_${a?.n ?? ''}${a?.b ?? ''}`, nom: a ? `${a.n}${a.b ? NB + a.b : ''} ${petit(rue.nom)}` : rue.nom, cat: 'adresse', p: (a ?? rue.n[rue.n.length >> 1]).p, adr: rue.ville, ico: 'location_on' });
function adressePres(p) { const X = Math.floor(p[0] / PAS), Y = Math.floor(p[1] / PASY); let m = 1e9, o = null; for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (const a of MADR.get(cle(X + i, Y + j)) ?? []) { const d = ecart(a.p, p); if (d < m) m = d, o = a; } return o && m < 110 ? { ...adresse(RUES[o.rue], o), ecart: m } : null; }

/* ————— horaires : ouvert à l'heure où tu arrives, pas maintenant ————— */
const JOURS = ['mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche', 'lundi'];
function etat(l, t = horloge + (l.sec ?? 0) / 60) {
  if (!l.h) return null; const o = l.h.find(([a, b]) => a <= t && t < b);
  if (o) return { o: 1, vite: o[1] - t < 40, long: o[1] - t > 1380 ? 'ouvert jour et nuit' : o[1] - t < 40 ? `ferme à ${MIN(o[1])}` : `ouvert jusqu’à ${MIN(o[1])}` };
  const n = l.h.find(([a]) => a > t), j = n && Math.floor(n[0] / 1440); return { o: 0, long: !n ? 'fermé' : `fermé, ouvre ${j === 0 ? '' : j === 1 ? 'demain ' : `${JOURS[j]} `}à ${MIN(n[0])}` };
}

/* ————— comprendre ce qui est écrit ————— */
const motsDe = q => plat(q).split(' ').filter(w => w && !VIDES.has(w));
function proche(a, b, max) { // distance d'édition bornée, sur le début du mot
  if (Math.abs(a.length - b.length) > max && b.length < a.length) return false; b = b.slice(0, a.length + max); let p = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const c = [i]; for (let j = 1; j <= b.length; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] !== b[j - 1])); p = c; } return Math.min(...p) <= max;
}
/** « un restaurant italien ouvert » → catégorie, cuisine, ouvert. null si un mot reste sans sens. */
function sens(q) {
  const l = motsDe(q), o = { cat: null, lib: null, cui: null, ouvert: false }; if (!l.length) return null;
  for (const m of l) {
    if (m.length >= 4 && /^ouvert(e|s|es)?$/.test('ouvertes'.startsWith(m) || /^ouvert/.test(m) ? 'ouvert' : m)) { o.ouvert = true; continue; }
    const c = !o.cat && m.length >= 3 && (Object.keys(CATS).find(k => CATS[k][2].startsWith(m)) ?? Object.keys(CATS).find(k => CATS[k][2].split(' ').some(w => w.startsWith(m))) ?? (m.length > 5 && Object.keys(CATS).find(k => CATS[k][2].split(' ').some(w => w.length > 5 && proche(m, w, 1))))); if (c) { o.cat = c; continue; }
    const u = m.length >= 3 && CUIS.find(x => plat(x).startsWith(m) || (m.length > 4 && plat(x).startsWith(m.replace(/s$|e$|es$/, '')))); if (u) { o.cui = u; o.cat ??= 'manger'; continue; }
    const b = !o.lib && m.length >= 4 && LIBS.find(x => plat(x).split(' ').some(w => w.startsWith(m.replace(/s$/, '')) && w.length > 3)); if (b) { o.lib = b; continue; } return null;
  }
  return o.cat || o.lib ? o : null;
}
const rang = l => { if (l.google) return -1; if (l.cout) return l.cout * 1e7 + l.sec; const e = etat(l); return l.sec + (e && !e.o ? 1e5 : 0); };   // le plus proche d'abord, les lieux fermés à la fin
const titreDe = s => s.cui ?? s.nom ?? (s.lib ? PLURIEL(s.lib) : CATS[s.cat][0]);
const tousDe = s => (s.liste ?? LIEUX.filter(l => l.cat !== 'favori' && (s.lib ? l.lib === s.lib : (l.cat === s.cat || l.aussi === s.cat) && !(s.cat === 'courses' && l.lib !== 'Supermarché' && l.lib !== 'Épicerie' && !l.fixe)))).filter(l => !s.cui || l.cui === s.cui);
function trouve(q) {
  const l = motsDe(q), num = plat(q).match(/^\s*(\d{1,4})\s*(bis|ter|quater|[a-d])?\s+(.{2,})/); if (!l.length) return [];
  const note = (x, flou) => { let n = 0; for (const [i, m] of l.entries()) { const j = x.mots.findIndex(w => w === m), k = j >= 0 ? j : x.mots.findIndex(w => w.startsWith(m)); if (k >= 0) n += (j >= 0 ? 34 : 26) + (k === i ? 12 : 0); else if (x.autres?.some(w => w.startsWith(m))) n += 14; else if (flou && m.length >= 4 && x.mots.some(w => w.length > 3 && proche(m, w, m.length > 7 ? 2 : 1))) n += 9; else return 0; } return n / l.length + (x.mots.length === l.length ? 6 : 0) + (x.fixe && !x.fiche ? 16 : 0) + (favoris.includes(x.id) ? 22 : 0) + (recents.includes(x.id) ? 14 : 0); };
  const cherche = flou => LIEUX.map(x => [note(x, flou), x]).filter(a => a[0]).map(([n, x]) => [n - x.sec / 60 * .9, x]);
  let r = num ? [] : cherche(false); if (!num && !r.length && !sens(q)) r = cherche(true);
  const mr = num ? motsDe(num[3]) : l, rues = RUES.map(x => { let n = 0; for (const [i, m] of mr.entries()) { const k = x.mots.findIndex(w => w.startsWith(m)); if (k < 0) return null; n += (x.mots[k] === m ? 26 : 20) + (k === i ? 6 : 0); } return [n / mr.length + (x.mots.length === mr.length ? 8 : 0), x]; }).filter(Boolean).sort((a, b) => b[0] - a[0] || b[1].n.length - a[1].n.length);
  for (const [n, x] of rues.slice(0, num ? 6 : 4)) { let a; if (num) { const v = +num[1], b = num[2] ?? ''; a = x.n.find(y => y.n === v && plat(y.b) === b) ?? x.n.filter(y => (y.n - v) % 2 === 0 && Math.abs(y.n - v) < 30).sort((a, b) => Math.abs(a.n - v) - Math.abs(b.n - v))[0]; if (!a) continue; } const z = adresse(x, a); if (z.sec != null) r.push([n + (num ? 60 : 0) - z.sec / 90, z]); if (num) { const y = adresse(x); if (y.sec != null) r.push([n - 40 - y.sec / 90, y]); } }
  return r.sort((a, b) => b[0] - a[0]).slice(0, 12).map(x => x[1]);
}
const surligne = (nom, q) => { const l = motsDe(q); return nom.split(/([\s\u00a0’'-]+)/).map(w => { const p = plat(w), m = l.filter(x => p && p.startsWith(x)).sort((a, b) => b.length - a.length)[0]; return m ? `<mark>${ech(w.slice(0, m.length))}</mark>${ech(w.slice(m.length))}` : ech(w); }).join(''); };

/* ————— lignes et tuiles ————— */
const tuileCat = k => `<button class="cat" data-cat="${k}"><i>${svg(CATS[k][1])}</i>${CATS[k][0]}</button>`;
function ligneRes(l, { q, ic = true, n } = {}) {
  const e = etat(l), v = ici(l), d = duree(Math.max(60, v.sec)); return `<button class="li ${n == null ? '' : 'pose'}" ${n == null ? '' : `style="--n:${n}"`} data-lieu="${l.id}" aria-label="${ech(`${l.nom}, ${l.adr}, ${d}${e ? ', ' + e.long : ''}`)}">${ic ? `<span class="ic">${svg(l.ico)}</span>` : ''}<span class="a duo"><span><b>${q ? surligne(l.nom, q) : ech(l.nom)}</b><strong>${l.cout ? l.dit : d}</strong></span><span><span>${ech(l.adr)}</span><em class="${e && !e.o ? 'ferm' : e?.vite ? 'tot' : ''}">${e && !e.o ? 'Fermé' : e?.vite ? 'Ferme bientôt' : l.cout ? d : l.dit ?? dist(v.m)}</em></span></span></button>`;
}
const parId = id => LIEU[id] ?? LIEUX.find(l => l.id === id) ?? recherche.vus.get(id);
let recents = ['halles', 'stade', 'champagne'], favoris = ['maison', 'travail', 'gare'];
const memoire = new Map();   // adresses choisies : elles ne sont pas dans la base des lieux
const garde = l => { if (l.fixe && l.cat === 'favori') return; memoire.set(l.id, l); recents = [l.id, ...recents.filter(x => x !== l.id)].slice(0, 6); };
const lieuDe = id => memoire.get(id) ?? parId(id);
const puceFav = k => { const l = lieuDe(k); return `<button class="puce" data-lieu="${k}">${svg({ maison: 'home', travail: 'work' }[k] ?? (k === 'gare' ? 'train' : 'bookmark'))}<span>${ech(l.nom.replace(' de Reims', ''))}</span><em>${duree(Math.max(60, ici(l).sec))}</em></button>`; };
const puceAjout = `<button class="puce" data-ajout>${svg('add')}Ajouter</button>`;
/** Cartes de l'accueil tiré vers le haut, et page de recherche encore vide : la même chose, au même endroit. */
const blocCats = (l = GRILLE) => `<div class="st">À proximité</div><div class="cats">${l.map(tuileCat).join('')}</div>`;
const blocRecents = n => { const l = recents.filter(k => !moment || MOM[moment].r[k]); return l.length ? `<div class="st"><span>Récents</span><button class="plat" data-vider>Effacer</button></div><div>${l.slice(0, n).map(k => ligneRes(lieuDe(k))).join('')}</div>` : ''; };
function clicLieu(b, p) {   // un appui sur un lieu, une catégorie ou « Effacer », partout pareil
  if (b.dataset.cat) { vib('appui'); return ({ carburant: 1, parking: 1, recharge: 1 })[b.dataset.cat] ? autourDeToi({ carburant: 'carburant', parking: 'parkings', recharge: 'bornes' }[b.dataset.cat]) : resultats({ cat: b.dataset.cat }); }
  if ('vider' in b.dataset) { vib('cran'); recents = []; const s = b.closest('.st'), l = s.nextElementSibling; return void anim(220, k => { s.style.opacity = l.style.opacity = 1 - k; }).then(() => { s.remove(); l.remove(); }); }
  if ('ajout' in b.dataset) { vib('appui'); return recherche({ ajout: true }); }
  if ('carte' in b.dataset) { vib('appui'); return surCarte(); }
  if (b.dataset.lieu) { const l = lieuDe(b.dataset.lieu); vib('appui'); if (recherche.ajout) { recherche.ajout = false; memoire.set(l.id, l); if (!favoris.includes(l.id)) favoris.push(l.id); mot(`${l.nom} est dans tes favoris`); return accueil(700); } if (l.fiche) return l.fiche(); garde(l); return ouvre(l, $('.a b', b) ?? $('span', b)); }
  return false;
}

/* ————— clavier (seulement dans le cadre d'ordinateur : sur un téléphone, c'est le sien) ————— */
const clav = $('#clavier'), aClavier = () => innerWidth > 820; let clavOuvert = false;
clav.innerHTML = ['1234567890', 'azertyuiop', 'qsdfghjklm'].map((r, i) => `<div class="${i ? '' : 'chf'}">${[...r].map(c => `<button data-c="${c}">${c}</button>`).join('')}</div>`).join('') + `<div><button class="fn" aria-hidden="true">${svg('shift')}</button>${[...'wxcvbn’'].map(c => `<button data-c="${c}">${c}</button>`).join('')}<button class="fn" data-eff aria-label="Effacer">${svg('backspace')}</button></div><div><button class="fn large" aria-hidden="true">?123</button><button data-c=",">,</button><button class="esp" data-c=" " aria-label="Espace"></button><button data-c="-">-</button><button class="ok large" data-ent aria-label="Chercher">${svg('search')}</button></div>`;
const clY = new Ressort(1, 300, 34, v => { clav.style.transform = `translateY(${v * 105}%)`; clav.style.visibility = v > .99 ? 'hidden' : ''; });
function clavier(on) { on = on && aClavier(); if (on === clavOuvert) return; clavOuvert = on; clY.vers(on ? 0 : 1); const l = $('.defile', F.page); if (l) l.style.paddingBottom = on ? `${clav.offsetHeight + 8}px` : ''; }
clav.onpointerdown = e => { e.preventDefault(); const b = e.target.closest('button'), q = $('#q'); if (!b || !q) return; vib('cran'); b.classList.add('app'); setTimeout(() => b.classList.remove('app'), 110);
  if (b.dataset.c) q.value += b.dataset.c; else if ('eff' in b.dataset) q.value = q.value.slice(0, -1); else if ('ent' in b.dataset) return valide(); else return; q.dispatchEvent(new Event('input')); };
addEventListener('keydown', e => { if (!clavOuvert) return; const b = e.key === 'Backspace' ? $('[data-eff]', clav) : $$('[data-c]', clav).find(x => x.dataset.c === plat(e.key) || x.dataset.c === e.key); if (b) { b.classList.add('app'); setTimeout(() => b.classList.remove('app'), 110); } });

/* ————— page de recherche ————— */
recherche.vus = new Map(); let valide = () => {};
function recherche({ ajout = false, parle = false, texte = '' } = {}) {
  const vient = moment ? '' : etape; quitte(); debut('recherche'); pastilles(false); verrouille(true); recherche.ajout = ajout; const g = gen;
  if (vient !== 'accueil' && vient !== 'recherche') { efface(); bandeauFerme(); pose('trajet'); pose('autre'); pose('pied'); conduite = null; if (!garee) sortVoiture(); auto.taille = 54; voile.vers(0); cadre(vueAccueil, 900); }
  const p = feuille(`<div data-plein></div><div class="chercher"><label class="champ">${svg('search')}<input id="q" placeholder="${ajout ? 'Quel lieu garder ?' : 'Où vas-tu ?'}" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="search" aria-label="${ajout ? 'Quel lieu garder ?' : 'Où vas-tu ?'}"><button class="mic" data-mic aria-label="Parler">${svg('mic')}</button></label><button class="mavoit" data-x aria-label="Fermer">${svg('close')}</button></div><div class="defile"></div>`, { ferme: () => { clavier(false); accueil(); }, apres: (p, old) => glisse(old && $('.champ', old), $('.champ', p)) });
  const l = $('.defile', p), q = $('#q', p), mic = $('[data-mic]', p); l.style.height = `${F.crans[0] - 88}px`; let dit = null;
  const vide = () => { l.innerHTML = ajout ? blocRecents(6) : `<div class="puces" style="margin-top:6px">${favoris.map(puceFav).join('')}${puceAjout}</div>${blocRecents(4)}${blocCats()}<button class="li" style="margin-top:16px" data-carte><span class="ic">${svg('map')}</span><span class="a"><b>Choisir sur la carte</b><span>Déplace l’épingle</span></span></button>`; };
  const liste = () => {
    const t = recherche.q = q.value.trim(); mic.innerHTML = svg(t ? 'cancel' : 'mic'); mic.setAttribute('aria-label', t ? 'Effacer' : 'Parler'); if (!t) return vide(); if (l.dataset.t === t) return; l.dataset.t = t;
    const avant = new Map($$('[data-lieu],[data-sens]', l).map(e => [e.dataset.lieu ?? '*', e.offsetTop])), s0 = ajout ? null : sens(t), s = s0 && (s0.cat === 'recharge' || tousDe(s0).length > 2) ? s0 : null, n = s && tousDe(s), ouv = n?.filter(x => etat(x)?.o), r = [...new Set([...trouve(t), ...(s ? (s.ouvert ? ouv : [...n]).sort((a, b) => rang(a) - rang(b)) : [])])].filter(x => !ajout || x.cat !== 'favori'); recherche.vus = new Map(r.map(x => [x.id, x]));
    const meme = r.filter(x => x.cat !== 'adresse' && !x.fixe && motsDe(t).every(m => x.mots.some(w => w.startsWith(m)))), marque = !s && meme.length > 2;
    l.innerHTML = (s ? `<button class="li sens" data-sens><span class="ic">${svg(s.cat ? CATS[s.cat][1] : GLYPHE[n[0]?.cat] ?? 'search')}</span><span class="a"><b>${ech(titreDe(s))}</b><span>Autour de toi</span></span>${svg('chevron_right')}</button>` : '') + r.slice(0, s ? 7 : 12).map(x => ligneRes(x, { q: t })).join('') + (marque ? `<button class="li sens" data-tous><span class="ic">${svg('map')}</span><span class="a"><b>Tout voir sur la carte</b><span>Autour de toi</span></span>${svg('chevron_right')}</button>` : '') || `<p style="padding:26px 0 18px">Aucun résultat</p><button class="li" data-carte><span class="ic">${svg('map')}</span><span class="a"><b>Choisir sur la carte</b><span>Déplace l’épingle</span></span></button>`;
    // Les lignes qui restent glissent à leur nouvelle place, les autres apparaissent.
    if (!calme) $$('.li', l).forEach(e => { const a = avant.get(e.dataset.lieu ?? '*'), o = { duration: 240 * ralenti, easing: 'cubic-bezier(.2,0,0,1)' }; if (a != null) { if (a !== e.offsetTop) e.animate([{ transform: `translateY(${a - e.offsetTop}px)` }, { transform: 'none' }], o); } else e.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], o); });
    l.scrollTop = 0; liste.s = s; liste.meme = marque && meme;
  };
  valide = () => { if (liste.s && q.value.trim()) return voir(liste.s); $('.li[data-lieu]', l)?.click(); };
  const voir = s => { vib('appui'); clavier(false); const t = { carburant: 'carburant', parking: 'parkings', recharge: 'bornes' }[s.cat]; t ? autourDeToi(t) : resultats(s); };
  if (texte) q.value = texte; liste(); q.oninput = () => { if (dit) return; clavier(true); l.dataset.t = ''; liste(); }; q.onfocus = () => clavier(true); q.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); valide(); } }; l.addEventListener('scroll', () => { if (l.scrollTop > 12 && clavOuvert) clavier(false); });
  if (parle) dort(420).then(() => ecoute()); else if (aClavier() && !texte) { clavier(true); dort(380).then(() => g === gen && q.focus({ preventScroll: true })); }
  p.onclick = e => { const b = e.target.closest('button'); if (!b) return; e.preventDefault(); if ('x' in b.dataset) { vib('appui'); clavier(false); return accueil(700); } if ('mic' in b.dataset) { vib('appui'); if (q.value) { q.value = ''; dit = null; liste(); clavier(true); return q.focus({ preventScroll: true }); } return ecoute(); } if ('sens' in b.dataset) return voir(liste.s); if ('tous' in b.dataset) return voir({ liste: liste.meme, nom: q.value.trim()[0].toUpperCase() + q.value.trim().slice(1) }); clavier(false); clicLieu(b, p); };
  /** À la voix : la maquette joue une phrase, l'app écoutera la tienne. */
  async function ecoute() {
    clavier(false); q.blur(); dit = PHRASES[ecoute.n = ((ecoute.n ?? -1) + 1) % PHRASES.length]; q.value = ''; q.placeholder = 'Je t’écoute'; mic.classList.add('on');
    l.innerHTML = `<div class="onde" aria-hidden="true">${'<i></i>'.repeat(5)}</div><p style="text-align:center">Dis une adresse ou un lieu</p>`; const b = $$('.onde i', l); let t = 0, fort = 0, vise = 0; const o = { pas(dt) { if (g !== gen || !b[0].isConnected) return void actifs.delete(o); t += dt / 1000; fort += (vise - fort) * Math.min(1, dt / 130); b.forEach((x, i) => { const c = 1 - ((i - 2) / 4) ** 2, h = .2 + c * fort * (.25 + .55 * Math.abs(Math.sin(t * 4.2 + i * 1.3))); x.style.transform = `scaleY(${h.toFixed(3)})`; }); } }; actifs.add(o);
    const moi = dit; await dort(650); for (const w of dit.split(' ')) { if (g !== gen || dit !== moi) return; vise = .75 + Math.random() * .25; await dort(230 + w.length * 26); q.value = (q.value + ' ' + w).trim(); } vise = 0; await dort(420); if (g !== gen || dit !== moi) return; vib('reussi'); mic.classList.remove('on'); q.placeholder = 'Où vas-tu ?'; dit = null; l.dataset.t = ''; liste(); await dort(520); if (g === gen && liste.s) voir(liste.s); }
}
const PHRASES = ['Une pharmacie ouverte', '24 rue de Vesle', 'Un restaurant japonais'];

/* ————— résultats : la liste et la carte disent la même chose ————— */
function resultats(s) {
  quitte(); debut('resultats'); clavier(false); if (garee) garee = null; sortVoiture(); auto.taille = 40; efface(); bandeauFerme(); pose('trajet'); pose('autre'); pose('pied'); voile.vers(0); pastilles(false); verrouille(false); mesBoutons(['centre']); resultats.s = s;
  const avecH = tousDe(s).some(l => l.h);
  let vus = [], pins = [], dans = null;
  const p = feuille(`<div class="tete"><div><h2>${ech(titreDe(s))}</h2><p data-nb></p></div><button class="ferme" data-x aria-label="Fermer">${svg('close')}</button></div>${avecH ? `<div class="puces"><button class="puce" data-o aria-pressed="${!!s.ouvert}">Ouvert maintenant</button></div>` : ''}<div class="defile"></div>`,
    { ferme: accueil, crans: p => { const t = $('.defile', p), h = t.offsetTop; return [h + 3 * 64 + 26, pas().h - (tel.clientWidth < 392 || innerWidth <= 820 ? 14 : 56)]; } }), d = $('.defile', p); d.style.height = `${F.crans.at(-1) - d.offsetTop}px`;
  const go = l => { garde(l); vib('appui'); $('#ici').classList.remove('la'); ouvre(l); };
  const maj = premier => {
    resultats.s = s;
    vus = tousDe(s).filter(l => (!s.ouvert || etat(l)?.o) && (!dans || (l.p[0] > dans[0] && l.p[0] < dans[2] && l.p[1] > dans[1] && l.p[1] < dans[3]))).sort((a, b) => rang(a) - rang(b));
    $('[data-nb]', p).textContent = dans ? 'Dans cette zone' : 'Autour de toi';
    d.innerHTML = vus.slice(0, 40).map((l, i) => ligneRes(l, { ic: false, n: premier && i < 8 ? i : null })).join('') || `<p style="padding:20px 0">Aucun résultat</p>`; d.scrollTop = 0; efface(...pins); pins = [];
    if (!dans) cadre(() => autour([[LON, LAT], ...vus.slice(0, 7).map(l => l.p)], { h: 100, m: 52, zmax: 16.2 }), premier ? 1200 : 700); if (!vus.length) return;
    // Le meilleur porte son nom et sa durée, les autres sont des points : on touche, on voit.
    const l30 = vus.slice(0, 30), un = l30.find(l => !(etat(l) && !etat(l).o)) ?? l30[0], moi = [LON, LAT]; pins = [...l30].reverse().filter(l => l === un || ecart(l.p, moi) > 40).map((l, i) => repere(l === un ? `<span class="bulle on nom"><b>${ech(l.nom)}</b>${duree(Math.max(60, l.sec))}</span>` : `<span class="pt ${etat(l) && !etat(l).o ? 'gris' : ''}"></span>`, l.p, { delai: (premier ? 480 : 120) + (l30.length - i) * 18, clic: () => go(l), mou: 30 }));
  };
  resultats.ici = () => { const T = tel.getBoundingClientRect(), a = carte.unproject([0, 70]), b = carte.unproject([pas().w, pas().h - F.crans[0]]); dans = [a.lng, b.lat, b.lng, a.lat]; vib('appui'); $('#ici').classList.remove('la'); maj(false); };
  maj(true); p.onclick = e => { const b = e.target.closest('button'); if (!b) return; if ('x' in b.dataset) { vib('appui'); return accueil(); } if ('o' in b.dataset) { vib('cran'); s = { ...s, ouvert: !s.ouvert }; b.setAttribute('aria-pressed', s.ouvert); return maj(false); } if (b.dataset.lieu) go(lieuDe(b.dataset.lieu)); };
}
$('#ici').onclick = () => resultats.ici?.();

/* ————— choisir sur la carte : la carte glisse sous l'épingle, l'adresse suit ————— */
function surCarte() {
  quitte(); debut('choisir'); bandeauFerme(); clavier(false); sortVoiture(); auto.taille = 34; efface(); pose('trajet'); pose('autre'); pose('pied'); voile.vers(0); pastilles(false); verrouille(false); mesBoutons([]);
  const p = feuille(`<div class="tete"><div><h2 data-a>${NB}</h2><p data-t>${NB}</p></div><button class="ferme" data-x aria-label="Fermer">${svg('close')}</button></div><button class="bt" style="width:100%;margin-top:16px" data-ok>Y aller</button>`, { ferme: accueil }), g = gen;
  cadre(() => ({ c: [4.0316, 49.2565], z: 16.4, p: 0, b: 0, h: 60 }), 1000, { arc: .2 }); const r = repere('<span class="epingle vise"><i></i></span><span class="pied"></span>', [4.0316, 49.2565], { bas: true, delai: 420 }); let x = null, av = '', repos = 0, bouge = false, choisi = null; const el = $('.vise', r.el);
  const o = { pas(dt) { if (g !== gen) return void actifs.delete(o); const c = carte.getCenter(), k = `${c.lng.toFixed(6)},${c.lat.toFixed(6)}`; r.p = [c.lng, c.lat]; if (k !== av) { av = k; repos = 0; if (!bouge) { bouge = true; el.classList.add('haut'); } } else if (bouge && (repos += dt) > 130) { bouge = false; el.classList.remove('haut'); vib('cran'); }
    if (x !== k) { x = k; const a = adressePres(r.p); choisi = a; const n = a ? a.nom : 'Point sur la carte', t = a ? duree(Math.max(60, a.sec)) : 'Aucune rue ici'; if ($('[data-a]', p).textContent !== n) $('[data-a]', p).textContent = n; if ($('[data-t]', p).textContent !== t) $('[data-t]', p).textContent = t; $('[data-ok]', p).style.opacity = a ? 1 : .4; } } }; actifs.add(o);
  p.onclick = e => { const b = e.target.closest('button'); if (!b) return; if ('x' in b.dataset) { vib('appui'); return accueil(); } if ('ok' in b.dataset && choisi) { garde(choisi); vib('net'); apercu(trajets(choisi), $('[data-a]', p)); } };
}
