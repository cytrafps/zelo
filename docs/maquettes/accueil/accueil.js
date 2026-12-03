{
// Accueil Zelo V2 : la vraie scène de Reims (IGN), rendue comme MapLibre pourra la rendre.
// Fidélité : bâtiments en volumes extrudés (fill-extrusion), chaussée en calque de lignes, arbres en disques,
// pas d'ombres portées ; la voiture du conducteur = images Blender sous 36 angles dans l'app (ici le même modèle).
const D = JSON.parse(document.getElementById('scene').textContent);
const V3 = THREE.Vector3, C = h => new THREE.Color(h);
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const tel = document.getElementById('tel'), canvas = document.getElementById('c'), tagsEl = document.getElementById('tags');

// ——— Moments : la même scène, éclairée autrement. Chaussée plus foncée que les îlots.
const PAL = {
  jour:       { zenith: '#bcd3ec', ciel: '#eef1f2', ilot: '#efebe3', route: '#adb1b8', toit: '#fefcf8', mur: '#ddd4c6', cath: '#e9dcc4', arbre: '#d3e0cc', trait: '#ffffff', hemiH: '#ffffff', hemiB: '#cfd2d6', hemi: 1.0, soleil: '#ffffff', sI: 1.5, sH: 1.0, sA: .9, env: .5, caisse: '#f4f4f2', marq: '#ffffff', contour: 0, phares: 0, ombre: .38, heure: '7:40' },
  crepuscule: { zenith: '#8fa7cc', ciel: '#f6cfa3', ilot: '#f3e7da', route: '#b9a998', toit: '#f9efe3', mur: '#ddc9b3', cath: '#f0cf9e', arbre: '#cdd1b7', trait: '#fbf2e8', hemiH: '#ffe8d2', hemiB: '#a99686', hemi: .75, soleil: '#ffb877', sI: 1.7, sH: .3, sA: 2.4, env: .4, caisse: '#f1efec', marq: '#fbf3ea', contour: 0, phares: .35, ombre: .32, heure: '17:52' },
  nuit:       { zenith: '#04060a', ciel: '#1a2130', ilot: '#1b1f25', route: '#33383f', toit: '#2c3139', mur: '#20242b', cath: '#a88d66', arbre: '#1f2924', trait: '#565c66', hemiH: '#8597bb', hemiB: '#0b0c0f', hemi: .7, soleil: '#a9bbe6', sI: .35, sH: 1.2, sA: 2.0, env: .16, caisse: '#2a2c31', marq: '#8d949e', contour: 1, phares: 1, ombre: .5, heure: '22:15' }
};

// ——— Rendu (sans ombres portées : MapLibre ne sait pas en faire)
const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
r.setPixelRatio(Math.min(devicePixelRatio, 2));
r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05;
const scene = new THREE.Scene();
scene.environment = new THREE.PMREMGenerator(r).fromScene(new THREE.RoomEnvironment(), .04).texture;
scene.fog = new THREE.Fog('#eef1f2', 200, 900);
const hemi = new THREE.HemisphereLight('#fff', '#d0d0d0', 1); scene.add(hemi);
const sun = new THREE.DirectionalLight('#fff', 1.5); scene.add(sun, sun.target);
const cam = new THREE.PerspectiveCamera(36.87, 412 / 917, .5, 3000);  // focale fixe de MapLibre

const M = {
  ilot: new THREE.MeshStandardMaterial({ roughness: 1 }),
  route: new THREE.MeshStandardMaterial({ roughness: 1, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }),
  toit: new THREE.MeshStandardMaterial({ roughness: 1 }),
  mur: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }),
  cath: new THREE.MeshStandardMaterial({ roughness: .95, side: THREE.DoubleSide }),
  arbre: new THREE.MeshStandardMaterial({ roughness: 1, polygonOffset: true, polygonOffsetFactor: -2 }),
  trait: new THREE.MeshBasicMaterial({ transparent: true, opacity: .9, depthWrite: false, side: THREE.DoubleSide }),
  bord: new THREE.MeshBasicMaterial({ transparent: true, opacity: .8, depthWrite: false, side: THREE.DoubleSide }),
  marq: new THREE.MeshBasicMaterial({ transparent: true, opacity: .95, depthWrite: false, side: THREE.DoubleSide })
};

