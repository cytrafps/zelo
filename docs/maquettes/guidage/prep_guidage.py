"""Prépare la scène du guidage (IGN BD TOPO, Licence Ouverte 2.0) : bâtiments avec hauteur, chaussées,
végétation, trajet le plus rapide cathédrale → parking Erlon et ses manœuvres. Repère local en mètres,
origine au départ, x vers l'est, z vers le sud (comme three.js). Sortie : scene.json."""
import json, math, sys

D = sys.argv[1] if len(sys.argv) > 1 else 'ign'
T = json.load(open(sys.argv[2] if len(sys.argv) > 2 else 'trajet.json'))
LON0, LAT0 = T['r1'][0]
KX, KZ = 111320 * math.cos(math.radians(LAT0)), 110540
loc = lambda lon, lat: (round((lon - LON0) * KX, 1), round(-(lat - LAT0) * KZ, 1))

route = [loc(*p) for p in T['r1']]
# abscisse le long du trajet
cum = [0]
for a, b in zip(route, route[1:]):
    cum.append(cum[-1] + math.dist(a, b))

def pt_route(u):
    u = max(0, min(cum[-1], u))
    for i in range(1, len(cum)):
        if cum[i] >= u:
            k = (u - cum[i - 1]) / max(1e-6, cum[i] - cum[i - 1])
            return (route[i - 1][0] + (route[i][0] - route[i - 1][0]) * k, route[i - 1][1] + (route[i][1] - route[i - 1][1]) * k)
    return route[-1]
def cap_route(u):
    a, b = pt_route(u - 6), pt_route(u + 6); return math.atan2(b[0] - a[0], b[1] - a[1])

def cap_a(s, d=6):
    """cap (radians) du trajet autour de l'abscisse s"""
    def pt(u):
        u = max(0, min(cum[-1], u))
        for i in range(1, len(cum)):
            if cum[i] >= u:
                k = (u - cum[i - 1]) / max(1e-6, cum[i] - cum[i - 1])
                return (route[i - 1][0] + (route[i][0] - route[i - 1][0]) * k, route[i - 1][1] + (route[i][1] - route[i - 1][1]) * k)
        return route[-1]
    a, b = pt(s - d), pt(s + d)
    return math.atan2(b[0] - a[0], -(b[1] - a[1]))

# manœuvres : les vrais virages du tracé (> 30°), nommés d'après la rue où l'on entre
k = cum[-1] / sum(t[2] for t in T['troncons'])
def rue_a(s):
    nom = T['troncons'][0][1]
    for d0, n, L in T['troncons']:
        if d0 * k <= s: nom = n or nom
    return nom
ang = lambda u: (math.degrees(cap_a(u + 12) - cap_a(u - 12)) + 540) % 360 - 180
man = []; s0 = 15
while s0 < cum[-1] - 15:
    if abs(ang(s0)) > 30:
        u = max(range(int(s0), int(s0) + 30, 2), key=lambda v: abs(ang(v)))
        da = ang(u)
        man.append(dict(s=u, rue=rue_a(u + 40), sens='droite' if da > 0 else 'gauche', angle=round(da)))
        s0 = u + 30
    else:
        s0 += 2
man.append(dict(s=round(cum[-1]), rue='Parking Erlon', sens='arrivee', angle=0))

# nombre de voies du tronçon où l'on tourne, pour la bande de voies (seulement si l'IGN le donne)
routes = json.load(open(f'{D}/routes.json'))['features']
xmin, xmax = min(p[0] for p in route) - 260, max(p[0] for p in route) + 260
zmin, zmax = min(p[1] for p in route) - 260, max(p[1] for p in route) + 260
dedans = lambda q: xmin < q[0] < xmax and zmin < q[1] < zmax

rues = []
for f in routes:
    p = f['properties']; g = f['geometry']
    if p['nature'] in ('Escalier',):
        continue
    lines = g['coordinates'] if g['type'] == 'MultiLineString' else [g['coordinates']]
    voit = p['acces_vehicule_leger'] == 'Libre' and p['nature'] not in ('Sentier', 'Chemin')
    lw = p['largeur_de_chaussee'] or (3.2 * (p['nombre_de_voies'] or 1) if voit else 2.5)
    for ln in lines:
        q = [loc(*c[:2]) for c in ln]
        if any(dedans(z) for z in q):
            rues.append([round(float(lw), 1), 1 if voit else 0, p['nombre_de_voies'] or 0, [v for z in q for v in z], p['importance'], p['sens_de_circulation']])

def anneaux(feats, avec_h=False):
    out = []
    for f in feats:
        g = f['geometry']
        if not g:
            continue
        polys = g['coordinates'] if g['type'] == 'MultiPolygon' else [g['coordinates']]
        for pg in polys:
            ring = [loc(*c[:2]) for c in pg[0]]
            if ring[0] == ring[-1]:
                ring = ring[:-1]
            if len(ring) < 3 or not any(dedans(z) for z in ring):
                continue
            a = abs(sum(ring[i][0] * ring[(i + 1) % len(ring)][1] - ring[(i + 1) % len(ring)][0] * ring[i][1] for i in range(len(ring)))) / 2
            if a < 6:
                continue
            flat = [v for z in ring for v in z]
            out.append([round(f['properties'].get('hauteur') or 6, 1), flat] if avec_h else flat)
    return out


