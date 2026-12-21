{
// Guidage Zelo : le trajet cathédrale → Opéraims, sur la BD TOPO de l'IGN, rendu comme MapLibre pourra le rendre
// (bâtiments extrudés, chaussées en lignes, pas d'ombres portées, caméra ≤ 60° d'inclinaison, focale 37°).
const D = JSON.parse(document.getElementById('scene').textContent);
const V3 = THREE.Vector3, C = h => new THREE.Color(h);
const TRAVAUX = 830;   // travaux signalés sur la rue Jeanne-d'Arc (exemple)
// trajets de bascule, calculés sur les rues IGN depuis la position de la voiture ; parkings et hauteurs : OpenStreetMap
const BASC = {"joffre": {"p": [-254, -186, -270, -222, -278, -237, -314, -290, -327, -310, -334, -326, -338, -333, -342, -338, -346, -344, -378, -392, -399, -424, -406, -437, -408, -442, -414, -452, -414, -458, -415, -465, -394, -486, -387, -493, -383, -498, -386, -503, -386, -508, -379, -517, -317, -588, -260, -654, -266, -660, -261, -668, -259, -676, -260, -678, -265, -682, -253, -694, -219, -738, -237, -752, -243, -758, -248, -762, -242, -770, -250, -784, -253, -794, -255, -798, -257, -804, -259, -812, -261, -817, -262, -821, -268, -833, -264, -839, -260, -845, -255, -851, -252, -854, -248, -859, -244, -864, -242, -867, -238, -870, -233, -876, -228, -881, -223, -887, -216, -894, -210, -899, -207, -902, -203, -906, -199, -911, -195, -916, -191, -920, -188, -924, -184, -928, -180, -933, -176, -938, -170, -944, -165, -950, -160, -956, -155, -962, -149, -969, -144, -976, -137, -983, -135, -986, -132, -990, -126, -995, -121, -1002, -115, -1009, -110, -1015, -104, -1022, -98, -1029, -92, -1036, -86, -1042, -80, -1049, -75, -1056, -70, -1062, -64, -1068, -61, -1072, -59, -1074, -53, -1079, -48, -1084, -42, -1090, -37, -1096, -25, -1106], "dst": [-27, -1130]}, "cis": {"p": [-254, -186, -237, -149, -280, -126, -285, -123, -302, -115, -339, -96, -368, -82, -365, -76, -398, -58, -404, -56, -410, -53, -416, -50, -422, -46, -429, -42, -436, -38, -439, -37, -443, -35, -450, -31, -457, -27, -464, -23, -469, -20, -471, -19, -479, -15, -486, -11, -494, -7, -501, -2, -509, 2, -516, 6, -524, 10, -531, 14, -535, 17], "dst": [-494, 82]}, "buirette": {"p": [-254, -186, -270, -222, -278, -237, -222, -269, -192, -286, -160, -304, -187, -355, -189, -357, -210, -398, -217, -409, -201, -418, -184, -427, -172, -435, -176, -442, -198, -492], "dst": [-188, -480]}, "bouling": {"p": [-254, -186, -270, -222, -278, -237, -314, -290, -327, -310, -334, -326, -338, -333, -342, -338, -346, -344, -378, -392, -399, -424, -406, -437, -408, -442, -414, -452, -414, -458, -415, -465, -394, -486, -387, -493, -383, -498, -309, -582, -247, -655, -226, -679, -190, -721, -189, -722, -185, -727, -180, -734, -176, -739, -174, -740, -146, -775, -100, -832, -95, -838, -16, -926, -2, -943, 35, -986, 80, -1038, 96, -1049, 102, -1053, 116, -1062, 127, -1068, 142, -1075, 162, -1085, 169, -1087, 181, -1088, 250, -1092, 324, -1097, 325, -1103, 326, -1108, 327, -1115, 329, -1127, 320, -1128, 307, -1128], "dst": [289, -1119]}};
const AUTO_MS = 8000;
let vue = 0, accepte = false, minuteurAuto = null, minuteurVoix = null, voixFinie = false;
const VOIX_MS = 3500;   // durée de la phrase dite   // délai avant que le choix par défaut s'applique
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
  const pts = [], ws = []; const kw = 1 + 6 * vue; for (let u = s; u <= LONG; u += 2) { pts.push(aV(u)); ws.push(largA(u) * kw); } pts.push(aV(LONG)); ws.push(largA(LONG) * kw);
  trajetMesh = ruban(pts, ws, M.trajet, .09); M.trajet.opacity = .82; trajetMesh.visible = !accepte; scene.add(trajetMesh);
}
const ALT = []; for (let i = 0; i < D.alt.length; i += 2) ALT.push(new V3(D.alt[i], 0, D.alt[i + 1]));
const altMesh = ruban(ALT, 3.4, M.alt, .07); altMesh.visible = false; scene.add(altMesh);
let BP = [];
const ptsAlt = k => { const t = [], p = BASC[k].p; for (let i = 0; i < p.length; i += 2) t.push(new V3(p[i], 0, p[i + 1])); return t; };
const MPROP = new THREE.MeshBasicMaterial({ color: '#5f6b7c', toneMapped: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 });
let bascMesh = ruban(BP, 3.4, MPROP, .08); bascMesh.visible = false; scene.add(bascMesh);
function elargir() { const v = bascMesh.visible, m = bascMesh.material; scene.remove(bascMesh); bascMesh.geometry.dispose(); bascMesh = ruban(BP.length > 1 ? BP : [new V3(), new V3(0, 0, 1)], 3.4 * (1 + 6 * vue), m, .08); bascMesh.visible = v; scene.add(bascMesh); majTrajet(sCar); }
const lg = () => vue;
// trajet de bascule large, vu seulement par la caméra de l'encart (calque 1)
let bascOv = new THREE.Mesh(); const majBascOv = () => { scene.remove(bascOv); if (bascOv.geometry) bascOv.geometry.dispose(); bascOv = ruban(BP.length > 1 ? BP : [new V3(), new V3(0, 0, 1)], 22, MPROP, .08); bascOv.layers.set(1); scene.add(bascOv); };
const encartActif = () => S.ov === 'encart' && S.etat === 'parking' && !accepte && !!SCN().alt && (S.support === 'tel' || S.support === 'paysage');
let vueTr = 0;
const ERL = new V3(D.erlon[0], 0, D.erlon[1]);
let ALTP = new V3(), bascC = null, bascR = [0, 0];   // destination de bascule ; centre et étendue du cadre (voiture, Erlon, destination)
const camOv = new THREE.PerspectiveCamera(36.87, .75, 1, 9000); camOv.layers.enable(1);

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
const S = { texte: 'normal', signal: 'non', etat: 'parking', energie: 'essence', vehicule: 'voiture', toit: 'non', profil: 'standard', ov: 'animee', langue: 'fr', moment: 'nuit', os: 'android', support: 'tel' };
const POS = { parking: 400, autre: 400, verrouP: 400, danger: 470, confirme: 945, verrou: 515, secours: 240, meteo: 420 };
// secours sur la voie (#223), en agglomération : annonce à 100 m avec la consigne de l'art. R412-11-1, à 50 m avec un son,
// affichée jusqu'au passage (arrêté du 24 mars 2026, art. 5). Hors agglomération : 500 m et 100 m ; autoroute : 1 km, 400 m, 100 m.
const SECOURS = 420, SEUILS_S = [100, 50];
// brouillard sur le trajet (#209) : un tronçon renvoyé par POST /v1/route/conditions, annoncé 300 m avant dans cette scène de ville
const BROUILLARD = [760, 1100], AVANT_M = 300;
// ces deux situations se rejouent en roulant : [début, fin, vitesse en m/s]
const ANIME = { secours: [POS.secours, SECOURS + 40, 12], meteo: [POS.meteo, BROUILLARD[1] + 30, 22] };
let sonFait = false;
// son de la dernière annonce : le son propre à Zelo, deux notes descendantes, réservé aux secours (ici en WebAudio)
const bip = () => { try { const ac = new AudioContext(); [[880, 0], [660, .18]].forEach(([f, t]) => { const o = ac.createOscillator(), g = ac.createGain();
  o.frequency.value = f; g.gain.setValueAtTime(.0001, ac.currentTime + t); g.gain.exponentialRampToValueAtTime(.25, ac.currentTime + t + .02); g.gain.exponentialRampToValueAtTime(.0001, ac.currentTime + t + .16);
  o.connect(g).connect(ac.destination); o.start(ac.currentTime + t); o.stop(ac.currentTime + t + .18); }); } catch (_) {} };