// Bâtiments en volumes extrudés ; ceux de la cathédrale à part (teinte chaude, éclairée la nuit)
function ville() {
  const c = D.cath, dansCath = f => { let x = 0, z = 0; for (let i = 0; i < f.length; i += 2) { x += f[i]; z += f[i + 1]; } x /= f.length / 2; z /= f.length / 2;
    return x > c.x && x < c.x + c.w * c.step && z > c.z && z < c.z + c.h * c.step; };
  const G = { b: [[], [], []] };
  for (const [h, rel, flat] of D.bats) {
    if (rel && dansCath(flat)) continue;               // remplacé par le monument
    const [rp, wp, wc] = G.b;
    const pts = []; for (let i = 0; i < flat.length; i += 2) pts.push(new THREE.Vector2(flat[i], flat[i + 1]));
    for (const t of THREE.ShapeUtils.triangulateShape(pts, [])) { let [a, b, q] = t.map(i => pts[i]);
      if ((b.y - a.y) * (q.x - a.x) - (b.x - a.x) * (q.y - a.y) < 0) [b, q] = [q, b]; for (const p of [a, b, q]) rp.push(p.x, h, p.y); }
    for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length];
      wp.push(p.x, 0, p.y, q.x, 0, q.y, q.x, h, q.y, p.x, 0, p.y, q.x, h, q.y, p.x, h, p.y);
      for (const t of [0, 0, 1, 0, 1, 1]) { const k = t ? 1 : .82; wc.push(k, k, k); } }   // dégradé vertical, comme fill-extrusion-vertical-gradient
  }
  const geo = (p, col) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); if (col) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); return g; };
  return [new THREE.Mesh(geo(G.b[0]), M.toit), new THREE.Mesh(geo(G.b[1], G.b[2]), M.mur)];
}
function bande(pairs, w, y) { const p = [];
  for (let i = 0; i < pairs.length; i += 4) { const [x1, z1, x2, z2] = pairs.slice(i, i + 4), l = Math.hypot(x2 - x1, z2 - z1) || 1, nx = -(z2 - z1) / l * w / 2, nz = (x2 - x1) / l * w / 2;
    p.push(x1 + nx, y, z1 + nz, x1 - nx, y, z1 - nz, x2 + nx, y, z2 + nz, x1 - nx, y, z1 - nz, x2 - nx, y, z2 - nz, x2 + nx, y, z2 + nz); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); return g; }
function traits() { // marquages et bordures : calques de lignes
  const seg = []; for (const c of D.curbs) for (let i = 0; i < c.length; i += 2) { const j = (i + 2) % c.length; seg.push(c[i], c[i + 1], c[j], c[j + 1]); }
  return [new THREE.Mesh(bande(D.dash, .15, .04), M.trait), new THREE.Mesh(bande(seg, .25, .035), M.bord)];
}
// Monuments : quelques lieux remarquables ont un modèle détaillé et un nom toujours affiché.
// Reims : la cathédrale (LiDAR HD de l'IGN). Même structure pour la tour Eiffel ou la basilique Saint-Remi.
// Dans l'app : images Blender du modèle sous 36 angles, jour et nuit (comme la voiture), puis Filament (ADR 0015).
function cathedrale() {
  const c = D.cath, raw = atob(c.dm), hv = new Uint16Array(raw.length / 2);
  for (let i = 0; i < hv.length; i++) hv[i] = raw.charCodeAt(2 * i) | raw.charCodeAt(2 * i + 1) << 8;
  const P = (i, j) => new V3(c.x + (i + .5) * c.step, hv[j * c.w + i] / 10, c.z + (j + .5) * c.step), pos = [], ab = new V3(), ac = new V3(), n = new V3();
  for (let j = 0; j < c.h - 1; j++) for (let i = 0; i < c.w - 1; i++) { const q = [P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)];
    if (q.every(p => p.y < .5)) continue;
    for (let [a, b, d] of [[q[0], q[3], q[2]], [q[0], q[2], q[1]]]) { n.crossVectors(ab.subVectors(b, a), ac.subVectors(d, a)); if (n.y < 0) [b, d] = [d, b]; for (const p of [a, b, d]) pos.push(p.x, p.y, p.z); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
  return new THREE.Mesh(g, M.cath);
}
function arbres() { // disques au sol (calque de cercles)
  const t = D.trees, n = t.length / 4, m = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2), M.arbre, n), o = new THREE.Object3D();
  for (let i = 0; i < n; i++) { const [x, z, , rr] = t.slice(i * 4, i * 4 + 4); o.position.set(x, .05, z); o.scale.setScalar(rr * .75); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }
  return m;
}
// Masque de chaussée tiré du fond IGN : les rues (claires) deviennent la couche « route »
function masqueRoutes(img) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 1024; const x = cv.getContext('2d');
  x.drawImage(img, 0, 0, 1024, 1024); const d = x.getImageData(0, 0, 1024, 1024), p = d.data;
  for (let i = 0; i < p.length; i += 4) { const l = p[i] / 255, t = Math.min(1, Math.max(0, (l - .86) / .07)); p[i] = p[i + 1] = p[i + 2] = t * 255; p[i + 3] = 255; }
  x.putImageData(d, 0, 0); const tex = new THREE.CanvasTexture(cv); tex.anisotropy = 8; return tex;
}
const degrade = (w, h, f) => { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; f(cv.getContext('2d'), w, h); return new THREE.CanvasTexture(cv); };

