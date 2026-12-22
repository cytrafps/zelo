// Tuiles OpenFreeMap (OpenStreetMap, ODbL) réduites aux couches et attributs que lit map-style.ts.
import fs from 'node:fs'; import zlib from 'node:zlib'; import {execFileSync} from 'node:child_process';
import {VectorTile} from '@mapbox/vector-tile'; import Pbf from 'pbf'; import vtpbf from 'vt-pbf';
const garde={park:[],landcover:['class'],water:['brunnel'],waterway:['brunnel'],transportation:['class','brunnel'],building:['render_height','render_min_height','hide_3d'],transportation_name:['name','class'],poi:['name','rank','class'],place:['name','class']};
const lon2x=(l,z)=>Math.floor((l+180)/360*2**z), lat2y=(l,z)=>Math.floor((1-Math.log(Math.tan(l*Math.PI/180)+1/Math.cos(l*Math.PI/180))/Math.PI)/2*2**z);
const zones={14:[4.004,49.2385,4.062,49.2745],'14 bis':[3.985,49.2112,4.018,49.2445],13:[3.98,49.225,4.09,49.29],12:[3.90,49.19,4.17,49.32],11:[3.75,49.1,4.3,49.4],10:[3.6,49.0,4.5,49.5]};
// Les volumes de la cathédrale sont marqués, pour leur donner la teinte de la pierre.
const cath=JSON.parse(fs.readFileSync('cath.json'));
const dedans=([x,y],p)=>{let r=false;for(let i=0,j=p.length-1;i<p.length;j=i++){const [a,b]=p[i],[c,d]=p[j];if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)r=!r}return r};
const url=JSON.parse(execFileSync('curl',['-s','https://tiles.openfreemap.org/planet'])).tiles[0]; const out={}; let tot=0;
for(const [cle,[w,s,e,n]] of Object.entries(zones)) for(const z of [parseInt(cle)]) for(let x=lon2x(w,z);x<=lon2x(e,z);x++) for(let y=lat2y(n,z);y<=lat2y(s,z);y++){ if(out[`${z}/${x}/${y}`]) continue;
  const b=execFileSync('curl',['-s','--compressed',url.replace('{z}',z).replace('{x}',x).replace('{y}',y)],{maxBuffer:1e8});
  const vt=new VectorTile(new Pbf(b)), layers={};
  for(const [nom,att] of Object.entries(garde)){ const l=vt.layers[nom]; if(!l) continue; const fs=[];
    for(let i=0;i<l.length;i++){ const f=l.feature(i), p={}; for(const k of att) if(f.properties[k]!=null) p[k]=f.properties[k];
      if(nom==='poi'&&!(p.rank<=3&&['place_of_worship','railway','museum','town_hall','stadium'].includes(p.class))) continue;
      if(nom==='landcover'&&!['grass','wood'].includes(p.class)) continue; if(p.hide_3d) continue;
      if(nom==='transportation'&&['rail','transit','ferry','pier'].includes(p.class)) continue;
      if(nom==='building'){const j=f.toGeoJSON(x,y,z).geometry,a=(j.type==='Polygon'?j.coordinates:j.coordinates.flat())[0];const m=a.reduce((s,q)=>[s[0]+q[0]/a.length,s[1]+q[1]/a.length],[0,0]);if(dedans(m,cath)&&(p.render_height??0)>9)p.c=1;}
      const g=f.loadGeometry(); fs.push({id:f.id,type:f.type,properties:p,geometry:g,loadGeometry(){return g}}); }
    if(fs.length) layers[nom]={version:2,name:nom,extent:l.extent,length:fs.length,feature:i=>fs[i]}; }
  const r=zlib.gzipSync(Buffer.from(vtpbf({layers})),{level:9}); out[`${z}/${x}/${y}`]=r.toString('base64'); tot+=r.length; console.log(z,x,y,b.length,'→',r.length);
}
fs.writeFileSync('../tuiles.json',JSON.stringify(out)); console.log('total',(tot/1e6).toFixed(2),'Mo',Object.keys(out).length);
