"""La ville de la maquette, en tuiles vectorielles que MapLibre sait afficher sans moteur 3D en plus.

IGN (Licence Ouverte 2.0) : BD TOPO (murs, bas et haut du toit, matériau, largeur des rues, branches des ronds-points).
OpenStreetMap (ODbL) : passages piétons.
    python3 carte.py <dossier de travail>        # lit ign/*.json (carte.sh), écrit ville.json
Deux jeux de tuiles : `loin` (z14 : murs, ombres, chaussées, végétation) pour toute la zone, `pres` (z16 : marquages)
le long des trajets de la maquette. Les toits en pente sont un maillage à part."""
import base64, collections, glob, gzip, json, math, pathlib, random, sys
import mapbox_vector_tile as mvt, numpy as np, shapely
from scipy import ndimage
from shapely import affinity
from shapely.geometry import LineString, MultiPolygon, Point, Polygon, box, shape
from shapely.ops import unary_union
W = pathlib.Path(sys.argv[1]); I = W / 'ign'; H = pathlib.Path(__file__).parent; random.seed(4)
O, S, E, N = 4.0005, 49.2262, 4.0634, 49.2806
K = math.cos(math.radians(49.252)); R = 6378137.0
MX = lambda lon: math.radians(lon) * R * K; MY = lambda lat: math.log(math.tan(math.pi / 4 + math.radians(lat) / 2)) * R * K   # Mercator ramené au mètre vrai
def metres(g):
    def f(c): return np.column_stack([np.radians(c[:, 0]) * R * K, np.log(np.tan(np.pi / 4 + np.radians(c[:, 1]) / 2)) * R * K])
    return shapely.transform(shapely.force_2d(g), f)
lire = lambda t: list({f['properties']['cleabs']: f for p in sorted(glob.glob(str(I / f'{t}-*.json'))) for f in json.load(open(p))['features']}.values())   # les deux zones se recouvrent
polys = lambda g: [] if g.is_empty else [g] if g.geom_type == 'Polygon' else [p for q in g.geoms for p in polys(q)] if hasattr(g, 'geoms') else []

# ————— zone détaillée : autour des trajets de la maquette —————
D = json.loads((H / 'donnees.json').read_text()); L = {l['id']: l for l in D['lieux']}
traces = [r['c'] for r in L['operaims']['r']] + [D['pied']['c']]
for k, m in (('matin', 'travail'), ('soir', 'maison')): traces.append(D['moments'][k]['r'][m][0]['c'][:45])
VR = D['moments']['soir']['r']['gare'][0]      # voie rapide : rond-point, bretelle, sortie
_s = np.r_[0, np.cumsum([math.hypot((b[0] - a[0]) * 72660, (b[1] - a[1]) * 111240) for a, b in zip(VR['c'], VR['c'][1:])])]
traces += [[c for c, d in zip(VR['c'], _s) if a <= d <= z] for a, z in ((1330, 2250), (4380, 5400), (6800, 9000))]
pres = unary_union([metres(LineString(c)).buffer(230) for c in traces] + [Point(MX(4.0301), MY(49.25165)).buffer(420), Point(MX(4.0341), MY(49.2538)).buffer(260)])

# ————— bâtiments —————
TOIT = {'1': 1, '2': 2, '3': 3, '4': 4}      # tuile, ardoise, zinc, béton
bat = []
for f in lire('batiment'):
    p = f['properties']; g = metres(shape(f['geometry'])).buffer(0); h = p['hauteur']
    if g.is_empty or g.area < 14 or p['nature'] == 'Serre': continue
    sol, bas, haut = p['altitude_minimale_sol'], p['altitude_minimale_toit'], p['altitude_maximale_toit']
    murs = bas - sol if sol is not None and bas is not None else h or 4.5; pente = haut - bas if haut is not None and bas is not None else 0
    if not 2 < murs < 90: murs = h or 4.5
    m = TOIT.get((p['materiaux_de_la_toiture'] or '0')[0], 0)
    if not m and pente > 1: m = 1 if g.area < 260 else 2      # sans matériau connu : la tuile domine sur les petites maisons
    for q in polys(g.simplify(.25)): bat.append(dict(g=q, m=round(murs, 1), p=min(pente, 9), t=m if pente > .7 else 4 if m == 4 else 0, n=p['nature'], v=random.randrange(3)))
