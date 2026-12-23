/* ————— le bandeau : une manœuvre, une distance, un nom ————— */
/* Flèches dessinées ici, dans une seule épaisseur : trait plein, tête pleine, le reste du carrefour estompé derrière. */
const vec = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
/** Ligne aux angles arrondis ; avec `tete`, elle s'arrête sous la pointe. */
function ligneF(p, { r = 9, tete = 0 } = {}) {
  p = p.map(q => [...q]); const n = p.length - 1; if (tete) { const u = vec(p[n - 1], p[n]); p[n] = [p[n][0] - u[0] * tete, p[n][1] - u[1] * tete]; }
  let d = `M${p[0]}`; for (let i = 1; i < n; i++) { const a = vec(p[i], p[i - 1]), b = vec(p[i], p[i + 1]), k = Math.min(r, Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]) * .5, Math.hypot(p[i][0] - p[i + 1][0], p[i][1] - p[i + 1][1]) * .5); d += `L${p[i][0] + a[0] * k},${p[i][1] + a[1] * k}Q${p[i]} ${p[i][0] + b[0] * k},${p[i][1] + b[1] * k}`; }
  return d + `L${p[n]}`;
}
const pointe = (p, u, l, w) => `M${p}L${p[0] - u[0] * l - u[1] * w},${p[1] - u[1] * l + u[0] * w}L${p[0] - u[0] * l + u[1] * w},${p[1] - u[1] * l - u[0] * w}Z`;
/** Une flèche : le trait et sa tête. `e` épaisseur, `c` classe (fond : estompé). */
function fleche2(p, { e = 7.5, r = 10, c = '', tete = true } = {}) { const n = p.length - 1, u = vec(p[n - 1], p[n]), l = e * 1.62, w = e * 1.22; return `<g class="${c}"><path d="${ligneF(p, { r, tete: tete ? l * .8 : 0 })}" fill="none" stroke="currentColor" stroke-width="${e}" stroke-linecap="${tete ? 'butt' : 'round'}" stroke-linejoin="round"/>${tete ? `<path d="${pointe(p[n], u, l, w)}" fill="currentColor" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/>` : ''}</g>`; }
const MIROIR = p => p.map(([x, y]) => [64 - x, y]);
const VIR = { droite: [[20, 60], [20, 26], [57, 26]], peu: [[24, 60], [24, 36], [47, 11]], serre: [[18, 60], [18, 13], [48, 45]], demi: [[46, 60], [46, 13], [20, 13], [20, 47]], droit: [[32, 60], [32, 6]], quitte: [[24, 60], [24, 42], [46, 22], [46, 5]], entre: [[16, 60], [16, 45], [38, 27], [38, 5]] };
const SENS = { 9: ['peu', 1], 10: ['droite', 1], 11: ['serre', 1], 12: ['demi', -1], 13: ['demi', 1], 14: ['serre', -1], 15: ['droite', -1], 16: ['peu', -1], 18: ['quitte', 1], 20: ['quitte', 1], 23: ['quitte', 1], 19: ['quitte', -1], 21: ['quitte', -1], 24: ['quitte', -1], 25: ['entre', 1], 37: ['entre', 1], 38: ['entre', -1] };
const cote = k => ([10, 9, 11, 18, 20, 23].includes(k) ? 1 : [15, 14, 16, 19, 21, 24, 12, 13].includes(k) ? -1 : 0);
/** Dessin d'une manœuvre. `rp` : le rond-point tel qu'il est, avec ses vraies branches et ton chemin. */
function glyphe(k, rp, { num = true } = {}) {
  let g; const S = x => `<svg class="g" viewBox="0 0 64 64" aria-hidden="true">${x}</svg>`;
  if (rp) {
    const P = (a, r) => { const t = a * Math.PI / 180; return [32 + r * Math.sin(t), 32 + r * Math.cos(t)]; }, R = 16, s = borne(rp.s, 24, 336), u = vec([32, 32], P(s, 1)), f = P(s, 35), e = 6.4, l = e * 1.75;
    g = `<g class="fond"><circle cx="32" cy="32" r="${R}" fill="none" stroke="currentColor" stroke-width="${e}"/>${rp.b.filter(a => Math.abs(((a - s + 180) % 360 + 360) % 360 - 180) > 20 && a > 16 && a < 344).map(a => `<path d="M${P(a, R + e / 2)}L${P(a, 29)}" stroke="currentColor" stroke-width="5" stroke-linecap="round"/>`).join('')}</g>
      <path d="M32,67L${P(0, R)}A${R},${R} 0 ${s > 180 ? 1 : 0} 0 ${P(s, R)}L${[f[0] - u[0] * l * .8, f[1] - u[1] * l * .8]}" fill="none" stroke="currentColor" stroke-width="${e}" stroke-linejoin="round"/><path d="${pointe(f, u, l, e * 1.3)}" fill="currentColor" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/>${num ? `<text x="32" y="38.6" text-anchor="middle">${rp.n}</text>` : ''}`;
    return S(g);
  }
  if (k >= 4 && k <= 6) return S(`<g transform="translate(8 56) scale(.05)"><path fill="currentColor" d="${SVG[trip?.parking || trip?.ico === 'local_parking' ? 'local_parking' : 'flag']}"/></g>`);
  const [f, s] = SENS[k] ?? ['droit', 1], p = s < 0 ? MIROIR(VIR[f]) : VIR[f], dr = f === 'quitte' ? [[24, 60], [24, 5]] : f === 'entre' ? [[38, 60], [38, 5]] : null;
  return S((dr ? fleche2(s < 0 ? MIROIR(dr) : dr, { c: 'fond', tete: false, e: 7 }) : '') + fleche2(p, f === 'demi' ? { r: 13 } : {}));
}
/** Une voie : toutes ses flèches, la tienne en clair. */
const VOIE = { straight: [[0, 0], [0, -34]], 'slight right': [[0, -8], [0, -16], [12, -31]], right: [[0, -8], [0, -20], [16, -20]], 'sharp right': [[0, -8], [0, -28], [14, -14]], uturn: [[0, 0], [0, -28], [-13, -28], [-13, -10]] };
for (const k of ['slight right', 'right', 'sharp right']) VOIE[k.replace('right', 'left')] = VOIE[k].map(([x, y]) => [-x, y]);
function voieG(v, vers) {
  const d = v.directions.map(x => x === 'through' ? 'straight' : x).filter(x => VOIE[x]), sens = x => /right/.test(x) ? 1 : /left|uturn/.test(x) ? -1 : 0, bonne = v.take ? d.find(x => sens(x) === vers) ?? d[0] : null, dx = d.length > 1 ? -d.reduce((a, x) => a + sens(x), 0) * 6 : -sens(d[0] ?? '') * 6;
  const T = (x, c) => fleche2([[0, 0], ...VOIE[x].slice(1)].map(([a, b]) => [24 + dx + a, 42 + b]), { e: 5, r: 7, c }); return `<svg class="g" viewBox="0 0 48 48" aria-hidden="true">${d.filter(x => x !== bonne).map(x => T(x, v.take ? 'fond' : '')).join('')}${bonne ? T(bonne, '') : ''}</svg>`;
}
/* Panneaux de la route, reconnus d'un coup d'œil : ils remplacent « au stop » et « au feu ». */
const ROUTE = {
  stop: '<svg viewBox="0 0 40 40" aria-label="Stop"><path d="M13 2h14l11 11v14L27 38H13L2 27V13z" fill="#fff"/><path d="M14 4.4h12L35.600 14v12L26 35.600H14L4.400 26V14z" fill="#D0301A"/><text x="20" y="24.600" text-anchor="middle" fill="#fff" style="font:800 12.5px GSF;letter-spacing:-.02em">STOP</text></svg>',
  feu: '<svg viewBox="0 0 40 40" aria-label="Feu"><rect x="11" y="1" width="18" height="38" rx="9" fill="#fff"/><rect x="13" y="3" width="14" height="34" rx="7" fill="#15181D"/><circle cx="20" cy="10.500" r="4" fill="#FF4A36"/><circle cx="20" cy="20" r="4" fill="#FFB020"/><circle cx="20" cy="29.500" r="4" fill="#2CC36B"/></svg>',
  'cédez': '<svg viewBox="0 0 40 40" aria-label="Cédez le passage"><path d="M4 5h32a2.500 2.500 0 0 1 2.200 3.700L22.200 35a2.500 2.500 0 0 1-4.400 0L1.800 8.700A2.500 2.500 0 0 1 4 5z" fill="#fff"/><path d="M6 7.500h28L20 31.500z" fill="#fff" stroke="#D0301A" stroke-width="4.500" stroke-linejoin="round"/></svg>' };
