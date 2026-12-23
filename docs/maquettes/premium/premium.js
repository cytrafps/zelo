'use strict';
// Maquette « une seule scène » : la vraie carte de l'app (MapLibre et map-style.ts), une voiture en 3D, une feuille
// qui suit le doigt. Tout passe par une seule horloge (tic) : le ralenti ralentit tout, rien ne se désynchronise.
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const tel = $('#tel'), nuit = () => tel.classList.contains('nuit');
const svg = n => `<svg class="i" viewBox="0 -960 960 960" aria-hidden="true"><path d="${SVG[n]}"/></svg>`;
const ech = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const borne = (v, a, b) => Math.min(b, Math.max(a, v)), mel = (a, b, k) => a + (b - a) * k;
const NB = '\u00a0', euros = (c, n = 2) => (c / 100).toFixed(n).replace('.', ',') + NB + '€';
const heure = m => `${Math.floor(m / 60) % 24}${NB}h${NB}${String(Math.floor(m) % 60).padStart(2, '0')}`;
const minutes = s => Math.max(1, Math.round(s / 60)), duree = s => { const m = minutes(s); return m < 60 ? `${m}${NB}min` : `${Math.floor(m / 60)}${NB}h${NB}${String(m % 60).padStart(2, '0')}`; };
const dist = m => m >= 950 ? `${(m / 1000).toFixed(1).replace('.', ',')}${NB}km` : `${m > 120 ? Math.round(m / 50) * 50 : m > 20 ? Math.round(m / 10) * 10 : Math.max(0, Math.round(m / 5) * 5)}${NB}m`;

/* ————— horloge, ressorts, courbes ————— */
let ralenti = 1, calme = matchMedia('(prefers-reduced-motion: reduce)').matches, gen = 0;
const actifs = new Set();
const doux = k => 1 - (1 - k) ** 3, vol = k => k * k * k * (k * (6 * k - 15) + 10);
class Ressort {   // raideur k, amorti c ; c ≈ 2·√k : sans rebond
  constructor(v, k = 260, c = 31, maj) { this.v = this.b = v; this.w = 0; this.k = k; this.c = c; this.maj = maj; }
  vers(b, w) { this.b = b; if (w != null) this.w = w; if (calme) this.v = b, this.w = 0; actifs.add(this); return this; }
  pose(v) { this.v = this.b = v; this.w = 0; this.maj?.(v); return this; }
  pas(dt) {
    for (let t = dt / 1000; t > 0; t -= .004) { const h = Math.min(t, .004); this.w += (-this.k * (this.v - this.b) - this.c * this.w) * h; this.v += this.w * h; }
    if (Math.abs(this.v - this.b) < .0008 * (1 + Math.abs(this.b)) && Math.abs(this.w) < .02) { this.v = this.b; this.w = 0; actifs.delete(this); }
    this.maj?.(this.v);
  }
}
/** Animation de `ms`, abandonnée si l'on change d'étape entre-temps. */
function anim(ms, f = () => {}, ease = doux) {
  return new Promise(ok => { const g = gen; let t = 0; if (calme) ms = Math.min(ms, 60);
    const o = { pas(dt) { if (g !== gen) return void actifs.delete(o); t += dt; const k = Math.min(1, t / ms); f(ease(k)); if (k === 1) { actifs.delete(o); ok(); } } }; actifs.add(o); });
}
const dort = ms => anim(ms);

/* ————— vibrations ————— */
const VIB = { cran: [8, 'cran'], appui: [14, 'appui léger'], net: [26, 'appui net'], reussi: [[14, 70, 28], 'réussite'], virage: [[24, 90, 24], 'virage proche'] };
let vibT;
function vib(t) {
  try { navigator.vibrate?.(VIB[t][0]); } catch {}
  const v = $('#vib'); $('span', v).textContent = `Vibration : ${VIB[t][1]}`; v.classList.remove('on'); void v.offsetWidth; v.classList.add('on');
  clearTimeout(vibT); vibT = setTimeout(() => { $('span', v).textContent = 'Vibration : aucune'; v.classList.remove('on'); }, 1500);
}

/* ————— appui : le bouton s'enfonce dès que le doigt touche, puis revient avec un léger rebond ————— */
{ let b = null, x, y, t, fait; const ressort = el => el._r ??= new Ressort(1, 1100, 62, v => { el.style.scale = Math.abs(v - 1) < .0006 ? '' : v.toFixed(4); }), fond = el => Math.max(.88, 1 - 7 / Math.max(40, el.offsetWidth));
  const enfonce = () => { fait = true; b.classList.add('app'); const q = ressort(b); q.k = 1100; q.c = 62; q.vers(fond(b)); };
  const relache = () => { clearTimeout(t); if (!b) return; const el = b; b = null; if (!fait) return; el.classList.remove('app'); const q = ressort(el), p = 1 - fond(el); q.k = 520; q.c = 21; q.vers(1, q.v > 1 - p * .6 ? -p * 24 : q.w); };   // appui bref : le bouton plonge quand même
  tel.addEventListener('pointerdown', e => { relache(); const c = e.target.closest('.moment .bt') ?? e.target.closest('button,a.puce'); if (!c || c.closest('#clavier')) return; b = c; fait = false; x = e.clientX; y = e.clientY; c.closest('.defile') ? t = setTimeout(enfonce, 55) : enfonce(); }, true);
  addEventListener('pointermove', e => { if (b && Math.hypot(e.clientX - x, e.clientY - y) > 9) relache(); }); addEventListener('pointerup', () => { if (b && !fait) enfonce(); relache(); }); addEventListener('pointercancel', relache); }