// densité du brouillard sous la voiture : 0 hors du tronçon, 1 dedans, sur 60 m de transition
const brume = u => Math.max(0, Math.min(1, (u - BROUILLARD[0] + 30) / 60, (BROUILLARD[1] + 30 - u) / 60));
const ZONE = [440, 740];   // zone de danger d'exemple (environ 300 m), jamais un point précis
let recul = 0, tangLisse = 30, sCar = POS.parking, roule = false, tRoule = 0, yawLisse = null, palCur = { ...PAL.nuit }, palFrom = null, palT0 = 0;
const T0 = 19 * 60 + 57, DUREE = 8, PIED = 1;   // départ 19 h 57, 8 min de route, 1 min à pied (aperçu)
// scénario : mercredi 2 décembre ; il fait nuit dès 16 h 49 à Reims. « L'après-midi » rejoue le même trajet cinq heures plus tôt.
const DEC = () => S.moment === 'jour' ? -300 : 0;
const decale = t => DEC() ? t.replace(/\b(\d{1,2}):(\d\d)\b/g, (_, a, b) => hm(+a * 60 + +b + DEC())) : t;
const hm = m => { const t = Math.round(m); return `${Math.floor(t / 60)} h ${String(t % 60).padStart(2, '0')}`; };
const distTxt = d => d >= 1000 ? (d / 1000).toFixed(1).replace('.', ',') + ' km' : (d < 100 ? Math.max(10, Math.round(d / 10) * 10) : Math.round(d / 50) * 50) + ' m';
const ICO = {
  droite: '<path d="M8 40V22c0-6 4-10 10-10h14m0 0-8-8m8 8-8 8"/>',
  gauche: '<path d="M40 40V22c0-6-4-10-10-10H16m0 0 8-8m-8 8 8 8"/>',
  arrivee: '<path d="M24 42s-12-11-12-21a12 12 0 0 1 24 0c0 10-12 21-12 21z"/><circle cx="24" cy="21" r="4"/>',
  droit: '<path d="M24 40V10m0 0-9 9m9-9 9 9"/>',
};
const fleche = (sens, t = 44) => `<svg width="${t}" height="${t}" viewBox="0 0 48 48" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round">${ICO[sens] || ICO.droit}</svg>`;

// chaussée d'approche : celle sous le trajet 20 m avant la manœuvre, dans le même axe ; bande de voies seulement si elle en a 2 ou plus
const approche = m => { const p = a(m.s - 20), c = cap(m.s - 20); let best = null, bd = 4;
  for (const r of D.rues) { if (!r[1]) continue; const f = r[3];
    for (let i = 0; i + 3 < f.length; i += 2) { const ax = f[i], az = f[i + 1], dx = f[i + 2] - ax, dz = f[i + 3] - az, L2 = dx * dx + dz * dz || 1e-9, t = Math.max(0, Math.min(1, ((p.x - ax) * dx + (p.z - az) * dz) / L2)), d = Math.hypot(p.x - ax - dx * t, p.z - az - dz * t);
      const da = Math.abs(((Math.atan2(dx, dz) - c) * 180 / Math.PI + 450) % 180 - 90); if (d < bd && da > 60) { bd = d; best = r; } } }
  return best; };
const voiesIGN = m => { const r = approche(m); return r && r[2] >= 2 ? r : null; };
// phrase dite par la voix, affichée en sous-titre (annonces à 300 m et 80 m)
const dire = (m, d) => m.sens === 'arrivee' ? `Dans ${Math.round(d / 10) * 10} mètres, le parking Erlon est à droite.` : `Dans ${Math.round(d / 10) * 10} mètres, ${m.feu ? 'au feu, ' : ''}tourne à ${m.sens}, ${m.rue}.`;
let sousT = 0;
function bandeau() {
  const i = MAN.findIndex(m => m.s > sCar + 2), m = MAN[i], n = MAN[i + 1];
  const el = document.getElementById('man');
  if (!m) return;
  const d = m.s - sCar, rue = m.sens === 'arrivee' ? 'Parking Erlon · entrée à droite' : m.rue;
  const txt = m.sens === 'arrivee' ? L().arrivee : m.feu ? L().feu(L()[m.sens]) : L()[m.sens];
  const cle = m.s + m.sens;
  if (el.dataset.cle !== cle) { el.dataset.cle = cle; el.classList.remove('change'); void el.offsetWidth; el.classList.add('change'); }
  const st = document.getElementById('sousT');
  if (!roule) { const dit = S.etat === 'parking' && !accepte && !voixFinie && S.support !== 'aa' && S.support !== 'carplay'; st.hidden = !dit; if (dit) st.textContent = VOIX(); }
  else if ([300, 80].some(x => d <= x && d > x - 12) && performance.now() - sousT > 4000) { sousT = performance.now(); st.textContent = '« ' + dire(m, d) + ' »'; st.hidden = false; setTimeout(() => { if (roule) st.hidden = true; }, 3500); }
  // copies du bandeau pour l'écran de la voiture
  for (const id of ['aaI', 'cpI']) document.getElementById(id).innerHTML = fleche(m.sens, 52);
  for (const id of ['aaD', 'cpD']) document.getElementById(id).textContent = distTxt(d);
  for (const id of ['aaR', 'cpR']) document.getElementById(id).textContent = m.feu ? 'Au feu · ' + rue : rue;
  const pv = n && n.s - m.s < 260 ? (n.sens === 'arrivee' ? 'puis arrivée' : `puis ${n.rue}`) : '';
  document.getElementById('aaP').innerHTML = pv ? fleche(n.sens, 20) + `<span>${pv}</span>` : ''; document.getElementById('aaP').hidden = !pv;
  document.getElementById('manI').innerHTML = fleche(m.sens);
  document.getElementById('manD').textContent = distTxt(d); document.querySelector('.bandeau').classList.toggle('signal', S.signal === 'oui' && d < 120 && d > 15);
  document.getElementById('manR').textContent = `${txt} · ${rue}`;
  const puis = n && n.s - m.s < 260 ? (n.sens === 'arrivee' ? L().puisA : L().puis(L()[n.sens], n.rue)) : '';
  const p = document.getElementById('puis'); p.hidden = !puis || S.etat === 'rapide' || (d < 150 && !!voiesIGN(m)) || false;
  if (puis) p.innerHTML = fleche(n.sens, 20) + `<span>${puis}</span>`;
  // l'IGN donne le nombre de voies : la bande de voies n'apparaît que s'il y en a au moins deux
  const rueIGN = voiesIGN(m);
  const v = document.getElementById('voies'); v.hidden = !rueIGN || d > 300 || S.etat === 'rapide';
  if (!v.hidden) { const nb = Math.min(4, rueIGN[2]), cote = m.sens === 'gauche' ? 0 : nb - 1;
    v.innerHTML = Array.from({ length: nb }, (_, k) => `<span class="${k === cote ? 'cible' : ''}">${fleche(k === cote ? m.sens : 'droit', 22).replace('stroke="#fff"', k === cote ? 'stroke="var(--action)"' : 'stroke="#ffffffaa"')}</span>`).join(''); }
}
function feuilleBas() {
  const reste = Math.max(0, DUREE * (1 - sCar / LONG)), mtr = Math.max(0, LONG - sCar);
  for (const id of ['heureP', 'aaH', 'cpH']) document.getElementById(id).textContent = hm(T0 + DEC() + DUREE + PIED);
  for (const id of ['aaS', 'cpS']) document.getElementById(id).textContent = `${Math.max(1, Math.round(reste))} min · ${distTxt(mtr)}`;
  document.getElementById('resteP').textContent = `${Math.max(1, Math.round(reste))} min · ${distTxt(mtr)}`;
  document.getElementById('horloge').textContent = hm(T0 + DEC() + DUREE * sCar / LONG).replace(/\u00a0h\u00a0/, ':');
  { let v = null; for (const [u, x] of D.vmax) if (u <= sCar) v = x; const l = document.getElementById('lim'); l.hidden = !v; if (v) l.textContent = v; }
  document.getElementById('vit').textContent = roule || S.etat !== 'feuille' ? (sCar > LONG - 30 ? 12 : 31) : 31;
}

