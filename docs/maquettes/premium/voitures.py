"""Voitures de Zelo : formes génériques (aucune marque), modélisées pour l'app avec Blender (bpy 5.3).
Une cage lissée par véhicule, puis passages de roue, vitres, feux, joints de porte et jantes.
Repère : x vers l'avant, y vers la gauche, z vers le haut, en mètres. Sortie : voitures.json (positions et
normales quantifiées, une entrée par matière), lue par premium.js."""
import base64, json, math, sys
import bpy, bmesh, numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

# Profils de côté. Chaque anneau : x au bas, x à la ceinture, x au toit, demi-largeur, hauteurs (bas, ceinture, toit),
# demi-largeur du toit. « None » au toit : pas de pavillon, l'anneau appartient au capot.
FORMES = {
    'citadine': dict(roue=.315, voie=.75, essieux=(1.28, -1.27), garde=.17, anneaux=[
        # xb,    xc,    xt,    lb,   lc,   zbas, zcein, ztoit, lt
        (1.93,  1.84,  1.84,  .70,  .60,  .24,  .66,  .675, None),
        (1.80,  1.72,  1.70,  .81,  .72,  .20,  .76,  .80,  None),
        (1.45,  1.42,  1.42,  .855, .785, .17,  .855, .905, None),
        (1.02,  1.00,  .99,   .865, .80,  .17,  .915, .965, None),
        (.72,   .80,   .70,   .87,  .80,  .17,  .94,  1.03, 'pb'),
        (.30,   .42,   .08,   .87,  .80,  .17,  .95,  1.37, .57),
        (.02,   .06,  -.12,   .87,  .80,  .17,  .955, 1.435, .575),
        (-.06, -.03,  -.22,   .87,  .80,  .17,  .96,  1.445, .575),
        (-.72, -.72,  -.74,   .87,  .795, .17,  .975, 1.45, .565),
        (-.80, -.80,  -.84,   .87,  .795, .17,  .98,  1.445, .56),
        (-1.30, -1.28, -1.30, .87,  .785, .19,  1.00, 1.405, .53),
        (-1.62, -1.62, -1.52, .86,  .765, .21,  1.01, 1.36, .50),
        (-1.86, -1.82, -1.62, .82,  .72,  .23,  1.00, 1.31, .47),
    ], vitres=[(5, 6, 0), (7, 8, 0), (9, 10, 0)]),
    'suv': dict(roue=.365, voie=.79, essieux=(1.36, -1.33), garde=.22, anneaux=[
        (2.10,  2.03,  2.03,  .74,  .64,  .30,  .80,  .82,  None),
        (1.98,  1.92,  1.90,  .85,  .76,  .26,  .92,  .955, None),
        (1.58,  1.56,  1.56,  .905, .83,  .23,  1.00, 1.045, None),
        (1.10,  1.08,  1.08,  .915, .85,  .23,  1.05, 1.095, None),
        (.78,   .84,   .74,   .92,  .85,  .23,  1.075, 1.16, 'pb'),
        (.34,   .46,   .16,   .92,  .85,  .23,  1.085, 1.55, .62),
        (.04,   .08,  -.06,   .92,  .85,  .23,  1.09, 1.625, .63),
        (-.04, -.02,  -.16,   .92,  .85,  .23,  1.095, 1.64, .63),
        (-.76, -.76,  -.78,   .92,  .845, .23,  1.11, 1.655, .625),
        (-.84, -.84,  -.88,   .92,  .845, .23,  1.115, 1.655, .62),
        (-1.46, -1.44, -1.46, .92,  .835, .25,  1.13, 1.63, .60),
        (-1.84, -1.84, -1.76, .91,  .815, .27,  1.13, 1.58, .57),
        (-2.08, -2.05, -1.88, .87,  .77,  .30,  1.11, 1.52, .54),
    ], vitres=[(5, 6, 0), (7, 8, 0), (9, 10, 0)]),
    'utilitaire': dict(roue=.335, voie=.79, essieux=(1.55, -1.45), garde=.20, anneaux=[
        (2.24,  2.18,  2.18,  .76,  .66,  .28,  .80,  .82,  None),
        (2.12,  2.06,  2.04,  .87,  .79,  .24,  .94,  .97,  None),
        (1.84,  1.82,  1.82,  .915, .85,  .21,  1.03, 1.08, None),
        (1.56,  1.55,  1.55,  .925, .87,  .21,  1.08, 1.13, None),
        (1.32,  1.40,  1.30,  .93,  .87,  .21,  1.10, 1.20, 'pb'),
        (.98,   1.06,  .82,   .93,  .875, .21,  1.11, 1.76, .70),
        (.62,   .64,   .58,   .93,  .88,  .21,  1.12, 1.88, .74),
        (.42,   .42,   .40,   .93,  .885, .21,  1.12, 1.91, .76),
        (.10,   .10,   .10,   .93,  .885, .21,  1.12, 1.925, .77),
        (-.70, -.70,  -.70,   .93,  .885, .21,  1.12, 1.93, .77),
        (-1.60, -1.60, -1.60, .93,  .885, .21,  1.12, 1.92, .77),
        (-2.12, -2.12, -2.12, .92,  .875, .24,  1.12, 1.90, .76),
        (-2.34, -2.33, -2.30, .88,  .83,  .26,  1.12, 1.86, .72),
    ], vitres=[(5, 6, 0)]),
}
MAT = {'caisse': 0, 'vitre': 1, 'noir': 2, 'pneu': 3, 'jante': 4, 'phare': 5, 'feu': 6, 'plaque': 7}