print(len(bat), 'volumes')
# La cathédrale garde ses volumes OpenStreetMap, plus fins.
cath = Polygon([(MX(x), MY(y)) for x, y in json.loads((H / 'cath.json').read_text())]) if (H / 'cath.json').exists() else Polygon()
bat = [b for b in bat if not (cath.area and b['g'].intersection(cath).area > .5 * b['g'].area)]

def toit(b, voisins):
    """Toit en pente : le versant monte depuis chaque façade libre ; contre un voisin aussi haut, c'est un pignon.
    Rend des sommets (x, y, z) et des triangles, en mètres."""
    g, p, z0 = b['g'], b['p'], b['m']; c = list(g.exterior.coords); mit = unary_union([v['g'].buffer(.35) for v in voisins if v is not b and v['m'] + v['p'] * .4 > z0 - .8]) if voisins else Polygon()
    libres = [LineString([u, v]) for u, v in zip(c, c[1:]) if not (LineString([u, v]).intersection(mit).length > .65 * math.dist(u, v))] + [LineString(i.coords) for i in g.interiors]
    if not libres: return None
    F = unary_union(libres); reste = lambda d: g.difference(F.buffer(d, cap_style='flat' if len(libres) == 1 else 'square', join_style='mitre')); a, z = 0, math.sqrt(g.area) + 1
    for _ in range(9):
        m = (a + z) / 2; a, z = (m, z) if reste(m).area > .05 else (a, m)
    if a < 1.1: return None
    p = min(p, a * 1.5); d = [0, a * .34, a * .67, a * .985]; P = [g] + [reste(x) for x in d[1:]]; V, T = [], []
    def som(q, h): V.append((q[0], q[1], h)); return len(V) - 1
    def haut(q, i): return z0 + p * min(F.distance(Point(q)), a) / a
    for i in range(3):
        for an in polys(P[i].difference(P[i + 1])):
            for t in getattr(shapely.constrained_delaunay_triangles(an), 'geoms', []): T.append([som(q, haut(q, i)) for q in list(t.exterior.coords)[:3]])
    for q in polys(P[3]):
        for t in getattr(shapely.constrained_delaunay_triangles(q), 'geoms', []): T.append([som(k, z0 + p) for k in list(t.exterior.coords)[:3]])
    # Pignons : le mur monte jusqu'au versant.
    for u, v in zip(c, c[1:]):
        l = LineString([u, v])
        if F.distance(l.interpolate(.5, normalized=True)) < .3: continue
        n = max(2, min(8, round(l.length / 1.2))); q = [l.interpolate(k / n, normalized=True) for k in range(n + 1)]
        for k in range(n):
            e = [(q[k].x, q[k].y), (q[k + 1].x, q[k + 1].y)]; h = [haut(x, 0) for x in e]
            if max(h) - z0 < .15: continue
            i0 = [som(e[0], z0 - .1), som(e[1], z0 - .1), som(e[1], h[1]), som(e[0], h[0])]; T += [[i0[0], i0[1], i0[2], 1], [i0[0], i0[2], i0[3], 1]]
    return V, T

# ————— ombres : le vrai volume projeté au sol, soleil de sud-ouest —————
SX, SY = .62, .46
def ombre(g, h):
    x, y = SX * h, SY * h; c = list(g.exterior.coords); m = [Polygon([a, b, (b[0] + x, b[1] + y), (a[0] + x, a[1] + y)]) for a, b in zip(c, c[1:])]
    return unary_union([q if q.is_valid else q.buffer(0) for q in m] + [affinity.translate(g, x, y)])

