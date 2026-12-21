{
// Guidage Zelo : le trajet cathédrale → Opéraims, sur la BD TOPO de l'IGN, rendu comme MapLibre pourra le rendre
// (bâtiments extrudés, chaussées en lignes, pas d'ombres portées, caméra ≤ 60° d'inclinaison, focale 37°).
const D = JSON.parse(document.getElementById('scene').textContent);
const V3 = THREE.Vector3, C = h => new THREE.Color(h);
const TRAVAUX = 830;   // travaux signalés sur la rue Jeanne-d'Arc (exemple)
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const tel = document.getElementById('tel'), canvas = document.getElementById('c');

const PAL = {
  jour: { marq: '#ffffff', ciel: '#eef1f4', sol: '#e8ebee', rue: '#bcc3cb', pieton: '#e2e6ea', toit: '#f5f6f8', mur: '#cdd3db', parc: '#d7ebd9', trajet: '#0B57D0', alt: '#a9b0ba', hemiH: '#ffffff', hemiB: '#cfd2d6', hemi: 1.05, sI: 1.3, env: .45, caisse: '#f4f4f2', phares: 0, ombre: .35 },
  nuit: { marq: '#c9ccd2', ciel: '#151a24', sol: '#1a1d22', rue: '#383d46', pieton: '#262a31', toit: '#3a4150', mur: '#2d333d', parc: '#1f2924', trajet: '#A8C7FA', alt: '#59606b', hemiH: '#8597bb', hemiB: '#0b0c0f', hemi: .75, sI: .3, env: .16, caisse: '#d9dbe0', phares: 1, ombre: .5 },
};

const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
r.setPixelRatio(Math.min(devicePixelRatio, 2));
r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05;
const scene = new THREE.Scene();
scene.environment = new THREE.PMREMGenerator(r).fromScene(new THREE.RoomEnvironment(), .04).texture;
scene.fog = new THREE.Fog('#eef1f4', 180, 520);
const hemi = new THREE.HemisphereLight('#fff', '#d0d0d0', 1); scene.add(hemi);
const sun = new THREE.DirectionalLight('#fff', 1.3); sun.position.set(-120, 200, -60); scene.add(sun);
const cam = new THREE.PerspectiveCamera(36.87, 412 / 917, .5, 2000);   // focale fixe de MapLibre

const M = {
  sol: new THREE.MeshStandardMaterial({ roughness: 1 }),
  rue: new THREE.MeshBasicMaterial({ toneMapped: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1 }),
  pieton: new THREE.MeshBasicMaterial({ toneMapped: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1 }),
  parc: new THREE.MeshBasicMaterial({ toneMapped: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -.5 }),
  toit: new THREE.MeshStandardMaterial({ roughness: 1, transparent: true, opacity: .9 }),
  mur: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide, transparent: true, opacity: .82 }),
  trajet: new THREE.MeshBasicMaterial({ toneMapped: false, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3 }),
  marq: new THREE.MeshBasicMaterial({ toneMapped: false, side: THREE.DoubleSide, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6 }),
  travaux: new THREE.MeshBasicMaterial({ toneMapped: false, color: '#f59e0b', transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4 }),
  alt: new THREE.MeshBasicMaterial({ toneMapped: false, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 }),
};
const geo = (p, col) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); if (col) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); return g; };

// ——— marquages au sol (règles françaises, voies et sens d'après OpenStreetMap, sinon l'IGN)
//  axe : discontinu (trait 3 m / 10 m), continu à 15 m des carrefours ; séparateurs de voies discontinus ;
//  rives continues sur les grands axes ; passages piétons, stops et cédez-le-passage aux positions OSM ;
//  flèches de direction dans chaque voie avant les manœuvres du trajet.
function marquages() {
  const out = [], Y = .06;
  const quad = (ax, az, bx, bz, hw, y = Y) => { const l = Math.hypot(bx - ax, bz - az) || 1, nx = -(bz - az) / l * hw, nz = (bx - ax) / l * hw;
    out.push(ax + nx, y, az + nz, ax - nx, y, az - nz, bx + nx, y, bz + nz, ax - nx, y, az - nz, bx - nx, y, bz - nz, bx + nx, y, bz + nz); };
  const tri = (p1, p2, p3, y = Y) => out.push(p1[0], y, p1[1], p2[0], y, p2[1], p3[0], y, p3[1]);
  for (const [w, voit, L, flat, imp, sensUnique] of D.rues) {
    if (!voit || (w < 4.5 && L < 2) || flat.length < 4) continue;
    const P = []; for (let i = 0; i < flat.length; i += 2) P.push([flat[i], flat[i + 1]]);
    const cum = [0]; for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
    const tot = cum[cum.length - 1];
    // une ligne parallèle à l'axe, décalée de off ; pointillé (trait, période) sauf à « cont » mètres des extrémités
    const ligne = (off, hw, trait, periode, cont) => {
      for (let i = 0; i < P.length - 1; i++) {
        const [x1, z1] = P[i], [x2, z2] = P[i + 1], l = cum[i + 1] - cum[i]; if (l < .2) continue;
        const ux = (x2 - x1) / l, uz = (z2 - z1) / l, ox = -uz * off, oz = ux * off;
        for (let t = 0; t < l; t += .5) {
          const u = cum[i] + t, plein = !trait || u < cont || u > tot - cont || ((u % periode) < trait);
          if (!plein) continue; const t2 = Math.min(l, t + .5);
          quad(x1 + ux * t + ox, z1 + uz * t + oz, x1 + ux * t2 + ox, z1 + uz * t2 + oz, hw);
        }
      }
    };
    const n = Math.max(1, L);
    if (!sensUnique && n >= 2) ligne(0, .075, 3, 10, 15);                                  // axe
    for (let k = 1; k < n; k++) { const off = -w / 2 + k * w / n; if (!sensUnique && Math.abs(off) < .3) continue; ligne(off, .065, 3, 10, 10); }   // voies
    if ((imp === '1' || imp === '2' || imp === '3') && w >= 7) { ligne(w / 2 - .3, .06, 0, 1, 0); ligne(-w / 2 + .3, .06, 0, 1, 0); }               // rives
  }
  for (const [typ, x, z, c, w] of D.marques) {
    const ux = Math.sin(c), uz = Math.cos(c), nx = uz, nz = -ux, hw = w / 2;
    if (typ === 'pieton') for (let k = -hw + .45; k <= hw - .45; k += 1.05) { const cx = x + nx * k, cz = z + nz * k; quad(cx - ux * 1.6, cz - uz * 1.6, cx + ux * 1.6, cz + uz * 1.6, .25, Y + .005); }
    else if (typ === 'stop') quad(x - nx * hw, z - nz * hw, x + nx * hw, z + nz * hw, .25, Y + .005);
    else for (let k = -hw; k < hw; k += 1) quad(x + nx * k, z + nz * k, x + nx * (k + .5), z + nz * (k + .5), .25, Y + .005);
  }
  // flèches de direction dans les voies, 30 et 15 m avant chaque manœuvre
  for (const m of D.man) {
    if (m.sens === 'arrivee') continue;
    const r = approche(m), n = r ? Math.min(4, Math.max(1, r[2])) : 1, w = r ? r[0] : 3.2;
    for (const d of [30, 15]) {
      const s0 = m.s - d, p = a(s0), c = cap(s0), ux = Math.sin(c), uz = Math.cos(c), nx = uz, nz = -ux;
      const uni = r ? r[5] : 1, nv = uni ? n : Math.max(1, Math.floor(n / 2));
      for (let k = 0; k < nv; k++) {
        const off = n === 1 ? 0 : -w / 2 + (k + .5) * w / n, cible = nv === 1 || (m.sens === 'droite' ? k === 0 : k === nv - 1);
        const bx = p.x + nx * off, bz = p.z + nz * off, f = (t, l) => [bx + ux * t + nx * l, bz + uz * t + nz * l];
        // droite = côté −n (repère three.js, z vers le sud)
        const cote = cible && n === 1 ? (m.sens === 'droite' ? -1 : 1) : cible ? (m.sens === 'droite' ? -1 : 1) : 0;
        quad(...f(-2.6, 0), ...f(cote ? .6 : 1.4, 0), .12, Y + .01);
        if (cote) { quad(...f(.5, 0), ...f(1.7, cote * 1.2), .13, Y + .01); tri(f(2.6, cote * 2.1), f(.7, cote * .5), f(2.2, cote * -.1), Y + .01); }
        else tri(f(2.8, 0), f(1.2, .55), f(1.2, -.55), Y + .01);
      }
    }
  }
  return out;
}

