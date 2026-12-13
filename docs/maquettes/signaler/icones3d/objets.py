import bpy, math, sys
from mathutils import Vector
OUT=__import__('os').environ.get('OUT','/tmp/ic3d/')
def hexc(h,a=1):
    h=h.lstrip('#'); r,g,b=[int(h[i:i+2],16)/255 for i in (0,2,4)]
    f=lambda c: c/12.92 if c<=0.04045 else ((c+0.055)/1.055)**2.4
    return (f(r),f(g),f(b),a)
def mat(name,col,rough=.42,coat=.35,metal=0,trans=0,ior=1.45,emit=None):
    m=bpy.data.materials.new(name); m.use_nodes=True; b=m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value=hexc(col); b.inputs['Roughness'].default_value=rough
    b.inputs['Metallic'].default_value=metal; b.inputs['Coat Weight'].default_value=coat; b.inputs['Coat Roughness'].default_value=.25
    if trans: b.inputs['Transmission Weight'].default_value=trans; b.inputs['IOR'].default_value=ior
    if emit: b.inputs['Emission Color'].default_value=hexc(emit); b.inputs['Emission Strength'].default_value=3
    return m
def bev(o,w=.06,s=4):
    m=o.modifiers.new('b','BEVEL'); m.width=w; m.segments=s; m.limit_method='ANGLE'
    o.modifiers.new('n','WEIGHTED_NORMAL') if False else None
    bpy.ops.object.shade_smooth() if False else None
    return o
def smooth(o):
    for p in o.data.polygons: p.use_smooth=True
def add(kind,loc=(0,0,0),scale=(1,1,1),rot=(0,0,0),m=None,b=.05,**kw):
    f={'cube':bpy.ops.mesh.primitive_cube_add,'cyl':bpy.ops.mesh.primitive_cylinder_add,'sph':bpy.ops.mesh.primitive_uv_sphere_add,'cone':bpy.ops.mesh.primitive_cone_add,'torus':bpy.ops.mesh.primitive_torus_add}[kind]
    f(location=loc,rotation=rot,**kw); o=bpy.context.object; o.scale=scale
    if kind in('cyl','cone','sph','torus'): smooth(o)
    if b and kind in ('cube','cyl','cone'): bev(o,b)
    if m: o.data.materials.append(m)
    o['icone']=1; return o

def scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc=bpy.context.scene; sc.render.engine='CYCLES'; sc.cycles.samples=48; sc.cycles.use_denoising=True
    sc.render.resolution_x=sc.render.resolution_y=512; sc.render.film_transparent=True
    sc.view_settings.view_transform='AgX'; sc.view_settings.look='AgX - Medium High Contrast'
    w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(1,1,1,1); w.node_tree.nodes['Background'].inputs[1].default_value=.55
    cam=bpy.data.objects.new('cam',bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera=cam
    cam.data.type='ORTHO'
    az,el=math.radians(-38),math.radians(32); d=20
    cam.location=(d*math.cos(el)*math.sin(-az)*-1, -d*math.cos(el)*math.cos(az), d*math.sin(el))
    def L(name,loc,energy,size,col=(1,1,1)):
        l=bpy.data.lights.new(name,'AREA'); l.energy=energy; l.size=size; l.color=col
        o=bpy.data.objects.new(name,l); o.location=loc; sc.collection.objects.link(o)
        o.rotation_euler=(Vector((0,0,.4))-Vector(loc)).to_track_quat('-Z','Y').to_euler()
    L('key',(-2.5,-3,9),1100,6); L('fill',(6,-3,3),250,6,(.92,.95,1)); L('rim',(2,6,5),450,3)
    bpy.ops.mesh.primitive_plane_add(size=40); p=bpy.context.object; p.is_shadow_catcher=True
    return sc,cam

def frame(sc,cam):
    bpy.context.view_layer.update()
    pts=[o.matrix_world@Vector(c) for o in sc.objects if o.get('icone') for c in o.bound_box]
    ctr=sum(pts,Vector())/len(pts)
    az,el=math.radians(35),math.radians(30)
    fwd=-Vector((math.sin(az)*math.cos(el), -math.cos(az)*math.cos(el), math.sin(el)))
    q=fwd.to_track_quat('-Z','Y'); R=q.to_matrix()
    rx=R@Vector((1,0,0)); ry=R@Vector((0,1,0))
    xs=[(p-ctr).dot(rx) for p in pts]; ys=[(p-ctr).dot(ry) for p in pts]
    cx=(max(xs)+min(xs))/2; cy=(max(ys)+min(ys))/2
    cam.rotation_euler=q.to_euler(); cam.location=ctr+rx*cx+ry*cy-fwd*20
    cam.data.ortho_scale=max(max(xs)-min(xs),max(ys)-min(ys))*1.42

def voiture(x,y,col,rot=0,k=1):
    body=mat('c'+col,col,.32,.6); verre=mat('v',"#1d2430",.08,.8); pneu=mat('p','#1a1a1c',.7,0); feu=mat('f','#fff3d6',.3,0,emit='#ffe9b0')
    rz=math.radians(rot); R=lambda dx,dy:(x+(dx*math.cos(rz)-dy*math.sin(rz))*k, y+(dx*math.sin(rz)+dy*math.cos(rz))*k)
    add('cube',(*R(0,0),.4*k),(1.0*k,.5*k,.2*k),(0,0,rz),body,.14*k)
    add('cube',(*R(-.1,0),.72*k),(.56*k,.43*k,.15*k),(0,0,rz),verre,.12*k)
    add('cube',(*R(-.12,0),.88*k),(.5*k,.4*k,.035*k),(0,0,rz),body,.03*k)
    for dx in(-.62,.62):
        for dy in(-.47,.47): add('cyl',(*R(dx,dy),.22*k),(.22*k,.22*k,.09*k),(math.pi/2,0,rz),pneu,.03*k)
    for dy in(-.3,.3): add('cube',(*R(1.0,dy),.48*k),(.03*k,.11*k,.05*k),(0,0,rz),feu,.02*k)

def triangle(x,y,k=1,rz=0):
    rouge=mat('tr','#e0352b',.35,.5); blanc=mat('tb','#ffffff',.4,.3)
    add('cyl',(x,y,.62*k),(.62*k,.62*k,.05*k),(math.pi/2,0,rz),rouge,.03*k,vertices=3)
    o=bpy.context.object; o.rotation_euler=(math.pi/2,math.pi/2,rz)
    add('cyl',(x-.04*math.sin(rz)*0,y-.04,.6*k),(.36*k,.36*k,.055*k),(math.pi/2,math.pi/2,rz),blanc,.02*k,vertices=3)
    add('cube',(x,y+.05,.12*k),(.05*k,.25*k,.03*k),(0.6,0,rz),mat('g','#2b2d31',.5,0),.01)

ICONS={}
def ic(f): ICONS[f.__name__]=f; return f
@ic
def travaux():
    o=mat('o','#ff6a1a',.38,.5); w=mat('w','#f7f7f2',.3,.6); n=mat('n','#26272b',.6,.1)
    add('cube',(0,0,.06),(.75,.75,.06),m=n,b=.08)
    add('cone',(0,0,.9),(1,1,1),m=o,b=0,radius1=.55,radius2=.07,depth=1.6,vertices=64)
    rr=lambda z: .55-(.55-.07)*(z-.1)/1.6
    for z1,z2 in((.5,.72),(.98,1.16)): add('cone',(0,0,(z1+z2)/2),(1,1,1),m=w,b=0,radius1=rr(z1)+.008,radius2=rr(z2)+.008,depth=z2-z1,vertices=64)
@ic
def route():
    r=mat('r','#d8352a',.38,.5); w=mat('w','#f7f7f2',.35,.5); g=mat('g','#8a8f98',.4,.3,metal=.6)
    for i in range(6): add('cube',(-1.25+i*.5,0,1.0),(.25,.07,.24),m=(r if i%2==0 else w),b=.02)
    for x in(-1.0,1.0):
        add('cyl',(x,0,.5),(.05,.05,.5),m=g,b=0); add('cube',(x,0,.04),(.1,.38,.04),m=g,b=.02)
@ic
def nid():
    a=mat('a','#55585e',.88,0); t=mat('t','#1f2124',.95,0); l=mat('l','#f2f2ea',.55,0); bord=mat('e','#6b6e74',.9,0)
    add('cube',(0,0,.14),(1.3,1.3,.14),m=a,b=.06)
    # trou : creusé par un booléen, bords cassés
    import random; random.seed(4)
    cut=add('sph',(0.05,0,.24),(.7,.5,.2),m=t,b=0,segments=24,ring_count=12)
    for v in cut.data.vertices: v.co*=1+random.uniform(-.12,.12)
    base=[o for o in bpy.context.scene.objects if o.get('icone') and o.data and o.data.materials and o.data.materials[0].name.startswith('a')][0]
    md=base.modifiers.new('trou','BOOLEAN'); md.object=cut; md.operation='DIFFERENCE'; cut.hide_render=True; cut['icone']=0
    add('cyl',(0.05,0,.1),(.62,.44,.02),m=t,b=0)
    for k in range(7):
        ang=random.uniform(0,6.28); r=random.uniform(.75,.95)
        add('cube',(.05+r*.75*math.cos(ang),r*.55*math.sin(ang),.3),(random.uniform(.05,.1),random.uniform(.04,.08),.03),(0,0,ang),bord,.02)
    for y in(-.95,-.35,.25,.85): add('cube',(-1.0,y,.285),(.06,.2,.005),m=l,b=0)
@ic
def vehicule():
    voiture(.2,.1,'#9aa3ad',0); triangle(-1.25,.1,.75,0)
@ic
def danger():
    rouge=mat('tr','#e0352b',.35,.5); blanc=mat('tb','#ffffff',.35,.4); noir=mat('k','#1e1f22',.5,.2); g=mat('g','#8a8f98',.4,.3,metal=.6)
    add('cyl',(0,0,1.55),(.95,.95,.07),(0,0,0),rouge,.04,vertices=3); o=bpy.context.object; o.rotation_euler=(math.pi/2,math.pi/2*0,0); o.rotation_euler=(math.pi/2,0,0); o.rotation_euler.rotate_axis('Z',0)
    o.rotation_euler=(math.pi/2,math.radians(90),0)
    add('cyl',(0,-.05,1.5),(.62,.62,.075),(math.pi/2,math.radians(90),0),blanc,.02,vertices=3)
    add('cube',(0,-.13,1.62),(.065,.02,.22),m=noir,b=.02); add('sph',(0,-.13,1.25),(.075,.03,.075),m=noir,b=0)
    add('cyl',(0,.06,.5),(.045,.045,.55),m=g,b=0); add('cyl',(0,.06,.03),(.3,.3,.03),m=g,b=.02)
@ic
def meteo():
    # nuage gris ardoise, en l'air, gouttes dessous : il pleut, il n'est pas posé
    n=mat('n','#95a7bb',.5,.3); dessous=mat('nd','#63778f',.55,.2); h=.7
    for x,y,z,r in((0,0,1.0,.62),(-.62,.1,.78,.45),(.62,0,.8,.48),(.05,.25,1.2,.4)): add('sph',(x,y,z+h),(r,r,r),m=n,b=0,segments=48,ring_count=24)
    for x,z,r in((-.3,.62,.48),(.3,.62,.5)): add('sph',(x,-.05,z+h),(r,r,r*.75),m=dessous,b=0,segments=48,ring_count=24)
    b=mat('b','#2f7fd0',.15,.6)
    for x,z in((-.5,.55),(0,.25),(.5,.5),(-.22,-.05),(.3,.0)):
        add('sph',(x,-.15,z),(.09,.09,.1),m=b,b=0); add('cone',(x,-.15,z+.11),(1,1,1),m=b,b=0,radius1=.078,radius2=0,depth=.15,vertices=32)
@ic
def neige():
    g=mat('i','#9fc0e3',.22,.9)
    add('cyl',(0,0,1),(.2,.2,.1),(math.pi/2,0,0),g,.03,vertices=6)
    for i in range(3):
        a=math.radians(60*i)
        add('cube',(0,0,1),(.09,.09,.9),(0,a,0),g,.04)
        for s in(1,-1):
            for j in(1,-1):
                add('cube',(s*.55*math.sin(a)+j*.0,0,1+s*.55*math.cos(a)),(.06,.06,.22),(0,a+j*math.radians(45),0),g,.03)
@ic
def bouchon():
    for i,(c) in enumerate(('#d8352a','#3e6ae1','#9aa3ad')): voiture(-1.9+i*1.9,0,c,0,.85)

def slab(w=2.6,d=2.6,lignes=True):
    a=mat('as','#55585e',.88,0); l=mat('li','#f2f2ea',.55,0)
    add('cube',(0,0,.12),(w/2,d/2,.12),m=a,b=.06)
    if lignes:
        for y in(-.95,-.35,.25,.85): add('cube',(-w/2+.3,y*d/2.6,.245),(.05,.18,.005),m=l,b=0)
@ic
def accident():
    voiture(-.6,-.2,'#d8352a',30); voiture(.85,.55,'#9aa3ad',-115)
    r=mat('ra','#d8352a',.35,.6)
    # capot relevé et froissé à l'avant de la voiture rouge
    add('cube',(.25,.25,.72),(.32,.42,.03),(math.radians(8),math.radians(-38),math.radians(30)),r,.03)
    d=mat('d','#cfd5dc',.3,.6); n=mat('dn','#2a2c31',.6,.1)
    import random; random.seed(2)
    for k in range(9): add('cube',(random.uniform(-.1,.7),random.uniform(-.7,.2),.03),(.07,.05,.015),(0,0,random.uniform(0,3)),d if k%3 else n,.01)
    triangle(-1.7,-1.1,.55,math.radians(25))
@ic
def objet():
    c=mat('ca','#c69a63',.75,.1); t=mat('ta','#e9d8b8',.5,.2)
    add('cube',(0,0,.55),(.7,.55,.5),(0,0,math.radians(12)),c,.03)
    add('cube',(0,0,1.055),(.72,.12,.006),(0,0,math.radians(12)),t,0)
    add('cube',(.32,-.62,.05),(.18,.12,.05),(0,0,.5),c,.02)
@ic
def vehicule_bascote():
    a=mat('as','#55585e',.88,0); h=mat('he','#8fbf6a',.9,0); l=mat('li','#f2f2ea',.55,0)
    add('cube',(-.55,0,.12),(.9,1.4,.12),m=a,b=.05); add('cube',(1.05,0,.1),(.7,1.4,.1),m=h,b=.05)
    for y in(-1.05,-.35,.35,1.05): add('cube',(.32,y,.245),(.04,.2,.005),m=l,b=0)
    voiture(1.05,-.1,'#9aa3ad',90,.8); triangle(-.2,-.95,.5,0)
@ic
def animal():
    b=mat('pa','#8a5a3b',.6,.3); c=mat('pc','#e9dcc8',.6,.2); k=mat('pk','#4a3020',.6,.2)
    add('sph',(0,0,1.0),(.75,.32,.34),m=b,b=0)
    for x,y in((-.5,-.15),(-.45,.15),(.5,-.15),(.55,.15)): add('cyl',(x,y,.45),(.07,.07,.45),m=b,b=0)
    add('cyl',(.72,0,1.38),(.12,.12,.38),(0,math.radians(32),0),b,0)
    add('sph',(.98,0,1.72),(.26,.14,.15),(0,math.radians(-20),0),b,0)
    add('sph',(.78,0,1.86),(.06,.12,.04),m=b,b=0)
    for sg in(-1,1):
        add('cyl',(.86,sg*.16,2.08),(.028,.028,.24),(sg*math.radians(-32),math.radians(-18),0),k,0)
        add('cyl',(.8,sg*.29,2.32),(.022,.022,.14),(sg*math.radians(-55),math.radians(-35),0),k,0)
        add('cyl',(.98,sg*.2,2.18),(.02,.02,.11),(sg*math.radians(-20),math.radians(25),0),k,0)
    add('sph',(-.76,0,1.12),(.08,.06,.1),m=c,b=0)
@ic
def feu():
    k=mat('fk','#2a2c31',.45,.4); g=mat('fg','#8a8f98',.4,.3,metal=.6); off=mat('fo','#3d4047',.3,.6); o=mat('fa','#ffa21a',.3,.2,emit='#ff9a10')
    halo=mat('fh','#ffb547',.2,0,emit='#ffa21a')
    add('cyl',(0,.15,.9),(.06,.06,.9),m=g,b=0); add('cyl',(0,.15,.03),(.28,.28,.03),m=g,b=.02)
    add('cube',(0,0,1.75),(.3,.2,.62),m=k,b=.1)
    for z,mm in((2.15,off),(1.75,o),(1.35,off)):
        add('cyl',(0,-.2,z),(.17,.17,.03),(math.pi/2,0,0),mm,.01)
        add('cube',(0,-.27,z+.13),(.2,.07,.02),m=k,b=.01)
    # le feu clignote : deux halos autour de l'orange
    for r in(.36,.5): add('torus',(0,-.3,1.75),(1,1,1),(math.pi/2,0,0),halo,0,major_radius=r,minor_radius=.018)
@ic
def route_fermee():
    route()
    o=mat('lp','#ffa21a',.3,.2,emit='#ff9a10'); k=mat('lk','#2a2c31',.45,.3)
    for x in(-1.0,1.0): add('cube',(x,0,1.33),(.07,.07,.08),m=k,b=.02); add('cyl',(x,0,1.5),(.13,.13,.1),(math.pi/2,0,0),o,.02)
@ic
def voie():
    # cadré sur le panneau : la flèche de rabattement doit se lire à 68 px
    a=mat('as','#55585e',.88,0); l=mat('li','#f2f2ea',.55,0); k=mat('vk','#2a2c31',.45,.4); g=mat('vg','#8a8f98',.4,.3,metal=.6); o=mat('va','#ffb020',.3,.2,emit='#ffa000')
    add('cube',(0,-.2,.08),(1.3,.55,.08),m=a,b=.04)
    for x in(-.9,-.3,.3,.9): add('cube',(x,-.45,.165),(.18,.035,.004),m=l,b=0)
    for x in(-.75,.75): add('cyl',(x,0,.5),(.06,.06,.42),m=g,b=0)
    add('cube',(0,0,1.45),(1.05,.1,.68),m=k,b=.1)
    pts=[(.62,0),(.36,0),(.1,0),(-.16,0),(-.4,0),(-.18,.22),(.02,.42),(-.18,-.22),(.02,-.42)]
    for x,dz in pts: add('sph',(x,-.11,1.45+dz),(.1,.03,.1),m=o,b=0)
@ic
def verglas():
    slab()
    g=mat('gl','#d5ecff',.04,1)
    import random; random.seed(7)
    ice=add('cyl',(0,0,.255),(1.0,.75,.012),m=g,b=0,vertices=48)
    for v in ice.data.vertices: v.co.x*=1+random.uniform(-.12,.12); v.co.y*=1+random.uniform(-.12,.12)
    voiture(.1,.05,'#3e6ae1',28,.75)
    for o in bpy.context.scene.objects:
        if o.get('icone') and o.location.z>.2 and o.location.z<1.2 and o.name!=ice.name: o.location.z+=.25
@ic
def inondation():
    slab()
    w=mat('ea','#3f8fd9',.08,1)
    add('cyl',(.1,0,.27),(1.1,.85,.03),m=w,b=0,vertices=64)
    for r in(.35,.6): add('torus',(.25,.1,.3),(1,1,.25),m=w,b=0,major_radius=r,minor_radius=.025)
    add('sph',(.0,.0,1.25),(.32,.32,.4),m=w,b=0); add('cone',(0,0,1.65),(1,1,1),m=w,b=0,radius1=.24,radius2=0,depth=.5,vertices=48)
@ic
def brouillard():
    f=mat('br','#a3aebb',.6,.1)
    for z,x,lg in((1.5,-.2,1.2),(1.05,.25,1.5),(.6,-.1,1.3),(.2,.3,.8)):
        add('cyl',(x,0,z),(.17,.17,lg),(0,math.pi/2,0),f,0); 
        for sx in(-1,1): add('sph',(x+sx*lg,0,z),(.17,.17,.17),m=f,b=0)
@ic
def place_liberee():
    bl=mat('bl','#1d5fd1',.35,.5); wh=mat('wh','#ffffff',.35,.3); g=mat('g','#8a8f98',.4,.3,metal=.6)
    add('cyl',(0,.08,.7),(.05,.05,.7),m=g,b=0); add('cyl',(0,.08,.03),(.3,.3,.03),m=g,b=.02)
    add('cube',(0,0,1.75),(.62,.07,.62),m=bl,b=.12)
    bpy.ops.object.text_add(location=(0,-.08,1.75),rotation=(math.pi/2,0,0)); t=bpy.context.object
    t.data.body='P'; t.data.extrude=.025; t.data.size=1.0; t.data.align_x='CENTER'; t.data.align_y='CENTER'; t.data.bevel_depth=.008
    t.data.materials.append(wh); t['icone']=1
def borne(x,y,corps,ecran,cable='#2a2c31'):
    c=mat('bc',corps,.38,.5); e=mat('be','#20242b',.15,.8,emit=ecran) if ecran else mat('be','#30343b',.2,.8); k=mat('bk',cable,.5,.2); w=mat('bw','#f4f5f7',.35,.5)
    add('cube',(x,y,.85),(.42,.3,.85),m=w,b=.14); add('cube',(x,y-.22,1.15),(.3,.1,.32),m=e,b=.06)
    add('cube',(x,y-.25,.2),(.43,.06,.2),m=c,b=.03); add('cube',(x,y-.25,1.62),(.43,.06,.06),m=c,b=.03)
    add('torus',(x+.45,y-.05,.65),(1,1,1),(math.pi/2,0,0),k,0,major_radius=.28,minor_radius=.05)
@ic
def borne_hs():
    borne(0,0,'#8a8f98',None)
    k=mat('bk2','#2a2c31',.5,.2); m=mat('bm','#c9ced6',.35,.5,metal=.6)
    # prise débranchée, posée au sol, câble coupé
    add('cube',(.75,-.55,.08),(.12,.08,.08),(0,0,.6),k,.03)
    for d in(-.035,.035): add('cyl',(.66+d,-.6,.08),(.012,.012,.06),(0,math.pi/2,.6),m,0)
@ic
def borne_bloquee():
    borne(-.55,.6,'#0b7a61','#3ad29f'); voiture(.55,-.35,'#d8352a',15,.85)
@ic
def station_sec():
    rg=mat('sr','#c2570c',.4,.5); w=mat('sw','#f4f5f7',.35,.4); k=mat('sk','#2a2c31',.5,.2); rouge=mat('sx','#e0352b',.4,.3)
    add('cube',(0,0,.95),(.5,.38,.95),m=rg,b=.14)
    add('cube',(0,-.36,.75),(.34,.03,.2),m=w,b=.03)
    # jauge vide : cadran blanc, aiguille sur E
    add('cyl',(0,-.38,1.35),(.24,.24,.02),(math.pi/2,0,0),w,.01)
    add('cube',(-.08,-.41,1.3),(.012,.01,.13),(0,math.radians(55),0),rouge,0)
    add('cube',(.58,0,1.1),(.08,.12,.22),m=k,b=.03); add('torus',(.62,-.05,.55),(1,1,1),(math.pi/2,0,0),k,0,major_radius=.35,minor_radius=.04)
    add('cube',(0,0,.04),(.62,.5,.04),m=mat('sb','#3a3d42',.6,0),b=.03)
@ic
def zone_danger():
    slab(2.6,3.2,False)
    z=mat('zr','#a3195b',.4,.2); l=mat('li','#f2f2ea',.55,0); w=mat('zw','#ffffff',.35,.4)
    add('cube',(0,0,.248),(1.05,.9,.004),m=z,b=0)
    for y in(-1.4,-.8,.8,1.4): add('cube',(0,y,.245),(.04,.18,.005),m=l,b=0)
    # deux bornes rouges et blanches : le début et la fin de la zone, jamais un point
    for y in(-1.0,1.0):
        add('cyl',(1.12,y,.75),(.17,.17,.72),m=w,b=0); add('cyl',(1.12,y,1.0),(.175,.175,.16),m=z,b=0); add('cyl',(1.12,y,1.42),(.175,.175,.1),m=z,b=0)
        add('sph',(1.12,y,1.47),(.17,.17,.08),m=w,b=0)
sel=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else list(ICONS)
for name in sel:
    sc,cam=scene(); ICONS[name](); frame(sc,cam)
    sc.render.filepath=OUT+name+'.png'; bpy.ops.render.render(write_still=True); print('ok',name)
