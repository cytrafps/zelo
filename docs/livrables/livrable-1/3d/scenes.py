"""Rendus Blender des visuels du rapport Zelo. Usage : python3 scenes.py <nom> [hd]"""
import sys; sys.path.insert(0, '.')
from lib import *
name = sys.argv[1]; hd = 'hd' in sys.argv
CAM = ((9.5, -12.5, 6.2), 66)   # même angle et même focale pour les trois vignettes

if name == 'v1':      # affichée libre, mais occupée
    reset((1400, 1050) if hd else (700, 525), 64 if hd else 24); mm = M(); ground()
    box('place', (5.2, 2.6, 0.01), (0, -1.9, 0.005), mm['concrete'], bevel=0)
    borne((2.3, 0.05, 0), 0, mm=mm)
    car((-0.15, -1.9, 0), 0, mm=mm)
    studio(target=(0.5, -1, 0.6), key=2600, az=-110, el=48)
    camera(CAM[0], (0.5, -1.3, 0.7), lens=CAM[1])

elif name == 'v2':    # vérifiée : place libre, borne allumée
    reset((1400, 1050) if hd else (700, 525), 64 if hd else 24); mm = M(); ground()
    box('place', (5.2, 2.6, 0.01), (0, -1.9, 0.005), mm['concrete'], bevel=0)
    place(0, -1.9, mm=mm, m=mm['blue'])
    borne((2.3, 0.05, 0), 0, mm=mm)
    studio(target=(0.5, -1, 0.6), key=2600, az=-110, el=48)
    camera((7.2, -8.6, 3.6), (1.2, -1.0, 0.8), lens=60)

elif name == 'v3':    # parking à niveaux, « Ma voiture » au -2
    reset((1400, 1050) if hd else (700, 525), 64 if hd else 24); mm = M(); ground()
    H = 2.6
    for k in range(3):
        z = k * H
        box('dalle', (13, 7, 0.3), (0, 0, z + 0.15), mm['concrete'], bevel=0.04)
        for x in (-6, 0, 6):
            for y in (-3.2, 3.2):
                if k < 2:
                    box('poteau', (0.4, 0.4, H - 0.3), (x, y, z + 0.3 + (H - 0.3) / 2), mm['body'], bevel=0.03)
        for i, x in enumerate((-4.2, -1.4, 1.4, 4.2)):
            place(x, -1.6, math.pi / 2, w=2.5, l=5.0, mm=mm, t=0.06).location.z = z + 0.3
            if (k, i) in ((0, 0), (0, 3), (1, 0), (2, 1), (2, 2)):
                car((x, -1.4, z + 0.3), math.pi / 2, mm=mm)
        # Ma voiture : niveau du milieu, place repérée en bleu.
    me = car((1.4, -1.4, H + 0.3), math.pi / 2, mm=mm)
    cyl('halo', 1.7, 0.01, (1.4, -1.4, H + 0.31), mm['blue'])
    studio(target=(0, 0, 3), key=5200, az=-100, el=68, dist=24, size=16)
    camera((17, -24, 13), (0, -0.5, 2.6), lens=52)

elif name in ('avant', 'pendant', 'apres'):
    reset((900, 760) if hd else (450, 380), 64 if hd else 24); mm = M(); ground()
    if name == 'avant':
        pompe((2.0, 0.9, 0), 0, mm=mm)
        car((-0.4, -1.0, 0), 0, mm=mm)
    elif name == 'pendant':
        box('route', (30, 4.2, 0.02), (0, 0, 0.01), mm['road'], bevel=0)
        for x in range(-14, 15, 2):
            box('tiret', (1.0, 0.1, 0.022), (x, 1.05, 0.012), mm['mark'], bevel=0)
        box('trajet', (30, 0.28, 0.024), (0, -1.05, 0.013), mm['blue'], bevel=0)
        car((0, -1.05, 0), 0, mm=mm)
    else:
        box('place', (5.2, 2.6, 0.01), (0, -1.9, 0.005), mm['concrete'], bevel=0)
        b = borne((2.3, 0.05, 0), 0, mm=mm, cable_to=(1.95, -1.05, 0.75))
        car((-0.15, -1.9, 0), 0, mm=mm)
    studio(target=(0.3, -1, 0.6), key=2600, az=-110, el=48)
    camera((9.5, -12.5, 6.2), (0.3, -1.0, 0.7), lens=58)

