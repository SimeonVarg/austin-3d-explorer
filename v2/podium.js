import {scaled,table} from './fastnum.js';
import {readFleet,bodyMaterial} from './vehicles.js';
import {streetMirror} from './street-mirror.js';
// Callaway House and Ion, in each deck's measured basis. Only the nearer site
// reflects when its pool is in view. No recursive city or sun shadow passes.
let pending;
async function data(name){
  const r=await fetch(new URL('./north/'+name+'.bin.gz',import.meta.url));
  if(!r.ok)throw Error(name+' response '+r.status);
  const b=await r.arrayBuffer();
  return new Uint8Array(b,0,1)[0]===31?
    new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer():b;
}
const masonry=`
varying vec3 terrace;
float vein(vec2 p){
  vec2 cell=fract(p)-.5;
  vec2 width=max(fwidth(p),vec2(.0001));
  vec2 m=1.-smoothstep(vec2(.004),vec2(.011)+width*.55,.5-abs(cell));
  return max(m.x,m.y)*(1.-smoothstep(.15,.48,max(width.x,width.y)));
}
float lab(vec2 u){vec3 a=fract(u.xyx*vec3(.1031,.103,.0973));a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
`;
function terrace(T,b,k){
 const [code,n,f,key]=new Uint32Array(b,0,4);
 if(code!==0x4445434b||k!==(key&3)||n<300||!f||b.byteLength!==16+12*n+12*f)throw Error('Deck layout');
 const positions=scaled(new Int16Array(b,16,3*n),.002);
 const normal=new Int8Array(b,16+n*6,n*3);
 const col=table(new Uint8Array(b,16+n*9,n*3),x=>Math.pow(x/255,2.2)*.344);
 const index=new Uint32Array(b,16+12*n,f*3);
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.BufferAttribute(positions,3));
 g.setAttribute('normal',new T.BufferAttribute(normal,3,true));
 g.setAttribute('color',new T.BufferAttribute(col,3));
 g.setIndex(new T.BufferAttribute(index,1));
 const material=new T.MeshStandardMaterial({roughness:.73,metalness:.03,vertexColors:true,side:T.DoubleSide});
 material.name='Rooftop limestone';
 material.onBeforeCompile=s=>{
  s.vertexShader='varying vec3 terrace;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n terrace=position;');
  s.fragmentShader=masonry+s.fragmentShader.replace('#include <color_fragment>',`
    #include <color_fragment>
    vec2 deck=terrace.xz;
    vec2 blocks=deck/vec2(.902,.607);
    blocks.x+=.5*mod(floor(blocks.y),2.);
    float tile=vein(blocks);
    float grain=(lab(floor(deck*196.))-.5)*(1.-smoothstep(.01,.11,length(fwidth(deck))));
    if(abs(terrace.y+.008)<.0015){
      diffuseColor.rgb*=1.+.087*(lab(floor(blocks))-.5)-.15*tile+.079*grain;
    }else if(abs(terrace.y-.046)<.003){
      diffuseColor.rgb*=.97+.11*grain+.132*lab(floor(deck*vec2(89.,2.)));
    }
  `);
 };
 material.customProgramCacheKey=()=> 'deck-tile-2';
 let skin=material;
 const split=key>>>2;
 if(split){
   if(split>=f)throw Error('Panel grouping');
   g.addGroup(0,split*3,0);g.addGroup(split*3,(f-split)*3,1);
   const glass=k===3?screenMaterial(T):new T.MeshStandardMaterial({roughness:.145,metalness:.32,vertexColors:true,side:T.DoubleSide});
   if(k!==3)glass.name='Ion window glass';
   if(k!==3&&new URLSearchParams(location.search).get('mirrorcity')==='2')streetMirror(glass);
   skin=[material,glass];
 }
 const mesh=new T.Mesh(g,skin);
 mesh.name=k===2?'Ion · San Antonio Street':k?'Ion · lap pool':'Callaway · terrace';
 mesh.castShadow=mesh.receiveShadow=true;mesh.renderOrder=1.19;
 return mesh;
}
function wall(T,b){
 const [count]=new Uint32Array(b,0,1);
 if(b.byteLength!==4+count*21)throw Error('Reflector layout');
 const g=new T.BufferGeometry();
 const p=scaled(new Int16Array(b,4,count*9),.004);
 const rgb=new Uint8Array(b,4+count*18,count*3);
 const c=Float32Array.from(p,(_,i)=>.9*Math.pow(rgb[3*Math.floor(i/9)+i%3]/255,2.2));
 g.setAttribute('position',new T.BufferAttribute(p,3));g.setAttribute('color',new T.BufferAttribute(c,3));
 return g;
}
function surface(T,site,props,walls,k){
 const g=new T.BufferGeometry(),xyz=[],uv=[];
 let x0=k?5.558:10.54,x1=k?9.583:21.56,z0=k?-9.11:.38,z1=k?3.44:5.98;
 const rect=(a,b,c,d)=>{for(const [u,v] of [[0,0],[0,1],[1,1],[1,1],[1,0],[0,0]]){xyz.push(a+u*(c-a),.007,b+v*(d-b));uv.push(u,v)}};
 rect(x0,z0,x1,z1);if(!k)rect(7.47,1.75,9.92,4.45);
 g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 const cam=new T.PerspectiveCamera(),scene=new T.Scene(),plain=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
 plain.onBeforeCompile=s=>{
   s.vertexShader='varying float elev;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n elev=position.y;');
   s.fragmentShader='varying float elev;\n'+s.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\n if(elev<.011)discard;');
 };
 scene.background=new T.Color(.338,.492,.695);
 scene.add(new T.Mesh(props.geometry,plain),new T.Mesh(walls,plain));
 const tc=new T.Matrix4(),enabled={value:0},mirror={value:null},clock={value:0};
 const mat=new T.MeshStandardMaterial({color:new T.Color(.018,.067,.071),metalness:.06,roughness:.204});
 mat.onBeforeCompile=s=>{
  Object.assign(s.uniforms,{uCourt:mirror,uMtx:{value:tc},uNear:enabled,uRipple:clock});
  s.vertexShader='varying vec3 deckPoint;varying vec2 poolEdge;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n deckPoint=position;poolEdge=uv;');
  s.fragmentShader=`
   varying vec3 deckPoint;varying vec2 poolEdge;
   uniform sampler2D uCourt;
   uniform mat4 uMtx;
   uniform float uNear,uRipple;
  `+s.fragmentShader.replace('#include <color_fragment>',`
    #include <color_fragment>
    vec2 q=deckPoint.xz;
    float t=uRipple;
    vec2 edge=min(poolEdge,1.-poolEdge);
    float rim=smoothstep(0.,.075,min(edge.x,edge.y));
    vec2 flow=vec2(sin(dot(q,vec2(6.3,10.4))+t)+.6*cos(14.2*q.y-4.25*q.x+t*1.3),
      sin(q.y*15.91+q.x*5.8+t*.86)+.56*sin(11.*q.x-q.y*9.87-t*1.36));
    flow+=.325*sin(q.yx*23.+q*17.+flow.yx*1.26-t);
    vec2 p=q+.024*flow;
    vec2 band=fract(p*4.8);
    vec2 seam=abs(band-.5);
    float depth=mix(.66,1.,rim);
    float glint=pow(clamp(.5+.25*(flow.x+flow.y),0.,1.),6.);
    diffuseColor.rgb*=depth*(1.-.066*smoothstep(.465,.5,max(seam.x,seam.y))+.37*glint);
  `).replace('#include <opaque_fragment>',`
    vec3 sight=normalize(vViewPosition);
    float cosine=clamp(dot(normal,sight),.0,1.);
    float fresnel=.108+.875*pow(1.-cosine,2.67);
    vec4 clip=uMtx*vec4(deckPoint,1.);
    vec2 st=.5+.5*clip.xy/max(.001,clip.w);
    vec3 sky=vec3(.43,.64,.85);
    vec3 bounce=mix(sky,texture2D(uCourt,clamp(st+flow*vec2(.0024,.0046),.002,.998)).rgb,uNear);
    outgoingLight=mix(outgoingLight,bounce*.545*v2NightRadiance,fresnel)+vec3(.001,.013,.015)*v2NightRadiance;
    #include <opaque_fragment>
  `);
 };
 mat.customProgramCacheKey=()=> 'terrace-water-1';
 const pool=new T.Mesh(g,mat);pool.renderOrder=1.22;pool.name='Courtyard water';pool.receiveShadow=true;
 const center=new T.Vector3((x0+x1)/2,.007,(z0+z1)/2);
 let rt;
 const inv=new T.Matrix4(),pos=new T.Vector3(),dir=new T.Vector3();
 pool.onBeforeRender=(r,sc,c)=>{
   enabled.value=0;
   if(!c.isPerspectiveCamera||!c.layers.isEnabled(0))return;
   inv.copy(site.matrixWorld).invert();
   pos.setFromMatrixPosition(c.matrixWorld).applyMatrix4(inv);
   const d=pos.distanceTo(center);
   if(d>58||pos.y<=.021)return;
   const w=matchMedia('(max-width: 760px)').matches?384:768;
   if(!rt){rt=new T.WebGLRenderTarget(w,w/2);mirror.value=rt.texture}
   dir.set(0,0,-1).transformDirection(c.matrixWorld).transformDirection(inv);
   cam.position.copy(pos);cam.position.y=.014-pos.y;
   dir.y*=-1;
   cam.up.set(0,1,0).transformDirection(c.matrixWorld).transformDirection(inv);cam.up.y*=-1;
   cam.lookAt(dir.add(cam.position));
   cam.fov=c.fov;cam.aspect=c.aspect;cam.near=.026;cam.far=140;cam.zoom=c.zoom;
   cam.updateProjectionMatrix();cam.updateMatrixWorld();
   const old=r.getRenderTarget(),level=r.getActiveMipmapLevel(),face=r.getActiveCubeFace(),auto=r.shadowMap.autoUpdate;
   try{
    r.shadowMap.autoUpdate=false;r.setRenderTarget(rt);r.render(scene,cam);
    tc.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse);
    enabled.value=Math.min(1,(58-d)/16);
    clock.value=(performance.now()%3600000)*.00062;
   }finally{r.setRenderTarget(old,face,level);r.shadowMap.autoUpdate=auto}
 };
 mat.addEventListener('dispose',()=>{rt?.dispose();plain.dispose();walls.dispose()});
 site.add(pool);
}
export async function rooftops(T,obj){
 try{
  if(!pending)pending=Promise.all(['garden0','garden1','court0','court1','garden2','garden3'].map(data));
  const items=await pending,group=new T.Group();
  for(const k of [0,1]){
   {const w=globalThis.__rest?.();if(w)await w}
   const site=new T.Group();
   site.position.set(...(k?[-374.64,9.394,217.881]:[-390.021,16.964,115.615]));
   site.rotation.y=k?-.08775:-.09756;
   const mesh=terrace(T,items[k],k);
   site.add(mesh);
   if(k){
    site.add(terrace(T,items[4],2));
    {const w=globalThis.__rest?.();if(w)await w}
    const parking=terrace(T,items[5],3);
    parking.name='Ion parking decks';{const w=globalThis.__rest?.();if(w)await w}
    if(cutGarage(T,obj)){
     site.add(parking);
     try{await carpark(T,site)}catch(e){console.warn('Ion cars',e.message)}
    }else{parking.geometry.dispose();parking.material.forEach(m=>m.dispose())}
   }
   {const w=globalThis.__rest?.();if(w)await w}
   surface(T,site,mesh,wall(T,items[k+2]),k);
   group.add(site);
  }
  return group;
 }catch(e){pending=null;console.warn('Podium',e.message);return null}
}

