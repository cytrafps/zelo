/* Le site des villes : la carte est la page. À gauche, une ville, un sujet, une réponse ; à droite, les mêmes données à emporter. */
const $ = (s, r = document) => r.querySelector(s), ic = n => `<svg viewBox="0 -960 960 960" aria-hidden="true"><path d="${SVG[n]}"/></svg>`, h = s => String(s ?? '').replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
const nb = (n, d = 0) => n.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d }), euros = (n, d = 2) => `${nb(n, d)} €`, pl = (n, m) => `${nb(n)} ${m}${n > 1 ? 's' : ''}`;
const etroit = matchMedia('(max-width:820px)'), calme = matchMedia('(prefers-reduced-motion:reduce)');
const E = { v: 'reims', s: 'parking', f: 'Gazole', o: null, nuit: matchMedia('(prefers-color-scheme:dark)').matches };
const V = () => DATA[E.v], somme = (l, f) => l.reduce((a, x) => a + (f(x) || 0), 0), RELEVE = new Date(DATA.releve);
const jours = d => { const n = Math.round((RELEVE - new Date(d)) / 864e5); return n < 1 ? 'Relevé aujourd’hui' : n < 2 ? 'Relevé hier' : `Relevé il y a ${n} jours`; }, date = d => new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
const heure = p => p.prix.find(x => x[0] === 60)?.[1], duree = m => m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ' ' + m % 60 : ''}`, court = n => n.split(/,| entre | du n°| dans le sens| \(sens/)[0];

/* Un sujet : ses lieux du plus utile au moins utile, la réponse en grand, une ligne de liste, un repère et une fiche. */
const SUJETS = {
  parking: {
    nom: 'Parking', icone: 'local_parking', lieux: v => v.parking.filter(p => p.n).sort((a, b) => !!heure(b) - !!heure(a) || (b.places || 0) - (a.places || 0)), points: v => v.parking,
    rep: v => [nb(v.parking.length), 'parkings', `${nb(somme(v.parking, p => p.places))} places connues`],
    ligne: p => [p.n, [p.places && pl(p.places, 'place'), p.h && `hauteur ${nb(p.h, 2)} m`].filter(Boolean).join(', ') || 'Places non connues', heure(p) ? euros(heure(p) / 100) : p.gratuit ? 'Gratuit' : '', heure(p) ? 'l’heure' : ''],
    repere: p => heure(p) ? euros(heure(p) / 100) : p.gratuit ? 'Gratuit' : p.places ? pl(p.places, 'place') : null,
    fiche: p => ({ rep: heure(p) ? [euros(heure(p) / 100), 'l’heure', p.offert ? `Les ${p.offert} premières minutes sont gratuites` : ''] : p.gratuit ? ['Gratuit', '', ''] : p.places ? [nb(p.places), 'places', ''] : ['Payant', '', 'Le tarif se lit à l’entrée'], infos: [['Places', heure(p) || p.gratuit ? p.places && nb(p.places) : null], ['Places handicapées', p.pmr], ['Hauteur maximale', p.h && `${nb(p.h, 2)} m`], ...p.prix.filter(x => [120, 240, 480, 1440].includes(x[0])).map(x => [x[0] === 1440 ? 'La journée' : duree(x[0]), euros(x[1] / 100)]), ['Parking relais', p.relais && 'Oui'], ['Exploitant', p.op]] }) },
  recharge: {
    nom: 'Recharge', icone: 'ev_station', lieux: v => [...v.recharge].sort((a, b) => b.libres - a.libres || !!b.connus - !!a.connus || b.kw - a.kw), points: v => v.recharge,
    rep: v => [nb(somme(v.recharge, b => b.libres)), 'prises libres', `sur ${nb(somme(v.recharge, b => b.connus))} dont on connaît l’état`],
    ligne: b => [b.n, [b.kw && `${nb(b.kw)} kW`, b.op !== b.n && b.op].filter(Boolean).join(', '), b.connus ? b.libres ? `${b.libres} sur ${b.connus}` : 'Aucune' : '', b.connus ? 'libre' + (b.libres > 1 ? 's' : '') : '', b.libres ? 'vert' : b.connus ? 'rouge' : ''],
    repere: b => b.connus ? pl(b.libres, 'libre') : null, ton: b => b.libres ? 'top' : '',
    fiche: b => ({ rep: b.connus ? [b.libres ? nb(b.libres) : 'Aucune', b.libres > 1 ? 'prises libres' : 'prise libre', `sur ${b.connus}`] : [nb(b.total), b.total > 1 ? 'prises' : 'prise', 'L’opérateur ne dit pas si elles sont libres'], infos: [['Puissance', b.kw && `${nb(b.kw)} kW`], ['Prix', b.prix === 0 ? 'Gratuit' : b.prix && `${euros(b.prix)} le kWh`], ['Opérateur', b.op]] }) },
  carburant: {
    nom: 'Carburant', icone: 'local_gas_station', lieux: v => v.carburant.filter(s => s.prix[E.f]).sort((a, b) => a.prix[E.f][0] - b.prix[E.f][0]), points: v => SUJETS.carburant.lieux(v),
    rep: v => { const s = SUJETS.carburant.lieux(v)[0], t = v.tendance[E.f]; return s ? [euros(s.prix[E.f][0], 3), 'le moins cher', t ? `En moyenne, ${Math.abs(t)} centime${Math.abs(t) > 1 ? 's' : ''} de ${t < 0 ? 'moins' : 'plus'} qu’il y a une semaine` : 'Prix stables depuis une semaine'] : ['Aucun prix', '', '']; },
    ligne: s => [s.n, s.ville, euros(s.prix[E.f][0], 3), '', s === SUJETS.carburant.lieux(V())[0] ? 'vert' : ''], repere: s => euros(s.prix[E.f][0], 3), ton: (s, i) => i ? '' : 'top',
    fiche: s => ({ rep: [euros(s.prix[E.f][0], 3), CARB[E.f], jours(s.prix[E.f][1])], infos: [...Object.entries(s.prix).filter(([f]) => f !== E.f).map(([f, p]) => [CARB[f], euros(p[0], 3)]), ['Ville', s.ville]] }) },
  rues: {
    nom: 'Rues', icone: 'do_not_disturb_on', lieux: v => [...v.rues].sort((a, b) => b.ferme - a.ferme), points: () => [],
    rep: v => { const n = v.rues.filter(r => r.ferme).length; return n ? [nb(n), n > 1 ? 'rues fermées' : 'rue fermée', v.rues.length > n ? `${pl(v.rues.length - n, 'autre')} à certaines heures` : 'en ce moment'] : ['Aucune', 'rue fermée', v.rues.length ? `${pl(v.rues.length, 'rue')} ferme${v.rues.length > 1 ? 'nt' : ''} à certaines heures` : 'en ce moment']; },
    ligne: r => [court(r.n), r.n.slice(court(r.n).length).replace(/^[, ]+/, '') || `Depuis le ${date(r.de)}`, r.ferme ? 'Fermée' : 'Par heures', '', r.ferme ? 'rouge' : ''], repere: r => r.ferme ? 'Fermée' : 'Par heures', ton: r => r.ferme ? 'non' : '',
    fiche: r => ({ rep: [r.ferme ? 'Fermée' : 'Par heures', '', r.n.slice(court(r.n).length).replace(/^[, ]+/, '')], infos: [['Depuis', date(r.de)], ['Jusqu’au', r.a ? date(r.a) : 'Sans date de fin']], lien: ['Lire l’arrêté', r.url] }) },
};
const CARB = { Gazole: 'Gazole', E10: 'SP95-E10', SP98: 'SP98', E85: 'E85' };
for (const k of ['reims', 'lyon', 'strasbourg']) for (const r of DATA[k].rues) { const l = r.l.reduce((a, b) => b.length > a.length ? b : a, []); [r.lon, r.lat] = l[l.length >> 1]; }

/* ————— carte : le style de l'app ————— */
const octets = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
maplibregl.addProtocol('z', async ({ url }) => {
  const [, type, ...r] = url.replace('z://', '/').split('/');
  if (type === 'g') return { data: octets(GLYPHES[decodeURIComponent(r.join('/')).replace('.pbf', '')] ?? '').buffer };
  const t = TUILES[r.join('/')]; if (!t) throw Object.assign(new Error('hors zone'), { status: 404 });
  return { data: await new Response(new Blob([octets(t)]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() };
});
const TONS = { jour: { sol: '#D9DEE5', mur: '#E9EDF3', toit: '#F6F8FB', vert: '#C4D6C6', eau: '#A6C5E6', rue: '#FFFFFF', bord: '#C0C7D1', vite: '#F7F2E3', nom: '#39404C', halo: '#EAEDF2', point: '#0B57D0', ferme: '#C8361F' }, nuit: { sol: '#0D0F13', mur: '#262B34', toit: '#3A4250', vert: '#121A19', eau: '#101D2E', rue: '#2B3039', bord: '#14171C', vite: '#36445A', nom: '#AEB6C2', halo: '#0D0F13', point: '#A8C7FA', ferme: '#FF8A78' } };
const T = () => TONS[E.nuit ? 'nuit' : 'jour'], fc = f => ({ type: 'FeatureCollection', features: f });
function style() {
  const s = ZStyle.mapStyle(E.nuit), t = T(); s.glyphs = 'z://g/{fontstack}/{range}.pbf'; s.sources.omt = { type: 'vector', tiles: ['z://t/{z}/{x}/{y}'], minzoom: 11, maxzoom: 14 };
  for (const l of s.layers) {
    if (l.type === 'background') l.paint['background-color'] = t.sol; else if (/parcs|verdure/.test(l.id)) l.paint['fill-color'] = t.vert; else if (/eau/.test(l.id)) l.paint[`${l.type}-color`] = t.eau;
    else if (l.type === 'line') l.paint['line-color'] = /bord/.test(l.id) ? t.bord : /autoroutes/.test(l.id) ? t.vite : t.rue; else if (l.type === 'symbol') Object.assign(l.paint, { 'text-color': t.nom, 'text-halo-color': t.halo });
    else if (l.id === 'batiments') Object.assign(l.paint, { 'fill-extrusion-color': ['interpolate', ['linear'], ['coalesce', ['get', 'render_height'], 6], 0, t.mur, 40, t.toit], 'fill-extrusion-opacity': 1 });
  }
  s.layers = s.layers.filter(l => l.id !== 'lieux-reperes');
  s.sources.pts = { type: 'geojson', data: fc([]) }; s.sources.rues = { type: 'geojson', data: fc([]) };
  s.layers.push({ id: 'rues-f', type: 'line', source: 'rues', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': t.ferme, 'line-width': ['interpolate', ['linear'], ['zoom'], 11, 4, 16, 10] } },
    { id: 'pts', type: 'circle', source: 'pts', paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 11, 3.5, 15, 7], 'circle-color': t.point, 'circle-stroke-color': E.nuit ? '#17191E' : '#fff', 'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 11, 1.5, 15, 2.5] } });
  return s;
}
const marges = () => etroit.matches ? { left: 0, top: 60, right: 0, bottom: innerHeight * .58 } : { left: 436, top: 0, right: 0, bottom: 0 }, DEPART = () => etroit.matches ? 12.3 : 13.35;
const carte = new maplibregl.Map({ container: 'carte', style: style(), center: V().c, zoom: DEPART(), pitch: 38, bearing: -14, minZoom: 11.2, maxZoom: 17, maxPitch: 60, attributionControl: false, fadeDuration: 150 });
carte.setPadding(marges()); carte.on('error', () => {}); carte.touchZoomRotate.disableRotation(); carte.getCanvas().setAttribute('aria-label', 'Carte de la ville');

/* ————— repères : les plus utiles en clair, les autres en points ————— */
let LIEUX = [], bulles = new Map(), dessinT = 0;
function poseCarte() {
  if (!carte.getSource('pts')) return; const S = SUJETS[E.s]; LIEUX = S.lieux(V());
  carte.getSource('pts').setData(fc(S.points(V()).map(p => ({ type: 'Feature', properties: { i: LIEUX.indexOf(p) }, geometry: { type: 'Point', coordinates: [p.lon, p.lat] } }))));
  carte.getSource('rues').setData(fc(E.s === 'rues' ? V().rues.flatMap(r => r.l.map(c => ({ type: 'Feature', properties: { i: LIEUX.indexOf(r) }, geometry: { type: 'LineString', coordinates: c } }))) : []));
  $('#reperes').replaceChildren(); bulles.clear(); dessine();
}
function dessine() {
  dessinT = 0; const S = SUJETS[E.s], prises = [], m = marges(), garde = new Set(), rang = E.o ? [E.o, ...LIEUX.filter(x => x !== E.o)] : LIEUX;
  for (const p of rang) {
    if (prises.length > 26) break; const t = S.repere(p); if (!t) continue; const q = carte.project([p.lon, p.lat]), l = t.length * 8.2 + 26, r = [q.x - l / 2, q.y - 44, q.x + l / 2, q.y - 10];
    if (r[0] < m.left + 4 || r[2] > innerWidth - 8 || r[1] < 8 || r[3] > innerHeight - m.bottom - 8 || (r[1] < 84 && r[2] > innerWidth - (etroit.matches ? 190 : 450)) || prises.some(o => r[0] < o[2] + 6 && r[2] > o[0] - 6 && r[1] < o[3] + 6 && r[3] > o[1] - 6)) continue;
    prises.push(r); garde.add(p); let b = bulles.get(p);
    if (!b) { b = document.createElement('button'); b.textContent = t; b.setAttribute('aria-label', `${S.ligne(p)[0]}, ${t}`); b.onclick = () => ouvre(p); b.onmouseenter = () => survol(p, true); b.onmouseleave = () => survol(p, false); bulles.set(p, b); $('#reperes').append(b); }
    b.className = `b ${S.ton?.(p, LIEUX.indexOf(p)) ?? ''} ${p === E.o ? 'on' : ''}`; b.style.transform = `translate(${q.x.toFixed(1)}px,${(q.y - 44).toFixed(1)}px) translateX(-50%)`;
  }
  for (const [p, b] of bulles) if (!garde.has(p)) { b.remove(); bulles.delete(p); }
}
const bientot = () => dessinT ||= requestAnimationFrame(dessine); carte.on('move', bientot); carte.on('style.load', poseCarte);
for (const c of ['pts', 'rues-f']) { carte.on('click', c, e => { const p = LIEUX[e.features[0].properties.i]; p && ouvre(p); }); carte.on('mousemove', c, e => { carte.getCanvas().style.cursor = LIEUX[e.features[0].properties.i] ? 'pointer' : ''; }); carte.on('mouseleave', c, () => { carte.getCanvas().style.cursor = ''; }); }
/** La maquette n'embarque les immeubles qu'au centre : ailleurs, on s'approche un peu moins. */
const tuile14 = p => { const k = 2 ** 14, r = p.lat * Math.PI / 180; return [-.4, .4].every(d => TUILES[`14/${Math.floor((p.lon + 180) / 360 * k + d)}/${Math.floor((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * k + d)}`]); };
const survol = (p, on) => { bulles.get(p)?.classList.toggle('vu', on); $(`.li[data-i="${LIEUX.indexOf(p)}"]`)?.classList.toggle('vu', on); };

/* ————— panneau ————— */
const page = n => { for (const p of document.querySelectorAll('.page')) p.classList.toggle('la', p.dataset.p === n); taille(); }, taille = () => { const c = $('.page.la .corps'), plein = innerHeight - 48; $('#pan').style.height = etroit.matches ? '' : `${c ? Math.min(plein, c.offsetTop + [...c.children].at(-1).offsetTop + [...c.children].at(-1).offsetHeight - c.offsetTop + 28) : plein}px`; }, reponse = ([a, b, c]) => `<div class="rep"><strong>${h(a)}${b ? `<small>${h(b)}</small>` : ''}</strong>${c ? `<p>${h(c)}</p>` : ''}</div>`;
const haut = (t, x = 'Fermer') => `<div class="haut"><h2>${h(t)}</h2><button class="rond" data-x aria-label="${x}">${ic('close')}</button></div>`;
function ville() {
  const S = SUJETS[E.s], l = S.lieux(V()), z = $('[data-p=ville]');
  z.innerHTML = `<button class="ville" data-choix aria-label="Changer de ville, ${h(V().nom)}"><img src="${LOGO}" alt=""><span><h1>${h(V().nom)}</h1><p>${h(V().dep)}</p></span>${ic('keyboard_arrow_down')}</button>
    <div class="sujets">${Object.entries(SUJETS).map(([k, s]) => `<button data-s="${k}" aria-pressed="${k === E.s}">${ic(s.icone)}${s.nom}</button>`).join('')}</div>${reponse(S.rep(V()))}
    ${E.s === 'carburant' ? `<div class="puces">${Object.entries(CARB).map(([k, n]) => `<button data-f="${k}" aria-pressed="${k === E.f}">${n}</button>`).join('')}</div>` : ''}
    <div class="liste">${l.slice(0, 60).map((p, i) => { const [a, b, c, d, t] = S.ligne(p); return `<button class="li" data-i="${i}"><span><b>${h(a)}</b><i>${h(b)}</i></span>${c ? `<span class="v ${t ?? ''}">${h(c)}${d ? `<i>${h(d)}</i>` : ''}</span>` : ''}</button>`; }).join('')}</div>`;
}
function ouvre(p) {
  E.o = p; const S = SUJETS[E.s], f = S.fiche(p); $('[data-p=lieu]').innerHTML = `${haut(S.ligne(p)[0], 'Retour à la liste')}<div class="corps">${reponse(f.rep)}<dl>${f.infos.filter(x => x[1]).map(([a, b]) => `<div><dt>${h(a)}</dt><dd>${h(b)}</dd></div>`).join('')}</dl>${f.lien ? `<a class="bt" href="${h(f.lien[1])}" target="_blank" rel="noopener">${h(f.lien[0])}</a>` : ''}</div>`;
  page('lieu'); carte.easeTo({ center: [p.lon, p.lat], zoom: tuile14(p) ? Math.max(carte.getZoom(), 14.9) : 13.9, padding: marges(), duration: calme.matches ? 0 : 900 }); bientot();
}
const revient = () => { E.o = null; page('ville'); carte.easeTo({ center: V().c, zoom: DEPART(), padding: marges(), duration: calme.matches ? 0 : 800 }); bientot(); };
function choix() {
  $('[data-p=choix]').innerHTML = `${haut('Choisir une ville')}<label class="champ">${ic('search')}<input placeholder="Nom de la ville" aria-label="Nom de la ville" autocomplete="off"></label><div class="liste" style="border:0"></div>`;
  const i = $('[data-p=choix] input'), n = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(), l = $('[data-p=choix] .liste');
  (i.oninput = () => { const r = ['reims', 'lyon', 'strasbourg'].filter(k => n(DATA[k].nom).startsWith(n(i.value.trim()))); l.innerHTML = r.map(k => `<button class="li" data-v="${k}"><span><b>${DATA[k].nom}</b><i>${DATA[k].dep}</i></span></button>`).join('') || '<p style="padding:12px;color:var(--t2)">La maquette contient Reims, Lyon et Strasbourg.</p>'; })(); page('choix'); setTimeout(() => i.focus({ preventScroll: true }), 60);
}
const ADRESSE = 'https://zelo.skadetweaks.com/v1';
function donnees() {
  $('[data-p=donnees]').innerHTML = `${haut('Utiliser ces données')}<div class="corps"><p style="color:var(--t2);margin-top:14px">Les mêmes données que sur la carte, partout en France, sans compte ni clé.</p><div class="api"><span>${ADRESSE}</span><button class="rond" data-copie aria-label="Copier l’adresse">${ic('content_copy')}</button></div>
    <dl><div><dt>Parkings</dt><dd>/parkings</dd></div><div><dt>Bornes de recharge</dt><dd>/charge-stations</dd></div><div><dt>Prix du carburant</dt><dd>/fuel-stations</dd></div><div><dt>Rues fermées</dt><dd>/closures</dd></div></dl><a class="bt" href="https://github.com/cytrafps/zelo#api" target="_blank" rel="noopener">Lire la documentation</a></div>`; page('donnees');
}
function change(v) { E.v = v; E.o = null; $('#fondu').classList.add('on'); setTimeout(() => { ville(); page('ville'); carte.jumpTo({ center: V().c, zoom: DEPART(), padding: marges() }); poseCarte(); carte.once('idle', () => $('#fondu').classList.remove('on')); setTimeout(() => $('#fondu').classList.remove('on'), 900); }, calme.matches ? 0 : 240); }
$('#pan').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if ('choix' in d) choix(); else if (d.s) { E.s = d.s; ville(); poseCarte(); $(`[data-s=${d.s}]`).focus(); } else if (d.f) { E.f = d.f; ville(); poseCarte(); $(`[data-f=${d.f}]`).focus(); } else if (d.i) ouvre(LIEUX[d.i]); else if (d.v) change(d.v); else if ('x' in d) revient();
  else if ('copie' in d) navigator.clipboard?.writeText(ADRESSE).then(() => { b.innerHTML = ic('check'); setTimeout(() => b.innerHTML = ic('content_copy'), 1400); }, () => {});
});
for (const [t, on] of [['mouseover', true], ['mouseout', false]]) $('#pan').addEventListener(t, e => { const b = e.target.closest('.li[data-i]'); b && survol(LIEUX[b.dataset.i], on); });
addEventListener('keydown', e => { if (e.key === 'Escape' && !$('[data-p=ville]').classList.contains('la')) revient(); });
/** Le tableau du sujet affiché, prêt pour un tableur français. */
/** Dans la visionneuse de Claude, une page ne peut pas enregistrer un fichier elle-même : elle le confie à la visionneuse. */
let enregistreur = null; window.claude?.use?.('downloads').then(d => enregistreur = d);
$('#csv').onclick = () => {
  const c = { parking: ['nom,latitude,longitude,places,hauteur,tarif_1h', p => [p.n, p.lat, p.lon, p.places, p.h, heure(p) && heure(p) / 100]], recharge: ['nom,operateur,latitude,longitude,puissance_kw,prises,libres', b => [b.n, b.op, b.lat, b.lon, b.kw, b.total, b.connus ? b.libres : null]], carburant: ['adresse,ville,latitude,longitude,gazole,e10,sp98,e85', s => [s.n, s.ville, s.lat, s.lon, ...Object.keys(CARB).map(f => s.prix[f]?.[0])]], rues: ['rue,depuis,jusqu_au,fermee_maintenant,arrete', r => [r.n, r.de, r.a, r.ferme ? 'oui' : 'non', r.url]] }[E.s];
  const l = [c[0].split(','), ...(E.s === 'parking' ? V().parking : LIEUX).map(c[1])].map(x => x.map(v => typeof v === 'number' ? String(v).replace('.', ',') : `"${String(v ?? '').replace(/"/g, '""')}"`).join(';')).join('\r\n'), nom = `zelo-${E.v}-${E.s}.csv`;
  if (enregistreur) return void enregistreur.save({ filename: nom, data: '\ufeff' + l }).catch(() => {});
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + l], { type: 'text/csv' })); a.download = nom; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
};
$('#csv').innerHTML = `${ic('download')}Télécharger`; $('#api').innerHTML = `${ic('code')}Utiliser ces données`; $('#api').onclick = donnees;
const lumiere = () => { document.documentElement.classList.toggle('nuit', E.nuit); $('#jn').innerHTML = ic(E.nuit ? 'light_mode' : 'dark_mode'); }; $('#jn').onclick = () => { E.nuit = !E.nuit; lumiere(); carte.setStyle(style(), { diff: false }); };
{ const [p, m] = document.querySelectorAll('#zoom button'); p.innerHTML = ic('add'); m.innerHTML = ic('remove'); p.onclick = () => carte.zoomIn(); m.onclick = () => carte.zoomOut(); }
addEventListener('resize', () => { carte.setPadding(marges()); taille(); bientot(); }); lumiere(); ville(); page('ville'); window.Z = { E, carte, ouvre, change };
