// A static 40-foot coach at a surveyed stop. The pose is illustrative, not live transit data.
import {streetMirror} from './street-mirror.js';
const stops=[[-193.071,-570.234,1.6581]];
function decode(T,buffer,palette) {
  const dv=new DataView(buffer);
  if(dv.getUint32(0)!==0x42555331)throw Error('coach header');
  const n=dv.getUint32(4,true),k=dv.getUint32(8,true),glass=dv.getUint32(12,true);
  if(16+n*10+k*2!==buffer.byteLength||n>65535||k%3||glass%3||glass>k)throw Error('layout');
  const q=new Int16Array(buffer,16,n*3), normal=new Int8Array(buffer,16+6*n,n*3);
  const c=new Uint8Array(buffer,16+9*n,n);
  const rgb=palette.map(hex=>new T.Color('#'+hex).multiplyScalar(['a1a7ae','c1c4c9','777f87','d8dddf'].includes(hex)?.316:hex==='df1825'?.426:.574).toArray());
  const g=new T.BufferGeometry(),colors=new Uint8Array(n*3);
  for(let i=0;i<n;i++)for(let j=0;j<3;j++)colors[i*3+j]=Math.round(255*rgb[c[i]][j]);
  g.setAttribute('position',new T.BufferAttribute(Float32Array.from(q,x=>x*.00025),3));
  g.setAttribute('normal',new T.BufferAttribute(normal,3,true));
  g.setAttribute('color',new T.BufferAttribute(colors,3,true));
  g.setIndex(new T.BufferAttribute(new Uint16Array(buffer,16+10*n,k),1));
  g.addGroup(0,k-glass,0);g.addGroup(k-glass,glass,1);
  g.computeBoundingSphere();
  return g;
}
function signs(T){
  // Original lettering, drawn into a mipmapped atlas. Match the route display and
  // belt location in the local station photographs without sampling any pixels.
  const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=512;
  const g=canvas.getContext('2d');g.textAlign='center';g.textBaseline='middle';
  g.fillStyle='#101418';g.fillRect(0,0,1024,512);
  if(new URLSearchParams(location.search).get('coach')==='1')dotDisplay(g);
  else{g.font='bold 127px sans-serif';g.fillStyle='#eab45a';g.fillText('803   RAPID',512,106,918);}
  g.fillStyle='#eab45a';
  g.font='bold 74px monospace';g.fillText('803  RAPID',512,297,864);
  g.fillStyle='#d91928';g.fillRect(0,368,1024,144);
  g.font='bold 96px sans-serif';g.fillStyle='#311f26';g.fillText('METRO',337,445);
  g.font='italic bold 96px sans-serif';g.fillStyle='#faf6ee';g.fillText('RAPID',679,445);
  const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
  const mat=new T.MeshBasicMaterial({map:tex,side:T.DoubleSide,toneMapped:false});
  const xyz=[],uv=[],ix=[];
  function plane(a,b,c,d,v,h) {
    const k=xyz.length/3;
    for(const [s,r,y] of [a,b,c,d])xyz.push(r,y,s-6.095);
    const top=1-v/512,bot=1-(v+h)/512;
    uv.push(.012,top,.988,top,.988,bot,.012,bot);
    ix.push(k,k+1,k+2,k,k+2,k+3);
  }
  plane([.311,1.01,2.926],[.311,-1.01,2.926],[.147,-1.01,2.513],[.147,1.01,2.513],5,210);
  plane([3.993,1.318,2.383],[2.601,1.318,2.383],[2.601,1.318,2.139],[3.993,1.318,2.139],229,128);
  for(const s of [1,-1]){
    const x=s*1.289,a=s===1?3.353:1.377,b=s===1?1.377:3.353;
    plane([a,x,2.981],[b,x,2.981],[b,x,2.732],[a,x,2.732],376,128);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(ix);
  return new T.Mesh(geo,mat);
}
function contact(T) {
  const mat=new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:'varying vec2 v; void main(){v=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:'varying vec2 v; void main(){vec2 q=abs(v);float a=(1.-smoothstep(.49,.99,q.x))*(1.-smoothstep(.72,1.,q.y));gl_FragColor=vec4(.033,.025,.021,a*.62);}'
  });
  const plane=new T.Mesh(new T.PlaneGeometry(3.89,13.86),mat);
  plane.rotation.x=-Math.PI/2;plane.position.y=.032;return plane;
}
export function installRapid({THREE:T,scene,camera,show,redraw}) {
  let reflect=null;
  let ready=false,failed=false,enabled=show;
  const fleet=new T.Group();fleet.name='Rapid';scene.add(fleet);
  function update() {
    if(!ready)return;
    for(const m of fleet.children) {
      const d=camera.position.distanceToSquared(m.position);
      const active=enabled&&d<(m.visible?440:406)**2;
      if(m.visible!==active){ m.visible=active;redraw(); }
    }
  }
  async function get(file){
    const r=await fetch(new URL('./north/'+file,import.meta.url));if(!r.ok)throw Error('coach '+r.status);return r;
  }
  Promise.all([
    get('rapid.bin.gz').then(r=>new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()),
    get('rapid-colors.json').then(r=>r.json())
  ]).then(([buffer,palette])=>{
    const g=decode(T,buffer,palette);
    const paint=new T.MeshStandardMaterial({vertexColors:true,roughness:.52,metalness:.093});
    const glass=new T.MeshStandardMaterial({vertexColors:true,roughness:.182,metalness:.22});
    glass.name='Rapid glass';
    if(new URLSearchParams(location.search).get('mirrorcity')==='2')streetMirror(glass);
    const labels=signs(T),ao=contact(T);
    for(const [x,z,t]of stops){
      const m=new T.Mesh(g,[paint,glass]);
      m.rotation.y=Math.atan2(-Math.cos(t),-Math.sin(t));
      m.position.set(x,-.142,z);
      m.castShadow=m.receiveShadow=true;
      m.add(labels.clone(),ao.clone());fleet.add(m);
      if(new URLSearchParams(location.search).get('coach')==='1'){
        headlamps(T,m);reflect=windshield(T,m,scene,camera);
      }
    }
    ready=true;update();redraw();
  }).catch(e=>{failed=true;console.warn('Rapid',e.message);});
  function set(v){
    if(v!==undefined){enabled=!!v;update();redraw();}
    return {ready,enabled,failed,active:fleet.children.filter(m=>m.visible).length};
  }
  return {update,set,reflect:r=>reflect?.(r)};
}

