// Parcours Android : une seule scène 3D (Reims, données IGN) rendue dans plusieurs écrans.
// Un moteur WebGL hors écran dessine chaque vue puis la copie dans son canevas : un seul contexte pour dix écrans.

// ——— Icônes (24 × 24, trait), Material Symbols redessinés au trait pour rester légers
const I={
  camera:'<path d="M4 8h3l2-2h6l2 2h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  pin:'<path d="M12 21s-6-5.6-6-11a6 6 0 0112 0c0 5.4-6 11-6 11z"/><circle cx="12" cy="10" r="2.2"/>',
  bell:'<path d="M6 17V11a6 6 0 0112 0v6l1.5 2h-15z"/><path d="M10 21h4"/>',
  check:'<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  share:'<circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="M8.3 10.8l7.4-3.6M8.3 13.2l7.4 3.6"/>',
  voice:'<path d="M5 9v6h3l5 4V5L8 9z"/><path d="M16.5 8.5a5 5 0 010 7"/>',
  moon:'<path d="M19 14.5A7.5 7.5 0 019.5 5 7.5 7.5 0 1019 14.5z"/>',
  up:'<path d="M12 20V5M6 11l6-6 6 6"/>',
  left:'<path d="M19 20v-6a4 4 0 00-4-4H6M10 6L6 10l4 4"/>',
  brake:'<circle cx="12" cy="12" r="7.5"/><path d="M12 8v5M12 16v.5"/><path d="M3.5 7.5a10 10 0 000 9M20.5 7.5a10 10 0 010 9"/>',
  warn:'<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17v.5"/>',
  light:'<rect x="8" y="3" width="8" height="18" rx="3"/><circle cx="12" cy="7.5" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="12" cy="16.5" r="1.6" fill="currentColor"/>',
  cone:'<path d="M9.5 4h5l4 15h-13z"/><path d="M8 11h8M7 15h10M4 19h16"/>',
  p:'<path d="M9 18V6h4.5a3.5 3.5 0 010 7H9"/>',
  back:'<path d="M20 12H5M11 6l-6 6 6 6"/>',
  route:'<circle cx="6" cy="18" r="2"/><circle cx="18" cy="6" r="2"/><path d="M8 18h7a3 3 0 000-6H9a3 3 0 010-6h7"/>',
  nav:'<path d="M12 3l7 18-7-4-7 4z"/>',music:'<path d="M9 18V6l10-2v12"/><circle cx="7" cy="18" r="2"/><circle cx="17" cy="16" r="2"/>',
  grid:'<rect x="4" y="4" width="6" height="6" rx="1.5"/><rect x="14" y="4" width="6" height="6" rx="1.5"/><rect x="4" y="14" width="6" height="6" rx="1.5"/><rect x="14" y="14" width="6" height="6" rx="1.5"/>',
  search:'<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5"/>',mute:'<path d="M5 9v6h3l5 4V5L8 9z"/><path d="M16 9l5 6M21 9l-5 6"/>',close:'<path d="M6 6l12 12M18 6L6 18"/>',
  trash:'<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/>'
};
for(const el of document.querySelectorAll('[data-i]')){
  const[k,w]=el.dataset.i.split('-'),s=el.closest('.man,.aacard')?32:el.closest('.chip,.snack,.pin')?18:el.closest('.checks')?16:24;
  el.innerHTML=`<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="${w?'#fff':'currentColor'}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[k]}</svg>`}
for(const el of document.querySelectorAll('[data-sb]')){const c=el.dataset.sb==='light'?'#E2E2E9':'#191C20';
  el.innerHTML=`<svg width="16" height="16" viewBox="0 0 24 24" fill="${c}"><path d="M12 20l-9-11a14 14 0 0118 0z"/></svg><svg width="16" height="16" viewBox="0 0 24 24" fill="${c}"><path d="M3 21L21 3v18z"/></svg><svg width="22" height="14" viewBox="0 0 22 14"><rect x=".5" y="1" width="18" height="12" rx="3" fill="none" stroke="${c}"/><rect x="2.5" y="3" width="12" height="8" rx="1.5" fill="${c}"/><rect x="19.5" y="5" width="1.5" height="4" rx=".7" fill="${c}"/></svg>`}