def vide():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for n in MAT:
        bpy.data.materials.new(n)


def objet(nom, me):
    o = bpy.data.objects.new(nom, me)
    bpy.context.scene.collection.objects.link(o)
    if not me.materials:
        for n in MAT:
            me.materials.append(bpy.data.materials[n])
    return o


def anneau(a):
    """Un anneau de la cage, du bas de caisse à l'axe du toit : 10 points."""
    xb, xc, xt, lb, lc, zb, zc, zt, lt = a
    flanc = lambda t: xb + (xc - xb) * t
    bas = [(flanc(0), lb - .10, zb), (flanc(.15), lb - .015, zb + .10), (flanc(.45), lb, zb + (zc - zb) * .42),
           (flanc(.75), lb - .012, zb + (zc - zb) * .74), (flanc(.95), lc + .012, zc - .045), (xc, lc - .03, zc)]
    if lt is None or lt == 'pb':     # capot, ou pied du pare-brise
        h = [(xt + (xc - xt) * k, l * (lc - .03), zc + (zt - zc) * q) for k, l, q in ((.6, .84, .45), (.35, .62, .75), (.1, .33, .95), (0, 0, 1))]
    else:
        h = [(xc + (xt - xc) * .86, lt + .045, zt - .105), (xt, lt - .03, zt - .028), (xt, lt * .52, zt - .003), (xt, 0, zt + .004)]
    return bas + h


