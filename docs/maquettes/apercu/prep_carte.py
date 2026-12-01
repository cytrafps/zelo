"""Prépare le plan de l'aperçu à partir des données IGN BD TOPO (Licence Ouverte 2.0).
Calcule trois itinéraires réels (le plus rapide + deux variantes) de la rue Libergier
au parking Erlon, et un vers le parking Boulingrin. Sortie : carte.json en coordonnées du plan (412 × 560)."""
import heapq, json, math, sys
from collections import defaultdict

D = sys.argv[1] if len(sys.argv) > 1 else 'ign'
LAT0 = 49.256
KX, KY = 111320 * math.cos(math.radians(LAT0)), 110540
m = lambda lon, lat: (lon * KX, lat * KY)

PTS = {  # géocodeur IGN (data.geopf.fr/geocodage), 30/11/2026
    'depart': (4.027466, 49.251319),   # rue Libergier, là où l'accueil gare la voiture
    'erlon': (4.026284, 49.256643),    # Parking Erlon
    'cine': (4.02672, 49.256374),      # 72 place Drouet-d'Erlon (Opéraims)
    'bouling': (4.032346, 49.26089),   # Parking Boulingrin
}

routes = json.load(open(f'{D}/routes.json'))['features']
G = defaultdict(list)
key = lambda p: (round(p[0], 1), round(p[1], 1))
roulable = []
for f in routes:
    p = f['properties']; g = f['geometry']
    lines = g['coordinates'] if g['type'] == 'MultiLineString' else [g['coordinates']]
    for ln in lines:
        xy = [m(*c[:2]) for c in ln]
        ok = p['acces_vehicule_leger'] == 'Libre' and p['nature'] not in ('Sentier', 'Escalier', 'Chemin')
        if not ok:
            continue
        L = sum(math.dist(xy[i], xy[i + 1]) for i in range(len(xy) - 1))
        v = (p['vitesse_moyenne_vl'] or 30) / 3.6
        t = L / v + 4
        nom = p['nom_collaboratif_gauche'] or p['nom_collaboratif_droite'] or ''
        a, b = key(xy[0]), key(xy[-1])
        sens = p['sens_de_circulation']
        e = dict(xy=xy, t=t, L=L, nom=nom)
        if sens in ('Double sens', 'Sans objet', 'Sens direct'):
            G[a].append((b, e, False))
        if sens in ('Double sens', 'Sans objet', 'Sens inverse'):
            G[b].append((a, e, True))
        roulable.append(e)

noeuds = list(G)
proche = lambda pt: min(noeuds, key=lambda n: math.dist(n, m(*pt)))

def chemin(a, b, poids):
    dist = {a: 0}; prev = {}; q = [(0, a)]
    while q:
        d, n = heapq.heappop(q)
        if n == b:
            break
        if d > dist[n]:
            continue
        for v, e, inv in G[n]:
            nd = d + e['t'] * poids.get(id(e), 1)
            if nd < dist.get(v, 1e18):
                dist[v] = nd; prev[v] = (n, e, inv); heapq.heappush(q, (nd, v))
    pts, es, n = [], [], b
    while n != a:
        p, e, inv = prev[n]
        seg = e['xy'][::-1] if inv else e['xy']
        pts = seg[1:] + pts if pts else seg
        es.append(e); n = p
    return pts, es[::-1]

A, B = proche(PTS['depart']), proche(PTS['erlon'])
r1, e1 = chemin(A, B, {})
pen = {id(e): 4 for e in e1}
r2, e2 = chemin(A, B, pen)
pen = {id(e): 4 for e in e1 + e2}
r3, e3 = chemin(A, B, pen)
r4, e4 = chemin(A, proche(PTS['bouling']), {})

def resume(es, contre=()):
    t = sum(e['t'] for e in es); L = sum(e['L'] for e in es)
    noms = defaultdict(float)
    for e in es:
        if id(e) not in contre and e['nom']:
            noms[e['nom']] += e['L']
    return dict(min=t / 60, km=L / 1000, rue=max(noms, key=noms.get) if noms else '')


# — noms de rues lisibles
import re
ABR = {'R': 'Rue', 'BD': 'Bd', 'AV': 'Av.', 'PL': 'Place', 'CRS': 'Cours', 'IMP': 'Impasse', 'ALL': 'Allée', 'QU': 'Quai'}
PETITS = {'de', 'du', 'des', 'la', 'le', 'les', 'à', 'au', 'aux', 'et', "d'", "l'"}
def joli(n):
    if not n: return ''
    mots = n.split()
    out = [ABR.get(mots[0], mots[0].capitalize())]
    for w in mots[1:]:
        lw = w.lower()
        if lw[:2] in ("d'", "l'"): out.append(lw[:2] + lw[2:].capitalize()); continue
        out.append(lw if lw in PETITS else '-'.join(x.capitalize() for x in lw.split('-')))
    return ' '.join(out).replace('General', 'Général')