// ——— Scène
const D=JSON.parse(document.getElementById('scene').textContent),V3=THREE.Vector3;
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
const MAT={roof:new THREE.MeshStandardMaterial({color:0xE9E9E7,roughness:1,envMapIntensity:.4}),
  wall:new THREE.MeshStandardMaterial({color:0xDCDCDA,vertexColors:true,roughness:1,side:THREE.DoubleSide,envMapIntensity:.4}),
  cath:new THREE.MeshStandardMaterial({color:0xDCD6CA,roughness:1,side:THREE.DoubleSide}),
  curb:new THREE.MeshBasicMaterial({color:0xA9A9A7,transparent:true,opacity:.9,depthWrite:false,side:THREE.DoubleSide}),
  dash:new THREE.MeshBasicMaterial({color:0xA9A9A7,transparent:true,opacity:.75,depthWrite:false,side:THREE.DoubleSide}),
  ground:new THREE.MeshStandardMaterial({roughness:1,envMapIntensity:.3})};
function buildCity(){
  const c=D.cath,inCath=f=>{let x=0,z=0;for(let i=0;i<f.length;i+=2){x+=f[i];z+=f[i+1]}x/=f.length/2;z/=f.length/2;return x>c.x&&x<c.x+c.w*c.step&&z>c.z&&z<c.z+c.h*c.step};
  const rp=[],wp=[],wc=[];
  for(const[h,rel,flat]of D.bats){if(rel&&inCath(flat))continue;
    const pts=[];for(let i=0;i<flat.length;i+=2)pts.push(new THREE.Vector2(flat[i],flat[i+1]));
    for(const t of THREE.ShapeUtils.triangulateShape(pts,[])){let[a,b,q]=t.map(i=>pts[i]);if((b.y-a.y)*(q.x-a.x)-(b.x-a.x)*(q.y-a.y)<0)[b,q]=[q,b];for(const p of[a,b,q])rp.push(p.x,h,p.y)}
    for(let i=0;i<pts.length;i++){const p=pts[i],q=pts[(i+1)%pts.length];wp.push(p.x,0,p.y,q.x,0,q.y,q.x,h,q.y,p.x,0,p.y,q.x,h,q.y,p.x,h,p.y);for(const t of[0,0,1,0,1,1]){const k=t?1:.86;wc.push(k,k,k)}}}
  const g1=new THREE.BufferGeometry();g1.setAttribute('position',new THREE.Float32BufferAttribute(rp,3));g1.computeVertexNormals();
  const g2=new THREE.BufferGeometry();g2.setAttribute('position',new THREE.Float32BufferAttribute(wp,3));g2.setAttribute('color',new THREE.Float32BufferAttribute(wc,3));g2.computeVertexNormals();
  return[new THREE.Mesh(g1,MAT.roof),new THREE.Mesh(g2,MAT.wall)];
}
function buildCathedral(){
  const c=D.cath,raw=atob(c.dm),hv=new Uint16Array(raw.length/2);for(let i=0;i<hv.length;i++)hv[i]=raw.charCodeAt(2*i)|raw.charCodeAt(2*i+1)<<8;
  const P=(i,j)=>new V3(c.x+(i+.5)*c.step,hv[j*c.w+i]/10,c.z+(j+.5)*c.step),pos=[],ab=new V3(),ac=new V3(),n=new V3();
  for(let j=0;j<c.h-1;j++)for(let i=0;i<c.w-1;i++){const q=[P(i,j),P(i+1,j),P(i+1,j+1),P(i,j+1)];if(q.every(p=>p.y<.5))continue;
    for(let[a,b,d]of[[q[0],q[3],q[2]],[q[0],q[2],q[1]]]){n.crossVectors(ab.subVectors(b,a),ac.subVectors(d,a));if(n.y<0)[b,d]=[d,b];for(const p of[a,b,d])pos.push(p.x,p.y,p.z)}}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.computeVertexNormals();return new THREE.Mesh(g,MAT.cath);
}
function strip(pairs,w,y){const p=[];for(let i=0;i<pairs.length;i+=4){const[x1,z1,x2,z2]=pairs.slice(i,i+4),l=Math.hypot(x2-x1,z2-z1)||1,nx=-(z2-z1)/l*w/2,nz=(x2-x1)/l*w/2;
  p.push(x1+nx,y,z1+nz,x1-nx,y,z1-nz,x2+nx,y,z2+nz,x1-nx,y,z1-nz,x2-nx,y,z2-nz,x2+nx,y,z2+nz)}const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));return g}
function buildLines(){const seg=[];for(const c of D.curbs)for(let i=0;i<c.length;i+=2){const j=(i+2)%c.length;seg.push(c[i],c[i+1],c[j],c[j+1])}
  return[new THREE.Mesh(strip(seg,.22,.03),MAT.curb),new THREE.Mesh(strip(D.dash,.16,.03),MAT.dash)]}