def coque(f):
    A = [anneau(a) for a in f['anneaux']]
    n, m = len(A), len(A[0])
    bm = bmesh.new()
    V = [[bm.verts.new(p) for p in r] for r in A]
    pare = next(i for i, a in enumerate(f['anneaux']) if a[8] == 'pb')
    def face(vs, mat):
        fc = bm.faces.new(vs); fc.material_index = MAT[mat]; fc.smooth = True
    for i in range(n - 1):
        for j in range(m - 1):
            mat = 'caisse'
            if i == pare and j >= 6: mat = 'vitre'                                   # pare-brise
            if any(i == a and j == 5 for a, b, _ in f['vitres']): mat = 'vitre'      # vitres latérales
            if any(i == b and j == 5 for a, b, _ in f['vitres'][:-1]): mat = 'noir'  # montant milieu
            face((V[i][j], V[i + 1][j], V[i + 1][j + 1], V[i][j + 1]), mat)
    def bouchon(r, sens, arriere):
        """Face avant ou arrière : une grille entre le flanc, l'axe et le haut."""
        k0 = 5; rows, cols = range(k0 + 1), range(k0, m)
        G = {}
        bx = (.055 if not arriere else -.05)
        for i in rows:
            for k in cols:
                if k == k0: G[i, k] = V[r][i]; continue
                if i == k0: G[i, k] = V[r][k]; continue
                p, t = A[r][i], (k - k0) / (m - 1 - k0)
                G[i, k] = bm.verts.new((p[0] + bx * math.sin(t * math.pi / 2) * (1 if i < 4 else .5), p[1] * (1 - t) ** 1 * 1.0, p[2]))
        for i in range(k0):
            for k in range(k0, m - 1):
                q = (G[i, k], G[i, k + 1], G[i + 1, k + 1], G[i + 1, k])
                face(q if sens else q[::-1], 'caisse')
        return
    if True:
        bouchon(0, True, False)
        # arrière : lunette dans le hayon
        r = n - 1; k0 = 5
        P = A[r]
        bas_axe = [bm.verts.new((P[i][0] - .05 * (1 if i < 5 else .8), 0, P[i][2])) for i in range(6)]
        mid = [bm.verts.new((P[i][0] - .035, P[i][1] * .55, P[i][2])) for i in range(6)]
        for i in range(5):
            face((V[r][i], mid[i], mid[i + 1], V[r][i + 1])[::-1][::-1], 'caisse'); face((mid[i], bas_axe[i], bas_axe[i + 1], mid[i + 1]), 'caisse')
        lun = f['anneaux'][-1][8] and len(f['vitres']) > 1
        # de la ceinture au toit
        face((V[r][5], mid[5], V[r][7], V[r][6]), 'caisse')
        face((mid[5], bas_axe[5], V[r][9], V[r][8]), 'vitre'); face((mid[5], V[r][8], V[r][7]), 'vitre')
    # dessous
    for i in range(n - 1):
        a, b = A[i], A[i + 1]
        x0 = V[i][0]; x1 = V[i + 1][0]
        c0 = bm.verts.new((a[0][0], 0, a[0][2])) if i == 0 else c1
        c1 = bm.verts.new((b[0][0], 0, b[0][2]))
        face((x0, c0, c1, x1), 'noir')
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.001)
    bmesh.ops.mirror(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], axis='Y', merge_dist=.002)
    bmesh.ops.holes_fill(bm, edges=[e for e in bm.edges if e.is_boundary], sides=0)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for fc in bm.faces: fc.smooth = True
    # arêtes tenues : ceinture, bas de caisse, tour des vitres
    cr = bm.edges.layers.float.new('crease_edge')
    for e in bm.edges:
        ms = {fc.material_index for fc in e.link_faces}
        if len(ms) > 1: e[cr] = .75
        zs = [v.co.z for v in e.verts]
    me = bpy.data.meshes.new('coque'); bm.to_mesh(me); bm.free()
    o = objet('coque', me)
    s = o.modifiers.new('s', 'SUBSURF'); s.levels = s.render_levels = 2
    bpy.context.view_layer.objects.active = o; o.select_set(True)
    bpy.ops.object.modifier_apply(modifier='s')
    return o


def lathe(profil, n, mat, nom, y0, cote):
    bm = bmesh.new(); R = []
    for r, y in profil:
        R.append([bm.verts.new((r * math.cos(t * 2 * math.pi / n), cote * (y0 + y), r * math.sin(t * 2 * math.pi / n))) for t in range(n)])
    for a, b in zip(R, R[1:]):
        for t in range(n):
            q = (a[t], a[(t + 1) % n], b[(t + 1) % n], b[t]); fc = bm.faces.new(q if cote < 0 else q[::-1]); fc.material_index = MAT[mat]; fc.smooth = True
    me = bpy.data.meshes.new(nom); bm.to_mesh(me); bm.free(); return objet(nom, me)


def roue(R, x, y, cote):
    out = []
    w = .10
    out.append(lathe([(R * .66, -.02), (R * .69, .045), (R * .74, .068), (R * .90, .070), (R * .965, .052), (R, .015), (R, -.10), (R * .95, -.14)], 48, 'pneu', 'pneu', 0, cote))
    out.append(lathe([(R * .70, .040), (R * .685, .052), (R * .655, .050), (R * .635, .02), (R * .62, -.06)], 48, 'jante', 'jante', 0, cote))
    out.append(lathe([(R * .64, -.055), (0.001, -.055)], 40, 'noir', 'fond', 0, cote))
    out.append(lathe([(R * .16, .034), (R * .145, .044), (.001, .046)], 24, 'jante', 'moyeu', 0, cote))
    bm = bmesh.new()
    for k in range(5):
        for d in (-1, 1):
            a0 = k * 2 * math.pi / 5 + math.pi / 2; h0, h1 = .017, .020
            pts = []
            for r, off, yy in ((R * .10, d * .030, .036), (R * .66, d * .058, .040)):
                for s in (-1, 1):
                    o = off + s * (h0 if r < R * .3 else h1)
                    c, sn = math.cos(a0), math.sin(a0); pts.append((r * c - o * sn, r * sn + o * c, yy))
            top = [bm.verts.new((p[0], cote * p[2], p[1])) for p in pts]; bot = [bm.verts.new((p[0], cote * (p[2] - .035), p[1])) for p in pts]
            for q in ((top[0], top[1], top[3], top[2]), (bot[0], bot[1], top[1], top[0]), (bot[2], bot[3], top[3], top[2]), (bot[0], top[0], top[2], bot[2]), (bot[1], top[1], top[3], bot[3])):
                fc = bm.faces.new(q); fc.material_index = MAT['jante']
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new('rayons'); bm.to_mesh(me); bm.free(); out.append(objet('rayons', me))
    for o in out: o.location = (x, y * cote, R); 
    return out