elif name == 'ville':
    import random; random.seed(7)
    reset((2480, 1640) if hd else (1240, 820), 64 if hd else 20); mm = M(); ground()
    N, P = 4, 7.0          # 4 x 4 îlots, pas de 7 m (maquette à l'échelle libre)
    box('voirie', (N * P + 1, N * P + 1, 0.06), (0, 0, 0.03), mm['road'], bevel=0.03)
    for i in range(N):
        for j in range(N):
            cx, cy = (i - (N - 1) / 2) * P, (j - (N - 1) / 2) * P
            box('ilot', (P - 2, P - 2, 0.12), (cx, cy, 0.06), mm['maquette'], bevel=0.05)
            if (i, j) == (2, 0):      # l'îlot d'arrivée : un parking avec bornes
                for k in range(3):
                    place(cx - 1.4 + k * 1.4, cy, math.pi / 2, w=1.3, l=2.6, mm=mm, m=mm['mark'], t=0.05).location.z = 0.12
                car((cx - 1.4, cy, 0.12), math.pi / 2, scale=0.55, mm=mm)
                cyl('halo', 1.05, 0.012, (cx + 1.4, cy, 0.125), mm['blue'])
                car((cx + 1.4, cy, 0.13), math.pi / 2, scale=0.55, mm=mm)
                borne((cx, cy + 1.75, 0.12), math.pi, mm=mm).scale = (0.55,) * 3
                continue
            if (i, j) in ((0, 3), (3, 2)):   # parcs : arbres
                for _ in range(7):
                    r = random.uniform(0.45, 0.8)
                    x, y = cx + random.uniform(-1.8, 1.8), cy + random.uniform(-1.8, 1.8)
                    cyl('tronc', 0.06, 0.5, (x, y, 0.37), mm['body'])
                    bpy.ops.mesh.primitive_uv_sphere_add(radius=r, location=(x, y, 0.62 + r * 0.8), segments=32, ring_count=16)
                    o = bpy.context.object; o.data.materials.append(mm['tree']); bpy.ops.object.shade_smooth()
                continue
            # Immeubles : 2 à 4 volumes par îlot, hauteurs plus fortes au centre.
            centre = 1.0 - (abs(i - 1.5) + abs(j - 1.5)) / 3.0
            for (dx, dy, w, d) in ((-1.2, -1.2, 2.2, 2.2), (1.2, -1.2, 2.2, 2.2), (-1.2, 1.2, 2.2, 2.2), (1.2, 1.2, 2.2, 2.2)):
                if random.random() < 0.2:
                    continue
                h = random.uniform(1.2, 2.2) + centre * random.uniform(2, 6)
                box('immeuble', (w, d, h), (cx + dx, cy + dy, 0.12 + h / 2), mm['maquette'], bevel=0.06)
                if h > 4 and random.random() < 0.6:   # retrait en attique
                    box('attique', (w * 0.6, d * 0.6, 0.8), (cx + dx, cy + dy, 0.12 + h + 0.4), mm['maquette'], bevel=0.05)
    # Trajet bleu : de la station (îlot 0,0) à l'arrivée (îlot 2,0), par les rues.
    pts = [(-7.0, 14.0), (-7.0, -7.0), (4.9, -7.0), (4.9, -9.0)]
    cu = bpy.data.curves.new('trajet', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = 0.2; cu.bevel_resolution = 4
    sp = cu.splines.new('POLY'); sp.points.add(len(pts) - 1)
    for p, (x, y) in zip(sp.points, pts):
        p.co = (x, y, 0.2, 1)
    o = bpy.data.objects.new('trajet', cu); bpy.context.collection.objects.link(o); o.data.materials.append(mm['blue'])
    studio(target=(0, 0, 2), key=16000, az=-120, el=58, dist=45, size=34)
    bpy.context.scene.world.node_tree.nodes['Background'].inputs[1].default_value = 0.7
    camera((38, -46, 40), (0, -1.5, 0), lens=58)

render(str(__import__('pathlib').Path(__file__).resolve().parent / 'out' / f"{name}{'-hd' if hd else ''}.png"))
