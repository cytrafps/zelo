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
  nuit: { marq: '#c9ccd2', ciel: '#151a24', sol: '#1a1d22', rue: '#383d46', pieton: '#262a31', toit: '#323844', mur: '#252a32', parc: '#1f2924', trajet: '#A8C7FA', alt: '#59606b', hemiH: '#8597bb', hemiB: '#0b0c0f', hemi: .75, sI: .3, env: .16, caisse: '#d9dbe0', phares: 1, ombre: .5 },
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
const S = { etape2: false, mode: 'toucher', texte: 'normal', signal: 'non', etat: 'guidage', kind: 'accident', energie: 'essence', vehicule: 'voiture', toit: 'non', profil: 'standard', ov: 'animee', langue: 'fr', moment: 'jour', os: 'android', support: 'tel' };
const POS = { avant: 515, silence: 515, mainsLibres: 515, pasCompris: 515, guidage: 515, depart: 515, grille: 515, envoye: 515, voix: 515, horsReseau: 515, surRoute: 470, reperes: 330 };
const ZONE = [440, 740];   // zone de danger d'exemple (environ 300 m), jamais un point précis
let recul = 0, tangLisse = 30, sCar = POS.parking, roule = false, tRoule = 0, yawLisse = null, palCur = { ...PAL.jour }, palFrom = null, palT0 = 0;
const T0 = 19 * 60 + 57, DUREE = 8, PIED = 1;   // départ 19 h 57, 8 min de route, 1 min à pied (aperçu)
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
  for (const id of ['heureP', 'aaH', 'cpH']) document.getElementById(id).textContent = hm(T0 + DUREE + PIED);
  for (const id of ['aaS', 'cpS']) document.getElementById(id).textContent = `${Math.max(1, Math.round(reste))} min · ${distTxt(mtr)}`;
  document.getElementById('resteP').textContent = `${Math.max(1, Math.round(reste))} min · ${distTxt(mtr)}`;
  document.getElementById('horloge').textContent = hm(T0 + DUREE * sCar / LONG).replace(/\u00a0h\u00a0/, ':');
  { let v = null; for (const [u, x] of D.vmax) if (u <= sCar) v = x; const l = document.getElementById('lim'); l.hidden = !v; if (v) l.textContent = v; }
  document.getElementById('vit').textContent = (S.etat === 'depart' || S.etat === 'avant') ? 0 : (sCar > LONG - 30 ? 12 : 31);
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
  if (roule) { const rp = S.etat === 'reperes'; sCar = Math.min(LONG, sCar + (now - tRoule) / 1000 * (rp ? 11 : 26)); tRoule = now;
    if (rp && sCar >= REP_FIN) { sCar = POS.reperes; yawLisse = null; REP.forEach(r => { r.vole = r.fini = false; }); } else if (!rp && sCar >= LONG) { roule = false; majBoutonRouler(); } }
  if (palFrom) { const k = Math.min(1, (now - palT0) / (reduce ? 1 : 700)); palCur = mix(palFrom, PAL[S.moment], ease(k)); appliquerPal(palCur); if (k >= 1) palFrom = null; }
  if (Math.abs(sCar - dernierTrajet) > 2) { majTrajet(sCar); dernierTrajet = sCar; bandeau(); feuilleBas(); }
  poser(); r.render(scene, cam);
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
    const pill = document.getElementById('danger'); if (S.etat !== 'reperes') { pill.hidden = S.etat !== 'surRoute' || S.support === 'aa' || S.support === 'carplay'; pill.classList.add('acc'); rt.classList.toggle('acc', S.etat === 'surRoute'); rt.setAttribute('aria-label', S.etat === 'surRoute' ? SG().accR : 'Travaux signalés');
    if (!pill.hidden) { const reste = Math.max(0, ZONE[1] - sCar), k = Math.min(1, Math.max(0, (sCar - ZONE[0]) / (ZONE[1] - ZONE[0])));
      pill.innerHTML = `<span class="ai">${KIND.accident.ic}</span><span><b>${SG().k.accident} · ${distTxt(Math.max(0, TRAVAUX - sCar))}</b><small>${SG().vu}</small></span>`; } }
    else reperes(pill, W, H);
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
  guidage: [
    ['Rien tant que tu ne demandes rien', 'En route, Signaler est un seul bouton rond, côté droit, au-dessus de « recentrer ». Son icône (une bulle) ne ressemble à aucun type de signalement, pour ne pas confondre l\'action et l\'événement.'],
    ['Nommé la première fois', 'Aux premiers trajets, le mot « Signaler » accompagne le bouton ; il disparaît une fois le bouton utilisé.'],
  ],
  depart: [
    ['La place libérée, au bon moment', 'Elle ne sert à rien en roulant : Zelo la propose quand tu repars de ta place (déconnexion puis reconnexion de la voiture, PR #47), pendant 20 min, en un appui. Jamais automatiquement.'],
  ],
  grille: [
    ['Sept tuiles, un appui', 'En roulant : accident, bouchon, danger, travaux, route, météo et zone de danger. Chaque tuile montre un objet en 3D, rendu dans Blender, sur un fond teinté de la couleur de sa catégorie. Accident, bouchon, travaux et zone de danger partent dès l\'appui.'],
    ['Zone de danger, jamais un radar', 'Pour un radar mobile ou un contrôle, sans dire lequel : les autres voient « Zone de danger » sur une section d\'au moins 300 m en ville, 2 km sur route, 4 km sur autoroute, où le point signalé est placé au hasard. Pas de position précise, pas le mot « radar » (art. R413-15). Dans une zone d\'interdiction préfectorale, plus rien ne s\'affiche (L130-11, ADR 0027).'],
    ['Préciser sans s\'arrêter', 'Danger, route et météo ouvrent un second niveau depuis la tuile touchée : objet, véhicule arrêté, véhicule sur le bas-côté, nid-de-poule, animal, feu en panne ; route fermée ou voie bloquée ; verglas, inondation, neige, brouillard. Sans choix au bout de 4 s, le type général part tel quel : un appui suffit toujours. Sur l\'écran de la voiture et à la voix, le second niveau n\'existe pas.'],
    ['Ce qui ne se signale pas en roulant', 'La place libérée se propose quand tu repars. Une borne hors service ou bloquée par une voiture thermique, une station à sec : depuis leur fiche, à l\'arrêt. La grille reste à six tuiles.'],
    ['Le lieu, c\'est l\'endroit de l\'appui', 'La position est prise au moment où tu ouvres la feuille, pas quand tu choisis : le signalement tombe là où tu as vu l\'événement. La feuille se ferme seule au bout de 8 s si rien n\'est touché.'],
  ],
  envoye: [
    ['Envoyé tout de suite, annulable 5 s', 'Pas d\'écran de confirmation : le signalement part dès l\'appui. Le bouton « Annuler » se vide en 5 s, puis la carte dit merci et se range.'],
    ['Ce que l\'envoi contient', 'Le type et le lieu, rien d\'autre ; l\'appareil est reconnu par un identifiant aléatoire dont seule une empreinte est gardée, sans compte (ADR 0007).'],
  ],
  voix: [
    ['Un mot suffit', 'Pas de phrase à retenir : « bouchon », « accident », « travaux »… Les cinq mots restent écrits sous la consigne. Zelo répète ce qu\'il a compris à voix haute, puis envoie ; « annuler » à la voix marche pendant 5 s.'],
    ['Parler d\'abord', 'Le bouton Signaler devient un micro bleu avec son étiquette « Parler pour signaler », toujours visible : un appui, et Zelo écoute. Le choix se change dans Réglages · Accessibilité.'],
    ['Le son reste sur le téléphone', 'La reconnaissance se fait sur l\'appareil (reconnaissance locale d\'Android, option sur l\'appareil de l\'API Speech d\'iOS). Rien n\'est enregistré ni envoyé : seul le type choisi part, comme avec un appui.'],
  ],
  avant: [
    ['Une question, à l\'arrêt', 'Avec le très grand texte, Zelo demande une fois, avant le départ et voiture arrêtée, si tu préfères signaler en parlant. Si oui, il montre aussitôt la phrase à dire à l\'assistant, puis plus jamais. Jamais de question en roulant.'],
  ],
  silence: [
    ['Si on ne dit rien', 'Zelo écoute 6 s, et la barre sous l\'onde se vide pendant ce temps. Sans un mot, il ne relance pas en boucle : « Je n\'ai rien entendu », puis les cinq choix en liste.'],
  ],
  mainsLibres: [
    ['Sans toucher le téléphone', 'Une phrase à l\'assistant du téléphone : « Ok Google, signale un bouchon avec Zelo » ou « Dis Siri, signale un bouchon avec Zelo ». Zelo envoie, la carte confirme, « annuler » à la voix marche 5 s. En voiture, le bouton vocal du volant déclenche la même phrase ; Android Auto et CarPlay affichent la confirmation, et la carte garde un bouton micro à côté de « Signaler », comme le nouveau Google Maps.'],
    ['À vérifier avant de coder', 'Côté iOS, les App Shortcuts (App Intents) répondent à Siri, aussi dans CarPlay. Côté Android, les App Actions de l\'Assistant sont en recul au profit de Gemini : il faut vérifier ce qui est encore accepté pour une app de cette catégorie avant de promettre la phrase.'],
  ],
  pasCompris: [
    ['Jamais d\'impasse', 'Si Zelo n\'a pas compris, il ne redemande pas en boucle : il montre les cinq choix en grande liste, le mot écrit à côté de l\'image, et garde un bouton pour réessayer à la voix.'],
  ],
  horsReseau: [
    ['Le parking souterrain n\'a pas de réseau', 'Le signalement reste sur le téléphone et repart dès que le réseau revient, de plus en plus espacé (5 s à 2 min). Au bout de 15 min, il est abandonné : il ne décrirait plus la route (PR #50).'],
  ],
  reperes: [
    ['À leur vraie place', 'Chaque signalement est posé sur la route en 3D : au milieu de la voie pour un nid-de-poule, sur le bas-côté pour un véhicule arrêté. Le repère est un carré arrondi avec une pointe et une ombre au sol, toujours de face et de taille constante à l\'écran.'],
    ['Il arrive, il ne clignote pas', 'Le repère apparaît dès qu\'il est en vue (600 m sur route) avec un léger rebond, 260 ms, puis ne bouge plus. Aucune pulsation permanente : rien ne bouge en conduite sans raison. Avec « Réduire les animations », il apparaît sans rebond.'],
    ['Du repère à l\'alerte, la même icône', 'À 45 m en ville (300 m sur route), une copie de l\'icône glisse du repère jusque sous le bandeau, où elle devient l\'alerte ; le repère reste sur la route jusqu\'au passage : le type, la distance qui décompte, depuis quand c\'est signalé et combien l\'ont confirmé. L\'œil suit une seule forme, il n\'en découvre pas une deuxième.'],
    ['« Toujours là ? » une fois passé', 'Deux grands boutons, « Plus là » et « Oui », à la place de la feuille du bas ; sans réponse, la carte se range au bout de 8 s. Deux « Plus là » de suite effacent le signalement ; chaque type a sa durée de vie (bibliothèque ci-dessous).'],
  ],
  surRoute: [
    ['Ce que voient les conducteurs derrière', 'Un repère rouge sur la route et, à l\'approche, une pastille sous la consigne : le type, la distance, et depuis quand c\'est confirmé. La consigne n\'est jamais cachée.'],
    ['Vivant ou effacé', 'Ceux qui passent répondent « Toujours là ? » ; deux « Non » de suite l\'effacent, et chaque type a sa durée de vie (bouchon 30 min, accident 1 h, travaux 24 h).'],
    ['Quand la loi demande de se taire', 'Sur décision du préfet, autour de certains contrôles, Zelo doit masquer les signalements des utilisateurs pour un temps limité (code de la route, art. L130-11). Il le fait sans le dire, puisqu\'annoncer la coupure révélerait le contrôle ; les événements de sécurité prévus par le texte restent affichés.'],
  ],
};
const ICOS = {
  pompe: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M4 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M3 21h12M4 10h10M14 9h2a2 2 0 0 1 2 2v5a1.5 1.5 0 0 0 3 0V8l-3-3"/></svg>',
  partage: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M7 8l5-5 5 5M5 14v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"/></svg>',
  signal: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17v.5" stroke-linecap="round"/></svg>',
  p: '<svg width="22" height="22" viewBox="-12 -12 24 24"><rect x="-11" y="-11" width="22" height="22" rx="6" fill="var(--park)"/><path d="M-3.2 6.4V-6.4h4.1a3.8 3.8 0 0 1 0 7.7h-4.1" fill="none" stroke="#fff" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/></svg>',
  voix: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/></svg>',
};
const ICON_ZONE = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"><path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17v.5" stroke-linecap="round"/></svg>';
const ICON_P = '<svg width="20" height="20" viewBox="-12 -12 24 24"><path d="M-3.2 6.4V-6.4h4.1a3.8 3.8 0 0 1 0 7.7h-4.1" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/></svg>';
const ICON_EV = '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M13 2 4 14h7l-1 8 9-12h-7z"/></svg>';
const ICON_TRAV = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"><path d="M4 20h16M6 20l3-12h6l3 12M9.5 12h5"/></svg>';
// ——— langues : la carte de notification, la voix, le bandeau et la fiche suivent la langue du téléphone
const LG = {
  fr: { garder: 'Garder Erlon', ok: 'Y aller', non: 'Non', oui: 'Oui', porte: 'à la porte', libres: n => `${n} libres`, maint: 'maintenant', guid: 'Guidage',
    droite: 'À droite', gauche: 'À gauche', feu: s => `Au feu, ${s.toLowerCase()}`, arrivee: 'Arrivée', puis: (s, r) => `puis ${s.toLowerCase()}, ${r}`, puisA: 'puis arrivée au parking',
    zone: 'Zone de danger', trav: 'Travaux toujours là ?', travS: 'Rue Jeanne-d\'Arc, que tu viens de passer', travV: 'Ou dis « oui » ou « non »', prise: 'borne prise', complet: 'complet', erlonLibres: ' · 2 min à pied' },
  en: { garder: 'Keep Erlon', ok: 'Go there', non: 'No', oui: 'Yes', porte: 'at the door', libres: n => `${n} free`, maint: 'now', guid: 'Navigation',
    droite: 'Turn right', gauche: 'Turn left', feu: s => `At the light, ${s.toLowerCase()}`, arrivee: 'Arrive', puis: (s, r) => `then ${s.toLowerCase()}, ${r}`, puisA: 'then arrive at the car park',
    zone: 'Danger zone', trav: 'Roadworks still there?', travS: 'Rue Jeanne-d\'Arc, just passed', travV: 'Or say "yes" or "no"', prise: 'charger taken', complet: 'full', erlonLibres: ' · 2 min walk' },
  de: { garder: 'Erlon behalten', ok: 'Hinfahren', non: 'Nein', oui: 'Ja', porte: 'an der Tür', libres: n => `${n} frei`, maint: 'jetzt', guid: 'Navigation',
    droite: 'Rechts abbiegen', gauche: 'Links abbiegen', feu: s => `An der Ampel ${s.replace(' abbiegen', '').toLowerCase()}`, arrivee: 'Ankunft', puis: (s, r) => `dann ${s.replace(' abbiegen', '').toLowerCase()}, ${r}`, puisA: 'dann Ankunft am Parkhaus',
    zone: 'Gefahrenbereich', trav: 'Baustelle noch da?', travS: 'Rue Jeanne-d\'Arc, gerade passiert', travV: 'Oder sag „ja“ oder „nein“', prise: 'Ladesäule belegt', complet: 'voll', erlonLibres: ' · 2 Min. zu Fuß' } };