/* ————— carte ————— */
const octets = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
maplibregl.addProtocol('z', async ({ url }) => {
  const [, type, ...r] = url.replace('z://', '/').split('/');
  if (type === 'g') return { data: octets(GLYPHES[decodeURIComponent(r.join('/')).replace('.pbf', '')] ?? '').buffer };
  const t = (type === 'l' ? VILLE.loin : type === 'p' ? VILLE.pres : TUILES)[r.join('/')]; if (!t) throw Object.assign(new Error('hors zone'), { status: 404 });
  return { data: await new Response(new Blob([octets(t)]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() };
});
const TRAJET = { jour: { trait: '#1B6EF3', bord: '#083C94', autre: '#B4C7E4', autreBord: '#7C97BF', ombre: '#4a4030' }, nuit: { trait: '#5C9BFF', bord: '#0A2A66', autre: '#3C5371', autreBord: '#5B7699', ombre: '#000' } };
/* La ville en une seule matière, comme une maquette d'architecte : la lumière dessine les volumes, pas la couleur. */
const VILLES = {
  aube: { sol: '#C9CDDA', trottoir: '#D9DBE6', chaussee: '#A9AFC0', trait: '#F4F1F4', mur: '#CFD0DE', toit: '#F6E1D8', plan: '#DBDCE6', pelouse: '#BAC6C4', bois: '#AFBDBB', eau: '#A3B9DA', rue: '#F3F1F5', bord: '#B9BECD', nom: '#3C4256', ombre: '#23223f', force: .2, lumiere: .3, teinte: '#FFDCC4', soleil: [.80, -.42, .42], pente: [.66, .42], pierre: ['#D9C3B2', '#F6DCC6'] },
  jour: { sol: '#D9DEE5', trottoir: '#EAEDF2', chaussee: '#B9C0CB', trait: '#FFFFFF', mur: '#E6EAF1', toit: '#FBFCFE', plan: '#EAEEF3', pelouse: '#C4D6C6', bois: '#B7CCBA', eau: '#A6C5E6', rue: '#FFFFFF', bord: '#C0C7D1', nom: '#39404C', ombre: '#141c30', force: .24, lumiere: .3, teinte: '#FFFFFF', soleil: [-.55, -.5, .67], pente: [.72, .30], pierre: ['#DCCBAE', '#F3E7D0'] },
  crepuscule: { sol: '#CFCACF', trottoir: '#DFDADD', chaussee: '#ACA8B3', trait: '#FFF9F3', mur: '#D3CCD4', toit: '#F8E6D8', plan: '#E2DCDF', pelouse: '#BFC5BC', bois: '#B2BAAF', eau: '#A4B3D2', rue: '#F9F4F2', bord: '#C1BABF', nom: '#453E4A', ombre: '#2a1d3a', force: .22, lumiere: .3, teinte: '#FFE6D2', soleil: [-.84, -.30, .36], pente: [.66, .42], pierre: ['#D9C0A2', '#FBDFBE'] },
  nuit: { sol: '#0B0D11', trottoir: '#12151A', chaussee: '#2D3440', trait: '#7A8596', mur: '#262C36', toit: '#363E4B', plan: '#1B2027', pelouse: '#10191A', bois: '#0E1617', eau: '#101D2E', nom: '#AEB6C2', ombre: '#000000', force: .42, lumiere: .3, teinte: '#FFFFFF', soleil: [-.55, -.5, .67], pente: [.74, .42], pierre: ['#C9A876', '#8E7857'] } };
/* Soleil à Reims le 22 décembre : lever 8 h 35, coucher 16 h 48. L'app le calcule avec la date et la position. */
const LEVER = 8 * 60 + 35, COUCHER = 16 * 60 + 48, cielA = m => m < LEVER - 36 || m > COUCHER + 34 ? 'nuit' : m < LEVER + 40 ? 'aube' : m > COUCHER - 55 ? 'crepuscule' : 'jour';
let cielV = 'jour', forceNuit = null; const ciel = () => cielV, VC = () => VILLES[cielV];
const vide = () => ({ type: 'FeatureCollection', features: [] });
const ligne = (c, p = {}) => ({ type: 'Feature', properties: p, geometry: { type: 'LineString', coordinates: c } });
/** Vue d'en haut, les immeubles se fondent dans le sol : on ne lit que les rues, l'eau et les parcs. */
const teinteBati = () => { const V = VC(); return ombrage.plat ? V.plan : ['interpolate', ['linear'], ['zoom'], 14.6, V.toit, 16, V.mur]; };
const ombrage = () => { const f = VC().force * (ombrage.plat ? 0 : 1); return ['interpolate', ['linear'], ['zoom'], 14.4, 0, 15.4, f, 20.5, f, 21.5, 0]; };
/** Hauteur selon le zoom : tout près de la voiture (premier lancement) la ville est à plat, elle se lève quand on recule. */
const bas = { v: 1 }, leve = h => { const k = ['*', bas.v, h]; return ['interpolate', ['linear'], ['zoom'], 13, 0, 14.5, k, 20.5, k, 21.6, 0]; };
/** En roulant, la ville se tasse : on garde ses volumes, mais aucun immeuble ne cache ton virage. */
function tasse(on) { const v = on ? .26 : 1; if (v === bas.v) return; bas.v = v; for (const [id, h] of [['bati', ['get', 'h']], ['batiments', ['coalesce', ['get', 'render_height'], 6]]]) carte.getLayer(id) && carte.setPaintProperty(id, 'fill-extrusion-height', leve(h)); }
function style() {
  const s = ZStyle.mapStyle(nuit()), T = TRAJET[nuit() ? 'nuit' : 'jour'], W = (...a) => ['interpolate', ['linear'], ['zoom'], ...a];
  s.glyphs = 'z://g/{fontstack}/{range}.pbf';
  s.sources.omt = { type: 'vector', tiles: ['z://t/{z}/{x}/{y}'], minzoom: 10, maxzoom: 14 };
  s.sources.trajet = { type: 'geojson', data: vide(), lineMetrics: true }; s.sources.autre = { type: 'geojson', data: vide() }; s.sources.pied = { type: 'geojson', data: vide() }; s.sources.virage = { type: 'geojson', data: vide() };
  
  const bat = s.layers.find(l => l.id === 'batiments'), H = ['coalesce', ['get', 'render_height'], 6];
  bat.paint['fill-extrusion-height'] = leve(H); bat.paint['fill-extrusion-opacity'] = 1;
  if (!nuit()) bat.paint['fill-extrusion-color'] = VC().mur;
  if (nuit()) {   // nuit graphite, cathédrale éclairée
    const C = { sol: '#0D0F13', parcs: '#121A19', verdure: '#121A19', eau: '#101D2E', 'cours-eau': '#101D2E', chemins: '#1A1E25' };
    for (const l of s.layers) { const c = C[l.id]; if (c) l.paint[l.type === 'background' ? 'background-color' : `${l.type}-color`] = c; else if (l.type === 'line') l.paint['line-color'] = /autoroute/.test(l.id) ? (/bord/.test(l.id) ? '#1B2430' : '#36445A') : /bord/.test(l.id) ? '#14171C' : '#2B3039'; else if (l.type === 'symbol') { l.paint['text-color'] = '#AEB6C2'; l.paint['text-halo-color'] = '#0D0F13'; } }
    bat.paint['fill-extrusion-color'] = ['interpolate', ['linear'], H, 0, '#262B34', 30, '#3A4250']; }
  // La cathédrale en pierre, éclairée la nuit.
  bat.paint['fill-extrusion-color'] = ['case', ['==', ['get', 'c'], 1], ['interpolate', ['linear'], H, 10, VC().pierre[0], 80, VC().pierre[1]], bat.paint['fill-extrusion-color']];
  const V = VC(); s.sources.loin = { type: 'vector', tiles: ['z://l/{z}/{x}/{y}'], minzoom: 14, maxzoom: 14 }; s.sources.pres = { type: 'vector', tiles: ['z://p/{z}/{x}/{y}'], minzoom: 16, maxzoom: 16 };
  s.layers.find(l => l.id === 'sol').paint['background-color'] = V.sol; s.light = { anchor: 'map', color: V.teinte, intensity: V.lumiere, position: [1.5, (Math.atan2(V.soleil[0], V.soleil[1]) * 180 / Math.PI + 360) % 360, Math.acos(V.soleil[2]) * 180 / Math.PI] }; bat.filter = ['==', ['get', 'c'], 1];   // OpenStreetMap ne garde que la cathédrale
  if (!nuit()) { const C = { parcs: V.pelouse, verdure: V.pelouse, eau: V.eau, 'cours-eau': V.eau, chemins: V.trottoir }; for (const l of s.layers) { const c = C[l.id]; if (c) l.paint[`${l.type}-color`] = c; else if (l.type === 'line') l.paint['line-color'] = /bord/.test(l.id) ? V.bord : V.rue; else if (l.type === 'symbol') { l.paint['text-color'] = V.nom; l.paint['text-halo-color'] = V.trottoir; } } }
  // De loin, les rues sont des traits ; de près, elles prennent leur vraie largeur.
  for (const l of s.layers) if (/^(rues|routes|axes|autoroutes)/.test(l.id)) l.paint['line-opacity'] = W(15.5, 1, 16.2, 0);
  const sur = (id, couche, type, paint, x = {}) => ({ id, type, source: x.pres ? 'pres' : 'loin', 'source-layer': couche, minzoom: x.z ?? 14, paint, ...(x.filter ? { filter: x.filter } : {}), ...(x.layout ? { layout: x.layout } : {}) });
  const av = s.layers.findIndex(l => l.id === 'chemins'), m1 = m => ['interpolate', ['exponential', 2], ['zoom'], 15, m * .3205, 22, m * 41.02];   // m mètres au sol, à cette latitude
  s.layers.splice(av, 0, sur('pelouses', 'vegetation', 'fill', { 'fill-color': ['case', ['==', ['get', 'f'], 1], V.bois, V.pelouse] }));
  const der = s.layers.findLastIndex(l => /^autoroutes/.test(l.id)) + 1;
  s.layers.splice(der, 0, sur('trottoirs', 'trottoir', 'fill', { 'fill-color': V.trottoir, 'fill-opacity': W(15.5, 0, 16.2, 1) }, { z: 15.5 }), sur('chaussees', 'chaussee', 'fill', { 'fill-color': V.chaussee, 'fill-opacity': W(15.5, 0, 16.2, 1) }, { z: 15.5 }),
    sur('voies', 'ligne', 'line', { 'line-color': V.trait, 'line-width': m1(.17), 'line-dasharray': [18, 24], 'line-opacity': W(16.2, 0, 16.9, 1) }, { pres: 1, z: 16.2, filter: ['==', ['get', 'k'], 0] }), sur('axes-rue', 'ligne', 'line', { 'line-color': V.trait, 'line-width': m1(.2), 'line-dasharray': [30, 12], 'line-opacity': W(16.2, 0, 16.9, 1) }, { pres: 1, z: 16.2, filter: ['==', ['get', 'k'], 1] }), sur('passages', 'bande', 'fill', { 'fill-color': V.trait, 'fill-opacity': W(16.6, 0, 17.2, nuit() ? .8 : .95) }, { pres: 1, z: 16.6 }));
  const i = s.layers.indexOf(bat);
  // Ombres : le vrai volume de chaque bâtiment, projeté au sol à l'avance. Vue d'en haut, elles s'effacent (camera).
  s.layers.splice(i, 0, sur('ombres', 'ombre', 'fill', { 'fill-color': V.ombre, 'fill-opacity': ombrage(), 'fill-antialias': false }),
    sur('bati', 'bati', 'fill-extrusion', { 'fill-extrusion-color': teinteBati(), 'fill-extrusion-height': leve(['get', 'h']), 'fill-extrusion-opacity': 1, 'fill-extrusion-vertical-gradient': true }));
  const trait = (id, src, col, l, x = {}) => ({ id, type: 'line', source: src, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': col, 'line-width': W(...l), ...x } });
  s.layers.splice(s.layers.findIndex(l => l.id === 'ombres'), 0,
    trait('a-bord', 'autre', T.autreBord, [9, 5.5, 12, 7, 17, 11]), trait('a-trait', 'autre', T.autre, [9, 3.5, 12, 5, 17, 8.5]),
    trait('t-bord', 'trajet', T.bord, [9, 7, 12, 9.5, 16, 12, 18, 13, 18.5, 14, 19, 18, 19.5, 25, 20, 35, 20.5, 49, 21, 68, 22, 134]), trait('t-trait', 'trajet', T.trait, [9, 4.6, 12, 6.8, 16, 9, 18, 10, 18.5, 10.8, 19, 14.5, 19.5, 20.5, 20, 29, 20.5, 41, 21, 58, 22, 116]),
    { id: 'virage', type: 'fill', source: 'virage', paint: { 'fill-color': '#FFFFFF', 'fill-opacity': W(16.4, 0, 16.9, 1) } }, { id: 'pied', type: 'line', source: 'pied', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': T.trait, 'line-width': W(15, 5, 18, 10), 'line-dasharray': [0, 1.8] } });
  const rues = s.layers.find(l => l.id === 'noms-rues'); rues.filter = ['any', ['match', ['get', 'class'], ['primary', 'secondary', 'tertiary'], true, false], ['all', ['match', ['get', 'class'], ['minor'], true, false], ['>=', ['zoom'], 16.4]]]; rues.layout = { ...rues.layout, 'text-pitch-alignment': 'viewport', 'text-size': W(13, 11.5, 16, 14, 18, 15), 'symbol-spacing': 420, 'text-padding': 26, 'text-letter-spacing': .01 }; rues.paint['text-halo-width'] = 1.8;
  s.layers.push({ id: 'voile', type: 'background', paint: { 'background-color': V.sol, 'background-opacity': 0 } });
  for (const l of s.layers) if (l.type === 'symbol') { l.paint['text-opacity'] = l.id === 'villes' ? 1 : W(15, .9, 20.4, .9, 21, 0); if (l.id === 'lieux-reperes') l.filter = ['all', l.filter, ['match', ['get', 'class'], ['place_of_worship', 'museum', 'town_hall'], true, false]]; }   // sans les arrêts de tram, que l'app affiche aujourd'hui
  return s;
}
const [LON, LAT] = DATA.lieux[0].r[0].c[0];
const carte = new maplibregl.Map({ container: 'carte', style: style(), center: [LON, LAT], zoom: 21, pitch: 58, maxPitch: 60, maxZoom: 23, minZoom: 10.6, attributionControl: false, fadeDuration: 160, pixelRatio: Math.min(devicePixelRatio, 2), canvasContextAttributes: { antialias: true }, dragRotate: true, refreshExpiredTiles: false });
carte.on('error', () => {}); carte.keyboard.disable(); carte.doubleClickZoom.disable();

/* ————— voiture ————— */
const FORMES = { citadine: { nom: 'Citadine', h: '1,46', long: 4.0 }, suv: { nom: 'SUV', h: '1,66', long: 4.35 }, utilitaire: { nom: 'Utilitaire', h: '1,93', long: 4.7 } };
const TEINTES = { bleu: '#17479E', blanc: '#EDECE8', gris: '#7C8086', noir: '#17181B', rouge: '#8E1B26', vert: '#3E5A4C' }, TNOM = { bleu: 'Bleu', blanc: 'Blanc', gris: 'Gris', noir: 'Noir', rouge: 'Rouge', vert: 'Vert' };
const auto = { p: [LON, LAT], cap: 228, forme: 'citadine', teinte: 'bleu', phares: new Ressort(0, 90, 19), frein: 0, repere: 'fleche', mue: new Ressort(0, 150, 21), roulis: new Ressort(0, 60, 14), tangage: new Ressort(0, 60, 14), taille: 60, cote: new Ressort(0, 120, 22), tourne: 0, haut: 146 };
const metre = c => `${(c / 100).toFixed(2).replace('.', ',')}${NB}m`;
const V3 = THREE.Vector3;
function modele(forme, mats) {
  const g = new THREE.Group(), B = (s, T) => new T(octets(s).buffer);
  for (const [k, e] of Object.entries(forme === 'fleche' ? FLECHE : VOITURES[forme])) {
    const p = B(e.p, Int16Array), n = B(e.n, Int8Array), P = new Float32Array(p.length), N = new Float32Array(p.length);
    for (let i = 0; i < p.length; i += 3) { P[i] = -p[i + 1] / 5000; P[i + 1] = p[i + 2] / 5000; P[i + 2] = -p[i] / 5000; N[i] = -n[i + 1] / 120; N[i + 1] = n[i + 2] / 120; N[i + 2] = -n[i] / 120; }
    const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.BufferAttribute(P, 3)); q.setAttribute('normal', new THREE.BufferAttribute(N, 3)); q.setIndex(new THREE.BufferAttribute(B(e.i, e.g ? Uint32Array : Uint16Array), 1));
    if (k === 'verre') {   // dégradé du verre : profond derrière, vif au nez, une facette plus claire que l'autre
      const C = new Float32Array(p.length), a = new THREE.Color('#0042DE'), b = new THREE.Color('#1E93FF'), c = new THREE.Color();
      for (let i = 0; i < p.length; i += 3) { c.copy(a).lerp(b, borne((-P[i + 2] + .95) / 2.2, 0, 1)); const f = P[i] < 0 ? 1.12 : .72; C.set([c.r * f, c.g * f, c.b * Math.min(1.04, f + .14)], i); } q.setAttribute('color', new THREE.BufferAttribute(C, 3)); }
    g.add(new THREE.Mesh(q, mats[k]));
  }
  return g;
}
const matieres = () => { const S = (o, P) => new THREE[P ? 'MeshPhysicalMaterial' : 'MeshStandardMaterial']({ side: THREE.DoubleSide, ...o }); return {
  caisse: S({ color: TEINTES.bleu, metalness: .28, roughness: .36, clearcoat: 1, clearcoatRoughness: .05 }, 1), vitre: S({ color: '#14171c', metalness: .2, roughness: .07, clearcoat: 1, envMapIntensity: 1.1 }, 1),
  noir: S({ color: '#141518', roughness: .55 }), pneu: S({ color: '#191a1d', roughness: .85 }), jante: S({ color: '#cfd2d8', metalness: .92, roughness: .26 }),
  phare: S({ color: '#f4f7ff', emissive: '#e6eeff', emissiveIntensity: .35, roughness: .12 }), feu: S({ color: '#a40f1a', emissive: '#ff1626', emissiveIntensity: .25, roughness: .14, clearcoat: 1 }, 1), plaque: S({ color: '#f1f1ee', roughness: .5 }),
  filet: S({ color: '#ffffff', roughness: .22, clearcoat: 1, clearcoatRoughness: .06, emissive: '#ffffff', emissiveIntensity: .1 }, 1), creux: S({ color: '#04185c', roughness: .8 }), verre: S({ vertexColors: true, roughness: .2, clearcoat: 1, clearcoatRoughness: .02, envMapIntensity: .3, emissive: '#0a48ff', emissiveIntensity: .16 }, 1) }; };
function toile(w, h, f) { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
const texOmbre = toile(128, 256, (x, w, h) => { x.filter = 'blur(13px)'; x.fillStyle = '#000'; x.beginPath(); x.roundRect(30, 30, w - 60, h - 60, 22); x.fill(); x.globalAlpha = .7; x.fill(); });
const texOmbreF = toile(256, 256, (x, w, h) => { x.filter = 'blur(11px)'; x.fillStyle = '#000'; x.beginPath(); x.moveTo(w / 2, 34); x.lineTo(w - 58, h - 52); x.lineTo(w / 2, h - 92); x.lineTo(58, h - 52); x.closePath(); x.fill(); });
const texHalo = toile(128, 128, (x, w, h) => { const g = x.createRadialGradient(64, 64, 4, 64, 64, 62); g.addColorStop(0, 'rgba(60,130,255,.9)'); g.addColorStop(1, 'rgba(60,130,255,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); });
const texFaisceau = toile(256, 256, (x, w, h) => { for (const s of [-1, 1]) { const g = x.createRadialGradient(w / 2 + s * 26, h, 4, w / 2 + s * 34, h * .72, h * .74); g.addColorStop(0, 'rgba(255,248,228,.95)'); g.addColorStop(.35, 'rgba(255,246,222,.36)'); g.addColorStop(1, 'rgba(255,246,222,0)'); x.fillStyle = g; x.beginPath(); x.moveTo(w / 2 + s * 20, h); x.lineTo(w / 2 + s * 26 - 62, 0); x.lineTo(w / 2 + s * 26 + 62, 0); x.closePath(); x.filter = 'blur(9px)'; x.fill(); } });
const lumieres = sc => { const k = new THREE.DirectionalLight('#fff6e6', 2.1); k.position.set(-5, 9, 4); const r = new THREE.DirectionalLight('#dfe8ff', .7); r.position.set(6, 4, -5); sc.add(k, r); return k; };
/* Toits en pente : un seul maillage, éclairé d'avance, qui partage la profondeur des bâtiments de MapLibre. */
let moteur3d; const moteur = (m, gl) => { if (!moteur3d) { moteur3d = new THREE.WebGLRenderer({ canvas: m.getCanvas(), context: gl, antialias: true }); moteur3d.autoClear = false; moteur3d.toneMapping = THREE.NeutralToneMapping; moteur3d.toneMappingExposure = 1; } return moteur3d; };
const degonfle = async (t, n) => { const a = new Int32Array(await new Response(new Blob([octets(t)]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()), N = a.length / n; for (let c = 0; c < n; c++) for (let i = 1, k = c * N; i < N; i++) a[k + i] += a[k + i - 1]; const f = (i, c) => a[c * N + i]; f.n = N; return f; };
const TOITS = { id: 'toits', type: 'custom', renderingMode: '3d',
  async charge() { const M = VILLE.mesh, [v, t, b] = await Promise.all([degonfle(M.v, 3), degonfle(M.t, 4), degonfle(M.b, 4)]); this.d = { v, t, b, nt: t.n, nb: b.n }; },
  onAdd(m, gl) { this.r = moteur(m, gl); this.cam ??= new THREE.Camera(); this.refaire(); },
  refaire() {
    const V = VC(), { v, t, b, nt, nb } = this.d, toit = new THREE.Color(V.toit), mur = new THREE.Color(V.mur); this.sc = new THREE.Scene(); this.g = new THREE.Group(); this.sc.add(this.g);
    const L = new THREE.Vector3(...V.soleil).normalize(), TE = new THREE.Color(V.teinte), P = new Float32Array(nt * 9), K = new Float32Array(nt * 9), n = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3(), O = new THREE.Vector3(), c = new THREE.Color(), O1 = new THREE.Color();
    for (let q = 0; q < nb; q++) { const d = b(q, 0), f = d + b(q, 1);
      for (let i = d; i < f; i++) { const p = [0, 1, 2].map(k => t(i, k)); O.set(v(p[0], 0), v(p[0], 1), v(p[0], 2)); A.set(v(p[1], 0), v(p[1], 1), v(p[1], 2)).sub(O); B.set(v(p[2], 0), v(p[2], 1), v(p[2], 2)).sub(O); n.crossVectors(A, B); if (n.lengthSq() < 1e-6) continue; n.normalize(); const pignon = t(i, 3); if (!pignon && n.z < 0) n.negate();
        const e = Math.max(0, n.dot(L)), l = pignon ? .86 : V.pente[0] + V.pente[1] * e; c.copy(pignon ? mur : toit).multiplyScalar(l); if (!pignon) c.lerp(O1.copy(TE).multiplyScalar(l), e * .35); for (let k = 0; k < 3; k++) { P.set([v(p[k], 0) / 20, v(p[k], 1) / 20, v(p[k], 2) / 20], i * 9 + k * 3); K.set([c.r, c.g, c.b], i * 9 + k * 3); } } }
    const mat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, toneMapped: false }), G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.BufferAttribute(P, 3)); G.setAttribute('color', new THREE.BufferAttribute(K, 3)); const m = new THREE.Mesh(G, mat); m.frustumCulled = false; this.g.add(m);
  },
  render(gl, a) {
    const z = carte.getZoom(), h = z < 15 ? 0 : z < 15.7 ? (z - 15) / .7 : z < 20.5 ? 1 : Math.max(0, 1 - (z - 20.5) / 1.1); if (h < .02 || ombrage.plat) return;
    const o = maplibregl.MercatorCoordinate.fromLngLat(VILLE.mesh.o, 0), u = 1 / (2 * Math.PI * 6378137 * VILLE.mesh.k); this.g.scale.set(1, 1, h * bas.v);
    this.cam.projectionMatrix.fromArray(a.defaultProjectionData.mainMatrix).multiply(new THREE.Matrix4().makeTranslation(o.x, o.y, 0)).multiply(new THREE.Matrix4().makeScale(u, -u, u)); this.cam.projectionMatrixInverse.copy(this.cam.projectionMatrix).invert();
    this.r.resetState(); this.r.setRenderTarget(null); gl.bindFramebuffer(gl.FRAMEBUFFER, null); this.r.setViewport(0, 0, gl.drawingBufferWidth / this.r.getPixelRatio(), gl.drawingBufferHeight / this.r.getPixelRatio()); this.r.render(this.sc, this.cam); this.r.resetState();
  } };
const VOITURE = { id: 'voiture', type: 'custom', renderingMode: '2d',
  onAdd(m, gl) {
    if (!this.r) { this.r = moteur(m, gl);
      this.sc = new THREE.Scene(); const pm = new THREE.PMREMGenerator(this.r); this.sc.environment = pm.fromScene(new THREE.RoomEnvironment(), .035).texture; this.r.setRenderTarget(null); this.cle = lumieres(this.sc);
      this.cam = new THREE.PerspectiveCamera(); this.m = matieres(); this.pivot = new THREE.Group(); this.sc.add(this.pivot);
      const plan = (w, l, t, o) => { const q = new THREE.Mesh(new THREE.PlaneGeometry(w, l).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false, ...o })); this.pivot.add(q); return q; };
      this.ombre = plan(3.1, 5.9, texOmbre, { opacity: .55 }); this.ombre.position.y = .012; this.faisceau = plan(13, 17, texFaisceau, { blending: THREE.AdditiveBlending, opacity: 0 }); this.faisceau.position.set(0, .02, -10.2); this.faisceau.renderOrder = 2;
      this.fl = new THREE.Group(); this.fl.rotation.order = 'YXZ'; this.fl.add(modele('fleche', this.m)); this.pivot.add(this.fl); this.ombreF = plan(3.5, 3.9, texOmbreF, { opacity: .4 }); this.halo = plan(4.6, 4.6, texHalo, { blending: THREE.AdditiveBlending, opacity: 0 }); this.halo.position.y = .01; }
    this.refaire(); this.r.resetState();
  },
  refaire() { if (!this.pivot) return; if (this.g) this.pivot.remove(this.g); this.g = modele(auto.forme, this.m); this.pivot.add(this.g); this.m.caisse.color.set(TEINTES[auto.teinte]); this.m.caisse.metalness = auto.teinte === 'blanc' ? .05 : .28; },
  render(gl, a) {
    if (!auto.taille) return;
    const mc = maplibregl.MercatorCoordinate.fromLngLat(auto.p, 0), u = mc.meterInMercatorCoordinateUnits(), z = carte.getZoom();
    const mpp = 40075016.7 * Math.cos(auto.p[1] * Math.PI / 180) / (512 * 2 ** z), k = borne(auto.mue.v, 0, 1.2), e = Math.max(1, auto.taille * mpp / FORMES[auto.forme].long), ef = Math.max(1.3, auto.taille * 1.34 * mpp / 2.5);
    // Caméra réelle, pour que les reflets glissent juste sur la peinture.
    const c = carte.getCenter(), cm = maplibregl.MercatorCoordinate.fromLngLat(c, 0), pi = carte.getPitch() * Math.PI / 180, b = carte.getBearing() * Math.PI / 180, d = carte.transform.cameraToCenterDistance * mpp;
    const C = new V3((cm.x - mc.x) / u, 0, (cm.y - mc.y) / u), pos = C.clone().add(new V3(-Math.sin(b) * Math.sin(pi) * d, Math.cos(pi) * d, Math.cos(b) * Math.sin(pi) * d));
    this.cam.position.copy(pos); this.cam.up.set(Math.sin(b), pi < .02 ? 0 : .001, -Math.cos(b)); if (pi > .02) this.cam.up.set(0, 1, 0); this.cam.lookAt(C); this.cam.updateMatrixWorld();
    const plein = new THREE.Matrix4().fromArray(a.defaultProjectionData.mainMatrix).multiply(new THREE.Matrix4().makeTranslation(mc.x, mc.y, 0)).multiply(new THREE.Matrix4().makeScale(u, u, u)).multiply(new THREE.Matrix4().set(1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 1));
    this.cam.projectionMatrix.copy(plein).multiply(this.cam.matrixWorld); // Profondeur resserrée autour du modèle : sinon, vu de très haut, le dessous de caisse passe devant la peinture.
    { const E = this.cam.projectionMatrix.elements, q = -E[11], D = pos.length(), m = Math.max(e, ef) * 9, n = Math.max(D * .02, D - m), f = D + m; E[2] = E[6] = 0; E[10] = -q * (f + n) / (f - n); E[14] = -q * 2 * f * n / (f - n); }
    this.cam.projectionMatrixInverse.copy(this.cam.projectionMatrix).invert();
    this.pivot.rotation.y = -(auto.cap + auto.tourne) * Math.PI / 180; const lat = auto.cote.v; this.pivot.position.set(Math.cos(b) * lat, 0, Math.sin(b) * lat);
    // La voiture se retire, la flèche se lève : jamais les deux à pleine taille.
    const kv = borne(1 - k * 1.7, 0, 1), kf = Math.max(0, (k - .25) / .75); this.g.visible = this.ombre.visible = this.faisceau.visible = kv > .02; this.g.scale.setScalar(Math.max(.001, e * kv)); this.ombre.scale.setScalar(Math.max(.001, e * kv)); this.faisceau.scale.setScalar(e); this.faisceau.position.z = -10.2 * e;
    const pp = pi / (Math.PI / 3), vol = ef * kf * (.26 + .12 * pp); this.fl.visible = this.ombreF.visible = kf > .01; this.fl.scale.setScalar(Math.max(.001, ef * kf)); this.fl.position.y = vol; this.fl.rotation.set(.27 * pp + auto.tangage.v, 0, auto.roulis.v);
    this.ombreF.scale.setScalar(Math.max(.001, ef * kf)); this.ombreF.position.set(.10 * ef, .015, .12 * ef); this.halo.visible = kf > .01 && nuit(); this.halo.scale.setScalar(Math.max(.001, ef * kf)); this.halo.material.opacity = .34; this.ombreF.material.opacity = nuit() ? .6 : .36;
    const n = nuit(), ph = Math.max(auto.phares.v, 0); this.sc.environmentIntensity = n ? .32 : .6; this.cle.intensity = n ? .5 : 2.1; this.ombre.material.opacity = n ? .6 : .5;
    this.m.phare.emissiveIntensity = .3 + ph * 3.2; this.m.feu.emissiveIntensity = .22 + (n ? .5 : 0) + auto.frein * 1.9; this.faisceau.material.opacity = ph * (n ? .62 : .5) * kv; this.m.filet.emissiveIntensity = n ? .34 : .1; this.m.verre.emissiveIntensity = n ? .5 : .16;
    this.r.resetState(); this.r.setRenderTarget(null); gl.bindFramebuffer(gl.FRAMEBUFFER, null); this.r.setViewport(0, 0, gl.drawingBufferWidth / this.r.getPixelRatio(), gl.drawingBufferHeight / this.r.getPixelRatio()); gl.depthRange(0, 1); this.r.clearDepth(); this.r.render(this.sc, this.cam); this.r.resetState();
  } };
/** Vignette de ta voiture : la même que sur la carte, dans les boutons et les cartes. */
const vignette = (() => { let r, sc, cam, m, g; return () => {
  if (!r) { r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); r.setSize(224, 224, false); r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 1.02; sc = new THREE.Scene(); sc.environment = new THREE.PMREMGenerator(r).fromScene(new THREE.RoomEnvironment(), .035).texture; sc.environmentIntensity = .65; lumieres(sc); cam = new THREE.PerspectiveCamera(20, 1, .1, 60); m = matieres(); m.phare.emissiveIntensity = 1; }
  if (g) sc.remove(g); g = modele(auto.forme, m); m.caisse.color.set(TEINTES[auto.teinte]); g.rotation.y = Math.PI + .72; sc.add(g); const l = FORMES[auto.forme].long * 3.25; cam.position.set(0, l * .36, l); cam.lookAt(0, +FORMES[auto.forme].h.replace(',', '.') * .47, 0); r.render(sc, cam); auto.img = r.domElement.toDataURL('image/webp', .92); $$('[data-auto]').forEach(i => i.src = auto.img); }; })();
const imgAuto = () => `<img data-auto src="${auto.img}" alt="">`;

/* ————— caméra : un plan à la fois, des raccords amortis ————— */
const F = { y: new Ressort(0, 300, 33), crans: [0], cran: 0 };            // feuille ; y = hauteur visible
const cam = { c: [LON, LAT], z: 21, p: 58, b: 200, h: 0, d: 0 };
let plan = () => cam, trans = null, libre = false;
const pas = () => ({ w: tel.clientWidth, h: tel.clientHeight });
function mix(a, b, k) {
  const dz = b.z - a.z, kc = Math.abs(dz) > .05 ? (1 - 2 ** (-dz * k)) / (1 - 2 ** -dz) : k, db = ((b.b - a.b + 540) % 360 + 360) % 360 - 180;
  return { c: [mel(a.c[0], b.c[0], kc), mel(a.c[1], b.c[1], kc)], z: mel(a.z, b.z, k), p: mel(a.p, b.p, k), b: a.b + db * k, h: mel(a.h, b.h, k), d: mel(a.d, b.d, k) };
}
function cadre(f, ms = 900, { ease = vol, arc = 0 } = {}) { camera.cle = null; trans = ms && !calme ? { a: { ...cam }, t: 0, ms, ease, arc } : null; plan = f; libre = false; bouger(); return dort(ms); }
function camera(dt) {
  if (libre) { const c = carte.getCenter(); Object.assign(cam, { c: [c.lng, c.lat], z: carte.getZoom(), p: carte.getPitch(), b: carte.getBearing() }); return; }
  let v = plan(); v = { h: 0, d: Math.min(F.y.v, pas().h * .62), ...v };
  if (trans) { trans.t += dt; const t = Math.min(1, trans.t / trans.ms), k = trans.ease(t); v = mix(trans.a, v, k); v.z -= trans.arc * Math.sin(Math.PI * k); if (t === 1) trans = null; }
  if (main) return; Object.assign(cam, v); if ((v.p < 24) !== !!ombrage.plat) { ombrage.plat = v.p < 24; carte.getLayer('ombres') && (carte.setPaintProperty('ombres', 'fill-opacity', ombrage()), carte.setPaintProperty('bati', 'fill-extrusion-color', teinteBati())); }
  const cle = [...v.c, v.z, v.p, v.b, v.h, v.d].map(x => x.toFixed(7)).join(); if (cle === camera.cle) return; camera.cle = cle;
  carte.jumpTo({ center: v.c, zoom: v.z, pitch: borne(v.p, 0, 60), bearing: v.b, padding: { top: v.h, bottom: v.d, left: 0, right: 0 } });
}
for (const e of ['dragstart', 'zoomstart', 'rotatestart', 'pitchstart']) carte.on(e, x => { if (x.originalEvent && !verrou) { libre = true; trans = null; bouger(); } });
// La carte est à toi dès que tu la touches : la caméra de l'app attend.
let main = false; { const z = $('#carte'); z.addEventListener('pointerdown', () => { main = !verrou; }, true); for (const e of ['pointerup', 'pointercancel']) addEventListener(e, () => { main = false; }, true); z.addEventListener('wheel', () => { if (!verrou) { libre = true; trans = null; bouger(); } }, true); }
let verrou = true;
function verrouille(v) { verrou = v; for (const h of ['dragPan', 'scrollZoom', 'touchZoomRotate', 'dragRotate', 'touchPitch']) carte[h][v ? 'disable' : 'enable'](); }
/** Cadre qui contient des points, au-dessus de la feuille. */
function autour(pts, { h = 120, m = 54, p = 0, b = 0, zmax = 16.5, d = F.crans[0] ?? 0 } = {}) {
  const { w, h: H } = pas(), R = Math.PI / 180, X = l => (l + 180) / 360, Y = l => (1 - Math.log(Math.tan(l * R) + 1 / Math.cos(l * R)) / Math.PI) / 2;
  const q = pts.map(([x, y]) => { const a = X(x), c = Y(y), s = Math.sin(-b * R), k = Math.cos(-b * R); return [a * k - c * s, a * s + c * k]; });
  const x0 = Math.min(...q.map(a => a[0])), x1 = Math.max(...q.map(a => a[0])), y0 = Math.min(...q.map(a => a[1])), y1 = Math.max(...q.map(a => a[1]));
  const z = Math.min(Math.log2((w - 2 * m) / 512 / (x1 - x0 + 1e-9)), Math.log2(Math.max(90, H - h - d - m) / 512 / (y1 - y0 + 1e-9) / Math.max(.7, Math.cos(p * R)))), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, s = Math.sin(b * R), k = Math.cos(b * R), mx = cx * k - cy * s, my = cx * s + cy * k;
  return { c: [mx * 360 - 180, Math.atan(Math.sinh(Math.PI * (1 - 2 * my))) / R], z: Math.min(z, zmax), p, b, h, d };
}

/* ————— repères posés sur la carte ————— */
carte.getCanvasContainer().append($('#reperes'));   // dans la carte : on la fait glisser même en partant d'un repère
const reps = new Set();
function repere(html, p, { bas = false, delai = 0, clic, mou = 24, k = 380 } = {}) {
  const el = document.createElement(clic ? 'button' : 'div'); el.className = 'rep'; el.innerHTML = html; if (clic) el.onclick = clic; else el.style.pointerEvents = 'none'; $('#reperes').append(el);
  const r = { el, p, bas, e: new Ressort(0, k, mou), hors: 0, retire() { r.e.k = 420; r.e.c = 41; r.e.vers(0); r.mort = 1; } }; reps.add(r); const g = gen; delai ? dort(delai).then(() => g === gen && r.e.vers(1)) : r.e.vers(1); return r;
}
function reperes() {
  for (const r of reps) { if (r.mort && r.e.v < .03) { r.el.remove(); reps.delete(r); actifs.delete(r.e); continue; }
    const q = carte.project(r.p); r.el.style.transform = `translate(${q.x.toFixed(1)}px,${q.y.toFixed(1)}px) translate(-50%,${r.bas ? '-100%' : '-50%'}) scale(${Math.max(0, r.e.v).toFixed(3)})`; r.el.style.transformOrigin = r.bas ? '50% 100%' : '50% 50%'; }
}
const efface = (...l) => { for (const r of l.length ? l.flat() : [...reps]) r?.retire(); };

/* ————— chiffres qui roulent ————— */
const CHASSE = (() => { const x = document.createElement('canvas').getContext('2d'); let m; return () => { if (m) return m; x.font = '600 100px GSF'; m = [...'0123456789'].map(d => x.measureText(d).width / 100); return m; }; })();
function roule(el, t) {
  t = String(t); if (!el) return; if (el.dataset.t === t) return; const neuf = el.dataset.t == null; el.dataset.t = t; el.setAttribute('aria-label', t);
  let r = $('.ro', el); if (!r) { el.innerHTML = '<span class="ro" aria-hidden="true"></span>'; r = el.firstChild; }
  const cs = [...t]; while (r.children.length > cs.length) r.firstChild.remove(); while (r.children.length < cs.length) { const s = document.createElement('span'); neuf ? r.append(s) : r.prepend(s); }
  cs.forEach((c, i) => { const s = r.children[i]; if (/\d/.test(c)) { if (!$('.ch', s)) { s.innerHTML = `<span class="ch">${[...'0123456789'].map(d => `<b>${d}</b>`).join('')}</span>`; s.firstChild.style.transform = `translateY(${neuf ? 0 : -c * 1.12}em)`; neuf && void s.offsetWidth; } s.firstChild.style.transform = `translateY(${-c * 1.12}em)`; s.style.width = `calc(${CHASSE()[c].toFixed(3)}em + var(--ls, 0em))`; } else { s.textContent = c === ' ' ? NB : c; s.style.width = ''; } });
}

/* ————— feuille : elle suit le doigt, puis rejoint le cran le plus proche ————— */
const fe = $('#feuille');
/** Tirée vers le haut, la feuille sort ses icônes une à une sous le doigt, et la carte s'éteint un peu derrière. */
function porte1(v) {
  const H = pas().h; $('#ombrage').style.opacity = (borne((v - 330) / (H - 400), 0, 1) * (nuit() ? .4 : .13)).toFixed(3); const p = F.page; if (!p || F.crans.length < 3) return;
  const l = p._l ??= $$('.cat,.li', p), q = borne((v - F.crans[1]) / Math.max(1, F.crans[2] - F.crans[1]), 0, 1.1); if (p._q === q) return; p._q = q;
  l.forEach((e, i) => { const k = calme ? 1 : doux(borne(q * 2.1 - .12 - i * .07, 0, 1)); e.style.translate = k === 1 ? '' : `0 ${((1 - k) * 34).toFixed(1)}px`; e.style.opacity = k === 1 ? '' : k.toFixed(3); });
}
F.y.maj = v => { { const k = borne((v - pas().h + 250) / 90, 0, 1), z = $('#pastilles').style; z.opacity = k ? 1 - k : ''; z.visibility = k === 1 ? 'hidden' : ''; } F.page?.classList.toggle('bas', F.crans.length > 1 && v < F.crans.at(-1) - 6); porte1(v); F.page?._fixe?.(v); if (F.crans.length > 1 && F.page) $$('[data-cran]', F.page).forEach((e, i) => { if (i) e.style.opacity = borne((v - F.crans[i - 1]) / Math.max(1, F.crans[i] - F.crans[i - 1]) * 1.8, 0, 1); }); fe.style.transform = `translateY(${(pas().h - v).toFixed(1)}px)`; $('#cotes').style.transform = `translateY(${(-Math.min(v, pas().h * .62) - 16).toFixed(1)}px)`; $('#compteur').style.transform = `translateY(${(-v - 16).toFixed(1)}px)`; };
function feuille(html, { cran = 0, ferme = null, apres, w, crans = null } = {}) {
  const old = F.page, p = document.createElement('div'); p.className = 'page'; p.innerHTML = html; fe.append(p); F.page = p; suitPage.disconnect(); suitPage.observe(p); F.ferme = ferme; F.mesCrans = crans;
  if (old) { old.classList.remove('la'); old.classList.add('sort'); setTimeout(() => old.remove(), 240 * ralenti); }
  mesure(); F.cran = Math.min(cran, F.crans.length - 1); F.y.vers(F.crans[F.cran], w); apres?.(p, old); void p.offsetWidth; p.classList.add('la'); return p;
}
function mesure() {
  const p = F.page, bas = parseFloat(getComputedStyle(p).paddingBottom), c = $$('[data-cran]', p).map(e => e.offsetTop + e.offsetHeight + bas);
  F.crans = p.dataset.plein != null || $('[data-plein]', p) ? [pas().h - (tel.clientWidth < 392 ? 14 : 56)] : c.length ? c : [p.offsetHeight]; if (F.mesCrans) F.crans = F.mesCrans(p); F.crans = F.crans.map(v => Math.min(v, pas().h - 60));
}
const suitPage = new ResizeObserver(() => { if (F.page && !tire && !F.page.dataset.libre) retaille(); });
const retaille = () => { mesure(); F.cran = Math.min(F.cran, F.crans.length - 1); F.y.vers(F.crans[F.cran]); };
let tire = null, tireFini = 0;
fe.addEventListener('pointerdown', e => { if (e.button) return; tire = { y: e.clientY, x: e.clientX, v: F.y.v, h: [[e.timeStamp, e.clientY]], ok: false, dans: e.target.closest(F.page?.classList.contains('bas') ? '.glisse,.etages,input' : '.defile,.glisse,.etages,input') }; });
addEventListener('pointermove', e => {
  if (!tire) return; const s = tel.getBoundingClientRect().height / tel.clientHeight, dy = (e.clientY - tire.y) / s, dx = (e.clientX - tire.x) / s;
  if (!tire.ok) { if (Math.abs(dx) > 9 && Math.abs(dx) > Math.abs(dy)) return void (tire = null); if (Math.abs(dy) < 6) return; if (tire.dans && !(tire.dans.matches('.defile') && tire.dans.scrollTop <= 0 && dy > 0)) return void (tire = null); tire.ok = true; tire.y = e.clientY; tire.v = F.y.v; document.activeElement?.blur?.(); return; }
  tire.h.push([e.timeStamp, e.clientY]); if (tire.h.length > 6) tire.h.shift();
  let v = tire.v - dy, a = F.crans[0], b = F.crans.at(-1); if (v > b) v = b + (v - b) * .22; if (v < a) v = a - (a - v) * (F.ferme ? .85 : .3); actifs.delete(F.y); F.y.pose(v);
});
const lache = () => {
  const t = tire; tire = null; if (!t?.ok) return; tireFini = performance.now();
  const s = tel.getBoundingClientRect().height / tel.clientHeight, [a, b] = [t.h[0], t.h.at(-1)], w = -(b[1] - a[1]) / s / Math.max(16, b[0] - a[0]) * 1000, vise = F.y.v + w * .16;
  if (F.ferme && vise < F.crans[0] - 90) { vib('appui'); return F.ferme(); }
  const i = F.crans.reduce((m, c, j) => Math.abs(c - vise) < Math.abs(F.crans[m] - vise) ? j : m, 0); if (i !== F.cran) vib('cran'); F.cran = i; F.y.vers(F.crans[i], w);
};
addEventListener('pointerup', lache); addEventListener('pointercancel', lache);
fe.addEventListener('click', e => { if (performance.now() - tireFini < 80) { e.stopPropagation(); e.preventDefault(); } }, true);
let molette = 0; fe.addEventListener('wheel', e => { const d = e.target.closest('.defile'), haut = e.deltaY > 0; if (F.crans.length < 2 || (!haut && d && d.scrollTop > 0) || Math.abs(e.deltaY) < 8) return; const c = borne(F.cran + (haut ? 1 : -1), 0, F.crans.length - 1); if (c === F.cran || performance.now() - molette < 380) return; molette = performance.now(); vib('cran'); F.cran = c; F.y.vers(F.crans[c]); }, { passive: true });
/** Raccord : `b` part de la place de `a`, puis rejoint la sienne. */
function glisse(a, b, { k = 300, c = 33, taille = false } = {}) {
  if (!a || !b || calme) return; const s = tel.getBoundingClientRect().height / tel.clientHeight, f = fe.getBoundingClientRect(), A = a.getBoundingClientRect(), pb = b.closest('.page').getBoundingClientRect(), B = b.getBoundingClientRect();
  const dx = (A.left - B.left) / s, dy = (A.top - f.top - (B.top - pb.top)) / s, e = taille ? A.height / B.height : 1; b.style.transformOrigin = '0 0'; const r = new Ressort(1, k, c, v => { b.style.transform = v ? `translate(${dx * v}px,${dy * v}px) scale(${mel(1, e, v)})` : ''; }); r.pose(1); r.vers(0);
}

/* ————— boutons de côté, message, heure ————— */
let cotes = [];
function mesBoutons(l) { cotes = l; $('#cotes').innerHTML = [['centre', 'my_location', 'Revenir sur ma position'], ['signaler', 'warning', 'Signaler']].map(([k, i, t]) => `<button class="rond ${l.includes(k) ? '' : 'non'}" data-k="${k}" aria-label="${t}">${svg(i)}</button>`).join(''); bouger(); }
function bouger() { $('#ici').classList.toggle('la', libre && etape === 'resultats'); const b = $('#cotes [data-k=centre]'); b?.classList.toggle('non', !(libre && cotes.includes('centre'))); }
$('#cotes').onclick = e => { const k = e.target.closest('button')?.dataset.k; if (k === 'centre') { vib('appui'); cadre(plan, 700); } if (k === 'signaler') signaler(); };
let motT; function mot(t) { const m = $('#mot'); m.textContent = t; m.classList.add('on'); clearTimeout(motT); motT = setTimeout(() => m.classList.remove('on'), 2400); }
let verrou0 = true, horloge = 14 * 60 + 2; const poseHeure = m => { horloge = m; $('#hr').textContent = `${Math.floor(m / 60)}:${String(Math.floor(m) % 60).padStart(2, '0')}`; if (!verrou0) lumiere(); };

/* ————— géométrie d'un trajet ————— */
const MX = 111320 * Math.cos(LAT * Math.PI / 180), MY = 110574;
const ecart = (a, b) => Math.hypot((b[0] - a[0]) * MX, (b[1] - a[1]) * MY), capDe = (a, b) => (Math.atan2((b[0] - a[0]) * MX, (b[1] - a[1]) * MY) * 180 / Math.PI + 360) % 360;
/** Tracé adouci : les petits crans des croisements disparaissent (3,5 m), les angles deviennent des courbes. */
function adoucit(c) {
  const garde = new Set([0, c.length - 1]), coupe = (a, b) => { let k = -1, m = 3.5; const L = ecart(c[a], c[b]) || 1e-9, ux = (c[b][0] - c[a][0]) * MX / L, uy = (c[b][1] - c[a][1]) * MY / L; for (let i = a + 1; i < b; i++) { const x = (c[i][0] - c[a][0]) * MX, y = (c[i][1] - c[a][1]) * MY, t = borne(x * ux + y * uy, 0, L), d = Math.hypot(x - ux * t, y - uy * t); if (d > m) m = d, k = i; } if (k > 0) garde.add(k), coupe(a, k), coupe(k, b); };
  coupe(0, c.length - 1); const q = [...garde].sort((a, b) => a - b).map(i => c[i]), o = [q[0]];
  for (let i = 1; i < q.length - 1; i++) { const a = q[i - 1], b = q[i], d = q[i + 1], la = ecart(a, b), ld = ecart(b, d), R = Math.min(14, la * .46, ld * .46), p0 = [mel(b[0], a[0], R / la), mel(b[1], a[1], R / la)], p1 = [mel(b[0], d[0], R / ld), mel(b[1], d[1], R / ld)]; for (let t = 0; t <= 8; t++) { const k = t / 8; o.push([0, 1].map(j => (1 - k) ** 2 * p0[j] + 2 * k * (1 - k) * b[j] + k * k * p1[j])); } }
  return [...o, q.at(-1)];
}
/** Distance le long de `r` du point le plus proche de `p`, sans revenir avant `min`. */
function abscisse(r, p, min) { let best = min, m = 1e9; for (let i = 1; i < r.c.length; i++) { if (r.s[i] < min) continue; const a = r.c[i - 1], b = r.c[i], L = r.s[i] - r.s[i - 1] || 1e-9, t = borne((((p[0] - a[0]) * (b[0] - a[0])) * MX * MX + ((p[1] - a[1]) * (b[1] - a[1])) * MY * MY) / L / L, 0, 1), d = ecart(p, [mel(a[0], b[0], t), mel(a[1], b[1], t)]); if (d < m - .5) { m = d; best = r.s[i - 1] + L * t; } } return best; }
function prepare(r) { if (r.s) return r; r.rp = VILLE.rp[r.cle]; if (r.cale) { r.c = r.cale.c; for (const e of r.e) e.i = r.cale.i[e.i]; } const brut = r.c; r.c = adoucit(brut); r.s = [0]; for (let i = 1; i < r.c.length; i++) r.s.push(r.s[i - 1] + ecart(r.c[i - 1], r.c[i])); r.L = r.s.at(-1); r.k = r.L / (r.d || r.L); let av = 0; r.m = r.e.map((e, i) => { av = i === r.e.length - 1 ? r.L : i ? abscisse(r, brut[e.i], av) : 0; return { ...e, at: av }; }); return r; }
function point(r, s) { s = borne(s, 0, r.L); let i = 1; while (i < r.s.length - 1 && r.s[i] < s) i++; const k = (s - r.s[i - 1]) / Math.max(1e-6, r.s[i] - r.s[i - 1]); return [mel(r.c[i - 1][0], r.c[i][0], k), mel(r.c[i - 1][1], r.c[i][1], k)]; }
const capA = (r, s, d = 7) => capDe(point(r, Math.max(0, s - d)), point(r, Math.min(r.L, s + d)));
/** Partie visible du tracé, entre deux fractions : il se dessine à l'aperçu, il s'efface derrière la voiture. */
function trace(a, b) {
  const T = TRAJET[nuit() ? 'nuit' : 'jour'], N = 'rgba(0,0,0,0)'; if (!carte.getLayer('t-trait')) return;
  for (const [id, c] of [['t-bord', T.bord], ['t-trait', T.trait]]) { const g = ['step', ['line-progress'], a > .0005 ? N : b > .0005 ? c : N]; if (a > .0005) g.push(Math.min(a, .998), c); if (b > .0005 && b < .9995) g.push(Math.max(b, a + .001), N); if (g.length === 3) g.push(1.1, g[2]); carte.setPaintProperty(id, 'line-gradient', g); }
  trace.ab = [a, b];
}
/** Vu de haut, le tracé passe sur les toits ; derrière la voiture, il reste au sol. */
function auSol(v) { auSol.v = v; if (!carte.getLayer('t-trait')) return; for (const id of ['a-bord', 'a-trait', 't-bord', 't-trait', 'virage', 'pied']) carte.moveLayer(id, v ? 'ombres' : ZStyle.PREMIERS_NOMS);
  // En roulant, aucun nom couché sur la route : le bandeau le dit. Ailleurs, pas de nom sur la ligne bleue.
  auSol.f ??= carte.getFilter('noms-rues'); for (const l of carte.getStyle().layers) if (l.type === 'symbol') carte.setLayoutProperty(l.id, 'visibility', v && conduite ? 'none' : 'visible'); carte.setFilter('noms-rues', route ? ['all', auSol.f, ['!', ['in', ['get', 'name'], ['literal', route.e.map(e => e.r).filter(Boolean)]]]] : auSol.f); }
const pose = (src, f) => { pose[src] = f; carte.getSource(src)?.setData(f ?? vide()); };

/* ————— état ————— */
/** Ce que l'app devine à l'ouverture : chez toi le matin, tu pars au travail ; au travail le soir, tu rentres.
    Dans l'app : position, jour, heure et trajets déjà faits, tout reste sur le téléphone. */
let moment = null, refuse = false;
const MOM = DATA.moments; { const C = VILLE.cales, pose1 = (k, l) => l.forEach((r, i) => { r.cale = C[r.cle = k + i]; }); pose1('operaims', DATA.lieux.find(l => l.id === 'operaims').r); pose1('matin', MOM.matin.r.travail); pose1('soir', MOM.soir.r.maison); pose1('vr', MOM.soir.r.gare); }
const MOMENT = { matin: { vers: 'travail', h: 8 * 60 + 5, titre: 'Tu vas au travail ?' }, soir: { vers: 'maison', h: 17 * 60 + 35, titre: 'Tu rentres ?' } };
const quitte = () => { if (!moment) return; moment = null; refuse = false; poseHeure(14 * 60 + 2); };
const ici = l => { const r = moment && MOM[moment].r[l.id]?.[0]; return r ? { sec: r.t, m: r.d } : { sec: l.sec ?? l.r[0].t, m: l.m ?? l.r[0].d }; };
let trip = null, route = null, garee = null, conduite = null, etape = 'premier';
const LIEU = Object.fromEntries(DATA.lieux.map(l => [l.id, l]));
const joli = s => s.toLowerCase().replace(/\s*rn 51$/, '').replace(/,/g, '').replace(/(^|[\s'’-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase()).replace(/\b(De|Du|La|Des|Le)\b/g, x => x.toLowerCase()).replace(/\bBd\b/, 'Boulevard').replace('Aout', 'Août').replace(/(\d) (Bis )?/, (m, a, b) => a + (b ? ' bis ' : ' '));
const pastilles = on => $('#pastilles').classList.toggle('non', !on);
$('#pastilles').innerHTML = [['carburant', 'local_gas_station', 'Carburant'], ['parkings', 'local_parking', 'Parkings'], ['bornes', 'ev_station', 'Bornes']].map(([k, i, t]) => `<button class="past" data-k="${k}" aria-pressed="false">${svg(i)}${t}</button>`).join('');
const presse = k => $$('#pastilles .past').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === k));
$('#pastilles').onclick = e => { const b = e.target.closest('button'); if (!b) return; vib('appui'); const on = b.getAttribute('aria-pressed') !== 'true'; if (!on) { accueil(); } else autourDeToi(b.dataset.k); };
const sortVoiture = () => { auto.mue.vers(0); auto.roulis.vers(0); auto.tangage.vers(0); const o = moment ? MOM[moment].r[MOMENT[moment].vers][0] : LIEU.operaims.r[0]; auto.p = moment ? MOM[moment].p : [LON, LAT]; auto.cap = capA(prepare(o), 3, 4); auto.tourne = 0; auto.frein = 0; auto.phares.vers(0); };
function debut(nom) { gen++; for (const a of [...actifs]) if (!(a instanceof Ressort)) actifs.delete(a); etape = nom; marque(nom); clearInterval(debut.t); $('#titre').classList.add('non'); $('#ici').classList.remove('la'); clavier(false); presse(null); mesBoutons([]); compteur(false); virage(null); if (!['guidage', 'arrivee'].includes(nom)) tasse(false); }

/* ————— 1. premier lancement ————— */
function premier() {
  moment = null; refuse = false; debut('premier'); verrouille(true); pastilles(false); efface(); pose('trajet'); pose('autre'); pose('pied'); bandeauFerme(); sortVoiture(); poseHeure(14 * 60 + 2); auto.taille = 60; garee = null; libre = false;
  $('#titre').innerHTML = '<h2>Quelle est ta voiture ?</h2><p>Zelo te montre les parkings où elle passe.</p>'; $('#titre').classList.remove('non');
  const large = () => ({ c: auto.p, z: auto.forme === 'citadine' ? 21.9 : 21.75, p: 57, b: auto.cap + 180 - 34, h: 110 }); voile.vers(1); cadre(large, etape0 ? 1100 : 0); etape0 = 1;
  auto.tourne = 0; const p = feuille(`<div class="puces" style="margin-top:0" role="group" aria-label="Forme">${Object.entries(FORMES).map(([k, f]) => `<button class="puce" data-f="${k}" aria-pressed="${k === auto.forme}">${f.nom}</button>`).join('')}</div>
    <div class="teintes" role="group" aria-label="Couleur">${Object.entries(TEINTES).map(([k, c]) => `<button data-t="${k}" aria-label="${TNOM[k]}" aria-pressed="${k === auto.teinte}"><i style="background:${c}"></i></button>`).join('')}</div>
    <div class="regl haut"><span>Hauteur</span><div><button class="ferme" data-h="-1" aria-label="Moins haute">${svg('remove')}</button><b data-haut aria-live="polite">${metre(auto.haut)}</b><button class="ferme" data-h="1" aria-label="Plus haute">${svg('add')}</button></div></div>
    <button class="bt" style="width:100%" data-ok>C’est la mienne</button>`);
  p.onclick = async e => { const b = e.target.closest('button'); if (!b) return; const hauteur = h => { auto.haut = borne(h, 120, 280); $('[data-haut]', p).textContent = metre(auto.haut); };
    if (b.dataset.h) { vib('cran'); hauteur(auto.haut + +b.dataset.h); }
    if (b.dataset.t) { vib('cran'); auto.teinte = b.dataset.t; $$('[data-t]', p).forEach(x => x.setAttribute('aria-pressed', x === b)); teinter(); }
    if (b.dataset.f && b.dataset.f !== auto.forme) { vib('appui'); $$('[data-f]', p).forEach(x => x.setAttribute('aria-pressed', x === b)); hauteur(Math.round(+FORMES[b.dataset.f].h.replace(',', '.') * 100)); const s = Object.keys(FORMES).indexOf(b.dataset.f) > Object.keys(FORMES).indexOf(auto.forme) ? 1 : -1; const g = gen; auto.cote.k = 170; auto.cote.c = 26; auto.cote.vers(-7 * s); await dort(210); if (g !== gen) return; auto.forme = b.dataset.f; VOITURE.refaire(); vignette(); auto.cote.pose(7 * s); auto.cote.vers(0); cadre(large, 500); }
    if ('ok' in b.dataset) { vib('reussi'); allume(); accueil(1900); } };
}
let etape0 = 0; const voile = new Ressort(1, 40, 13, v => carte.getLayer('voile') && carte.setPaintProperty('voile', 'background-opacity', borne(v, 0, .999)));
function teinter() { const a = VOITURE.m.caisse.color.clone(), b = new THREE.Color(TEINTES[auto.teinte]); VOITURE.m.caisse.metalness = auto.teinte === 'blanc' ? .05 : .28; anim(280, k => VOITURE.m.caisse.color.copy(a).lerp(b, k)); vignette(); }
async function allume() { auto.phares.vers(1); await dort(1500); if (cielV === 'jour') auto.phares.vers(0); }
// Au premier lancement, le doigt fait tourner la voiture.
{ let x = null, w = 0; const c = $('#carte'); c.addEventListener('pointerdown', e => { if (etape === 'premier') { x = e.clientX; w = 0; } }); addEventListener('pointermove', e => { if (x == null) return; w = (e.clientX - x) * .55; auto.tourne -= w; x = e.clientX; });
  addEventListener('pointerup', () => { if (x == null) return; x = null; let v = w; const o = { pas(dt) { v *= .94 ** (dt / 16); auto.tourne -= v; if (Math.abs(v) < .02) actifs.delete(o); } }; actifs.add(o); }); }

/* ————— 2. accueil ————— */
const vueAccueil = () => ({ c: auto.p, z: 16.8, p: 58, b: 45, h: borne(pas().h - F.y.v - 190, 60, 330) });
const champ = `<div class="champ"><button class="plat" data-chercher>${svg('search')}Où vas-tu ?</button><button class="mic" data-mic aria-label="Parler">${svg('mic')}</button></div>`;
/** Maison et Travail, toujours entiers. Là où tu es déjà n'a rien à faire ici : la gare prend la place. */
const COURT = { gare: 'Gare', halles: 'Halles', stade: 'Stade', champagne: 'Parc' };
const deuxFav = () => { const la = moment && !refuse ? MOMENT[moment].vers : '', l = [...favoris, ...recents].filter(k => k !== la && (!moment || MOM[moment].r[k])).slice(0, 2); return l.map(k => { const x = lieuDe(k); return `<button data-lieu="${k}">${svg({ maison: 'home', travail: 'work', gare: 'train' }[k] ?? x.i ?? 'bookmark')}<b>${ech(COURT[k] ?? x.nom)}</b><span>${duree(Math.max(60, ici(x).sec))}</span></button>`; }).join(''); };
/** Trois réponses plutôt que trois boutons : le prix, le tarif, la distance. */
const reponses = () => {
  const ou = moment ? MOM[moment].p : garee ? garee.p : [LON, LAT], prix = Math.min(...DATA.stations.map(s => s.p.E10)), P = Math.min(...DATA.parkings.filter(passe).map(p => p.t.find(x => x.minutes === 120).cents)), b = DATA.bornes.filter(b => b.available > 0 && b.trust.state === 'libre').map(b => ecart(ou, [b.lon, b.lat])).sort((x, y) => x - y)[0];
  return [['carburant', 'local_gas_station', 'Carburant', `${prix.toFixed(3).replace('.', ',')}${NB}€`], ['parking', 'local_parking', `Parking 2${NB}h`, euros(P)], ['recharge', 'ev_station', 'Borne libre', dist(b)]].map(([k, i, t, v]) => `<button data-cat="${k}"><span>${svg(i)}${t}</span><b>${v}</b></button>`).join('');
};
/** En tête, une seule chose : là où tu vas sans doute, ou ta voiture. Sinon, la recherche prend la place. */
function tete() {
  const o = prepare(LIEU.operaims.r[0]), t = minutes(o.t) + 1, M = moment && MOMENT[moment], mt = M && minutes(MOM[moment].r[M.vers][0].t), G = (n, u) => `${n}<small>${u}</small>`, un = (attr, grand, b, s, bt) => `<button class="moment plat" ${attr}><span class="tx"><strong>${grand}</strong><b>${b}</b><span>${s}</span></span><span class="bt">${bt}</span></button>`;
  if (garee) { const m = minutes(DATA.pied.t); return un('data-voiture', G(m, 'min à pied'), 'Ta voiture', `${garee.niveau ? `Sous-sol ${garee.niveau}, ` : ''}${garee.pay ? euros(garee.pay) : garee.nom}`, 'Y aller'); }
  if (refuse) return ''; if (M) return un('data-habitude', G(mt, 'min'), M.vers === 'maison' ? 'Maison' : 'Travail', `Arrivée à ${heure(horloge + mt)}`, 'Partir');
  return un('data-rdv', G(t, 'min'), 'Cinéma Opéraims', `Séance à ${heure(14 * 60 + 15)}`, 'Y aller');
}
const pageAccueil = () => { const h = tete(); return `${h}<div class="chercher ${h ? '' : 'seul'}" data-cran>${champ}</div>
  <div data-cran><div class="favs">${deuxFav()}</div><div class="reps">${reponses()}</div></div>
  <div data-cran style="padding-top:2px">${blocCats(GRILLE.slice(3, 7))}<button class="li voit" data-garage><span class="ic">${imgAuto()}</span><span class="a"><b>Ta voiture</b><span>${FORMES[auto.forme].nom}, ${metre(auto.haut)} de haut</span></span>${svg('chevron_right')}</button>${blocRecents(4)}</div>`; };
/** Durée jusqu'à la porte, marche comprise : la même partout. */
const porte = l => duree(l.r[0].t + (l.id === 'operaims' ? 60 : 0));
function accueil(ms = 1100) {
  const vient = etape; debut('accueil'); efface(); bandeauFerme(); pose('autre'); pose('pied'); trip = route = conduite = null; anim(260, k => trace(trace.ab?.[0] ?? 0, mel(trace.ab?.[1] ?? 0, 0, k))).then(() => pose('trajet')); voile.vers(0);
  if (auSol.v) auSol(false); if (!garee) sortVoiture(); else { auto.mue.vers(0); auto.p = garee.p; auto.cap = garee.cap; } if (vient === 'premier') auto.tourne = ((auto.tourne + 180) % 360 + 360) % 360 - 180, new Ressort(auto.tourne, 40, 12.5, v => auto.tourne = v).vers(0);
  auto.taille = 54; pastilles(false); verrouille(false); mesBoutons(['centre']);
  const g = garee; cadre(g ? () => ({ c: mel2(DATA.pied.c.at(-1), g.p, .5), z: 18, p: 52, b: 0, h: 90 }) : vueAccueil, ms, { arc: vient === 'premier' ? 0 : .25 });
  if (g) repere('<div class="moi"></div>', DATA.pied.c.at(-1), { delai: 300 });
  if (moment && !refuse) devine();
  feuille(pageAccueil(), { cran: 1, crans: p => [...$$('[data-cran]', p).slice(0, 2).map(e => e.offsetTop + e.offsetHeight + parseFloat(getComputedStyle(p).paddingBottom)), pas().h - (innerWidth <= 820 ? 14 : 56)], apres: (p, old) => glisse(old && $('.champ', old), $('.champ', p)) }).onclick = e => { const b = e.target.closest('button'); if (!b) return; vib('appui');
    if ('chercher' in b.dataset) return recherche(); if ('mic' in b.dataset) return recherche({ parle: true }); if ('rdv' in b.dataset) return apercu(LIEU.operaims, $('.moment b', F.page)); if ('garage' in b.dataset) return premier(); if ('voiture' in b.dataset) return retour(); if ('habitude' in b.dataset) { const x = e.target.closest('.bt'); return x ? fonce(x) : apercu(LIEU[MOMENT[moment].vers], $('b', b)); } clicLieu(b, F.page); };
  const c1 = $('.moment:not([data-voiture])', F.page); if (c1) balaye(c1);
}

/** L'app s'ouvre sur ta voiture, puis recule : le trajet est déjà là. */
async function devine() {
  const g = gen, r = prepare(MOM[moment].r[MOMENT[moment].vers][0]); await dort(620); if (g !== gen || refuse) return; auSol(false); pose('trajet', ligne(r.c)); trace(0, 0); route = r;
  cadre(() => autour(r.c, { h: 128, m: 58, d: F.crans[1] }), 1500, { arc: .1 }); new Ressort(auto.taille, 30, 11, v => { if (g === gen) auto.taille = v; }).vers(42); await dort(420); if (g !== gen) return; repere(`<span class="epingle"><i></i>${svg(MOMENT[moment].vers === 'maison' ? 'home' : 'work')}</span>`, r.c.at(-1), { bas: true, delai: 760 }); await anim(1150, k => trace(0, k), vol);
}
/** Trajet connu : pas d'aperçu, on part. */
function fonce(bt) { const id = MOMENT[moment].vers, r = MOM[moment].r[id]; trip = { ...LIEU[id], r, parking: null, depart: 0 }; route = prepare(r[0]); pose('trajet', ligne(route.c)); partir(bt); }
/** La carte du haut s'écarte du doigt : on n'en veut pas, elle s'en va. */
function balaye(el) {
  let d = null; const x = new Ressort(0, 420, 36, v => { el.style.translate = `${v.toFixed(1)}px 0`; el.style.opacity = borne(1 - Math.abs(v) / 300, 0, 1); });
  el.addEventListener('pointerdown', e => { d = { x: e.clientX, y: e.clientY, t: e.timeStamp, ok: false }; });
  const suit = e => { if (!d) return; const s = tel.getBoundingClientRect().height / tel.clientHeight, dx = (e.clientX - d.x) / s, dy = (e.clientY - d.y) / s; if (!d.ok) { if (Math.abs(dy) > 9 && Math.abs(dy) > Math.abs(dx)) return void (d = null); if (Math.abs(dx) < 9) return; d.ok = true; } d.v = dx / Math.max(30, e.timeStamp - d.t) * 1000; actifs.delete(x); x.pose(dx); };
  const fin = () => { const q = d; d = null; if (!q?.ok) return; tireFini = performance.now(); if (Math.abs(x.v) < 96 && Math.abs(q.v) < 520) return void x.vers(0, q.v); vib('appui'); refuse = true; x.vers(Math.sign(x.v) * 460, q.v); const h = el.offsetHeight; el.style.pointerEvents = 'none'; el.style.overflow = 'hidden'; anim(300, k => { el.style.height = `${h * (1 - k)}px`; el.style.paddingBottom = `${16 * (1 - k)}px`; }).then(() => el.remove());
    $('.chercher', F.page).classList.add('seul'); if (moment) { efface(); anim(240, k => trace(k, 1)).then(() => pose('trajet')); auto.taille = 54; cadre(vueAccueil, 900); } };
  const ac = new AbortController(), o = { signal: ac.signal }, si = f => e => el.isConnected ? f(e) : ac.abort(); addEventListener('pointermove', si(suit), o); addEventListener('pointerup', si(fin), o); addEventListener('pointercancel', si(fin), o);
}

/* ————— 3. recherche : recherche.js ————— */

/* ————— 4. trajet ————— */
let sel = 0;
/** Par où passe une route : sa plus longue rue que l'autre n'emprunte pas. */
const parOu = (l, i) => { const a = new Set(l.filter((_, j) => j !== i).flatMap(r => r.e.map(e => e.r))), m = f => [...l[i].e].filter(f).sort((x, y) => y.d - x.d)[0]?.r; return (m(e => e.r && !a.has(e.r)) ?? m(e => e.r) ?? '').replace(/(?<!du )Général/, 'du Général').replace('Boulevard', 'Bd').replace('Avenue', 'Av.'); };
async function apercu(l, depuis, { parking = l.id === 'operaims' ? DATA.parkings[0] : null } = {}) {
  if (moment) MOM[moment].r[l.id] ? l = { ...l, r: MOM[moment].r[l.id] } : quitte();
  const retourA = { resultats: () => resultats(resultats.s), recherche: () => recherche({ texte: recherche.q }), choisir: surCarte }[etape] ?? accueil;
  debut('trajet'); bandeauFerme(); trip = { ...l, parking, depart: 0 }; sel = 0; l.r.forEach(prepare); route = l.r[0]; auSol(false); pastilles(false); efface(); pose('pied'); garee = null; sortVoiture(); auto.taille = 38; voile.vers(0);
  const marche = parking ? 1 : 0, arr = r => heure(horloge + trip.depart + minutes(r.t) + marche);
  const p = feuille(`<div class="tete"><div><h2><span data-nom style="display:inline-block">${ech(l.nom)}</span></h2>${l.fixe ? '' : '<p data-etat></p>'}</div><button class="ferme" data-garder aria-label="Garder dans tes favoris" aria-pressed="${favoris.includes(l.id)}">${svg(favoris.includes(l.id) ? 'bookmark_plein' : 'bookmark')}</button><button class="ferme" data-x aria-label="Fermer">${svg('close')}</button></div>
    ${l.r.length > 1 ? `<div class="routes" role="group" aria-label="Choisir la route">${l.r.map((r, i) => `<button data-route="${i}" aria-pressed="${!i}"><b>${minutes(r.t) + marche}<small>min</small></b><span>${ech(parOu(l.r, i))}</span></button>`).join('')}</div>` : '<div class="grand"><span data-min></span><small>min</small></div>'}
    <p data-arr></p>${parking ? '' : '<div style="height:16px"></div>'}<div class="fil" ${parking ? '' : 'hidden'}><span class="bout">${imgAuto()}</span><span class="seg" style="flex:1"><em data-v></em></span>${parking ? `<span class="bout p">P</span><span class="seg m"><em>1${NB}min</em></span>` : ''}<span class="bout">${svg(l.ico ?? 'local_gas_station')}</span></div>
    ${parking ? `<div class="li" style="border:0;border-top:1px solid var(--sep);min-height:70px"><span class="a"><b>Parking ${ech(parking.nom)}</b><span>À 1${NB}min de la porte</span></span><span class="z"><b>${euros(parking.t.find(x => x.minutes === 150).cents)}</b><span>pour 2${NB}h${NB}30</span></span></div>` : ''}
    <div class="rang" data-cran><button class="bt" data-go>Partir</button><button class="bt2" data-plus>Options</button></div>
    <div data-cran><div style="height:36px"></div>${l.fixe ? '' : `<div class="regl"><span>${ech(l.adr === l.ville || l.cat === 'adresse' ? l.adr : `${l.adr}, ${l.ville}`)}</span>${l.tel ? `<a class="puce" href="tel:${l.tel}">${svg('call')}Appeler</a>` : ''}</div>`}<div class="regl"><span>Départ</span><div class="puces" role="group" aria-label="Départ">${[[0, 'Maintenant'], [15, `15${NB}min`], [30, `30${NB}min`]].map(([m, t]) => `<button class="puce" data-dep="${m}" aria-pressed="${!m}">${t}</button>`).join('')}</div></div>
    <div class="regl"><span>Éviter</span><div class="puces" role="group" aria-label="Éviter">${['Péages', 'Autoroutes'].map(t => `<button class="puce" data-ev aria-pressed="false">${t}</button>`).join('')}</div></div>
    <div class="regl"><span>Repère</span><div class="puces" role="group" aria-label="Repère">${[['fleche', 'Flèche'], ['voiture', 'Ta voiture']].map(([k, t]) => `<button class="puce" data-rep="${k}" aria-pressed="${auto.repere === k}">${t}</button>`).join('')}</div></div></div>`,
    { ferme: retourA, apres: p => { glisse(depuis, $('[data-nom]', p), { taille: true }); } });
  const maj = () => { const z = $('[data-etat]', p), h = etat(l, horloge + trip.depart + l.r[sel].t / 60); if (z) { z.textContent = h ? h.long[0].toUpperCase() + h.long.slice(1) : l.lib || l.adr; z.className = h ? h.o ? h.vite ? 'tot' : 'ouv' : 'ferm' : ''; } const r = l.r[sel]; roule($('[data-min]', p), minutes(r.t) + marche); $('[data-arr]', p).textContent = `Tu arrives à ${arr(r)}`; $('[data-v]', p).textContent = `${minutes(r.t)}${NB}min`; $$('[data-route]', p).forEach((x, i) => x.setAttribute('aria-pressed', i === sel)); };
  const fin = () => l.r[sel].c.at(-1), but = l.id === 'operaims' ? DATA.pied.c.at(-1) : l.p && ecart(l.p, fin()) < 90 ? l.p : fin(); let bulles = [];
  const montre = async (i, neuf) => { sel = i; route = l.r[i]; pose('autre', { type: 'FeatureCollection', features: l.r.filter((_, j) => j !== i).map(r => ligne(r.c)) }); pose('trajet', ligne(route.c)); trace(0, 0); maj(); bulles.forEach((b, j) => $('.bulle', b.el)?.classList.toggle('on', j === i)); await anim(neuf ? 1050 : 520, k => trace(0, k), neuf ? vol : doux); };
  const choix = i => { if (i === sel) return; vib('cran'); montre(i); };
  cadre(() => autour([...l.r.flatMap(r => r.c), but], { h: 96, m: 58, b: 0 }), 1150, { arc: 0 }); maj();
  const g = gen; dort(420).then(() => { if (g !== gen) return; if (l.r.length > 1) bulles = l.r.map((r, i) => repere(`<span class="bulle ${i === sel ? 'on' : ''}">${minutes(r.t) + marche}${NB}min</span>`, point(r, r.L * (i ? .3 : .42)), { delai: 260 + i * 90, clic: () => choix(i), mou: 30 }));
    repere(`<span class="epingle"><i></i>${svg(l.ico ?? 'local_gas_station')}</span>`, but, { bas: true, delai: 620 }); });
  dort(260).then(() => montre(0, true));
  p.onclick = e => { const b = e.target.closest('button'); if (!b) return;
    if ('x' in b.dataset) { vib('appui'); return retourA(); } if ('garder' in b.dataset) { const on = !favoris.includes(l.id); vib(on ? 'reussi' : 'cran'); favoris = on ? [...favoris, l.id] : favoris.filter(x => x !== l.id); if (on && !LIEU[l.id]) memoire.set(l.id, l); b.setAttribute('aria-pressed', on); b.innerHTML = svg(on ? 'bookmark_plein' : 'bookmark'); return; } if (b.dataset.route) return choix(+b.dataset.route); if ('go' in b.dataset) return partir(b); if ('plus' in b.dataset) { vib('cran'); F.cran = F.cran ? 0 : 1; return F.y.vers(F.crans[F.cran]); }
    if (b.dataset.dep) { vib('cran'); trip.depart = +b.dataset.dep; $$('[data-dep]', p).forEach(x => x.setAttribute('aria-pressed', x === b)); maj(); $('[data-go]', p).textContent = trip.depart ? 'Me prévenir' : 'Partir'; }
    if (b.dataset.rep) { vib('cran'); auto.repere = b.dataset.rep; $$('[data-rep]', p).forEach(x => x.setAttribute('aria-pressed', x === b)); }
    if ('ev' in b.dataset) { vib('cran'); b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true'); } };
}

/* ————— 5. partir, puis guider ————— */
//%BANDEAU%
async function partir(bouton) {
  vib('net'); if (trip.depart) { mot(`Zelo te prévient à ${heure(horloge + trip.depart)}`); return accueil(900); }
  const s = tel.getBoundingClientRect().height / tel.clientHeight, T = tel.getBoundingClientRect(), B = bouton?.getBoundingClientRect(), { w } = pas();
  const a = B ? [(B.left - T.left) / s, (B.top - T.top) / s, B.width / s, B.height / s, 28] : [20, pas().h - 120, w - 40, 56, 28];
  if (bouton) bouton.style.visibility = 'hidden'; const r = route; debut('guidage'); route = r; efface(); verrouille(false); trace(0, 1); poseHeure(horloge);
  // Le bouton devient le bandeau : même rectangle, même bleu.
  corps.style.opacity = 0; bdOuvert = true; bd.classList.add('bleu'); const y = hautBd(), z = [12, y, w - 24, 104, 28];
  bd.vole = true; const m = new Ressort(0, 120, 21.5, v => { const e = i => mel(a[i], z[i], i === 1 ? v : Math.min(1, v * 1.02)); rectBd(e(0), e(1), e(2), e(3), 28); }); m.pose(0); m.vers(1); hBd.pose(104); dort(60).then(() => bd.classList.remove('bleu')); dort(760).then(() => { bd.vole = false; hBd.maj(hBd.v); hauteurBd(); });
  anim(300, k => { for (const i of ['a-bord', 'a-trait']) carte.setPaintProperty(i, 'line-opacity', 1 - k); }).then(() => { pose('autre'); for (const i of ['a-bord', 'a-trait']) carte.setPaintProperty(i, 'line-opacity', 1); }); dort(1050).then(() => auSol(true)); demarre(r, 0); feuille(pageGuidage(), {}).onclick = clicGuidage; auto.taille = 38; allume(); if (auto.repere === 'fleche') dort(620).then(() => auto.mue.vers(1));
  cadre(suivre, 1700, { arc: .15 }); await dort(520); corps.style.opacity = 1; await dort(620); compteur(true); mesBoutons(['centre', 'signaler']); conduite.ok = true;
}
const pageGuidage = () => `<div class="tete" style="align-items:center"><div><h2 style="font-size:30px;line-height:34px;font-variant-numeric:tabular-nums" data-h></h2><p data-r></p></div><button class="rond" style="background:var(--att);box-shadow:none" data-son aria-label="Voix" aria-pressed="true">${svg('volume_up')}</button><button class="rond" style="background:var(--att);box-shadow:none" data-x aria-label="Arrêter">${svg('close')}</button></div>`;
function clicGuidage(e) { const b = e.target.closest('button'); if (!b) return; vib('appui'); if ('x' in b.dataset) return accueil(); if ('son' in b.dataset) { const on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', on); b.innerHTML = svg(on ? 'volume_up' : 'volume_off'); } }
function demarre(r, s) { prepare(r); tasse(true); conduite = { r, s, v: 0, i: -1, dit: -1, ok: false, reste: r.m[1]?.at ?? 1, lim: 50, debut: horloge }; zCam.pose(zoomGuidage(conduite)); signale(r); auto.p = point(r, s); auto.cap = capA(r, s, 4); bCam.pose(capA(r, s + 12, 14)); }
const ACC = 2.3;   // la conduite est accélérée ; la vitesse affichée reste la vraie
function conduire(dt) {
  const c = conduite; if (!c) return; const { r } = c, m = r.m;
  let i = m.findIndex((e, j) => j && e.at > c.s + 1); if (i < 0) i = m.length - 1; const n = m[i], reste = c.reste = Math.max(0, n.at - c.s);
  let lim = 50; for (const [a, k] of r.v) if (c.s / r.k >= a) lim = k || 30; c.lim = lim;
  if (c.ok && !c.pause) {
    const fin = i === m.length - 1, vt = fin ? 0 : n.f === 'stop' ? 2 : [8, 17, 18, 19, 20, 21, 22, 23, 24, 25, 37, 38].includes(n.k) ? 40 : n.k === 27 ? 8 : 4.6, freine = Math.sqrt(vt * vt + 2 * 2.1 * Math.max(0, reste - (fin ? .5 : 5)));
    const virage = Math.min(...[2, 8, 16].map(d => { const a = Math.abs(((capA(r, c.s + d + 7, 6) - capA(r, c.s + d - 5, 6) + 540) % 360) - 180); return a > 22 ? mel(12, 4.4, borne((a - 22) / 60, 0, 1)) : 99; }));
    const cible = Math.min(lim / 3.6 * .95, freine, virage), h = dt / 1000 * ACC, av = c.v; c.v += borne(cible - c.v, -3.2 * h, 1.9 * h); if (!fin) c.v = Math.max(c.v, .8); c.s = Math.min(r.L, c.s + c.v * h);
    auto.frein = mel(auto.frein, c.v < av - .004 ? 1 : 0, .16); poseHeure(c.debut + c.s / r.L * r.t / 60);
    if (fin && reste < 1.2) { c.ok = false; return void arrivee(); }
  }
  const cp = capA(r, c.s, 6), vir = ((cp - auto.cap + 540) % 360 + 360) % 360 - 180; auto.p = point(r, c.s); auto.cap = cp; auto.roulis.vers(borne(-vir / Math.max(dt, 8) * 3.1, -.3, .3)); auto.tangage.vers(borne((c.v - (c.va ?? c.v)) / Math.max(dt, 8) * 14, -.16, .10)); c.va = c.v; const cb = capA(r, c.s + 10, 16), db = ((cb - bCam.b + 540) % 360 + 360) % 360 - 180; bCam.vers(bCam.b + db); if (c.f = !c.f) trace(borne((c.s + 1.5) / r.L, 0, .998), 1);
  if (i !== c.i) { const neuf = c.i >= 0; c.i = i; c.dit = 0; poseConsigne(c, i, neuf); } else dist2(c);
  if (reste < 48 && !c.dit && c.ok && n.k !== 27) { c.dit = 1; vib('virage'); bd.classList.add('pret'); }
  zCam.vers(zoomGuidage(c)); auto.taille = mel(auto.taille, borne(mel(33, 46, (cam.z - 17.4) / 1.9), 33, 46), .08); virage(c);
  const kmh = Math.round(c.v * 3.6); if (kmh !== c.k) { c.k = kmh; $('#kmh').textContent = kmh; $('#compteur').classList.toggle('cent', kmh > 99); } if (lim !== c.l) { const e = $('#lim'), neuf = c.l != null; c.l = lim; e.textContent = lim; e.classList.toggle('cent', lim > 99); if (neuf && !calme) e.animate([{ transform: 'scale(.78)' }, { transform: 'scale(1.07)', offset: .55 }, { transform: 'none' }], { duration: 380 * ralenti, easing: 'cubic-bezier(.2,0,0,1)' }); } $('#compteur').classList.toggle('exces', kmh > lim);
  const p = F.page, rs = (1 - c.s / r.L) * r.t + (trip.parking ? 45 : 0), h = heure(c.debut + minutes(r.t) + (trip.parking ? 1 : 0)), res = Math.max(0, r.L - c.s) / r.k, q = res < 20 ? duree(rs) : `${duree(rs)}, ${dist(res)}`; if (p && etape === 'guidage') { const a = $('[data-h]', p), b = $('[data-r]', p); if (a && a.textContent !== h) a.textContent = h; if (b && b.textContent !== q) b.textContent = q; }
}
const compteur = on => $('#compteur').classList.toggle('non', !on);
/** Saute au prochain virage (réglage de la maquette, pas de l'app). */
function guidage(s = 0) {
  if (!trip) { trip = { ...LIEU.operaims, parking: DATA.parkings[0], depart: 0 }; route = prepare(trip.r[0]); }
  const r = route, t0 = trip; debut('guidage'); trip = t0; route = prepare(r); efface(); pastilles(false); verrouille(false); pose('autre'); pose('pied'); pose('trajet', ligne(r.c)); voile.vers(0); auto.taille = 46; auto.mue.vers(auto.repere === 'fleche' ? 1 : 0); auto.tourne = 0; const deb = horloge; demarre(r, s); auSol(true); conduite.debut = deb; conduite.v = s ? 9 : 0; conduite.ok = true; conduite.i = -1;
  bdOuvert = true; bd.vole = false; rectBd(12, hautBd(), pas().w - 24, 104, 28); corps.style.opacity = 1; feuille(pageGuidage()).onclick = clicGuidage; cadre(suivre, 900, { arc: .3 }); compteur(true); mesBoutons(['centre', 'signaler']);
}

/* ————— 6. signaler : panneaux.js ————— */

/* ————— 7. arrivée ————— */
let niveau = 2;
async function arrivee() {
  if (!trip) { trip = { ...LIEU.operaims, parking: DATA.parkings[0], depart: 0 }; route = prepare(trip.r[0]); }
  const r = route, t = trip; debut('arrivee'); route = r; trip = t; pastilles(false); verrouille(false); vib('reussi'); if (!conduite) { pose('trajet', ligne(r.c)); poseHeure(14 * 60 + 2 + r.t / 60); } conduite = null; voile.vers(0); efface(); pose('autre');
  auto.p = point(r, r.L); auto.cap = capA(r, r.L - 6, 6); auto.frein = 1; const cap0 = auto.cap; bandeauFerme(); dort(700).then(() => tasse(false)); auto.roulis.vers(0); auto.tangage.vers(0); dort(520).then(() => auto.mue.vers(0)); anim(700, k => trace(mel(.97, .9995, k), 1)).then(() => pose('trajet')); new Ressort(auto.taille, 40, 13, v => auto.taille = v).vers(72);
  cadre(() => ({ c: auto.p, z: 18.7, p: 52, b: cap0 + 148, h: 90 }), 2000, { arc: .35 }); dort(900).then(() => { auto.frein = 0; auto.phares.vers(0); }); mesBoutons([]); garee = { p: auto.p, cap: cap0, nom: t.parking ? `Parking ${t.parking.nom}` : t.nom, niveau: 0, pay: 0 };
  await dort(500); if (!t.parking) { feuille(`<h2>Tu es arrivé</h2><p>Zelo garde ta voiture en mémoire.</p><button class="bt" style="width:100%;margin-top:18px" data-fin>Terminé</button>`).onclick = e => { if (e.target.closest('[data-fin]')) { vib('appui'); garee = null; if (moment === 'matin') return vaAu('soir'); quitte(); accueil(); } }; return; }
  const p = feuille(`<div class="tete"><div><h2>À quel étage es-tu ?</h2><p>Parking ${ech(t.parking.nom)}</p></div><button class="lien" data-passer>Passer</button></div><div class="etages" role="slider" tabindex="0" aria-label="Étage" aria-valuemin="1" aria-valuemax="4" aria-valuenow="${niveau}">${[4, 3, 2, 1].map(n => `<i class="pl" data-n="${n}"></i>`).join('')}${imgAuto()}<div class="nv">${[1, 2, 3, 4].map(n => `<b data-n="${n}">-${n}</b>`).join('')}</div></div><button class="bt" style="width:100%" data-ok>Finir à pied</button>`);
  etages($('.etages', p)); p.onclick = e => { const ok = e.target.closest('[data-ok]'); if (ok || e.target.closest('[data-passer]')) { vib(ok ? 'net' : 'appui'); garee.niveau = ok ? niveau : 0; aPied(); } };
}
/** Les étages : on glisse, la voiture descend, le numéro suit. */
function etages(el) {
  const y = new Ressort(niveau, 210, 27, dessine), auto1 = $('img', el);
  function dessine(v) { $$('.pl', el).forEach(p => { const n = +p.dataset.n, d = n - v; p.style.transform = `translateY(${-14 + d * 34}px) rotateX(58deg) rotateZ(45deg) scale(.6)`; p.style.opacity = borne(d < 0 ? 1 + d * 1.1 : 1 - d * .42, 0, 1); p.classList.toggle('on', n === Math.round(v)); }); $$('.nv b', el).forEach(b => { const d = b.dataset.n - v; b.style.transform = `translateY(${d * 54}px) scale(${1 - Math.min(.35, Math.abs(d) * .3)})`; b.style.opacity = 1 - Math.min(.8, Math.abs(d) * .7); }); auto1.style.transform = `translateY(${2 - Math.abs(v - Math.round(v)) * 14}px)`; }
  dessine(niveau); const va = n => { n = borne(n, 1, 4); if (n !== niveau) vib('cran'); niveau = n; el.setAttribute('aria-valuenow', n); y.vers(n); }; let d = null;
  el.onpointerdown = e => { d = { y: e.clientY, n: y.v, b: false }; el.setPointerCapture(e.pointerId); }; el.onpointermove = e => { if (!d) return; const m = (e.clientY - d.y) / 46; if (Math.abs(m) > .08) d.b = true; const v = borne(d.n - m, .7, 4.3), n = borne(Math.round(v), 1, 4); if (n !== niveau) { niveau = n; vib('cran'); } actifs.delete(y); y.pose(v); };
  el.onpointerup = e => { if (!d) return; const b = d.b; d = null; if (b) va(Math.round(y.v)); else { const q = el.getBoundingClientRect(); va(niveau + (e.clientY > q.top + q.height / 2 ? 1 : -1)); } }; el.onkeydown = e => { if (e.key === 'ArrowDown') va(niveau + 1); if (e.key === 'ArrowUp') va(niveau - 1); };
}

/* ————— 8. à pied ————— */
async function aPied() {
  if (!trip?.parking) { trip = { ...LIEU.operaims, parking: DATA.parkings[0] }; route = prepare(trip.r[0]); } if (!garee) { const r = prepare(route); garee = { p: point(r, r.L), cap: capA(r, r.L - 6, 6), nom: 'Parking Erlon', niveau, pay: 0 }; } auto.mue.vers(0); auto.p = garee.p; auto.cap = garee.cap;
  const t = trip; debut('pied'); trip = t; pastilles(false); efface(); bandeauFerme(); conduite = null; pose('trajet'); voile.vers(0); verrouille(false); auto.phares.vers(0); auto.taille = 58; const w = prepare({ ...DATA.pied, e: [], v: [] });
  const p = feuille(`<div class="tete"><div><h2>${ech(t.nom)}</h2><p data-r>1${NB}min à pied</p></div></div>`); auSol(true); cadre(() => autour([garee.p, ...w.c], { h: 130, m: 74, p: 38, b: 0, zmax: 18.6 }), 1300, { arc: .2 });
  pose('pied', ligne(w.c.slice(0, 1).concat(w.c.slice(0, 1)))); await dort(500); repere(`<span class="epingle"><i></i>${svg('theaters')}</span>`, w.c.at(-1), { bas: true, delai: 700 }); const moi = repere('<div class="moi pietons"></div>', w.c[0], {});
  await anim(900, k => { const c = [w.c[0]]; w.c.forEach((q, i) => { if (i && w.s[i] < w.L * k) c.push(q); }); c.push(point(w, w.L * k)); pose('pied', ligne(c)); }, vol); await dort(250);
  await anim(4600, k => { moi.p = point(w, w.L * k); const c = [moi.p]; w.c.forEach((q, i) => { if (w.s[i] > w.L * k) c.push(q); }); if (c.length > 1) pose('pied', ligne(c)); }, k => k < .5 ? 2 * k * k : 1 - 2 * (1 - k) ** 2); pose('pied'); moi.retire(); vib('reussi');
  feuille(`<div class="moment" style="padding-bottom:18px"><span class="vig">${imgAuto()}</span><span class="tx"><b>Tu y es</b><span>${garee.niveau ? `Ta voiture est au sous-sol ${garee.niveau}` : 'Zelo garde ta voiture en mémoire'}</span></span></div><button class="bt" style="width:100%" data-fin>Terminé</button>`).onclick = e => { if (e.target.closest('[data-fin]')) { vib('appui'); laisse(); } };
}

/* ————— 9. voiture garée ————— */
function laisse() { const r = prepare(LIEU.operaims.r[0]); garee = { p: point(r, r.L), cap: capA(r, r.L - 6, 6), nom: 'Parking Erlon', niveau: garee ? garee.niveau : niveau, pay: DATA.parkings[0].t.find(x => x.minutes === 150).cents }; poseHeure(16 * 60 + 37); accueil(1300); marque('garee'); }
async function retour() { const g = garee; vib('net'); debut('garee'); pastilles(false); efface(); const w = prepare({ c: [...DATA.pied.c].reverse(), d: DATA.pied.d, t: DATA.pied.t, e: [], v: [] });
  feuille(`<div class="moment" style="padding:0"><span class="vig">${imgAuto()}</span><span class="tx"><b>${g.niveau ? `Sous-sol ${g.niveau}` : g.nom}</b><span>${euros(g.pay)} à payer en sortant</span></span></div>`); const moi = repere('<div class="moi pietons"></div>', w.c[0]); pose('pied', ligne(w.c)); auSol(true); cadre(() => autour([g.p, ...w.c], { h: 110, m: 74, p: 38, b: 0, zmax: 18.6 }), 1300);
  await dort(900); await anim(4200, k => { moi.p = point(w, w.L * k); const c = [moi.p]; w.c.forEach((q, i) => { if (w.s[i] > w.L * k) c.push(q); }); if (c.length > 1) pose('pied', ligne(c)); }, k => k < .5 ? 2 * k * k : 1 - 2 * (1 - k) ** 2);
  moi.retire(); pose('pied'); vib('reussi'); auto.phares.vers(1); auto.frein = 1; await dort(260); auto.phares.vers(0); auto.frein = 0; await dort(240); auto.phares.vers(1); auto.frein = 1; await dort(300); auto.frein = 0; if (!nuit()) auto.phares.vers(0);
  feuille(`<h2>Te revoilà</h2><p>Zelo peut te ramener à la maison.</p><button class="bt" style="width:100%;margin-top:18px" data-fin>Rejouer depuis le début</button>`).onclick = e => { if (e.target.closest('[data-fin]')) { vib('appui'); garee = null; poseHeure(14 * 60 + 2); sortVoiture(); accueil(1500); } }; }
const mel2 = (a, b, k) => [mel(a[0], b[0], k), mel(a[1], b[1], k)];

/* ————— 10 et 11. carburant, parkings, bornes ————— */
const NOMS = { Total: 'TotalEnergies', 'Total Access': 'TotalEnergies Access' }, enseigne = s => NOMS[s.nom] ?? (s.nom || 'Station'), rueDe = s => joli(s.adr).replace(/^(\d+(?: bis| ter)?) (\p{Lu})/u, (_, n, c) => `${n} ${c.toLowerCase()}`);
/** Le relevé date du 22 décembre 2026 : « aujourd'hui », « hier », sinon la date. */
const releve = d => { const j = Math.round((Date.parse('2026-12-22') - Date.parse(d)) / 864e5); return j < 1 ? 'aujourd’hui' : j === 1 ? 'hier' : `le ${+d.slice(8)}/${d.slice(5, 7)}`; };
/** Le parking où passe ta voiture. `h` : hauteur maximale, quand on la connaît. */
const passe = x => !x.h || auto.haut <= x.h * 100;
const loin = s => ecart([LON, LAT], [s.lon, s.lat]);
function autourDeToi(type) {
  quitte(); debut(type); presse(type); if (garee) { garee = null; poseHeure(14 * 60 + 2); } sortVoiture(); efface(); bandeauFerme(); pose('trajet'); pose('autre'); pose('pied'); voile.vers(0); verrouille(false); pastilles(true); auto.taille = type === 'carburant' ? 34 : 40; mesBoutons([]);
  if (type === 'carburant') {
    const l = [...DATA.stations].sort((a, b) => a.p.E10 - b.p.E10 || a.r[0].t - b.r[0].t), best = l[0], pr = v => v.toFixed(3).replace('.', ','); const vus = [...DATA.stations].sort((a, b) => loin(a) - loin(b));
    const p = feuille(`<h2>Le moins cher autour de toi</h2><div style="margin-top:6px">${l.slice(0, 3).map((s, i) => `<button class="li" data-i="${s.id}"><span class="a"><b>${ech(enseigne(s))}</b><span>${duree(s.r[0].t)}, ${ech(rueDe(s))}</span></span><span class="z"><b ${i ? '' : 'style="color:var(--vert)"'}>${pr(s.p.E10)}${NB}€</b><span>${releve(s.le)}</span></span></button>`).join('')}</div>`, { ferme: accueil });
    cadre(() => autour([[LON, LAT], ...DATA.stations.map(s => [s.lon, s.lat])], { h: 128, m: 40 }), 1500); const go = s => { vib('appui'); station(s, s === best, vus.filter(x => x !== s)); };
    // Un prix par endroit : là où deux se gêneraient, le plus cher devient un point.
    const v = autour([[LON, LAT], ...DATA.stations.map(s => [s.lon, s.lat])], { h: 128, m: 40 }), ech2 = 512 * 2 ** v.z / 360, gardes = [], xy = s => [s.lon * ech2, s.lat * ech2 / Math.cos(LAT * Math.PI / 180)];
    for (const s of l) if (gardes.every(o => Math.abs(xy(o)[0] - xy(s)[0]) > 74 || Math.abs(xy(o)[1] - xy(s)[1]) > 42) && !(Math.abs(xy(s)[0] - LON * ech2) < 58 && Math.abs(xy(s)[1] - xy({ lon: LON, lat: LAT })[1]) < 40)) gardes.push(s);
    vus.forEach((s, i) => repere(gardes.includes(s) ? `<span class="bulle ${s === best ? 'vert' : ''}">${pr(s.p.E10)}</span>` : '<span class="pt"></span>', [s.lon, s.lat], { delai: 620 + i * 45, clic: () => go(s), mou: 29 })); p.onclick = e => { const b = e.target.closest('[data-i]'); if (b) go(l.find(s => s.id === b.dataset.i)); };
  } else if (type === 'parkings') {
    const l = DATA.parkings, c = p => p.t.find(x => x.minutes === 120).cents, unPrix = new Set(l.map(c)).size === 1; const p = feuille(`<h2>Te garer au centre</h2><p>${unPrix ? `${euros(c(l[0]))} les 2${NB}h dans les ${l.length} parkings` : 'À pied, jusqu’à la place d’Erlon'}</p><div style="margin-top:6px">${[...l].sort((a, b) => passe(b) - passe(a) || a.r[0].t + a.pied - b.r[0].t - b.pied).slice(0, 3).map(s => `<button class="li" data-i="${s.id}"><span class="a"><b>${ech(s.nom)}</b><span class="${passe(s) ? '' : 'ferm'}">${passe(s) ? `${duree(s.r[0].t)} en voiture` : 'Trop bas pour ta voiture'}</span></span><span class="z"><b>${duree(s.pied)}</b><span>à pied du centre</span></span></button>`).join('')}</div>`, { ferme: accueil });
    cadre(() => autour([[LON, LAT], ...l.map(s => [s.lon, s.lat])], { h: 150, m: 60 }), 1200); const go = s => { vib('appui'); parking(s); }; l.forEach((s, i) => repere('<span class="pk">P</span>', s.r[0].c.at(-1), { delai: 420 + i * 70, clic: () => go(s) })); p.onclick = e => { const b = e.target.closest('[data-i]'); if (b) go(l.find(s => s.id === b.dataset.i)); };
  } else {
    const l = DATA.bornes.filter(b => b.available != null && b.trust.state === 'libre').sort((a, b) => b.maxPowerKw - a.maxPowerKw), nom = b => { const n = b.operator.split(' - ')[0].replace(/ Charge.*| France.*/, ''); return n === n.toUpperCase() ? n[0] + n.slice(1).toLowerCase() : n; }, dispo = b => b.available > 1 ? `${b.available} places libres sur ${b.total}` : `1 place libre sur ${b.total}`; const p = feuille(`<h2>Des bornes libres</h2><div style="margin-top:6px">${l.slice(0, 3).map(b => `<div class="li"><span class="a"><b>${ech(nom(b))}</b><span>${dispo(b)}</span></span><span class="z"><b>${Math.round(b.maxPowerKw)}${NB}kW</b></span></div>`).join('')}</div>`, { ferme: accueil });
    cadre(() => autour([[LON, LAT], ...l.map(s => [s.lon, s.lat])], { h: 150, m: 60 }), 1300); l.forEach((s, i) => repere(`<span class="bulle">${s.available} libre${s.available > 1 ? 's' : ''}</span>`, [s.lon, s.lat], { delai: 480 + i * 70, mou: 29 }));
  }
}
function station(s, best, autres) {
  debut('carburant'); pastilles(false); efface(); const pr = v => v.toFixed(3).replace('.', ','), cher = Math.max(...DATA.stations.map(x => x.p.E10)), eco = (cher - s.p.E10) * 40; auto.taille = 34;
  const NOM = { E10: 'SP95-E10', SP95: 'SP95', SP98: 'SP98', Gazole: 'Gazole', E85: 'E85', GPLc: 'GPL' };
  const p = feuille(`<div class="tete"><div><h2>${ech(enseigne(s))}</h2><p>${ech(rueDe(s))}</p></div><button class="ferme" data-x aria-label="Fermer">${svg('close')}</button></div><div class="prix"><span data-p></span><small>€</small></div><p>Le litre de SP95-E10, relevé ${releve(s.le)}</p>${best ? `<div class="verdict">${svg('check_circle')}Meilleur prix autour de toi</div>` : '<div style="height:18px"></div>'}
   <div class="depart"><span><b>${duree(s.r[0].t)}</b>${dist(s.r[0].d)}</span><button class="bt" data-go>Partir</button></div><button class="li" style="min-height:58px;margin-top:6px;border:0" data-ac aria-expanded="false"><span class="a"><b>Les autres carburants</b></span><span style="transition:transform calc(.3s*var(--l))">${svg('keyboard_arrow_down')}</span></button><div class="accord"><div>${Object.entries(s.p).filter(([k]) => k !== 'E10').map(([k, v]) => `<div class="li"><span class="a"><b>${NOM[k]}</b></span><span class="z"><b>${pr(v)}${NB}€</b></span></div>`).join('')}</div></div>`, { ferme: () => autourDeToi('carburant') });
  $('[data-p]', p).textContent = ''; roule($('[data-p]', p), '0,000'); dort(120).then(() => roule($('[data-p]', p), pr(s.p.E10))); const r = prepare(s.r[0]); auSol(false); pose('trajet', ligne(r.c)); trace(0, 0); cadre(() => autour([[LON, LAT], [s.lon, s.lat], ...r.c], { h: 110, m: 56 }), 1000); repere(`<span class="bulle ${best ? 'vert' : 'on'}">${pr(s.p.E10)}</span>`, [s.lon, s.lat], { delai: 120, mou: 30 }); dort(340).then(() => anim(900, k => trace(0, k), vol));
  const ac = $('.accord', p), H = new Ressort(0, 280, 33, v => { ac.style.height = `${v}px`; });
  p.onclick = e => { const b = e.target.closest('button'); if (!b) return; if ('x' in b.dataset) { vib('appui'); return autourDeToi('carburant'); } if ('ac' in b.dataset) { vib('cran'); const o = b.getAttribute('aria-expanded') !== 'true'; b.setAttribute('aria-expanded', o); b.lastChild.style.transform = o ? 'rotate(180deg)' : ''; H.vers(o ? ac.firstChild.offsetHeight : 0); } if ('go' in b.dataset) { trip = { id: s.id, nom: enseigne(s), r: s.r, depart: 0, ico: 'local_gas_station' }; route = r; partir(b); } };
}
function parking(s) {
  debut('parkings'); pastilles(false); efface(); auto.taille = 38; const T = s.t, D2 = T.map(x => x.minutes);
  const p = feuille(`<div class="tete"><div><h2>Parking ${ech(s.nom)}</h2><p class="${passe(s) ? '' : 'ferm'}">${passe(s) ? `${s.places} places${s.h ? `, ta voiture passe (${metre(s.h * 100)})` : ''}` : `Trop bas pour ta voiture (${metre(s.h * 100)})`}</p></div><button class="ferme" data-x aria-label="Fermer">${svg('close')}</button></div><div class="prix"><span data-p></span><small>€</small></div><p data-d></p>
   <div class="glisse" role="slider" tabindex="0" aria-label="Durée" aria-valuemin="0" aria-valuemax="${T.length - 1}"><div class="rail"></div><div class="plein"></div><div class="pouce"></div></div><div class="depart"><span><b>${duree(s.r[0].t)}</b>puis ${duree(s.pied)} à pied</span><button class="bt" data-go>Partir</button></div>`, { ferme: () => autourDeToi('parkings') });
  const g = $('.glisse', p), po = $('.pouce', g), pl = $('.plein', g), n = T.length - 1; let i = 1; const X = new Ressort(1, 330, 31, v => { const k = v / n; po.style.left = pl.style.width = `calc(18px + (100% - 36px)*${k})`; }); const lib = m => `Pour ${Math.floor(m / 60)}${NB}h${m % 60 ? NB + String(m % 60).padStart(2, '0') : ''}`;
  const va = j => { j = borne(j, 0, n); if (j !== i) vib('cran'); i = j; g.setAttribute('aria-valuenow', i); g.setAttribute('aria-valuetext', lib(D2[i])); roule($('[data-p]', p), (T[i].cents / 100).toFixed(2).replace('.', ',')); $('[data-d]', p).textContent = lib(D2[i]); }; X.pose(1); va(1); let d = false; const ou = e => { const q = g.getBoundingClientRect(), v = borne((e.clientX - q.left - 18) / (q.width - 36), 0, 1) * n; va(Math.round(v)); actifs.delete(X); X.pose(mel(X.v, v, .7)); };
  g.onpointerdown = e => { d = true; g.setPointerCapture(e.pointerId); ou(e); }; g.onpointermove = e => d && ou(e); g.onpointerup = g.onpointercancel = () => { d = false; X.vers(i); }; g.onkeydown = e => { const k = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (k) { va(i + k); X.vers(i); } };
  const r = prepare(s.r[0]); auSol(false); pose('trajet', ligne(r.c)); trace(0, 0); cadre(() => autour(r.c, { h: 90, m: 60 }), 1000); repere('<span class="pk">P</span>', r.c.at(-1), { delai: 150 }); dort(340).then(() => anim(850, k => trace(0, k), vol));
  p.onclick = e => { const b = e.target.closest('button'); if (!b) return; if ('x' in b.dataset) { vib('appui'); return autourDeToi('parkings'); } if ('go' in b.dataset) { trip = { id: s.id, nom: `Parking ${s.nom}`, r: s.r, depart: 0, ico: 'local_parking' }; route = r; partir(b); } };
}

/* ————— étapes et réglages de la maquette ————— */
const vaAu = m => { etape = 'accueil'; conduite = trip = garee = null; moment = m; refuse = false; poseHeure(MOMENT[m].h); voile.pose(1); accueil(0); marque(m); };   // comme une app qu'on ouvre
const versOperaims = () => { etape = 'accueil'; moment = null; refuse = false; conduite = null; trip = null; garee = null; poseHeure(14 * 60 + 2); };
/** Un vrai trajet de Bezannes à la gare, pris en cours de route : rond-point, bretelle, sortie. */
const voieRapide = s => { versOperaims(); poseHeure(17 * 60 + 41); trip = { ...LIEU.gare, r: MOM.soir.r.gare, parking: null, depart: 0 }; route = prepare(trip.r[0]); guidage(s); };
const ETAPES = [
  ['premier', 'Ta voiture', 'Fais tourner la voiture avec le doigt, change sa forme et sa couleur. Sa hauteur sert à choisir les parkings. <b>La ville se lève autour d’elle.</b>', premier],
  ['matin', 'Le matin, chez toi', 'Il est 8 h, le jour se lève et ton trajet est déjà là. <b>Un appui et tu pars.</b> Si ce n’est pas ça, écarte la carte du doigt.', () => vaAu('matin')],
  ['soir', 'Le soir, au travail', 'Il fait nuit, la carte aussi. L’app se sert de ta position, de l’heure et de tes trajets, qui restent sur le téléphone.', () => vaAu('soir')],
  ['accueil', 'L’accueil', '<b>Une seule chose en grand, et des réponses au lieu de boutons</b> : le prix, le tarif, la borne libre la plus proche. Tire le panneau pour le reste. La lumière de la ville suit l’heure.', () => { versOperaims(); accueil(); }],
  ['recherche', 'La recherche', 'Elle cherche vraiment dans Reims. <b>Essaie une adresse, une enseigne ou « pharmacie ».</b>', () => { versOperaims(); if (!$('.champ', F.page)) accueil(400); recherche(); }],
  ['resultats', 'Autour de toi', 'La liste et la carte montrent les mêmes lieux. <b>Déplace la carte et cherche ici.</b>', () => { versOperaims(); resultats({ cat: 'pharmacie' }); }],
  ['lieu', 'La fiche d’un lieu', '<b>La note, les avis et la photo viennent de Google</b>, dans son bloc aux couleurs de Zelo. Tire la feuille pour les avis. Il arrive en premier dans Restaurants et Cafés. Le café et ses avis sont inventés, les vrais lieux restent sans note.', () => { versOperaims(); ficheLieu(trajets(EXEMPLE)); }],
  ['choisir', 'Choisir sur la carte', 'Fais glisser la carte sous l’épingle : l’adresse et la durée suivent.', () => { versOperaims(); surCarte(); }],
  ['trajet', 'Le trajet', 'Deux routes, deux cartes à toucher. La ligne change en même temps.', () => { versOperaims(); apercu(LIEU.operaims); }],
  ['guidage', 'Partir', '<b>Le bouton devient le bandeau, ta voiture devient la flèche.</b> La carte recule et avance pour que le prochain virage soit toujours à l’écran.', async () => { versOperaims(); await apercu(LIEU.operaims); await dort(1700); partir($('[data-go]', F.page)); }],
  ['rondpoint', 'Au rond-point', 'Le dessin suit le vrai rond-point : ses branches, ton chemin, <b>le numéro et le nom de ta sortie.</b>', () => voieRapide(1450)],
  ['voies', 'Les voies', 'Bretelle vers l’A 4 : <b>ta voie est en bleu, les autres sont estompées.</b> La ligne se place dans la bonne voie sur la route.', () => voieRapide(4480)],
  ['sortie', 'La sortie', 'La sortie du centre, puis quatre voies et une seule pour toi.', () => voieRapide(6960)],
  ['signaler', 'Signaler', '<b>Une couleur par type, un seul gros dessin.</b> Un appui et le signalement se plante sur la route. Précise si tu veux, sinon il part tout seul. Tire la feuille pour les autres.', () => { if (!conduite) { versOperaims(); guidage(120); } signaler(); }],
  ['arrivee', 'L’arrivée', 'La flèche redevient ta voiture et la caméra tourne autour. Fais glisser les étages.', () => { versOperaims(); arrivee(); }],
  ['pied', 'À pied', 'Les derniers mètres, jusqu’à la porte.', () => { versOperaims(); aPied(); }],
  ['garee', 'Retrouver ta voiture', 'Deux heures plus tard, l’accueil a changé tout seul. Elle clignote quand tu arrives.', () => { versOperaims(); laisse(); }],
  ['carburant', 'Le carburant', 'Les prix apparaissent du plus proche au plus loin. Ouvre une station.', () => { versOperaims(); autourDeToi('carburant'); }],
  ['parkings', 'Les parkings', 'Ouvre un parking et fais glisser la durée : le prix roule.', () => { versOperaims(); autourDeToi('parkings'); }],
];
$('#etapes').innerHTML = ETAPES.map(([k, t, d]) => `<li data-e="${k}"><button>${t}</button><div>${d}</div></li>`).join('');
$('#etapes').onclick = e => { const b = e.target.closest('button'); if (!b) return; $('#notes').classList.remove('on'); if (verrou0) return; ETAPES.find(x => x[0] === b.parentNode.dataset.e)[3](); };
const marque = k => $$('#etapes li').forEach(l => { const on = l.dataset.e === k; l.classList.toggle('on', on); $('button', l).toggleAttribute('aria-current', on); if (on) $('button', l).setAttribute('aria-current', 'step'); });
const bascule = (id, f) => $(id).onclick = e => { const on = e.currentTarget.getAttribute('aria-pressed') !== 'true'; e.currentTarget.setAttribute('aria-pressed', on); f(on); };
bascule('#r-lent', on => { ralenti = on ? 4 : 1; document.documentElement.style.setProperty('--l', ralenti); });
bascule('#r-calme', on => { calme = on; }); $('#r-calme').setAttribute('aria-pressed', calme);
/** La lumière suit l'heure. L'ancienne image s'efface sur la nouvelle : la ville change de lumière, elle ne clignote pas. */
function lumiere() {
  const c = forceNuit === null ? cielA(horloge) : forceNuit ? 'nuit' : cielA(horloge) === 'nuit' ? 'jour' : cielA(horloge); if (c === cielV) return;
  const vieux = $('#fondu'), src = carte.getCanvas(); carte.redraw(); vieux.width = src.width; vieux.height = src.height; vieux.getContext('2d').drawImage(src, 0, 0); vieux.getAnimations().forEach(a => a.cancel()); vieux.style.opacity = 1;
  cielV = c; const n = c === 'nuit'; tel.classList.toggle('nuit', n); tel.style.setProperty('--sol', VC().sol); $('#r-nuit').setAttribute('aria-pressed', n); const v = voile.v; carte.setStyle(style(), { diff: false });
  carte.once('style.load', () => { carte.addLayer(TOITS, 'batiments'); carte.addLayer(VOITURE); voile.maj(v); for (const s of ['trajet', 'autre', 'pied', 'virage']) if (pose[s]) pose(s, pose[s]); auSol(auSol.v); trace(...(trace.ab ?? [0, 0])); });
  const passe = () => { if (passe.ok) return; passe.ok = 1; vieux.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 620 * ralenti, easing: 'ease-in-out' }); vieux.style.opacity = 0; }; carte.once('idle', passe); setTimeout(passe, 700);
  auto.phares.vers(c !== 'jour' && !garee ? .8 : 0);
}
$('#r-nuit').onclick = () => { forceNuit = forceNuit === null ? !nuit() : null; lumiere(); };
$('#menu').innerHTML = svg('menu'); $('#menu').onclick = () => $('#notes').classList.toggle('on');
const taille = () => { document.documentElement.style.setProperty('--e', innerWidth > 820 ? Math.min(1, (innerHeight - 60) / 850).toFixed(4) : 1); carte.resize(); if (F.page) { mesure(); F.y.vers(F.crans[Math.min(F.cran, F.crans.length - 1)]); } if (bdOuvert && bd.style.display === 'block') bd.style.width = `${pas().w - 24}px`; }; addEventListener('resize', taille);

/* ————— départ ————— */
let der = 0, manuel = false;
function tic(dt) { dt /= ralenti; conduire(dt); for (const a of [...actifs]) a.pas(dt); camera(dt); reperes(); $('#brume').style.opacity = borne((cam.p - 34) / 22, 0, 1) * borne((20.2 - cam.z) / 1.2, 0, 1); if (actifs.size || conduite || trans) carte.triggerRepaint(); }
const boucle = t => { requestAnimationFrame(boucle); const dt = Math.min(48, t - der); der = t; if (!manuel) tic(dt); };
taille(); vignette(); const police = document.fonts.load('600 20px GSF');
carte.once('load', async () => { await Promise.all([police, ouvreBase(), TOITS.charge()]); carte.addLayer(TOITS, 'batiments'); carte.addLayer(VOITURE); voile.pose(1); verrou0 = false; premier(); requestAnimationFrame(t => { der = t; boucle(t); }); });
window.Z = { ETAPES, F, carte, cam, auto, avance(ms) { manuel = true; for (let t = 0; t < ms; t += 16) tic(16); }, reprend() { manuel = false; }, va: k => ETAPES.find(e => e[0] === k)[3](), get etat() { return { etape, conduite, trip, garee }; } };
