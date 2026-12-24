// Directional diffuse view obstruction, one filtered volume read per wall.
// Field axes are east, south, altitude. Values face E,S,W,N respectively.
const light={value:0},volume={value:null};
let loading=false;
function load(T){
 if(loading)return;
 loading=true;
 fetch(new URL('./north/wall-sky.bin.gz',import.meta.url)).then(async r=>{
  if(!r.ok)throw Error('Wall sky '+r.status);
  const input=await r.arrayBuffer();
  const buf=new Uint8Array(input)[0]===31?await new Response(new Blob([input]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer():input;
  if(buf.byteLength!==512*1024*12*4)throw Error('Wall sky layout');
  const tex=new T.Data3DTexture(new Uint8Array(buf),512,1024,12);
  tex.format=T.RGBAFormat;tex.type=T.UnsignedByteType;
  tex.minFilter=tex.magFilter=T.LinearFilter;tex.unpackAlignment=1;tex.needsUpdate=true;
  globalThis.__lean?.picture(tex);volume.value=tex;light.value=Number(new URLSearchParams(location.search).get('wallsky'));
  window.__v2?.redraw?.();
 }).catch(e=>console.warn('Wall exposure',e.message));
}
const apply=`
#if NUM_DIR_LIGHTS > 0
{
 vec3 wsN=inverseTransformDirection(geometryNormal,viewMatrix);
 float weight=1.-smoothstep(.24,.91,abs(wsN.y));
 if(weight>.001&&skyMix>0.){
   vec2 axis=normalize(wsN.xz);
   vec3 wsP=cameraPosition+(vec4(geometryPosition,0.)*viewMatrix).xyz;
   vec2 uv=(wsP.xz+axis*4.15+vec2(1536.,2560.))/vec2(3072.,6144.);
   vec2 safe=min(uv,1.-uv);
   float inside=smoothstep(.0,.025,min(safe.x,safe.y));
   float slice=sqrt(max(4.,wsP.y+3.))-2.;
   vec4 o=texture(wallSky,vec3(uv,(slice+.5)/12.));
   vec4 d=max(vec4(axis,-axis),vec4(0.));
   float attenuation=dot(o,d*d);
   float day=smoothstep(.02,2.8,length(directionalLights[0].color));
   float fc=inside*weight*day*(1.-smoothstep(146.,194.,wsP.y));
   float a=min(.73,skyMix*attenuation*fc);
   reflectedLight.indirectDiffuse*=1.-a*vec3(.82,.90,1.);
   reflectedLight.indirectSpecular*=1.-.16*a;
 }
}
#endif
`;
const none={value:0};
export function skyWindow(T,m,off=false){   // off: the hook alone, it changes nothing (opus/onetile.js)
 if(!m?.isMeshStandardMaterial||m.userData.skyWall||!off&&(m.transparent||m.userData.v2_kind==='glass'||/glass|window|water/i.test(m.name)))return;
 load(T);
 const prev=m.onBeforeCompile,k=m.customProgramCacheKey.bind(m);
 m.onBeforeCompile=(s,r)=>{
  prev.call(m,s,r);
  s.uniforms.wallSky=volume;s.uniforms.skyMix=off?none:light;
  s.fragmentShader='uniform highp sampler3D wallSky;uniform float skyMix;\n'+s.fragmentShader
   .replace('#include <aomap_fragment>',apply+'\n#include <aomap_fragment>');
 };
 m.customProgramCacheKey=()=>k()+'|wallSky0';
 m.userData.skyWall=true;m.needsUpdate=true;
}
