const GROUND='/*GROUND*/';
document.querySelectorAll('[data-status]').forEach(e=>e.innerHTML='<svg width="18" height="12" viewBox="0 0 18 12" fill="#1C1B19"><rect x="0" y="8" width="3" height="4" rx="1"/><rect x="5" y="5.5" width="3" height="6.5" rx="1"/><rect x="10" y="3" width="3" height="9" rx="1"/><rect x="15" y="0" width="3" height="12" rx="1"/></svg><svg width="27" height="13" viewBox="0 0 27 13"><rect x=".5" y=".5" width="23" height="12" rx="3.8" fill="none" stroke="#1C1B19" opacity=".4"/><rect x="2" y="2" width="16" height="9" rx="2.4" fill="#1C1B19"/></svg>');
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
const D=JSON.parse(document.getElementById('scene').textContent);
document.querySelector('[data-count]').textContent=D.bats.length.toLocaleString('fr-FR');
const V3=THREE.Vector3,SKY=0xF2F2F1;

// ——— Ville : volumes gris clair, sans ombre portée, qui s'effacent dans le brouillard
function buildCity(){
  const c=D.cath,inCath=f=>{let x=0,z=0;for(let i=0;i<f.length;i+=2){x+=f[i];z+=f[i+1]}x/=f.length/2;z/=f.length/2;
    return x>c.x&&x<c.x+c.w*c.step&&z>c.z&&z<c.z+c.h*c.step};
  const rp=[],wp=[],wc=[];
  for(const[h,rel,flat]of D.bats){
    if(rel&&inCath(flat))continue;
    const pts=[];for(let i=0;i<flat.length;i+=2)pts.push(new THREE.Vector2(flat[i],flat[i+1]));
    for(const t of THREE.ShapeUtils.triangulateShape(pts,[])){let[a,b,q]=t.map(i=>pts[i]);
      if((b.y-a.y)*(q.x-a.x)-(b.x-a.x)*(q.y-a.y)<0)[b,q]=[q,b];for(const p of[a,b,q])rp.push(p.x,h,p.y)}
    for(let i=0;i<pts.length;i++){const p=pts[i],q=pts[(i+1)%pts.length];
      wp.push(p.x,0,p.y,q.x,0,q.y,q.x,h,q.y,p.x,0,p.y,q.x,h,q.y,p.x,h,p.y);
      for(const t of[0,0,1,0,1,1]){const k=t?1:.86;wc.push(k,k,k)}}
  }
  const g1=new THREE.BufferGeometry();g1.setAttribute('position',new THREE.Float32BufferAttribute(rp,3));g1.computeVertexNormals();
  const g2=new THREE.BufferGeometry();g2.setAttribute('position',new THREE.Float32BufferAttribute(wp,3));g2.setAttribute('color',new THREE.Float32BufferAttribute(wc,3));g2.computeVertexNormals();
  return[new THREE.Mesh(g1,new THREE.MeshStandardMaterial({color:0xE9E9E7,roughness:1,envMapIntensity:.4})),
         new THREE.Mesh(g2,new THREE.MeshStandardMaterial({color:0xDCDCDA,vertexColors:true,roughness:1,side:THREE.DoubleSide,envMapIntensity:.4}))];
}
// Cathédrale : relevé LiDAR HD, même matière que la ville, un ton plus chaud
function buildCathedral(){
  const c=D.cath,raw=atob(c.dm),hv=new Uint16Array(raw.length/2);
  for(let i=0;i<hv.length;i++)hv[i]=raw.charCodeAt(2*i)|raw.charCodeAt(2*i+1)<<8;
  const P=(i,j)=>new V3(c.x+(i+.5)*c.step,hv[j*c.w+i]/10,c.z+(j+.5)*c.step),pos=[],ab=new V3(),ac=new V3(),n=new V3();
  for(let j=0;j<c.h-1;j++)for(let i=0;i<c.w-1;i++){const q=[P(i,j),P(i+1,j),P(i+1,j+1),P(i,j+1)];
    if(q.every(p=>p.y<.5))continue;
    for(let[a,b,d]of[[q[0],q[3],q[2]],[q[0],q[2],q[1]]]){n.crossVectors(ab.subVectors(b,a),ac.subVectors(d,a));if(n.y<0)[b,d]=[d,b];for(const p of[a,b,d])pos.push(p.x,p.y,p.z)}}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.computeVertexNormals();
  return new THREE.Mesh(g,new THREE.MeshStandardMaterial({color:0xDCD6CA,roughness:1,side:THREE.DoubleSide}));
}
// Bordures de trottoir et lignes axiales : vraie géométrie, donc nettes à toute distance
function strip(pairs,w,y){const p=[];
  for(let i=0;i<pairs.length;i+=4){const[x1,z1,x2,z2]=pairs.slice(i,i+4),l=Math.hypot(x2-x1,z2-z1)||1,nx=-(z2-z1)/l*w/2,nz=(x2-x1)/l*w/2;
    p.push(x1+nx,y,z1+nz,x1-nx,y,z1-nz,x2+nx,y,z2+nz, x1-nx,y,z1-nz,x2-nx,y,z2-nz,x2+nx,y,z2+nz)}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));return g}