// The photographic view out from the pool has a cable rail here. The
// original single wall is precisely two triangles on the north roof edge.
// Match all four surveyed corners in world space before removing either.
export function openEdge(T,obj){
 const points=[[-5.03,0,-6.21],[-5.03,2.65,-6.21],[30,0,-6.68],[30,2.65,-6.68]].map(([x,y,z])=>
   new T.Vector3(x,y,z).applyAxisAngle(new T.Vector3(0,1,0),-.09756).add(new T.Vector3(-390.021,16.8,115.615)));
 const v=new T.Vector3(),skip=[],corners=new Set();
 obj.updateMatrixWorld(true);
 obj.traverse(o=>{
   if(!o.isMesh||!o.geometry.index||!o.geometry.attributes._building)return;
   const g=o.geometry,ix=g.index,p=g.attributes.position;
   const ids=new Map();
   for(let i=0;i<p.count;i++){
     v.fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld);
     if(Math.abs(v.y-18.1)>1.42||Math.abs(v.z-110)>5)continue;
     const j=points.findIndex(a=>a.distanceToSquared(v)<.0016);
     if(j>=0)ids.set(i,j);
   }
   if(ids.size<3)return;
   for(let j=0;j<ix.count;j+=3){
     const a=ids.get(ix.getX(j)),b=ids.get(ix.getX(j+1)),c=ids.get(ix.getX(j+2));
     if(a==null||b==null||c==null)continue;
     corners.add(a);corners.add(b);corners.add(c);skip.push([g,j]);
   }
 });
 if(skip.length===2&&corners.size===4&&skip[0][0]===skip[1][0]){
   const [[g,j],[,k]]=skip,ix=g.index,keep=[];
   if(g.groups.length)return;
   for(let i=0;i<ix.count;i+=3)if(i!==j&&i!==k)keep.push(ix.getX(i),ix.getX(i+1),ix.getX(i+2));
   g.setIndex(keep);
 }
}

