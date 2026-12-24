// Harry Ransom Center. Only the two triangles blocking the entry wall,
// plus the flat, solid panes to be rebuilt with actual depth. Leave the
// fin screen at the next floor and the original front lettering intact.
import {streetMirror} from './street-mirror.js';
function select(T,obj,basis){
 const inv=basis.matrix.clone().invert(),m=new T.Matrix4(),list=[];
 const v=new T.Vector3(),counts=[0,0,0,0];
 obj.updateMatrixWorld(true);
 obj.traverse(o=>{
  const g=o.geometry,ix=g?.index;
  if(!o.isMesh||!ix||!g.attributes._building||g.groups.length)return;
  m.multiplyMatrices(inv,o.matrixWorld);
  const p=g.attributes.position,verts=new Map();
  for(let i=0;i<p.count;i++){
   v.fromBufferAttribute(p,i).applyMatrix4(m);
   if((v.x>-.06&&v.x<.012&&v.z>-.02&&v.z<53.29&&v.y<8.61)||(v.x>3.725&&v.x<3.81&&v.y<8.5&&v.z> -3.25&&v.z<7.2))verts.set(i,v.clone());
  }
  if(!verts.size)return;
  const drop=new Set();
  for(let i=0;i<ix.count;i+=3){
   const a=verts.get(ix.getX(i));if(!a)continue;
   const b=verts.get(ix.getX(i+1)),c=verts.get(ix.getX(i+2));if(!b||!c)continue;
   if(Math.max(a.x,b.x,c.x)-Math.min(a.x,b.x,c.x)>.013)continue;
   const y=Math.min(a.y,b.y,c.y),h=Math.max(a.y,b.y,c.y);
   const w=Math.max(a.z,b.z,c.z)-Math.min(a.z,b.z,c.z);
   if(a.x>3.7&&b.x>3.7&&c.x>3.7&&w>1.6&&h-y>1.06){
    counts[3]++;drop.add(i);continue;
   }
   if(h-y<2.46||w<.82)continue;
   let tag=-1;
   if(w>49.9&&Math.abs(h-8.55)<.012)tag=0;
   if(w<1.53&&y>5.06&&h>7.89&&h<7.99)tag=1;
   if(w<1.81&&y<.054&&h>2.52&&h<2.62)tag=2;
   if(tag>=0){counts[tag]++;drop.add(i)}
  }
  if(drop.size)list.push({g,drop});
 });
 if(counts.join(',')!=='2,112,20,108'){
   console.warn('Ransom entry changed',counts.join(','));return null;
 }
 return ()=>{for(const {g,drop} of list){
   const ix=g.index,keep=[];
   for(let j=0;j<ix.count;j+=3)if(!drop.has(j))keep.push(ix.getX(j),ix.getX(j+1),ix.getX(j+2));
   g.setIndex(keep);
 }};
}
function block(T,root,name,mat){
 const pos=[],ink=[],idx=[],nrm=[];
 const color=new T.Color(),v=new T.Vector3();
 const source=new T.BoxGeometry(1,1,1);
 const add=(l,r,b,t,back,face,tint,glow=1)=>{
   const i=pos.length/3;
   color.set('#'+tint).multiplyScalar(.331*glow);
   for(let j=0;j<24;j++){
    v.fromBufferAttribute(source.attributes.position,j);
    pos.push(v.x>0?face:back,v.y>0?t:b,v.z>0?r:l);
    nrm.push(...v.fromBufferAttribute(source.attributes.normal,j).toArray());
    ink.push(...color.toArray());
   }
   for(const j of source.index.array)idx.push(j+i);
 };
 const pane=(l,r,b,t,face,tint)=>{
   const i=pos.length/3;
   color.set('#'+tint).multiplyScalar(.38);
   pos.push(face,b,l,face,t,l,face,t,r,face,b,r);
   for(let j=0;j<4;j++){nrm.push(1,0,0);ink.push(...color.toArray())}
   idx.push(i,i+1,i+2,i,i+2,i+3);
 };
 const done=(cast=true)=>{
  source.dispose();
  const g=new T.BufferGeometry();
  for(const [key,data] of [['position',pos],['normal',nrm],['color',ink]])g.setAttribute(key,new T.Float32BufferAttribute(data,3));
  g.setIndex(idx);
  const o=new T.Mesh(g,mat);o.name=name;o.castShadow=cast;o.receiveShadow=true;o.renderOrder=cast?1.08:2.16;
  root.add(o);
 };
 return {add,pane,done};
}
export function readingRoom(T,obj){
 const group=new T.Group();group.name='Ransom · east entrance';
 group.position.set(-159.21,0,163.44);group.rotation.y=-Math.atan(.08494);group.updateMatrix();
 const trim=select(T,obj,group);if(!trim)return null;
 const solid=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.733,metalness:.026});
 const glass=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,transparent:true,opacity:.557,metalness:.24,roughness:.104,depthWrite:false});
 glass.forceSinglePass=true;glass.name='Ransom window glass';
 if(new URLSearchParams(location.search).get('mirrorcity')==='2')streetMirror(glass);
 const {add,done}=block(T,group,'Recessed limestone gallery',solid);
 const glazing=block(T,group,'Ribbon glass and entrance',glass);
 const plaster='d4c6aa',stone='c5baa4',bronze='504737',metal='b4b0a4',gold='be935c';
 // Wall reveals. Coordinates along the colonnade increase toward the south.
 const wall=(a,b,y,h)=>add(a,b,y,h,-.253,-.006,stone);
 wall(0,8.967,0,8.55);
 wall(8.967,20.972,0,5.09);
 wall(29.094,50.053,0,5.09);
 wall(20.972,29.094,2.6,5.09);
 wall(8.967,50.053,7.946,8.55);
 for(const s of [18.50,29.77,41.14])wall(s,s+1.814,5.086,7.95);
  solid.onBeforeCompile=s=>{
    s.vertexShader='varying vec3 litPoint;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n litPoint=position;');
    s.fragmentShader='varying vec3 litPoint;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
    {
     float evening=1.-smoothstep(.0001,.16,v2NightRadiance);
     
    vec3 p=litPoint;
    bool entry=p.y<2.63 && p.x<.2 && p.z>20.94 && p.z<29.11;
    bool upstairs=p.y>5.07 && p.y<7.97 && p.x<0.;
    bool stacks=p.z<7.27 && p.x<3.69 && p.y<8.29;
    if(entry || upstairs || stacks){
     float spread=entry?1.85:upstairs?2.66:1.59;
     float lit=.6+.36*sin((p.z-.8)*2.75)+.15*sin(p.x*3.);
     float glow=spread*clamp(lit,.24,1.19)*(.47+.53*smoothstep(.4,2.1,p.y));
     vec3 tone=stacks?vec3(.75,.89,1.):vec3(1.74,1.15,.62);
     outgoingLight+=max(diffuseColor.rgb,vec3(.042))*tone*evening*glow*v2NightRadiance;
    }

    }
    #include <opaque_fragment>
   `);
  };
  solid.customProgramCacheKey=()=>'archive-rooms';
 const warm=new T.MeshBasicMaterial({vertexColors:true});
 const lamps=block(T,group,'Recessed lighting',warm);
 warm.onBeforeCompile=s=>{
   s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>','outgoingLight*=v2NightRadiance*mix(3.6,1.,smoothstep(.01,.52,v2NightRadiance));\n#include <opaque_fragment>');
 };
 warm.customProgramCacheKey=()=> 'hrc-warm-1';
 // Short return walls, ceiling lights, display panels and shallow rooms.
 // The internal finishes are impressions from outside.
 function room(a,b,y,h,j){
  add(a,b,y-.092,y,-4.05,-.029,'817765');
  add(a,b,h,h+.135,-4.05,-.035,'8a7c68');
  add(a,b,y,h,-4.08,-3.97,'574738');
  for(const z of [a,b])add(z-.046,z+.046,y,h,-4.08,-.125,'6c5843');
  for(let z=a+1.03;z<b-.62;z+=2.31){
   add(z-.672,z+.672,y+.13,h-.15,-3.955,-3.82,'9a7653');
   for(let i=0;i<5;i++)add(z-.603,z+.603,y+.39+i*.38,y+.437+i*.38,-3.82,-3.63,'573e2c');
   lamps.add(z-.58,z+.58,h-.087,h-.042,-2.12,-1.87,'ffd391',1.96);
   lamps.add(z-.63,z+.63,h-.31,h-.25,-3.87,-3.67,'ffa94e',1.17);
  }
  const n=7;
  for(let i=0;i<n;i++){
   const z=a+(b-a)*i/n;
   glazing.pane(z,z+(b-a)/n,y,h,-.042,['586661','556368','465552','455c5d'][(i*3+j)%4]);
   add(z-.024,z+.024,y,h,-.112,.041,bronze);
  }
  add(b-.023,b+.024,y,h,-.118,.041,bronze);
  add(a,b,y,y+.06,-.118,.049,bronze);
  add(a,b,h-.058,h,-.118,.049,bronze);
  add(a,b,h-.52,h-.476,-.105,.036,bronze);
 }
 for(const [j,[a,b]] of [[8.968,18.509],[20.312,29.77],[31.576,41.138],[42.948,53.249]].entries())room(a,b,5.091,7.949,j);
 // Three doors, sidelights, push rails and the brass side of each pull.
 add(20.94,29.12,.001,.025,-4.71,.65,'988e82');
 add(20.94,29.12,.022,2.606,-4.81,-4.7,'342d29');
 add(20.94,29.12,2.576,2.68,-4.802,-.011,'7f6a53');
 for(let j=0;j<2;j++){
  const z=j?29.094:20.972;
  add(z-.085,z+.08,.012,2.606,-4.78,-.019,'645848');
  add(z-.041,z+.041,0,2.609,-.11,.044,'56534e');
  add(z-.029,z+.031,.07,2.42,-3.1,-1.68,'826b52');
  const a=j?27.337:20.972;
  glazing.pane(a,a+1.76,.026,2.59,-.057,'456060');
  add(a,a+1.757,.47,.513,-.083,.012,metal);
  lamps.add(a+.11,a+1.62,2.473,2.51,-2.45,-2.19,'ffdc9f',1.65);
 }
 for(let i=0;i<3;i++){
  const a=22.958+i*1.387,b=a+1.367;
  glazing.pane(a,b,.021,2.37,.065,'465550');
  for(const y of [.06,.581,1.01,1.417,1.799,2.268])
   add(a,b,y,y+(y===1.01?.171:.055),.053,.146,metal);
  for(const z of [a,b])add(z-.034,z+.034,.01,2.385,.038,.189,metal);
  add(b-.166,b-.053,.025,1.554,.173,.218,gold);
  for(const y of [.16,1.27])add(b-.128,b-.102,y,y+.228,.214,.259,'704c32');
  add(a+.12,b-.08,.024,.06,-3.184,-.011,'504135');
  lamps.add(a+.23,b-.21,2.382,2.428,-3.65,-3.304,'ffcd8e',1.79);
 }
 // A little way below the sign. Preserve the original door heads and wordmark.
 add(22.966,27.111,2.312,2.383,.046,.249,metal);
 add(22.966,27.112,.02,.066,-.067,.442,metal);
 for(const z of [21.79,23.39,25.04,26.69,28.29])
  lamps.add(z-.086,z+.086,4.395,4.422,.176,.294,'ffdd9e',1.34);
 // The glass corner has six vertical lights and seven rows. Interior
 // shelving, recessed luminaires and a return gallery are illustrative.
 const lo=-3.217,hi=7.165;
 add(lo,hi,.004,.057,.1,3.814,'847361');
 add(lo,hi,8.287,8.365,.1,3.81,'7f7059');
 add(lo,hi,.05,8.307,.024,.088,'836b4e');
 for(let j=0;j<8;j++){
  const y=.049+1.177*j;
  add(lo,hi,y-.029,y+.029,3.69,3.803,'3e423b');
 }
 for(let j=0;j<=6;j++){
  const z=lo+j*(hi-lo)/6;
  add(z-.029,z+.029,.03,8.317,3.69,3.81,'3c433f');
  if(j<6)glazing.pane(z,z+(hi-lo)/6,.044,8.298,3.765,'648089');
 }
 for(const y of [1.16,2.14,3.12,4.1,5.08,6.06,7.04]){
  add(lo+.1,hi-.1,y,y+.063,.11,.58,'4f3927');
  lamps.add(lo+.3,hi-.3,y+.067,y+.13,.222,.279,'d49552',.41);
 }
 for(let i=0;i<6;i++){
  const z=lo+.877+i*1.731;
  add(z-.702,z+.702,.078,.946,1.085,1.96,'977858');
  add(z-.72,z+.72,.949,1.013,1.073,2.,'423b33');
  lamps.add(z-.476,z+.476,8.178,8.209,.955,1.968,'ffcf88',2.1);
  if(i%2===0){
   const y=i===2?2.72:2.22;
   add(z-.61,z+.76,y,y+2.56,.587,.693,'754d2e');
   add(z-.541,z+.697,y+.092,y+2.457,.69,.722,['956431','c1996e','693923'][i>>1]);
   for(let l=0;l<7;l++){
    const w=z+.17*Math.sin(l+i);
    add(w-.174,w+.294,y+.16+.295*l,y+.407+.295*l,.723,.753,l%2?'835038':'59372a');
   }
  }else{
   const x=z+.34;
   add(x-.221,x+.213,.018,8.23,.177,.865,'725438');
   lamps.add(x-.09,x+.09,1.43,6.31,.853,.871,'e4a762',.708);
  }
 }
 // Tall exhibit banners in the two photographed recesses beyond the entry.
 for(const z of [17.27,32.89]){
  add(z-.784,z+.784,.227,4.142,.008,.082,'34453f');
  const left=z<20;
  add(z-.76,z+.76,.25,4.119,.081,.088,left?'427070':'8e563c');
  for(let j=0;j<10;j++){
   const l=z+.43*Math.sin(j*.388),y=.46+j*.216;
   add(l-.235,l+.241,y,y+.204,.089,.094,['bf9964','774937','676153','b9834e'][j%4]);
  }
  for(let j=0;j<4;j++)add(z-.59+.145*(j%3),z+.585,3.72-j*.105,3.758-j*.105,.088,.099,'d0c6ac');
 }
 reflectGallery(T,glass);
 done();glazing.done(false);lamps.done(false);trim();
 return group;
}
function reflectGallery(T,m){
 const tex=file=>new T.TextureLoader().load(new URL('./north/'+file,import.meta.url).href,()=>window.__v2?.redraw());
 const picture=tex('arbor.webp'),horse=tex('study.png');
 picture.colorSpace=T.SRGBColorSpace;horse.anisotropy=4;picture.anisotropy=4;
 m.userData.court=true;m.opacity=.735;
 const base=m.onBeforeCompile,prior=m.customProgramCacheKey.bind(m);
 m.onBeforeCompile=(s,r)=>{
  base.call(m,s,r);
  s.uniforms.oaks={value:picture};s.uniforms.plates={value:horse};
  s.vertexShader='varying vec3 gallery;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n gallery=position;');
  s.fragmentShader='uniform sampler2D oaks,plates;varying vec3 gallery;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
   vec3 viewW=normalize((vec4(vViewPosition,0.)*viewMatrix).xyz);
   vec3 v=vec3(dot(viewW.xz,vec2(.99641,.08464)),viewW.y,dot(viewW.xz,vec2(-.08464,.99641)));
   bool corner=gallery.z<7.3;
   
   // Two measured viewpoints, about 1.7 and 5.5 m in front of each glass wall.
   vec3 ray=vec3(max(.0001,v.x),-v.y,-v.z);
   vec3 offset=vec3(gallery.x-5.49,gallery.y-3.06,gallery.z-(corner?2.:25.));
   ray=normalize(ray*18.+offset);
   float u=.5+atan(ray.z,max(ray.x,.0001))/3.141593;
   float h=(asin(clamp(ray.y,-1.,1.))+.9192)/2.49;
   vec2 st=vec2(clamp(u,.004,.996),.5*clamp(h,.01,.99)+(corner?.5:0.));
   vec3 leaf=texture2D(oaks,st).rgb;
   float edge=pow(1.-clamp(v.x,0.,1.),3.);
   float etch=0.;
   if(corner && gallery.y<3.58)etch=texture2D(plates,vec2((7.165-gallery.z)/10.382,gallery.y/3.58)).r;
   #if NUM_DIR_LIGHTS>0
    float day=smoothstep(.24,9.,length(directionalLights[0].color));
   #else
    float day=0.;
   #endif
   vec3 silver=mix(leaf*vec3(.89,.977,1.04),vec3(.54,.71,.77),min(1.,etch*1.36));
   outgoingLight=mix(outgoingLight,silver*(.43+.23*edge)*v2NightRadiance,.77*day);
   outgoingLight+=day*vec3(.08,.137,.16)*etch;
   diffuseColor.a=mix(.195,.72+.20*etch+.074*edge,day);
   #include <opaque_fragment>
  `);
 };
 m.customProgramCacheKey=()=>prior()+'|hrc-reflection';
 m.addEventListener('dispose',()=>{picture.dispose();horse.dispose()});
}