# — première manœuvre, tirée de la géométrie du trajet : premier vrai virage (> 30°),
#   pas un simple changement de nom de rue
def manoeuvre(pts, es):
    """pts : le tracé orienté du départ à l'arrivée ; es : ses tronçons, pour nommer les rues"""
    cum = [0]
    for u, v in zip(pts, pts[1:]): cum.append(cum[-1] + math.dist(u, v))
    def pt(s):
        s = max(0, min(cum[-1], s))
        for i in range(1, len(cum)):
            if cum[i] >= s:
                k = (s - cum[i - 1]) / max(1e-6, cum[i] - cum[i - 1]); return (pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * k, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * k)
        return pts[-1]
    def nom(q):
        return min(es, key=lambda e: min(math.dist(q, z) for z in e['xy']))['nom']
    cap = lambda s: math.atan2(pt(s + 8)[0] - pt(s - 8)[0], pt(s + 8)[1] - pt(s - 8)[1])
    ang = lambda u: (math.degrees(cap(u + 12) - cap(u - 12)) + 540) % 360 - 180
    s = 15
    while s < cum[-1] - 15:
        if abs(ang(s)) > 30:
            u = max(range(int(s), int(s) + 30, 2), key=lambda v: abs(ang(v)))
            # repère en mètres, y vers le nord : un cap qui augmente tourne à droite
            return dict(m=round(u / 10) * 10, rue=joli(nom(pt(u + 40))), sens='droite' if ang(u) > 0 else 'gauche', depart=joli(nom(pts[0])))
        s += 2
    return dict(m=round(cum[-1] / 10) * 10, rue='', sens='droite', depart=joli(nom(pts[0])))

ids1 = {id(e) for e in e1}
info = dict(man=manoeuvre(r1, e1), manB=manoeuvre(r4, e4), rapide=resume(e1), alt1=resume(e2, ids1), alt2=resume(e3, ids1 | {id(e) for e in e2} | {id(e) for e in e3 if 'LIBERGIER' in e['nom']}), bouling=resume(e4))

# cadrage : tous les trajets et points tiennent dans x 34..378, y 92..468 du plan
tout = r1 + r2 + r3 + r4 + [m(*p) for p in PTS.values()]
x0, x1 = min(p[0] for p in tout), max(p[0] for p in tout)
y0, y1 = min(p[1] for p in tout), max(p[1] for p in tout)
s = min(344 / (x1 - x0), 376 / (y1 - y0))
cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
P = lambda p: (round(206 + (p[0] - cx) * s), round(280 - (p[1] - cy) * s))
dedans = lambda q: -160 < q[0] < 572 and -160 < q[1] < 940

def poly(feats, mini=0):
    out = []
    for f in feats:
        g = f['geometry']
        if not g:
            continue
        polys = g['coordinates'] if g['type'] == 'MultiPolygon' else [g['coordinates']]
        for pg in polys:
            ring = [P(m(*c[:2])) for c in pg[0]]
            if any(dedans(q) for q in ring):
                xs = [q[0] for q in ring]; ys = [q[1] for q in ring]
                if (max(xs) - min(xs)) * (max(ys) - min(ys)) >= mini:
                    out.append('M' + 'L'.join(f'{q[0]:g},{q[1]:g}' for q in ring) + 'Z')
    return out

bat = []
for f in ('bat0.json', 'bat5000.json'):
    bat += poly(json.load(open(f'{D}/{f}'))['features'], 5)
veg = poly(json.load(open(f'{D}/zone_de_vegetation.json'))['features'])
eau = poly(json.load(open(f'{D}/surface_hydrographique.json'))['features'])

rues = {'r1': [], 'r2': [], 'r3': [], 'pieton': []}
for f in routes:
    p = f['properties']; g = f['geometry']
    lines = g['coordinates'] if g['type'] == 'MultiLineString' else [g['coordinates']]
    imp = p['importance']
    cls = 'pieton' if p['acces_vehicule_leger'] != 'Libre' or p['nature'] in ('Sentier', 'Escalier', 'Chemin') else ('r1' if imp in ('1', '2', '3') else 'r2' if imp == '4' else 'r3')
    for ln in lines:
        q = [P(m(*c[:2])) for c in ln]
        if any(dedans(z) for z in q):
            rues[cls].append('M' + 'L'.join(f'{z[0]:g},{z[1]:g}' for z in q))

pl = lambda r: [P(p) for p in r]
lib = defaultdict(list)
for e in e1 + e2 + e4:
    if e['nom']: lib[e['nom']].append(e)
libelles = []
for nom, es in sorted(lib.items(), key=lambda kv: -sum(e['L'] for e in kv[1]))[:7]:
    e = max(es, key=lambda e: e['L'])
    q = [P(p) for p in e['xy']]
    if q[0][0] > q[-1][0]: q = q[::-1]   # texte lisible de gauche à droite
    if math.dist(q[0], q[-1]) > 26: libelles.append(dict(nom=joli(nom), pts=q))
out = dict(
    bat=' '.join(bat), veg=' '.join(veg), eau=' '.join(eau), rues={k: ' '.join(v) for k, v in rues.items()},
    trajets=dict(rapide=pl(r1), alt1=pl(r2), alt2=pl(r3), bouling=pl(r4)),
    libelles=libelles, points={**{k: P(m(*v)) for k, v in PTS.items()}, 'depart': P(r1[0])}, info=info, echelle=s,
)
json.dump(out, open('carte.json', 'w'), separators=(',', ':'))
print(json.dumps(info, ensure_ascii=False, indent=1), len(bat), 'bâtiments', round(len(json.dumps(out)) / 1024), 'Ko')