// ——— ville : bâtiments extrudés (fill-extrusion), chaussées et parcs à plat (line / fill)
function ville() {
  const rp = [], wp = [], wc = [];
  for (const [h, flat] of D.bats) {
    const pts = []; for (let i = 0; i < flat.length; i += 2) pts.push(new THREE.Vector2(flat[i], flat[i + 1]));
    for (const t of THREE.ShapeUtils.triangulateShape(pts, [])) { let [a, b, q] = t.map(i => pts[i]);
      if ((b.y - a.y) * (q.x - a.x) - (b.x - a.x) * (q.y - a.y) < 0) [b, q] = [q, b]; for (const p of [a, b, q]) rp.push(p.x, h, p.y); }
    for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length];
      wp.push(p.x, 0, p.y, q.x, 0, q.y, q.x, h, q.y, p.x, 0, p.y, q.x, h, q.y, p.x, h, p.y);
      for (const t of [0, 0, 1, 0, 1, 1]) { const k = t ? 1 : .8; wc.push(k, k, k); } }
  }
  const vp = [];
  for (const flat of D.veg) { const pts = []; for (let i = 0; i < flat.length; i += 2) pts.push(new THREE.Vector2(flat[i], flat[i + 1]));
    for (const t of THREE.ShapeUtils.triangulateShape(pts, [])) for (const i of t) vp.push(pts[i].x, .02, pts[i].y); }
  const ruesV = [], ruesP = [];
  for (const [w, voit, , flat] of D.rues) {
    const out = voit ? ruesV : ruesP, y = voit ? .04 : .03, hw = w / 2;
    for (let i = 0; i + 3 < flat.length; i += 2) {
      const x1 = flat[i], z1 = flat[i + 1], x2 = flat[i + 2], z2 = flat[i + 3], l = Math.hypot(x2 - x1, z2 - z1) || 1, nx = -(z2 - z1) / l * hw, nz = (x2 - x1) / l * hw;
      out.push(x1 + nx, y, z1 + nz, x1 - nx, y, z1 - nz, x2 + nx, y, z2 + nz, x1 - nx, y, z1 - nz, x2 - nx, y, z2 - nz, x2 + nx, y, z2 + nz);
      for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2, b = (k + 1) / 8 * Math.PI * 2;   // jonctions arrondies
        out.push(x2, y, z2, x2 + Math.cos(b) * hw, y, z2 + Math.sin(b) * hw, x2 + Math.cos(a) * hw, y, z2 + Math.sin(a) * hw); }
    }
  }
  const marq = [new THREE.Mesh(geo(marquages()), M.marq)]; marq[0].renderOrder = 5;
  const sol = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000).rotateX(-Math.PI / 2), M.sol);
  return [sol, ...marq, new THREE.Mesh(geo(vp), M.parc), new THREE.Mesh(geo(ruesP), M.pieton), new THREE.Mesh(geo(ruesV), M.rue), new THREE.Mesh(geo(rp), M.toit), new THREE.Mesh(geo(wp, wc), M.mur)];
}

// ——— le trajet : abscisse s → position et cap
const R = []; for (let i = 0; i < D.route.length; i += 2) R.push(new V3(D.route[i], 0, D.route[i + 1]));
const CUM = D.cum, LONG = CUM[CUM.length - 1];
function a(s) {
  s = Math.max(0, Math.min(LONG, s));
  let i = 1; while (i < CUM.length - 1 && CUM[i] < s) i++;
  const k = (s - CUM[i - 1]) / Math.max(1e-6, CUM[i] - CUM[i - 1]);
  return R[i - 1].clone().lerp(R[i], k);
}
const cap = s => { const p = a(s - 8), q = a(s + 8); return Math.atan2(q.x - p.x, q.z - p.z); };
// chaussée sous le trajet à l'abscisse s (même axe), pour placer le trajet dans une voie
function chausseeA(s) { const p = a(s), c = cap(s); let best = null, bd = 4;
  for (const r of D.rues) { if (!r[1]) continue; const f = r[3];
    for (let i = 0; i + 3 < f.length; i += 2) { const ax = f[i], az = f[i + 1], dx = f[i + 2] - ax, dz = f[i + 3] - az, L2 = dx * dx + dz * dz || 1e-9, t = Math.max(0, Math.min(1, ((p.x - ax) * dx + (p.z - az) * dz) / L2)), d = Math.hypot(p.x - ax - dx * t, p.z - az - dz * t);
      const da = Math.abs(((Math.atan2(dx, dz) - c) * 180 / Math.PI + 450) % 180 - 90); if (d < bd && da > 60) { bd = d; best = r; } } }
  return best; }