// Véhicules : modèles compressés (meshopt), une matière unie par rôle
const MODELS={ego:'/*M_ego*/',sport:'/*M_sport*/',berline:'/*M_berline*/',suv:'/*M_suv*/',utilitaire:'/*M_utilitaire*/',camion:'/*M_camion*/'};
const gltf=new THREE.GLTFLoader().setMeshoptDecoder(THREE.MeshoptDecoder);
const loadGLB=s=>THREE.MeshoptDecoder.ready.then(()=>new Promise((ok,ko)=>gltf.parse(Uint8Array.from(atob(s),c=>c.charCodeAt(0)).buffer,'',g=>ok(g.scene),ko)));
const ROLE=n=>/Paint|^Body$/.test(n)?'body':/Glass|Mirror/.test(n)?'glass':/Rim/.test(n)?'rim':/Tire/.test(n)?'tyre':/Headlight|^Light$/.test(n)?'head':/Brakelight/.test(n)?'tail':/Signal/.test(n)?'signal':'trim';
const std=(color,roughness=.5,metalness=0)=>new THREE.MeshStandardMaterial({color,roughness,metalness,envMapIntensity:.55});
const EGO={body:new THREE.MeshPhysicalMaterial({color:0xF1F1EF,roughness:.22,clearcoat:1,clearcoatRoughness:.08}),glass:new THREE.MeshPhysicalMaterial({color:0x0D0E10,roughness:.04,clearcoat:1}),
  rim:std(0x2A2B2D,.35,.6),tyre:std(0x191919,.9),head:new THREE.MeshBasicMaterial({color:0xFFFFFF}),tail:new THREE.MeshBasicMaterial({color:0xE0241B}),signal:new THREE.MeshBasicMaterial({color:0xF0A020}),trim:std(0x151517,.45)};
const greyKit=body=>({body:std(body,.48),glass:std(0x8E8E8C,.3),rim:std(0x9C9C9A,.4),tyre:std(0x6C6C6A,.9),head:std(0xDADAD8),tail:std(0xAAAAA8),signal:std(0xAAAAA8),trim:std(0x9E9E9C,.6)});
const GREY=greyKit(0xFFFFFF),LEAD=greyKit(0x8E8E8C),ONC=greyKit(0xB4B4B2);
const skin=(root,kit)=>{root.traverse(o=>{if(o.isMesh){o.material=kit[ROLE(o.material.name)];o.castShadow=true;o.receiveShadow=true}});return root};

const r=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});r.shadowMap.enabled=true;r.shadowMap.type=THREE.PCFSoftShadowMap;
const scene=new THREE.Scene();scene.environment=new THREE.PMREMGenerator(r).fromScene(new THREE.RoomEnvironment(),.04).texture;scene.fog=new THREE.Fog(0,90,420);scene.background=new THREE.Color();
const hemi=new THREE.HemisphereLight(0xffffff,0xd0d0d0,.75);scene.add(hemi);
const sun=new THREE.DirectionalLight(0xffffff,1.6);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);
Object.assign(sun.shadow.camera,{left:-45,right:45,top:45,bottom:-45,near:1,far:200});sun.shadow.radius=6;sun.shadow.bias=-.0004;scene.add(sun,sun.target);
const cam=new THREE.PerspectiveCamera(46,1,.5,2500);

// Trajet : rue Libergier (tracé IGN), voie de droite, ruban à chevrons
const center=[];for(let i=0;i<D.route.length;i+=2){const x=D.route[i],z=D.route[i+1];if(x>D.bounds[0]+40)center.push(new V3(x,0,z))}
const axis=new THREE.CatmullRomCurve3(center),AL=axis.getLength(),lane=[];
for(let s=0;s<=AL;s+=2){const t=s/AL,p=axis.getPointAt(t),tg=axis.getTangentAt(t);lane.push(p.clone().add(new V3(-tg.z,0,tg.x).multiplyScalar(1.3)))}
const curve=new THREE.CatmullRomCurve3(lane),len=curve.getLength();
const at=(c,u,off)=>{const p=c.getPointAt(Math.min(Math.max(u,0),1)),t=c.getTangentAt(Math.min(Math.max(u,0),1));return{p:p.add(new V3(-t.z,0,t.x).multiplyScalar(off)),yaw:Math.atan2(t.x,t.z)}};
const chev=(()=>{const c=document.createElement('canvas');c.width=c.height=64;const x=c.getContext('2d');x.fillStyle='rgba(56,132,255,.42)';x.fillRect(0,0,64,64);
  x.strokeStyle='rgba(28,96,232,.85)';x.lineWidth=7;x.lineJoin='round';x.beginPath();x.moveTo(12,44);x.lineTo(32,24);x.lineTo(52,44);x.stroke();
  const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;return t})();