// ——— Voiture du conducteur
const gltf = new THREE.GLTFLoader().setMeshoptDecoder(THREE.MeshoptDecoder);
const charger = s => THREE.MeshoptDecoder.ready.then(() => new Promise((ok, ko) => gltf.parse(Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer, '', g => ok(g.scene), ko)));
const ROLE = n => /Paint|^Body$/.test(n) ? 'body' : /Glass|Mirror/.test(n) ? 'glass' : /Rim/.test(n) ? 'rim' : /Tire/.test(n) ? 'tyre' : /Headlight|^Light$/.test(n) ? 'head' : /Brakelight/.test(n) ? 'tail' : /Signal/.test(n) ? 'signal' : 'trim';
const std = (color, roughness = .5, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
const EGO = { body: new THREE.MeshPhysicalMaterial({ color: '#f4f4f2', roughness: .2, clearcoat: 1, clearcoatRoughness: .06 }),
  glass: new THREE.MeshPhysicalMaterial({ color: '#0d0e10', roughness: .04, clearcoat: 1 }), rim: std('#2a2b2d', .35, .6), tyre: std('#191919', .9),
  head: new THREE.MeshBasicMaterial({ color: '#ffffff' }), tail: new THREE.MeshBasicMaterial({ color: '#e0241b' }), signal: new THREE.MeshBasicMaterial({ color: '#f0a020' }), trim: std('#151517', .45) };
const CONTOUR = new THREE.MeshBasicMaterial({ color: '#dfe3ea', side: THREE.BackSide, transparent: true, opacity: 0 });

const axe = []; for (let i = 0; i < D.route.length; i += 2) { const x = D.route[i], z = D.route[i + 1]; if (x > D.bounds[0] + 40) axe.push(new V3(x, 0, z)); }
const AXE = new THREE.CatmullRomCurve3(axe), AL = AXE.getLength();
const sur = (u, off) => { const p = AXE.getPointAt(u), t = AXE.getTangentAt(u); return { p: p.add(new V3(-t.z, 0, t.x).multiplyScalar(off)), yaw: Math.atan2(t.x, t.z), t }; };
const U0 = .42, place = sur(U0, 3.4), devant = place.t.clone();
const ego = new THREE.Group(); ego.position.copy(place.p); ego.rotation.y = place.yaw; scene.add(ego);

// Ombre de contact et halo des phares : des images posées au sol, faisables dans MapLibre
const ombre = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 5.6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, color: '#000',
  alphaMap: degrade(64, 128, (x, w, h) => { const g = x.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, h / 2); g.addColorStop(0, '#fff'); g.addColorStop(.55, '#999'); g.addColorStop(1, '#000'); x.fillStyle = g; x.fillRect(0, 0, w, h); }) }));
ombre.position.y = .03; ego.add(ombre);
const halo = new THREE.Mesh(new THREE.PlaneGeometry(7, 18).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: '#fff1d6', opacity: 0,
  map: degrade(64, 128, (x, w, h) => { const g = x.createRadialGradient(w / 2, h, 2, w / 2, h, h); g.addColorStop(0, '#ffffffcc'); g.addColorStop(1, '#00000000'); x.fillStyle = g; x.beginPath(); x.moveTo(w * .35, h); x.lineTo(0, 0); x.lineTo(w, 0); x.lineTo(w * .65, h); x.fill(); }) }));
halo.position.set(0, .05, 11); ego.add(halo);

// Trajet du départ : ruban fin qui sort de la place, puis suit la voie
const voie = []; for (let s = U0 * AL + 3; s <= AL; s += 2) { const k = Math.min(1, (s - U0 * AL - 3) / 34); voie.push(sur(s / AL, 3.4 + (1.6 - 3.4) * (k * k * (3 - 2 * k))).p); }
const ruban = (() => { const cv = new THREE.CatmullRomCurve3(voie), N = 300, w = .95, pos = [], idx = [];
  for (let i = 0; i <= N; i++) { const t = i / N, p = cv.getPointAt(t), tg = cv.getTangentAt(t), nx = -tg.z, nz = tg.x; pos.push(p.x - nx * w / 2, .08, p.z - nz * w / 2, p.x + nx * w / 2, .08, p.z + nz * w / 2); if (i < N) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: '#3e6ae1', transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide })); m.renderOrder = 2; return m; })();
scene.add(ruban);