// décalage latéral (vers la gauche > 0) : on roule à droite sur une rue à double sens ; dans les 80 m
// avant une manœuvre, on rejoint la voie de la flèche (la plus à droite pour tourner à droite, etc.)
const VOIE = [], LARG = [];
(function () {
  const brut = [];
  for (let u = 0; u <= LONG + 2; u += 2) {
    const r = chausseeA(u), w = r ? r[0] : 3.2, n = r ? Math.max(1, Math.min(4, r[2])) : 1, uni = r ? r[5] : 1, lv = w / n;
    let off = !uni && n >= 2 ? -w / 4 : 0;
    const m = D.man.find(x => x.s >= u && x.s - u < 80 && x.sens !== 'arrivee');
    if (m && n >= 2) {
      const lanes = uni ? n : Math.max(1, Math.floor(n / 2)), base = uni ? -w / 2 : -w / 2;
      const k = m.sens === 'droite' ? 0 : lanes - 1, cible = base + (k + .5) * lv;
      const t = Math.min(1, (80 - (m.s - u)) / 50); off = off + (cible - off) * t;
    }
    brut.push([off, Math.max(2.6, Math.min(3.2, lv * .92))]);
  }
  // lissage sur ±20 m : pas de bosses entre deux tronçons
  for (let i = 0; i < brut.length; i++) { let so = 0, sw = 0, k = 0; for (let j = Math.max(0, i - 10); j <= Math.min(brut.length - 1, i + 10); j++) { so += brut[j][0]; sw += brut[j][1]; k++; } VOIE.push(so / k); LARG.push(sw / k); }
})();
const offA = s => VOIE[Math.max(0, Math.min(VOIE.length - 1, Math.round(s / 2)))];
const largA = s => LARG[Math.max(0, Math.min(LARG.length - 1, Math.round(s / 2)))];
const aV = s => { const p = a(s), c = cap(s), o = offA(s); return new V3(p.x + Math.cos(c) * o, 0, p.z - Math.sin(c) * o); };
// ruban du trajet restant, recalculé quand la voiture avance (calque de lignes dans l'app)
function ruban(pts, w, mat, y) {
  const pos = [], idx = [];
  pts.forEach((p, i) => { const ww = Array.isArray(w) ? w[i] : w, q = pts[Math.min(i + 1, pts.length - 1)], o = pts[Math.max(i - 1, 0)], dx = q.x - o.x, dz = q.z - o.z, l = Math.hypot(dx, dz) || 1, nx = -dz / l * ww / 2, nz = dx / l * ww / 2;
    pos.push(p.x + nx, y, p.z + nz, p.x - nx, y, p.z - nz); if (i < pts.length - 1) { const b = i * 2; idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  const m = new THREE.Mesh(g, mat); m.renderOrder = 3; return m;
}
let trajetMesh = null;

function majTrajet(s) {
  if (trajetMesh) { scene.remove(trajetMesh); trajetMesh.geometry.dispose(); }
  const pts = [], ws = []; for (let u = s; u <= LONG; u += 2) { pts.push(aV(u)); ws.push(largA(u)); } pts.push(aV(LONG)); ws.push(largA(LONG));
  trajetMesh = ruban(pts, ws, M.trajet, .09); M.trajet.opacity = .82; scene.add(trajetMesh);
}
const ALT = []; for (let i = 0; i < D.alt.length; i += 2) ALT.push(new V3(D.alt[i], 0, D.alt[i + 1]));
const altMesh = ruban(ALT, 3.4, M.alt, .07); altMesh.visible = false; scene.add(altMesh);
const travMesh = (() => { const pts = []; for (let u = TRAVAUX - 18; u <= TRAVAUX + 18; u += 2) pts.push(a(u)); return ruban(pts, 3.6, M.travaux, .1); })(); scene.add(travMesh);

// ——— ta voiture (dans l'app : rendu 3D Blender puis Filament, ADR 0015)
const gltf = new THREE.GLTFLoader().setMeshoptDecoder(THREE.MeshoptDecoder);
const charger = s => THREE.MeshoptDecoder.ready.then(() => new Promise((ok, ko) => gltf.parse(Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer, '', g => ok(g.scene), ko)));
const ROLE = n => /Paint|^Body$/.test(n) ? 'body' : /Glass|Mirror/.test(n) ? 'glass' : /Rim/.test(n) ? 'rim' : /Tire/.test(n) ? 'tyre' : /Headlight|^Light$/.test(n) ? 'head' : /Brakelight/.test(n) ? 'tail' : /Signal/.test(n) ? 'signal' : 'trim';
const std = (color, roughness = .5, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
const EGO = { body: new THREE.MeshPhysicalMaterial({ color: '#f4f4f2', roughness: .2, clearcoat: 1, clearcoatRoughness: .06 }),
  glass: new THREE.MeshPhysicalMaterial({ color: '#0d0e10', roughness: .04, clearcoat: 1 }), rim: std('#2a2b2d', .35, .6), tyre: std('#191919', .9),
  head: new THREE.MeshBasicMaterial({ color: '#ffffff' }), tail: new THREE.MeshBasicMaterial({ color: '#e0241b' }), signal: new THREE.MeshBasicMaterial({ color: '#f0a020' }), trim: std('#151517', .45) };
const degrade = (w, h, f) => { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; f(cv.getContext('2d'), w, h); return new THREE.CanvasTexture(cv); };
const ego = new THREE.Group(); scene.add(ego);
const ombre = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 5.6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, color: '#000',
  alphaMap: degrade(64, 128, (x, w, h) => { const g = x.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, h / 2); g.addColorStop(0, '#fff'); g.addColorStop(.55, '#999'); g.addColorStop(1, '#000'); x.fillStyle = g; x.fillRect(0, 0, w, h); }) }));
ombre.position.y = .1; ego.add(ombre);
const halo = new THREE.Mesh(new THREE.PlaneGeometry(7, 18).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: '#fff1d6', opacity: 0,
  map: degrade(64, 128, (x, w, h) => { const g = x.createRadialGradient(w / 2, h, 2, w / 2, h, h); g.addColorStop(0, '#ffffffcc'); g.addColorStop(1, '#00000000'); x.fillStyle = g; x.beginPath(); x.moveTo(w * .35, h); x.lineTo(0, 0); x.lineTo(w, 0); x.lineTo(w * .65, h); x.fill(); }) }));
halo.position.set(0, .12, 11); ego.add(halo);

// ——— états
const MAN = D.man.filter(m => m.sens !== 'tout droit');
const S = { texte: 'normal', signal: 'non', connu: true, expl: false, editNiv: false, etat: 'entree', moment: 'nuit', quand: 'soir', os: 'android', support: 'tel', energie: 'essence', fiche: false, niveau: -2, photo: false, profil: 'standard', abonne: false, choixNuit: 'nuit', matin: false, appli: 'aucune', inscrite: 'oui', horo: false };
const POS = { entree: LONG - 28, gare: LONG, pied: LONG, retour: LONG, nuit: LONG, rue: LONG };
const NIV = n => n === 0 ? '0' : (n < 0 ? '−' : '+') + Math.abs(n);
// retour de nuit depuis le cinéma jusqu'au parking Boulingrin (chemins piétons OpenStreetMap)
const NUITP = k => { const v = D.nuit[k].pts, o = []; for (let i = 0; i < v.length; i += 2) o.push(new V3(v[i], 0, v[i + 1])); return o; };
const NC = NUITP('court'), NN = NUITP('nuit');
const RUE = a(640), HORO = a(740);   // voiture garée rue Buirette (exemple) ; horodateur OSM le plus proche, ~100 m
// arrivée : place de la voiture (Parking Erlon) et porte d'Opéraims (géocodeur IGN) ; chemin à pied par la place
const EP = new V3(D.erlon[0], 0, D.erlon[1]), CI = new V3(D.cine[0], 0, D.cine[1]);
const CHEMIN = []; for (let i = 0; i < D.pied.length; i += 2) CHEMIN.push(new V3(D.pied[i], 0, D.pied[i + 1]));   // réseau piéton IGN (trottoirs, place)
let LCH = 0; for (let i = 0; i < CHEMIN.length - 1; i++) LCH += CHEMIN[i].distanceTo(CHEMIN[i + 1]);
const surChemin = k => { let u = k * LCH; for (let i = 0; i < CHEMIN.length - 1; i++) { const l = CHEMIN[i].distanceTo(CHEMIN[i + 1]); if (u <= l) return CHEMIN[i].clone().lerp(CHEMIN[i + 1], u / l); u -= l; } return CI.clone(); };
let kPied = .45, tPied0 = 0, marche = false;
const points = (L, mat, r = .6) => { const pos = []; let acc = 0;
  for (let i = 0; i < L.length - 1; i++) { const a1 = L[i], b1 = L[i + 1], l = a1.distanceTo(b1);
    for (let t = (2.6 * r / .6 - acc) % (2.6 * r / .6); t < l; t += 2.6 * r / .6) { const p = a1.clone().lerp(b1, t / l); for (let j = 0; j < 10; j++) { const u1 = j / 10 * Math.PI * 2, u2 = (j + 1) / 10 * Math.PI * 2; pos.push(p.x, .14, p.z, p.x + Math.cos(u2) * r, .14, p.z + Math.sin(u2) * r, p.x + Math.cos(u1) * r, .14, p.z + Math.sin(u1) * r); } }
    acc = (acc + l) % (2.6 * r / .6); }
  const m = new THREE.Mesh(geo(pos), mat); m.renderOrder = 6; m.visible = false; scene.add(m); return m; };
const M_gris = new THREE.MeshBasicMaterial({ toneMapped: false, color: '#8b929c', transparent: true, depthWrite: false });
const nuitN = points(NN, M.trajet, 2.2), nuitC = points(NC, M_gris, 1.5), nuitN2 = points(NN, M_gris, 1.5), nuitC2 = points(NC, M.trajet, 2.2);
const cheminMesh = (() => { const pos = []; for (let k = 0; k <= 1.0001; k += 2.2 / LCH) { const p = surChemin(k);
  for (let j = 0; j < 10; j++) { const a1 = j / 10 * Math.PI * 2, a2 = (j + 1) / 10 * Math.PI * 2; pos.push(p.x, .12, p.z, p.x + Math.cos(a2) * .55, .12, p.z + Math.sin(a2) * .55, p.x + Math.cos(a1) * .55, .12, p.z + Math.sin(a1) * .55); } }
  const m = new THREE.Mesh(geo(pos), M.trajet); m.renderOrder = 6; m.visible = false; scene.add(m); return m; })();
