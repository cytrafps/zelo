import sys; sys.path.insert(0,'.')
import lib
from bpy_extras.object_utils import world_to_camera_view
import bpy
from mathutils import Vector
name=sys.argv[1]; pts={'v1':[(2.3,0.05,1.75)],'v2':[(2.3,0.05,1.9)],'v3':[(1.4,-1.4,2.6+1.9),(7.8,-3.6,2.6+1.0),(6.5,-3.5,2.9)],'avant':[(2.0,0.9,2.2)]}[name]
src=open('scenes.py').read().replace('render(f"','_r=(f"')
sys.argv=['x',name,'hd']; exec(src)
bpy.context.view_layer.update(); s=bpy.context.scene; W,H=s.render.resolution_x,s.render.resolution_y
for p in pts:
    v=world_to_camera_view(s,s.camera,Vector(p)); print('PROJ',name,round(v.x*W),round((1-v.y)*H))
