"""Rend les fonds de carte avec le vrai style de l'app (map-style.ts compilé par esbuild en style.js) et maplibre-gl."""
import json,requests,io,sys
from playwright.sync_api import sync_playwright
R=json.load(open('/tmp/rev/route.json'))['routes']; F=json.load(open('/tmp/rev/fuel.json'))['items']
s=requests.Session()
def h(route):
    u=route.request.url
    if u.startswith('http'):
        r=s.get(u,timeout=30); hd={'content-type':r.headers.get('content-type','application/octet-stream'),'access-control-allow-origin':'*'}
        route.fulfill(status=r.status_code,body=r.content,headers=hd)
    else: route.continue_()
JS='''async ([v,R])=>{ const m=window.m=new maplibregl.Map({container:'m',style:S.mapStyle(false),center:v.c||[4.03,49.25],zoom:v.z||12,pitch:v.p||0,bearing:v.b||0,preserveDrawingBuffer:true,fadeDuration:0,attributionControl:false});
 await new Promise(r=>m.on('load',r));
 const f=(i)=>({type:'Feature',properties:{i,s:i===0?1:0},geometry:{type:'LineString',coordinates:R[i].coordinates}});
 const lab=m.getStyle().layers.find(l=>l.type==='symbol')?.id;
 if(v.t){ m.addSource('t',{type:'geojson',data:{type:'FeatureCollection',features:v.t==='rue'?[f(0)]:[f(2),f(1),f(0)]}});
  const L={'line-cap':'round','line-join':'round'}; const W=(...a)=>['interpolate',['linear'],['zoom'],...a];
  if(v.t==='avant'){ m.addLayer({id:'a',type:'line',source:'t',layout:L,paint:{'line-color':'#fff','line-width':W(12,7,17,14)}});
   m.addLayer({id:'b',type:'line',source:'t',layout:L,paint:{'line-color':['case',['==',['get','s'],1],'#0B57D0','#8A857C'],'line-opacity':['case',['==',['get','s'],1],1,.55],'line-width':W(12,4,17,9)}});
  } else { const sel=['==',['get','s'],1];
   const add=(id,fl,c,w)=>m.addLayer({id,type:'line',source:'t',filter:fl,layout:L,paint:{'line-color':c,'line-width':w}},lab);
   add('a1',['!',sel],'#7C97BF',W(9,5.5,12,7,17,20)); add('a2',['!',sel],'#B4C7E4',W(9,3.5,12,5,17,16));
   add('s1',sel,'#083C94',W(9,7,12,9.5,17,28)); add('s2',sel,'#1B6EF3',W(9,4.6,12,6.8,17,22)); } }
 if(v.t!=='avant'&&v.t!==undefined||v.pts){ for(const l of m.getStyle().layers) if(l.type==='line'&&/motorway|trunk/.test(JSON.stringify(l.filter||''))) m.setPaintProperty(l.id,'line-color',/bord/.test(l.id)?'#B9C3D2':'#D3DBE7'); }
 if(v.fit){ const b=new maplibregl.LngLatBounds(); R.forEach(r=>r.coordinates.forEach(c=>b.extend(c))); m.fitBounds(b,{padding:v.fit,duration:0}); }
 await new Promise(r=>m.once('idle',r)); await new Promise(r=>setTimeout(r,400));
 const P=(c)=>{const p=m.project(c);return [Math.round(p.x),Math.round(p.y)]};
 return {z:m.getZoom(),dep:P(R[0].coordinates[0]),arr:P(R[0].coordinates.at(-1)),mid:R.map((r,i)=>P(r.coordinates[Math.floor(r.coordinates.length*[.66,.42,.72][i])])),tr:R.map(r=>r.coordinates.map(P)),pts:(v.pts||[]).map(P)} }'''
V={'accueil':dict(c=[4.0335,49.2548],z=15,p=50),'carburant':dict(c=[4.036,49.236],z=11.85,pts=[[x['lon'],x['lat']] for x in F]),
 'apercu-avant':dict(t='avant',fit=dict(top=110,bottom=530,left=48,right=48)),'apercu':dict(t='apres',fit=dict(top=100,bottom=330,left=56,right=56)),
 'route':dict(c=R[0]['coordinates'][60],z=17,p=60,b=20,t='rue')}
import math
C=R[0]['coordinates']
import itertools
def d(a,b): return math.hypot((b[0]-a[0])*73000,(b[1]-a[1])*111000)
i=max(range(20,150),key=lambda i:d(C[i],C[i+1])); a,b=C[i],C[i+1]
V['route']['b']=math.degrees(math.atan2((b[0]-a[0])*math.cos(math.radians(a[1])),b[1]-a[1])); V['route']['c']=[a[0]+(b[0]-a[0])*.45,a[1]+(b[1]-a[1])*.45]; print(d(a,b))
out={}
with sync_playwright() as p:
    br=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--allow-file-access-from-files'])
    for n,v in V.items():
        if len(sys.argv)>1 and n not in sys.argv[1:]: continue
        pg=br.new_page(viewport={'width':380,'height':824},device_scale_factor=2); pg.route('**/*',h); pg.on('console',lambda m:m.type=='error' and print(m.text[:150]))
        pg.goto('file:///tmp/mq/carte.html'); out[n]=pg.evaluate(JS,[v,R]); pg.screenshot(path=f'{n}.png'); print(n,out[n]['z'],out[n]['dep'],out[n]['arr'],out[n]['mid']); pg.close()
json.dump(out,open('pos.json','w'))