// Select only the two shell faces measured on the b64 tile. Refuse the
// substitution if a future file changes the number of target triangles.
function cutGarage(T,obj){
 const v=new T.Vector3(),jobs=[];
 let total=0;
 obj.updateMatrixWorld(true);
 obj.traverse(o=>{
  if(!o.isMesh||!o.geometry.index||!o.geometry.attributes._building)return;
  const g=o.geometry,ix=g.index,p=g.attributes.position;
  if(g.groups.length)return;
  const wall=new Uint8Array(p.count),height=new Float32Array(p.count);
  for(let i=0;i<p.count;i++){
   v.fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld);
   if(v.y<=3.15||v.y>=11.08)continue;
   const a=v.x+374.64,b=v.z-217.881,x=a*.99615244+b*.08763744,z=b*.99615244-a*.08763744;
   if(x<=-24.57||z<=-54.27||x>=12.05||z>=7.27)continue;
   height[i]=v.y;
   if(Math.abs(x-11.71-.00755*(z-7))<.24)wall[i]|=1;
   if(Math.abs(z-7)<.24)wall[i]|=2;
  }
  const drop=new Set();
  for(let i=0;i<ix.count;i+=3){
    const a=ix.getX(i),b=ix.getX(i+1),c=ix.getX(i+2);
    if((wall[a]&wall[b]&wall[c]) && Math.max(height[a],height[b],height[c])-Math.min(height[a],height[b],height[c])>.12)drop.add(i);
  }
  if(drop.size){jobs.push({g,drop});total+=drop.size}
 });
 if(total!==282){console.warn('Garage face layout',total);return false}
 for(const {g,drop} of jobs){
  const keep=[],ix=g.index;
  for(let i=0;i<ix.count;i+=3)if(!drop.has(i))keep.push(ix.getX(i),ix.getX(i+1),ix.getX(i+2));
  g.setIndex(keep);
 }
 return true;
}
function screenMaterial(T){
 const m=new T.MeshStandardMaterial({roughness:.59,metalness:.19,vertexColors:true,side:T.DoubleSide,transparent:true,depthWrite:false});
 m.forceSinglePass=true;
 m.onBeforeCompile=s=>{
  s.vertexShader='varying vec3 vMeshTerrace;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vMeshTerrace=position;');
  s.fragmentShader='varying vec3 vMeshTerrace;\n'+s.fragmentShader.replace('#include <color_fragment>',`
    #include <color_fragment>
    float lateral=vMeshTerrace.z>7.26?vMeshTerrace.x:vMeshTerrace.z;
    vec2 uv=vec2(lateral/.158,vMeshTerrace.y/.065);
    vec2 cut=vec2(uv.x+uv.y,uv.x-uv.y);
    vec2 width=fwidth(cut);
    vec2 net=1.-smoothstep(vec2(.086),vec2(.135)+min(vec2(.095),.48*width),abs(fract(cut)-.5));
    float hit=max(net.x,net.y);
    diffuseColor.a=mix(.027+.94*hit,.48,smoothstep(.22,.81,max(width.x,width.y)));
  `);
 };
 m.name='Expanded metal';m.customProgramCacheKey=()=> 'diamond-sheet-1';
 return m;
}
async function carpark(T,parent){
 const [r,b]=await Promise.all([fetch(new URL('./north/vehicles.json',import.meta.url)),data('vehicles')]);
 const meta=await r.json();
 const lib=readFleet(T,b,meta),rows=[[],[],[],[],[]],o=new T.Object3D();
 const hues=['a7392e','354c62','a5a7a9','ded8cd','333c41','e8e8de','245949','ba3932','74787b','313131'];
 let k=0;
 for(const h of [3.24,6.24]){
  const park=(x,z,a)=>{
   const j=k++,model=(Math.imul(j,13)+Math.floor(j/6))%5;
   o.position.set(x,h-9.394+.012,z);o.rotation.y=a+(j%3?0:Math.PI);
   o.updateMatrix();
   rows[model].push({pose:o.matrix.clone(),dye:new T.Color('#'+hues[(j*7+model)%hues.length]).multiplyScalar(.366)});
  };
  for(const z of [-51.22,-46.4,-43.61,-40.87,-35.6,-32.82,-30.14,-25.89,-22.94,-17.56,-14.46,-11.66,-7.48,-4.64,-1.39,3.79])park(8.36+.00755*(z-7),z,0);
  for(const x of [-22.04,-17.42,-11.47,-6.56,-1.91,1.07,4.19])park(x,3.74,Math.PI/2);
 }
 for(const [j,ps] of rows.entries()){
  const g=lib[2*j],mat=bodyMaterial(T);
  lib[2*j+1].dispose();
  g.setAttribute('pigment',new T.InstancedBufferAttribute(new Float32Array(ps.flatMap(p=>p.dye.toArray())),3));
  const mesh=new T.InstancedMesh(g,mat,ps.length);
  ps.forEach(({pose},l)=>mesh.setMatrixAt(l,pose));
  mesh.name='Indoor parking';mesh.receiveShadow=true;
  mat.addEventListener('dispose',()=>mesh.dispose());
  parent.add(mesh);
 }
}