// ——— Marquages de la rue : passages piétons, lignes d'arrêt, flèches au sol.
// Les carrefours sont déduits des coupures des tirets IGN le long de l'axe ; dans l'app : OSM
// (highway=crossing, turn:lanes) dessinés en calques de lignes et d'icônes posées à plat.
const CARREFOURS = [];
function marquages(img) {
  const pos = [], quad = (pts) => { const [a, b, c, d] = pts; pos.push(a.x, .06, a.z, b.x, .06, b.z, c.x, .06, c.z, a.x, .06, a.z, c.x, .06, c.z, d.x, .06, d.z); };
  const pt = (s, off) => sur(Math.min(1, Math.max(0, s / AL)), off).p;
  // rues transversales : la chaussée du fond IGN apparaît à 13 m de part et d'autre de l'axe
  // shortcut: seuil de luminosité (0,9) propre au fond IGN de cette zone ; ailleurs il peut ne trouver aucun carrefour.
  // Dans l'app, les carrefours viennent d'OSM.
  const cv = document.createElement('canvas'), [W, N, E, S2] = D.bounds; cv.width = img.width; cv.height = img.height;
  const cx = cv.getContext('2d'); cx.drawImage(img, 0, 0); const px = cx.getImageData(0, 0, cv.width, cv.height).data;
  const route = (x, z) => { const c = Math.round((x - W) / (E - W) * (cv.width - 1)), r = Math.round((z - N) / (S2 - N) * (cv.height - 1));
    return px[(Math.min(cv.height - 1, Math.max(0, r)) * cv.width + Math.min(cv.width - 1, Math.max(0, c))) * 4] / 255 > .9; };
  const carrefours = []; let deb = -1;
  for (let s = 0; s <= AL; s++) { const g = route(...pt(s, 13).toArray().filter((_, i) => i !== 1)) || route(...pt(s, -13).toArray().filter((_, i) => i !== 1));
    if (g && deb < 0) deb = s; if ((!g || s >= AL) && deb >= 0) { const c = (deb + s) / 2; if (s - deb >= 3 && c > 15 && c < AL - 15) carrefours.push([c - 6, c + 6]); deb = -1; } }
  const zebra = (s) => { for (let o = -4.6; o <= 4.6; o += 1.15) quad([pt(s - 1.6, o - .28), pt(s - 1.6, o + .28), pt(s + 1.6, o + .28), pt(s + 1.6, o - .28)]); };
  const ligne = (s, a, b) => quad([pt(s - .2, a), pt(s - .2, b), pt(s + .2, b), pt(s + .2, a)]);
  const fleche = (s, off, sens, droite) => {   // flèche de 5 m dans la voie, tout droit (et à droite si besoin)
    const P = (l, t) => pt(s + sens * l, off + sens * t);
    quad([P(0, -.15), P(0, .15), P(3.4, .15), P(3.4, -.15)]);
    pos.push(...[P(3.2, -.55), P(5, 0), P(3.2, .55)].flatMap(v => [v.x, .06, v.z]));
    if (droite) { quad([P(1.6, .1), P(1.6, .35), P(2.6, .9), P(2.6, .65)]); pos.push(...[P(2.3, 1.05), P(3.1, 1.35), P(2.9, .55)].flatMap(v => [v.x, .06, v.z])); }
  };
  for (const [a, b] of carrefours) {
    zebra(a - 3); zebra(b + 3);
    ligne(a - 5.6, .1, 4.8); ligne(b + 5.6, -4.8, -.1);
    fleche(a - 17, 1.6, 1, true); fleche(b + 17, -1.6, -1, false);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  CARREFOURS.push(...carrefours.map(([a, b]) => (a + b) / 2));
  return new THREE.Mesh(g, M.marq);
}


// ——— Repères : chacun dit ce qu'il est
const cathC = new V3(D.cath.x + D.cath.w * D.cath.step / 2, 0, D.cath.z + D.cath.h * D.cath.step / 2);
const moiPos = place.p.clone().lerp(new V3(-122, 0, 34), .45);
const PIN = { carb: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.6" stroke-linejoin="round"><path d="M4 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M3 21h12M4 10h10M14 9h2a2 2 0 0 1 2 2v5a1.5 1.5 0 0 0 3 0V8l-3-3"/></svg>',
  ev: '<svg width="14" height="14" viewBox="0 0 24 24" fill="#fff"><path d="M13 2 4 14h7l-1 8 9-12h-7z"/></svg>',
  auto: '<svg width="15" height="15" viewBox="0 0 24 24" fill="#fff"><path d="M5 11 6.6 6.5A2 2 0 0 1 8.5 5h7a2 2 0 0 1 1.9 1.5L19 11a2 2 0 0 1 2 2v4a1 1 0 0 1-1 1h-1a2 2 0 0 1-4 0H9a2 2 0 0 1-4 0H4a1 1 0 0 1-1-1v-4a2 2 0 0 1 2-2z"/></svg>' };
const TOUS = ['accueil', 'parking', 'premier', 'horsligne'], ENERGIE = ['accueil', 'premier', 'horsligne'];
const REP = [
  { k: 'carb', html: `<i style="background:var(--fuel)">${PIN.carb}</i>SP95 · 1,79 €<small class="off"> · il y a 2 h</small>`, at: sur(U0 + .12, -5).p, h: 9, etats: ENERGIE, energie: 'essence' },
  { k: 'carb2', html: `<i style="background:var(--fuel)">${PIN.carb}</i>SP95 · 1,84 €<small class="off"> · il y a 2 h</small>`, at: sur(U0 + .24, 10).p, h: 9, etats: ['accueil', 'premier', 'horsligne'], energie: 'essence' },
  { k: 'ev', html: `<i style="background:var(--ev)">${PIN.ev}</i>2 bornes libres<small class="off"> · il y a 2 h</small>`, at: sur(U0 + .12, -5).p, h: 9, etats: ENERGIE, energie: 'electrique' },
  { k: 'ev2', html: `<i style="background:var(--ev)">${PIN.ev}</i>1 borne libre<small class="off"> · il y a 2 h</small>`, at: sur(U0 + .24, 10).p, h: 9, etats: ['accueil', 'premier', 'horsligne'], energie: 'electrique' },
  { k: 'p1', html: '<i style="background:var(--park)">P</i>Erlon · 34 libres', at: sur(U0 + .12, -5).p, h: 9, etats: ['parking'] },
  { k: 'p2', html: '<i style="background:var(--park)">P</i>Rue · 6 places', at: sur(U0 + .24, 10).p, h: 9, etats: ['parking'] },
  { k: 'rue', cls: 'lab', html: 'Rue Libergier', at: sur(U0 + .07, -1.2).p.setY(.3), etats: [...TOUS, 'voiture', 'loin'] },
  { k: 'cath', cls: 'mon', html: '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M7 21V9l2-5 2 5v3h2V9l2-5 2 5v12h-5v-4a1 1 0 0 0-2 0v4z"/></svg>Cathédrale Notre-Dame', at: cathC.clone().setY(72), bord: true, etats: [...TOUS, 'voiture', 'loin'] },
  { k: 'cathG', cls: 'mon', html: '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M7 21V9l2-5 2 5v3h2V9l2-5 2 5v12h-5v-4a1 1 0 0 0-2 0v4z"/></svg>Cathédrale Notre-Dame', at: cathC.clone().setY(8), etats: ['gps'] },
  { k: 'auto', html: `<i style="background:#1c1b19">${PIN.auto}</i>Ta voiture`, at: place.p.clone().setY(3), etats: ['loin'] },
  { k: 'moi', cls: 'moi', html: '', at: moiPos, etats: ['loin'], aria: 'Ta position' }
];
tagsEl.innerHTML = REP.map(t => (t.h ? `<div class="pied" data-p="${t.k}"></div>` : '') + `<div class="${t.cls || 'tag'}" data-r="${t.k}"${t.aria ? ` aria-label="${t.aria}"` : ''}>${t.html}</div>`).join('');
REP.forEach(t => { t.el = tagsEl.querySelector(`[data-r="${t.k}"]`); t.pied = tagsEl.querySelector(`[data-p="${t.k}"]`); });

// ——— Cadrages : caméra basse, l'horizon et la cathédrale au fond
function cadrage(etat) {
  const p = place.p;
  if (etat === 'voiture') return { cible: p.clone().addScaledVector(devant, 7), dist: 50, tangage: 30, lacet: place.yaw + Math.PI, haut: .55 };
  if (etat === 'gps') return { cible: cathC.clone().lerp(p, .45), dist: 520, tangage: 40, lacet: place.yaw + Math.PI + .2, haut: .42 };
  if (etat === 'loin') return { cible: p.clone().lerp(moiPos, .5), dist: 215, tangage: 50, lacet: place.yaw + Math.PI + .12, haut: .34 };
  return { cible: p.clone(), dist: 60, tangage: 30, lacet: place.yaw + Math.PI + .1, haut: .56 };
}

// scénario : jeudi 3 décembre à Reims ; lever du soleil 8:20, coucher 16:49 (calcul NOAA). La lumière suit l'heure.
const QUAND = { matin: { lum: 'nuit', heure: '7:40' }, midi: { lum: 'jour', heure: '12:40' }, fin: { lum: 'crepuscule', heure: '16:40' }, soir: { lum: 'nuit', heure: '22:15' } };
const S = { quand: 'matin', moment: 'nuit', etat: 'accueil', os: 'android', energie: 'essence', texte: 'normal' };
let cur = null, from = null, to = null, t0 = 0, dur = 1, palCur = { ...PAL.nuit }, palFrom = null, palT0 = 0, dirty = true;

function appliquerPal(p) {
  scene.fog.color.set(p.ciel); tel.style.setProperty('--zen', p.zenith); tel.style.setProperty('--hor', p.ciel);
  for (const k of ['ilot', 'route', 'toit', 'mur', 'cath', 'arbre', 'trait']) M[k].color.set(p[k]); M.bord.color.set(p.trait); M.marq.color.set(p.marq);
  hemi.color.set(p.hemiH); hemi.groundColor.set(p.hemiB); hemi.intensity = p.hemi;
  sun.color.set(p.soleil); sun.intensity = p.sI; scene.environmentIntensity = p.env;
  EGO.body.color.set(p.caisse); CONTOUR.opacity = p.contour; halo.material.opacity = p.phares * .55; ombre.material.opacity = p.ombre;
  M.cath.emissive.set(C('#000').lerp(C('#4a3720'), p.contour));
  const c = place.p, d = 160; sun.position.set(c.x + Math.cos(p.sA) * d * Math.cos(p.sH), Math.sin(p.sH) * d + 10, c.z + Math.sin(p.sA) * d * Math.cos(p.sH)); sun.target.position.copy(c);
  tel.style.setProperty('--sky', p.ciel);
}
const mix = (a, b, k) => { const o = {};
  for (const key in b) o[key] = typeof b[key] === 'number' ? a[key] + (b[key] - a[key]) * k : key === 'heure' ? b[key] : '#' + C(a[key]).lerp(C(b[key]), k).getHexString();
  return o; };
function poser(v) {
  const ph = THREE.MathUtils.degToRad(v.tangage);
  cam.position.set(v.cible.x + Math.sin(v.lacet) * Math.cos(ph) * v.dist, v.cible.y + Math.sin(ph) * v.dist, v.cible.z + Math.cos(v.lacet) * Math.cos(ph) * v.dist);
  cam.lookAt(v.cible);
  const W = r.domElement.width, H = r.domElement.height; cam.setViewOffset(W, H, 0, (.5 - v.haut) * H, W, H);
}
const lerpV = (a, b, k) => ({ cible: a.cible.clone().lerp(b.cible, k), dist: a.dist + (b.dist - a.dist) * k, tangage: a.tangage + (b.tangage - a.tangage) * k,
  lacet: a.lacet + (((b.lacet - a.lacet + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * k, haut: a.haut + (b.haut - a.haut) * k });
const ease = x => 1 - Math.pow(1 - x, 3);
function aller(etat, intro) {
  const cible = cadrage(etat);
  from = intro ? { ...cible, cible: cible.cible.clone(), dist: cible.dist * 5, tangage: 70 } : (cur || cible);
  to = cible; t0 = performance.now(); dur = reduce ? 1 : intro ? 1100 : 800; dirty = true;
}
let taille = [412, 917];
function dimension() {
  const w = S.os === 'ios' ? 402 : 412, h = S.os === 'ios' ? 874 : 917; taille = [w, h];
  r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); dirty = true;
}
function rendre(now) {
  let anim = false;
  if (from) { const k = Math.min(1, (now - t0) / dur); cur = lerpV(from, to, ease(k)); if (k >= 1) from = null; else anim = true; }
  if (palFrom) { const k = Math.min(1, (now - palT0) / (reduce ? 1 : 700)); palCur = mix(palFrom, PAL[S.moment], ease(k)); appliquerPal(palCur); if (k >= 1) palFrom = null; else anim = true; }
  const rub = ruban.material, op = S.etat === 'voiture' ? .95 : 0;
  if (Math.abs(rub.opacity - op) > .01) { rub.opacity += (op - rub.opacity) * .18; anim = true; } else rub.opacity = op;
  if (anim || dirty) {
    poser(cur); scene.fog.near = cur.dist * 4; scene.fog.far = Math.max(900, cur.dist * 9); r.render(scene, cam); dirty = false;
    const [W, H] = taille, q = new V3();
    ego.visible = S.etat !== 'gps';
    for (const t of REP) {
      q.copy(t.at); if (t.h) q.y = t.h; q.project(cam);
      let vis = t.etats.includes(S.etat) && (!t.energie || t.energie === S.energie) && q.z < 1 && Math.abs(q.x) < .72 && q.y > -.42 && q.y < (t.k === 'cath' ? (S.etat === 'gps' ? .9 : .86) : .8);
      if (t.bord && S.etat !== 'gps' && t.etats.includes(S.etat) && q.z < 1 && Math.abs(q.x) < 1.3 && q.y >= .86) {   // devant, mais au-delà du cadre
        const d = Math.round((S.etat === 'loin' ? moiPos : place.p).distanceTo(cathC) / 10) * 10;
        t.el.dataset.loin = `↑ ${d} m`; q.x = Math.max(-.2, Math.min(.2, q.x)); q.y = .7; vis = true;
      } else if (t.bord) delete t.el.dataset.loin;
      const X = (q.x + 1) / 2 * W, Y = (1 - q.y) / 2 * H;
      t.el.style.left = X.toFixed(1) + 'px'; t.el.style.top = Y.toFixed(1) + 'px'; t.el.style.opacity = vis ? 1 : 0; t.el.setAttribute('aria-hidden', !vis);
      if (t.pied) { const g = t.at.clone().project(cam), Yg = (1 - g.y) / 2 * H;
        Object.assign(t.pied.style, { left: X.toFixed(1) + 'px', top: Y.toFixed(1) + 'px', height: Math.max(0, Yg - Y).toFixed(1) + 'px', opacity: vis ? 1 : 0 }); }
    }
  }
  requestAnimationFrame(rendre);
}

// ——— Interface
const WHY = {
  accueil: ['Une seule action principale', 'La destination probable est en haut, avec un seul bouton : « Partir ». La recherche passe en dessous, plus discrète, et le même verbe sert partout.',
            'Ta voiture ressort, le reste se tait', 'Chaussée plus foncée que les trottoirs, bâtiments clairs, plus de voitures garées inventées : à l\'arrêt, la caméra ne voit rien, donc l\'app n\'affiche rien.',
            'La cathédrale toujours signalée', 'Hors du cadre, elle est épinglée en haut avec sa distance ; en dézoomant, elle apparaît en 3D.',
            'Des repères qui se lisent seuls', 'Chaque prix dit son carburant (« SP95 · 1,79 € »). Son âge ne s\'affiche qu\'après 15 minutes, comme dans la recherche ; hors ligne, « il y a 2 h ». En voiture électrique, les bornes libres remplacent les prix.',
            'La rue dessinée', 'Passages piétons, lignes d\'arrêt et flèches au sol avant chaque carrefour, et le nom des rues qui croisent (Rue Clovis, Rue Chabaud, d\'après OpenStreetMap).',
            'Quand partir, pas seulement où', 'Le matin, Zelo lit ton agenda sur le téléphone (avec ta permission) : « Alternance ADM · 8:15 », donc « Partir à 7:52 ». Rien n\'est envoyé au serveur.',
            'Des données fraîches et datées', 'Chaque prix affiche son âge (« 8 min »). C\'est ce que Waze ne fait pas.',
            'Réglages à côté de la recherche', 'Sans compte, pas d\'avatar : un bouton rond ouvre la vie privée et l\'accessibilité, au même endroit sur tous les écrans d\'accueil.'],
  voiture: ['Montée en voiture', 'Le téléphone vient de se connecter au Bluetooth de la Polo (détecté par zelo-auto). L\'accueil passe en mode départ, sans rien toucher.',
            'Le trajet sort de ta place', 'Ruban bleu fin qui part de l\'avant de la voiture et rejoint la voie. La voiture reste visible au-dessus du bouton.',
            'Un bouton, au pouce', '« Partir » est le seul gros bouton. Une autre destination reste à un appui.'],
  loin: ['Une ligne, pas un écran', 'Tu es parti à pied : Zelo affiche ta voiture en une ligne avec le temps à pied, et la carte cadre vous deux.',
         'Noté sans rien faire', 'La place est retenue quand le téléphone quitte le Bluetooth de la voiture (use-parking-memory existe déjà).'],
  premier: ['Premier lancement', 'Zelo ne connaît pas encore tes trajets : pas de suggestion inventée. La recherche passe en premier, avec deux raccourcis à créer.',
            'Déjà utile', 'Les prix et bornes autour de toi s\'affichent tout de suite, sans compte.'],
  gps: ['Localisation refusée', 'Pas de voiture ni de position inventées : la carte montre Reims de haut, autour de la cathédrale.',
        'La recherche d\'abord', 'Sans position, Zelo reste utile : recherche, prix, parkings. Une seule ligne propose de réactiver, sans bloquer l\'écran ni répéter la demande.'],
  horsligne: ['Hors ligne, sans rien cacher', 'La carte de la région est enregistrée sur le téléphone. Une pastille le dit, et chaque prix affiche son âge.',
              'Le trajet habituel marche quand même', 'L\'itinéraire vers Bazancourt a été gardé au dernier trajet : « Partir » reste possible, le reste attend le réseau.'],
  parking: ['Plus de menu', 'Les pastilles sont les calques : celle allumée dit ce que montre la carte. Toucher « Parking » remplace les prix par les places libres.',
            'Retour en un appui', 'Toucher la pastille carburant (ou recharge) revient à l\'affichage par défaut, choisi selon ta voiture.']
};
const MOMENT = { jour: 'Le jour, une scène claire où seules ta voiture et les repères ressortent.',
  crepuscule: 'Au crépuscule, la lumière se réchauffe. Elle suit l\'heure réelle : le 3 décembre à Reims, le soleil se lève à 8:20 et se couche à 16:49. À 7:40, il fait donc encore nuit.',
  nuit: 'La nuit, la ville s\'assombrit, la cathédrale reste éclairée, ta voiture passe en teinte sombre avec un contour clair et un halo de phares au sol.' };
const FID = 'Caméra limitée à 60° d\'inclinaison et focale de 37°, comme MapLibre Native. Volumes extrudés et lignes, sans ombres portées. La voiture et la cathédrale seront des images Blender sous 36 angles, jour et nuit.';

const ICO_TRAVAIL = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="3" y="8" width="18" height="12" rx="2.5"/><path d="M9 8V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V8"/></svg>',
  ICO_CINE = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="3" y="9" width="18" height="11" rx="2"/><path d="M3 9 19.5 4.5l.8 2.9L3.8 11.9M8 5.8l1.9 3.2M13 4.4l1.9 3.3"/></svg>',
  ICO_MAISON = '<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M12 3 2 12h3v8h5v-6h4v6h5v-8h3z"/></svg>';
const SUGG = {
  matin: { kick: 'Alternance ADM · 8:15', titre: 'ADM Bazancourt', ligne: 'Partir à 7:52 · arrivée 8:13', off: 'Enregistré · partir à 7:52', bouton: 'Partir · arrivée 8:13', duree: '21 min', ico: 'agenda' },
  midi: { kick: 'Agenda · cinéma 13:30', titre: 'Cinéma Opéraims', ligne: 'Partir à 13:14 · arrivée 13:21', off: 'Enregistré · partir à 13:14', bouton: 'Partir · arrivée 13:21', duree: '6 min', ico: 'cine' },
  fin: { kick: 'Fin de journée', titre: 'Maison', ligne: '12 min · arrivée 16:52', off: 'Enregistré · 12 min', bouton: 'Partir · arrivée 16:52', duree: '12 min', ico: 'maison' },
  soir: { kick: 'Retour', titre: 'Maison', ligne: '12 min · arrivée 22:27', off: 'Enregistré · 12 min', bouton: 'Partir · arrivée 22:27', duree: '12 min', ico: 'maison' } };
function majUI() {
  const g = SUGG[S.quand];
  for (const [id, v] of [['sKick', g.kick], ['sTitre', g.titre], ['sLigne', g.ligne], ['sOff', g.off], ['dKick', g.kick], ['dTitre', g.titre], ['dDuree', g.duree], ['dBouton', g.bouton]]) document.getElementById(id).textContent = v;
  document.getElementById('sIco').innerHTML = g.ico === 'agenda' ? ICO_TRAVAIL : g.ico === 'cine' ? ICO_CINE : ICO_MAISON;
  document.querySelectorAll('.ico-agenda').forEach(e => e.style.display = g.ico === 'agenda' ? '' : 'none');
  document.querySelectorAll('.ico-maison').forEach(e => e.style.display = g.ico === 'maison' ? '' : 'none');
  tel.classList.toggle('horsligne', S.etat === 'horsligne');
  tel.classList.toggle('ios', S.os === 'ios'); tel.classList.toggle('nuit', S.moment === 'nuit'); tel.classList.toggle('ve', S.energie === 'electrique'); tel.classList.toggle('grand', S.texte === 'grand');
  document.getElementById('heure').textContent = QUAND[S.quand].heure;
  document.querySelectorAll('[data-etat]').forEach(e => e.hidden = !e.dataset.etat.split(' ').includes(S.etat));
  document.querySelectorAll('[data-act]').forEach(c => c.setAttribute('aria-pressed', (c.dataset.act === 'parking') === (S.etat === 'parking')));
  const w = WHY[S.etat]; let h = '<h2>Ce qui change</h2>';
  for (let i = 0; i < w.length; i += 2) h += `<p><b>${w[i]}.</b> ${w[i + 1]}</p>`;
  document.getElementById('why').innerHTML = h + `<p><b>${{ matin: 'Le matin, 7:40', midi: 'Le midi, 12:40', fin: 'Fin de journée, 16:40', soir: 'Le soir, 22:15' }[S.quand]}.</b> ${MOMENT[S.moment]}</p><p><b>Fidèle à l'app.</b> ${FID}</p>`;
}
document.querySelectorAll('.seg').forEach(g => g.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const k = g.dataset.k, v = b.dataset.v; if (S[k] === v) return;
  g.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b));
  S[k] = v;
  if (k === 'quand' && QUAND[v].lum !== S.moment) { S.moment = QUAND[v].lum; palFrom = { ...palCur }; palT0 = performance.now(); }
  if (k === 'etat') aller(v, false);
  if (k === 'os') dimension();
  majUI(); dirty = true;
}));
document.querySelectorAll('[data-act]').forEach(c => c.addEventListener('click', () => document.querySelector('[data-k=etat] [data-v=' + (c.dataset.act === 'parking' ? 'parking' : 'accueil') + ']').click()));