function buildLines(){
  const seg=[];for(const c of D.curbs)for(let i=0;i<c.length;i+=2){const j=(i+2)%c.length;seg.push(c[i],c[i+1],c[j],c[j+1])}
  const m=o=>new THREE.MeshBasicMaterial({color:0xA9A9A7,transparent:true,opacity:o,depthWrite:false,side:THREE.DoubleSide});
  return[new THREE.Mesh(strip(seg,.22,.03),m(.9)),new THREE.Mesh(strip(D.dash,.16,.03),m(.75))];
}
function buildTrees(){
  const t=D.trees,n=t.length/4,m=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,3),new THREE.MeshStandardMaterial({color:0xD5DBD2,roughness:1}),n),o=new THREE.Object3D();
  for(let i=0;i<n;i++){const[x,z,h,r]=t.slice(i*4,i*4+4);o.position.set(x,Math.max(r*.85,h-r*.85),z);o.scale.set(r*.8,r*.75,r*.8);o.updateMatrix();m.setMatrixAt(i,o.matrix)}
  return m;
}

// ——— Véhicules : modèle « Car Concept » (Eric Chadwick, Darmstadt Graphics Group, CC BY 4.0), allégé dans Blender
// Berline, SUV, utilitaire, camion : modélisés pour Zelo dans Blender (couleurs unies, ~1 000 faces chacun).
// Tous les modèles sont quantifiés et compressés (meshopt) : 375 Ko pour les six.
const MODELS={ego:'/*M_ego*/',sport:'/*M_sport*/',berline:'/*M_berline*/',suv:'/*M_suv*/',utilitaire:'/*M_utilitaire*/',camion:'/*M_camion*/'};
const gltf=new THREE.GLTFLoader().setMeshoptDecoder(THREE.MeshoptDecoder);
const loadGLB=s=>THREE.MeshoptDecoder.ready.then(()=>new Promise((ok,ko)=>gltf.parse(Uint8Array.from(atob(s),c=>c.charCodeAt(0)).buffer,'',g=>ok(g.scene),ko)));
const ROLE=n=>/Paint|^Body$/.test(n)?'body':/Glass|Mirror/.test(n)?'glass':/Rim/.test(n)?'rim':/Tire/.test(n)?'tyre':/Headlight|^Light$/.test(n)?'head':/Brakelight/.test(n)?'tail':/Signal/.test(n)?'signal':'trim';
const std=(color,roughness=.5,metalness=0,envMapIntensity=.55)=>new THREE.MeshStandardMaterial({color,roughness,metalness,envMapIntensity});
const EGO={body:new THREE.MeshPhysicalMaterial({color:0xF1F1EF,roughness:.22,clearcoat:1,clearcoatRoughness:.08}),
  glass:new THREE.MeshPhysicalMaterial({color:0x0D0E10,roughness:.04,clearcoat:1}),rim:std(0x2A2B2D,.35,.6),tyre:std(0x191919,.9),
  head:new THREE.MeshBasicMaterial({color:0xFFFFFF}),tail:new THREE.MeshBasicMaterial({color:0xE0241B}),signal:new THREE.MeshBasicMaterial({color:0xF0A020}),trim:std(0x151517,.45)};
