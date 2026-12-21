"""Assemble epure.html. À lancer dans un dossier de travail qui contient les sorties de rendre.py (cartes en .jpg, pos.json),
les icônes recadrées (ico/), et @material-symbols/svg-500 (npm). Données relevées sur l'API : /tmp/rev/route.json et fuel.json."""
import base64,json,re,subprocess,math,os
D='/home/claude/zelo/docs/maquettes/'
b=lambda p,m:f'data:{m};base64,'+base64.b64encode(open(p,'rb').read()).decode()
if not os.path.exists('f.woff2'):
    subprocess.run(['pyftsubset','/home/claude/zelo/apps/mobile/assets/fonts/GoogleSansFlex.ttf','--unicodes=U+20-7E,U+A0-FF,U+152,U+153,U+2019,U+2026,U+1D49,U+20AC,U+25BE,U+AB,U+BB','--flavor=woff2','--output-file=f1.woff2'],check=True)
    from fontTools.ttLib import TTFont; from fontTools.varLib.instancer import instantiateVariableFont as iv
    f=TTFont('f1.woff2'); ax={a.axisTag:a.defaultValue for a in f['fvar'].axes if a.axisTag!='wght'}; f=iv(f,ax); f.flavor='woff2'; f.save('f.woff2')
pos=json.load(open('pos.json')); F=json.load(open('/tmp/rev/fuel.json'))['items']
fr=lambda x:f'{x:.3f}'.replace('.',',')
o=(49.2535,4.0322); L=[]
for f,p in zip(F,pos['carburant']['pts']):
    if 'E10' not in f['prices']: continue
    L.append([f['prices']['E10'],math.hypot((f['lon']-o[1])*73,(f['lat']-o[0])*111)*1.3,f,p])
L.sort(key=lambda l:(l[0],l[1])); put=[];prix=[]
for i,l in enumerate(L):
    x,y=l[3]
    if not(34<x<346 and 145<y<505): 
        continue
    ok=all(abs(x-a)>72 or abs(y-c)>38 for a,c in put) and not(abs(x-pos['carburant']['ici'][0])<48 and abs(y-pos['carburant']['ici'][1])<34)
    if ok: put.append((x,y))
    prix.append(dict(p=[x,y],l=fr(l[0]) if ok else '',v=i==0))
nom=lambda s:re.sub(r'\s+RN 51$','',s).title().replace('Bd ','Bd ')
liste=[[nom(l[2]['address']),fr(l[0]),f'{l[1]:.1f}'.replace('.',','),'le moins cher' if i==0 else ''] for i,l in enumerate(L[:3])]
P={k:{a:pos[k][a] for a in('ici','dep','arr','mid','park')} for k in pos}; P['prix']=prix; P['liste']=liste
print(liste,len(prix),sum(bool(p['l']) for p in prix))
sv={n:re.search(r' d="([^"]+)"',open(f'node_modules/@material-symbols/svg-500/rounded/{n}{s}.svg').read()).group(1) for n,s in dict(search='',local_gas_station='-fill',local_parking='',ev_station='-fill',history='',directions_car='-fill',warning='',my_location='',close='',chevron_right='',home='-fill',work='-fill',mic='-fill',turn_right='',roundabout_right='',volume_up='-fill',straight='',ramp_right='',turn_slight_right='',check_circle='-fill',add_circle='').items()}
t=open(D+'epure/template.html').read()
for k,v in {'%FONT%':b('f.woff2','font/woff2'),'%IMG%':json.dumps({f[2:-4]:b(f,'image/jpeg') for f in sorted(os.listdir('.')) if f.startswith('c-')}),'%FLECHE%':b('fleche.webp','image/webp'),'%ICO%':json.dumps({f[:-5]:b('ico/'+f,'image/webp') for f in os.listdir('ico')}),'%SVG%':json.dumps(sv),'%POS%':json.dumps(P,ensure_ascii=False)}.items(): t=t.replace(k,v)
open(D+'epure.html','w').write(t); print(len(t)//1024,'Ko')
