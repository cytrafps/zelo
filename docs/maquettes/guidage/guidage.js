{
// Guidage Zelo : le trajet cathédrale → Opéraims, sur la BD TOPO de l'IGN, rendu comme MapLibre pourra le rendre
// (bâtiments extrudés, chaussées en lignes, pas d'ombres portées, caméra ≤ 60° d'inclinaison, focale 37°).
const D = JSON.parse(document.getElementById('scene').textContent);
const V3 = THREE.Vector3, C = h => new THREE.Color(h);
const TRAVAUX = 830;   // travaux signalés sur la rue Jeanne-d'Arc (exemple)
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const tel = document.getElementById('tel'), canvas = document.getElementById('c');

const PAL = {
  jour: { marq: '#ffffff', ciel: '#eef1f4', sol: '#e8ebee', rue: '#bcc3cb', pieton: '#e2e6ea', toit: '#f5f6f8', mur: '#cdd3db', parc: '#d7ebd9', trajet: '#0B57D0', alt: '#7f8896', hemiH: '#ffffff', hemiB: '#cfd2d6', hemi: 1.05, sI: 1.3, env: .45, caisse: '#f4f4f2', phares: 0, ombre: .35 },
  nuit: { marq: '#c9ccd2', ciel: '#151a24', sol: '#1a1d22', rue: '#383d46', pieton: '#262a31', toit: '#323844', mur: '#252a32', parc: '#1f2924', trajet: '#A8C7FA', alt: '#7a8290', hemiH: '#8597bb', hemiB: '#0b0c0f', hemi: .75, sI: .3, env: .16, caisse: '#d9dbe0', phares: 1, ombre: .5 },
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
  trajetMesh = ruban(pts, ws, M.trajet, .09); M.trajet.opacity = .82; scene.add(trajetMesh); trajetMesh.visible = S.etat !== 'rapide';
}
const ALT = []; for (let i = 0; i < D.alt.length; i += 2) ALT.push(new V3(D.alt[i], 0, D.alt[i + 1]));
let altMesh = null, BIS_PTS = [], larges = [];
// l'itinéraire bis n'est dessiné qu'à partir de l'embranchement : avant, il se confond avec le trajet et le cacherait
{ const R2 = []; for (let i = 0; i < D.route.length; i += 2) R2.push([D.route[i], D.route[i + 1]]);
  const k0 = Math.max(0, ALT.findIndex(p => Math.min(...R2.map(([x, z]) => Math.hypot(p.x - x, p.z - z))) > 15) - 1);
  altMesh = ruban(ALT.slice(k0), 3.4, M.alt, .07); altMesh.visible = false; scene.add(altMesh);
  BIS_PTS = ALT.slice(k0, k0 + 22); }
// en vue d'ensemble, les deux trajets en traits larges (sinon ils disparaissent à cette distance)
function majLarges() {
  for (const m of larges) { scene.remove(m); m.geometry.dispose(); } larges = [];
  if (S.etat !== 'rapide') { if (trajetMesh) trajetMesh.visible = true; return; }
  const pts = []; for (let u = sCar; u <= LONG; u += 4) pts.push(aV(u));
  larges = [ruban(BIS_PTS, 14, M.alt, .12), ruban(pts, 14, M.trajet, .14)]; larges.forEach(m => scene.add(m)); if (trajetMesh) trajetMesh.visible = false;
}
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
// rues du trajet (OpenStreetMap, ODbL) : abscisse où la rue commence → nom. Sert à la pastille sous la voiture
// et au nom des manœuvres (le virage à 121 m mène rue Chabaud, pas rue Hincmar).
const RUES_T = [[0, 'Rue Hincmar'], [127, 'Rue Chabaud'], [373, 'Rue des Poissonniers'], [584, 'Rue Buirette'], [728, 'Rue Jeanne d\'Arc'], [924, 'Bd du Général Leclerc'], [1108, 'Place Drouet d\'Erlon']];
const rueA = s => { let n = RUES_T[0][1]; for (const [u, x] of RUES_T) if (u <= s) n = x; return n; };
const MAN = D.man.filter(m => m.sens !== 'tout droit').map(m => m.sens === 'arrivee' ? m : { ...m, rue: rueA(m.s + 15) });
const S = { texte: 'normal', signal: 'non', etat: 'guidage', moment: 'jour', os: 'android', support: 'tel' };
const POS = { repere: 855, guidage: 515, feuille: 515, rapide: 160, alerte: 640 };   // trajet plus rapide : proposé avant l'embranchement (s ≈ 284), pas après
let zoomBis = 0, recul = 0, tangLisse = 30, sCar = POS.guidage, roule = false, tRoule = 0, yawLisse = null, palCur = { ...PAL.jour }, palFrom = null, palT0 = 0;
const T0 = 19 * 60 + 57, DUREE = 8, PIED = 1;   // départ 19 h 57, 8 min de route, 1 min à pied (aperçu)
const hm = m => { const t = Math.round(m); return `${Math.floor(t / 60)} h ${String(t % 60).padStart(2, '0')}`; };
const distTxt = d => { const m = d < 100 ? Math.max(10, Math.round(d / 10) * 10) : Math.round(d / 50) * 50; return m >= 1000 ? (d / 1000).toFixed(1).replace('.', ',') + ' km' : m + ' m'; };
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
// repères : les feux du trajet (OSM), regroupés par carrefour (moins de 40 m), comptés entre la voiture et la manœuvre.
// « Au feu », « Au 2e feu », « Après le feu » : on dit ce que le conducteur voit, plutôt qu'une distance.
const CARREFOURS = D.feux.reduce((c, u) => { if (!c.length || u - c[c.length - 1] > 40) c.push(u); return c; }, []);
// Un feu absent d'OSM fausserait le rang : on ne compte que des carrefours confirmés par la mémoire de la route
// (déjà vus par la caméra d'un conducteur Zelo). Démo : tous confirmés. Sinon, la distance seule.
const ACCIDENT = 480;   // accident de la démo, rue des Poissonniers (sur le trajet, s 373 à 584 d'après OSM)
const CONFIRMES = new Set(CARREFOURS);
function repere(m) {
  if (!m || m.sens === 'arrivee') return '';
  const entre = CARREFOURS.filter(u => u > sCar + 5 && u < m.s - 30), avant = entre.length;
  if (entre.some(u => !CONFIRMES.has(u)) || (m.feu && !CARREFOURS.some(u => Math.abs(u - m.s) < 30 && CONFIRMES.has(u)))) return '';
  if (m.feu) return avant === 0 ? 'au feu' : `au ${avant + 1}e feu`;
  // « après le feu » n'aide que si le virage suit le feu de près : plus loin, d'autres rues s'intercalent
  const dernier = entre[entre.length - 1];
  if (!avant || m.s - dernier > 120) return '';
  return avant === 1 ? 'après le feu' : `après ${avant} feux`;
}
const maj1 = s => s.charAt(0).toUpperCase() + s.slice(1);
// phrase dite par la voix, affichée en sous-titre (annonces à 300 m et 80 m)
const dire = (m, d) => m.sens === 'arrivee' ? `Dans ${Math.round(d / 10) * 10} mètres, le parking Erlon est à droite.` : `Dans ${Math.round(d / 10) * 10} mètres, ${repere(m) ? repere(m) + ', ' : ''}tourne à ${m.sens}, ${m.rue}.`;
let sousT = 0;
function bandeau() {
  const i = MAN.findIndex(m => m.s > sCar + 2), m = MAN[i], n = MAN[i + 1];
  const el = document.getElementById('man');
  if (!m) return;
  const d = m.s - sCar, rue = m.sens === 'arrivee' ? 'Parking Erlon · entrée à droite' : m.rue;
  const rp = repere(m), txt = m.sens === 'arrivee' ? 'Arrivée' : rp ? `${maj1(rp)}, à ${m.sens}` : `À ${m.sens}`;
  const cle = m.s + m.sens;
  if (el.dataset.cle !== cle) { el.dataset.cle = cle; el.classList.remove('change'); void el.offsetWidth; el.classList.add('change'); }
  const st = document.getElementById('sousT');
  if (!roule) { st.textContent = '« ' + dire(m, d) + ' »'; st.hidden = S.etat !== 'guidage'; }
  else if ([300, 80].some(x => d <= x && d > x - 12) && performance.now() - sousT > 4000) { sousT = performance.now(); st.textContent = '« ' + dire(m, d) + ' »'; st.hidden = false; setTimeout(() => { if (roule) st.hidden = true; }, 3500); }
  // copies du bandeau pour l'écran de la voiture
  for (const id of ['aaI', 'cpI']) document.getElementById(id).innerHTML = fleche(m.sens, 52);
  for (const id of ['aaD', 'cpD']) document.getElementById(id).textContent = distTxt(d);
  for (const id of ['aaR', 'cpR']) document.getElementById(id).textContent = rp ? maj1(rp) + ' · ' + rue : rue;
  const pv = n && n.s - m.s < 260 && d < 300 ? (n.sens === 'arrivee' ? 'puis arrivée' : `puis ${n.rue}`) : '';
  document.getElementById('aaP').innerHTML = pv ? fleche(n.sens, 20) + `<span>${pv}</span>` : ''; document.getElementById('aaP').hidden = !pv;
  document.getElementById('manI').innerHTML = fleche(m.sens);
  document.getElementById('manD').textContent = distTxt(d); document.querySelector('.bandeau').classList.toggle('signal', S.signal === 'oui' && d < 120 && d > 15);
  document.getElementById('manR').textContent = `${txt} · ${rue}`;
  const puis = n && n.s - m.s < 260 && d < 300 ? (n.sens === 'arrivee' ? 'puis arrivée au parking' : `puis à ${n.sens}, ${n.rue}`) : '';
  const p = document.getElementById('puis'); p.hidden = !puis || S.etat === 'rapide' || (d < 150 && !!voiesIGN(m));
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
  { const tf = document.getElementById('trafic'), lent = S.etat === 'rapide'; tf.className = 'trafic ' + (lent ? 'lent' : 'fluide'); tf.textContent = lent ? '+2 min de ralentissement' : ''; }
  document.getElementById('horloge').textContent = hm(T0 + DUREE * sCar / LONG).replace(/\u00a0h\u00a0/, ':');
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
  // trajet plus rapide : vue d'ensemble qui cadre les deux trajets depuis la voiture (comme le nouveau Google Maps)
  zoomBis += ((S.etat === 'rapide' ? 1 : 0) - zoomBis) * (reduce ? 1 : .06);
  const F = CADRE[S.support], ph = THREE.MathUtils.degToRad(tangLisse), dist = F.dist * (1 + .5 * recul), lac = yawLisse + Math.PI;
  const pos = new V3(cible.x + Math.sin(lac) * Math.cos(ph) * dist, Math.sin(ph) * dist, cible.z + Math.cos(lac) * Math.cos(ph) * dist);
  let ox = F.x, oy = F.y, loin = 0;
  if (zoomBis > .001) { const pts = [p, ...BIS_PTS]; for (let u = sCar; u < Math.min(LONG, sCar + 500); u += 25) pts.push(aV(u));
    const c = pts.reduce((s, q) => s.add(q), new V3()).multiplyScalar(1 / pts.length);
    // la voiture en bas, les deux trajets au-dessus : l'axe de vue va de la voiture vers le centre des deux trajets
    const ax = Math.atan2(c.x - p.x, c.z - p.z), ux = Math.sin(ax), uz = Math.cos(ax);
    let lon = 0, lar = 0; for (const q of pts) { const dx = q.x - c.x, dz = q.z - c.z; lon = Math.max(lon, Math.abs(dx * ux + dz * uz)); lar = Math.max(lar, Math.abs(dx * uz - dz * ux)); }
    const php = THREE.MathUtils.degToRad(70), demiV = THREE.MathUtils.degToRad(cam.fov / 2), demiH = Math.atan(Math.tan(demiV) * cam.aspect);
    const dd = Math.max(lon * 1.25 / Math.tan(demiV), lar * 1.15 / Math.tan(demiH)), la = ax + Math.PI;
    const posO = new V3(c.x + Math.sin(la) * Math.cos(php) * dd, Math.sin(php) * dd, c.z + Math.cos(la) * Math.cos(php) * dd);
    pos.lerp(posO, zoomBis); cible.lerp(c, zoomBis); loin = dd; ox = F.x * (1 - zoomBis); oy = F.y + (.47 - F.y) * zoomBis; }
  scene.fog.near = 180 + loin * zoomBis; scene.fog.far = 520 + 1.8 * loin * zoomBis;   // la brume recule avec la vue d'ensemble
  const far = Math.max(2000, 2.5 * loin); if (cam.far !== far) { cam.far = far; cam.updateProjectionMatrix(); }
  cam.position.copy(pos); cam.lookAt(cible);
  const W = r.domElement.width, H = r.domElement.height; cam.setViewOffset(W, H, -ox * W, (.5 - oy) * H, W, H);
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
  if (Math.abs(sCar - dernierTrajet) > 2) { majTrajet(sCar); dernierTrajet = sCar; bandeau(); feuilleBas(); }
  poser(); r.render(scene, cam);
  { const dT = TRAVAUX - sCar, rt = document.getElementById('repT'), q = a(TRAVAUX).project(cam), W = tel.offsetWidth, H = tel.offsetHeight, X = (q.x + 1) / 2 * W, Y = (1 - q.y) / 2 * H;
    rt.style.left = X + 'px'; rt.style.top = Y + 'px'; rt.style.opacity = dT > 0 && q.z < 1 && X > 0 && X < W && Y > 0 && Y < H - 160 ? 1 : 0;
    const pill = document.getElementById('danger'); pill.hidden = !(dT > 0 && dT <= 220) || S.etat === 'rapide' || S.etat === 'feuille';
    if (!pill.hidden) document.getElementById('dangerD').textContent = distTxt(dT); }
  { const W = tel.offsetWidth, H = tel.offsetHeight, prochains = CARREFOURS.filter(u => u > sCar + 5 && u - sCar < 250).slice(0, 2);
    document.querySelectorAll('.feu').forEach((el, i) => { const u = prochains[i]; if (u === undefined || S.etat === 'rapide') { el.style.opacity = 0; return; }
      const q = aV(u).add(new V3(0, 0, 0)).project(cam), X = (q.x + 1) / 2 * W, Y = (1 - q.y) / 2 * H;
      el.style.left = X + 'px'; el.style.top = Y + 'px'; el.style.opacity = q.z < 1 && Y > 200 && Y < H - 200 && X > 0 && X < W ? 1 : 0; }); }
  // la rue où l'on roule, sous la voiture (comme le nouveau Google Maps) ; l'itinéraire bis nommé sur la carte
  { const ra = document.getElementById('rueAct'), W = tel.offsetWidth, H = tel.offsetHeight, q = aV(sCar).project(cam), X = (q.x + 1) / 2 * W, Y = (1 - q.y) / 2 * H + 26;
    ra.textContent = rueA(sCar); ra.style.left = X + 'px'; ra.style.top = Y + 'px';
    const cache = !document.getElementById('danger').hidden || !document.getElementById('sousT').hidden;
    ra.style.opacity = S.support === 'tel' && !cache && (S.etat === 'guidage' || S.etat === 'repere' || S.etat === 'alerte') && Y < H - 150 ? 1 : 0; }
  { const bl = document.getElementById('bisLab'), W = tel.offsetWidth, H = tel.offsetHeight; let vu = false;
    if (S.etat === 'rapide' && zoomBis > .9) { let best = null;
      for (let k = 2; k < BIS_PTS.length - 1; k++) { const v = BIS_PTS[k].clone().lerp(BIS_PTS[k + 1], .5), q = v.project(cam), X = (q.x + 1) / 2 * W, Y = (1 - q.y) / 2 * H;
        if (q.z < 1 && X > 95 && X < W - 95 && Y > 200 && Y < H - 270 && (!best || Math.abs(X - W / 2) > Math.abs(best[0] - W / 2))) best = [X, Y]; }
      if (best) { bl.style.left = best[0] + 'px'; bl.style.top = (best[1] - 10) + 'px'; vu = true; } }
    bl.style.opacity = vu ? 1 : 0;
    // en vue d'ensemble : la voiture en point bleu, et l'heure de son trajet actuel pour comparer
    const pk = document.getElementById('puck'), rl = document.getElementById('ralLab'), en = S.etat === 'rapide' && zoomBis > .9;
    const pr = (v, el, dy) => { const q = v.clone().project(cam), X = (q.x + 1) / 2 * W, Y = (1 - q.y) / 2 * H; el.style.left = X + 'px'; el.style.top = (Y + dy) + 'px'; return q.z < 1 && Y > 190 && Y < H - 200 && X > 70 && X < W - 70; };
    pk.style.opacity = en && pr(aV(sCar), pk, 0) ? 1 : 0;
    rl.style.opacity = en && pr(aV(Math.min(LONG, sCar + 200)), rl, -10) ? 1 : 0;
    const am = document.getElementById('accM'); am.style.opacity = en && pr(aV(ACCIDENT), am, 0) ? 1 : 0; }
  // nom de la rue de la prochaine manœuvre, posé au sol (calque de symboles dans l'app)
  const m = MAN.find(x => x.s > sCar + 2), lab = document.getElementById('lab');
  if (m && m.sens !== 'arrivee' && S.etat !== 'rapide') { const q = a(m.s + 6).project(cam), W = tel.offsetWidth, H = tel.offsetHeight, X = Math.min(W - 80, Math.max(S.support === 'tel' ? 70 : W * .45, (q.x + 1) / 2 * W)), Y = (1 - q.y) / 2 * H - 18;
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
  voies: [],
  alerte: [
    ['L\'alerte ne remplace jamais la consigne', 'Les travaux signalés apparaissent sur la route (bande orange et repère) et, à moins de 220 m, en pastille sous le bandeau, avec leur distance et leur âge. La consigne reste à sa place : on ne perd jamais où tourner.'],
    ['Confirmer en passant', 'En passant devant, Zelo demande « Toujours là ? » d\'un seul appui (écran Signaler). Une alerte non confirmée disparaît.'],
  ],
  guidage: [
    ['La continuité avec l\'aperçu', 'Même voiture, même trajet bleu, même heure à la porte (20 h 06). On a appuyé sur « Partir » : rien ne change d\'aspect, la caméra a seulement plongé derrière la voiture.'],
    ['Une consigne, une seule phrase', 'Le bandeau dit la distance, le sens et la rue, et ce qui suit si c\'est proche (« puis à gauche »). Les manœuvres sont les vrais virages du trajet calculé (plus de 30°) : quand la rue change seulement de nom (rue Hincmar, puis rue Chabaud, puis rue des Poissonniers), rien n\'est annoncé.'],
    ['Dans la bonne voie, au bon feu', 'Sur une rue à double sens, le trajet et la voiture roulent à droite ; 80 m avant une manœuvre, ils rejoignent la voie de la flèche peinte au sol. Quand un feu est au carrefour (OpenStreetMap), la consigne le dit : « Au feu, à droite ».'],
    ['L\'heure qui compte', 'En bas, l\'heure à la porte et ce qui reste. Le parking choisi est rappelé : on sait où l\'on va se garer avant d\'y être.'],
  ],
  feuille: [
    ['Tout en un geste, rien de plus', 'La fiche se déplie vers le haut : ajouter un arrêt (carburant, recharge), partager l\'heure à la porte, signaler, changer de parking, couper la voix. La carte reste visible au-dessus.'],
    ['Pensé pour la conduite', 'Boutons de 56 px, cinq actions au maximum, aucune saisie de texte. Le reste se fait à la voix.'],
  ],
  repere: [
    ['Ce que l\'on voit, pas une distance', 'Les feux du trajet viennent d\'OpenStreetMap, regroupés par carrefour, un seul dessiné par carrefour. Zelo compte ceux qui restent avant le virage : « Après le feu, à droite », « Au 2e feu, à gauche ». Il ne donne le rang que si chaque carrefour a été confirmé par la mémoire de la route ; sinon, la distance seule. « Après le feu » seulement si le virage vient moins de 120 m après : plus loin, d\'autres rues s\'intercalent et le repère tromperait. « Puis » n\'apparaît qu\'à moins de 300 m.'],
    ['La rue où l\'on est', 'Sous la voiture, le nom de la rue où l\'on roule ; au virage, celui de la rue suivante. Repris du nouveau Google Maps.'],
  ],
  rapide: [
    ['Le trafic reste à brancher', '« Fluide » et « ralenti » supposent des vitesses en direct : aucune source n\'est encore choisie (données ouvertes, API payante ou vitesses partagées par les conducteurs Zelo). La maquette montre l\'affichage, pas la donnée.'],
    ['Un accord en un appui', 'Un accident rue des Poissonniers : le trajet par le boulevard du Général-Leclerc devient plus rapide. Zelo le montre en gris sur la carte et propose, sans changer tout seul.'],
    ['L\'autre trajet est nommé sur la carte', 'Sur le trajet gris, une étiquette dit ce qu\'on gagne et par où : « 2 min de moins · bd du Général-Leclerc ». En bas, la durée dit le trafic en mot, pas seulement en couleur : « +2 min de ralentissement ».'],
    ['Le délai est visible', 'La barre se vide en 8 s ; sans réponse, on garde son trajet. Le bouton le plus gros est le plus sûr pour la situation : prendre le trajet libre.'],
  ],
};
const ICOS = {
  pompe: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M4 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M3 21h12M4 10h10M14 9h2a2 2 0 0 1 2 2v5a1.5 1.5 0 0 0 3 0V8l-3-3"/></svg>',
  partage: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M7 8l5-5 5 5M5 14v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"/></svg>',
  signal: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17v.5" stroke-linecap="round"/></svg>',
  p: '<svg width="22" height="22" viewBox="-12 -12 24 24"><rect x="-11" y="-11" width="22" height="22" rx="6" fill="var(--park)"/><path d="M-3.2 6.4V-6.4h4.1a3.8 3.8 0 0 1 0 7.7h-4.1" fill="none" stroke="#fff" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/></svg>',
  voix: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/></svg>',
};
function majUI() {
  tel.classList.toggle('ios', S.os === 'ios'); tel.classList.toggle('nuit', S.moment === 'nuit'); tel.classList.toggle('grand', S.texte === 'grand');
  tel.dataset.etat = S.etat; tel.dataset.support = S.support;
  document.getElementById('actions').innerHTML = [
    ['pompe', 'Ajouter un arrêt', 'Carburant ou recharge sur le trajet'],
    ['partage', 'Partager l\'heure à la porte', 'Lien qui se met à jour en route'],
    ['signal', 'Signaler', 'Accident, bouchon, travaux'],
    ['p', 'Changer de parking', 'Erlon · 2 min à pied'],
    ['voix', 'Couper la voix', 'Les alertes restent'],
  ].map(([i, t, s]) => `<button class="act"><span class="ai">${ICOS[i]}</span><span><b>${t}</b><small>${s}</small></span></button>`).join('');
  altMesh.visible = false; majLarges();
  document.getElementById('why').innerHTML = (S.support !== 'tel' ? [WHY_SUPPORT[S.support]] : []).concat(WHY[S.etat]).map(([t, p]) => `<h2>${t}</h2><p>${p}</p>`).join('');
  document.querySelectorAll('.seg[data-k]').forEach(g => g.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === S[g.dataset.k])));
  if (S.etat === 'rapide') { const b = document.querySelector('.delai i'); b.style.animation = 'none'; void b.offsetWidth; b.style.animation = ''; }
  dimension(); dernierTrajet = -99;
}
function majBoutonRouler() { document.getElementById('rouler').textContent = roule ? 'Pause' : 'Rouler jusqu\'au parking'; }
document.querySelectorAll('.seg[data-k]').forEach(g => g.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const k = g.dataset.k, v = b.dataset.v; if (S[k] === v) return; S[k] = v;
  if (k === 'moment') { palFrom = { ...palCur }; palT0 = performance.now(); }
  if (k === 'support' && S.support !== 'tel' && S.etat === 'feuille') S.etat = 'guidage';
  if (k === 'etat') { roule = false; majBoutonRouler(); sCar = POS[v]; yawLisse = null; }
  majUI();
}));
document.getElementById('rouler').onclick = () => {
  if (!roule && sCar >= LONG - 1) { sCar = 0; yawLisse = null; }
  if (S.etat !== 'guidage') { S.etat = 'guidage'; majUI(); }
  roule = !roule; tRoule = performance.now(); majBoutonRouler();
};
document.getElementById('poignee').onclick = () => { S.etat = S.etat === 'feuille' ? 'guidage' : 'feuille'; majUI(); };

charger('/*M_ego*/').then(voiture => {
  voiture.traverse(o => { if (o.isMesh) o.material = EGO[ROLE(o.material.name)]; });
  ego.add(voiture);
  scene.add(...ville());
  appliquerPal(palCur); majUI(); majBoutonRouler(); requestAnimationFrame(rendre);
});
}