const greyKit=body=>({body:std(body,.48),glass:std(0x8E8E8C,.3),rim:std(0x9C9C9A,.4),tyre:std(0x6C6C6A,.9),head:std(0xDADAD8),tail:std(0xAAAAA8),signal:std(0xAAAAA8),trim:std(0x9E9E9C,.6)});
const GREY=greyKit(0xFFFFFF);
function skin(root,kit){root.traverse(o=>{if(o.isMesh){o.material=kit[ROLE(o.material.name)];o.castShadow=true;o.receiveShadow=true}});return root}
// Voitures garées : une instance par pièce, quel que soit le nombre de voitures (quelques tirages en tout)
function parkedInstances(lite,list){
  const parts=[],m=new THREE.Matrix4(),q=new THREE.Quaternion(),sc=new V3(),up=new V3(0,1,0),c=new THREE.Color();lite.updateMatrixWorld(true);lite.traverse(o=>{if(o.isMesh)parts.push(o)});
  for(const part of parts){const role=ROLE(part.material.name),im=new THREE.InstancedMesh(part.geometry,GREY[role],list.length);
    list.forEach((v,i)=>{m.compose(v.p,q.setFromAxisAngle(up,v.yaw),sc.set(1,1,v.len)).multiply(part.matrixWorld);im.setMatrixAt(i,m);
      if(role==='body')im.setColorAt(i,c.setHex(v.body))});
    im.castShadow=im.receiveShadow=true;scene.add(im)}
}
function person(){const g=new THREE.Group(),m=new THREE.MeshStandardMaterial({color:0x8E8E8C,roughness:.7});
  const b=new THREE.Mesh(new THREE.CapsuleGeometry(.22,.95,6,12),m);b.position.y=.72;const h=new THREE.Mesh(new THREE.SphereGeometry(.15,16,12),m);h.position.y=1.52;
  g.add(b,h);g.traverse(o=>{if(o.isMesh)o.castShadow=true});return g}

// ——— Trajet : ruban bleu à chevrons qui défilent
function chevronTex(){const c=document.createElement('canvas');c.width=64;c.height=64;const x=c.getContext('2d');
  x.fillStyle='rgba(56,132,255,.42)';x.fillRect(0,0,64,64);x.strokeStyle='rgba(28,96,232,.85)';x.lineWidth=7;x.lineJoin='round';
  x.beginPath();x.moveTo(12,44);x.lineTo(32,24);x.lineTo(52,44);x.stroke();
  const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;return t}
function pathRibbon(curve,w,tex){const N=600,L=curve.getLength(),pos=[],uv=[],idx=[];
  for(let i=0;i<=N;i++){const t=i/N,p=curve.getPointAt(t),tg=curve.getTangentAt(t),nx=-tg.z,nz=tg.x;
    pos.push(p.x-nx*w/2,.06,p.z-nz*w/2,p.x+nx*w/2,.06,p.z+nz*w/2);uv.push(0,t*L/w,1,t*L/w);if(i<N){const a=i*2;idx.push(a,a+2,a+1,a+1,a+2,a+3)}}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(idx);
  const m=new THREE.Mesh(g,new THREE.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false,side:THREE.DoubleSide}));m.userData.N=N;m.renderOrder=2;return m}

// ——— Rendu
const host=document.getElementById('s'),canvas=host.querySelector('canvas');
const r=new THREE.WebGLRenderer({canvas,antialias:true});r.setPixelRatio(Math.min(devicePixelRatio,2));r.setSize(390,844,false);
r.shadowMap.enabled=true;r.shadowMap.type=THREE.PCFSoftShadowMap;
const scene=new THREE.Scene();scene.environment=new THREE.PMREMGenerator(r).fromScene(new THREE.RoomEnvironment(),.04).texture;scene.environmentIntensity=.55;scene.background=new THREE.Color(SKY);scene.fog=new THREE.Fog(SKY,90,420);
scene.add(new THREE.HemisphereLight(0xffffff,0xd0d0d0,.75));
const sun=new THREE.DirectionalLight(0xffffff,1.6);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);
Object.assign(sun.shadow.camera,{left:-45,right:45,top:45,bottom:-45,near:1,far:200});sun.shadow.radius=6;sun.shadow.bias=-.0004;
scene.add(sun,sun.target);
const cam=new THREE.PerspectiveCamera(46,390/844,.5,2500);