# ————— rues —————
chaussee, sentiers, axes, noeuds = [], [], [], collections.Counter()
for f in lire('troncon_de_route'):
    p = f['properties']; g = metres(shape(f['geometry'])); n = p['nature']
    if (p['position_par_rapport_au_sol'] or '0').startswith('-') or p['fictif']: continue
    for l in getattr(g, 'geoms', [g]):
        if n in ('Sentier', 'Escalier', 'Chemin'): sentiers.append(l.buffer(1.1, cap_style='round')); continue
        w = max(3.2, p['largeur_de_chaussee'] or {'Rond-point': 7}.get(n, 4.5)); chaussee.append((l, w)); axes.append((l, w, p['nombre_de_voies'] or 1, p['sens_de_circulation'], n))
        for c in (l.coords[0], l.coords[-1]): noeuds[tuple(round(v) for v in c)] += 1
rues = unary_union([l.buffer(w / 2 + .35, cap_style='round') for l, w in chaussee]); trottoirs = unary_union([l.buffer(w / 2 + 2.6, cap_style='round') for l, w in chaussee])
print('rues', round(rues.area), 'm²')
# Voies : le nombre et la largeur viennent de la BD TOPO. k = 0 séparation de voies, 1 axe entre les deux sens.
lignes = []; compte = collections.Counter()
for l, w, voies, sens, n in axes:
    compte[voies] += l.length
    if n == 'Rond-point' or l.length < 20 or voies < 2 or not l.intersects(pres): continue
    a = 10 if noeuds[tuple(round(v) for v in l.coords[0])] > 2 else 0; z = 10 if noeuds[tuple(round(v) for v in l.coords[-1])] > 2 else 0
    if l.length - a - z < 8: continue
    c = shapely.ops.substring(l, a, l.length - z); double = sens == 'Double sens'
    if double and w < 5: continue          # deux sens qui se croisent sans marquage
    for k in range(1, voies):
        d = w * (k / voies - .5); axe = double and abs(d) < w / voies * .51 and (voies % 2 == 0 or k == voies // 2)
        q = c.offset_curve(d) if abs(d) > .05 else c
        for g in getattr(q, 'geoms', [q]):
            if g.length > 6: lignes.append((g, int(axe)))
print('voies', {k: f'{v / sum(compte.values()):.0%}' for k, v in compte.most_common()})
# Les trajets de la maquette, recalés sur la chaussée dessinée et posés dans la voie de droite.
Tx = shapely.STRtree([a[0] for a in axes]); LONLAT = lambda x, y: [round(math.degrees(x / (R * K)), 6), round(math.degrees(2 * math.atan(math.exp(y / (R * K))) - math.pi / 2), 6)]
def cale(r):
    c = r['c']; prises = []      # (abscisse de la manœuvre, part de la chaussée où sont les voies à prendre)
    a = np.r_[0, np.cumsum([math.hypot((v[0] - u[0]) * 72660, (v[1] - u[1]) * 111240) for u, v in zip(c, c[1:])])]
    for e in r['e']:
        if e['v']: k = [i for i, v in enumerate(e['v']) if v['take']]; prises.append((a[e['i']], (sum(k) / len(k) + .5) / len(e['v'])))
    p = np.array([(MX(x), MY(y)) for x, y in c]); s = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]; l = LineString(p); n = max(2, int(l.length / 3)); t = np.linspace(0, l.length, n); q = np.array([l.interpolate(u).coords[0] for u in t]); d = np.zeros(n); ok = np.zeros(n)
    for i in range(n):
        a, b = l.interpolate(max(0, t[i] - 4)), l.interpolate(min(l.length, t[i] + 4)); L_ = math.hypot(b.x - a.x, b.y - a.y) or 1; ux, uy = (b.x - a.x) / L_, (b.y - a.y) / L_; best = None
        for k in Tx.query(Point(q[i]).buffer(9)):
            ax, w, v, sens, nat = axes[k]; z = ax.project(Point(q[i])); e = ax.interpolate(z); f, g = ax.interpolate(max(0, z - 2)), ax.interpolate(min(ax.length, z + 2)); lg = math.hypot(g.x - f.x, g.y - f.y) or 1; cos = ((g.x - f.x) * ux + (g.y - f.y) * uy) / lg
            if abs(cos) < .82 or e.distance(Point(q[i])) > 8: continue
            lat = (e.x - q[i][0]) * uy - (e.y - q[i][1]) * ux; voie = next((f_ for x, f_ in prises if 0 < x - t[i] < 260), None); m = (w / 2 - w / max(v, 1) / 2 if w >= 5 else 0) if sens == 'Double sens' or v > 1 else 0; m = w * (voie - .5) if voie is not None and sens != 'Double sens' and v > 1 else m; h = abs(lat)      # positif : vers la droite
            if best is None or h < best[0]: best = (h, lat + m)
        if best: d[i], ok[i] = best[1], 1
    if ok.sum() > 1: d = np.interp(t, t[ok > 0], d[ok > 0]); d = ndimage.gaussian_filter1d(ndimage.median_filter(d, 7, mode='nearest'), 3, mode='nearest')
    v = np.gradient(q, axis=0); v /= np.maximum(np.hypot(*v.T), 1e-6)[:, None]; q = np.column_stack([q[:, 0] + v[:, 1] * d, q[:, 1] - v[:, 0] * d]); q = ndimage.gaussian_filter1d(q, 1.2, axis=0, mode='nearest')
    return dict(c=[LONLAT(*x) for x in q], i=[int(np.argmin(abs(t - x))) for x in s])
