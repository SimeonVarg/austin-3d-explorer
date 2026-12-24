// Furnished commercial ground floors. The glass keeps its original outdoor
// reflection and pane bow. Three orthographic layers of our Blender rooms
// sit behind it. All positions, including the direction of a continuous
// run of windows, are functions of the facade and the measured storey.
import * as THREE from 'three';
import {PHONE_QUERY} from './look.js';
import profiles from './room-uses.js';

export const INTERIOR={
  near:47,far:141, minimumIncidence:.13, fullIncidence:.69,
  depth:[4.86,2.67,1.12], intensity:1, day:.245, night:.42
};
const query=new URLSearchParams(location.search);
const mode=query.get('interiors');
const enabled=(mode==='1'||mode==='test')&&!matchMedia(PHONE_QUERY).matches;
const atlas={value:null},strength={value:0};
let started=false,loaded=false,attached=0,failed=false,vertexBytes=0;
let wanted=mode==='1'?INTERIOR.intensity:0;
export function setInteriors(value) {
  if(Number.isFinite(value))wanted=Math.min(1,Math.max(0,value));
  strength.value=loaded?wanted:0;
  return {ready:loaded,gain:strength.value,attached,vertexBytes,failed};
}
function start() {
  if(started)return;
  started=true;
  new THREE.TextureLoader().load(new URL('./north/rooms.webp',import.meta.url).href,t=>{
    t.colorSpace=THREE.SRGBColorSpace;
    t.flipY=true;t.minFilter=THREE.LinearMipmapLinearFilter;
    t.magFilter=THREE.LinearFilter;t.generateMipmaps=true;
    t.needsUpdate=true;atlas.value=t;loaded=true;
    setInteriors();window.__v2?.redraw?.();
  },undefined,()=>{failed=true;console.warn('Shop displays unavailable')});
}
const f=v=>Number(v).toFixed(5);
const varying='\nflat varying vec4 roomShape;\n';
const support=varying+`
uniform sampler2D roomSheet;
uniform float roomStrength;
float frontageWeight(vec3 at,vec3 plane){
  float incidence=abs(dot(plane,normalize(cameraPosition-at)));
  float visibility=smoothstep(${f(INTERIOR.minimumIncidence)},${f(INTERIOR.fullIncidence)},incidence)*(1.-smoothstep(.022,.098,abs(plane.y)));
  float size=max(length(dFdx(at)),length(dFdy(at)));
  float reach=length(cameraPosition-at);
  return step(.5,roomShape.x)*roomStrength*visibility*smoothstep(.01,.145,at.y)*
      (1.-smoothstep(${f(INTERIOR.near)},${f(INTERIOR.far)},reach))*
      (1.-smoothstep(.059,.145,size))*
      (1.-smoothstep(roomShape.z-.145,roomShape.z+.09,at.y));
}
vec4 roomSlice(float layer,float row,vec2 uv,float level) {
  // Equal end treatment on successive bays avoids a visible texture jump.
  float section=floor(uv.x);
  float reverse=mod(section,2.);
  float x=mix(fract(uv.x),1.-fract(uv.x),reverse);
  float choice=fract(section*.681+roomShape.y*.314);
  // A campus store has both textbook stacks and a clothing department.
  if(row>8.5)row=choice<.33?2.:3.;
  if(row>7.5)row=choice<.38?7.:6.;
  if(row==1. && choice<.36)row=0.;
  vec2 tile=(vec2(24.,30.)+vec2(x,clamp(uv.y,0.,1.))*vec2(720.,324.))/vec2(768.,384.);
  vec2 st=(vec2(layer,row)+tile)/vec2(3.,8.);
  vec4 surface=textureLod(roomSheet,st,level);
  float trim=smoothstep(.0,.066,min(x,1.-x));
  float bounce=.68+.32*smoothstep(.0,.28,uv.y);
  float vignette=layer<.5?(.69+.24*trim)*(.58+.31*choice)*bounce:1.;
  surface.rgb*=vignette;
  // Light the displays warmer than the daylight caught by the pane.
  if(row==3. && roomShape.x>9.5)surface.rgb*=vec3(.86,.53,.36);
  if(row==3. || row==6. || row==7.)surface.rgb*=.8;
  return surface;
}
`;
const lamps=`
{
 vec3 indoorsEye=(vec4(vViewPosition,0.)*viewMatrix).xyz;
 vec3 windowAt=cameraPosition-indoorsEye;
 vec3 wall=normalize((vec4(vNormal,0.)*viewMatrix).xyz);
 if(dot(wall,indoorsEye)<0.)wall=-wall;
 float incoming=frontageWeight(windowAt,wall);
 // The recessed glazing behind the two columns at 812 W 23rd.
 // A 3.3 m soffit blocks most of the sky above the glass. Trace the
 // reflected ray to its outer edge. The storefront next door is flush.
 vec2 entry=windowAt.xz+vec2(695.77597,218.52092);
 vec2 along=vec2(.9969849,.0775956);
 vec2 front=vec2(-along.y,along.x);
 vec2 door=vec2(dot(entry,along),dot(entry,front));
 if(door.x>20.89&&door.x<43.21&&abs(door.y-53.11)<.14&&
    windowAt.y<5.61&&abs(wall.y)<.03&&abs(dot(wall.xz,front))>.993){
   vec3 ray=reflect(-normalize(indoorsEye),wall);
   float yLip=windowAt.y+3.33*ray.y/max(.04,dot(front,ray.xz));
   float blocked=smoothstep(5.21,6.15,yLip);
   float falloff=1.-smoothstep(90.,164.,length(indoorsEye));
   float spec=mix(1.,mix(.285,.07,blocked),falloff);
   reflectedLight.indirectSpecular*=spec;
   reflectedLight.indirectDiffuse*=mix(1.,.29,falloff);
   reflectedLight.directDiffuse*=mix(1.,.37,falloff);
   totalEmissiveRadiance*=mix(1.,.425,falloff);
 }
 float footprint=max(length(dFdx(windowAt)),length(dFdy(windowAt)));
 if(incoming>.002 && windowAt.y>.013){
   vec2 east=normalize(vec2(-wall.z,wall.x));
   float angle=clamp(dot(wall,normalize(indoorsEye)),.001,1.);
   float through=max(dot(indoorsEye,wall),.11);
   vec2 slope=-vec2(dot(indoorsEye.xz,east),indoorsEye.y)/through;
   float roomTop=roomShape.z,base=.037;
   float depthScale=.93+.11*fract(roomShape.y*.078);
   float height=roomTop-base;
   float wide=9.93+.9*fract(roomShape.y*.263);
   float farSide=${f(INTERIOR.depth[0])}*depthScale;
   float panel=roomShape.x-1.;

   vec2 start=vec2(dot(windowAt.xz,east)+roomShape.y*.854,windowAt.y-base);
   float hit=max(0.,min(farSide,slope.y>0.?(height-start.y)/max(.00001,slope.y):-start.y/min(-.00001,slope.y)));
   vec2 point=start+hit*slope;
   vec2 dimensions=vec2(wide,height);
   float lod=clamp(log2(max(.9,footprint*85./max(.29,angle))),0.,4.15);
   vec3 col;
   if(hit>=farSide-.0005) {
     col=roomSlice(0.,panel,point/dimensions,lod).rgb;
     col*=.72+.28*smoothstep(.1,1.2,point.y);
   } else if(point.y>height-.05){
     float lamps=1.-smoothstep(.084,.135+footprint,abs(fract(point.x/2.5)-.5));
     lamps*=1.-smoothstep(.06,.115+footprint,abs(fract(hit/1.88)-.5));
     col=mix(vec3(.091,.079,.062),vec3(1.,.87,.605),lamps);
     col*=.93-.20*smoothstep(0.,4.,hit);
   } else {
     float pitch=.634;
     vec2 seam=abs(fract(vec2(point.x,hit)/pitch)-.5);
     float joint=(1.-smoothstep(.01,.021+footprint,min(seam.x,seam.y)))*
                  (1.-smoothstep(.012,.056,footprint));
     col=mix(vec3(.205,.182,.14),vec3(.09,.087,.079),smoothstep(.14,4.1,hit))*(1.-.23*joint);
     col*=1.-.38*(1.-smoothstep(.04,.83,abs(hit-2.64)));
   }
   for(int k=1;k<=2;k++){
     float d=depthScale*(k==1?${f(INTERIOR.depth[1])}:${f(INTERIOR.depth[2])});
     if(d<hit){
       vec2 coord=(start+slope*d)/dimensions;
       vec4 surface=roomSlice(float(k),panel,coord,lod);
       float occ=surface.a*smoothstep(0.,.036+footprint,hit-d);
       col=mix(col,surface.rgb,occ);
     }
   }
   float day=0.;
   #if NUM_DIR_LIGHTS > 0
     day=smoothstep(.08,3.8,length(directionalLights[0].color));
   #endif
   float depthGain=mix(${f(INTERIOR.night)},${f(INTERIOR.day)},day);
   float lit=.76+.32*fract(roomShape.y*.671);
   // A soft contact line along the bottom of a facade and a darker head.
   float edge=smoothstep(-.015,.27,windowAt.y)*(1.-.34*smoothstep(height-.42,height,start.y));
   float transmission=incoming*lit*edge;
   // Ground-floor units in strong daylight are darker at the back.
   transmission*=1.-.12*day*(1.-angle);
   col*=mix(vec3(1.),vec3(1.,.945,.839),1.-day);
   reflectedLight.directDiffuse*=1.-.78*incoming;
   reflectedLight.indirectDiffuse*=1.-.61*incoming;
   reflectedLight.indirectSpecular*=1.-.115*incoming;
   totalEmissiveRadiance+=transmission*col*depthGain*v2NightRadiance*mix(1.48,1.,smoothstep(.002,.27,v2NightRadiance))*vec3(1.,.972,.935);
 }
}
`;
export function fitInteriors(mesh,def){
  if(!enabled||!Object.hasOwn(profiles,def.id))return;
  const m=mesh.material;
  if(!m?.isMeshStandardMaterial || m.userData.roomInterior)return;
  if(!(m.userData.v2_kind==='glass'||/glass/i.test(m.name))||/rail|balustr|skylight/i.test(m.name))return;
  const ids=mesh.geometry.getAttribute('_building');
  if(!ids)return;
  const pack=profiles[def.id],map=def.buildings.map(s=>pack[s]);
  const data=new Uint8Array(ids.count*4);
  let n=0;
  for(let i=0;i<ids.count;i++){
    const use=map[ids.getX(i)];
    if(!use)continue;
    data.set(use,4*i);n++;
  }
  if(!n)return;
  mesh.geometry.setAttribute('streetRoom',new THREE.BufferAttribute(data,4,false));
  vertexBytes+=data.byteLength;
  start();attached++;roomsOn(m);
}
// (the hook alone: without the numbers of rooms it draws none, opus/onetile.js)
export function roomsOn(m){
  if(m.userData.roomInterior)return;
  m.userData.roomInterior=true;
  const previous=m.onBeforeCompile,key=m.customProgramCacheKey.bind(m);
  m.onBeforeCompile=(s,r)=>{
    previous.call(m,s,r);
    s.uniforms.roomSheet=atlas;s.uniforms.roomStrength=strength;
    s.vertexShader='attribute vec4 streetRoom;'+varying+s.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\n roomShape=vec4(streetRoom.xy,streetRoom.z/48.,streetRoom.w/255.);');
    s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\n'+support)
      .replace('if(fac>.001 && abs(wallN.y)<.04){','fac*=1.-frontageWeight(pg,wallN); if(fac>.001 && abs(wallN.y)<.04){')
      .replace('#include <aomap_fragment>',lamps+'\n#include <aomap_fragment>');
  };
  m.customProgramCacheKey=()=>key()+'|parallax-layers-2';
  m.needsUpdate=true;
}