// ——— caméra de conduite : derrière la voiture, inclinaison 57°, la voiture dans le tiers bas
const CADRE = { tel: { dist: 100, x: 0, y: .53 }, paysage: { dist: 42, x: .2, y: .56 }, aa: { dist: 58, x: .17, y: .68 }, carplay: { dist: 58, x: .17, y: .68 } };
function poser() {
  const p = aV(sCar), y = cap(sCar);
  if (yawLisse === null) yawLisse = y; else yawLisse += (((y - yawLisse + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * .12;
  ego.position.copy(p); ego.rotation.y = yawLisse;
  const cible = p.clone().add(new V3(Math.sin(yawLisse), 0, Math.cos(yawLisse)).multiplyScalar(10 + 20 * recul));
  // caméra qui se relève à l'approche d'un virage, pour le garder visible (inclinaison toujours ≤ 60°)
  const prox = MAN.find(x => x.s > sCar + 2), dm = prox ? prox.s - sCar : 999, kv = Math.max(0, Math.min(1, (160 - dm) / 110));
  tangLisse += (30 + 2 * kv - tangLisse) * .08; recul += (kv - recul) * .08;
  const F = CADRE[S.support], ph = THREE.MathUtils.degToRad(tangLisse), dist = F.dist * (1 + .5 * recul), lac = yawLisse + Math.PI;
  cam.position.set(cible.x + Math.sin(lac) * Math.cos(ph) * dist, Math.sin(ph) * dist, cible.z + Math.cos(lac) * Math.cos(ph) * dist);
  if (!bascC) { const pts = [p, ERL, ALTP], xs = pts.map(q => q.x), zs = pts.map(q => q.z);
    const ex = Math.max(...xs) - Math.min(...xs), ez = Math.max(...zs) - Math.min(...zs);
    bascC = new V3((Math.min(...xs) + Math.max(...xs)) / 2, 0, (Math.min(...zs) + Math.max(...zs)) / 2 + ez * .3); bascC.x -= ex * .05; bascR = [ex, ez]; }
  tel.classList.toggle('large', vue > .3);
  const vueCible = S.etat === 'parking' && !accepte && !!SCN().alt && S.ov === 'animee' && (S.support === 'tel' || S.support === 'paysage') ? 1 : 0; vue += (vueCible - vue) * (reduce ? 1 : .035);
  if (vue > .002) {
    const c2 = cible.clone().lerp(bascC, vue), lac2 = lac + ((0 - lac + Math.PI * 3) % (Math.PI * 2) - Math.PI) * vue, dOv = (() => { const tv = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)), th = tv * cam.aspect; return Math.max(bascR[0] / 2 / th, bascR[1] * .8 / tv) * 1.25; })(), d2 = dist + (dOv - dist) * vue, ph2 = ph + (THREE.MathUtils.degToRad(50) - ph) * vue;
    cam.position.set(c2.x + Math.sin(lac2) * Math.cos(ph2) * d2, Math.sin(ph2) * d2, c2.z + Math.cos(lac2) * Math.cos(ph2) * d2);
    cam.lookAt(c2); if (Math.abs(lg() - vueTr) > .04) { vueTr = lg(); elargir(); } scene.fog.near = 180 + (d2 * 1.1 - 180) * vue; scene.fog.far = 520 + (d2 * 2.4 - 520) * vue; cam.far = 2000 + (d2 * 3 - 2000) * vue; cam.updateProjectionMatrix();
  } else { vue = 0; if (Math.abs(lg() - vueTr) > .04) { vueTr = lg(); elargir(); } cam.lookAt(cible); if (scene.fog.far !== 520) { scene.fog.near = 180; scene.fog.far = 520; cam.far = 2000; cam.updateProjectionMatrix(); } }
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
  if (roule) { const an = ANIME[S.etat]; sCar = Math.min(LONG, sCar + (now - tRoule) / 1000 * (an ? an[2] : 26)); tRoule = now;
    if (an && sCar >= an[1]) { sCar = an[0]; yawLisse = null; sonFait = false; } else if (!an && sCar >= LONG) { roule = false; majBoutonRouler(); } }
  if (palFrom) { const k = Math.min(1, (now - palT0) / (reduce ? 1 : 700)); palCur = mix(palFrom, PAL[S.moment], ease(k)); appliquerPal(palCur); if (k >= 1) palFrom = null; }
  if (Math.abs(sCar - dernierTrajet) > 2) { majTrajet(sCar); dernierTrajet = sCar; bandeau(); feuilleBas(); }
  poser();
  if (S.etat === 'meteo' && vue === 0) { const k = brume(sCar); if (k > 0) { scene.fog.near = 180 - 160 * k; scene.fog.far = 520 - 390 * k; } }
  r.render(scene, cam);
  if (encartActif() && bascC) {   // vue d'ensemble dans un encart, la caméra principale reste derrière la voiture
    const k = r.domElement.width / tel.offsetWidth, e = document.getElementById('encart').getBoundingClientRect(), t0 = tel.getBoundingClientRect();
    const x = (e.left - t0.left) * k, y = (t0.bottom - e.bottom) * k, w = e.width * k, h = e.height * k;
    camOv.aspect = e.width / e.height; const tv = Math.tan(THREE.MathUtils.degToRad(camOv.fov / 2)), dO = Math.max(bascR[0] / 2 / (tv * camOv.aspect), bascR[1] * .62 / tv) * 1.3;
    const c0 = bascC.clone(); c0.z -= bascR[1] * .3; const ph0 = THREE.MathUtils.degToRad(62);
    camOv.position.set(c0.x, Math.sin(ph0) * dO, c0.z + Math.cos(ph0) * dO); camOv.lookAt(c0); camOv.far = dO * 3; camOv.updateProjectionMatrix();
    const fn = scene.fog.near, ff = scene.fog.far; scene.fog.near = dO * 1.2; scene.fog.far = dO * 2.6;
    r.setScissorTest(true); r.setScissor(x, y, w, h); r.setViewport(x, y, w, h); r.render(scene, camOv);
    r.setScissorTest(false); r.setViewport(0, 0, r.domElement.width / r.getPixelRatio(), r.domElement.height / r.getPixelRatio()); scene.fog.near = fn; scene.fog.far = ff; }
  { const dT = TRAVAUX - sCar, rt = document.getElementById('repT'), q = a(TRAVAUX).project(cam), W = tel.offsetWidth, H = tel.offsetHeight, X = (q.x + 1) / 2 * W, Y = (1 - q.y) / 2 * H;
    rt.style.left = X + 'px'; rt.style.top = Y + 'px'; rt.style.opacity = dT > 0 && q.z < 1 && X > 0 && X < W && Y > 0 && Y < H - 160 ? 1 : 0;
    for (const [id, u, on] of [['repS', SECOURS, S.etat === 'secours'], ['repM', BROUILLARD[0], S.etat === 'meteo']]) {
      const el = document.getElementById(id), q2 = a(u).project(cam), X2 = (q2.x + 1) / 2 * W, Y2 = (1 - q2.y) / 2 * H;
      el.style.left = X2 + 'px'; el.style.top = Y2 + 'px'; el.style.opacity = on && u > sCar && q2.z < 1 && X2 > 0 && X2 < W && Y2 > 0 && Y2 < H - 160 ? 1 : 0; }
    const pill = document.getElementById('danger'), auto = S.support === 'aa' || S.support === 'carplay';
    let html = '', carte = null;
    if (S.etat === 'danger') { const reste = Math.max(0, ZONE[1] - sCar), k = Math.min(1, Math.max(0, (sCar - ZONE[0]) / (ZONE[1] - ZONE[0])));
      html = `<span class="ai">${ICON_ZONE}</span><span><b>${L().zone} · ${distTxt(reste)}</b><span class="zp"><i style="width:${(100 * k).toFixed(0)}%"></i></span></span>`; }
    else if (S.etat === 'secours') { const reste = SECOURS - sCar;
      if (reste > SEUILS_S[0]) sonFait = false;
      if (reste > 0 && reste <= SEUILS_S[0]) { html = `<span class="ai">${ICON_SECOURS}</span><span><b>${L().secours} · ${distTxt(reste)}</b><small>${L().consigne}</small></span>`; carte = [L().secours, `${distTxt(reste)} · ${L().ralentis}`]; }
      if (reste > 0 && reste <= SEUILS_S[1] && !sonFait && roule) { sonFait = true; bip(); const st = document.getElementById('sousT'); sousT = performance.now(); st.textContent = L().voixS; st.hidden = false; setTimeout(() => { st.hidden = true; }, 3500); } }
    else if (S.etat === 'meteo') { const avant = BROUILLARD[0] - sCar, lgz = BROUILLARD[1] - BROUILLARD[0];
      if (avant > 0 && avant <= AVANT_M) { html = `<span class="ai">${ICON_BROUILLARD}</span><span><b>${L().brouillard} ${L().dans(distTxt(avant))}</b><small>${L().sur(distTxt(lgz))}</small></span>`; carte = [L().brouillard, `${L().dans(distTxt(avant))} · ${L().sur(distTxt(lgz))}`]; }
      else if (avant <= 0 && sCar < BROUILLARD[1]) { const k = (sCar - BROUILLARD[0]) / lgz;
        html = `<span class="ai">${ICON_BROUILLARD}</span><span><b>${L().brouillard} · ${L().encore(distTxt(BROUILLARD[1] - sCar))}</b><span class="zp"><i style="width:${(100 * k).toFixed(0)}%"></i></span></span>`; carte = [L().brouillard, L().encore(distTxt(BROUILLARD[1] - sCar))]; } }
    pill.className = 'danger ' + S.etat; pill.hidden = !html || auto; if (!pill.hidden && pill.dataset.h !== html) { pill.innerHTML = html; pill.dataset.h = html; }
    if (S.etat === 'secours' || S.etat === 'meteo') { const c = carte ? `<b>${carte[0]}</b><span>${carte[1]}</span>` : '';
      for (const id of ['aaN', 'cpN']) { const el = document.getElementById(id); if (el.dataset.h !== c) { el.innerHTML = c; el.dataset.h = c; } el.style.visibility = c ? '' : 'hidden'; } }
    else for (const id of ['aaN', 'cpN']) { const el = document.getElementById(id); el.style.visibility = ''; delete el.dataset.h; }
    if (S.etat === 'verrou' || S.etat === 'verrouP') majVerrou();
    { const enc = encartActif(), e = document.getElementById('encart'), t0 = tel.getBoundingClientRect(), er = e.getBoundingClientRect();
      for (const [id, q0] of [['mkE', ERL], ['mkB', ALTP], ['mkV', aV(sCar)]]) { const el = document.getElementById(id), q = q0.clone().project(enc ? camOv : cam);
        const X = enc ? er.left - t0.left + (q.x + 1) / 2 * er.width : (q.x + 1) / 2 * W, Y = enc ? er.top - t0.top + (1 - q.y) / 2 * er.height : (1 - q.y) / 2 * H;
        const dm = id === 'mkV' ? 0 : el.offsetWidth / 2 + 8, Xc = enc ? X : Math.min(W - dm, Math.max(dm, X)); el.style.left = Xc + 'px'; el.style.top = Y + 'px'; el.classList.toggle('mini', enc); el.style.opacity = (enc || vue > .5) && SCN().alt && q.z < 1 && X > 0 && X < W && Y > 0 && Y < H ? 1 : 0; } }
    if (!pill.hidden) { const bd = document.querySelector('.bandeau'); document.querySelector('.sous-bandeau').style.top = (bd.offsetTop + bd.offsetHeight + 10) + 'px'; } }
  { const W = tel.offsetWidth, H = tel.offsetHeight, prochains = D.feux.filter(u => u > sCar + 5 && u - sCar < 250).slice(0, 2);
    document.querySelectorAll('.feu').forEach((el, i) => { const u = prochains[i]; if (u === undefined) { el.style.opacity = 0; return; }
      const q = aV(u).add(new V3(0, 0, 0)).project(cam), X = (q.x + 1) / 2 * W, Y = (1 - q.y) / 2 * H;
      el.style.left = X + 'px'; el.style.top = Y + 'px'; el.style.opacity = q.z < 1 && Y > 200 && Y < H - 200 && X > 0 && X < W ? 1 : 0; }); }
  // nom de la rue de la prochaine manœuvre, posé au sol (calque de symboles dans l'app)
  const m = MAN.find(x => x.s > sCar + 2), lab = document.getElementById('lab');
  if (m && m.sens !== 'arrivee') { const q = a(m.s + 6).project(cam), W = tel.offsetWidth, H = tel.offsetHeight, X = Math.min(W - 80, Math.max(S.support === 'tel' ? 70 : W * .45, (q.x + 1) / 2 * W)), Y = (1 - q.y) / 2 * H - 18;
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
  aa: ['Android Auto : le cadre de Google', 'Les notifications passent par l\'alerte d\'Android Auto : un titre, une ligne, deux boutons au plus, avec un délai. La carte, la voiture et le trajet sont dessinés par Zelo. Le reste suit le modèle de navigation de Google : carte de manœuvre (1 ou 2 manœuvres, voies, fond de couleur libre), carte d\'heure d\'arrivée, au plus 4 actions en haut et 4 boutons de carte à droite. L\'heure d\'arrivée donnée est celle à la porte.'],
  carplay: ['CarPlay : le cadre d\'Apple', 'Les notifications passent par l\'alerte de navigation de CarPlay, sous le panneau de manœuvre. Seules les applis qui ont l\'autorisation « navigation » d\'Apple peuvent dessiner leur carte. Le panneau de manœuvre et les estimations du trajet sont ceux d\'Apple ; la barre du haut a au plus deux boutons de chaque côté. Cette autorisation est à demander, Apple peut la refuser.'],
};
const WHY = {
  parking: [
    ['Zelo décide, tu peux annuler', 'Le parking choisi vient d\'être complet, ou ta borne prise : par défaut, Zelo passe au parking le plus proche de la porte qui te convient. La voix le dit, « sauf si tu gardes Erlon », et le décompte remplit le bouton « OK » : sans rien faire, la bascule a lieu en 8 s.'],
    ['Ton véhicule, ta hauteur', 'La voiture en 3D est la tienne : berline, SUV haut, utilitaire, camping-car ou camion. Sa hauteur choisit le parking de repli : Erlon est limité à 1,90 m (OpenStreetMap), Joffre à 2,10 m ; un camping-car va à l\'aire du Centre international de séjour. Un coffre de toit ou des vélos ajoutent 45 cm : un SUV chargé ne passe plus à Joffre, ni à Boulingrin (portique à 2,00 m) : Zelo l\'envoie vers les places en voirie, sans limite de hauteur. Zelo garde 5 cm de marge sous la barre et ne propose jamais un parking trop bas ; un camion, lui, est guidé vers les places poids lourds à 5 km, bandeau compris ; si tu en as choisi un toi-même, il te le dit avant l\'entrée, sans bouton « Garder » puisque tu ne passerais pas.'],
    ['Ce qui compte pour toi', 'Avec le profil fauteuil, la carte annonce des places adaptées (Buirette en a, OpenStreetMap). Après le coucher du soleil (16 h 49 le 2 décembre), Zelo préfère un parking couvert ou éclairé, et le dit : « Buirette · couvert » (parking à étages, OpenStreetMap). Buirette a la même grille qu\'Erlon (Champagne Parc Auto, `tarifs.json`) : « même tarif » le dit en deux mots, pour qu\'on ne craigne pas de payer plus.'],
    ['Voir avant de changer, sans surprise', 'Par défaut la carte recule doucement, nord en haut : ta voiture, Erlon barré, le parking de repli et le trajet en gris. Si ce mouvement te gêne, la vue d\'ensemble tient dans un encart, assez grand pour lire le nom du parking de repli, et la caméra reste derrière ta voiture (réglage).'],
    ['Dans ta langue', 'La carte, la voix, le bandeau et la fiche suivent la langue du téléphone : français, anglais ou allemand pour commencer, les visiteurs les plus nombreux à Reims.'],
  ],
  danger: [
    ['Ce que la loi permet', 'Jamais « radar » ni « police » (art. R413-15) : seulement « Zone de danger » sur une longueur, environ 300 m en ville. La pastille, sous le bandeau, dit ce qui reste ; la barre avance, le compteur de vitesse s\'entoure d\'ambre.'],
    ['Visuel, sans voix', 'Une zone de danger n\'exige aucune action : pas de son, pas de bouton. Une fois par trajet, et plus du tout sur un trajet quotidien déjà connu.'],
  ],
  confirme: [
    ['Un appui, au bon moment', 'Une fois les travaux passés, Zelo attend que le virage suivant soit fait et qu\'aucune manœuvre ne soit à moins de 150 m, puis demande s\'ils sont toujours là. Deux gros boutons ; ou la voix. Sans réponse, la carte disparaît et rien n\'est envoyé.'],
    ['C\'est ce qui garde la carte juste', 'Une confirmation prolonge le signalement, deux « Non » le font disparaître. La réponse part sans nom, sans compte.'],
  ],
  autre: [
    ['Le même message, là où tu es', 'Si une autre app est ouverte, le parking complet arrive en notification en haut de l\'écran, avec la même phrase et les mêmes boutons sur Android. Sur iOS, la bannière n\'a pas de bouton : la toucher ouvre Zelo, et sans rien faire la bascule a lieu.'],
    ['Le guidage reste visible', 'La distance de la prochaine manœuvre reste dans la barre d\'état (Android) ou la Dynamic Island (iOS), et la voix continue.'],
  ],
  secours: [
    ['Priorité aux secours, aux distances de la loi', 'L\'arrêté du 24 mars 2026 (art. 5) impose aux services d\'information routière d\'annoncer en priorité des secours ou une zone d\'accident non sécurisée : en ville à 100 m puis 50 m, hors agglomération à 500 m puis 100 m, sur autoroute à 1 km, 400 m puis 100 m. Zelo classe la route sous la voiture (`POST /v1/road`) pour choisir les seuils.'],
    ['Consigne d\'abord, son à la fin', 'La première annonce rappelle la consigne de l\'art. R412-11-1 : ralentir, changer de voie si c\'est possible, sinon s\'écarter dans sa voie. La dernière s\'accompagne de la voix et du son propre à Zelo : deux notes descendantes, courtes, qui ne servent qu\'aux secours, pour qu\'on les reconnaisse sans regarder. Entre les deux, l\'alerte reste affichée sous le bandeau jusqu\'à ce que la voiture passe à hauteur des secours : jamais une annonce de trop (`utils/annonces.ts`).'],
    ['Rouge, pas ambre', 'C\'est la seule alerte rouge du guidage : elle demande d\'agir. Pas de bouton à toucher en roulant. Source : les signalements « accident » confirmés, puis les données du point d\'accès national (#170).'],
  ],
  meteo: [
    ['La météo du trajet, pas celle de la ville', 'Au calcul du trajet, Zelo demande à l\'API les tronçons dangereux (`POST /v1/route/conditions`) : brouillard, neige, verglas, pluie forte, un point tous les 2 km, dans le cache partagé de /v1/conditions. Un repère gris est posé sur la route au début du tronçon.'],
    ['Dans combien, sur combien', 'À l\'approche : sur route, première annonce 3 km avant le tronçon ; ici en ville, 300 m (« Brouillard dans 300 m, sur 340 m »). Dans le tronçon, la barre avance. Pas de son : aucune action n\'est exigée.'],
    ['La caméra prime, rien n\'est inventé', 'Quand la caméra juge la visibilité réduite (ADR 0016), l\'alerte devient « Brouillard » tout court. Si Open-Meteo ne répond pas, rien ne s\'affiche.'],
  ],
  verrouP: [
    ['La carte de suivi porte la décision', 'Téléphone verrouillé, la même carte de suivi affiche le parking complet et ses deux boutons, sans déverrouiller. Le choix par défaut s\'applique de la même façon.'],
  ],
  verrou: [
    ['Le guidage continue, téléphone verrouillé', 'Sur iOS, une Activité en direct (écran verrouillé et Dynamic Island) ; sur Android, une notification Material de guidage en cours, claire le jour, avec la distance dans une pastille de la barre d\'état. La prochaine manœuvre, l\'heure à la porte, la progression.'],
    ['Pas de notification de plus', 'Les autres informations attendent que l\'app soit ouverte, sauf si elles demandent une action : un parking complet s\'affiche alors dans cette même carte.'],
  ],
};
const ICOS = {
  pompe: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M4 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M3 21h12M4 10h10M14 9h2a2 2 0 0 1 2 2v5a1.5 1.5 0 0 0 3 0V8l-3-3"/></svg>',
  partage: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M7 8l5-5 5 5M5 14v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"/></svg>',
  signal: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17v.5" stroke-linecap="round"/></svg>',
  p: '<svg width="22" height="22" viewBox="-12 -12 24 24"><rect x="-11" y="-11" width="22" height="22" rx="6" fill="var(--park)"/><path d="M-3.2 6.4V-6.4h4.1a3.8 3.8 0 0 1 0 7.7h-4.1" fill="none" stroke="#fff" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/></svg>',
  voix: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/></svg>',
};
const ICON_SECOURS = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 18v-6a5 5 0 0 1 10 0v6M5 21h14M12 3v2M4.2 6.2l1.4 1.4M19.8 6.2l-1.4 1.4"/></svg>';
const ICON_BROUILLARD = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M4 9h16M2 13h20M5 17h14M8 21h8"/><path d="M8 5h8"/></svg>';
const ICON_ZONE = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"><path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17v.5" stroke-linecap="round"/></svg>';
const ICON_P = '<svg width="20" height="20" viewBox="-12 -12 24 24"><path d="M-3.2 6.4V-6.4h4.1a3.8 3.8 0 0 1 0 7.7h-4.1" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/></svg>';
const ICON_EV = '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M13 2 4 14h7l-1 8 9-12h-7z"/></svg>';
const ICON_TRAV = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"><path d="M4 20h16M6 20l3-12h6l3 12M9.5 12h5"/></svg>';
// ——— langues : la carte de notification, la voix, le bandeau et la fiche suivent la langue du téléphone
const LG = {
  fr: { garder: 'Garder Erlon', ok: 'Y aller', non: 'Non', oui: 'Oui', porte: 'à la porte', libres: n => `${n} libres`, maint: 'maintenant', guid: 'Guidage',
    droite: 'À droite', gauche: 'À gauche', feu: s => `Au feu, ${s.toLowerCase()}`, arrivee: 'Arrivée', puis: (s, r) => `puis ${s.toLowerCase()}, ${r}`, puisA: 'puis arrivée au parking',
    zone: 'Zone de danger', trav: 'Travaux toujours là ?', travS: 'Rue Jeanne-d\'Arc, que tu viens de passer', travV: 'Ou dis « oui » ou « non »', prise: 'borne prise', complet: 'complet', erlonLibres: ' · 2 min à pied',
    secours: 'Secours sur la voie', consigne: 'Ralentis, change de voie si tu peux, sinon écarte-toi dans ta voie', ralentis: 'ralentis', voixS: '« Secours sur la voie, à 50 mètres. Ralentis. »',
    brouillard: 'Brouillard', dans: d => `dans ${d}`, sur: d => `sur ${d}`, encore: d => `encore ${d}` },
  en: { garder: 'Keep Erlon', ok: 'Go there', non: 'No', oui: 'Yes', porte: 'at the door', libres: n => `${n} free`, maint: 'now', guid: 'Navigation',
    droite: 'Turn right', gauche: 'Turn left', feu: s => `At the light, ${s.toLowerCase()}`, arrivee: 'Arrive', puis: (s, r) => `then ${s.toLowerCase()}, ${r}`, puisA: 'then arrive at the car park',
    zone: 'Danger zone', trav: 'Roadworks still there?', travS: 'Rue Jeanne-d\'Arc, just passed', travV: 'Or say "yes" or "no"', prise: 'charger taken', complet: 'full', erlonLibres: ' · 2 min walk',
    secours: 'Emergency vehicles ahead', consigne: 'Slow down, change lanes if you can, otherwise keep clear within your lane', ralentis: 'slow down', voixS: '"Emergency vehicles ahead, in 50 metres. Slow down."',
    brouillard: 'Fog', dans: d => `in ${d}`, sur: d => `for ${d}`, encore: d => `${d} left` },
  de: { garder: 'Erlon behalten', ok: 'Hinfahren', non: 'Nein', oui: 'Ja', porte: 'an der Tür', libres: n => `${n} frei`, maint: 'jetzt', guid: 'Navigation',
    droite: 'Rechts abbiegen', gauche: 'Links abbiegen', feu: s => `An der Ampel ${s.replace(' abbiegen', '').toLowerCase()}`, arrivee: 'Ankunft', puis: (s, r) => `dann ${s.replace(' abbiegen', '').toLowerCase()}, ${r}`, puisA: 'dann Ankunft am Parkhaus',
    zone: 'Gefahrenbereich', trav: 'Baustelle noch da?', travS: 'Rue Jeanne-d\'Arc, gerade passiert', travV: 'Oder sag „ja“ oder „nein“', prise: 'Ladesäule belegt', complet: 'voll', erlonLibres: ' · 2 Min. zu Fuß',
    secours: 'Rettungskräfte auf der Fahrbahn', consigne: 'Langsamer, Spur wechseln wenn möglich, sonst in deiner Spur Abstand halten', ralentis: 'langsamer', voixS: '„Rettungskräfte auf der Fahrbahn, in 50 Metern. Langsamer.“',
    brouillard: 'Nebel', dans: d => `in ${d}`, sur: d => `auf ${d}`, encore: d => `noch ${d}` } };
const L = () => LG[S.langue];
// véhicules : hauteur (profil de la voiture) et parking de repli qui l'accepte
const VEH = { voiture: { h: 1.45 }, suv: { h: 1.70 }, utilitaire: { h: 1.97 }, campingcar: { h: 2.90 }, camion: { h: 3.70 } };
const REPLI = {
  buirette: { nom: 'Buirette', heure: '20 h 06', reste: '5 min · 430 m', mrk: { fr: 'Buirette · 87', en: 'Buirette · 87', de: 'Buirette · 87' }, man: ['50 m', 'droite', 'Rue de Thillois'] },
  joffre: { nom: 'Joffre', heure: '20 h 12', reste: '6 min · 1,2 km', mrk: { fr: 'Joffre · 2,10 m', en: 'Joffre · 2.10 m', de: 'Joffre · 2,10 m' }, man: ['320 m', 'droite', 'Bd du Général Leclerc'] },
  bouling: { nom: 'Voirie, Boulingrin', heure: '20 h 15', reste: '8 min · 1,4 km', mrk: { fr: 'Voirie · sans limite', en: 'Street · no height limit', de: 'Straße · ohne Höhenlimit' }, man: ['320 m', 'droite', 'Bd du Général Leclerc'] },
  cis: { nom: 'Aire camping-cars', heure: '20 h 15', reste: '2 min · 390 m', mrk: { fr: 'Aire · 7 places', en: 'Motorhome area · 7', de: 'Stellplatz · 7' }, man: ['40 m', 'droite', 'Rue de Vesle'] } };
// le scénario dépend du véhicule (hauteur), de l'énergie et du profil
const SCN = () => { const c = SCN0(); c.s = decale(c.s); c.fin = { ...c.fin, heure: decale(c.fin.heure) }; return c; };
const SCN0 = () => {
  const v = S.vehicule, ev = S.energie === 'electrique', f = S.profil === 'fauteuil', lg = S.langue;
  if (v === 'camion') return { ic: ICON_P, cls: 'p', alt: null, un: true,
    t: { fr: 'Pas de parking pour ton camion ici', en: 'No car park for your truck here', de: 'Kein Parkplatz für deinen Lkw hier' }[lg],
    s: { fr: 'Places poids lourds à 5 km · 20 h 21', en: 'Truck parking 5 km away · 20 h 21', de: 'Lkw-Parkplätze in 5 km · 20 h 21' }[lg],
    v: { fr: '« Pas de parking pour ton camion près d\'Erlon. On va au parking poids lourds, à cinq kilomètres. »', en: '"No car park for your truck near Erlon. Heading to the truck parking, five kilometres away."', de: '„Kein Parkplatz für deinen Lkw bei Erlon. Wir fahren zum Lkw-Parkplatz, fünf Kilometer entfernt.“' }[lg],
    eM: ' · 1,90 m', fin: { heure: '20 h 21', reste: '9 min · 5,1 km', chip: ['Parking poids lourds', ' · 12 places'] } };
  // hauteur réelle : celle du véhicule, plus le coffre de toit ou les vélos ; 5 cm de marge sous la barre
  const H = VEH[v].h + (S.toit === 'oui' ? .45 : 0), passe = lim => H + .05 <= lim;
  if (v === 'campingcar' || !passe(1.90)) { const a = v === 'campingcar' ? 'cis' : passe(2.10) ? 'joffre' : 'bouling', R = REPLI[a];
    const qui = S.toit === 'oui' ? { fr: 'avec ton coffre de toit', en: 'with your roof box', de: 'mit deiner Dachbox' }[lg]
      : { fr: 'pour ' + { suv: 'ton SUV', utilitaire: 'ton utilitaire', campingcar: 'ton camping-car', voiture: 'ta voiture' }[v], en: 'for ' + { suv: 'your SUV', utilitaire: 'your van', campingcar: 'your motorhome', voiture: 'your car' }[v], de: 'für ' + { suv: 'deinen SUV', utilitaire: 'deinen Transporter', campingcar: 'dein Wohnmobil', voiture: 'dein Auto' }[v] }[lg];
    const vers = { cis: { fr: 'aire camping-cars', en: 'motorhome area', de: 'Wohnmobil-Stellplatz' }, joffre: { fr: 'on va à Joffre, 2,10 m', en: 'going to Joffre, 2.10 m', de: 'nach Joffre, 2,10 m' }, bouling: { fr: 'places en voirie près du Boulingrin', en: 'street parking near Boulingrin', de: 'Straßenparkplätze am Boulingrin' } }[a][lg];
    const nomP = { cis: { fr: 'à l\'aire de camping-cars', en: 'the motorhome area', de: 'zum Wohnmobil-Stellplatz' }, joffre: { fr: 'au parking Joffre', en: 'Joffre car park', de: 'zum Parkplatz Joffre' }, bouling: { fr: 'aux places en voirie près du Boulingrin', en: 'to street parking near Boulingrin', de: 'zu den Straßenparkplätzen am Boulingrin' } }[a][lg];
    return { ic: ICON_P, cls: 'p', alt: a, un: true,
      t: { fr: `Trop bas ${qui}`, en: `Too low ${qui}`, de: `Zu niedrig ${qui}` }[lg],
      s: `${lg === 'en' ? 'Erlon 1.90 m' : 'Erlon 1,90 m'} · ${vers} · ${R.heure}`,
      v: { fr: `« Le parking Erlon est trop bas ${qui}. On va ${nomP}. »`, en: `"Erlon car park is too low ${qui}. Heading to ${nomP}."`, de: `„Das Parkhaus Erlon ist zu niedrig ${qui}. Wir fahren ${nomP}.“` }[lg],
      eM: lg === 'en' ? ' · 1.90 m' : ' · 1,90 m', fin: { heure: R.heure, reste: R.reste, chip: [{ cis: 'Aire camping-cars', joffre: 'Parking Joffre', bouling: 'Voirie, Boulingrin' }[a], { cis: ' · 7 places', joffre: ' · 2,10 m max', bouling: ' · sans limite de hauteur' }[a]] } }; }
  const soir = S.moment === 'nuit' && !ev && !f, info = soir ? { fr: 'couvert, même tarif', en: 'covered, same price', de: 'überdacht, gleicher Preis' }[lg] : ev ? { fr: '2 bornes libres', en: '2 chargers free', de: '2 Ladesäulen frei' }[lg] : f ? { fr: 'places adaptées', en: 'accessible spaces', de: 'Behindertenplätze' }[lg] : { fr: '87 places, même tarif', en: '87 spaces, same price', de: '87 Plätze, gleicher Preis' }[lg];
  return { ic: ev ? ICON_EV : ICON_P, cls: ev ? 'ev' : 'p', alt: 'buirette',
    t: ev ? { fr: 'Ta borne vient d\'être prise', en: 'Your charger was just taken', de: 'Deine Ladesäule ist gerade belegt' }[lg] : { fr: 'Parking Erlon complet', en: 'Erlon car park is full', de: 'Parkhaus Erlon ist voll' }[lg],
    s: { fr: `On va à Buirette · ${info} · 20 h 06`, en: `Going to Buirette · ${info} · 20 h 06`, de: `Nach Buirette · ${info} · 20 h 06` }[lg],
    v: ev ? { fr: '« Ta borne vient d\'être prise. On va au parking Buirette, sauf si tu gardes Erlon. »', en: '"Your charger was just taken. Heading to Buirette car park, unless you keep Erlon."', de: '„Deine Ladesäule ist gerade belegt. Wir fahren zum Parkhaus Buirette, außer du behältst Erlon.“' }[lg]
          : { fr: '« Le parking Erlon est complet. On va au parking Buirette, sauf si tu gardes Erlon. »', en: '"Erlon car park is full. Heading to Buirette car park, unless you keep Erlon."', de: '„Das Parkhaus Erlon ist voll. Wir fahren zum Parkhaus Buirette, außer du behältst Erlon.“' }[lg],
    eM: ' · ' + (ev ? L().prise : L().complet), fin: { heure: '20 h 06', reste: '5 min · 430 m', chip: ['Parking Buirette', ' · ' + (ev ? L().libres(2) : L().libres(87))] } };
};
// une seule notification à la fois ; titre, ligne, boutons (le dernier est le choix par défaut, pris à la fin du décompte)
const NOTIF = () => { const c = SCN(), l = L();
  return ({ parking: { ic: c.ic, cls: c.cls, t: c.t, s: c.s, b: c.un ? [l.ok] : [l.garder, l.ok], car: [c.t, c.s] },
    confirme: { ic: ICON_TRAV, cls: '', t: l.trav, s: l.travS, b: [l.non, l.oui], deux: true, voix: l.travV, car: [l.trav, 'Rue Jeanne-d\'Arc'] },
    danger: { car: [l.zone, '300 m'] }, secours: { car: [l.secours, '100 m'] }, meteo: { car: [l.brouillard, '300 m'] } })[{ autre: 'parking', verrouP: 'parking' }[S.etat] || S.etat]; };
function majNotif() {
  clearTimeout(minuteurAuto); clearTimeout(minuteurVoix); accepte = false; delete tel.dataset.bascule; dernierTrajet = -99;
  const pc = document.querySelector('.pchip'); pc.querySelector('b').textContent = 'Parking Erlon'; pc.lastChild.textContent = L().erlonLibres;
  document.querySelector('.feuille .s b').textContent = L().porte;
  const sc = SCN(); document.getElementById('mkE').lastChild.textContent = sc.eM;
  if (sc.alt) { BP = ptsAlt(sc.alt); const d = BASC[sc.alt].dst; ALTP.set(d[0], 0, d[1]); document.getElementById('mkB').lastChild.textContent = sc.alt === 'buirette' && S.moment === 'nuit' && S.energie !== 'electrique' && S.profil !== 'fauteuil' ? { fr: 'Buirette · couvert', en: 'Buirette · covered', de: 'Buirette · überdacht' }[S.langue] : REPLI[sc.alt].mrk[S.langue]; } else BP = [];
  bascC = null; vueTr = -1; majBascOv();
  bascMesh.material = MPROP; MPROP.color.set(S.moment === 'nuit' ? '#9aa3b2' : '#5f6b7c'); bascMesh.visible = S.etat === 'parking' && !!sc.alt; if (trajetMesh) trajetMesh.visible = true;
  const st = document.getElementById('sousT'); st.hidden = !(S.etat === 'parking' && S.support !== 'aa' && S.support !== 'carplay'); st.textContent = sc.v;
  majAutre();
  voixFinie = false; if (S.etat === 'parking') { minuteurAuto = setTimeout(() => basculer(true), AUTO_MS); minuteurVoix = setTimeout(() => { voixFinie = true; st.hidden = true; }, VOIX_MS); }
  const n = NOTIF(); if (!n) return;
  if (n.t) {
    const i = document.getElementById('nI'); i.className = 'ai ' + n.cls; i.innerHTML = n.ic;
    document.getElementById('nT').textContent = n.t; document.getElementById('nS').textContent = n.s;
    const b = document.getElementById('nB'); b.className = 'btns' + (n.deux ? ' deux' : '');
    b.innerHTML = n.b.length === 1 ? `<button class="oui">${n.b[0]}</button>` : `<button class="non">${n.b[0]}</button><button class="oui">${n.b[1]}</button>`;
    let v = document.querySelector('.propo .voix'); if (n.voix && !v) { v = document.createElement('span'); v.className = 'voix'; b.after(v); } if (v) { v.textContent = n.voix || ''; v.hidden = !n.voix; }
  }
  const acts = n.b ? n.b.map((x, k) => `<button class="${k === n.b.length - 1 && !n.deux ? 'p' : ''}">${x}</button>`).join('') : '';
  const carte = `<b>${n.car[0]}</b><span>${n.car[1]}</span>${acts ? `<div class="nb">${acts}</div>` : ''}<i class="d"><i></i></i>`;
  document.getElementById('aaN').innerHTML = carte; document.getElementById('cpN').innerHTML = carte;
}
const VOIX = () => SCN().v;
function basculer(oui) {
  clearTimeout(minuteurAuto); accepte = oui; document.getElementById('sousT').hidden = true;
  bascMesh.visible = oui || S.etat === 'parking'; bascMesh.material = oui ? M.trajet : MPROP; if (trajetMesh) trajetMesh.visible = !oui;
  tel.dataset.bascule = 'fait';
  if (oui) { const sc = SCN(), f = sc.fin;
    document.getElementById('heureP').textContent = f.heure; document.getElementById('resteP').textContent = f.reste;
    document.querySelector('.pchip b').textContent = f.chip[0]; document.querySelector('.pchip').lastChild.textContent = f.chip[1];
    if (!sc.alt) { document.getElementById('manI').innerHTML = fleche('droit'); document.getElementById('manD').textContent = '5,1 km'; document.getElementById('manR').textContent = { fr: 'Vers le parking poids lourds', en: 'To the truck parking', de: 'Zum Lkw-Parkplatz' }[S.langue]; }
    if (sc.alt) { const m = REPLI[sc.alt].man; document.getElementById('manI').innerHTML = fleche(m[1]); document.getElementById('manD').textContent = m[0]; document.getElementById('manR').textContent = `${L()[m[1]]} · ${m[2]}`; }
    document.getElementById('puis').hidden = true; document.getElementById('voies').hidden = true; }
}
function majAutre() {
  const n = NOTIF(), el = document.getElementById('heads'); if (S.etat !== 'autre' || !n) { el.innerHTML = ''; return; }
  el.innerHTML = S.os === 'ios'
    ? `<span class="appi">Z</span><div><div class="hh"><b>Zelo</b><small>${L().maint}</small></div><b>${n.t}</b><span>${n.s}</span></div>`
    : `<div class="hh"><span class="appi">Z</span>Zelo · ${L().maint}</div><b>${n.t}</b><span>${n.s}</span><div class="nb">${n.b.map(x => `<button>${x}</button>`).join('')}</div>`;
}
function majVerrou() {
  const d = document.getElementById('manD').textContent, r = document.getElementById('manR').textContent, h = document.getElementById('heureP').textContent;
  const k = Math.min(1, sCar / LONG), ic = document.getElementById('manI').innerHTML;
  const msg = S.etat === 'verrouP' ? `<div class="msg"><b>${NOTIF().t}</b><span>${NOTIF().s}</span><div class="nb">${NOTIF().b.map((x, k, a) => `<button class="${k === a.length - 1 ? 'p' : ''}">${x}</button>`).join('')}</div></div>` : '';
  const html = `<div class="h">${S.os === 'ios' ? 'Zelo' : `<span class="appi">Z</span>Zelo · ${L().guid}`}</div><div class="m"><span>${ic}</span><div><b>${d}</b><span>${r}</span></div><div class="eta"><b>${h}</b><span>${L().porte}</span></div></div><div class="pr"><i style="width:${(100 * k).toFixed(0)}%"></i><em style="left:${(100 * k).toFixed(0)}%"></em></div>${msg}`;
  document.getElementById('chipD').textContent = d;
  const v = document.getElementById('vAct'); if (v.dataset.h !== html) { v.innerHTML = html; v.dataset.h = html; }
  document.getElementById('ilD').textContent = d; document.getElementById('vDate').textContent = { fr: 'mercredi 2 décembre', en: 'Wednesday 2 December', de: 'Mittwoch, 2. Dezember' }[S.langue]; document.getElementById('vH').textContent = document.getElementById('horloge').textContent;
}
function majUI() {
  tel.classList.toggle('ios', S.os === 'ios'); tel.classList.toggle('nuit', S.moment === 'nuit'); tel.classList.toggle('grand', S.texte === 'grand');
  tel.dataset.etat = S.etat; tel.dataset.support = S.support; tel.dataset.ov = S.ov; document.documentElement.lang = S.langue;
  document.getElementById('actions').innerHTML = [
    ['pompe', 'Ajouter un arrêt', 'Carburant ou recharge sur le trajet'],
    ['partage', 'Partager l\'heure à la porte', 'Lien qui se met à jour en route'],
    ['signal', 'Signaler', 'Accident, bouchon, travaux'],
    ['p', 'Changer de parking', 'Erlon · 2 min à pied'],
    ['voix', 'Couper la voix', 'Les alertes restent'],
  ].map(([i, t, s]) => `<button class="act"><span class="ai">${ICOS[i]}</span><span><b>${t}</b><small>${s}</small></span></button>`).join('');
  altMesh.visible = false; if (Object.keys(VMOD).length) majVehicule(); majNotif();
  document.getElementById('why').innerHTML = (S.support !== 'tel' ? [WHY_SUPPORT[S.support]] : []).concat(WHY[S.etat]).map(([t, p]) => `<h2>${t}</h2><p>${p}</p>`).join('');
  document.querySelectorAll('.seg[data-k]').forEach(g => g.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === S[g.dataset.k])));
  document.querySelectorAll('.delai i,.aa-alert .d i,.cp-alert .d i,.btns .oui').forEach(b => { b.style.animation = 'none'; void b.offsetWidth; b.style.animation = ''; });
  dimension(); dernierTrajet = -99;
}
function majBoutonRouler() {}
document.querySelectorAll('.seg[data-k]').forEach(g => g.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const k = g.dataset.k, v = b.dataset.v; if (S[k] === v) return; S[k] = v;
  if (k === 'moment') { palFrom = { ...palCur }; palT0 = performance.now(); }
    if (k === 'etat') { roule = !!ANIME[v]; tRoule = performance.now(); sonFait = false; sCar = POS[v]; yawLisse = null; if (v === 'verrou' && S.support !== 'tel') S.support = 'tel'; }
  if (k === 'support' && v !== 'tel' && S.etat === 'verrou') S.etat = 'parking', sCar = POS.parking;
  majUI();
}));
document.getElementById('nB').addEventListener('click', e => { const b = e.target.closest('button'); if (!b || S.etat !== 'parking') return; basculer(b.classList.contains('oui')); });
document.getElementById('rouler').onclick = () => { sCar = POS[S.etat]; yawLisse = null; roule = !!ANIME[S.etat]; tRoule = performance.now(); sonFait = false; majUI(); };

