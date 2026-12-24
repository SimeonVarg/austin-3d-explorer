// Concrete and soil have different grains. Position them in metres, letting
// mipmaps erase the aggregate before it becomes smaller than the screen.
import * as T from 'three';
const weather={value:null},amount={value:0};
let loading=false;
function onDemand(){
 if(loading)return;
 loading=true;
 new T.TextureLoader().load(new URL('./north/garden.webp',import.meta.url).href,t=>{
   t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=8;
   t.colorSpace=T.NoColorSpace;weather.value=t;amount.value=1;
   window.__v2?.redraw?.();
 });
}
const support='uniform sampler2D stoneGrain; uniform float wearAmount;\n';
const common=`
 vec3 wkPos=cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz;
 vec2 wkUV=wkPos.xz*.128;
 vec3 wkStone=texture2D(stoneGrain,wkUV).rgb;
 vec3 wkBroad=texture2D(stoneGrain,mat2(.331,.13,-.13,.331)*wkUV).rgb;
`;
const trail=`
 vec3 wkVar=vec3(.67,.695,.711)*(1.+(wkStone.r-.46)*1.55+(wkBroad.r-.46)*.69);
 float wkWear=.14*(1.-smoothstep(-4.18,-3.97,wkPos.y));
 diffuseColor.rgb*=mix(vec3(1.),clamp(wkVar-wkWear,.22,1.34),wearAmount);
`;
const soil=`
 vec3 wkDry=vec3(.85,.774,.62)+vec3(.28,.03,-.19)*(wkBroad.g-.53);
 diffuseColor.rgb*=mix(vec3(1.),wkDry*clamp(1.+2.2*(wkStone.g-.50)+.8*(wkBroad.g-.50),.18,1.87),wearAmount);
`;
export function wear(m){
 if(!['bank','concrete'].includes(m.name)||m.userData.wear)return;
 onDemand();m.userData.wear=true;
 const before=m.onBeforeCompile,key=m.customProgramCacheKey.bind(m);
 m.onBeforeCompile=(sh,r)=>{
   before(sh,r);sh.uniforms.stoneGrain=weather;sh.uniforms.wearAmount=amount;
   sh.fragmentShader=support+sh.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\n'+common+(m.name==='bank'?soil:trail));
 };
 m.customProgramCacheKey=()=>key()+'|surface-'+m.name;
}
// Second Street's southern pedestrian deck. The mesh has a single paint
// group shared with the piers, arches and pavement on the opposite bank.
// Express the joints in the survey's local grid, once per fragment.
const deck=`
 vec2 east=vec2(0.961980018,0.273119837);
 vec2 site=wkPos.xz-vec2(-1214.94238,2192.10341);
 float u=dot(east,site);
 float across=dot(vec2(-east.y,east.x),site)+.93-.0391*(u-119.);
 vec2 slab=vec2((u+across*.0391-87.53)/.604,(-across-.024)/.398);
 vec2 px=clamp(fwidth(slab),.0002,1.);
 vec2 gap=abs(fract(slab+.5)-.5);
 vec2 seam=1.-smoothstep(vec2(.008,.012)-px*.67,vec2(.012,.017)+px*.67,gap);
 float line=max(seam.x,seam.y)*(1.-smoothstep(.19,.72,max(px.x,px.y)));
 vec2 cell=floor(slab);
 float tint=fract(sin(dot(cell,vec2(17.41,75.82)))*1432.7)-.5;
 float ageing=clamp(.91+2.15*(wkStone.r-.46)+.72*(wkBroad.r-.46),.42,1.39);
 float rim=smoothstep(.07,.34,-across)*smoothstep(.13,.25,4.81+across);
 vec2 plate=vec2((u-87.7)/1.437,-across-.145);
 float foot=1.-smoothstep(.06,.35,length(vec2((fract(plate.x+.5)-.5)*1.437,plate.y)));
 float mask=step(abs(wkPos.y-.20),.011)*step(-4.82,across)*step(across,.019)*step(87.,u)*step(u,146.);
 vec3 paver=vec3(.153,.148,.135)*ageing*(1.+.35*tint-.55*line)*(.58+.42*rim)*(1.-.53*foot);
 diffuseColor.rgb=mix(diffuseColor.rgb,paver,wearAmount*mask);
`;
const dry={value:0};
export function deckFinish(m,off){   // off: the hook alone (opus/onetile.js): it changes nothing
 if(!m.isMeshStandardMaterial||m.userData.southWalk)return;
 if(off===undefined||!off)onDemand();m.userData.southWalk=true;
 const before=m.onBeforeCompile,key=m.customProgramCacheKey.bind(m);
 m.onBeforeCompile=(sh,r)=>{
   before.call(m,sh,r);sh.uniforms.stoneGrain=weather;sh.uniforms.wearAmount=off?dry:amount;
   sh.fragmentShader=support+sh.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\n'+(off===undefined?common+deck:'if(wearAmount>.001){'+common+deck+'}\n'));
 };
 m.customProgramCacheKey=()=>key()+'|walkway-2nd';
}
