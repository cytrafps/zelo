"""Briques Blender communes aux visuels du rapport Zelo (style Tesla : studio, blanc, un seul bleu)."""
import bpy, bmesh, math
from mathutils import Vector

BLUE = (0.243, 0.416, 0.882)          # #3E6AE1


def lin(c):
    """sRGB 0-1 -> linéaire, pour que les couleurs du DESIGN.md tombent juste."""
    return tuple((x / 12.92) if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)


def hexc(h):
    h = h.lstrip('#')
    return lin(tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)))


def reset(res=(1400, 1100), samples=96):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.samples = samples
    s.cycles.use_denoising = True
    s.cycles.denoiser = 'OPENIMAGEDENOISE'
    s.cycles.max_bounces = 6
    s.render.resolution_x, s.render.resolution_y = res
    s.render.film_transparent = True
    s.render.image_settings.color_mode = 'RGBA'
    s.view_settings.view_transform = 'AgX'
    try:
        s.view_settings.look = 'AgX - Medium High Contrast'
    except TypeError:
        pass
    w = bpy.data.worlds.new('W'); s.world = w; w.use_nodes = True
    bg = w.node_tree.nodes['Background']
    bg.inputs[0].default_value = (*hexc('#F4F4F4'), 1); bg.inputs[1].default_value = 0.35
    return s


_mats = {}


def mat(name, color, rough=0.5, metal=0.0, coat=0.0, emit=0.0, trans=0.0):
    if name in _mats:
        return _mats[name]
    m = bpy.data.materials.new(name); m.use_nodes = True
    p = m.node_tree.nodes['Principled BSDF']
    p.inputs['Base Color'].default_value = (*color, 1)
    p.inputs['Roughness'].default_value = rough
    p.inputs['Metallic'].default_value = metal
    p.inputs['Coat Weight'].default_value = coat
    p.inputs['Coat Roughness'].default_value = 0.04
    if trans:
        p.inputs['Transmission Weight'].default_value = trans
    if emit:
        p.inputs['Emission Color'].default_value = (*color, 1)
        p.inputs['Emission Strength'].default_value = emit
    _mats[name] = m
    return m


def M():
    return dict(
        paint=mat('paint', hexc('#ECEDEF'), 0.3, coat=1.0),
        rouge=mat('rouge', hexc('#7A1F24'), 0.3, emit=0.6),
        glass=mat('glass', hexc('#171A20'), 0.06, coat=1.0),
        tire=mat('tire', hexc('#1E1F22'), 0.75),
        rim=mat('rim', hexc('#3A3D42'), 0.35, metal=0.6),
        body=mat('body', hexc('#F4F4F4'), 0.45),
        carbon=mat('carbon', hexc('#171A20'), 0.35),
        led=mat('led', BLUE, 0.3, emit=6.0),
        blue=mat('blue', lin(BLUE), 0.35),
        concrete=mat('concrete', hexc('#E6E7E9'), 0.8),
        maquette=mat('maquette', hexc('#FAFAFA'), 0.75),
        road=mat('road', hexc('#DADCE0'), 0.85),
        mark=mat('mark', hexc('#FFFFFF'), 0.6),
        tree=mat('tree', hexc('#E3E5E2'), 0.9),
        light=mat('light', hexc('#FFFFFF'), 0.2, emit=3.0),
    )


def box(name, size, loc, m, bevel=0.05, seg=4, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(location=loc, rotation=rot)
    o = bpy.context.object; o.name = name
    o.scale = (size[0] / 2, size[1] / 2, size[2] / 2)
    bpy.ops.object.transform_apply(scale=True)
    if bevel:
        b = o.modifiers.new('b', 'BEVEL'); b.width = bevel; b.segments = seg; b.limit_method = 'NONE'
    o.data.materials.append(m)
    bpy.ops.object.shade_smooth()
    return o


def cyl(name, r, depth, loc, m, rot=(0, 0, 0), bevel=0.0, verts=64):
    bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=depth, location=loc, rotation=rot, vertices=verts)
    o = bpy.context.object; o.name = name
    if bevel:
        b = o.modifiers.new('b', 'BEVEL'); b.width = bevel; b.segments = 4; b.limit_method = 'ANGLE'
    o.data.materials.append(m)
    bpy.ops.object.shade_smooth()
    return o


def parent(objs, root):
    for o in objs:
        o.parent = root


def empty(name, loc=(0, 0, 0), rot_z=0.0):
    e = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(e)
    e.location = loc; e.rotation_euler[2] = rot_z
    return e


