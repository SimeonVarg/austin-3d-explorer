import {scaled,table} from './fastnum.js';
let pending;
async function data(name){
  const r=await fetch(new URL('./north/'+name+'.bin.gz',import.meta.url));
  if(!r.ok)throw Error(name+' response '+r.status);
  const b=await r.arrayBuffer();
  return new Uint8Array(b,0,1)[0]===31?
    new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer():b;
}
function shape(T,b,k){
 const [id,n,f,key]=new Uint32Array(b,0,4);
 if(id!==0x4445434b||k!==(key&15)||n<3||!f||b.byteLength!==16+12*n+12*f)throw Error('Rowling layout');
 const p=scaled(new Int16Array(b,16,3*n),.002);
 const tint=table(new Uint8Array(b,16+n*9,n*3),x=>Math.pow(x/255,2.2)*(k>0&&k<8?.45:.334));
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.BufferAttribute(p,3));
 g.setAttribute('normal',new T.BufferAttribute(new Int8Array(b,16+n*6,n*3),3,true));
 g.setAttribute('color',new T.BufferAttribute(tint,3));
 g.setIndex(new T.BufferAttribute(new Uint32Array(b,16+12*n,f*3),1));
 const mat=new T.MeshStandardMaterial({roughness:.76,metalness:.03,vertexColors:true,side:T.DoubleSide});
 if(k===0||k===8){
  mat.onBeforeCompile=s=>{
    s.vertexShader='varying vec3 litPoint;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n litPoint=position;');
    s.fragmentShader='varying vec3 litPoint;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
    {
     float evening=1.-smoothstep(.0001,.16,v2NightRadiance);
     
    vec3 point=litPoint+vec3(30.,0.,45.);
    float led=(point.y>.565 && point.y<.648 && diffuseColor.r>.238) ? 1. : 0.;
    if(point.x>37. && point.x<39. && point.y>3.591 && point.y<3.654 && diffuseColor.r>.217)led=1.;
    if(point.x>28. && point.x<33. && abs(point.y-19.651)<.024 && diffuseColor.r>.212)led=1.;
    outgoingLight+=vec3(5.6,3.57,1.29)*led*v2NightRadiance*evening;

    }
    #include <opaque_fragment>
   `);
  };
  mat.customProgramCacheKey=()=>'mccombs-bollards';
  const split=key>>>4;
  let m=mat;
  if(split){
   g.addGroup(0,split*3,0);
   g.addGroup(split*3,3*(f-split),1);
   m=[mat,new T.MeshStandardMaterial({color:0xa5c1c6,roughness:.105,metalness:.4,transparent:true,opacity:.28,depthWrite:false,side:T.DoubleSide})];
  }
  const o=new T.Mesh(g,m);o.position.set(30,0,45);return o;
 }
 return [g,mat];
}
export async function rowling(T,building){
 pending??=Promise.all([fetch(new URL('./north/stems.json',import.meta.url)).then(r=>r.json()),
  ...Array.from({length:9},(_,i)=>data('rrh'+i))]).catch(e=>{pending=null;throw e});
 const [stems,...layers]=await pending;
 const deck=new T.Group();
 deck.name='Rowling Hall terraces';
 deck.position.set(-235,0,381);deck.rotation.y=-.159505;
 for(let k=0;k<layers.length;k++){
  {const w=globalThis.__rest?.();if(w)await w}
  const layer=shape(T,layers[k],k);
  if(k===0||k===8){layer.castShadow=layer.receiveShadow=true;deck.add(layer);continue}
  const records=stems.filter(p=>p[5]===k-1);
  if(!records.length)continue;
  const [g,m]=layer;
  const flowers=new T.InstancedMesh(g,m,records.length);
  const tmp=new T.Object3D();
  records.forEach(([x,z,w,h,a],i)=>{
   tmp.position.set(x,.144,z);tmp.scale.set(w,h,w);tmp.rotation.y=a;tmp.updateMatrix();
   flowers.setMatrixAt(i,tmp.matrix);
  });
  flowers.receiveShadow=flowers.castShadow=true;
  g.addEventListener('dispose',()=>flowers.dispose());
  deck.add(flowers);
 }
 deck.add(await panes(T));{const w=globalThis.__rest?.();if(w)await w}moveSign(T,building,deck);
 return deck;
}

// Existing lettering from the accepted tile. Keep it and the attachment
// hardware on the same face. The four low-poly trees now have planters.
function moveSign(T,building,deck){
 building.updateMatrixWorld(true);deck.updateMatrix();
 const M=new T.Matrix4(),inv=deck.matrix.clone().invert(),v=new T.Vector3();
 const letters=[],changes=[];let octahedra=0;
 building.traverse(o=>{
  const g=o.geometry,ix=g?.index;
  if(!o.isMesh||!ix||!g.attributes._building||g.groups.length)return;
  M.multiplyMatrices(inv,o.matrixWorld);
  const p=g.attributes.position,found=new Map();
  for(let j=0;j<p.count;j++){
   v.fromBufferAttribute(p,j).applyMatrix4(M);
   if(v.z<35||v.z>46)continue;
   if(v.x>35.29&&v.x<36.59&&v.y>16.25&&v.y<18.4)found.set(j,true);
   if(v.x>37.05&&v.x<37.33&&v.z<44&&v.y>4&&v.y<4.61)found.set(j,v.clone());
  }
  if(!found.size)return;
  const drop=new Set();
  for(let j=0;j<ix.count;j+=3){
   const a=found.get(ix.getX(j));if(!a)continue;
   const b=found.get(ix.getX(j+1)),c=found.get(ix.getX(j+2));if(!b||!c)continue;
   if(a===true&&b===true&&c===true)octahedra++;
   else if(a.isVector3&&b.isVector3&&c.isVector3){
     for(const p of [a,b,c])letters.push(p.x+2.276,p.y-.062,p.z);
   }else continue;
   drop.add(j);
  }
  if(drop.size)changes.push([g,drop]);
 });
 if(octahedra!==80||letters.length!==316*9){
   console.warn('Hall layout changed',octahedra,letters.length/9);return;
 }
 for(const [g,drop] of changes){
   const ix=g.index,keep=[];
   for(let j=0;j<ix.count;j+=3)if(!drop.has(j))keep.push(ix.getX(j),ix.getX(j+1),ix.getX(j+2));
   g.setIndex(keep);
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(letters,3));
 const m=new T.MeshBasicMaterial({color:0xf0e9db,side:T.DoubleSide});
 m.onBeforeCompile=s=>{s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>','outgoingLight*=v2NightRadiance;\n#include <opaque_fragment>')};
 m.customProgramCacheKey=()=> 'rowling-name';
 const o=new T.Mesh(g,m);o.name='Robert B. Rowling Hall';deck.add(o);
}
let windows;
async function panes(T){
 windows??=fetch(new URL('./north/rowling-windows.bin',import.meta.url)).then(r=>{
  if(!r.ok)throw Error('Court glass '+r.status);return r.arrayBuffer();
 }).catch(e=>{windows=null;throw e});
 const a=new Float32Array(await windows);
 if(a.length!==749*12)throw Error('Court glazing layout');
 const g=new T.BufferGeometry(),p=new Float32Array(3*a.length/4),d=new Float32Array(a.length/4);
 for(let j=0;j<d.length;j++){p.set(a.subarray(j*4,j*4+3),j*3);d[j]=a[j*4+3]}
 g.setAttribute('position',new T.BufferAttribute(p,3));
 g.setAttribute('elevation',new T.BufferAttribute(d,1));
 g.computeVertexNormals();
 const tex=new T.TextureLoader().load(new URL('./north/courtlight.webp',import.meta.url).href,()=>window.__v2?.redraw());
 tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
 const mat=new T.MeshStandardMaterial({roughness:.125,metalness:.59,side:T.DoubleSide});
 mat.addEventListener('dispose',()=>tex.dispose());
 mat.onBeforeCompile=s=>{
  s.uniforms.courtyardLight={value:tex};
  s.vertexShader='attribute float elevation; varying vec4 hall;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n hall=vec4(position,elevation);');
  s.fragmentShader='varying vec4 hall;uniform sampler2D courtyardLight;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
    vec3 viewW=normalize((vec4(vViewPosition,0.)*viewMatrix).xyz);
    vec3 v=vec3(dot(viewW.xz,vec2(.98731,.15883)),viewW.y,dot(viewW.xz,vec2(-.15883,.98731)));
    float key=floor(hall.w+.5);
    bool lobby=key<.5;
    bool centre=key<1.5;
    bool high=hall.y>15.;
    vec3 centrePoint=lobby?vec3(39.17,3.62,43.26):centre?vec3(40.,11.,43.26):key<2.5?vec3(52.8,6.3,56.2):vec3(45.6,6.34,30.52);
    vec2 axis=centre?vec2(1.,0.):key<2.5?vec2(0.,-1.):vec2(.258819,.965926);
    vec2 tangent=vec2(-axis.y,axis.x);
    vec3 n=normalize(cross(dFdx(hall.xyz),dFdy(hall.xyz)));
    if(dot(n,v)<0.)n=-n;
    vec3 ray=reflect(-v,n);
    vec3 pos=hall.xyz;
    float pitch=centre?pos.z:pos.x;
    float floorY=pos.y<4.?0.:pos.y<10.?5.67:pos.y<15.?10.85:pos.y<20.?16.24:21.6;
    bool atrium=key==1.&&pos.x>36.8;
    if(atrium)floorY=5.67;
    float height=atrium?8.25:floorY==0.?3.51:3.09;
    float room=atrium?5.94:4.23;
    float along=dot(n.xz,vec2(1.,0.));
    float cosi=clamp(dot(v,n),.024,1.);
    float side=dot(v.xz,vec2(-n.z,n.x));
    float width=fract((pitch-.53)/room);
    if(key==2.)width=fract(width);else if(!centre)width=1.-width;
    float h=clamp(pos.y-floorY,0.,height);
    float t=min(5.6/cosi,min((side>0.?width:1.-width)*room/max(.001,abs(side)),(v.y>0.?h:height-h)/max(abs(v.y),.001)));
    vec3 hit=vec3(room*width-t*side,h-t*v.y,t*cosi);
    float ceiling=smoothstep(height-.018,height-.001,hit.y);
    float floorHit=1.-smoothstep(.001,.035,hit.y);
    float panel=step(.33,fract(floor((pitch-.53)/room)*.414+floorY*.57));
    vec3 timber=mix(vec3(.138,.09,.048),vec3(.175,.156,.125),panel);
    vec3 inside=mix(timber,vec3(.053,.073,.074),floorHit);
    inside=mix(inside,vec3(.158,.136,.112),ceiling);
    vec2 lit=abs(fract(hit.xz/vec2(2.12,1.76))-.5);
    float lamp=ceiling*(1.-smoothstep(.17,.197,lit.x))*(1.-smoothstep(.064,.092,lit.y));
    float opening=(1.-step(.015,min(hit.x,room-hit.x)))*step(.64,fract(hit.z*.45))*(1.-floorHit)*(1.-ceiling);
    inside=mix(inside,vec3(.036,.048,.054),opening);
    inside*=.73+.23*panel-.36*step(5.5,hit.z);
    float reach=centre?46.:32.;
    vec3 hitP=pos+ray*reach;
    if(ray.y<-.025)hitP=pos+ray*min(reach,pos.y/-ray.y);
    vec3 direction=normalize(hitP-centrePoint);
    float angle=atan(dot(direction.xz,tangent),max(dot(direction.xz,axis),.002));
    vec2 uv=vec2(.5+angle/3.141593,.5+asin(clamp(direction.y,-1.,1.))/3.141593);
    uv=clamp(uv,.004,.996);uv.y=(3.-key+uv.y)*.25;
    vec3 reflected=texture2D(courtyardLight,uv).rgb;
    #if NUM_DIR_LIGHTS>0
     float day=smoothstep(.24,9.,length(directionalLights[0].color));
    #else
     float day=0.;
    #endif
    float fr=pow(1.-cosi,3.);
    vec3 finish=reflected*vec3(.53,.64,.71)*(.56+.46*fr);
    float stripe=fract(pitch*.53+floorY*.81);
    vec3 roomColor=inside*(.48+.13*panel)*(1.-.54*fr)+vec3(.84,.69,.47)*lamp*.69;
    vec3 dusk=roomColor*vec3(3.73,3.17,2.46)*(.48+.83*panel)+finish*.045;
    outgoingLight=mix(dusk,finish+roomColor+vec3(.012,.019,.022),day)*v2NightRadiance;
    #include <opaque_fragment>
  `);
 };
 mat.customProgramCacheKey=()=> 'Daylight at Rowling Hall';
 const o=new T.Mesh(g,mat);o.name='Rowling Hall • glazing';return o;
}