class Peau:
    """Formes posées sur la carrosserie par lancer de rayons (phares, feux, joints, plaque)."""
    def __init__(s, o):
        s.bvh = BVHTree.FromObject(o, bpy.context.evaluated_depsgraph_get())
    def pt(s, o, d, off):
        h = s.bvh.ray_cast(Vector(o), Vector(d).normalized())
        if h[0] is None: return None
        n = h[1] if h[1].dot(Vector(d)) < 0 else -h[1]
        return h[0] + n * off, n
    def disque(s, centre, u, v, d, mat, off=.004, e=3.2, n=36, m=6, forme=None):
        """Superellipse (exposant e) d'axes u et v, projetée selon d."""
        bm = bmesh.new(); c, u, v = Vector(centre), Vector(u), Vector(v); R = []; 
        for j in range(m + 1):
            r = max(.001, j / m); L = []
            for i in range(n):
                t = i * 2 * math.pi / n; a, b = math.cos(t), math.sin(t)
                x, y = math.copysign(abs(a) ** (2 / e), a), math.copysign(abs(b) ** (2 / e), b)
                if forme: x, y = forme(x, y)
                p = s.pt(c + u * x * r + v * y * r, d, off * (1 if j < m else -.5))
                L.append(bm.verts.new(p[0]) if p else None)
            R.append(L)
        for a, b in zip(R, R[1:]):
            for i in range(n):
                q = (a[i], a[(i + 1) % n], b[(i + 1) % n], b[i])
                if all(q): fc = bm.faces.new(q); fc.material_index = MAT[mat]; fc.smooth = True
        s.fin(bm, d)
    def trait(s, pts, d, mat='noir', l=.0045, off=.0016, pas=.03):
        """Joint : ruban de largeur 2·l le long d'une ligne brisée."""
        bm = bmesh.new(); Q = []
        for a, b in zip(pts, pts[1:]):
            a, b = Vector(a), Vector(b); k = max(1, int((b - a).length / pas)); Q += [a.lerp(b, i / k) for i in range(k)]
        Q.append(Vector(pts[-1])); H = [s.pt(q, d, off) for q in Q]; prev = None
        for i, h in enumerate(H):
            if not h: prev = None; continue
            g = H[min(i + 1, len(H) - 1)] or h; k = H[max(i - 1, 0)] or h
            t = (g[0] - k[0]); w = t.cross(h[1]).normalized() * l if t.length > 1e-6 else Vector((l, 0, 0))
            cur = (bm.verts.new(h[0] + w), bm.verts.new(h[0] - w))
            if prev: fc = bm.faces.new((prev[0], cur[0], cur[1], prev[1])); fc.material_index = MAT[mat]; fc.smooth = True
            prev = cur
        s.fin(bm, d)
    def fin(s, bm, d):
        bm.normal_update()
        for fc in bm.faces:
            if fc.normal.dot(Vector(d)) > 0: fc.normal_flip()
        me = bpy.data.meshes.new('peau'); bm.to_mesh(me); bm.free(); objet('peau', me)