CALES = {f'{l}{n}': r for l in ('operaims',) for n, r in enumerate(L[l]['r'])} | {f'{k}{n}': r for k, m in (('matin', 'travail'), ('soir', 'maison')) for n, r in enumerate(D['moments'][k]['r'][m])} | {'vr0': VR}
cales = {k: cale(r) for k, r in CALES.items()}
# Ronds-points : les vraies branches, vues depuis l'entrée. Angles en degrés, dans le sens de la marche (0 = l'entrée, en bas).
anneaux = [a for a in axes if a[4] == 'Rond-point']; TA = shapely.STRtree([a[0] for a in anneaux])
def branches(r, i, j):
    p = [Point(MX(x), MY(y)) for x, y in r['c'][i:j + 1]]; m = LineString(p) if len(p) > 1 else p[0]; vus = set(TA.query(m.buffer(4))); g = unary_union([anneaux[k][0] for k in vus])
    for _ in range(6): vus |= set(k for k in TA.query(g.buffer(1.5)) if anneaux[k][0].distance(g) < 1.5); g = unary_union([anneaux[k][0] for k in vus])
    if g.is_empty: return None
    c = g.convex_hull.centroid; R_ = g.convex_hull.exterior.distance(c); ang = lambda q: math.degrees(math.atan2(q.y - c.y, q.x - c.x)); l = []
    for ax, w, v, sens, nat in axes:
        if nat == 'Rond-point': continue
        for q, z in ((0, 1), (ax.length, -1)):
            if Point(ax.interpolate(q)).distance(g) < 1.6: l.append((ang(ax.interpolate(q + z * min(14, ax.length))), sens == 'Double sens' or (sens == 'Sens direct') == (z == 1)))
    T_ = LineString([(MX(x), MY(y)) for x, y in r['c']]); av = LineString([(MX(x), MY(y)) for x, y in r['c'][:i + 1]]).length if i else 0; ap = av + (m.length if len(p) > 1 else 0); e0, s0 = ang(T_.interpolate(max(0, av - 14))), ang(T_.interpolate(ap + 14)); rel = lambda a: (a - e0) % 360; l = sorted((rel(a), s) for a, s in l); gr = []
    for a, s_ in l:
        if gr and a - gr[-1][-1][0] < 26: gr[-1].append((a, s_))
        else: gr.append([(a, s_)])
    if len(gr) > 1 and gr[0][0][0] + 360 - gr[-1][-1][0] < 26: gr[0] = [(a - 360, s_) for a, s_ in gr.pop()] + gr[0]
    t = [(round(sum(a for a, _ in q) / len(q)), any(s_ for _, s_ in q)) for q in gr]; ec = lambda a, b: abs((a - b + 180) % 360 - 180); so = rel(s0); sortie = min((a for a, s_ in t if s_), key=lambda a: ec(a, so), default=so); entree = min((a for a, _ in t), key=lambda a: ec(a, 0), default=0)
    if ec(entree, 0) > 40: entree = 0
    q = lambda a: round((a - entree) % 360); return dict(b=sorted(q(a) for a, s_ in t if s_ and a != entree), s=q(sortie), n=sum(1 for a, s_ in t if s_ and 0 < q(a) <= q(sortie)), r=round(R_))
