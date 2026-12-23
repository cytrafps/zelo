"""Rend les fonds de carte avec le vrai style de l'app (map-style.ts compilé par esbuild en style.js) et maplibre-gl.
Données : route.json, fuel.json et ville.json, relevés sur l'API de Zelo."""
import json,requests,sys,math
from playwright.sync_api import sync_playwright
R=json.load(open('/tmp/rev/route.json'))['routes']; F=json.load(open('/tmp/rev/fuel.json'))['items']; V0=json.load(open('ville.json'))
s=requests.Session()
def h(route):
    u=route.request.url
    if u.startswith('http'):
        r=s.get(u,timeout=30); route.fulfill(status=r.status_code,body=r.content,headers={'content-type':r.headers.get('content-type','application/octet-stream'),'access-control-allow-origin':'*'})
    else: route.continue_()
JS='''async ([v,R,dark])=>{ const m=new maplibregl.Map({container:'m',style:S.mapStyle(dark),center:v.c||[4.03,49.25],zoom:v.z||12,pitch:v.p||0,bearing:v.b||0,preserveDrawingBuffer:true,fadeDuration:0,attributionControl:false});
 await new Promise(r=>m.on('load',r)); if(v.pad) m.jumpTo({padding:v.pad,center:v.c});
 const lab=m.getStyle().layers.find(l=>l.type==='symbol')?.id; const W=(...a)=>['interpolate',['linear'],['zoom'],...a];
 const C=dark?{ab:'#5B7699',a:'#3C5371',sb:'#0A2A66',s:'#5C9BFF',m:'#454E5C',mb:'#262B33'}:{ab:'#7C97BF',a:'#B4C7E4',sb:'#083C94',s:'#1B6EF3',m:'#D3DBE7',mb:'#B9C3D2'};
 for(const l of m.getStyle().layers) if(l.type==='line'&&/motorway|trunk/.test(JSON.stringify(l.filter||''))) m.setPaintProperty(l.id,'line-color',/bord/.test(l.id)?C.mb:C.m);
 if(R.length){ const f=i=>({type:'Feature',properties:{s:i===v.s?1:0},geometry:{type:'LineString',coordinates:R[i].coordinates}});
  m.addSource('t',{type:'geojson',data:{type:'FeatureCollection',features:R.map((_,i)=>f(i))}}); const sel=['==',['get','s'],1];
  const add=(id,fl,c,w)=>m.addLayer({id,type:'line',source:'t',filter:fl,layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':c,'line-width':w}},lab);
  add('a1',['!',sel],C.ab,W(9,5.5,12,7,17,20)); add('a2',['!',sel],C.a,W(9,3.5,12,5,17,16)); add('s1',sel,C.sb,W(9,7,12,9.5,17,28)); add('s2',sel,C.s,W(9,4.6,12,6.8,17,22));
  if(v.w){ m.addSource('w',{type:'geojson',data:{type:'Feature',properties:{},geometry:{type:'LineString',coordinates:v.w}}}); m.addLayer({id:'w',type:'line',source:'w',layout:{'line-cap':'round'},paint:{'line-color':C.s,'line-width':5,'line-dasharray':[0,1.8]}},lab); }
  if(v.fit){ const b=new maplibregl.LngLatBounds(); R.forEach(r=>r.coordinates.forEach(c=>b.extend(c))); m.fitBounds(b,{padding:v.fit,duration:0}); } }
 await new Promise(r=>m.once('idle',r)); await new Promise(r=>setTimeout(r,400));
 const P=c=>{const p=m.project(c);return [Math.round(p.x),Math.round(p.y)]};
 return {ici:P(v.ici||[4.0322,49.2535]),dep:R.length?P(R[0].coordinates[0]):0,arr:R.length?P(v.arr||R[0].coordinates.at(-1)):0,mid:R.map((r,i)=>P(r.coordinates[Math.floor(r.coordinates.length*(v.mid||[.66,.42,.72])[i])])),pts:(v.pts||[]).map(P),park:v.park?P(v.park):0} }'''
C=R[0]['coordinates']
def au(d,i=75): # point à d mètres avant la manœuvre d'index i (75 : Chaussée Bocquaine)
    while d>0:
        a,b=C[i-1],C[i]; k=math.hypot((b[0]-a[0])*72700,(b[1]-a[1])*111200)
        if k>=d: t=d/k; q=[b[0]+(a[0]-b[0])*t,b[1]+(a[1]-b[1])*t]; return q
        d-=k; i-=1
def scene(d,i=75,z=17.3):
    q,q2=au(d,i),au(d*.4,i); return (dict(s=0,c=q,z=z,p=60,b=math.degrees(math.atan2((q2[0]-q[0])*72700,(q2[1]-q[1])*111200)),pad=dict(top=330,bottom=0,left=0,right=0),ici=q),R[:1])
ap=dict(top=100,bottom=344,left=56,right=56); fv=dict(top=110,bottom=400,left=56,right=60)
V={'accueil':(dict(c=[4.0322,49.2519],z=14.6),[]),'carburant':(dict(c=[4.036,49.236],z=11.85,pts=[[x['lon'],x['lat']] for x in F]),[]),
 **{f'trajet{i}':(dict(s=i,fit=ap),R) for i in range(3)},
 'ville':(dict(s=0,fit=fv,mid=[.5,.5,.5],park=[4.0292046,49.2526321]),V0['d'][:1]),'ville-p':(dict(s=0,fit=fv,mid=[.5],w=V0['w']['coordinates'],arr=[4.0335,49.2537],park=[4.0292046,49.2526321]),[V0['k']]),
 'guidage':scene(150),'sortie':scene(260,300,16.6),'rond':scene(110,340,17.4)}
out={}
with sync_playwright() as p:
    br=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--allow-file-access-from-files'])
    for n,(v,r) in V.items():
        if len(sys.argv)>1 and n not in sys.argv[1:]: continue
        for d in (0,1):
            pg=br.new_page(viewport={'width':380,'height':824},device_scale_factor=2); pg.route('**/*',h); pg.on('console',lambda m:m.type=='error' and print(m.text[:120]))
            pg.goto('file:///tmp/mq/carte.html'); x=pg.evaluate(JS,[v,r,bool(d)]); out[n]=x; pg.screenshot(path=f'c-{n}-{d}.jpg',type='jpeg',quality=74); pg.close()
        print(n,x['ici'],x['dep'],x['arr'],x['mid'],x['park'],flush=True)
old=json.load(open('pos.json')) if len(sys.argv)>1 else {}
json.dump(old|out,open('pos.json','w'))