let recul = 0, tangLisse = 30, sCar = POS.entree, roule = false, tRoule = 0, yawLisse = null, palCur = { ...PAL.nuit }, palFrom = null, palT0 = 0;
const T0 = 19 * 60 + 57, DUREE = 8, PIED = 1;
// Tarif horaire d'Erlon (Champagne Parc Auto, grille publiée, indicative) : 30 min offertes, puis par quart d'heure
// commencé 0,60 € jusqu'à 2 h, 0,50 € de 2 h à 8 h, 0,20 € de 8 h à 9 h 15, 0,10 € de 9 h 15 à 12 h ; 17 € au plus par 24 h.
const PRIX_ERLON = min => { const q = Math.ceil(Math.max(0, min) / 15); let e = 0;
  for (let i = 0; i < q; i++) { const t = i * 15; e += t < 30 ? 0 : t < 120 ? .6 : t < 480 ? .5 : t < 555 ? .2 : t < 720 ? .1 : 0; }
  return Math.min(17, e).toFixed(2).replace('.', ',') + ' €'; };
const DUREE_GAREE = (22 * 60 + 38) - (20 * 60 + 5), DUREE_TXT = `garée depuis ${Math.floor(DUREE_GAREE / 60)} h ${String(DUREE_GAREE % 60).padStart(2, '0')}`;   // garée 20 h 05, retour 22 h 38   // départ 19 h 57, 8 min de route, 1 min à pied (aperçu)
// scénario : mercredi 2 décembre ; coucher du soleil à Reims 16 h 49 (calcul NOAA, 49,26° N 4,03° E)
const COUCHER = 16 * 60 + 49, DEC = () => S.quand === 'aprem' ? -300 : 0;
const mn = h => { const [a, b] = h.match(/\d+/g).map(Number); return a * 60 + b; };
const H = h => hm(mn(h) + (S.matin && S.etat === 'rue' ? 0 : DEC()));
const HEURE = () => S.etat === 'rue' && S.matin ? '8:45' : ({ entree: '20:05', nuit: '22:41', retour: '22:38', rue: '20:04' })[S.etat] || '20 h 06';
// lever du soleil le 3 décembre : 8 h 20
const nuitIci = () => S.etat === 'nuit' || (S.matin && S.etat === 'rue' ? mn('8 h 45') < 8 * 60 + 20 : mn(HEURE()) + DEC() >= COUCHER);
const hm = m => { const t = Math.round(m); return `${Math.floor(t / 60)} h ${String(t % 60).padStart(2, '0')}`; };
const distTxt = d => d >= 1000 ? (d / 1000).toFixed(1).replace('.', ',') + ' km' : (d < 100 ? Math.max(10, Math.round(d / 10) * 10) : Math.round(d / 50) * 50) + ' m';
const ICO = {
  droite: '<path d="M8 40V22c0-6 4-10 10-10h14m0 0-8-8m8 8-8 8"/>',
  gauche: '<path d="M40 40V22c0-6-4-10-10-10H16m0 0 8-8m-8 8 8 8"/>',
  arrivee: '<path d="M24 42s-12-11-12-21a12 12 0 0 1 24 0c0 10-12 21-12 21z"/><circle cx="24" cy="21" r="4"/>',
  droit: '<path d="M24 40V10m0 0-9 9m9-9 9 9"/>',
};
const PIETON = (t = 44) => `<svg width="${t}" height="${t}" viewBox="0 0 48 48" fill="#fff"><circle cx="26" cy="8" r="4.5"/><path d="M24 15c-3 0-5 2-6 4l-4 9 4 2 3-6 1 8-5 13h5l4-11 4 6v8h5V37l-5-8 1-7 3 4h6v-4h-4l-5-6c-1-1-3-1-7-1z"/></svg>`;
const fleche = (sens, t = 44) => `<svg width="${t}" height="${t}" viewBox="0 0 48 48" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round">${ICO[sens] || ICO.droit}</svg>`;

// chaussée d'approche : celle sous le trajet 20 m avant la manœuvre, dans le même axe ; bande de voies seulement si elle en a 2 ou plus
const approche = m => { const p = a(m.s - 20), c = cap(m.s - 20); let best = null, bd = 4;
  for (const r of D.rues) { if (!r[1]) continue; const f = r[3];
    for (let i = 0; i + 3 < f.length; i += 2) { const ax = f[i], az = f[i + 1], dx = f[i + 2] - ax, dz = f[i + 3] - az, L2 = dx * dx + dz * dz || 1e-9, t = Math.max(0, Math.min(1, ((p.x - ax) * dx + (p.z - az) * dz) / L2)), d = Math.hypot(p.x - ax - dx * t, p.z - az - dz * t);
      const da = Math.abs(((Math.atan2(dx, dz) - c) * 180 / Math.PI + 450) % 180 - 90); if (d < bd && da > 60) { bd = d; best = r; } } }
  return best; };