const L = () => LG[S.langue];
// véhicules : hauteur (profil de la voiture) et parking de repli qui l'accepte
const VEH = { voiture: { h: 1.45 }, suv: { h: 1.70 }, utilitaire: { h: 1.97 }, campingcar: { h: 2.90 }, camion: { h: 3.70 } };
const REPLI = {
  buirette: { nom: 'Buirette', heure: '20 h 06', reste: '5 min · 430 m', mrk: { fr: 'Buirette · 87', en: 'Buirette · 87', de: 'Buirette · 87' }, man: ['50 m', 'droite', 'Rue de Thillois'] },
  joffre: { nom: 'Joffre', heure: '20 h 12', reste: '6 min · 1,2 km', mrk: { fr: 'Joffre · 2,10 m', en: 'Joffre · 2.10 m', de: 'Joffre · 2,10 m' }, man: ['320 m', 'droite', 'Bd du Général Leclerc'] },
  bouling: { nom: 'Voirie, Boulingrin', heure: '20 h 15', reste: '8 min · 1,4 km', mrk: { fr: 'Voirie · sans limite', en: 'Street · no height limit', de: 'Straße · ohne Höhenlimit' }, man: ['320 m', 'droite', 'Bd du Général Leclerc'] },
  cis: { nom: 'Aire camping-cars', heure: '20 h 15', reste: '2 min · 390 m', mrk: { fr: 'Aire · 7 places', en: 'Motorhome area · 7', de: 'Stellplatz · 7' }, man: ['40 m', 'droite', 'Rue de Vesle'] } };