// The probe looks out through the four corners of the windshield.
// Its near plane clips everything behind the glass, including the coach interior.
function windshield(T,bus,scene,camera){
 const tilt=Math.atan2(.212,1.388),h=Math.hypot(.212,1.388);
 const glass=new T.MeshStandardMaterial({color:0x162a39,roughness:.19,metalness:.19});
 const pane=new T.Mesh(new T.PlaneGeometry(2.192,h),glass);
 pane.position.set(0,1.78,.052-6.095);
 pane.rotation.order='YXZ';pane.rotation.y=Math.PI;pane.rotation.x=-tilt;
 bus.add(pane);
 const room=cabin(T);
 const vertex='varying vec2 cabUV;\n',tex={value:null},strength={value:0};
 glass.onBeforeCompile=s=>{
  Object.assign(s.uniforms,{insideRapid:{value:room.map},windowCity:tex,windowK:strength});
  s.vertexShader=vertex+s.vertexShader.replace('#include <uv_vertex>','#include <uv_vertex>\n cabUV=uv;');
  s.fragmentShader=vertex+'uniform sampler2D windowCity,insideRapid;uniform float windowK;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
  vec2 local=vec2(1.-cabUV.x,cabUV.y);
  float x=local.x-.5,y=local.y;
  float edge=smoothstep(.39,.52,abs(x));
  float f=pow(1.-abs(dot(normalize(vViewPosition),normal)),3.);
  vec2 where=local+vec2(.012*x*x*x+.005*x*(y-.3),.006*x*x-.004*y*y);
  vec3 street=texture2D(windowCity,clamp(where,.001,.999)).rgb;
  float trim=smoothstep(.0,.016,min(min(local.x,1.-local.x),min(y,1.-y)));
  vec3 film=mix(vec3(.73,.91,.94),vec3(.39,.63,.85),smoothstep(.74,.98,y));
  float tint=mix(.26,.46,smoothstep(.2,.88,y))+.27*f;
  float post=1.-smoothstep(.012,.02,abs(abs(x)-.424));
  vec3 bits=texture2D(insideRapid,cabUV).rgb;
  vec3 inner=(vec3(.0006,.0011,.0017)+bits*vec3(.132,.178,.195))*(1.-.82*post)*trim*v2NightRadiance;
  tint*=mix(.51,.92,smoothstep(.16,.58,y))*(1.-.53*post);
  outgoingLight=mix(outgoingLight,inner+street*tint*film*trim*(1.-edge*.19),windowK);
  #include <opaque_fragment>`);
 };
 glass.customProgramCacheKey=()=>'RapidWindshield2';
 const eye=new T.PerspectiveCamera(),center=new T.Vector3(),delta=new T.Vector3(),dir=new T.Vector3();
 const right=new T.Vector3(),up=new T.Vector3(),n=new T.Vector3(),aim=new T.Vector3();
 let rt=null,last=-Infinity,shown=false;
 const saved=new T.Vector3(Infinity,0,0);
 return renderer=>{
  strength.value=0;
  if(!bus.visible||camera.position.distanceToSquared(bus.position)>46*46)return;
  pane.updateWorldMatrix(true,false);
  center.setFromMatrixPosition(pane.matrixWorld);
  delta.subVectors(camera.position,center);
  const d=delta.length();
  camera.getWorldDirection(dir);
  if(d>=38||d<.18||dir.dot(delta)>-.16*d)return;
  n.set(0,0,1).transformDirection(pane.matrixWorld);
  up.set(0,1,0).transformDirection(pane.matrixWorld);
  right.crossVectors(n,up);
  const z=n.dot(delta);
  if(z<.12*d)return;
  strength.value=Math.min(1,(38-d)*.1,(z/d-.12)*5);
  const now=performance.now();
  if(saved.distanceToSquared(camera.position)<.000003&&now-last<103)return;
  if(!rt) {
   rt=new T.WebGLRenderTarget(640,410,{type:T.HalfFloatType,depthBuffer:true});
   tex.value=rt.texture;
  }
  const x=right.dot(delta),y=up.dot(delta);
  eye.position.copy(camera.position).addScaledVector(n,-2*z);
  eye.up.copy(up);eye.lookAt(aim.copy(eye.position).add(n));
  eye.fov=2*Math.atan(h*.5/z)*180/Math.PI;eye.near=z+.016;eye.far=camera.far;
  eye.setViewOffset(2.192,h,-x,y,2.192,h);
  eye.updateMatrixWorld();
  const old=renderer.getRenderTarget(),level=renderer.getActiveMipmapLevel(),face=renderer.getActiveCubeFace();
  const auto=renderer.shadowMap.autoUpdate,request=renderer.shadowMap.needsUpdate;
  try{
   renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=false;
   room.draw(renderer,x,y,z);
   bus.visible=false;renderer.setRenderTarget(rt);renderer.clear();renderer.render(scene,eye);
   last=now;saved.copy(camera.position);
  }finally{
   bus.visible=true;renderer.setRenderTarget(old,face,level);
   renderer.shadowMap.autoUpdate=auto;renderer.shadowMap.needsUpdate=request;
  }
 };
}
// Small cabin viewed through the sloping front glass. The driver's side is
// on the viewer's right, with the front passenger entrance to the left.
function cabin(T){
 const world=new T.Scene(),camera=new T.PerspectiveCamera();
 world.background=new T.Color(0x0a1019);
 function add(shape,x,y,z,c){
  const obj=new T.Mesh(shape,new T.MeshBasicMaterial({color:c,side:T.DoubleSide}));
  obj.position.set(x,y,z);world.add(obj);return obj;
 }
 const rect=(x,y,z,w,h,d,c)=>add(new T.BoxGeometry(w,h,d),x,y,z,c);
 const round=(x,y,z,r,l,c)=>add(new T.CylinderGeometry(r,r,l,14),x,y,z,c);
 const dark=0x10161b,steel=0x3f5052,rail=0xe5a92d;
 rect(0,.998,2.87,2.5,.08,5.75,0x161b1e);
 rect(0,2.627,2.96,2.5,.115,5.8,0x252f35);
 for(const side of [-1,1]){
  rect(side*1.239,1.183,2.6,.094,.685,5.15,0x273338);
  for(let j=0;j<5;j++){
   const z=.684+j*1.048;
   rect(side*1.215,2.03,z,.027,1.077,.993,side<0?0x899783:0x576f73);
   rect(side*1.19,2.395,z,.033,.026,1,dark);
   rect(side*1.174,2.071,z-.51,.102,1.202,.097,dark);
  }
  for(const z of [.92,1.81,3.19,4.88])round(side*.976,1.814,z,.023,1.58,rail);
  rect(side*.494,2.536,3.18,.041,.048,4.86,rail);
  for(let j=0;j<4;j++){
   const x=.672*side,z=2.94+.75*j;
   rect(x,1.476,z,.658,.422,.116,0x234456);
   rect(x,1.684,z,.685,.042,.134,steel);
   round(x-side*.31,1.728,z,.019,1.604,rail);
  }
 }
 // Stanchions, destination controls, fare box and driver partition.
 rect(-.239,1.591,1.612,.069,1.23,.092,steel);
 rect(-.495,1.248,.918,.253,.499,.274,0x2d3a40);
 rect(-.495,1.529,.918,.256,.14,.278,dark).rotation.x=-.3;
 rect(-.495,1.532,.758,.182,.057,.009,0x517363);
 round(-.626,1.815,.652,.021,1.48,rail);
 rect(.685,1.668,1.61,.808,1.128,.073,0x273338);
 rect(.653,1.66,1.556,.727,.962,.029,0x475b60);
 rect(.641,1.418,1.168,.547,.926,.17,0x151e26).rotation.x=.133;
 rect(.641,1.948,1.191,.395,.23,.153,0x28343b);
 rect(.185,2.261,.509,.337,.137,.108,0x11161a);
 rect(.181,2.265,.451,.31,.106,.007,0x60757b);
 rect(.248,2.455,.538,.028,.31,.02,dark);
 rect(.631,1.157,.379,1.078,.398,.461,steel);
 rect(.613,1.354,.372,1.105,.063,.488,dark);
 rect(.624,1.409,.354,.541,.165,.278,0x22292e);
 const wheel=add(new T.TorusGeometry(.252,.021,9,42),.64,1.532,.703,dark);
 wheel.rotation.x=1.11;
 rect(.642,1.536,.713,.47,.047,.052,dark);
 round(.64,1.433,.707,.068,.198,0x161b20);
 rect(-.92,1.149,.324,.581,.193,.452,0x354049);
 // The camera moves in the pane's coordinate frame, facing back down the aisle.
 const h=Math.hypot(.212,1.388),tilt=Math.atan2(.212,1.388);
 const up=new T.Vector3(0,Math.cos(tilt),Math.sin(tilt)),normal=new T.Vector3(0,Math.sin(tilt),-Math.cos(tilt));
 const center=new T.Vector3(0,1.78,0),target=new T.Vector3();
 const rt=new T.WebGLRenderTarget(448,288,{depthBuffer:true});
 return {map:rt.texture,draw(renderer,x,y,z){
  camera.position.copy(center).addScaledVector(up,y).addScaledVector(normal,z);camera.position.x=x;
  camera.up.copy(up);camera.lookAt(target.copy(camera.position).sub(normal));
  camera.fov=2*Math.atan(h*.5/z)*180/Math.PI;
  camera.near=z+.009;camera.far=z+11;camera.setViewOffset(2.192,h,x,y,2.192,h);
  renderer.setRenderTarget(rt);renderer.clear();renderer.render(world,camera);
 }};
}
function headlamps(T,bus){
 const lamp=new T.MeshBasicMaterial({color:new T.Color(3.52,3.37,2.91),toneMapped:false});
 const low=new T.MeshBasicMaterial({color:new T.Color(1.32,.48,.042),toneMapped:false});
 const lens=new T.CircleGeometry(.046,20),amber=new T.CircleGeometry(.037,18);
 const rim=new T.TorusGeometry(.073,.006,6,22);
 const steel=new T.MeshStandardMaterial({color:0x899196,roughness:.215,metalness:.53});
 const canvas=document.createElement('canvas');canvas.width=128;canvas.height=128;
 const c=canvas.getContext('2d'),rad=c.createRadialGradient(64,64,0,64,64,64);
 for(const [p,a] of [[0,.85],[.18,.39],[.36,.084],[.5,.045],[.79,.011],[1,0]])
  rad.addColorStop(p,'rgba(255,239,215,'+a+')');
 c.fillStyle=rad;c.fillRect(0,0,128,128);
 const haze=new T.SpriteMaterial({map:new T.CanvasTexture(canvas),transparent:true,depthWrite:false,blending:T.AdditiveBlending});
 for(const sign of [-1,1]){
  const x=sign*1.034;
  for(const [y,g,m]of [[.744,lens,lamp],[.947,amber,low],[.744,rim,steel]]){
   const core=new T.Mesh(g,m);core.position.set(x,y,-6.182);core.rotation.y=Math.PI;bus.add(core);
  }
  const glow=new T.Sprite(haze);glow.scale.setScalar(.435);glow.position.set(x,.744,-6.192);bus.add(glow);
 }
}
function dotDisplay(g){
 const plate=document.createElement('canvas');plate.width=114;plate.height=23;
 const p=plate.getContext('2d',{willReadFrequently:true});
 p.textAlign='left';p.textBaseline='middle';
 p.fillStyle='white';p.font='bold 21px monospace';p.fillText('803',1,12,40);
 p.font='bold 12px monospace';p.fillText('WESTGATE',45,12,65);
 const bits=p.getImageData(0,0,114,23).data;
 const shade=g.createLinearGradient(0,0,0,215);
 shade.addColorStop(0,'#202833');shade.addColorStop(.55,'#10161b');shade.addColorStop(1,'#171b1f');
 g.fillStyle=shade;g.fillRect(0,0,1024,215);
 for(let y=0;y<23;y++)for(let x=0;x<114;x++){
  const k=bits[4*(x+114*y)+3]/255;
  g.fillStyle=k>.31?'#ffcd65':k>.095?'#a97c40':'#222a2c';
  g.beginPath();g.arc(x*8.72+19,y*8.7+14,k>.31?3.995:3.21,0,Math.PI*2);g.fill();
 }
}