const path=(()=>{const N=600,w=2.3,pos=[],uv=[],idx=[];for(let i=0;i<=N;i++){const t=i/N,p=curve.getPointAt(t),tg=curve.getTangentAt(t),nx=-tg.z,nz=tg.x;
  pos.push(p.x-nx*w/2,.06,p.z-nz*w/2,p.x+nx*w/2,.06,p.z+nz*w/2);uv.push(0,t*len/w,1,t*len/w);if(i<N){const a=i*2;idx.push(a,a+2,a+1,a+1,a+2,a+3)}}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(idx);
  const m=new THREE.Mesh(g,new THREE.MeshBasicMaterial({map:chev,transparent:true,depthWrite:false,side:THREE.DoubleSide}));m.userData.N=N;m.renderOrder=2;scene.add(m);return m})();

// Décor des scénarios : feu tricolore, travaux, place libre
const U_FEU=.42,U_TRAVAUX=.26,FREE=.74;
const lamp=c=>new THREE.MeshBasicMaterial({color:c});
const FEU={rouge:lamp(0x3a1210),orange:lamp(0x3a2a0c),vert:lamp(0x0e3a1c)};
{const g=new THREE.Group(),{p,yaw}=at(axis,U_FEU,4.6),dark=std(0x3A3A3C,.6);
  const pole=new THREE.Mesh(new THREE.CylinderGeometry(.07,.07,3.4,12),dark);pole.position.y=1.7;g.add(pole);
  const box=new THREE.Mesh(new THREE.BoxGeometry(.36,1.02,.28),dark);box.position.set(0,3.5,0);g.add(box);
  [['rouge',3.82],['orange',3.5],['vert',3.18]].forEach(([k,y])=>{const s=new THREE.Mesh(new THREE.SphereGeometry(.11,16,12),FEU[k]);s.position.set(0,y,-.15);g.add(s)});
  g.position.copy(p);g.rotation.y=yaw;g.traverse(o=>{if(o.isMesh)o.castShadow=true});scene.add(g)}
const cones=new THREE.Group();
{const orange=std(0xF07C1A,.6),white=std(0xF4F4F2,.5),cone=new THREE.ConeGeometry(.22,.72,20),band=new THREE.CylinderGeometry(.135,.165,.12,20);
  for(let k=0;k<7;k++){const{p}=at(axis,U_TRAVAUX+k*3/AL,3.3-k*.17),c=new THREE.Mesh(cone,orange),b=new THREE.Mesh(band,white);
    c.position.copy(p).setY(.36);b.position.copy(p).setY(.42);cones.add(c,b)}
  const{p,yaw}=at(axis,U_TRAVAUX+23/AL,2.6),bar=new THREE.Mesh(new THREE.BoxGeometry(1.8,.5,.1),orange);bar.position.copy(p).setY(.7);bar.rotation.y=yaw+Math.PI/2.3;cones.add(bar);
  cones.traverse(o=>{if(o.isMesh)o.castShadow=true});scene.add(cones)}
const conesAt=at(axis,U_TRAVAUX+9/AL,2.8).p.setY(1.4);
const parked=[];let freeSpot=null;
{let k=0;for(let s=14;s<AL-10;s+=5.9,k++)for(const side of[1,-1]){const u=s/AL,{p,yaw}=at(axis,u,3.55*side);
  if(side>0&&Math.abs(u-FREE)<2.9/AL){freeSpot={p,yaw};continue}
  if(side>0&&u>U_TRAVAUX-6/AL&&u<U_TRAVAUX+28/AL)continue;                      // le chantier occupe le stationnement
  if(side>0&&Math.abs(u-U_FEU)<8/AL)continue;
  if(((k*7+(side>0?3:5))%5)<2)continue;const h=(k*13+(side>0?7:2))%20;
  parked.push({type:h<8?'berline':h<14?'suv':h<17?'utilitaire':'sport',p,yaw:yaw+(side>0?0:Math.PI),body:[0xB0B0AE,0xA6A6A4,0xBABAB8][k%3]})}}
{const m=new THREE.Mesh(new THREE.PlaneGeometry(2.3,5.4),new THREE.MeshBasicMaterial({color:0x0B7A61,transparent:true,opacity:.18,depthWrite:false}));
  m.rotation.set(-Math.PI/2,0,freeSpot.yaw);m.position.copy(freeSpot.p).setY(.05);scene.add(m);
  const l=new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(2.3,5.4)),new THREE.LineBasicMaterial({color:0x0B7A61}));l.rotation.copy(m.rotation);l.position.copy(m.position).setY(.07);scene.add(l)}