const voiesIGN = m => { const r = approche(m); return r && r[2] >= 2 ? r : null; };
// phrase dite par la voix, affichée en sous-titre (annonces à 300 m et 80 m)
const dire = (m, d) => m.sens === 'arrivee' ? `Dans ${Math.round(d / 10) * 10} mètres, l'entrée du parking Erlon est à droite.` : `Dans ${Math.round(d / 10) * 10} mètres, ${m.feu ? 'au feu, ' : ''}tourne à ${m.sens}, ${m.rue}.`;
let sousT = 0;
function bandeau() {
  const b = document.querySelector('.bandeau'); b.hidden = S.etat === 'gare' || S.etat === 'rue';
  if (S.etat === 'nuit') { const nn = S.choixNuit === 'nuit'; document.getElementById('manI').innerHTML = PIETON(44); document.getElementById('manD').textContent = '10 min'; document.getElementById('manR').textContent = 'Ta voiture · par les rues éclairées'; document.getElementById('puis').hidden = true; document.getElementById('voies').hidden = true; document.getElementById('sousT').hidden = true; return; } if (S.etat !== 'entree') document.getElementById('sousT').hidden = true;
  if (S.etat === 'pied' || S.etat === 'retour') {
    const reste = S.etat === 'pied' ? Math.round((1 - kPied) * LCH / 5) * 5 : Math.round(kPied * LCH / 5) * 5;
    document.getElementById('manI').innerHTML = PIETON(44);
    document.getElementById('manD').textContent = Math.max(5, reste) + ' m';
    document.getElementById('manR').textContent = S.etat === 'pied' ? 'Traverse la place · Opéraims à droite' : `Ta voiture · Parking Erlon, niveau ${NIV(S.niveau)}`;
    document.getElementById('puis').hidden = true; document.getElementById('voies').hidden = true; document.getElementById('sousT').hidden = true;
    return;
  }
  const i = MAN.findIndex(m => m.s > sCar + 2), m = MAN[i], n = MAN[i + 1];
  const el = document.getElementById('man');
  if (!m) return;
  const d = m.s - sCar, rue = m.sens === 'arrivee' ? 'à droite' : m.rue;
  const txt = m.sens === 'arrivee' ? 'Entrée du parking Erlon' : m.feu ? `Au feu, à ${m.sens}` : `À ${m.sens}`;
  const cle = m.s + m.sens;
  if (el.dataset.cle !== cle) { el.dataset.cle = cle; el.classList.remove('change'); void el.offsetWidth; el.classList.add('change'); }
  const st = document.getElementById('sousT');
  if (!roule) { st.textContent = '« ' + dire(m, d) + ' »'; st.hidden = S.etat !== 'entree'; }
  else if ([300, 80].some(x => d <= x && d > x - 12) && performance.now() - sousT > 4000) { sousT = performance.now(); st.textContent = '« ' + dire(m, d) + ' »'; st.hidden = false; setTimeout(() => { if (roule) st.hidden = true; }, 3500); }
  // copies du bandeau pour l'écran de la voiture
  for (const id of ['aaI', 'cpI']) document.getElementById(id).innerHTML = fleche(m.sens, 52);
  for (const id of ['aaD', 'cpD']) document.getElementById(id).textContent = distTxt(d);
  for (const id of ['aaR', 'cpR']) document.getElementById(id).textContent = m.feu ? 'Au feu · ' + rue : rue;
  const pv = n && n.s - m.s < 260 ? (n.sens === 'arrivee' ? 'puis arrivée' : `puis ${n.rue}`) : '';
  document.getElementById('aaP').innerHTML = pv ? fleche(n.sens, 20) + `<span>${pv}</span>` : ''; document.getElementById('aaP').hidden = !pv;
  document.getElementById('manI').innerHTML = fleche(m.sens === 'arrivee' ? 'droite' : m.sens);
  document.getElementById('manD').textContent = distTxt(d); document.querySelector('.bandeau').classList.toggle('signal', S.signal === 'oui' && d < 120 && d > 15);
  document.getElementById('manR').textContent = `${txt} · ${rue}`;
  const puis = m.sens === 'arrivee' ? 'puis à pied · Opéraims · 1 min' : n && n.s - m.s < 260 ? (n.sens === 'arrivee' ? 'puis entrée du parking Erlon' : `puis à ${n.sens}, ${n.rue}`) : '';
  const p = document.getElementById('puis'); p.hidden = !puis || S.etat === 'rapide' || (d < 150 && !!voiesIGN(m));
  if (puis) p.innerHTML = (m.sens === 'arrivee' ? PIETON(20) : fleche(n.sens, 20)) + `<span>${puis}</span>`;
  // l'IGN donne le nombre de voies : la bande de voies n'apparaît que s'il y en a au moins deux
  const rueIGN = voiesIGN(m);
  const v = document.getElementById('voies'); v.hidden = !rueIGN || d > 300 || S.etat === 'rapide';
  if (!v.hidden) { const nb = Math.min(4, rueIGN[2]), cote = m.sens === 'gauche' ? 0 : nb - 1;
    v.innerHTML = Array.from({ length: nb }, (_, k) => `<span class="${k === cote ? 'cible' : ''}">${fleche(k === cote ? m.sens : 'droit', 22).replace('stroke="#fff"', k === cote ? 'stroke="var(--action)"' : 'stroke="#ffffffaa"')}</span>`).join(''); }
}
const IC = {
  voiture: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M5 17h14v-5l-2-5H7l-2 5z"/><path d="M5 12h14"/><circle cx="8" cy="15" r=".6"/><circle cx="16" cy="15" r=".6"/><path d="M6 17v2M18 17v2"/></svg>',
  p: '<svg width="22" height="22" viewBox="-12 -12 24 24"><rect x="-11" y="-11" width="22" height="22" rx="6" fill="var(--park)"/><path d="M-3.2 6.4V-6.4h4.1a3.8 3.8 0 0 1 0 7.7h-4.1" fill="none" stroke="#fff" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/></svg>',
  cloche: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 10a6 6 0 0 1 12 0c0 6 2 7 2 7H4s2-1 2-7"/><path d="M10 20a2 2 0 0 0 4 0"/></svg>',
  eclair: '<svg width="22" height="22" viewBox="0 0 24 24" fill="var(--ev)"><path d="M13 2 4 14h7l-1 8 9-12h-7z"/></svg>',
};
const IC2 = {
  photo: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>',
  cadenas: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>',
  acces: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="4.5" r="1.8"/><path d="M12 7v6h5l2 5M12 10H8M9.5 13A4.5 4.5 0 1 0 15 18"/></svg>',
  lune: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/></svg>',
};
const acc = () => S.profil === 'accessible';
function stepper() {
  return `<span class="pas" role="group" aria-label="Niveau de stationnement"><button data-pas="-1" aria-label="Niveau en dessous">−</button><b aria-live="polite" aria-label="Niveau ${NIV(S.niveau)}">${NIV(S.niveau)}</b><button data-pas="1" aria-label="Niveau au-dessus">+</button></span>`;
}
function majFeuille() {
  // une action par écran ; le reste (rappel, abonnement, accessibilité, vie privée) vit dans les réglages et s'applique tout seul
  const f = document.getElementById('fcorps'), ev = S.energie === 'electrique';
  const pastilles = S.editNiv
    ? `<div class="pastilles">${stepper()}<button class="pil" data-ok>OK</button></div>`
    : `<div class="pastilles"><button class="pil${S.connu ? '' : ' aqui'}" data-niv-edit aria-label="${S.connu ? `Niveau ${NIV(S.niveau)}, modifier` : 'Niveau inconnu, à indiquer'}">${S.connu ? `Niveau ${NIV(S.niveau)}` : 'Niveau ?'}</button><button class="pil${S.photo ? ' fait' : ''}" data-photo aria-label="${S.photo ? 'Photo prise' : 'Prendre une photo de la place'}">${IC2.photo}${S.photo ? 'Photo prise' : 'Photo'}</button></div>`;
  if (S.etat === 'entree') { f.innerHTML = `<div class="eta"><div class="txt"><div class="h">${H('20 h 06')}</div><div class="s"><b>à la porte</b> · 1 min</div></div><button class="stop" aria-label="Arrêter le guidage">✕</button></div>`; return; }
  if (S.etat === 'pied') { f.innerHTML = kPied >= 1 ? `<div class="arrive"><b>Tu es arrivé · ${H('20 h 06')}</b><span>Ta voiture : Parking Erlon, niveau ${NIV(S.niveau)}</span></div>`
      : `<div class="eta"><div class="txt"><div class="h">${H('20 h 06')}</div><div class="s"><b>à la porte</b> · 1 min${nuitIci() ? ' · place d\'Erlon éclairée' : ''}</div>${acc() ? '<div class="s">Ascenseur dans le parking</div>' : ''}</div></div>`; return; }
  if (S.etat === 'retour') { f.innerHTML = `<div class="eta"><div class="txt"><div class="h">Niveau ${NIV(S.niveau)}</div><div class="s">${ev ? 'Chargée à 81 % · pense à débrancher' : S.abonne ? 'Parking Erlon' : `${PRIX_ERLON(DUREE_GAREE)} à payer en sortant · ${DUREE_TXT}`}</div>${nuitIci() || acc() ? `<div class="s">${[nuitIci() ? 'Place d\'Erlon éclairée' : '', acc() ? 'ascenseur' : ''].filter(Boolean).join(' · ').replace(/^a/, 'A')}</div>` : ''}</div></div>`; return; }
  if (S.etat === 'nuit') { f.innerHTML = `<h2 class="titre">Retour à ta voiture</h2><p class="sous">Parking Boulingrin · 10 min par les rues éclairées</p><button class="go">${PIETON(20)}Y aller</button>`; return; }
  if (S.etat === 'rue' && S.matin && S.horo) { f.innerHTML = `<h2 class="titre">Horodateur à 100 m de ta voiture</h2><p class="sous">Carte, sans contact ou pièces · saisis ta plaque</p><button class="go">${PIETON(20)}Y aller · 5 min</button><button class="lien" data-horo-retour>Retour</button>`; return; }
  if (S.etat === 'rue' && S.matin && !acc()) {
    const APP = { easypark: 'EasyPark', paybyphone: 'PayByPhone' }, gratis = ev && S.inscrite === 'oui', ve = gratis ? 'Électrique : 2 h gratuites, jusqu\'à 11 h 00' : 'Ta voiture y est depuis hier 20 h 04', verbe = gratis ? 'Prendre le ticket gratuit' : 'Payer';
    const payer = S.appli === 'aucune'
      ? `<p class="choix-t">${verbe} avec</p><div class="apps"><button class="app" data-appli="easypark">EasyPark<span aria-hidden="true">›</span></button><button class="app" data-appli="paybyphone">PayByPhone<span aria-hidden="true">›</span></button><button class="app" data-horo>Horodateur<small>à 100 m de ta voiture</small><span aria-hidden="true">›</span></button></div>`
      : `<button class="go">${verbe} avec ${APP[S.appli]}</button>`;
    f.innerHTML = `<h2 class="titre">Rue Buirette payante à 9 h</h2><p class="sous">${ve}</p>${payer}<button class="lien" data-y-aller>Retour à la voiture · 4 min</button>`; return; }
  if (S.etat === 'rue') { f.innerHTML = `<h2 class="titre">Garé · rue Buirette</h2><p class="sous">${acc() ? 'Gratuit avec ta carte mobilité inclusion' : S.quand === 'aprem' ? (ev && S.inscrite === 'oui' ? `Électrique : 2 h gratuites, jusqu'à ${H('22 h 04')}` : `Payant · 2 h au plus, jusqu'à ${H('22 h 04')}`) : 'Gratuit jusqu\'à 9 h demain'}</p><button class="go">${PIETON(20)}Y aller · 4 min</button>`; return; }
  // la première fois seulement : comment Zelo sait qu'on est garé (une ligne, qui se déplie si on la touche)
  const expl = S.connu ? '' : S.expl ? `<p class="expl">Ta voiture s'est déconnectée du Bluetooth : la place est gardée sur ton téléphone, même sans réseau. Réglages › Confidentialité pour l'arrêter.</p>` : `<button class="lien" data-expl>Enregistré tout seul · comment ?</button>`;
  f.innerHTML = `<h2 class="titre">Garé · Parking Erlon</h2>${acc() ? '<p class="sous">Ascenseur · 11 places PMR · payant même avec la carte</p>' : ''}${expl}${pastilles}<button class="go">${PIETON(20)}Y aller · 1 min</button>`;
}
function feuilleBas() {
  if (!document.getElementById('heureP')) { document.getElementById('horloge').textContent = H(HEURE()).replace(/\u00a0h\u00a0/, ':'); return; }
  const reste = Math.max(0, DUREE * (1 - sCar / LONG)), mtr = Math.max(0, LONG - sCar);
  for (const id of ['heureP', 'aaH', 'cpH']) { const el = document.getElementById(id); if (el) el.textContent = hm(T0 + DEC() + DUREE + PIED); }
  for (const id of ['aaS', 'cpS']) document.getElementById(id).textContent = `${Math.max(1, Math.round(reste))} min · ${distTxt(mtr)}`;
  document.getElementById('resteP').textContent = `${Math.max(1, Math.round(reste))} min · ${distTxt(mtr)}`;
  document.getElementById('horloge').textContent = hm(T0 + DEC() + DUREE * sCar / LONG).replace(/\u00a0h\u00a0/, ':');
  { let v = null; for (const [u, x] of D.vmax) if (u <= sCar) v = x; const l = document.getElementById('lim'); l.hidden = !v; if (v) l.textContent = v; }
  document.getElementById('vit').textContent = roule || S.etat !== 'feuille' ? (sCar > LONG - 30 ? 12 : 31) : 31;
}

