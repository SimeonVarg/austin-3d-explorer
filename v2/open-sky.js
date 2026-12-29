// Direct light still follows the sun and shadow maps. This field stores the
// share of diffuse light blocked by the low horizon, plus surveyed turf.
// One lookup is shared by aerial, sidewalk, kerb and road materials.
import * as T from 'three';
const q=new URLSearchParams(location.search);
const option=q.get('horizon');
const active=q.get('north')==='1' && (option==='1'||option==='test');
const sky={value:null},strength={value:0};
let current=option==='1'?1:0,started=false,failed=false;
export function setHorizon(v){
 if(Number.isFinite(v))current=T.MathUtils.clamp(v,0,1.45);
 strength.value=sky.value?current:0;
 return {ready:Boolean(sky.value),failed,gain:strength.value};
}
async function load(){
 if(started)return;
 started=true;
 try{
  const r=await fetch(new URL(q.get('opus')==='1'?'./opus/open-sky.bin.gz':'./north/open-sky.bin.gz',import.meta.url))   // (opus: without the shade of torn down buildings, lanes/creek/sky.py);
  if(!r.ok)throw new Error('open sky field unavailable');
  let b=new Uint8Array(await r.arrayBuffer());
  if(b[0]===31&&b[1]===139)b=new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  if(b.length!==3072*4096*2)throw new Error('unexpected open sky dimensions');
  const tex=new T.DataTexture(b,3072,4096,T.RGFormat,T.UnsignedByteType);
  tex.minFilter=T.LinearMipmapLinearFilter;tex.magFilter=T.LinearFilter;
  tex.colorSpace=T.NoColorSpace;tex.generateMipmaps=true;tex.flipY=false;tex.needsUpdate=true;
  globalThis.__lean?.picture(tex);sky.value=tex;setHorizon();window.__v2?.redraw?.();
 }catch(e){failed=true;console.warn('Street lighting',e.message)}
}
const header=`
uniform sampler2D openSkyMap;
uniform float openSkyK;
uniform float groundDay;
vec2 skyUV(vec2 point){
 float z=point.y+1184.;
 return vec2((point.x+1536.)/3072.,(688.+.5*(z+clamp(z,0.,2048.)))/4096.);
}
float patchNoise(vec2 u){
 vec2 i=floor(u),s=fract(u);s=s*s*(3.-2.*s);
 vec4 x=vec4(i.x,i.x+1.,i.x,i.x+1.);
 vec4 z=vec4(i.y,i.y,i.y+1.,i.y+1.);
 vec4 p=fract(x*.1031+z*.13787);
 p=fract((p*p*43.2+3.11)*p);
 return mix(mix(p.x,p.y,s.x),mix(p.z,p.w,s.x),s.y);
}
`;
const sample=`
 vec3 streetAt=cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz;
 vec2 streetUV=skyUV(streetAt.xz);
 float bandK=openSkyK*smoothstep(0.,.021,min(min(streetUV.x,streetUV.y),min(1.-streetUV.x,1.-streetUV.y)));
 bandK*=1.-smoothstep(1100.,2190.,length(vViewPosition));
 vec2 exposureMap=texture2D(openSkyMap,streetUV).rg;
 float occlusionK=clamp(bandK*exposureMap.r,0.,.94);
 float patchFoot=max(length(dFdx(streetAt.xz)),length(dFdy(streetAt.xz)));
 float irregular=(patchNoise(streetAt.xz*.116)-.5)*(1.-smoothstep(1.8,6.,patchFoot));
 float speck=(patchNoise(streetAt.zx*1.51)-.5)*(1.-smoothstep(.11,.61,patchFoot));
`;
const ground=`
 float turfWeight=bandK*smoothstep(.11,.87,exposureMap.g)*smoothstep(42.,112.,length(vViewPosition));
 vec3 turf=vec3(.029,.044,.015)*clamp(1.+1.16*irregular+.73*speck,.38,1.82);
 diffuseColor.rgb=mix(diffuseColor.rgb,turf,clamp(turfWeight*.78,0.,.95));
 diffuseColor.rgb*=1.+bandK*(.31*irregular+.16*speck-.065);
`;
// (Dec 26, Claude Opus 5.6) ?opus=1: the painted ground (opus/surface.js) knows every lawn and pitch and says so in opKind. The turf
// of the older survey lay over it in patches with a net of dark cells, and hid 78 % of the white lines on the pitches: there it is off.
const painted=ground.replace('float turfWeight=bandK*','float mapped=smoothstep(.3,.5,opKind);'+'\n float turfWeight=(1.-mapped)*bandK*')
 .replace('1.+bandK*(','1.+(1.-.8*mapped)*bandK*(');
const hardscape=`
 diffuseColor.rgb*=1.+bandK*(.25*irregular+.17*speck-.046);
`;
const light=`
 { float paintK=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722)),paintHi=max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b)),grey=1.-smoothstep(.18,.45,(paintHi-min(diffuseColor.r,min(diffuseColor.g,diffuseColor.b)))/max(paintHi,.001)),pale=smoothstep(.035,.10,paintK),fill=mix(1.12,mix(1.45,1.,pale),grey);
 reflectedLight.indirectDiffuse*=max(vec3(.21),1.-vec3(.948,.902,.851)*occlusionK)*mix(vec3(1.),mix(vec3(1.02,1.,.96),mix(vec3(1.07,1.,.86),vec3(1.03,1.,.945),pale),grey)*fill,groundDay*GROUND_OWN);
 float shine=mix(1.,.25/mix(1.,.25,1.-GROUND_OWN),groundDay);
 reflectedLight.indirectSpecular*=shine*(1.-.53*occlusionK);reflectedLight.directSpecular*=shine; }
`;
const dark={value:0};
// (Dec 28) This city's asphalt is painted 4 times darker than real asphalt, so its gloss was 4 times too strong: towards a low sun the road
// went pale beige. By day the ground keeps a quarter of the gloss (as trees, roofs and models do), and shade gets the light that sunny walls
// and paving throw back: more on dark asphalt, less on pale walks and lawns. 0 after sunset: the night stays as it is. ?groundlight=0 = as before.
export const groundDay={get value(){return q.get('groundlight')==='0'?0:1-(globalThis.__hours?.hour.night??0)}};
export function pavementSky(m,land=false,off=false){   // off: the hook alone (street_near.js, one program for all paving)
 if(!active||m.userData.openSky)return;
 load();m.userData.openSky=true;
 const fn=m.onBeforeCompile,key=m.customProgramCacheKey.bind(m);
 m.onBeforeCompile=(s,r)=>{
  fn.call(m,s,r);
  s.uniforms.openSkyMap=sky;s.uniforms.openSkyK=off?dark:strength;s.uniforms.groundDay=off?dark:groundDay;
  s.fragmentShader=header+s.fragmentShader
   .replace('#include <roughnessmap_fragment>',sample+(land?(/float opKind/.test(s.fragmentShader)?painted:ground):hardscape)+'\n#include <roughnessmap_fragment>')
   .replace('#include <aomap_fragment>','#include <aomap_fragment>\n'+light.replaceAll('GROUND_OWN',/float hzM = mix/.test(s.fragmentShader)?'(1.-hzW)':'1.'));   // hzW: the far land has its own light and gloss (opus/horizon.js)
 };
 m.customProgramCacheKey=()=>key()+'|pavement-visibility-'+land;
}