function parkedInstances(lite,list){const parts=[],m=new THREE.Matrix4(),q=new THREE.Quaternion(),sc=new V3(1,1,1),up=new V3(0,1,0),c=new THREE.Color();
  lite.updateMatrixWorld(true);lite.traverse(o=>{if(o.isMesh)parts.push(o)});
  for(const part of parts){const role=ROLE(part.material.name),im=new THREE.InstancedMesh(part.geometry,GREY[role],list.length);
    list.forEach((v,i)=>{m.compose(v.p,q.setFromAxisAngle(up,v.yaw),sc).multiply(part.matrixWorld);im.setMatrixAt(i,m);if(role==='body')im.setColorAt(i,c.setHex(v.body))});
    im.castShadow=im.receiveShadow=true;scene.add(im)}}
const lead=new THREE.Group(),oncoming=new THREE.Group(),ego=new THREE.Group();scene.add(lead,oncoming,ego);

// ——— Jour et nuit : on change les teintes, pas la scène
const THEMES={
  jour:{sky:0xF2F2F1,hemi:[0xffffff,0xd0d0d0,.75],sun:1.6,env:.55,ground:0xffffff,roof:0xE9E9E7,wall:0xDCDCDA,cath:0xDCD6CA,line:0xA9A9A7,
    grey:0xffffff,glass:0x8E8E8C,tail:[0xAAAAA8,0],head:[0xDADAD8,0],lead:0x8E8E8C,onc:0xB4B4B2,fog:[90,420]},
  nuit:{sky:0x101113,hemi:[0x8A96B4,0x101012,.42],sun:.32,env:.16,ground:0x34373D,roof:0x1E2024,wall:0x1A1B1F,cath:0x2A2B30,line:0x60656E,
    grey:0x5A5E64,glass:0x26282C,tail:[0x5A1512,1.6],head:[0x55554F,.9],lead:0x4A4D52,onc:0x55595F,fog:[60,300]}};
function theme(t){const T=THEMES[t];scene.background.setHex(T.sky);scene.fog.color.setHex(T.sky);[scene.fog.near,scene.fog.far]=T.fog;
  hemi.color.setHex(T.hemi[0]);hemi.groundColor.setHex(T.hemi[1]);hemi.intensity=T.hemi[2];sun.intensity=T.sun;scene.environmentIntensity=T.env;
  MAT.ground.color.setHex(T.ground);MAT.roof.color.setHex(T.roof);MAT.wall.color.setHex(T.wall);MAT.cath.color.setHex(T.cath);MAT.curb.color.setHex(T.line);MAT.dash.color.setHex(T.line);
  for(const k of[GREY,LEAD,ONC]){k.glass.color.setHex(T.glass);k.tail.color.setHex(T.tail[0]);k.tail.emissive.setHex(t==='nuit'?0xE0302A:0);k.tail.emissiveIntensity=T.tail[1];
    k.head.color.setHex(T.head[0]);k.head.emissive.setHex(t==='nuit'?0xFFF2CC:0);k.head.emissiveIntensity=T.head[1]}
  GREY.body.color.setHex(T.grey);LEAD.body.color.setHex(T.lead);ONC.body.color.setHex(T.onc)}

// ——— Les écrans : position de la voiture, distance de la voiture devant, état du décor
const VIEWS={
  jour:{u:.6},nuit:{u:.6,t:'nuit'},
  frein:{u:.6,lead:9,leadRouge:true},danger:{u:.62},vitesse:{u:.645},
  feu:{u:U_FEU-13/len,lead:15,feu:'vert'},
  detect:{u:U_TRAVAUX-26/len},autre:{u:U_TRAVAUX-52/len},confirme:{u:U_TRAVAUX-22/len},
  auto:{u:.6,large:true}};