// Trajet : rue Libergier (tracé IGN), voie de droite
const center=[];for(let i=0;i<D.route.length;i+=2){const x=D.route[i],z=D.route[i+1];if(x>D.bounds[0]+40)center.push(new V3(x,0,z))}
const axis=new THREE.CatmullRomCurve3(center),AL=axis.getLength(),lane=[];
for(let s=0;s<=AL;s+=2){const t=s/AL,p=axis.getPointAt(t),tg=axis.getTangentAt(t);lane.push(p.clone().add(new V3(-tg.z,0,tg.x).multiplyScalar(1.3)))}
const curve=new THREE.CatmullRomCurve3(lane),len=curve.getLength();
const chev=chevronTex(),path=pathRibbon(curve,2.3,chev);scene.add(path);
const at=(c,u,off)=>{const p=c.getPointAt(u),t=c.getTangentAt(u);return{p:p.add(new V3(-t.z,0,t.x).multiplyScalar(off)),yaw:Math.atan2(t.x,t.z)}};

// Voitures garées des deux côtés : la caméra de Zelo repère la place libre
const parked=[],FREE=.74;let freeSpot=null;
{let k=0;for(let s=14;s<AL-10;s+=5.9,k++)for(const side of[1,-1]){const u=s/AL,{p,yaw}=at(axis,u,3.55*side);
  if(side>0&&Math.abs(u-FREE)<2.9/AL){freeSpot={p,yaw};continue}
  if(((k*7+(side>0?3:5))%5)<2)continue;
  const h=(k*13+(side>0?7:2))%20;
  parked.push({type:h<8?'berline':h<14?'suv':h<17?'utilitaire':'sport',p,yaw:yaw+(side>0?0:Math.PI),body:[0xB0B0AE,0xA6A6A4,0xBABAB8][k%3],len:1})}}
const slot=new THREE.Mesh(new THREE.PlaneGeometry(2.3,5.4),new THREE.MeshBasicMaterial({color:0x0B7A61,transparent:true,opacity:.18,depthWrite:false}));
slot.rotation.set(-Math.PI/2,0,freeSpot.yaw);slot.position.copy(freeSpot.p).setY(.05);scene.add(slot);
{const e=new THREE.EdgesGeometry(new THREE.PlaneGeometry(2.3,5.4)),l=new THREE.LineSegments(e,new THREE.LineBasicMaterial({color:0x0B7A61}));l.rotation.copy(slot.rotation);l.position.copy(slot.position).setY(.07);scene.add(l)}
const lead=new THREE.Group(),oncoming=new THREE.Group(),ego=new THREE.Group();scene.add(lead,oncoming,ego);
const walkers=[[-140,40],[-128,22],[-112,30],[-104,12],[-120,6]].map(([x,z],i)=>{const p=person();p.position.set(x,0,z);p.rotation.y=i;scene.add(p);return p});

// Dernier tronçon à pied, en pointillés
const dest=new V3(-122,1.5,34),walkFrom=curve.getPointAt(1);
{const dm=new THREE.MeshBasicMaterial({color:0x2F7BF5}),dg=new THREE.CircleGeometry(.45,16);
 for(let k=1;k<16;k++){const d=new THREE.Mesh(dg,dm);d.rotation.x=-Math.PI/2;d.position.lerpVectors(walkFrom,dest,k/16);d.position.y=.06;scene.add(d)}}

const img=new Image();img.src=GROUND;
const names=Object.keys(MODELS);
Promise.all([img.decode(),...names.map(n=>loadGLB(MODELS[n]))]).then(([,...ms])=>{const M=Object.fromEntries(names.map((n,i)=>[n,ms[i]]));
  const tex=new THREE.Texture(img);tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=r.capabilities.getMaxAnisotropy();tex.needsUpdate=true;
  const[W,N,E,S]=D.bounds,g=new THREE.Mesh(new THREE.PlaneGeometry(E-W,S-N),new THREE.MeshStandardMaterial({map:tex,roughness:1,envMapIntensity:.3}));
  g.rotation.x=-Math.PI/2;g.position.set((W+E)/2,0,(N+S)/2);g.receiveShadow=true;scene.add(g);
  scene.add(...buildCity(),buildCathedral(),...buildLines());
  ego.add(skin(M.ego,EGO));lead.add(skin(M.utilitaire,greyKit(0x8E8E8C)));oncoming.add(skin(M.camion,greyKit(0xB4B4B2)));
  for(const t of['berline','suv','utilitaire','sport'])parkedInstances(M[t],parked.filter(v=>v.type===t));start();
});

