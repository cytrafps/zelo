import json, base64, numpy as np
from PIL import Image, ImageDraw, ImageFilter
X0,Z0,R=-160,-110,0.5           # coin nord-ouest de la grille LiDAR, pas 0,5 m
a=np.clip(np.fromfile('dl/mnh.bil','<f4').reshape(360,480),0,None)
p=np.pad(a,1,mode='edge');a=np.median(np.stack([p[i:i+360,j:j+480] for i in range(3) for j in range(3)]),0)  # médiane 3×3 : retire le bruit laser
d=json.load(open('scene.json'))
m=Image.new('L',(480,360),0);dr=ImageDraw.Draw(m)
for h,rel,f in d['bats']:
    if rel:
        pts=[((f[i]-X0)/R,(f[i+1]-Z0)/R) for i in range(0,len(f),2)]
        if all(0<=x<480 and 0<=y<360 for x,y in pts): dr.polygon(pts,fill=255)
m=np.array(m.filter(ImageFilter.MaxFilter(7)))>0       # marge de 1,5 m autour de l'emprise
print('recouvrement emprise / LiDAR>10 m :', round(float(((a>10)&m).sum()/m.sum()),2))
ys,xs=np.where(m); y0,y1,x0,x1=ys.min(),ys.max()+1,xs.min(),xs.max()+1
hm=np.where(m,a,0)[y0:y1,x0:x1]
q=np.round(hm*10).astype('<u2')                         # décimètres
d['cath']={'x':X0+x0*R,'z':Z0+y0*R,'step':R,'w':int(x1-x0),'h':int(y1-y0),'dm':base64.b64encode(q.tobytes()).decode()}
print('grille',q.shape,'max',hm.max())
json.dump(d,open('scene.json','w'),separators=(',',':'))