// ——— Chargement
const img = new Image(); img.src = '/*GROUND*/';
Promise.all([img.decode(), charger('/*M_ego*/')]).then(([, voiture]) => {
  const [W, N, E, S2] = D.bounds, plan = m => { const g = new THREE.Mesh(new THREE.PlaneGeometry(E - W, S2 - N), m); g.rotation.x = -Math.PI / 2; g.position.set((W + E) / 2, 0, (N + S2) / 2); return g; };
  M.route.alphaMap = masqueRoutes(img);
  const solR = plan(M.route); solR.position.y = .01;
  scene.add(plan(M.ilot), solR, ...ville(), cathedrale(), ...traits(), arbres(), marquages(img));
  voiture.traverse(o => { if (o.isMesh) o.material = EGO[ROLE(o.material.name)]; });
  const coque = voiture.clone(); coque.traverse(o => { if (o.isMesh) o.material = CONTOUR; }); coque.scale.setScalar(1.045);
  ego.add(coque, voiture);
  // rues transversales nommées d'après OpenStreetMap (Rue Libergier croise Rue Clovis et Rue Chabaud)
  const devantU = U0 * AL, apres = CARREFOURS.filter(c => c > devantU), avant = CARREFOURS.filter(c => c < devantU);
  const noms = [[apres[0], 'Rue Clovis'], [avant[avant.length - 1], 'Rue Chabaud']].filter(([c]) => c);
  for (const [c, nom] of noms) { const t = { k: 'x' + Math.round(c), cls: 'lab', html: nom, at: sur(c / AL, -16).p.setY(.3), etats: [...TOUS, 'voiture', 'loin'] };
    const el = document.createElement('div'); el.className = 'lab'; el.textContent = nom; tagsEl.appendChild(el); t.el = el; REP.push(t); }
  appliquerPal(palCur); dimension(); majUI(); aller('accueil', true); requestAnimationFrame(rendre);
});
}
