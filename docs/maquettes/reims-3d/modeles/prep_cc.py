# Car Concept (Eric Chadwick, Darmstadt Graphics Group, CC BY 4.0) allégé pour le téléphone :
# extérieur seul, roues droites, gabarit de berline, textures retirées (matières refaites dans three.js)
import bpy, os, sys
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.environ.get("SRC", "CarConcept.glb"))
for n in ("WheelFrontL","WheelFrontR","WheelRearL","WheelRearR"):
    o = bpy.data.objects[n]; o.rotation_mode = "QUATERNION"; print(n, tuple(round(v,3) for v in o.rotation_quaternion)); o.rotation_quaternion = (1,0,0,0)
DROP = ("Interior","Brake","Engine","Axles","License","WindshieldWipers","HoodInterior","HoodUnder")
for o in list(bpy.data.objects):
    if o.type == "MESH" and any(k in o.name for k in DROP): bpy.data.objects.remove(o, do_unlink=True)
bpy.context.view_layer.update()
meshes = [o for o in bpy.data.objects if o.type == "MESH"]
# Applique toute la hiérarchie, puis fusionne en un seul objet (un tirage par matière dans three.js)
for o in meshes: o.select_set(True)
bpy.context.view_layer.objects.active = meshes[0]
bpy.ops.object.parent_clear(type="CLEAR_KEEP_TRANSFORM")
bpy.ops.object.join(); car = bpy.context.object
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
for e in [o for o in bpy.data.objects if o.type == "EMPTY"]: bpy.data.objects.remove(e, do_unlink=True)
# Recentre : roues au sol, centre de la voiture à l'origine ; gabarit ramené à 1,90 m de large
import mathutils
vs = [car.matrix_world @ v.co for v in car.data.vertices]
mn = [min(v[i] for v in vs) for i in range(3)]; mx = [max(v[i] for v in vs) for i in range(3)]
car.location = (-(mn[0]+mx[0])/2, -(mn[1]+mx[1])/2, -mn[2]); bpy.ops.object.transform_apply(location=True)
car.scale = (.95, 1.04, 1.04); bpy.ops.object.transform_apply(scale=True)
print("faces", len(car.data.polygons), "dims", [round(d,2) for d in car.dimensions])
for name, ratio in (("ego", float(sys.argv[-2])), ("lite", float(sys.argv[-1]))):
    c = car.copy(); c.data = car.data.copy(); bpy.context.collection.objects.link(c)
    d = c.modifiers.new("d", "DECIMATE"); d.ratio = ratio
    bpy.ops.object.select_all(action="DESELECT"); c.select_set(True); bpy.context.view_layer.objects.active = c
    bpy.ops.object.modifier_apply(modifier="d")
    print(name, len(c.data.polygons))
    bpy.ops.export_scene.gltf(filepath=f"car-concept{'' if name == 'ego' else '-lite'}.glb", export_format="GLB", use_selection=True,
                              export_image_format="NONE", export_yup=True, export_normals=True, export_texcoords=False)
    bpy.data.objects.remove(c, do_unlink=True)