def voiture(nom):
    vide(); f = FORMES[nom]; o = coque(f); R = f['roue']; A = f['anneaux']
    lisse = o.copy(); lisse.data = o.data.copy(); bpy.context.scene.collection.objects.link(lisse)
    # passages de roue
    for x in f['essieux']:
        for c in (1, -1):
            bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=R * 1.13, depth=.5, location=(x, c * (f['voie'] + .10), R * 1.02), rotation=(math.pi / 2, 0, 0))
            cyl = bpy.context.object
            for n in MAT: cyl.data.materials.append(bpy.data.materials[n])
            for p in cyl.data.polygons: p.material_index = MAT['noir']
            b = o.modifiers.new('b', 'BOOLEAN'); b.object = cyl; b.operation = 'DIFFERENCE'; b.solver = 'EXACT'
            bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier='b'); bpy.data.objects.remove(cyl)
    # normales reprises de la coque lisse : la découpe ne marque pas la peinture
    d = o.modifiers.new('n', 'DATA_TRANSFER'); d.object = lisse; d.use_loop_data = True; d.data_types_loops = {'CUSTOM_NORMAL'}; d.loop_mapping = 'POLYINTERP_NEAREST'
    d.use_max_distance = True; d.max_distance = .004
    bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier='n')
    P = Peau(lisse); xa, xr = A[0][0] + .3, A[-1][0] - .3
    zc = A[1][6]; za = A[0][6]; zr = A[-1][6]; lb = A[2][3]
    suv, van = nom == 'suv', nom == 'utilitaire'
    for c in (1, -1):
        # phares : effilés, ils remontent vers l'aile
        fm = lambda x, y, c=c: (x, y * (.62 + .38 * x) + .22 * x)
        P.disque((xa, c * (A[0][3] - .10), za + .005), (0, c * .185, 0), (0, 0, .062 if not van else .085), (-1, c * -.12, 0), 'noir', .003, 3, forme=fm)
        P.disque((xa, c * (A[0][3] - .085), za + .012), (0, c * .140, 0), (0, 0, .036 if not van else .055), (-1, c * -.12, 0), 'phare', .006, 3, forme=fm)
        # feux arrière
        if van: P.disque((xr, c * .80, zr - .10), (0, c * .045, 0), (0, 0, .20), (1, 0, 0), 'feu', .005, 5)
        else:
            fr = lambda x, y, c=c: (x, y * (.70 + .30 * x))
            P.disque((xr, c * (A[-1][3] - .175), zr - .13), (0, c * .165, 0), (0, 0, .070), (1, c * -.10, 0), 'feu', .005, 4, forme=fr)
        # antibrouillards et prises d'air
        P.disque((xa, c * .56, A[0][5] + .13), (0, .085, 0), (0, 0, .035), (-1, 0, 0), 'noir', .003, 4)
        # portes
        dy = (0, -c, 0); Y = c * 1.4; zb = A[6][5] + .13; ze = A[6][6] - .045
        i0, i1 = f['vitres'][0][0], f['vitres'][0][1]
        xA, xB = A[i0][0] + .12, A[i1][0] - .02
        P.trait([(xA, Y, ze), (xA + .015, Y, zb + .22), (xA - .03, Y, zb), (xB + .02, Y, zb), (xB, Y, ze)], dy)
        P.disque((xB + .13, Y, ze - .085), (.075, 0, 0), (0, 0, .014), dy, 'noir', .006, 4, m=3)
        if len(f['vitres']) > 1:
            xD = A[f['vitres'][1][1]][0] - .02; xq = f['essieux'][1] + R * 1.22
            P.trait([(xB, Y, zb), (xq + .10, Y, zb), (xq + .02, Y, zb + .20), (xD - .16, Y, ze - .16), (xD - .12, Y, ze)], dy)
            P.disque((xD + .02, Y, ze - .085), (.075, 0, 0), (0, 0, .014), dy, 'noir', .006, 4, m=3)
        elif van:
            P.trait([(-1.02, Y, zb), (-1.02, Y, 1.76)], dy); P.trait([(xB, Y, ze), (xB, Y, 1.76), (-1.02, Y, 1.76)], dy); P.trait([(xB, Y, zb), (-.98, Y, zb)], dy)
        # capot
        P.trait([(A[1][1] - .06, c * .60, 2.4), (A[3][1], c * .70, 2.4), (A[4][1] - .02, c * .70, 2.4)], (0, 0, -1))
        # bas de caisse
        P.trait([(f['essieux'][0] - R * 1.2, Y, A[6][5] + .055), (f['essieux'][1] + R * 1.2, Y, A[6][5] + .055)], dy, l=.028)
        # rétroviseur
        i = f['vitres'][0][0]
        bpy.ops.mesh.primitive_cube_add(size=1, location=(A[i][1] + .13, c * (A[i][4] + .065), A[i][6] + .062)); q = bpy.context.object
        q.scale = (.10, .235, .135); bpy.ops.object.transform_apply(scale=True)
        s = q.modifiers.new('s', 'SUBSURF'); s.levels = 3; s.render_levels = 3; bpy.ops.object.modifier_apply(modifier='s')
        for n in MAT: q.data.materials.append(bpy.data.materials[n])
        for p in q.data.polygons: p.use_smooth = True; p.material_index = MAT['noir'] if p.center.x < -.022 or p.center.z < -.035 else MAT['caisse']
        bpy.ops.mesh.primitive_cube_add(size=1, location=(A[i][1] + .11, c * (A[i][4] - .02), A[i][6] + .015)); q = bpy.context.object
        q.scale = (.07, .13, .05); bpy.ops.object.transform_apply(scale=True)
        for n in MAT: q.data.materials.append(bpy.data.materials[n])
        for p in q.data.polygons: p.material_index = MAT['noir']
    P.trait([(A[1][1] - .06, -.60, 2.4), (A[1][1] - .03, -.3, 2.4), (A[1][1] - .02, 0, 2.4), (A[1][1] - .03, .3, 2.4), (A[1][1] - .06, .60, 2.4)], (0, 0, -1))
    # calandre fine, prise d'air basse, plaques
    P.disque((xa, 0, za - .005), (0, A[0][3] - .30, 0), (0, 0, .018), (-1, 0, 0), 'noir', .003, 6)
    P.disque((xa, 0, A[0][5] + .13), (0, .40, 0), (0, 0, .062), (-1, 0, 0), 'noir', .003, 5)
    P.disque((xa, 0, za - .155 if not van else za - .18), (0, .25, 0), (0, 0, .05), (-1, 0, 0), 'plaque', .006, 14)
    P.disque((xr, 0, zr - .22), (0, .25, 0), (0, 0, .05), (1, 0, 0), 'plaque', .006, 14)
    P.disque((xr, 0, A[-1][5] + .09), (0, .52, 0), (0, 0, .055), (1, 0, 0), 'noir', .003, 6)
    if not van: P.trait([(xr, -.62, zr - .30), (xr, .62, zr - .30)], (1, 0, 0))
    else: P.trait([(xr, 0, .5), (xr, 0, 1.8)], (1, 0, 0))
    bpy.data.objects.remove(lisse)
    for x in f['essieux']:
        for c in (1, -1): roue(R, x, f['voie'], c)
    return sortie(nom)