// le scénario dépend du véhicule (hauteur), de l'énergie et du profil
const SCN = () => {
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
  const soir = S.moment === 'nuit' && !ev && !f, info = soir ? { fr: 'couvert', en: 'covered', de: 'überdacht' }[lg] : ev ? { fr: '2 bornes libres', en: '2 chargers free', de: '2 Ladesäulen frei' }[lg] : f ? { fr: 'places adaptées', en: 'accessible spaces', de: 'Behindertenplätze' }[lg] : { fr: '87 places', en: '87 spaces', de: '87 Plätze' }[lg];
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
    danger: { car: [l.zone, '300 m'] } })[{ autre: 'parking', verrouP: 'parking' }[S.etat] || S.etat]; };
// ——— signaler V4 : six tuiles en roulant, un second niveau pour préciser, jamais police ni radar (ADR 0003, R413-15)
// Famille d'icônes Zelo : pictogramme plein sur une grille de 24, dans un carré arrondi de la couleur de la catégorie.
// Couleurs de l'app (src/theme.ts) ; « météo » est une couleur nouvelle, à ajouter au thème.
const iF = (d, x = '') => `<path d="${d}" fill="currentColor" fill-rule="evenodd" ${x}/>`;
const iT = (d, w = 2.2) => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const iC = (d, w = 1.8) => `<path d="${d}" fill="none" stroke="var(--c)" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;   // découpe couleur du fond
const svg = p => `<svg width="30" height="30" viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
const VOIT = 'M5 11l1.5-4.5A2 2 0 0 1 8.4 5h7.2a2 2 0 0 1 1.9 1.5L19 11a2 2 0 0 1 2 2v4.5a1 1 0 0 1-1 1h-1.2a1 1 0 0 1-1-1V17H6.2v.5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V13a2 2 0 0 1 2-2zm2.2 0h9.6l-1-3a1 1 0 0 0-.9-.7H9.1a1 1 0 0 0-.9.7zM6.6 15.2a1.4 1.4 0 1 0 0-2.8 1.4 1.4 0 0 0 0 2.8zm10.8 0a1.4 1.4 0 1 0 0-2.8 1.4 1.4 0 0 0 0 2.8z';
const voit = (x, y, k, r = 0, extra = '') => `<g transform="translate(${x} ${y}) rotate(${r}) scale(${k}) translate(-12 -12)">${iF(VOIT, extra)}</g>`;
const GL = {
  accident: voit(12, 15, 1.02, -12) + iT('M12 1.6v2.6M5.8 3.2l1.4 2.1M18.2 3.2l-1.4 2.1'),
  bouchon: voit(7.2, 8.2, .62) + voit(16.8, 8.2, .62) + voit(12, 15.2, .95, 0, 'stroke="var(--c)" stroke-width="1.8" paint-order="stroke"'),
  danger: iF('M10.3 3.5a2 2 0 0 1 3.4 0l8.2 14a2 2 0 0 1-1.7 3H3.8a2 2 0 0 1-1.7-3zM11 9h2v5.2h-2zm0 7h2v2h-2z'),
  objet: iF('M12 2.8l8.2 4.1v9.6L12 20.6 3.8 16.5V6.9z') + iC('M4.4 7.2 12 11l7.6-3.8M12 11v9', 1.7),
  vehicule: voit(9.2, 12.5, .92) + iF('M19.2 10.8l3.9 6.8h-7.8z', 'stroke="var(--c)" stroke-width="1.6" paint-order="stroke"'),
  vehicule_bascote: voit(14.8, 12, .9) + iT('M3.8 3v3.2M3.8 10.4v3.2M3.8 17.8V21', 2.4),
  nid: iF('M12 7.5c5.2 0 9.5 2.4 9.5 5.3S17.2 18 12 18s-9.5-2.4-9.5-5.2S6.8 7.5 12 7.5z') + iC('M12 9.3 10.6 12l2.2 1.6-1.2 2.6M6.4 12.6l2.6.4M17.6 12.6l-2.6.4', 1.6),
  animal: '<g fill="currentColor"><rect x="4.2" y="11.2" width="11.6" height="5" rx="2.5"/><rect x="5.2" y="14.5" width="1.7" height="6.5" rx=".85"/><rect x="8" y="14.5" width="1.7" height="6.5" rx=".85"/><rect x="11.6" y="14.5" width="1.7" height="6.5" rx=".85"/><rect x="14" y="14.5" width="1.7" height="6.5" rx=".85"/><path d="M13.2 12.6l2.3-5.6 2.4.8-1.6 5.6z"/><ellipse cx="18.4" cy="7.4" rx="2.6" ry="1.5" transform="rotate(-18 18.4 7.4)"/></g>' + iT('M16.6 6.3 15.4 2.6M15.8 4.1l-1.8-.4M17.6 6 18.6 2.4M18.3 3.6l1.6-.9', 1.3),
  feu: iF('M8 2.5h8a2 2 0 0 1 2 2v15a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2v-15a2 2 0 0 1 2-2zm4 2.6a1.9 1.9 0 1 0 0 3.8 1.9 1.9 0 0 0 0-3.8zm0 5a1.9 1.9 0 1 0 0 3.8 1.9 1.9 0 0 0 0-3.8zm0 5a1.9 1.9 0 1 0 0 3.8 1.9 1.9 0 0 0 0-3.8z') + iC('M3.5 3.5l17 17', 4.6) + iT('M3.5 3.5l17 17', 2.2),
  travaux: iF('M10.2 3h3.6l5.2 15H5z') + iC('M7.9 10h8.2M6.6 14h10.8', 2) + iF('M3 18h18v2.2a.8.8 0 0 1-.8.8H3.8a.8.8 0 0 1-.8-.8z'),
  route: iF('M3.5 6h17a1.5 1.5 0 0 1 1.5 1.5v5a1.5 1.5 0 0 1-1.5 1.5h-17A1.5 1.5 0 0 1 2 12.5v-5A1.5 1.5 0 0 1 3.5 6z') + iC('M7.5 6 4 14M13.5 6 10 14M19.5 6 16 14', 2.2) + iT('M5.5 14v6M18.5 14v6', 2.4),
  route_fermee: iF('M3.5 6h17a1.5 1.5 0 0 1 1.5 1.5v5a1.5 1.5 0 0 1-1.5 1.5h-17A1.5 1.5 0 0 1 2 12.5v-5A1.5 1.5 0 0 1 3.5 6z') + iC('M7.5 6 4 14M13.5 6 10 14M19.5 6 16 14', 2.2) + iT('M5.5 14v6M18.5 14v6', 2.4),
  voie: iF('M3.5 5h17a1.5 1.5 0 0 1 1.5 1.5v8a1.5 1.5 0 0 1-1.5 1.5h-17A1.5 1.5 0 0 1 2 14.5v-8A1.5 1.5 0 0 1 3.5 5z') + iC('M15.5 7.5 9.5 10.5l6 3M11.5 7.5l-6 3 6 3', 2) + iT('M7 16v5M17 16v5', 2.4),
  meteo: iF('M7 19a4.6 4.6 0 0 1-.7-9.2A6.2 6.2 0 0 1 18.2 9.4 4.8 4.8 0 0 1 17.6 19z'),
  verglas: voit(12, 7.8, .74) + iT('M7.3 14.4c2.3 1.6 2.3 3.3 0 4.9M16.7 14.4c2.3 1.6 2.3 3.3 0 4.9', 2.3),
  inondation: iF('M12 2.5c3 3.5 4.4 5.9 4.4 7.6a4.4 4.4 0 0 1-8.8 0c0-1.7 1.4-4.1 4.4-7.6z') + iT('M2.5 17c2.4 0 2.4-1.5 4.75-1.5S9.6 17 12 17s2.4-1.5 4.75-1.5S19.1 17 21.5 17M2.5 21c2.4 0 2.4-1.5 4.75-1.5S9.6 21 12 21s2.4-1.5 4.75-1.5S19.1 21 21.5 21', 2),
  neige: iT('M12 2.5v19M3.8 7.25l16.4 9.5M3.8 16.75l16.4-9.5M9.5 4 12 6.5 14.5 4M9.5 20l2.5-2.5 2.5 2.5M3.6 10.7l3.4-.9-.9-3.4M20.4 13.3l-3.4.9.9 3.4M3.6 13.3l3.4.9-.9 3.4M20.4 10.7l-3.4-.9.9-3.4', 2),
  brouillard: iT('M4 7h16M2 11.5h20M4 16h16M8 20.5h8', 2.4),
  zone_danger: iF('M3.5 4.5h3v15h-3zM17.5 4.5h3v15h-3z') + iC('M3.5 8.5h3M17.5 8.5h3M3.5 12h3M17.5 12h3', 1.4) + iT('M8.5 15.5h7', 3) + iF('M11 5h2v5.2h-2zm0 6.2h2v1.8h-2z'),
  place_liberee: '<path d="M8.8 18.4V5.6h4.1a3.8 3.8 0 0 1 0 7.7H8.8" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linejoin="round" stroke-linecap="round"/>',
  borne_hs: iF('M13.4 2 5.2 13.4h6.1L10.2 22l8.4-11.6h-6.1z') + iC('M3.5 3.5l17 17', 4.6) + iT('M3.5 3.5l17 17', 2.2),
  borne_bloquee: iF('M9.4 1.8 3.2 10.6h4.5l-.9 7 6.3-8.8H8.6z') + voit(15.4, 15, .8, 0, 'stroke="var(--c)" stroke-width="1.8" paint-order="stroke"'),
  station_sec: iF('M4 4.5a2 2 0 0 1 2-2h6.5a2 2 0 0 1 2 2V20h1v2H3v-2h1zM6.8 5.2v4.6h5V5.2z') + iT('M14.5 8h1.8a1.7 1.7 0 0 1 1.7 1.7v6.6a1.6 1.6 0 0 0 3.2 0V8.5L18.5 6', 1.8) + iC('M2.5 3.5l14 15', 4.4) + iT('M2.5 3.5l14 15', 2.1),
};
const CAT = { rouge: '#c8361f', bouchon: '#e8710a', ambre: '#b35c00', travaux: '#e8a10c', ferme: '#6d1f3a', zone: '#a3195b', meteo: '#4b6b8f', parking: '#1d5fd1', recharge: '#0b7a61', carburant: '#c2570c', gris: '#5f5b54' };
// k : couleur ; g : couleur du pictogramme (noir sur le jaune des travaux, le blanc n'y atteint pas 3:1) ; ttl : durée de vie proposée ; f : nom féminin
const KDEF = {
  accident: [CAT.rouge, '1 h'], bouchon: [CAT.bouchon, '30 min'], danger: [CAT.ambre, '30 min'], travaux: [CAT.travaux, '24 h', '#1c1b19'], route: [CAT.ferme, '2 h', 0, 1], meteo: [CAT.meteo, '2 h', 0, 1],
  objet: [CAT.ambre, '30 min'], vehicule: [CAT.ambre, '30 min'], vehicule_bascote: [CAT.ambre, '30 min'], nid: [CAT.ambre, '7 j · 2 confirmations'], animal: [CAT.ambre, '20 min'], feu: [CAT.ambre, '4 h'],
  route_fermee: [CAT.ferme, '6 h', 0, 1], voie: [CAT.ferme, '2 h', 0, 1],
  verglas: [CAT.meteo, '3 h'], inondation: [CAT.meteo, '12 h', 0, 1], neige: [CAT.meteo, '6 h', 0, 1], brouillard: [CAT.meteo, '2 h'],
  zone_danger: [CAT.zone, '1 h · prolongée par chaque confirmation', 0, 1],
  place_liberee: [CAT.parking, '10 min', 0, 1], borne_hs: [CAT.gris, '48 h', 0, 1], borne_bloquee: [CAT.recharge, '1 h', 0, 1], station_sec: [CAT.carburant, '6 h', 0, 1],
};
const KIND = Object.fromEntries(Object.entries(KDEF).map(([k, [c, ttl, g, f]]) => [k, { c, ttl, g: g || '#fff', f: !!f, ic: svg(GL[k]) }]));
// en roulant : six tuiles ; trois ouvrent un second niveau (sans choix au bout de 4 s, le type général part tel quel)
const TOP = ['accident', 'bouchon', 'danger', 'travaux', 'route', 'meteo', 'zone_danger'];   // zone de danger : ADR 0027, jamais une position précise
const SUB = { danger: ['objet', 'vehicule', 'vehicule_bascote', 'nid', 'animal', 'feu'], route: ['route_fermee', 'voie'], meteo: ['verglas', 'inondation', 'neige', 'brouillard'] };
const DEFAUT = { danger: 'danger', route: 'voie', meteo: 'meteo' };   // « route » sans précision : voie bloquée, la moins radicale (l'itinéraire ne l'évite pas)
// signalés depuis une fiche, à l'arrêt, ou quand tu repars
const FICHE = ['place_liberee', 'borne_hs', 'borne_bloquee', 'station_sec'];
const KL = {
  fr: { zone_danger: 'Zone de danger', accident: 'Accident', bouchon: 'Bouchon', danger: 'Danger', travaux: 'Travaux', route: 'Route', meteo: 'Météo', objet: 'Objet sur la voie', vehicule: 'Véhicule arrêté', vehicule_bascote: 'Véhicule sur le bas-côté', nid: 'Nid-de-poule', animal: 'Animal', feu: 'Feu en panne', route_fermee: 'Route fermée', voie: 'Voie bloquée', verglas: 'Verglas', inondation: 'Inondation', neige: 'Neige non déneigée', brouillard: 'Brouillard', place_liberee: 'Place libérée', borne_hs: 'Borne hors service', borne_bloquee: 'Borne bloquée par un thermique', station_sec: 'Station à sec', obstacle: 'Obstacle' },
  en: { zone_danger: 'Danger zone', accident: 'Crash', bouchon: 'Traffic jam', danger: 'Hazard', travaux: 'Roadworks', route: 'Road', meteo: 'Weather', objet: 'Object on road', vehicule: 'Stopped vehicle', vehicule_bascote: 'Vehicle on shoulder', nid: 'Pothole', animal: 'Animal', feu: 'Traffic light out', route_fermee: 'Road closed', voie: 'Lane blocked', verglas: 'Black ice', inondation: 'Flooding', neige: 'Unplowed snow', brouillard: 'Fog', place_liberee: 'Free space', borne_hs: 'Charger out of order', borne_bloquee: 'Charger blocked by a petrol car', station_sec: 'Station out of fuel', obstacle: 'Hazard' },
  de: { zone_danger: 'Gefahrenzone', accident: 'Unfall', bouchon: 'Stau', danger: 'Gefahr', travaux: 'Baustelle', route: 'Straße', meteo: 'Wetter', objet: 'Gegenstand auf der Fahrbahn', vehicule: 'Liegengebliebenes Fahrzeug', vehicule_bascote: 'Fahrzeug auf dem Seitenstreifen', nid: 'Schlagloch', animal: 'Tier', feu: 'Ampel ausgefallen', route_fermee: 'Straße gesperrt', voie: 'Spur gesperrt', verglas: 'Glatteis', inondation: 'Überflutung', neige: 'Schnee nicht geräumt', brouillard: 'Nebel', place_liberee: 'Freier Platz', borne_hs: 'Ladesäule defekt', borne_bloquee: 'Ladesäule von Verbrenner blockiert', station_sec: 'Tankstelle leer', obstacle: 'Hindernis' },
};
const SG = () => ({
  fr: { titre: 'Signaler', lieu: 'Ici · Rue Buirette', k: KL.fr, auto: n => `Sans choix, « ${n} » part dans 4 s`, retour: 'Retour', tjl: 'Toujours là ?', oui: 'Oui', non: 'Plus là', depuis: (m, n) => `Il y a ${m} min · ${n} confirmation${n > 1 ? 's' : ''}`,
    dis: 'Ou dis « Signale un accident »', envoye: n => `${n} signalé`, envoyeF: n => `${n} signalée`, apres: 'Visible pour ceux qui te suivent', hors: 'Envoyé dès que le réseau revient', merci: 'Merci', annuler: 'Annuler',
    ecoute: 'accident, bouchon, zone de danger, nid-de-poule, objet, animal, verglas, voie bloquée…', dit: 'Dis ce que tu vois', entendu: '« Bouchon »', redit: '« Bouchon, ici. Je l\'envoie. »', ecran: 'Choisir à l\'écran', parler: 'Parler pour signaler', prive: 'Reconnu sur le téléphone · rien n\'est enregistré', rien: 'Je n\'ai rien entendu', qT: 'Préfères-tu signaler en parlant ?', qS: 'Un appui sur le micro, puis un mot. Tu pourras changer dans Réglages.', qN: 'Non, toucher', qO: 'Oui, parler', assistA: '« Ok Google, signale un bouchon avec Zelo »', assistI: '« Dis Siri, signale un bouchon avec Zelo »', carS: 'Dis « annuler » pour retirer', carE: 'J\'écoute', q2T: 'Sans toucher le téléphone', q2A: 'Dis simplement : « Ok Google, signale un bouchon avec Zelo »', q2I: 'Dis simplement : « Dis Siri, signale un bouchon avec Zelo »', q2O: 'Compris', reste: 'Ou touche le micro, en voiture comme sur le téléphone', rate: 'Je n\'ai pas compris', rateS: 'Touche ce que tu vois, ou réessaie', reessayer: 'Réessayer à la voix', zeloDit: 'Dis « annuler » pour retirer', vu: 'confirmé il y a 3 min', accR: 'Accident signalé' },
  en: { titre: 'Report', lieu: 'Here · Rue Buirette', k: KL.en, auto: n => `No choice: "${n}" is sent in 4 s`, retour: 'Back', tjl: 'Still there?', oui: 'Yes', non: 'Gone', depuis: (m, n) => `${m} min ago · ${n} confirmation${n > 1 ? 's' : ''}`,
    dis: 'Or say "Report a crash"', envoye: n => `${n} reported`, envoyeF: n => `${n} reported`, apres: 'Visible to drivers behind you', hors: 'Sent when you\'re back online', merci: 'Thanks', annuler: 'Undo',
    ecoute: 'crash, traffic jam, danger zone, pothole, object, animal, black ice, lane blocked…', dit: 'Say what you see', entendu: '"Traffic jam"', redit: '"Traffic jam, here. Sending it."', ecran: 'Choose on screen', parler: 'Speak to report', prive: 'Recognised on the phone · nothing is recorded', rien: 'I didn\'t hear anything', qT: 'Would you rather report by speaking?', qS: 'One tap on the mic, then one word. You can change this in Settings.', qN: 'No, tap', qO: 'Yes, speak', assistA: '"Hey Google, report a traffic jam with Zelo"', assistI: '"Hey Siri, report a traffic jam with Zelo"', carS: 'Say "undo" to remove it', carE: 'Listening', q2T: 'Without touching the phone', q2A: 'Just say: "Hey Google, report a traffic jam with Zelo"', q2I: 'Just say: "Hey Siri, report a traffic jam with Zelo"', q2O: 'Got it', reste: 'Or tap the mic, in the car or on the phone', rate: 'I didn\'t catch that', rateS: 'Tap what you see, or try again', reessayer: 'Try again by voice', zeloDit: 'Say "undo" to remove it', vu: 'confirmed 3 min ago', accR: 'Crash reported' },
  de: { titre: 'Melden', lieu: 'Hier · Rue Buirette', k: KL.de, auto: n => `Ohne Auswahl wird „${n}“ in 4 s gesendet`, retour: 'Zurück', tjl: 'Noch da?', oui: 'Ja', non: 'Weg', depuis: (m, n) => `Vor ${m} Min. · ${n}× bestätigt`,
    dis: 'Oder sag „Melde einen Unfall“', envoye: n => `${n} gemeldet`, envoyeF: n => `${n} gemeldet`, apres: 'Sichtbar für Fahrer hinter dir', hors: 'Wird gesendet, sobald du wieder Netz hast', merci: 'Danke', annuler: 'Rückgängig',
    ecoute: 'Unfall, Stau, Gefahrenzone, Schlagloch, Gegenstand, Tier, Glatteis, Spur gesperrt…', dit: 'Sag, was du siehst', entendu: '„Stau“', redit: '„Stau, hier. Ich sende es.“', ecran: 'Auf dem Bildschirm wählen', parler: 'Sprechen zum Melden', prive: 'Auf dem Handy erkannt · nichts wird gespeichert', rien: 'Ich habe nichts gehört', qT: 'Lieber per Sprache melden?', qS: 'Einmal aufs Mikro tippen, dann ein Wort. Änderbar in den Einstellungen.', qN: 'Nein, tippen', qO: 'Ja, sprechen', assistA: '„Hey Google, melde einen Stau mit Zelo“', assistI: '„Hey Siri, melde einen Stau mit Zelo“', carS: 'Sag „rückgängig“ zum Entfernen', carE: 'Ich höre zu', q2T: 'Ohne das Handy zu berühren', q2A: 'Sag einfach: „Hey Google, melde einen Stau mit Zelo“', q2I: 'Sag einfach: „Hey Siri, melde einen Stau mit Zelo“', q2O: 'Verstanden', reste: 'Oder tippe aufs Mikro, im Auto wie am Handy', rate: 'Ich habe dich nicht verstanden', rateS: 'Tippe, was du siehst, oder versuch es noch mal', reessayer: 'Noch mal sprechen', zeloDit: 'Sag „rückgängig“ zum Entfernen', vu: 'vor 3 Min. bestätigt', accR: 'Unfall gemeldet' } })[S.langue];
