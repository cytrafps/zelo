# Véhicules « vue Tesla » : volumes nets aux arêtes arrondies, passages de roue découpés, matières unies.
# Un profil latéral par volume (carrosserie, vitrage), extrudé sur la largeur puis biseauté.
# Repère Blender : x = longueur (avant en +x), y = largeur, z = hauteur ; à l'export, l'avant est tourné vers +Z (three.js).
#   python vehicles.py   (Blender 5.3 en module : pip install bpy) → out/berline.glb, out/suv.glb, out/utilitaire.glb, out/camion.glb, out/camping-car.glb, out/moto.glb, out/sans-permis.glb   (ou : python vehicles.py moto)
import bpy, bmesh, math, os
from mathutils import Vector

OUT = os.environ.get("OUT", "out")
os.makedirs(OUT, exist_ok=True)


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    mats = {}
    for name, rgb, rough in (("Body", (.8, .8, .8), .45), ("Glass", (.08, .08, .09), .1),
                             ("Tyre", (.05, .05, .05), .9), ("Rim", (.35, .35, .36), .4), ("Light", (.9, .9, .9), .3)):
        m = bpy.data.materials.new(name); m.use_nodes = True
        b = m.node_tree.nodes["Principled BSDF"]
        b.inputs["Base Color"].default_value = (*rgb, 1); b.inputs["Roughness"].default_value = rough
        mats[name] = m
    return mats


def prism(name, profile, width, mat, bevel, y0=0.0, segs=3):
    """Profil (x, z) fermé, extrudé de y0-width/2 à y0+width/2, arêtes biseautées."""
    bm = bmesh.new()
    a = [bm.verts.new((x, y0 - width / 2, z)) for x, z in profile]
    b = [bm.verts.new((x, y0 + width / 2, z)) for x, z in profile]
    bm.faces.new(a[::-1]); bm.faces.new(b)
    n = len(profile)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((a[i], a[j], b[j], b[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o)
    me.materials.append(mat)
    if bevel:
        bv = o.modifiers.new("bevel", "BEVEL"); bv.width = bevel; bv.segments = segs; bv.limit_method = "ANGLE"
        bv.angle_limit = math.radians(25); bv.harden_normals = False
    return o


def cut_arches(body, wheels, r):
    for x, _ in wheels:
        bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=r, depth=4, location=(x, 0, r * .86),
                                            rotation=(math.pi / 2, 0, 0))
        c = bpy.context.object
        m = body.modifiers.new("arch", "BOOLEAN"); m.object = c; m.operation = "DIFFERENCE"; m.solver = "EXACT"
        c.hide_set(True); c.hide_render = True
        body["_cutters"] = body.get("_cutters", []) + [c.name]


def wheel(x, y, r, w, mats):
    bpy.ops.mesh.primitive_cylinder_add(vertices=28, radius=r, depth=w, location=(x, y, r), rotation=(math.pi / 2, 0, 0))
    t = bpy.context.object; t.data.materials.append(mats["Tyre"])
    bv = t.modifiers.new("b", "BEVEL"); bv.width = w * .28; bv.segments = 2
    bpy.ops.mesh.primitive_cylinder_add(vertices=28, radius=r * .62, depth=.02,
                                        location=(x, y + math.copysign(w / 2 + .004, y), r), rotation=(math.pi / 2, 0, 0))
    h = bpy.context.object; h.data.materials.append(mats["Rim"])
    return [t, h]


def lights(x, z, w, h, width, mats, inset=0.0):
    """Bandeau lumineux plaqué sur la face avant (x>0) ou arrière (x<0)."""
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x, 0, z)); o = bpy.context.object
    o.scale = (.03, width, h); o.data.materials.append(mats["Light"]); return o


def finish(name, parts):
    # Applique les modificateurs, fusionne tout en un objet (une primitive par matière à l'export)
    bpy.ops.object.select_all(action="DESELECT")
    for o in parts:
        o.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    for o in parts:
        bpy.context.view_layer.objects.active = o
        for m in list(o.modifiers):
            bpy.ops.object.modifier_apply(modifier=m.name)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    o = bpy.context.object
    for p in o.data.polygons:
        p.use_smooth = True
    bpy.ops.object.shade_auto_smooth(angle=math.radians(35))
    for m in list(o.modifiers):
        bpy.ops.object.modifier_apply(modifier=m.name)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    for c in [c for c in bpy.data.objects if c.hide_get()]:
        bpy.data.objects.remove(c, do_unlink=True)
    # Avant du véhicule vers +Z de three.js (glTF : -Y Blender → +Z) : rotation de -90° autour de z
    o.rotation_euler = (0, 0, math.radians(-90)); bpy.ops.object.transform_apply(rotation=True)
    o.select_set(True)
    print(name, len(o.data.polygons), "faces", [round(d, 2) for d in o.dimensions])
    bpy.ops.export_scene.gltf(filepath=f"{OUT}/{name}.glb", export_format="GLB", use_selection=True,
                              export_yup=True, export_normals=True, export_texcoords=False, export_apply=True)