const canv={};for(const c of document.querySelectorAll('canvas[data-view]'))canv[c.dataset.view]=c;
const pins={};for(const p of document.querySelectorAll('[data-pin]')){const[v,k]=p.dataset.pin.split(':');(pins[v]||(pins[v]=[])).push([k,p])}
const DPR=Math.min(devicePixelRatio||1,2)*.8;
function render(name,uOff=0,time=0){
  const V=VIEWS[name],c=canv[name];if(!c)return;const w=V.large?1164:400,h=V.large?460:903;
  theme(V.t||'jour');
  for(const[k,m]of Object.entries(FEU))m.color.setHex(V.feu===k?{rouge:0xFF3B30,orange:0xFFB020,vert:0x2BD46A}[k]:{rouge:0x3a1210,orange:0x3a2a0c,vert:0x0e3a1c}[k]);
  if(V.leadRouge){LEAD.body.color.setHex(0xE5534B);LEAD.body.emissive.setHex(0x5A0E0A)}else LEAD.body.emissive.setHex(0);
  const u=V.u+uOff,place=(o,uu,off,flip)=>{const{p,yaw}=at(curve,uu,off);o.position.copy(p);o.rotation.y=yaw+(flip?Math.PI:0)};
  place(ego,u,0);place(lead,u+(V.lead||24)/len,0);place(oncoming,1-((u*len*1.4+60)%len)/len,-2.75,true);
  path.geometry.setDrawRange(Math.floor(Math.min(u,1)*path.userData.N)*6+12,1e9);chev.offset.y=-time*1.4;
  const{p,yaw}=at(curve,u,0),f=new V3(Math.sin(yaw),0,Math.cos(yaw)),rt=new V3(-f.z,0,f.x);
  if(V.large){cam.position.copy(p).addScaledVector(f,-12).addScaledVector(rt,.4).setY(5.2);cam.fov=38;cam.lookAt(p.clone().addScaledVector(f,26).setY(-.5))}
  else{cam.position.copy(p).addScaledVector(f,-14.5).addScaledVector(rt,.6).setY(7.8);cam.fov=46;cam.lookAt(p.clone().addScaledVector(f,19).setY(-3))}
  cam.aspect=w/h;cam.updateProjectionMatrix();sun.position.copy(p).add(new V3(-35,80,40));sun.target.position.copy(p);
  if(r.getSize(new THREE.Vector2()).x!==w)r.setSize(w,h,false);r.setPixelRatio(DPR);r.setSize(w,h,false);
  r.render(scene,cam);
  if(c.width!==Math.round(w*DPR)){c.width=Math.round(w*DPR);c.height=Math.round(h*DPR)}
  c.getContext('2d').drawImage(r.domElement,0,0,c.width,c.height);
  for(const[k,el]of pins[name]||[]){const v=(k==='free'?freeSpot.p.clone().setY(1.2):conesAt.clone()).project(cam);
    el.style.left=((v.x+1)/2*100)+'%';el.style.top=((1-v.y)/2*100)+'%';el.style.visibility=v.z<1&&Math.abs(v.x)<.85&&v.y<.75&&v.y>-.55?'visible':'hidden'}
}

const img=new Image();img.src='/*GROUND*/';const names=Object.keys(MODELS);
Promise.all([img.decode(),...names.map(n=>loadGLB(MODELS[n]))]).then(([,...ms])=>{const M=Object.fromEntries(names.map((n,i)=>[n,ms[i]]));
  const tex=new THREE.Texture(img);tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=r.capabilities.getMaxAnisotropy();tex.needsUpdate=true;MAT.ground.map=tex;
  const[W,N,E,S]=D.bounds,g=new THREE.Mesh(new THREE.PlaneGeometry(E-W,S-N),MAT.ground);g.rotation.x=-Math.PI/2;g.position.set((W+E)/2,0,(N+S)/2);g.receiveShadow=true;scene.add(g);
  scene.add(...buildCity(),buildCathedral(),...buildLines());
  ego.add(skin(M.ego,EGO));lead.add(skin(M.utilitaire,LEAD));oncoming.add(skin(M.camion,ONC));
  for(const t of['berline','suv','utilitaire','sport'])parkedInstances(M[t],parked.filter(v=>v.type===t));
  for(const n of Object.keys(VIEWS))render(n);
  if(reduce)return;
  // Seuls les deux écrans « en roulant » s'animent : la voiture avance, le reste reste figé pour la lecture
  let t0=0;const tick=now=>{t0=t0||now;const s=(now-t0)/1000,d=(s*8%120)/len;render('jour',d-.03,s);render('nuit',d-.03,s);requestAnimationFrame(tick)};
  requestAnimationFrame(tick);
});