let minuteurEnvoi = null, minuteurNiv2 = null;
// objet 3D (Blender) sur un fond teinté de la couleur de sa catégorie : grands formats seulement
const obj3d = k => `<span class="r t3" style="--c:${KIND[k].c}"><img src="${IC3D[k]}" alt="" draggable="false"></span>`;
const pict = (k, t) => KIND[k].ic.replace('width="30" height="30"', `width="${t}" height="${t}"`);
// second niveau : il s'ouvre depuis la tuile touchée ; sans choix au bout de 4 s, le type général part
function ouvrirNiv2(k, t) {
  clearTimeout(minuteurEnvoi); clearTimeout(minuteurNiv2);
  const g = SG(), gr = document.querySelector('.grille'), n2 = document.getElementById('niv2'), r = t.querySelector('.r').getBoundingClientRect(), b = gr.getBoundingClientRect();
  n2.style.transformOrigin = `${(r.left + r.width / 2 - b.left).toFixed(0)}px ${(r.top + r.height / 2 - b.top).toFixed(0)}px`;
  const st = x => `--c:${KIND[x].c};color:${KIND[x].g}`;
  n2.innerHTML = `<div class="n2-tete"><button class="n2-ret" id="n2R" aria-label="${g.retour}"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m15 5-7 7 7 7"/></svg></button>
    <span class="r" style="${st(k)}">${pict(k, 22)}</span><b>${g.k[k]}</b></div>
    <div class="n2-tuiles">${SUB[k].map((x, i) => `<button class="tuile" data-kind="${x}" style="--i:${i}">${obj3d(x)}${g.k[x]}</button>`).join('')}</div>
    <div class="n2-auto"><span>${g.auto(g.k[DEFAUT[k]])}</span><i></i></div>`;
  gr.classList.add('n2');
  minuteurNiv2 = setTimeout(() => { S.kind = DEFAUT[k]; setEtat('envoye'); }, 4000);
}
function fermerNiv2() { clearTimeout(minuteurNiv2); document.querySelector('.grille').classList.remove('n2'); minuteurEnvoi = setTimeout(() => setEtat('guidage'), 8000); }