def car(name, L, W, body, glass, gw, wheels, r, tw, head, tail):
    m = reset()
    b = prism("body", body, W, m["Body"], .09)
    cut_arches(b, wheels, r + .05)
    g = prism("glass", glass, gw, m["Glass"], .07)
    parts = [b, g]
    for x, _ in wheels:
        for s in (-1, 1):
            parts += wheel(x, s * (W / 2 - tw / 2 - .02), r, tw, m)
    parts.append(lights(*head, m)); parts.append(lights(*tail, m))
    finish(name, parts)


# ——— Berline (≈ 4,75 m) : capot, pare-brise incliné, coffre marqué
car("berline", 4.75, 1.84,
    body=[(-2.37, .30), (2.37, .30), (2.40, .52), (2.32, .72), (1.05, .86), (-1.62, .93), (-2.32, .91), (-2.40, .58)],
    glass=[(1.12, .84), (.30, 1.40), (-.78, 1.43), (-1.70, .95), (-1.62, .86)], gw=1.56,
    wheels=[(1.45, 0), (-1.42, 0)], r=.34, tw=.24,
    head=(2.36, .66, 0, .03, 1.3), tail=(-2.39, .82, 0, .035, 1.4))

# ——— SUV (≈ 4,6 m, 1,68 m de haut) : capot haut, pavillon long et plat
car("suv", 4.6, 1.9,
    body=[(-2.28, .40), (2.28, .40), (2.32, .70), (2.24, .96), (1.28, 1.06), (-2.18, 1.12), (-2.30, .95), (-2.32, .62)],
    glass=[(1.36, 1.04), (.72, 1.62), (-1.95, 1.67), (-2.22, 1.13), (-2.12, 1.05)], gw=1.66,
    wheels=[(1.42, 0), (-1.40, 0)], r=.37, tw=.26,
    head=(2.30, .86, 0, .035, 1.4), tail=(-2.31, 1.02, 0, .04, 1.5))


# ——— Utilitaire (≈ 5 m, 1,95 m) : grand volume, nez court, vitres en cabine seulement
def utilitaire():
    m = reset()
    L, W = 5.0, 1.96
    b = prism("body", [(-2.5, .36), (2.5, .36), (2.53, .72), (2.42, 1.0), (1.85, 1.14), (1.18, 1.92), (-2.45, 1.97), (-2.52, 1.6)],
              W, m["Body"], .1)
    cut_arches(b, [(1.72, 0), (-1.62, 0)], .41)
    # Pare-brise et vitres de cabine : plaques sombres affleurant la carrosserie
    g = prism("glass", [(1.84, 1.17), (1.22, 1.87), (.62, 1.87), (.62, 1.17)], W + .012, m["Glass"], .04, segs=2)
    parts = [b, g]
    for x in (1.72, -1.62):
        for s in (-1, 1):
            parts += wheel(x, s * (W / 2 - .15), .36, .25, m)
    parts += [lights(2.52, .85, 0, .04, 1.5, m), lights(-2.53, 1.0, 0, .06, 1.6, m)]
    finish("utilitaire", parts)


# ——— Camion porteur (≈ 8,4 m) : cabine avancée + caisse fourgon, 6 roues
def camion():
    m = reset()
    W = 2.48
    cab = prism("cab", [(2.1, .55), (4.2, .55), (4.25, 1.1), (4.15, 2.95), (2.15, 3.05)], W - .06, m["Body"], .14)
    box = prism("box", [(-4.2, 1.0), (1.95, 1.0), (1.95, 3.7), (-4.2, 3.7)], W, m["Body"], .05, segs=2)
    chassis = prism("chassis", [(-4.0, .55), (2.2, .55), (2.2, 1.0), (-4.0, 1.0)], 1.0, m["Tyre"], 0)
    g = prism("glass", [(4.19, 1.75), (4.13, 2.75), (2.3, 2.85), (2.3, 1.75)], W - .05, m["Glass"], .05, segs=2)
    cut_arches(cab, [(3.25, 0)], .58)
    parts = [cab, box, chassis, g]
    for x in (3.25, -1.9, -3.0):
        for s in (-1, 1):
            parts += wheel(x, s * (W / 2 - .2), .52, .34, m)
    parts += [lights(4.27, .95, 0, .05, 2.0, m), lights(-4.22, 1.15, 0, .05, 2.1, m)]
    finish("camion", parts)