const cartouche = t => `<span class="cart ${{ D: 'd', E: 'e', M: 'm' }[t[0]] ?? ''}">${ech(t.replace(/^(\p{L})\s?/u, `$1${NB}`))}</span>`;
const DIT = { 9: 'Légèrement à droite', 10: 'À droite', 11: 'Tout de suite à droite', 12: 'Demi-tour', 13: 'Demi-tour', 14: 'Tout de suite à gauche', 15: 'À gauche', 16: 'Légèrement à gauche', 23: 'Reste à droite', 24: 'Reste à gauche', 18: 'Prends la bretelle', 20: 'Prends la sortie', 8: 'Tout droit' };
/** Tout ce que le bandeau dit d'une manœuvre. Dans l'anneau, il garde le rond-point jusqu'à la sortie. */
function consigne(r, i) {
  const n = r.m[i], ie = n.k === 27 && r.m[i - 1]?.k === 26 ? i - 1 : i, e = r.m[ie], rp = e.k === 26 ? r.rp?.[ie] ?? { b: [90, 180, 270], s: 90 * borne(e.x ?? 2, 1, 3), n: e.x ?? 2 } : null, arr = n.k >= 4 && n.k <= 6;
  const ps = (n.p ?? e.p ?? []).map(x => x.replace(' - centre', '-centre')), refs = ps.filter(x => /^[ANDEM] ?\d/.test(x)), villes = ps.filter(x => !refs.includes(x)), rue = n.r.replace(/(?<!du )Général/, 'du Général'), ref = !ps.length && n.n.match(/\/([AND] ?\d+\w*)/)?.[1];
  const js = i + (n.k === 26 ? 2 : 1), s = r.m[js], ecartS = n.d + (n.k === 26 ? r.m[i + 1]?.d ?? 0 : 0);
  return { n, e, rp, html: [...(refs.length ? refs.slice(0, 1) : ref ? [ref] : []).map(cartouche), `<span>${ech(arr ? (trip.parking ? `Parking ${trip.parking.nom}` : trip.nom) : villes.length ? villes.join(villes.join(', ').length > 23 ? '\n' : ', ') : rue || DIT[n.k] || n.n)}</span>`].join(''), panneau: !!villes.length, num: rp ? `${rp.n}<sup>${rp.n === 1 ? 're' : 'e'}</sup> sortie` : n.s ? `Sortie ${ech(n.s)}` : '', voies: n.v ?? e.v, suite: s && ecartS > 1 && ecartS < 260 ? { k: s.k, rp: s.k === 26 ? r.rp?.[js] : null } : null };
}
const bd = $('#bandeau'), corps = $('.corps', bd), sous = $('#sous'); let bdOuvert = false;
const hautBd = () => (tel.clientWidth < 392 || innerWidth <= 820 ? parseFloat(getComputedStyle(tel).getPropertyValue('--haut')) || 12 : 46) + 8;
function rectBd(x, y, w, h, r) { bd.style.cssText = `display:block;left:${x}px;top:${y}px;width:${w}px;height:${h}px;border-radius:${r}px`; corps.style.width = `${pas().w - 24}px`; }
const hBd = new Ressort(104, 230, 30, v => { if (bdOuvert && bd.style.display === 'block' && !bd.vole) bd.style.height = `${v}px`; sous.style.top = `${hautBd() + v + 8}px`; });
const hauteurBd = () => { const v = corps.offsetHeight; if (v && Math.abs(v - hBd.b) > .5) hBd.vers(v); };
function bandeauFerme() { sous.classList.remove('la'); sous.dataset.t = ''; if (!bdOuvert) return void (bd.style.display = 'none'); bdOuvert = false; const y = hautBd(), h = bd.offsetHeight, w = pas().w - 24; corps.style.opacity = 0; const r = new Ressort(0, 260, 32, v => { rectBd(12, y - v * (h + y + 10), w, h, 28); if (v > .99) bd.style.display = 'none'; }); r.vers(1); }
/** Nom trop long : abrégé comme sur les plaques de rue, puis un peu plus petit. Jamais de points de suspension si on peut l'éviter. */
function tient(e) { const trop = () => e.scrollWidth > e.clientWidth + 1; if (!e || !trop()) return; for (const [a, b] of [['Boulevard', 'Bd'], ['Avenue', 'Av.'], ['Général', 'Gal']]) if (trop()) e.textContent = e.textContent.replace(a, b); for (let t = 19; trop() && t > 16; t--) e.style.fontSize = `${t}px`; }
/** Une manœuvre chasse l'autre : l'ancienne monte et s'efface, la nouvelle vient d'en dessous. */
function poseConsigne(c, i, neuf) {
  const q = c.q = consigne(c.r, i), met = () => { const nu = c.r.m[i].k === 27; $('.ico', bd).innerHTML = glyphe(q.e.k, q.rp); $('.num', bd).innerHTML = q.num; $('.r', bd).innerHTML = q.html; $('.r', bd).classList.toggle('pan', q.panneau); $('.voies', bd).innerHTML = q.voies ? q.voies.map(v => `<i class="${v.take ? 'on' : ''}">${voieG(v, cote(q.e.k))}</i>`).join('') : ''; bd.classList.remove('pret'); tient($('.r span:last-child', bd)); c.t = null; if (!nu) c.voies = null; dist2(c); };
  if (!neuf || c.r.m[i].k === 27) { met(); return hauteurBd(); }
  const z = $('.in', bd), v = $('.voies', bd); v.style.opacity = 0; if (calme) { met(); v.style.opacity = ''; return hauteurBd(); } z.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-14px)' }], { duration: 130 * ralenti, easing: 'ease-in', fill: 'forwards' });
  dort(140).then(() => { met(); v.style.opacity = ''; hauteurBd(); z.getAnimations().forEach(a => a.cancel()); z.animate([{ opacity: 0, transform: 'translateY(18px)' }, { opacity: 1, transform: 'none' }], { duration: 300 * ralenti, easing: 'cubic-bezier(.2,0,0,1)' }); });
}
/** Ce qui change en roulant : la distance, les voies à l'approche, le panneau, puis la ligne du dessous. */
function dist2(c) {
  const { q, reste, lim } = c, fin = c.i === c.r.m.length - 1, t = fin && reste < 14 ? 'Tu arrives' : dist(reste); if (!q) return;
  if (t !== c.t) { c.t = t; const m = t.match(/^([\d,]+)\s(.+)$/); $('.d', bd).innerHTML = m ? `${m[1]}<small>${m[2]}</small>` : t; }
  const v = !!q.voies && reste < (lim >= 70 ? 800 : 350); if (v !== c.voies) { c.voies = v; bd.classList.toggle('avec', v); hauteurBd(); }
  const f = q.n.f && reste < 260 ? q.n.f : ''; if (f !== c.pf) { c.pf = f; const e = $('.pr', bd); if (f) e.innerHTML = ROUTE[f]; e.classList.toggle('la', !!f); }
  for (const a of ALERTES) if (a.rep && c.s > a.s - 6) { a.rep.retire(); a.rep = null; }
  // Une seule ligne sous le bandeau : l'alerte d'abord, sinon la manœuvre qui suit de près.
  const a = ALERTES.find(a => a.r === c.r && a.s - c.s < 400 && a.s - c.s > 4), k = a ? `a${dist(a.s - c.s)}` : q.suite && reste < 320 && !v ? `s${c.i}` : '';
  if (k !== sous.dataset.t) { sous.dataset.t = k; if (a) sous.innerHTML = `${panneauR(a.k)}<b>${a.t}</b><em>${dist(a.s - c.s)}</em>`; else if (k) sous.innerHTML = `<b>Puis</b>${glyphe(q.suite.k, q.suite.rp, { num: false })}`; sous.className = k ? (a ? 'la alerte' : 'la') : ''; if (a && !a.dit) { a.dit = 1; vib('net'); } }
}
/** Signalements posés sur le trajet de démonstration. */
const ALERTES = [];
function signale(r) { ALERTES.length = 0; if (r !== LIEU.operaims.r[0]) return; const a = { r, s: 1010, t: 'Travaux', k: 'travaux' }; ALERTES.push(a); a.rep = repere(plante(a.k), point(r, a.s), { bas: true, delai: 900 }); }