// ——— repères sur la route : posés à leur vraie place, ils apparaissent à 250 m avec un rebond, l'icône rejoint l'alerte
// sous le bandeau à 45 m, puis « Toujours là ? » une fois passés. Sur route, mêmes gestes à 600 m et 300 m.
const REP_FIN = 790;
const REP = [{ k: 'nid', s: 470, cote: 0, m: 12, n: 3 }, { k: 'vehicule_bascote', s: 585, cote: 1, m: 4, n: 1 }, { k: 'feu', s: 0, cote: 0, m: 25, n: 6 }];
function reperes(pill, W, H) {
  const on = S.etat === 'reperes' && S.support !== 'aa' && S.support !== 'carplay';
  if (!REP[2].s) REP[2].s = D.feux.find(u => u > 640 && u < 770) || 700;
  let alerte = null;
  REP.forEach((r, i) => {
    let el = document.getElementById('mk' + i);
    if (!el) { el = document.createElement('div'); el.id = 'mk' + i; el.className = 'mk3'; el.innerHTML = `<img class="pin obj" src="${IC3D[r.k]}" alt="" style="--c:${KIND[r.k].c}">`; document.getElementById('repT').parentNode.appendChild(el); }
    const d = r.s - sCar, c = cap(r.s), p = a(r.s);
    if (r.cote) { p.x -= Math.cos(c) * 5.5; p.z += Math.sin(c) * 5.5; }   // sur le bas-côté, à droite
    const q = p.project(cam), X = (q.x + 1) / 2 * W, Y = (1 - q.y) / 2 * H;
    el.style.left = X.toFixed(1) + 'px'; el.style.top = Y.toFixed(1) + 'px';
    const bd = document.querySelector('.bandeau'), haut = bd.offsetTop + bd.offsetHeight + 56;   // jamais sous le bandeau
    const vu = on && d > 0 && d < 250 && q.z < 1 && Y > haut && Y < H - 170;
    el.classList.toggle('vu', vu); el.style.zIndex = Math.round(1000 - d);
    if (on && d > 0 && d < 45 && !r.vole) { r.vole = true; voler(el.querySelector('.pin'), r); }
    if (on && r.vole && !r.fini && d > -12) alerte = r;
    if (on && r.vole && !r.fini && d <= -12) { r.fini = true; r.tjl = true; toujoursLa(r); }
  });
  pill.hidden = !on || !alerte || !alerte.pose;
  if (!pill.hidden) { pill.classList.remove('acc'); const g = SG(), d = Math.max(0, alerte.s - sCar);
    const h = `<span class="ai" style="background:${KIND[alerte.k].c};color:${KIND[alerte.k].g}">${pict(alerte.k, 20)}</span><span><b>${g.k[alerte.k]} · ${distTxt(d)}</b><small>${g.depuis(alerte.m, alerte.n)}</small></span>`;
    if (pill.dataset.h !== h) { pill.innerHTML = h; pill.dataset.h = h; }
    const bd = document.querySelector('.bandeau'); document.querySelector('.sous-bandeau').style.top = (bd.offsetTop + bd.offsetHeight + 10) + 'px'; }
}
// l'icône du repère glisse jusqu'à sa place dans l'alerte (360 ms) : la même forme, d'un endroit à l'autre
function voler(pin, r) {
  const pill = document.getElementById('danger'), t0 = tel.getBoundingClientRect(), a0 = pin.getBoundingClientRect();
  r.pose = false; const bd = document.querySelector('.bandeau'), sb = document.querySelector('.sous-bandeau');
  sb.style.top = (bd.offsetTop + bd.offsetHeight + 10) + 'px';
  const x1 = sb.getBoundingClientRect().left - t0.left + 8, y1 = bd.offsetTop + bd.offsetHeight + 10 + 8;
  const c = pin.cloneNode(true); c.classList.add('vol'); c.style.left = (a0.left - t0.left) + 'px'; c.style.top = (a0.top - t0.top) + 'px'; tel.appendChild(c);
  const dx = x1 - (a0.left - t0.left), dy = y1 - (a0.top - t0.top), k = 30 / a0.width;
  const fin = () => { c.remove(); r.pose = true; };
  if (reduce) { fin(); return; }
  c.animate([{ transform: 'translate(0,0) scale(1)' }, { transform: `translate(${dx * .55}px,${dy * .45 - 14}px) scale(${(1 + k) / 2 * 1.08})`, offset: .55 }, { transform: `translate(${dx}px,${dy}px) scale(${k})` }],
    { duration: 360, easing: 'cubic-bezier(.3,0,.2,1)' }).onfinish = fin;
}
function toujoursLa(r) {
  const g = SG(), el = document.getElementById('tjl');
  el.innerHTML = `<div class="tj-l"><span class="r" style="--c:${KIND[r.k].c};color:${KIND[r.k].g}">${pict(r.k, 24)}</span><div><b>${g.k[r.k]}</b><small>${g.tjl}</small></div></div><div class="tj-b"><button>${g.non}</button><button class="oui">${g.oui}</button></div><i class="tj-d"></i>`;
  el.classList.add('on'); tel.classList.add('tjl-on');
  clearTimeout(el._t); el._t = setTimeout(() => { el.classList.remove('on'); tel.classList.remove('tjl-on'); r.tjl = false; }, 8000);
}
function majSignal() {
  const g = SG(), kinds = TOP;   // en roulant : six tuiles ; la place libérée se propose quand tu repars, les bornes et stations depuis leur fiche
  document.getElementById('gT').textContent = g.titre; document.getElementById('gLieu').textContent = g.lieu; document.getElementById('mT').textContent = g.dis;
  document.querySelector('.btn-sig').setAttribute('aria-label', g.titre); premiere();
  if (S.etat === 'depart') document.getElementById('vit').textContent = '0'; document.getElementById('eA').textContent = g.annuler;
  const tuile = (k, cls) => `<button class="${cls}" data-kind="${k}"${SUB[k] ? ' aria-haspopup="true"' : ''}>${cls === 'tuile' ? obj3d(k) : `<span class="r" style="--c:${KIND[k].c};color:${KIND[k].g}">${KIND[k].ic}</span>`}${g.k[k]}</button>`;
  document.getElementById('tuiles').innerHTML = kinds.map(k => tuile(k, 'tuile')).join('');
  document.getElementById('aaG').innerHTML = document.getElementById('cpG').innerHTML = `<button class="g-ret" aria-label="${{ fr: 'Retour', en: 'Back', de: 'Zurück' }[S.langue]}"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m15 5-7 7 7 7"/></svg></button>` + kinds.map(k => tuile(k, '')).join('');
  for (const id of ['aaG', 'cpG']) document.getElementById(id).dataset.titre = g.titre;
  document.getElementById('vT').textContent = g.dit; document.getElementById('vS').textContent = g.ecoute; document.getElementById('vE').textContent = '';
  document.getElementById('vC').textContent = g.ecran; document.getElementById('vN').textContent = g.annuler === 'Undo' ? 'Cancel' : g.annuler === 'Rückgängig' ? 'Abbrechen' : g.annuler;
  document.getElementById('vP').textContent = g.prive;
  const q2 = S.etape2, qN = document.getElementById('qN');
  document.getElementById('qT').textContent = q2 ? g.q2T : g.qT; document.getElementById('qS').textContent = q2 ? (S.os === 'ios' ? g.q2I : g.q2A) + '. ' + g.reste + '.' : g.qS;
  qN.textContent = g.qN; qN.hidden = q2; document.getElementById('qO').textContent = q2 ? g.q2O : g.qO;
  if (S.etat === 'avant') document.getElementById('vit').textContent = '0';
  document.getElementById('aT').textContent = S.os === 'ios' ? g.assistI : g.assistA;
  const ecouteCar = S.etat === 'voix' || S.etat === 'silence', cvI = document.getElementById('cvI');
  cvI.style.setProperty('--c', ecouteCar ? '#0B57D0' : KIND.bouchon.c);
  cvI.innerHTML = ecouteCar ? MIC.replace(/20/g, '26') : KIND.bouchon.ic.replace(/width="30" height="30"/, 'width="26" height="26"');
  document.getElementById('cvT').textContent = ecouteCar ? g.carE + ' · ' + g.dit : g.envoye(g.k[S.kind] || g.k.bouchon);
  document.getElementById('cvS').textContent = ecouteCar ? g.ecoute : g.carS;
  document.getElementById('pT').textContent = S.rien ? g.rien : g.rate; document.getElementById('pS').textContent = g.rateS;
  document.getElementById('pR').innerHTML = MIC + g.reessayer;
  document.getElementById('pL').innerHTML = kinds.map(k => `<button data-kind="${k}"><span class="r" style="--c:${KIND[k].c};color:${KIND[k].g}">${KIND[k].ic}</span>${g.k[k]}</button>`).join('');
  const mb = document.querySelector('.micro button'); mb.dataset.l = g.parler; mb.setAttribute('aria-label', g.parler);
  tel.classList.toggle('parler', S.mode === 'parler');
  const bs = document.querySelector('.btn-sig'); if (!bs.dataset.sig) bs.dataset.sig = bs.innerHTML;
  bs.innerHTML = S.mode === 'parler' ? MIC.replace(/20/g, '28') : bs.dataset.sig;
  document.querySelector('.btn-sig').setAttribute('aria-label', S.mode === 'parler' ? g.parler + ' · ' + g.titre : g.titre);
  clearTimeout(minuteurEnvoi); clearTimeout(minuteurNiv2); document.querySelector('.grille').classList.remove('n2'); const env = document.getElementById('envoi'); env.classList.remove('fini');
  if (S.etat === 'grille' && S.support !== 'aa' && S.support !== 'carplay') minuteurEnvoi = setTimeout(() => setEtat('guidage'), 8000);
  if (S.etat === 'depart') { document.getElementById('dT').textContent = { fr: 'Tu libères ta place ?', en: 'Leaving your space?', de: 'Gibst du deinen Platz frei?' }[S.langue]; document.getElementById('dS').textContent = { fr: 'Rue Buirette · ceux qui cherchent la verront', en: 'Rue Buirette · drivers looking will see it', de: 'Rue Buirette · Suchende sehen ihn' }[S.langue]; document.getElementById('dN').textContent = { fr: 'Non', en: 'No', de: 'Nein' }[S.langue]; document.getElementById('dO').textContent = g.titre; minuteurEnvoi = setTimeout(() => setEtat('guidage'), 20000); }
  if (S.etat === 'silence') minuteurEnvoi = setTimeout(() => { S.rien = true; setEtat('pasCompris'); }, 6000);
  if (S.etat === 'mainsLibres') { S.kind = 'bouchon'; S.parVoix = true; }
  if (S.etat === 'voix') minuteurEnvoi = setTimeout(() => { document.getElementById('vE').textContent = g.redit; if (S.support === 'aa' || S.support === 'carplay') document.getElementById('cvS').textContent = g.redit; minuteurEnvoi = setTimeout(() => { S.kind = 'bouchon'; S.parVoix = true; setEtat('envoye'); }, 1800); }, 2200);
  if (S.etat === 'envoye' || S.etat === 'horsReseau' || S.etat === 'mainsLibres') {
    const k = S.kind, fem = KIND[k].f;
    document.getElementById('eI').style.setProperty('--c', KIND[k].c); document.getElementById('eI').style.color = KIND[k].g; document.getElementById('eI').innerHTML = KIND[k].ic.replace(/width="30" height="30"/, 'width="24" height="24"');
    document.getElementById('eT').textContent = (fem ? g.envoyeF : g.envoye)(g.k[k]);
    document.getElementById('eS').textContent = S.etat === 'horsReseau' ? g.hors : S.parVoix ? g.zeloDit : g.apres;
    const b = document.getElementById('eA'); b.style.animation = 'none'; void b.offsetWidth; b.style.animation = '';
    minuteurEnvoi = setTimeout(() => { env.classList.add('fini'); if (S.etat === 'envoye') document.getElementById('eS').textContent = g.merci + ' · ' + g.apres; }, 5000);
  }
}
function premiere() { document.querySelector('.etiq-sig').textContent = S.mode === 'parler' ? SG().parler : SG().titre; }
const MIC = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>';
function setEtat(v) { if (v !== 'envoye') S.parVoix = false; if (v !== 'pasCompris') S.rien = false; S.etat = v; document.querySelectorAll('[data-k=etat] button').forEach(x => x.setAttribute('aria-pressed', x.dataset.v === v)); sCar = POS[v]; majUI(); }
document.addEventListener('click', e => {
  const t = e.target.closest('[data-kind]');
  if (t) { const k = t.dataset.kind;
    if (SUB[k] && t.closest('#tuiles')) { ouvrirNiv2(k, t); return; }   // téléphone : on précise ; écran de la voiture et voix : le type général part en un appui
    clearTimeout(minuteurNiv2); S.kind = SUB[k] ? DEFAUT[k] : k; setEtat('envoye'); return; }
  if (e.target.closest('#n2R')) { fermerNiv2(); return; }
  const tj = e.target.closest('.tjl button'); if (tj) { const r = REP.find(x => x.tjl); if (r) r.tjl = false; document.getElementById('tjl').classList.remove('on'); tel.classList.remove('tjl-on'); return; }
  if (e.target.closest('.btn-sig')) setEtat(S.mode === 'parler' ? 'voix' : 'grille'); else if (e.target.closest('.micro button') || e.target.closest('#pR')) setEtat('voix');
  else if (e.target.closest('#qO') && S.etape2) { S.etape2 = false; setEtat('guidage'); }
  else if (e.target.closest('#qO')) { S.mode = 'parler'; S.etape2 = true; majUI(); }
  else if (e.target.closest('#qN')) { S.mode = 'toucher'; setEtat('guidage'); }
  else if (e.target.closest('.mic-car')) setEtat('voix');
  else if (e.target.closest('#vC')) setEtat('grille'); else if (e.target.closest('#vN')) setEtat('guidage');
  else if (e.target.closest('.fermer') || e.target.closest('#dN') || e.target.closest('.g-ret')) setEtat('guidage');
  else if (e.target.closest('#dO')) { S.kind = 'place_liberee'; setEtat('envoye'); }
  else if (e.target.closest('#eA')) { clearTimeout(minuteurEnvoi); document.getElementById('envoi').classList.add('fini'); document.getElementById('eT').textContent = { fr: 'Signalement annulé', en: 'Report cancelled', de: 'Meldung zurückgenommen' }[S.langue]; document.getElementById('eS').textContent = ''; }
});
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
  document.getElementById('ilD').textContent = d; document.getElementById('vH').textContent = document.getElementById('horloge').textContent;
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
  altMesh.visible = false; if (Object.keys(VMOD).length) majVehicule(); majNotif(); majSignal();
  document.getElementById('why').innerHTML = (S.support !== 'tel' ? [WHY_SUPPORT[S.support]] : []).concat(WHY[S.etat]).map(([t, p]) => `<h2>${t}</h2><p>${p}</p>`).join('');
  document.querySelectorAll('.seg[data-k]').forEach(g => g.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === S[g.dataset.k])));
  document.querySelectorAll('.delai i,.aa-alert .d i,.cp-alert .d i,.btns .oui').forEach(b => { b.style.animation = 'none'; void b.offsetWidth; b.style.animation = ''; });
  dimension(); dernierTrajet = -99;
}
function majBoutonRouler() {}
document.querySelectorAll('.seg[data-k]').forEach(g => g.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const k = g.dataset.k, v = b.dataset.v; if (S[k] === v) return; S[k] = v;
  if (k === 'texte' && v === 'grand' && S.mode === 'toucher') { S.etat = 'avant'; sCar = POS.avant; S.etape2 = false; }
  if (k === 'etat' && v === 'avant') S.etape2 = false;
  if (k === 'etat') { S.parVoix = false; S.rien = false; }
  if (k === 'moment') { palFrom = { ...palCur }; palT0 = performance.now(); }
    if (k === 'etat') { roule = v === 'reperes'; tRoule = performance.now(); REP.forEach(r => { r.vole = r.fini = false; }); document.getElementById('tjl').classList.remove('on'); tel.classList.remove('tjl-on'); sCar = POS[v]; yawLisse = null; if (v === 'verrou' && S.support !== 'tel') S.support = 'tel'; }
  if (k === 'support' && v !== 'tel' && S.etat === 'verrou') S.etat = 'parking', sCar = POS.parking;
  majUI();
}));
document.getElementById('nB').addEventListener('click', e => { const b = e.target.closest('button'); if (!b || S.etat !== 'parking') return; basculer(b.classList.contains('oui')); });
document.getElementById('rouler').onclick = () => { sCar = POS[S.etat]; yawLisse = null; majUI(); };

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