# ——— Camping-car profilé (≈ 7 m, 2,90 m de haut) : cabine de fourgon, cellule haute à bords arrondis,
# casquette aérodynamique au-dessus de la cabine, baies latérales et porte de cellule
def camping_car():
    m = reset()
    W = 2.30
    cab = prism("cab", [(.9, .42), (3.42, .42), (3.48, .78), (3.36, 1.06), (2.62, 1.2), (1.96, 2.02), (.9, 2.1)], W - .08, m["Body"], .12)
    cell = prism("cell", [(-3.52, .5), (1.4, .5), (1.62, 1.98), (1.45, 2.42), (.7, 2.86), (-3.4, 2.9), (-3.55, 2.62), (-3.58, .9)], W, m["Body"], .16, segs=4)
    cut_arches(cab, [(2.55, 0)], .44)
    cut_arches(cell, [(-1.55, 0)], .44)
    g = prism("glass", [(2.6, 1.23), (1.98, 1.98), (1.5, 1.98), (1.5, 1.23)], W - .06, m["Glass"], .04, segs=2)
    parts = [cab, cell, g]
    # baies de cellule et porte : plaques sombres affleurantes, côté droit et gauche
    for x0, x1, z0, z1 in ((-.95, -.05, 1.62, 2.18), (-3.05, -2.2, 1.62, 2.12), (.55, 1.12, 2.5, 2.72)):
        parts.append(prism("baie", [(x0, z0), (x1, z0), (x1, z1), (x0, z1)], W + .012, m["Glass"], .05, segs=2))
    parts.append(prism("porte", [(.05, .62), (.62, .62), (.62, 2.26), (.05, 2.26)], W + .008, m["Tyre"], .04, segs=2))
    for x in (2.55, -1.55):
        for s in (-1, 1):
            parts += wheel(x, s * (W / 2 - .17), .37, .26, m)
    parts += [lights(3.47, .9, 0, .05, 1.6, m), lights(-3.59, .86, 0, .08, 1.9, m)]
    finish("camping-car", parts)


# ——— Moto routière (≈ 2,1 m, 1,15 m au rétroviseur) : roues fines, fourche, réservoir, selle, bloc moteur sombre
def moto():
    m = reset()
    W = .72
    parts = []
    for x in (.72, -.68):
        parts += wheel(x, 0, .31, .16, m)
        bpy.ops.mesh.primitive_cylinder_add(vertices=28, radius=.31 * .62, depth=.02, location=(x, -.09, .31), rotation=(math.pi / 2, 0, 0))
        o = bpy.context.object; o.data.materials.append(m["Rim"]); parts.append(o)
    parts.append(prism("bloc", [(-.15, .3), (.35, .3), (.42, .62), (-.05, .7), (-.25, .55)], .34, m["Tyre"], .04))
    parts.append(prism("reservoir", [(-.1, .72), (.42, .7), (.5, .9), (.32, 1.0), (-.02, .95)], .4, m["Body"], .08, segs=4))
    parts.append(prism("selle", [(-.62, .82), (-.08, .8), (-.02, .9), (-.55, .92)], .3, m["Tyre"], .05))
    parts.append(prism("arriere", [(-.95, .82), (-.6, .78), (-.55, .9), (-.9, .9)], .22, m["Body"], .04))
    parts.append(prism("cadre", [(-.68, .3), (-.6, .3), (-.1, .74), (-.18, .78)], .1, m["Rim"], .02))
    parts.append(prism("fourche", [(.68, .31), (.76, .31), (.56, 1.0), (.48, 1.0)], .22, m["Rim"], .02))
    parts.append(prism("phare", [(.56, .9), (.7, .9), (.72, 1.04), (.58, 1.06)], .2, m["Light"], .03))
    bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=.018, depth=.7, location=(.5, 0, 1.06), rotation=(math.pi / 2, 0, 0))
    o = bpy.context.object; o.data.materials.append(m["Tyre"]); parts.append(o)
    for s in (-1, 1):
        parts.append(prism("retro", [(.47, 1.06), (.5, 1.06), (.46, 1.15), (.42, 1.15)], .06, m["Glass"], .01, y0=s * .3))
    finish("moto", parts)


# ——— Voiture sans permis (≈ 2,95 m, 1,55 m de haut) : nez très court, habitacle haut, petites roues
def sans_permis():
    car("sans-permis", 2.95, 1.5,
        body=[(-1.44, .28), (1.44, .28), (1.47, .52), (1.38, .72), (.78, .82), (-1.32, .86), (-1.46, .70)],
        glass=[(.84, .80), (.28, 1.50), (-1.08, 1.55), (-1.36, .88), (-1.28, .82)], gw=1.3,
        wheels=[(.98, 0), (-.98, 0)], r=.27, tw=.18,
        head=(1.45, .62, 0, .03, 1.0), tail=(-1.45, .78, 0, .03, 1.1))


# ——— Citadine bicorps (≈ 4,05 m, 1,44 m de haut, cotes RDW d'une Polo VI) : hayon presque vertical, porte-à-faux courts
def citadine():
    car("citadine", 4.05, 1.75,
        body=[(-1.98, .30), (1.98, .30), (2.02, .52), (1.94, .70), (.92, .84), (-1.84, .92), (-2.01, .86), (-2.03, .55)],
        glass=[(.98, .82), (.22, 1.38), (-1.40, 1.44), (-1.84, 1.02), (-1.78, .90)], gw=1.48,
        wheels=[(1.28, 0), (-1.30, 0)], r=.31, tw=.22,
        head=(2.00, .64, 0, .03, 1.2), tail=(-2.02, .80, 0, .035, 1.3))


import sys
for f in (sys.argv[1:] or ["utilitaire", "camion", "camping_car", "moto", "sans_permis", "citadine"]):
    globals()[f]()
