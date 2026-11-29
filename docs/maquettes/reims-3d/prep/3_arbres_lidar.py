# Sol « plan » cuit dans une texture + arbres réels tirés du LiDAR
import json, math, numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage
LON0,LAT0=4.0340,49.2535; KX=111320*math.cos(math.radians(LAT0)); KZ=110540
loc=lambda lon,lat:((lon-LON0)*KX,-(lat-LAT0)*KZ)
d=json.load(open('scene.json')); W,N,E,S=d['bounds']
T=4096; sx=T/(E-W); sz=T/(S-N)
px=lambda x,z:((x-W)*sx,(z-N)*sz)
def rings(g):
    polys=g['coordinates'] if g['type']=='MultiPolygon' else [g['coordinates']]
    return [[px(*loc(c[0],c[1])) for c in p[0]] for p in polys]

img=Image.new('RGB',(T,T),'#E6E3DC'); dr=ImageDraw.Draw(img)
for name,col in [('zone_de_vegetation',None),('terrain_de_sport','#D5E3C9'),('surface_hydrographique','#B9D4E6')]:
    for f in json.load(open(f'dl/{name}.json'))['features']:
        c=col or ('#BCD4AA' if f['properties'].get('nature')=='Haie' else '#C8DCB8')
        for r in rings(f['geometry']): dr.polygon(r,fill=c)

# Rues à leur largeur réelle (BD TOPO), bordure de trottoir dessinée dessous
def line(pts,w,col):
    dr.line(pts,fill=col,width=max(1,round(w*sx)),joint='curve')
    rr=w*sx/2
    for x,y in (pts[0],pts[-1]): dr.ellipse((x-rr,y-rr,x+rr,y+rr),fill=col)
rt=[]
for f in json.load(open('routes.json'))['features']:
    p=f['properties']; nat=p.get('nature') or ''
    if nat=='Escalier': continue
    w=p.get('largeur_de_chaussee') or {'Sentier':2,'Chemin':3,'Rond-point':7}.get(nat,5)
    if nat=='Sentier': w=min(w,2.5)
    g=f['geometry']; ls=g['coordinates'] if g['type']=='MultiLineString' else [g['coordinates']]
    for l in ls: rt.append((nat=='Sentier',w,[px(*loc(c[0],c[1])) for c in l]))
for ped,w,pts in rt:
    if ped: line(pts,w,'#EFEDE8')
for ped,w,pts in rt:
    if not ped: line(pts,w+.8,'#D3CFC7')
for ped,w,pts in rt:
    if not ped: line(pts,w,'#F8F7F4')

# Arbres : LiDAR (hauteur au-dessus du sol, 50 cm) hors emprise des bâtiments
H,Wd=1990,2034
a=np.clip(np.fromfile('dl/mnh1m.bil','<f4').reshape(H,Wd),0,None)
m=Image.new('L',(Wd,H),0); md=ImageDraw.Draw(m)
gx=Wd/(E-W); gz=H/(S-N)
for h,rel,f in d['bats']:
    md.polygon([((f[i]-W)*gx,(f[i+1]-N)*gz) for i in range(0,len(f),2)],fill=255)
bm=ndimage.binary_dilation(np.array(m)>0,iterations=3)
veg=np.where(bm,0,ndimage.gaussian_filter(a,2))
peak=(veg==ndimage.maximum_filter(veg,size=11))&(veg>4)
ys,xs=np.where(peak); hs=veg[ys,xs]
trees=[]
for y,x,h in sorted(zip(ys,xs,hs),key=lambda t:-t[2]):
    X=W+x/gx; Z=N+y/gz; r=float(np.clip(.3*h+1,2,6.5))
    if all((X-t[0])**2+(Z-t[1])**2>(0.8*(r+t[3]))**2 for t in trees[-400:]): trees.append((X,Z,float(h),r))
print('arbres',len(trees))
d['trees']=[round(v,1) for t in trees for v in t]
d.pop('route',None) if False else None
json.dump(d,open('scene.json','w'),separators=(',',':'))

# Ombre de contact cuite : pied des bâtiments et dessous des arbres
ao=Image.new('L',(T,T),0); ad=ImageDraw.Draw(ao)
for h,rel,f in d['bats']: ad.polygon([px(f[i],f[i+1]) for i in range(0,len(f),2)],fill=255)
for X,Z,h,r in trees:
    x,y=px(X,Z); rr=r*.8*sx; ad.ellipse((x-rr,y-rr,x+rr,y+rr),fill=150)
ao=np.array(ao.filter(ImageFilter.GaussianBlur(1.6*sx)),dtype=np.float32)/255
g=np.array(img,dtype=np.float32)*(1-.22*ao[...,None])
Image.fromarray(g.clip(0,255).astype('uint8')).save('ground.jpg',quality=86,optimize=True)
