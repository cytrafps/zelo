import json, math, io, urllib.request
from PIL import Image
LON0, LAT0 = 4.0340, 49.2535
W, S, E, N = 4.0270, 49.2490, 4.0410, 49.2580
KX = 111320*math.cos(math.radians(LAT0)); KZ = 110540
def loc(lon, lat): return (round((lon-LON0)*KX, 1), round(-(lat-LAT0)*KZ, 1))

# Bâtiments : contour extérieur, hauteur IGN
bats=[]
for f in json.load(open('bat.json'))['features']:
    p=f['properties']; h=p.get('hauteur') or 6
    g=f['geometry']; polys=g['coordinates'] if g['type']=='MultiPolygon' else [g['coordinates']]
    for poly in polys:
        ring=[loc(c[0],c[1]) for c in poly[0]]
        if ring[0]==ring[-1]: ring=ring[:-1]
        # aire (lacet)
        a=abs(sum(ring[i][0]*ring[(i+1)%len(ring)][1]-ring[(i+1)%len(ring)][0]*ring[i][1] for i in range(len(ring))))/2
        if a<8 or len(ring)<3: continue
        relig=(p.get('nature') or '') in ('Eglise','Chapelle')
        bats.append([round(h,1),1 if relig else 0,[v for pt in ring for v in pt]])
print('bâtiments',len(bats))

# Rue Libergier : tronçons enchaînés d'ouest en est
segs=[]
for f in json.load(open('routes.json'))['features']:
    p=f['properties']
    if 'LIBERGIER' in (p.get('nom_collaboratif_gauche') or '')+(p.get('nom_collaboratif_droite') or ''):
        cs=f['geometry']['coordinates']
        if f['geometry']['type']=='MultiLineString': cs=[c for l in cs for c in l]
        segs.append([loc(c[0],c[1]) for c in cs])
pts=[]
segs.sort(key=lambda s:min(s[0][0],s[-1][0]))
for s in segs:
    if s[0][0]>s[-1][0]: s=s[::-1]
    pts+= s if not pts else s[1:] if pts[-1]==s[0] else s
print('Libergier',len(segs),'tronçons',pts[0],pts[-1])

# Orthophoto IGN, zoom 18, recadrée sur la zone
Z=18
def tile(lon,lat):
    n=2**Z; x=(lon+180)/360*n; y=(1-math.log(math.tan(math.radians(lat))+1/math.cos(math.radians(lat)))/math.pi)/2*n; return x,y
x0,y0=tile(W,N); x1,y1=tile(E,S)
tx0,ty0,tx1,ty1=int(x0),int(y0),int(x1),int(y1)
img=Image.new('RGB',((tx1-tx0+1)*256,(ty1-ty0+1)*256))
for tx in range(tx0,tx1+1):
    for ty in range(ty0,ty1+1):
        u=f"https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=ORTHOIMAGERY.ORTHOPHOTOS&STYLE=normal&TILEMATRIXSET=PM&TILEMATRIX={Z}&TILECOL={tx}&TILEROW={ty}&FORMAT=image/jpeg"
        img.paste(Image.open(io.BytesIO(urllib.request.urlopen(u,timeout=30).read())),((tx-tx0)*256,(ty-ty0)*256))
crop=img.crop((round((x0-tx0)*256),round((y0-ty0)*256),round((x1-tx0)*256),round((y1-ty0)*256)))
print('ortho brute',crop.size)
crop=crop.resize((2048,2048),Image.LANCZOS)
crop.save('ortho.jpg',quality=78,optimize=True)
w,s=loc(W,S); e,n=loc(E,N)
json.dump({'bounds':[w,n,e,s],'bats':bats,'route':[v for p in pts for v in p]},open('scene.json','w'),separators=(',',':'))