const ui={dist:host.querySelector('[data-dist]'),street:host.querySelector('[data-street]'),pin:host.querySelector('[data-pin]'),free:host.querySelector('[data-free]'),walk:host.querySelector('[data-walk]'),etam:host.querySelector('[data-etam]'),ico:host.querySelector('[data-ico]')};
let shot='drive',u=reduce?.6:0,last=0;
const shots={
  drive:()=>{const{p,yaw}=at(curve,Math.min(u,1),0),f=new V3(Math.sin(yaw),0,Math.cos(yaw)),rt=new V3(-f.z,0,f.x);
    return{pos:p.clone().addScaledVector(f,-14.5).addScaledVector(rt,.6).setY(7.8),look:p.clone().addScaledVector(f,19).setY(-3),fog:420,fov:46}},
  arrive:()=>({pos:new V3(-215,78,150),look:new V3(-58,22,-8),fog:1400,fov:58})
};
const cur={pos:new V3(),look:new V3(),fog:420};
function setShot(s){shot=s;document.querySelectorAll('[data-shot]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.shot===s));if(s==='drive'&&u>=1)u=0;if(s==='arrive')u=1}
document.querySelectorAll('[data-shot]').forEach(b=>b.addEventListener('click',()=>setShot(b.dataset.shot)));
function place(o,c,uu,off,flip){const{p,yaw}=at(c,Math.min(Math.max(uu,0),1),off);o.position.copy(p);o.rotation.y=yaw+(flip?Math.PI:0)}
function project(v,el,show){const q=v.clone().project(cam);el.style.left=((q.x+1)/2*390)+'px';el.style.top=((1-q.y)/2*844)+'px';el.style.opacity=show&&q.z<1?1:0}
function start(){const s=shots[shot]();cur.pos.copy(s.pos);cur.look.copy(s.look);cur.fog=s.fog;cam.fov=s.fov;cam.updateProjectionMatrix();requestAnimationFrame(frame)}
function frame(now){
  const dt=Math.min((now-(last||now))/1000,.05);last=now;
  if(!reduce&&shot==='drive'){u+=dt*8/len;if(u>=1){u=1;setShot('arrive')}}
  place(ego,curve,u,0);place(lead,curve,u+24/len,0);place(oncoming,curve,1-((u*len*1.4+60)%len)/len,-2.75,true);
  path.geometry.setDrawRange(Math.floor(Math.min(u,1)*path.userData.N)*6+12,1e9);chev.offset.y=-(now/1000)*1.4;
  const s=shots[shot](),k=reduce?1:1-Math.pow(.002,dt);cur.pos.lerp(s.pos,k);cur.look.lerp(s.look,k);cur.fog+=(s.fog-cur.fog)*k;cam.fov+=(s.fov-cam.fov)*k;cam.updateProjectionMatrix();
  scene.fog.far=cur.fog;scene.fog.near=cur.fog*.22;cam.position.copy(cur.pos);cam.lookAt(cur.look);
  sun.position.copy(ego.position).add(new V3(-35,80,40));sun.target.position.copy(ego.position);
  r.render(scene,cam);
  const left=Math.max(0,Math.round(len*(1-u)/10)*10),arrived=shot==='arrive';
  ui.dist.textContent=arrived?'Arrivé':left+' m';ui.street.textContent=arrived?'Parvis de la cathédrale':'Rue Libergier';
  ui.ico.innerHTML=arrived?'<path d="M5 12.5l4.5 4.5L19 7.5"/>':'<path d="M12 20V5M6 11l6-6 6 6"/>';
  ui.etam.textContent=arrived?'Garé rue Libergier':`${Math.max(1,Math.round(left/150))} min · ${left} m`;ui.walk.hidden=!arrived;
  project(dest,ui.pin,arrived);project(freeSpot.p.clone().setY(1.2),ui.free,!arrived&&u<FREE);
  requestAnimationFrame(frame);
}