# — OpenStreetMap (ODbL) : voies, sens unique, limitations, passages piétons, stops, cédez-le-passage
import os
osm_v, osm_n = [], []
if os.path.exists(f'{D}/osm.json'):
    for e in json.load(open(f'{D}/osm.json'))['elements']:
        if e['type'] == 'way' and 'geometry' in e:
            osm_v.append((e['tags'], [loc(g['lon'], g['lat']) for g in e['geometry']]))
        elif e['type'] == 'node':
            osm_n.append((e['tags'], loc(e['lon'], e['lat'])))

def proj_seg(pt, a, b):
    ax, az = a; bx, bz = b; dx, dz = bx - ax, bz - az; L2 = dx * dx + dz * dz or 1e-9
    t = max(0, min(1, ((pt[0] - ax) * dx + (pt[1] - az) * dz) / L2))
    q = (ax + dx * t, az + dz * t); return math.dist(pt, q), q, math.atan2(dx, dz)

def osm_proche(pt, cap_ref=None, maxd=9):
    best = None
    for tags, g in osm_v:
        for a, b in zip(g, g[1:]):
            d, q, c = proj_seg(pt, a, b)
            if d < maxd and (best is None or d < best[0]):
                if cap_ref is not None:
                    da = abs((math.degrees(c - cap_ref) + 90) % 180 - 90)
                    if da > 35: continue
                best = (d, tags)
    return best[1] if best else None

# marquages : pour chaque chaussée IGN, voies et sens d'après OSM quand il le dit, sinon d'après l'IGN
for r_ in rues:
    w, voit, nb, flat, imp, sens = r_
    lanes, oneway = nb, sens in ('Sens direct', 'Sens inverse')
    if voit and len(flat) >= 4:
        mx, mz = flat[len(flat) // 2 // 2 * 2], flat[len(flat) // 2 // 2 * 2 + 1]
        c = math.atan2(flat[2] - flat[0], flat[3] - flat[1])
        t = osm_proche((mx, mz), c)
        if t:
            try: lanes = int(t.get('lanes', lanes) or lanes)
            except ValueError: pass
            oneway = t.get('oneway') == 'yes' or oneway
    r_[2] = lanes or (1 if oneway else 2 if w >= 6 else 1)
    r_[5] = 1 if oneway else 0

# chaussée roulable la plus proche d'un point : position projetée, cap, largeur
def chaussee(pt, maxd=10):
    best = None
    for w, voit, nb, flat, imp, ow in rues:
        if not voit: continue
        for i in range(0, len(flat) - 3, 2):
            d, q, c = proj_seg(pt, (flat[i], flat[i + 1]), (flat[i + 2], flat[i + 3]))
            if d < maxd and (best is None or d < best[0]): best = (d, q, c, w)
    return best

marques = []   # [type, x, z, cap, largeur] — passages piétons et lignes d'arrêt, aux vraies positions OSM
for tags, pt in osm_n:
    hw, cr = tags.get('highway'), tags.get('crossing', '')
    typ = 'pieton' if (hw == 'crossing' or cr) and any(k in cr for k in ('marked', 'traffic_signals', 'zebra')) or tags.get('crossing:markings') not in (None, 'no') else \
          'stop' if hw == 'stop' else 'cedez' if hw == 'give_way' else None
    if not typ: continue
    c = chaussee(pt)
    if c: marques.append([typ, round(c[1][0], 1), round(c[1][1], 1), round(c[2], 3), c[3]])

# limitation le long du trajet (OSM maxspeed) : [abscisse, km/h], seulement quand elle est connue
vmax = []
for i in range(0, int(cum[-1]), 10):
    t = osm_proche(pt_route(i), cap_route(i), 8) if osm_v else None
    v = t.get('maxspeed') if t else None
    v = int(v) if v and v.isdigit() else None
    if not vmax or vmax[-1][1] != v: vmax.append([i, v])

# feux tricolores (OSM) : ceux du trajet, avec leur abscisse ; une manœuvre à moins de 25 m d'un feu se dit « au feu »
def s_sur_route(pt):
    best = (1e9, 0)
    for i in range(len(route) - 1):
        d, q, c = proj_seg(pt, route[i], route[i + 1])
        if d < best[0]: best = (d, cum[i] + math.dist(route[i], q))
    return best
feux = []
for tags, pt in osm_n:
    if tags.get('highway') == 'traffic_signals' or tags.get('crossing') == 'traffic_signals':
        d, u = s_sur_route(pt)
        if d < 14 and u > 20: feux.append(round(u))
feux = sorted(set(feux))
# dédoublonner les feux d'un même carrefour
fx = []
for u in feux:
    if not fx or u - fx[-1] > 25: fx.append(u)
feux = fx
for m in man:
    m['feu'] = any(abs(u - m['s']) < 30 for u in feux) and m['sens'] != 'arrivee'

bats = anneaux(json.load(open(f'{D}/bat0.json'))['features'], True)
veg = anneaux(json.load(open(f'{D}/veg.json'))['features'])

alt = [loc(*p) for p in T.get('r2', [])]
json.dump(dict(route=[v for p in route for v in p], alt=[v for p in alt for v in p], cum=[round(c, 1) for c in cum], man=man, rues=rues, bats=bats, veg=veg,
               marques=marques, vmax=vmax, feux=feux, cine=loc(4.02672, 49.256374), erlon=loc(4.026284, 49.256643)),
          open('scene.json', 'w'), separators=(',', ':'))
print(len(bats), 'bâtiments,', len(rues), 'tronçons,', round(cum[-1]), 'm')
print(json.dumps(man, ensure_ascii=False))
from collections import Counter
print(Counter(m[0] for m in marques), 'limitations :', vmax, 'feux :', feux, [(m['rue'], m['feu']) for m in man])
