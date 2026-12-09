from post import *
import pathlib; o=str(pathlib.Path(__file__).resolve().parent.parent)+'/'
v=load('v1'); badge(v,1086,285,64,'?'); crop(v).save(o+'v1.png')
v=load('v2'); badge(v,1056,190,64,'ok'); v=v.crop((520,0,1400,v.height))
import numpy as np  # fondu à gauche sur 300 px
g=np.clip(np.arange(v.width)/300,0,1)**1.5; fa=Image.fromarray((np.tile(g,(v.height,1))*255).astype('uint8'))
v.putalpha(ImageChops.multiply(v.getchannel('A'),fa)); crop(v).save(o+'v2.png')
v=load('v3'); badge(v,1135,505,64,'txt','−2'); crop(v).save(o+'v3.png')
a=load('avant'); tag(a,684,175,'1,79 €',h=78)
parts=[crop(a,pad=24),crop(load('pendant'),pad=24),crop(load('apres'),pad=24)]
H=420; parts=[p.resize((int(p.width*H/p.height),H),Image.LANCZOS) for p in parts]
W=sum(p.width for p in parts)+2*80
t=Image.new('RGBA',(W,H),(0,0,0,0)); x=0
for p in parts: t.alpha_composite(p,(x,0)); x+=p.width+80
t.save(o+'vtri.png')
crop(load('ville'),pad=40).save(o+'cover-3d-t.png')