def sortie(nom):
    dg = bpy.context.evaluated_depsgraph_get(); M = {}
    for o in bpy.context.scene.objects:
        if o.type != 'MESH': continue
        me = o.evaluated_get(dg).to_mesh(); me.calc_loop_triangles(); mw = o.matrix_world
        nr = np.array([v.vector for v in me.corner_normals]) if o.name.startswith(('coque', 'pneu', 'jante', 'fond', 'moyeu', 'rayons', 'peau', 'Cube')) else None
        for t in me.loop_triangles:
            k = list(MAT)[min(t.material_index, len(MAT) - 1)]
            for li in t.loops:
                p = mw @ me.vertices[me.loops[li].vertex_index].co; n = nr[li]
                M.setdefault(k, {}).setdefault('v', []).append((p.x, p.y, p.z, *n))
    out = {}
    for k, d in M.items():
        a = np.array(d['v'], dtype=np.float64); q = np.round(np.c_[a[:, :3] * 5000, a[:, 3:] * 120]).astype(np.int32)
        u, inv = np.unique(q, axis=0, return_inverse=True); b64 = lambda x: base64.b64encode(x.tobytes()).decode()
        out[k] = dict(p=b64(u[:, :3].astype('<i2')), n=b64(u[:, 3:].astype('i1')), i=b64(inv.reshape(-1).astype('<u4' if len(u) > 65535 else '<u2')), g=int(len(u) > 65535))
    print(nom, {k: len(d['v']) // 3 for k, d in M.items()}, sum(len(v['p']) + len(v['n']) + len(v['i']) for v in out.values()) // 1024, 'Ko')
    return out


if __name__ == '__main__':
    noms = sys.argv[1:] or list(FORMES)
    json.dump({n: voiture(n) for n in noms}, open('voitures.json', 'w'))