// ——— bibliothèque des icônes, hors du téléphone
(function () {
  const L = KL.fr, groupe = (t, ks) => `<h3>${t}</h3><div class="b-g">${ks.map(k => `<div class="b-i">${obj3d(k).replace('class="r t3"', 'class="b-t t3"')}
    <span class="b-p" style="--c:${KIND[k].c};color:${KIND[k].g}">${pict(k, 16)}</span><b>${L[k]}</b><small>${KIND[k].ttl}</small></div>`).join('')}</div>`;
  document.getElementById('biblio').innerHTML = `<h2>Les icônes</h2><p>Deux niveaux de détail, une seule famille, comme les icônes d'apps et les symboles chez Apple : l'objet 3D quand on a le temps de regarder (tuiles, repères proches sur la route), le pictogramme quand il faut lire d'un coup d'œil (alerte sous le bandeau, écran de la voiture, liste vocale). Les deux partagent la silhouette et la couleur de catégorie ; le pictogramme est en coin de chaque objet ci-dessous. Objets rendus dans Blender (<code>icones3d/objets.py</code>). Sous chaque nom, la durée de vie proposée.</p>`
    + groupe('En roulant', TOP) + groupe('Danger', SUB.danger) + groupe('Route', SUB.route) + groupe('Météo', SUB.meteo) + groupe('Depuis une fiche ou en repartant', FICHE)
    + `<div class="b-c">${[['Accident', CAT.rouge], ['Bouchon', CAT.bouchon], ['Attention', CAT.ambre], ['Travaux', CAT.travaux], ['Route', CAT.ferme], ['Météo (nouvelle)', CAT.meteo], ['Stationnement', CAT.parking], ['Recharge', CAT.recharge], ['Carburant', CAT.carburant], ['Hors service', CAT.gris]].map(([n, c]) => `<span><i style="background:${c}"></i>${n}</span>`).join('')}</div>`;
})();
}