def extrude(name, prof, width, m, y0=0.0, bevel=0.06, narrow_top=None):
    """Silhouette (x, z) extrudée sur la largeur, bords arrondis."""
    me = bpy.data.meshes.new(name); bm = bmesh.new()
    vs = [bm.verts.new((x, y0 - width / 2, z)) for x, z in prof]
    f = bm.faces.new(vs)
    ext = bmesh.ops.extrude_face_region(bm, geom=[f])
    for v in ext['geom']:
        if isinstance(v, bmesh.types.BMVert):
            v.co.y += width
    if narrow_top:
        zt, k = narrow_top
        for v in bm.verts:
            if v.co.z > zt:
                v.co.y = y0 + (v.co.y - y0) * k
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o)
    bv = o.modifiers.new('b', 'BEVEL'); bv.width = bevel; bv.segments = 8; bv.limit_method = 'ANGLE'; bv.angle_limit = math.radians(25)
    o.modifiers.new('w', 'WEIGHTED_NORMAL').keep_sharp = False
    o.data.materials.append(m)
    for p in o.data.polygons:
        p.use_smooth = True
    return o


WB = 1.42   # demi-empattement


def car(loc=(0, 0, 0), rot_z=0.0, scale=1.0, mm=None):
    """Voiture générique type berline fastback, 4,6 m. L'avant est vers +x."""
    mm = mm or M()
    root = empty('car', loc, rot_z)
    low = [(-2.28, 0.30), (-2.33, 0.62), (-2.25, 0.93), (-1.6, 0.98), (1.25, 0.96), (1.95, 0.84),
           (2.30, 0.70), (2.34, 0.48), (2.25, 0.30)]
    b = extrude('caisse', low, 1.88, mm['paint'], bevel=0.24)
    for v in b.data.vertices:
        if v.co.z < 0.5:
            v.co.y *= 0.95
        if v.co.z > 0.9:
            v.co.y *= 0.93
    for x in (WB, -WB):   # passages de roue
        bpy.ops.mesh.primitive_cylinder_add(radius=0.43, depth=3, location=(x, 0, 0.36), rotation=(math.pi / 2, 0, 0), vertices=48)
        c = bpy.context.object
        bo = b.modifiers.new('arche', 'BOOLEAN'); bo.object = c; bo.operation = 'DIFFERENCE'
        b.modifiers.move(len(b.modifiers) - 1, 0)
        c.hide_render = True; c.hide_viewport = True
    gh = [(-2.05, 0.95), (-1.25, 1.38), (0.05, 1.43), (0.55, 1.38), (1.2, 0.95)]
    g = extrude('vitres', gh, 1.6, mm['glass'], bevel=0.1, narrow_top=(1.2, 0.86))
    parts = [b, g]
    parts.append(box('feu', (0.03, 1.4, 0.04), (2.3, 0, 0.68), mm['light'], bevel=0.012))
    parts.append(box('feu_ar', (0.03, 1.5, 0.04), (-2.32, 0, 0.82), mm['rouge'], bevel=0.012))
    for x in (WB, -WB):
        for y in (0.82, -0.82):
            parts.append(cyl('pneu', 0.355, 0.25, (x, y, 0.355), mm['tire'], rot=(math.pi / 2, 0, 0), bevel=0.07))
            parts.append(cyl('jante', 0.25, 0.255, (x, y * 1.01, 0.355), mm['rim'], rot=(math.pi / 2, 0, 0), bevel=0.02))
    parent(parts, root)
    root.scale = (scale,) * 3
    return root


def borne(loc=(0, 0, 0), rot_z=0.0, led=True, cable_to=None, mm=None):
    """Borne de recharge : fût blanc, face noire avec écran, bandeau LED bleu, prise et câble."""
    mm = mm or M()
    root = empty('borne', loc, rot_z)
    p = [box('fut', (0.42, 0.32, 1.55), (0, 0, 0.775), mm['body'], bevel=0.12, seg=6)]
    p.append(box('face', (0.30, 0.02, 1.1), (0, -0.165, 0.86), mm['carbon'], bevel=0.008))
    p.append(box('ecran', (0.2, 0.012, 0.13), (0, -0.177, 1.22), mm['light'], bevel=0.004))
    if led:
        p.append(box('led', (0.03, 0.012, 0.6), (0.11, -0.178, 0.75), mm['led'], bevel=0.004))
    p.append(box('socle', (0.5, 0.4, 0.04), (0, 0, 0.02), mm['concrete'], bevel=0.015))
    # Prise rangée sur le flanc.
    p.append(box('prise', (0.08, 0.12, 0.2), (0.25, 0, 0.9), mm['carbon'], bevel=0.03))
    parent(p, root)
    if cable_to is not None:
        a = root.matrix_world @ Vector((0.29, 0, 0.88))
        tube(a, Vector(cable_to), mm['carbon'], sag=0.55)
    return root


