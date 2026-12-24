// Reflections across the central city. The field is an orthographic reduction of
// the loaded city's meshes, independent of the camera and of the streaming order.
// R = sqrt(height/369), G = warmth, B = value, A = inverse tree height.
import * as THREE from 'three';
export const COATING = {
  start:[-1536,-2560], extent:[3072,6144], edge:90,
  floor:3.35, bay:2.76, groundGain:.094, treeGain:.094, wallGain:.355,
  skyGain:1.54, amount:1, reach:[280,585], pixel:[.16,.5],
};
let desired=COATING.amount,failures=0,attached=0;
const fields=['skyline','domain-field'].map(name=>({
  name,requested:false,map:{value:null},gain:{value:0},attached:0
}));
function start(field){
  field.attached++;
  if(field.requested)return;
  field.requested=true;
  new THREE.TextureLoader().load(new URL('./north/'+field.name+'.webp',import.meta.url).href,t=>{
    t.colorSpace=THREE.NoColorSpace;t.flipY=false;t.generateMipmaps=false;
    t.minFilter=t.magFilter=THREE.LinearFilter;t.needsUpdate=true;
    field.map.value=t;field.gain.value=desired;window.__v2?.redraw?.();
  },undefined,()=>{failures++;console.warn('Facade heights unavailable',field.name)});
}
export function setStreetMirror(v){
  if(Number.isFinite(v))desired=Math.min(1.5,Math.max(0,v));
  for(const field of fields)field.gain.value=field.map.value?desired:0;
  return {ready:fields.some(f=>f.requested)&&fields.every(f=>!f.requested||f.map.value),
    gain:Math.max(...fields.map(f=>f.gain.value)),attached,failures,
    fields:fields.map(f=>({name:f.name,ready:!!f.map.value,attached:f.attached}))};
}
const f=k=>Number(k).toFixed(5), C=COATING;
const prelude=`
uniform float uCampus;
uniform sampler2D uFacadeMap;
uniform float uFacadeGain;
vec2 fcUV(vec2 p){
  #ifdef DOMAIN_FIELD
   return (p+vec2(0.,13824.))/vec2(3584.,3072.);
  #else
  // One-metre rows across campus. Two-metre rows beyond, continuous at the joins.
  float z = p.y + 1184.;
  return vec2((p.x+1536.)/3072.,(688.+.5*(z+clamp(z,0.,2048.)))/4096.);
  #endif
}
vec4 fcScene(vec2 p){
  vec2 uv=fcUV(p);
  vec4 t=textureLod(uFacadeMap,uv,0.);
  if(any(lessThan(uv,vec2(0.))) || any(greaterThan(uv,vec2(1.)))) return vec4(0.);
  return vec4(369.*t.r*t.r,t.g,t.b,(1.-t.a)*31.875);
}
vec3 fcCoat(vec2 cell){
  vec3 p=fract(vec3(cell.xyx)*vec3(.1031,.1030,.0973));
  p+=dot(p,p.yzx+33.33);
  return fract((p.xxy+p.yzz)*p.zyx);
}
float fcWindow(float v,float w,float blur){
  return 1.-smoothstep(w-blur,w+blur,abs(fract(v)-.5));
}
`;
const mirror=`
{
 vec3 fmView=(vec4(vViewPosition,0.)*viewMatrix).xyz;
 vec3 fmP=cameraPosition-fmView;
 vec3 fmN=normalize((vec4(geometryNormal,0.)*viewMatrix).xyz);
 vec2 fmUV=fcUV(fmP.xz);
 #ifdef DOMAIN_FIELD
  vec2 margin=min(fmUV,1.-fmUV)*vec2(3584.,3072.);
 #else
  vec2 margin=min(fmUV,1.-fmUV)*vec2(${C.extent.map(f).join(',')});
 #endif
 float fmPx=max(length(dFdx(fmP)),length(dFdy(fmP)));
 float fmK=uFacadeGain*smoothstep(0.,${f(C.edge)},min(margin.x,margin.y));
 fmK*=1.-smoothstep(${C.pixel.map(f).join(',')},fmPx);
 fmK*=1.-smoothstep(${C.reach.map(f).join(',')},length(fmView));
 #ifdef AUTO_CLEAR
  fmK*=vClear*(1.-smoothstep(24.,48.,length(fmView)));
 #elif !defined(AUTO_PANE)
  fmK*=1.-smoothstep(.12,.51,abs(fmN.y));
 #endif
 float fmShade=1.;
 #ifdef ARCH_GLASS
  vec3 tangent=normalize(vec3(fmN.z,0.,-fmN.x)+vec3(1.e-7,0.,0.));
  vec2 pane=vec2(dot(fmP,tangent)/1.53,(fmP.y-.25)/3.71);
  vec2 corner=fract(pane)-.5;
  vec3 coat=fcCoat(floor(pane))-.5;
  float clear=1.-smoothstep(.095,.273,fmPx);
  float facet=1.-smoothstep(.045,.16,fmPx);
  vec2 dent=.015*coat.xy*clear+.027*corner*facet*(coat.z<0.?-1.:1.);
  fmN=normalize(fmN+tangent*dent.x+vec3(0.,dent.y,0.));
  fmShade+=.254*coat.z*clear;
 #endif
 vec3 fmDir=reflect(-normalize(fmView),fmN);
 float fmDay=0.;
 vec3 fmSun=vec3(.0,1.,.0);
 #if NUM_DIR_LIGHTS > 0
   fmDay=smoothstep(.2,10.,length(directionalLights[0].color));
   fmSun=(vec4(directionalLights[0].direction,0.)*viewMatrix).xyz;
 #endif
 #if defined(UT_BLUE) && defined(TONE_MAPPING) && defined(USE_ENVMAP) && defined(ENVMAP_TYPE_CUBE_UV)
  float fmEvening=UT_BLUE*(1.-fmDay);
  fmK*=max(fmDay,fmEvening*.946);
 #else
  fmK*=fmDay;
 #endif
 #ifdef UT_DARK
  vec2 within=min(fmP.xz-vec2(-1550.,-1010.),vec2(-168.,409.)-fmP.xz);
  float altitude=smoothstep(4.5,24.,cameraPosition.y)*smoothstep(0.,32.,min(within.x,within.y));
  #if UT_DARK==1
    fmK*=altitude*step(.5,uCampus);
  #endif
 #endif
 if(fmK>.001){
  vec3 start=fmP+fmN*1.11;
  float gap=1.45,prev=.26;
  vec4 sceneHit=vec4(0.);
  bool found=false,plant=false,ground=false;
  for(int i=0;i<19;i++){
   vec3 p=start+fmDir*gap;
   if(p.y<.1){
    ground=true; gap=clamp((.1-start.y)/min(-.00001,fmDir.y),prev,gap);
    break;
   }
   if(p.y>369.)break;
   sceneHit=fcScene(p.xz);
   if(sceneHit.r>p.y){found=true;break;}
   if(sceneHit.a>p.y && p.y>sceneHit.a*.24){found=true;plant=true;break;}
   prev=gap;gap+=1.02+gap*.21;
  }
  vec3 pigment = diffuseColor.rgb + vec3(.007,.011,.016);
  float backing = max(pigment.r,max(pigment.g,pigment.b));
  vec3 coating = mix(vec3(.87,.96,1.),pigment/backing,.41);
  float inc=clamp(dot(normalize(fmView),fmN),0.,1.);
  float fresnel=.78+.76*pow(1.-inc,3.);
  // The sky term already includes the current environment and pane's BRDF.
  vec3 env=reflectedLight.indirectSpecular;
  vec3 sampleLight=env*mix(1.,${f(C.skyGain)},smoothstep(-.055,.12,fmDir.y));
  #if defined(ARCH_GLASS) && defined(USE_ENVMAP) && defined(ENVMAP_TYPE_CUBE_UV)
   // Match the direction and rotation of the visible sky. Use the existing PMREM
   // so the sun and cloud field follow time of day and the user's sky selection.
   vec3 clouds=textureCubeUV(envMap,envMapRotation*fmDir,.086).rgb*envMapIntensity;
   float grade=smoothstep(-.067,.067,fmDir.y);
   vec3 daylight=clouds*mix(vec3(.79,.89,1.),coating,.47)*(.42+.51*pow(1.-inc,4.));
   vec3 low=vec3(.085,.157,.219)*fresnel;
   sampleLight=mix(low,daylight,grade);
  #endif
  #if (defined(AUTO_CLEAR) || defined(AUTO_PANE)) && defined(USE_ENVMAP) && defined(ENVMAP_TYPE_CUBE_UV)
    vec3 skyline=textureCubeUV(envMap,envMapRotation*fmDir,.115).rgb*envMapIntensity;
    sampleLight=mix(vec3(.083,.107,.125),skyline*vec3(.28,.32,.355),smoothstep(-.078,.18,fmDir.y))*(.56+.67*pow(1.-inc,3.));
  #endif
  float nearFade=0.;
  if(found){
   for(int j=0;j<4;j++){
    float d=.5*(prev+gap);
    vec3 q=start+fmDir*d;
    vec4 a=fcScene(q.xz);
    if((plant?a.a:a.r)>q.y)gap=d;else prev=d;
   }
   vec3 p=start+gap*fmDir;
   vec4 d=fcScene(p.xz+fmDir.xz*1.18);
   if(!plant && d.r>p.y)sceneHit=d;
   float warm=smoothstep(.21,.82,sceneHit.g);
   vec3 pal=mix(vec3(.52,.74,.99),vec3(1.06,.74,.55),warm);
   float value=clamp(sceneHit.b,.16,.94);
   float sun=max(.0,dot(-fmDir.xz,fmSun.xz));
   float fade=1.-smoothstep(67.,211.,gap);
   float a=clamp(.024+fmPx*(.59+gap*.012)+gap*.0021,.032,.52);
   float floorBand=fcWindow((p.y-.32)/${f(C.floor)},.298,a);
   float bayBand=fcWindow((p.x+p.z)/${f(C.bay)},.324,a);
   vec3 glazing=mix(vec3(.23,.33,.48),vec3(.55,.68,.81),smoothstep(-.17,.23,fmDir.y));
   vec3 facade=mix(pal*value,glazing*max(.25,value*.69),floorBand*bayBand*fade);
   vec3 radiance=facade*(.38+1.48*sun)*${f(C.wallGain)};
   if(plant) {
    // Reflect light through the upper crown into the darker lower branches.
    // Keep the silhouette partly transmissive. The height map alone can only
    // describe a solid, so add filtered branch-scale variation at the ray hit.
    float elevation=clamp(p.y/max(sceneHit.a,1.),0.,1.);
    vec3 q = p*.91;
    float tuft = dot(sin(q+q.zxy*.37),cos(q.yzx*.87))*.32;
    tuft*=1.-smoothstep(.18,.94,a);
    float shelter = clamp(.27+.52*elevation+.24*tuft,.15,.99);
    radiance = mix(vec3(.27,.36,.37),vec3(.55,.64,.41),shelter)*
      ${f(C.treeGain)}*shelter*(.79+sun);
   }
   float visibility=smoothstep(1.2,3.7,gap)*(1.-smoothstep(105.,246.,gap));
   if(plant)visibility*=.56;
   sampleLight=mix(sampleLight,radiance*coating*fresnel,visibility);
   nearFade=visibility;
  } else if(ground){
   float fade=1.-smoothstep(80.,220.,gap);
   vec3 pavement=vec3(.91,.92,.94)*${f(C.groundGain)};
   sampleLight=mix(sampleLight,pavement*coating*fresnel,fade);
   nearFade=fade;
  }
  #ifdef UT_DARK
    // The city height field ends well inside the far side of the valley.
    // Blend back toward an aerial average where reflected rays leave it.
    float below=1.-smoothstep(-.16,.065,fmDir.y);
    float mid=1.-smoothstep(.028,.24,fmDir.y);
    float wash=altitude*step(1.5,uCampus);
    vec3 average=coating*vec3(.084,.133,.159)*fresnel;
    vec3 haze=average*mix(.69,1.,below)+sampleLight*(.47+.16*below);
    vec3 light=max(sampleLight,haze);
    sampleLight=mix(sampleLight,light,mid*wash);
  #endif
  #if defined(UT_BLUE) && defined(TONE_MAPPING) && defined(USE_ENVMAP) && defined(ENVMAP_TYPE_CUBE_UV)
   // Mirror the dusk sky only above the skyline. The day material uses
   // large constants in its substitute street colors. Replace those
   // values rather than adding them at long exposure.
   if(fmEvening>.001){
    vec3 duskSky=textureCubeUV(envMap,envMapRotation*fmDir,.062).rgb;
    float upper=smoothstep(-.065,.114,fmDir.y);
    vec3 horizon=vec3(.034,.058,.104)*v2NightRadiance;
    vec3 blue=mix(horizon,duskSky*vec3(.73,.892,1.14),upper);
    if(found){
     vec3 q=start+gap*fmDir;
     float illum=fract(sin(dot(floor(q/vec3(3.,3.52,3.)),vec3(19.43,5.73,.917)))*205.12);
     float orange=smoothstep(.874,.991,illum)*(1.-smoothstep(.03,.27,fmPx));
     vec3 block=plant?vec3(.018,.026,.034):vec3(.043,.051,.069)+vec3(.181,.107,.042)*orange;
     blue=mix(blue,block*v2NightRadiance,nearFade);
    }else if(ground)blue=mix(blue,vec3(.029,.039,.058)*v2NightRadiance,nearFade);
    sampleLight=mix(sampleLight,blue*coating*fresnel*fmShade,1.-fmDay);
   }
  #endif
  // Keep the designer-selected glass colour and the nearby blinds.
  float farView=smoothstep(66.,204.,length(fmView));
  float mixAmount=clamp(fmK,0.,1.)*mix(.86,.51,farView);
  #ifdef UT_DARK
   mixAmount=mix(mixAmount,clamp(fmK,0.,1.)*.93,mid*wash);
  #endif
  #ifdef RAPID_GLAZING
    mixAmount*=.51;
  #endif
  #ifdef ARCH_GLASS
   mixAmount=clamp(fmK,0.,1.)*mix(.9,.81,farView);
   sampleLight*=fmShade;
  #endif
  #ifdef AUTO_CLEAR
    float clearF=.065+.524*pow(1.-inc,3.);
    sampleLight=env*.83+sampleLight*clearF;
  #endif
  #ifdef AUTO_PANE
    sampleLight*=.69+.55*pow(1.-inc,3.);
  #endif
  reflectedLight.indirectSpecular=mix(env,sampleLight,mixAmount);
  float clarity=mixAmount*(.13+.19*nearFade);
  #ifdef ARCH_GLASS
   clarity=mixAmount*mix(.36,.68,smoothstep(-.29,.12,fmDir.y));
  #endif
  #ifdef AUTO_CLEAR
   clarity*=.22;
  #endif
  reflectedLight.indirectDiffuse*=1.-clarity;
  reflectedLight.directDiffuse*=1.-clarity;
 }
}
`;
import {ONE_TILE} from './opus/onetile.js';
// one card program for the three kinds of campus glass (opus/onetile.js): what was a different text is now a number. utDark: -1 = the plain
// kind, 0 and 1 = as UT_DARK before; utMirror 0 = no street in this glass
const swap=(s,a,b)=>{if(!s.includes(a))console.warn('[street mirror] text not found',a);return s.replace(a,b);};
const mirrorOne=ONE_TILE?[
 [' #ifdef UT_DARK\n  vec2 within=',' fmK*=utMirror;\n float altitude=0.;\n if(utDark>-.5){\n  vec2 within='],
 ['  float altitude=smoothstep(4.5','  altitude=smoothstep(4.5'],
 ['  #if UT_DARK==1\n    fmK*=altitude*step(.5,uCampus);\n  #endif\n #endif','  if(utDark>.5)fmK*=altitude*step(.5,uCampus);\n }'],
 ['  #ifdef UT_DARK\n    // The city','  float mid=0.,wash=0.;\n  if(utDark>-.5){\n    // The city'],
 ['    float mid=1.-','    mid=1.-'],['    float wash=altitude','    wash=altitude'],
 ['    sampleLight=mix(sampleLight,light,mid*wash);\n  #endif','    sampleLight=mix(sampleLight,light,mid*wash);\n  }'],
 ['  #ifdef UT_DARK\n   mixAmount=mix(mixAmount,clamp(fmK,0.,1.)*.93,mid*wash);\n  #endif','  if(utDark>-.5)mixAmount=mix(mixAmount,clamp(fmK,0.,1.)*.93,mid*wash);'],
].reduce((s,[a,b])=>swap(s,a,b),mirror):mirror;
const raised={value:Number(new URLSearchParams(location.search).get('raised')||0)};
export function streetMirror(m,tile,off=false){   // off: the hook alone, no street in this glass (opus/onetile.js)
  const special=m?.userData.v2_kind==='darkpane'&&tile?.id?.startsWith('t_-');
  const campus=tile?.id?.startsWith('t_-')&&!tile.landscape&&!tile.attachment;
  if(!m?.isMeshStandardMaterial || m.userData.streetMirror || !(off||special||m.userData.v2_kind==='glass'||m.name==='Vehicle finish'||/glass/i.test(m.name)))return;
  const box=tile?.bounds;
  const north=!off && box && box[2]>0 && box[0]<3584 && box[3]>-13824 && box[1]<-10752;
  const field=fields[north?1:0],{map,gain}=field;
  if(north)m.defines={...m.defines,DOMAIN_FIELD:1};
  if(north && !tile.landscape && !tile.attachment && m.name==='glass')
    m.defines={...m.defines,ARCH_GLASS:1};
  if(!off && special && !raised.value)return;
  const dark=!off && campus && raised.value?(special?1:0):-1;
  if(!ONE_TILE && campus && raised.value)m.defines={...m.defines,UT_DARK:special?1:0};
  start(field);attached++;
  if(m.name==='Vehicle finish')m.defines={...m.defines,AUTO_CLEAR:1};
  if(m.name==='Parked glass'||m.name==='Automotive glass')m.defines={...m.defines,AUTO_PANE:1};
  if(m.name==='Rapid glass')m.defines={...m.defines,RAPID_GLAZING:1};
  m.userData.streetMirror=true;
  const prior=m.onBeforeCompile, oldKey=m.customProgramCacheKey.bind(m);
  m.onBeforeCompile=(s,r)=>{
    prior.call(m,s,r);
    if(ONE_TILE){s.uniforms.utDark={value:dark};s.uniforms.utMirror={value:off?0:1};}
    s.uniforms.uCampus=raised;s.uniforms.uFacadeMap=map;s.uniforms.uFacadeGain=gain;
    s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\n'+(ONE_TILE?'uniform float utDark,utMirror;\n':'')+prelude)
     .replace('#include <aomap_fragment>',mirrorOne+'\n#include <aomap_fragment>');
  };
  m.customProgramCacheKey=()=>oldKey()+'|street-mirror-city4'+(north?'n':'c')+(m.defines?.ARCH_GLASS?'a':'');
  m.needsUpdate=true;
}