rp = {k: {str(n): b for n, e in enumerate(r['e']) if e['k'] == 26 and (b := branches(r, e['i'], r['e'][n + 1]['i']))} for k, r in CALES.items()}
for k, v in rp.items(): print(k, {n: (b, CALES[k]['e'][int(n)]['x']) for n, b in v.items()})
# Passages piétons : des bandes de 50 cm, dans le sens de la rue
bandes = []; T = shapely.STRtree([a[0] for a in axes])
for e in json.load(open(I / 'osm.json'))['elements'] if (I / 'osm.json').exists() else []:
    if e['tags'].get('highway') != 'crossing' or e['tags'].get('crossing') in ('unmarked', 'no'): continue
    q = Point(MX(e['lon']), MY(e['lat']))
    if not pres.contains(q): continue
    i = T.nearest(q); l, w = axes[i][:2]
    if l.distance(q) > 5: continue
    s = l.project(q); a, b = l.interpolate(max(0, s - 1)), l.interpolate(min(l.length, s + 1)); d = math.hypot(b.x - a.x, b.y - a.y) or 1; ux, uy = (b.x - a.x) / d, (b.y - a.y) / d; c = l.interpolate(s); n = int((w + .2) // 1)
    for k in range(n):
        t = (k - (n - 1) / 2) * 1.0; x, y = c.x - uy * t, c.y + ux * t
        bandes.append(Polygon([(x + ux * i * 1.5 - uy * j * .25, y + uy * i * 1.5 + ux * j * .25) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]))
print(len(lignes), 'lignes au sol,', len(bandes), 'bandes')

# ————— tuiles —————
def tuile(z, x, y):
    n = 2 ** z; t = 2 * math.pi * R * K / n; o = -math.pi * R * K; return o + x * t, -o - (y + 1) * t, o + (x + 1) * t, -o - y * t
def index(z, b): n = 2 ** z; t = 2 * math.pi * R * K / n; o = math.pi * R * K; return range(int((b[0] + o) // t), int((b[2] + o) // t) + 1), range(int((o - b[3]) // t), int((o - b[1]) // t) + 1)
def encode(couches, b, marge=.015):
    X, Y, X2, Y2 = b; m = (X2 - X) * marge; c = box(X - m, Y - m, X2 + m, Y2 + m); q = (X2 - X) / 4096; out = []
    for nom, fs in couches.items():
        l = []
        for g, p, coupe in fs:
            g = g.intersection(c) if coupe else g
            for h in ([g] if g.geom_type in ('LineString', 'Point') else getattr(g, 'geoms', [g])):
                if h.is_empty or h.geom_type not in ('Polygon', 'LineString'): continue
                l.append(dict(geometry=shapely.transform(h, lambda a: np.column_stack([(a[:, 0] - X) / q, (a[:, 1] - Y) / q])), properties=p))
        if l: out.append(dict(name=nom, features=l))
    return gzip.compress(mvt.encode(out, default_options=dict(extents=4096, y_coord_down=False)), 9, mtime=0) if out else None
out = {'loin': {}, 'pres': {}}; zones = [box(MX(O), MY(S), MX(E), MY(N)), box(MX(3.9855), MY(49.2112), MX(4.0195), MY(49.2445))]; Tb = shapely.STRtree([b['g'] for b in bat]); veg = [(metres(shape(f['geometry'])).buffer(0), f['properties']['nature']) for f in lire('zone_de_vegetation')]
Tv = shapely.STRtree([v[0] for v in veg]); tot = collections.Counter()
for x, y in sorted({(x, y) for z in zones for xs, ys in [index(14, z.bounds)] for x in xs for y in ys}):
        b = tuile(14, x, y); c = box(*b); cb = c.buffer(40); ib = [bat[i] for i in Tb.query(cb)]
        ici = [v for v in ib if c.contains(v['g'].centroid)]      # un bâtiment n'est que dans une tuile
        om = unary_union([ombre(v['g'], min(v['m'] + v['p'] * .5, 32)) for v in ib if v['g'].area > 22]) if ib else Polygon()
        g = encode({'vegetation': [(veg[i][0], dict(f=int('bois' in veg[i][1].lower() or 'for' in veg[i][1].lower())), 1) for i in Tv.query(c)], 'trottoir': [(trottoirs.intersection(cb).simplify(.3), {}, 1)], 'chaussee': [(rues.intersection(cb).simplify(.2), {}, 1)], 'ombre': [(om.simplify(.4), {}, 1)],
                    'bati': [(v['g'], dict(h=v['m'], t=v['t'], v=v['v'], **({'r': 1} if v['p'] > .7 and pres.intersects(v['g']) else {})), 0) for v in ici]}, b)
        if g: out['loin'][f'14/{x}/{y}'] = base64.b64encode(g).decode(); tot['loin'] += len(g)
Tl = shapely.STRtree([l[0] for l in lignes]); Tz = shapely.STRtree(bandes) if bandes else None
xs, ys = index(16, pres.bounds)
for x in xs:
    for y in ys:
        b = tuile(16, x, y); c = box(*b)
        if not c.intersects(pres): continue
        fs = {'ligne': [(lignes[i][0], dict(k=lignes[i][1]), 1) for i in Tl.query(c)], 'bande': [(bandes[i], {}, 0) for i in (Tz.query(c) if bandes else []) if c.contains(bandes[i].centroid)]}
        g = encode(fs, b)
        if g: out['pres'][f'16/{x}/{y}'] = base64.b64encode(g).decode(); tot['pres'] += len(g)
# ————— maillage : toits et arbres, dessinés en une fois par la carte graphique —————
X0, Y0 = MX(4.0301), MY(49.2517); V, T, B = [], [], []; b64 = lambda a: base64.b64encode(gzip.compress(a.tobytes(), 9, mtime=0)).decode(); nb = 0
for i, v in enumerate(bat):
    if v['p'] <= .7 or not pres.intersects(v['g']): continue
    try: t = toit(v, [bat[k] for k in Tb.query(v['g'].buffer(1))])
    except Exception: t = None
    if not t: continue
    o = len(V); V += t[0]; d = len(T); T += [(q[0] + o, q[1] + o, q[2] + o, len(q) - 3) for q in t[1]]; B.append((d, len(T) - d, v['t'], v['v'])); nb += 1
V = np.array(V); V = np.round((V - [X0, Y0, 0]) * 20).astype('<i4'); T = np.array(T, '<i4'); u, inv = np.unique(V, axis=0, return_inverse=True); T[:, :3] = inv.ravel()[T[:, :3]]
delta = lambda a: np.vstack([a[:1], np.diff(a, axis=0)]).astype('<i4').T.copy()      # par colonne, en écarts : se compresse trois fois mieux
out['mesh'] = dict(o=[4.0301, 49.2517], k=K, v=b64(delta(u)), t=b64(delta(T)), b=b64(delta(np.array(B, '<i4')))); print(nb, 'toits,', len(T), 'triangles,', {k: round(len(v) / 1e3) for k, v in out['mesh'].items() if isinstance(v, str)}, 'Ko')
out['cales'] = cales; out['rp'] = rp; (W / 'ville.json').write_text(json.dumps(out)); print({k: (len(out[k]), f'{tot[k] / 1e6:.2f} Mo') for k in ('loin', 'pres')})