/* ————— caméra de guidage : la route d'abord. De près en ville, plus haut sur voie rapide ; elle se rapproche encore pour la manœuvre ————— */
const zCam = new Ressort(19.4, 9, 6), bCam = new Ressort(0, 26, 10.4), MPP = Math.cos(LAT * Math.PI / 180) * 40075016.7 / 512;
/** Zoom le plus haut permis selon la limite : une rue de 6 m prend un cinquième de la largeur de l'écran. */
const PRES = [[0, 19.45], [50, 19.25], [70, 18.6], [90, 18], [110, 17.7]];
function zoomGuidage(c) {
  const H = pas().h, D = carte.transform.cameraToCenterDistance || H * 1.5, y = H * .44 + (H * .56 - Math.min(F.y.v, H * .62)) / 2, dy = y - (hautBd() + hBd.b + (sous.dataset.t ? 52 : 0) + 46), g = dy * D / Math.max(40, D * .5 - dy * .866);   // pixels au sol, devant toi, jusqu'au bas du bandeau
  return borne(Math.log2(MPP * g / Math.max(20, c.reste + 14)), PRES.findLast(p => (c.lim ?? 50) >= p[0])[1], 19.8);
}
function suivre() { return { c: auto.p, z: zCam.v, p: 60, b: bCam.v, h: pas().h * .44 }; }
/** Flèche blanche posée sur la route, à l'endroit exact de la manœuvre. */
const LARGE = [[9, 4.6], [12, 6.8], [16, 9], [18, 10], [18.5, 10.8], [19, 14.5], [19.5, 20.5], [20, 29], [20.5, 41], [21, 58], [22, 116]];
function virage(c) {
  const z = cam.z, n = c?.r.m[c.i]; if (!c || !n || n.k <= 8) { if (virage.k) { virage.k = ''; pose('virage'); } return; }
  const k = `${c.i}|${Math.round(z * 14)}|${n.k === 27 || c.reste < 90 * MPP / 2 ** z + 6 ? Math.round(c.s / 2) : 0}`; if (k === virage.k) return; virage.k = k; const m = MPP / 2 ** z, j = LARGE.findIndex(l => l[0] > z), [a, b] = [LARGE[j - 1], LARGE[j]], w = mel(a[1], b[1], (z - a[0]) / (b[0] - a[0])) * m, r = c.r, dans = n.k === 27, d = n.k === 26 ? n.at : dans ? r.m[c.i - 1].at : n.at, f = n.k === 26 ? r.m[c.i + 1].at : n.at;
  const L = borne(74 * m, 13, 60), s0 = Math.max(0, d - L, f - 3 * L, c.s + 2), s1 = Math.min(r.L, f + L), tete = w * 1.6; if (s1 - s0 < tete * 1.6) return pose('virage'); const P = [], q = [], pas1 = Math.max(.8, (s1 - s0) / 60), u = (s, d) => { const h = capA(r, s, 1.5) * Math.PI / 180, p = point(r, s); return [p[0] + Math.cos(h) * d / MX, p[1] - Math.sin(h) * d / MY]; };
  for (let s = s0; s < s1 - tete; s += pas1) { P.push(u(s, w * .16)); q.unshift(u(s, -w * .16)); } P.push(u(s1 - tete, w * .16), u(s1 - tete, w * .52), u(s1, 0), u(s1 - tete, -w * .52), u(s1 - tete, -w * .16)); const o = [...P, ...q]; o.push(o[0]);
  pose('virage', { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [o] } });
}