// ——— caméra de conduite : derrière la voiture, inclinaison 57°, la voiture dans le tiers bas
const CADRE = { tel: { dist: 100, x: 0, y: .53 }, paysage: { dist: 42, x: .2, y: .56 }, aa: { dist: 58, x: .17, y: .68 }, carplay: { dist: 58, x: .17, y: .68 } };
function poser() {
  ego.visible = S.etat === 'entree';
  if (S.etat !== 'entree') {
    const LL = S.etat === 'nuit' ? NC.concat(NN) : S.etat === 'rue' ? (S.matin && S.horo ? [RUE.clone().add(new V3(-20, 0, -20)), HORO.clone().add(new V3(20, 0, 20))] : [RUE.clone().add(new V3(-25, 0, -25)), RUE.clone().add(new V3(25, 0, 25))]) : CHEMIN;
    const bx = LL.map(p => p.x), bz = LL.map(p => p.z), cible = S.etat === 'nuit' ? LL.reduce((o, p) => o.add(p), new V3()).multiplyScalar(1 / LL.length) : new V3((Math.min(...bx) + Math.max(...bx)) / 2, 0, (Math.min(...bz) + Math.max(...bz)) / 2);
    const ext = Math.max(Math.max(...bx) - Math.min(...bx), Math.max(...bz) - Math.min(...bz)), y = S.etat === 'nuit' ? Math.atan2(NN[NN.length - 1].x - NN[0].x, NN[NN.length - 1].z - NN[0].z) : S.etat === 'rue' ? cap(640) : Math.atan2(CI.x - EP.x, CI.z - EP.z), ph = THREE.MathUtils.degToRad(S.etat === 'nuit' ? 76 : 60), dist = 60 + ext * (S.etat === 'nuit' ? 4.0 : 1.6), lac = y + Math.PI;
    if (yawLisse === null) yawLisse = y; else yawLisse += (((y - yawLisse + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * .08;
    cam.position.set(cible.x + Math.sin(yawLisse + Math.PI) * Math.cos(ph) * dist, Math.sin(ph) * dist, cible.z + Math.cos(yawLisse + Math.PI) * Math.cos(ph) * dist);
    scene.fog.near = dist * 1.2; scene.fog.far = dist * 3.5; if (cam.far < dist * 3) { cam.far = dist * 3; cam.updateProjectionMatrix(); }
    cam.lookAt(cible); const W = r.domElement.width, H = r.domElement.height; cam.setViewOffset(W, H, 0, (.5 - (S.etat === 'gare' || S.etat === 'rue' ? .44 : S.etat === 'nuit' ? .43 : .46)) * H, W, H); return;
  }
  scene.fog.near = 180; scene.fog.far = 520;
  const p = aV(sCar), y = cap(sCar);
  if (yawLisse === null) yawLisse = y; else yawLisse += (((y - yawLisse + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * .12;
  ego.position.copy(p); ego.rotation.y = yawLisse;
  const cible = p.clone().add(new V3(Math.sin(yawLisse), 0, Math.cos(yawLisse)).multiplyScalar(10 + 20 * recul));
  // caméra qui se relève à l'approche d'un virage, pour le garder visible (inclinaison toujours ≤ 60°)
  const prox = MAN.find(x => x.s > sCar + 2), dm = prox ? prox.s - sCar : 999, kv = Math.max(0, Math.min(1, (160 - dm) / 110));
  tangLisse += (30 + 2 * kv - tangLisse) * .08; recul += (kv - recul) * .08;
  const F = CADRE[S.support], ph = THREE.MathUtils.degToRad(tangLisse), dist = F.dist * (1 + .5 * recul), lac = yawLisse + Math.PI;
  cam.position.set(cible.x + Math.sin(lac) * Math.cos(ph) * dist, Math.sin(ph) * dist, cible.z + Math.cos(lac) * Math.cos(ph) * dist);
  cam.lookAt(cible);
  const W = r.domElement.width, H = r.domElement.height; cam.setViewOffset(W, H, -F.x * W, (.5 - F.y) * H, W, H);
}
function appliquerPal(p) {
  scene.fog.color.set(p.ciel); tel.style.setProperty('--ciel', p.ciel);
  for (const k of ['sol', 'rue', 'pieton', 'toit', 'mur', 'parc', 'trajet', 'alt', 'marq']) M[k].color.set(p[k]);
  hemi.color.set(p.hemiH); hemi.groundColor.set(p.hemiB); hemi.intensity = p.hemi; sun.intensity = p.sI; scene.environmentIntensity = p.env;
  EGO.body.color.set(p.caisse); halo.material.opacity = p.phares * .55; ombre.material.opacity = p.ombre;
}
const mix = (x, y, k) => { const o = {}; for (const key in y) o[key] = typeof y[key] === 'number' ? x[key] + (y[key] - x[key]) * k : '#' + C(x[key]).lerp(C(y[key]), k).getHexString(); return o; };
const ease = x => 1 - Math.pow(1 - x, 3);
let dernierTrajet = -99;
function rendre(now) {
  if (roule) { sCar = Math.min(LONG, sCar + (now - tRoule) / 1000 * 26); tRoule = now; if (sCar >= LONG) { roule = false; majBoutonRouler(); } }
  if (palFrom) { const k = Math.min(1, (now - palT0) / (reduce ? 1 : 700)); palCur = mix(palFrom, PAL[S.moment], ease(k)); appliquerPal(palCur); if (k >= 1) palFrom = null; }
  if (marche) { kPied = Math.min(1, (now - tPied0) / (reduce ? 1 : 7000)); if (kPied >= 1) marche = false; bandeau(); majFeuille(); }
  if (Math.abs(sCar - dernierTrajet) > 2) { majTrajet(sCar); dernierTrajet = sCar; bandeau(); feuilleBas(); }
  if (trajetMesh) trajetMesh.visible = S.etat === 'entree'; cheminMesh.visible = ['gare', 'pied', 'retour'].includes(S.etat);
  travMesh.visible = false; nuitN.visible = S.etat === 'nuit' && S.choixNuit === 'nuit'; nuitC.visible = false; nuitC2.visible = S.etat === 'nuit' && S.choixNuit === 'court'; nuitN2.visible = false;
  poser(); r.render(scene, cam);
  { const dT = TRAVAUX - sCar, rt = document.getElementById('repT'), q = a(TRAVAUX).project(cam), W = tel.offsetWidth, H = tel.offsetHeight, X = (q.x + 1) / 2 * W, Y = (1 - q.y) / 2 * H;
    rt.style.left = X + 'px'; rt.style.top = Y + 'px'; rt.style.opacity = dT > 0 && q.z < 1 && X > 0 && X < W && Y > 0 && Y < H - 160 ? 1 : 0;
    const pill = document.getElementById('danger'); pill.hidden = !(dT > 0 && dT <= 220) || S.etat === 'rapide' || S.etat === 'feuille';
    if (!pill.hidden) document.getElementById('dangerD').textContent = distTxt(dT); }
  { const W = tel.offsetWidth, H = tel.offsetHeight, prochains = D.feux.filter(u => u > sCar + 5 && u - sCar < 250).slice(0, 2);
    document.querySelectorAll('.feu').forEach((el, i) => { const u = prochains[i]; if (u === undefined) { el.style.opacity = 0; return; }
      const q = aV(u).add(new V3(0, 0, 0)).project(cam), X = (q.x + 1) / 2 * W, Y = (1 - q.y) / 2 * H;
      el.style.left = X + 'px'; el.style.top = Y + 'px'; el.style.opacity = q.z < 1 && Y > 200 && Y < H - 200 && X > 0 && X < W ? 1 : 0; }); }
  { const W = tel.offsetWidth, H = tel.offsetHeight, pose = (id, v, ok = true) => { const el = document.getElementById(id), q = v.clone().project(cam);
      el.style.left = (q.x + 1) / 2 * W + 'px'; el.style.top = (1 - q.y) / 2 * H + 'px'; el.style.opacity = ok && q.z < 1 ? 1 : 0; };
    const voit = S.etat === 'nuit' ? NN[NN.length - 1] : S.etat === 'rue' ? RUE : EP;
    pose('repCine', CI, !(S.etat === 'rue' && S.matin && S.horo)); pose('repHoro', HORO, S.etat === 'rue' && S.matin && S.horo); pose('repVoit', voit, S.etat !== 'entree'); pose('repP', a(LONG), S.etat === 'entree');
    pose('moiPied', S.etat === 'nuit' ? NN[0] : surChemin(S.etat === 'retour' ? 1 - kPied : kPied), ['pied', 'retour', 'nuit'].includes(S.etat));
    document.getElementById('repVoit').classList.toggle('avec-toi', S.etat === 'gare' || S.etat === 'rue'); }
  // nom de la rue de la prochaine manœuvre, posé au sol (calque de symboles dans l'app)
  const m = MAN.find(x => x.s > sCar + 2), lab = document.getElementById('lab');
  if (S.etat === 'entree' && m && m.sens !== 'arrivee') { const q = a(m.s + 6).project(cam), W = tel.offsetWidth, H = tel.offsetHeight, X = Math.min(W - 80, Math.max(S.support === 'tel' ? 70 : W * .45, (q.x + 1) / 2 * W)), Y = (1 - q.y) / 2 * H - 18;
    lab.textContent = m.rue; lab.style.left = X + 'px'; lab.style.top = Y + 'px'; lab.style.opacity = q.z < 1 && (S.support === "tel" ? Y > 200 && Y < H - 230 : X > W * .42 && Y > 60 && Y < H - 60) ? 1 : 0; } else lab.style.opacity = 0;
  requestAnimationFrame(rendre);
}
const TAILLE = { tel: [412, 917], telios: [402, 874], paysage: [917, 412], paysageios: [874, 402], aa: [800, 480], carplay: [800, 480] };
function dimension() {
  const t = TAILLE[S.support + (S.os === 'ios' && (S.support === 'tel' || S.support === 'paysage') ? 'ios' : '')] || TAILLE[S.support], [w, h] = t;
  tel.style.width = w + 'px'; tel.style.height = h + 'px';
  r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix();
}

// ——— interface
const WHY_SUPPORT = {
  paysage: ['Le téléphone en paysage', 'Consigne et heure à la porte en colonne à gauche, la route et la voiture à droite, décalées pour voir loin devant. Mêmes éléments, même ordre que debout.'],
  aa: ['Android Auto : le cadre de Google', 'La carte, la voiture et le trajet sont dessinés par Zelo. Le reste suit le modèle de navigation de Google : carte de manœuvre (1 ou 2 manœuvres, voies, fond de couleur libre), carte d\'heure d\'arrivée, au plus 4 actions en haut et 4 boutons de carte à droite. L\'heure d\'arrivée donnée est celle à la porte.'],
  carplay: ['CarPlay : le cadre d\'Apple', 'Seules les applis qui ont l\'autorisation « navigation » d\'Apple peuvent dessiner leur carte. Le panneau de manœuvre et les estimations du trajet sont ceux d\'Apple ; la barre du haut a au plus deux boutons de chaque côté. Cette autorisation est à demander, Apple peut la refuser.'],
};
const WHY = {
  entree: [['La dernière consigne, c\'est l\'entrée du parking', '« Entrée du parking Erlon · à droite », puis « à pied · 1 min ». Rien d\'autre en bas que l\'heure à la porte.']],
  gare: [['Garé, sans rien à faire', 'La place est enregistrée toute seule. Dans un parking connu, le niveau est celui de la dernière fois ; la première fois, la pastille dit « Niveau ? » et une ligne explique, une seule fois, comment Zelo le sait. Le rappel s\'annonce le temps d\'un message, puis disparaît.']],
  gare_old: [['', 'La place est enregistrée toute seule. Le niveau est déjà proposé (le dernier utilisé ici) : on ne le touche que s\'il est faux. Photo en un appui. Rappel, paiement, abonnement et accessibilité s\'appliquent d\'après les réglages, sans encombrer l\'écran.']],
  pied: [['Juste la porte', 'Le chemin, la distance, l\'heure à la porte. Parking Erlon : ascenseur, 11 places PMR, 5 niveaux, 1,90 m (site de Champagne Parc Auto, mis à jour le 12/11/2026). Il est sous la place, son centre à 54 m d\'Opéraims (OpenStreetMap) : « 1 min » tient ; la sortie piétonne exacte reste à relever sur place. Zelo ne dit pas si les places PMR sont libres : aucune donnée en temps réel ne le donne ; la carte mobilité inclusion ne rend pas gratuits les parkings à barrière. Après le coucher du soleil, une ligne dit si le chemin est éclairé (OpenStreetMap : place Drouet-d\'Erlon « lit=yes »). À l\'arrivée, une ligne rappelle où est la voiture.']],
  retour: [['Ce qu\'il faut savoir en revenant', 'Le niveau en grand, et la seule autre chose utile : ce qu\'il reste à payer, ou débrancher la voiture.']],
  nuit: [['Le soir, le bon chemin par défaut', 'Ici, la voiture est au parking Boulingrin, à 10 min du cinéma. Après le coucher du soleil (16 h 49 à Reims le 2 décembre), Zelo choisit seul les rues éclairées et fréquentées (OpenStreetMap), si le détour est faible. Pas de chiffres ni de comparaison à lire : une phrase suffit. On dit « éclairées », jamais « sûr ».']],
  rue: [['Dans la rue aussi', 'Le lieu, la règle qui compte maintenant, et partir. Le rappel du matin propose de payer dans l\'appli que tu utilises, parmi celles que la Ville accepte : EasyPark et PayByPhone (FAQ de reims.fr). La première fois, tu choisis, Zelo s\'en souvient. Sans appli : l\'horodateur le plus proche de la voiture (OpenStreetMap, 144 horodateurs relevés au centre de Reims ; la Ville ne publie pas leur position en données ouvertes). Il prend la carte bancaire, le sans contact et les pièces, sans rendre la monnaie, et demande la plaque (reims.fr, 7/01/2026). Voiture 100 % électrique : 2 h gratuites dans toute zone payante, après inscription sur reims.easypark.net ; Zelo le sait par un réglage (« Inscrite à la Ville »), sinon il affiche le tarif normal. Les jours de marché ne s\'affichent que si la rue en a un (liste de reims.fr, mise à jour le 2/11/2026 ; rien rue Buirette) ; la Ville ne publie ni le nettoyage ni les interdictions ponctuelles en données ouvertes, donc Zelo n\'en parle pas. Avec la carte mobilité inclusion « stationnement », la rue est gratuite et sans limite de durée (service-public.fr), pas de rappel. À Reims, la rue est payante du lundi au samedi de 9 h à 12 h et de 14 h à 19 h, gratuite le reste du temps, le dimanche et les jours fériés (reims.fr, 24/11/2026). Garé à 20 h 04, c\'est gratuit jusqu\'à 9 h demain : le rappel part à 8 h 45. L\'après-midi, c\'est 2 h au plus et le rappel part 15 min avant la fin.']],
};
const ICOS = {
  pompe: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M4 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M3 21h12M4 10h10M14 9h2a2 2 0 0 1 2 2v5a1.5 1.5 0 0 0 3 0V8l-3-3"/></svg>',
  partage: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M7 8l5-5 5 5M5 14v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"/></svg>',
  signal: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17v.5" stroke-linecap="round"/></svg>',
  p: '<svg width="22" height="22" viewBox="-12 -12 24 24"><rect x="-11" y="-11" width="22" height="22" rx="6" fill="var(--park)"/><path d="M-3.2 6.4V-6.4h4.1a3.8 3.8 0 0 1 0 7.7h-4.1" fill="none" stroke="#fff" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/></svg>',
  voix: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/></svg>',
};
let toastT = 0;
function toast(t) { const el = document.getElementById('toast'), f = document.querySelector('.feuille'); el.textContent = t; el.style.bottom = (f.offsetHeight + 12) + 'px'; el.classList.add('vu'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('vu'), 3200); }
function majUI() {
  tel.classList.toggle('ios', S.os === 'ios'); const m = nuitIci() ? 'nuit' : 'jour'; if (m !== S.moment) { S.moment = m; palFrom = { ...palCur }; palT0 = performance.now(); } tel.classList.toggle('nuit', S.moment === 'nuit'); tel.classList.toggle('grand', S.texte === 'grand');
  tel.dataset.etat = S.etat; tel.dataset.support = S.support;
  document.getElementById('actions').innerHTML = [
    ['pompe', 'Ajouter un arrêt', 'Carburant ou recharge sur le trajet'],
    ['partage', 'Partager l\'heure à la porte', 'Lien qui se met à jour en route'],
    ['signal', 'Signaler', 'Accident, bouchon, travaux'],
    ['p', 'Changer de parking', 'Erlon · 2 min à pied'],
    ['voix', 'Couper la voix', 'Les alertes restent'],
  ].map(([i, t, s]) => `<button class="act"><span class="ai">${ICOS[i]}</span><span><b>${t}</b><small>${s}</small></span></button>`).join('');
  altMesh.visible = false; majFeuille();
  if (S.etat === 'gare') toast(S.energie === 'electrique' ? 'Je te préviens à 80 % pour débrancher' : `Rappel à ${H('22 h 20')}, avant 2 h 30 de stationnement`);
  if (S.matin && S.etat === 'rue') { clearTimeout(toastT); document.getElementById('toast').classList.remove('vu'); }
  if (S.etat === 'rue' && !acc() && !S.matin) toast(S.quand === 'aprem' ? `Rappel à ${H('21 h 49')}, avant la fin des 2 h` : 'Rappel demain à 8 h 45');
  document.getElementById('why').innerHTML = WHY[S.etat].map(([t, p]) => `<h2>${t}</h2><p>${p}</p>`).join('');
  document.querySelectorAll('.seg[data-k]').forEach(g => g.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', g.dataset.k === 'connu' ? (b.dataset.v === 'oui') === S.connu : b.dataset.v === S[g.dataset.k] && (g.dataset.k !== 'etat' || (b.dataset.matin === '1') === S.matin))));
  if (S.etat === 'rapide') { const b = document.querySelector('.delai i'); b.style.animation = 'none'; void b.offsetWidth; b.style.animation = ''; }
  dimension(); dernierTrajet = -99;
}
function majBoutonRouler() {}
document.getElementById('poignee').onclick = () => {};
document.getElementById('fcorps').addEventListener('click', e => {
  if (e.target.closest('[data-expl]')) { S.expl = true; majFeuille(); }
  if (e.target.closest('[data-niv-edit]')) { S.editNiv = true; majFeuille(); }
  if (e.target.closest('[data-ok]')) { S.editNiv = false; S.connu = true; majFeuille(); }
  const st = e.target.closest('[data-pas]'); if (st) { S.niveau = Math.max(-6, Math.min(4, S.niveau + +st.dataset.pas)); majFeuille(); }
  if (e.target.closest('[data-photo]')) { S.photo = !S.photo; majFeuille(); }
  if (e.target.closest('[data-abonne]')) { S.abonne = !S.abonne; majFeuille(); }
  const ch = e.target.closest('[data-nuit]'); if (ch) { S.choixNuit = ch.dataset.nuit; majFeuille(); bandeau(); }
  if (e.target.closest('[data-horo]')) { S.horo = true; majUI(); return; }
  if (e.target.closest('[data-horo-retour]')) { S.horo = false; majUI(); return; }
  const ap = e.target.closest('[data-appli]'); if (ap) { S.appli = ap.dataset.appli; majFeuille(); toast(`${ap.firstChild.textContent} retenu · Réglages pour changer`); return; }
  if (e.target.closest('.go') && S.etat === 'gare') { S.etat = 'pied'; kPied = 0; majUI(); marche = true; tPied0 = performance.now(); } });
document.querySelectorAll('.seg[data-k]').forEach(g => g.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const k = g.dataset.k, v = b.dataset.v, mat = b.dataset.matin === '1'; if (S[k] === v && (k !== 'etat' || S.matin === mat)) return; S[k] = v; if (k === 'etat') { S.matin = mat; S.horo = false; }
  if (k === 'support' && S.support !== 'tel' && S.etat === 'feuille') S.etat = 'guidage';
  if (k === 'connu') S.connu = v === 'oui', S.expl = false;
  if (k === 'etat') { roule = false; marche = false; sCar = POS[v]; yawLisse = null; S.fiche = v === 'gare' && b.dataset.fiche === '1'; if (v === 'pied' || v === 'retour') kPied = .45; }
  majUI();
}));
document.getElementById('rouler').onclick = () => {
  S.etat = 'entree'; sCar = LONG - 140; yawLisse = null; majUI(); roule = true; tRoule = performance.now();
  const attendre = () => { if (roule) return setTimeout(attendre, 200);
    setTimeout(() => { S.etat = 'gare'; yawLisse = null; majUI();
      setTimeout(() => { S.etat = 'pied'; kPied = 0; majUI(); marche = true; tPied0 = performance.now(); }, 2600); }, 700); };
  attendre();
};


charger('/*M_ego*/').then(voiture => {
  voiture.traverse(o => { if (o.isMesh) o.material = EGO[ROLE(o.material.name)]; });
  ego.add(voiture);
  scene.add(...ville());
  appliquerPal(palCur); majUI(); majBoutonRouler(); requestAnimationFrame(rendre);
});
}