const MODELES = { voiture: '/*M_ego*/', suv: '/*M_suv*/', utilitaire: '/*M_utilitaire*/', campingcar: '/*M_campingcar*/', camion: '/*M_camion*/' }, VMOD = {};
const LONGUEUR = { voiture: 4.8, suv: 4.6, utilitaire: 5.1, campingcar: 7.1, camion: 8.5 };
const HAUT3D = { voiture: 1.43, suv: 1.67, utilitaire: 1.97, campingcar: 2.9, camion: 3.7 }, LARG3D = { voiture: 1.9, suv: 1.9, utilitaire: 1.97, campingcar: 2.3, camion: 2.48 };
const coffre = new THREE.Mesh(new THREE.BoxGeometry(.82, .42, 2.0), std('#1b1c1f', .45)); coffre.visible = false; ego.add(coffre);
function majVehicule() { for (const k in VMOD) VMOD[k].visible = k === S.vehicule; coffre.visible = S.toit === 'oui' && S.vehicule !== 'camion' && S.vehicule !== 'campingcar'; coffre.position.set(0, HAUT3D[S.vehicule] + .25, -.2); ombre.scale.set(S.vehicule === 'camion' ? 1.3 : S.vehicule === 'campingcar' ? 1.2 : 1, 1, LONGUEUR[S.vehicule] / 4.8); }
Promise.all(Object.entries(MODELES).map(([k, m]) => charger(m).then(g => { g.traverse(o => { if (o.isMesh) o.material = EGO[ROLE(o.material.name)]; }); VMOD[k] = g; ego.add(g); }))).then(() => {
  majVehicule();
  scene.add(...ville());
  appliquerPal(palCur); majUI(); majBoutonRouler(); requestAnimationFrame(rendre);
});
}
