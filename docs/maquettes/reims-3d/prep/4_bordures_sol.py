# Style « vision » : chaussée blanche nette, hors-chaussée gris flou, bordures et marquages en géométrie
import json, math, numpy as np, cv2
from PIL import Image
from scipy import ndimage
LON0,LAT0=4.0340,49.2535; KX=111320*math.cos(math.radians(LAT0)); KZ=110540
loc=lambda lon,lat:((lon-LON0)*KX,-(lat-LAT0)*KZ)
d=json.load(open('scene.json')); W,N,E,S=d['bounds']
R=.25; NX=int((E-W)/R); NZ=int((S-N)/R)
P=lambda x,z:(int(round((x-W)/R)),int(round((z-N)/R)))
roads=[];dash=[]
for f in json.load(open('routes.json'))['features']:
    p=f['properties']; nat=p.get('nature') or ''
    if nat in('Sentier','Escalier','Chemin'): continue
    w=p.get('largeur_de_chaussee') or (7 if nat=='Rond-point' else 5)
    g=f['geometry']; ls=g['coordinates'] if g['type']=='MultiLineString' else [g['coordinates']]
    for l in ls:
        pts=[loc(c[0],c[1]) for c in l]; roads.append((w,pts))
        # Ligne axiale discontinue (3 m de trait, 5 m d'espace) sur les voies à double sens
        if p.get('sens_de_circulation')=='Double sens' and (p.get('nombre_de_voies') or 0)>=2 and nat!='Rond-point':
            acc=0
            for (x1,z1),(x2,z2) in zip(pts,pts[1:]):
                L=math.hypot(x2-x1,z2-z1); s=0
                while s<L:
                    ph=(acc+s)%8; step=min((3-ph) if ph<3 else (8-ph),L-s)
                    if ph<3:
                        a=s/L;b=(s+step)/L
                        dash.append([round(x1+(x2-x1)*a,2),round(z1+(z2-z1)*a,2),round(x1+(x2-x1)*b,2),round(z1+(z2-z1)*b,2)])
                    s+=max(step,1e-3)
                acc+=L
mask=np.zeros((NZ,NX),np.uint8)
for w,pts in roads:
    cv2.polylines(mask,[np.array([P(*q) for q in pts],np.int32)],False,255,max(1,int(round(w/R))),cv2.LINE_8)
    for q in (pts[0],pts[-1]): cv2.circle(mask,P(*q),int(round(w/2/R)),255,-1)
mask=cv2.morphologyEx(mask,cv2.MORPH_CLOSE,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(9,9)))
mask=cv2.GaussianBlur(mask,(0,0),2); mask=(mask>127).astype(np.uint8)*255   # bords lissés
cs,_=cv2.findContours(mask,cv2.RETR_LIST,cv2.CHAIN_APPROX_NONE)
curbs=[]
for c in cs:
    if cv2.arcLength(c,True)*R<20: continue
    a=cv2.approxPolyDP(c,1.2,True)[:,0,:]
    curbs.append([round(v,2) for x,y in a for v in (W+x*R,N+y*R)])
print('bordures',len(curbs),'points',sum(len(c) for c in curbs)//2,'tirets',len(dash))
d['curbs']=curbs; d['dash']=[v for s in dash for v in s]
# Texture du sol, volontairement floue : la netteté vient des lignes
T=2048; m=cv2.resize(mask,(T,T),interpolation=cv2.INTER_AREA).astype(np.float32)/255
b=np.zeros((T,T),np.uint8)
for h,rel,f in d['bats']:
    cv2.fillPoly(b,[np.array([((f[i]-W)/(E-W)*T,(f[i+1]-N)/(S-N)*T) for i in range(0,len(f),2)],np.int32)],255)
b=cv2.GaussianBlur(b.astype(np.float32)/255,(0,0),T/(E-W)*2.5)
m=cv2.GaussianBlur(m,(0,0),T/(E-W)*.6)
g=(0xDD+(0xF6-0xDD)*m)*(1-.10*b)
Image.fromarray(g.clip(0,255).astype(np.uint8)).convert('RGB').save('ground2.jpg',quality=88,optimize=True)
json.dump(d,open('scene.json','w'),separators=(',',':'))