def tube(a, b, m, sag=0.5, r=0.025):
    cu = bpy.data.curves.new('cable', 'CURVE'); cu.dimensions = '3D'
    cu.bevel_depth = r; cu.bevel_resolution = 4
    sp = cu.splines.new('BEZIER'); sp.bezier_points.add(1)
    p0, p1 = sp.bezier_points
    p0.co, p1.co = a, b
    mid = (a + b) / 2; mid.z = min(a.z, b.z) - sag
    p0.handle_right = a.lerp(mid, 0.6); p0.handle_left = a
    p1.handle_left = b.lerp(mid, 0.6); p1.handle_right = b
    o = bpy.data.objects.new('cable', cu); bpy.context.collection.objects.link(o)
    o.data.materials.append(m)
    return o


def ground(size=60, z=0.0):
    bpy.ops.mesh.primitive_plane_add(size=size, location=(0, 0, z))
    g = bpy.context.object; g.name = 'sol'; g.is_shadow_catcher = True
    return g


def studio(target=(0, 0, 0), key=1600, size=9, az=-40, el=58, dist=14):
    """Grande boîte à lumière en clé, douce, plus un contre-jour léger."""
    t = Vector(target)

    def area(name, energy, sz, az, el, d):
        a, e = math.radians(az), math.radians(el)
        pos = t + Vector((math.cos(e) * math.cos(a), math.cos(e) * math.sin(a), math.sin(e))) * d
        L = bpy.data.lights.new(name, 'AREA'); L.energy = energy; L.size = sz; L.shape = 'DISK'
        o = bpy.data.objects.new(name, L); bpy.context.collection.objects.link(o)
        o.location = pos
        o.rotation_euler = (t - pos).to_track_quat('-Z', 'Y').to_euler()
    area('cle', key, size, az, el, dist)
    area('contre', key * 0.35, size * 0.8, az + 160, 35, dist)


def camera(loc, target, lens=50, ortho=None):
    c = bpy.data.cameras.new('cam'); c.lens = lens
    if ortho:
        c.type = 'ORTHO'; c.ortho_scale = ortho
    o = bpy.data.objects.new('cam', c); bpy.context.collection.objects.link(o)
    o.location = loc
    o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.scene.camera = o
    return o


def render(path):
    s = bpy.context.scene; s.render.filepath = path
    bpy.ops.render.render(write_still=True)


def pompe(loc=(0, 0, 0), rot_z=0.0, mm=None):
    """Pompe à carburant : îlot, colonne blanche, écran noir, pistolet et flexible."""
    mm = mm or M()
    root = empty('pompe', loc, rot_z)
    p = [box('ilot', (1.6, 0.9, 0.16), (0, 0, 0.08), mm['concrete'], bevel=0.05)]
    p.append(box('colonne', (0.7, 0.45, 1.75), (0, 0, 1.03), mm['body'], bevel=0.1, seg=6))
    p.append(box('ecran', (0.5, 0.02, 0.36), (0, -0.235, 1.4), mm['carbon'], bevel=0.01))
    p.append(box('bandeau', (0.72, 0.47, 0.08), (0, 0, 1.75), mm['blue'], bevel=0.03))
    p.append(box('pistolet', (0.08, 0.1, 0.28), (0.4, 0, 1.0), mm['carbon'], bevel=0.03))
    parent(p, root)
    a = root.matrix_world @ Vector((0.42, 0, 0.86)); b = root.matrix_world @ Vector((0.36, 0, 1.6))
    tube(a, b, mm['carbon'], sag=0.6, r=0.022)
    return root


def place(x, y, rot=0.0, w=2.6, l=5.2, m=None, mm=None, t=0.08):
    """Contour de place peint au sol (trois côtés)."""
    mm = mm or M(); m = m or mm['mark']
    root = empty('place', (x, y, 0), rot)
    p = [box('c1', (l, t, 0.012), (0, w / 2, 0.006), m, bevel=0),
         box('c2', (l, t, 0.012), (0, -w / 2, 0.006), m, bevel=0),
         box('c3', (t, w, 0.012), (l / 2, 0, 0.006), m, bevel=0)]
    parent(p, root)
    return root
