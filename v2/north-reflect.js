// A single height and facade lookup shared by the central districts.
// R = sqrt(altitude/369m), G = warm/cool, B = facade luminance.
// Use the reflection vector after pane bow and tilt. The reflected silhouette
// is independent of camera visibility and which building tiles have loaded.
import * as THREE from 'three';
const lookup={value:null}, strength={value:1};
export function mirrorStrength(value) {
  if (Number.isFinite(value)) strength.value=Math.max(0,Math.min(1,value));
  return !!lookup.value;
}
let requested=false;
function load() {
  if(requested)return;
  requested=true;
  const tex=new THREE.TextureLoader().load(new URL('./north/blocks.png',import.meta.url).href,
    t=>{lookup.value=t;},undefined,()=>console.warn('[north] reflection lookup unavailable'));
  tex.flipY=false;
  tex.colorSpace=THREE.NoColorSpace;
  tex.minFilter=tex.magFilter=THREE.LinearFilter;
  tex.generateMipmaps=false;
}
const field = `
uniform sampler2D uNorthBlock;
uniform float uMirrorStrength;
vec2 mirrorCoord(vec2 xz) {
  return (xz+vec2(2240.,2048.))/vec2(4480.,5824.);
}
vec3 blockAt(vec2 xz) {
  vec3 p=textureLod(uNorthBlock,mirrorCoord(xz),0.).rgb;
  p.x=369.*p.x*p.x;
  return p;
}
`;
const mirror = `
{
  vec3 mrNormal=normalize((vec4(geometryNormal,0.)*viewMatrix).xyz);
  vec3 mrEye=(vec4(vViewPosition,0.)*viewMatrix).xyz;
  vec3 mrP=cameraPosition-mrEye;
  vec2 mrUV=mirrorCoord(mrP.xz);
  vec2 mrEdge=min(mrUV,1.-mrUV);
  float mrPixel=max(length(dFdx(vViewPosition)),length(dFdy(vViewPosition)));
  float mrGain = uMirrorStrength*(1.-smoothstep(.23,.60,mrPixel))*(1.-smoothstep(235.,560.,length(mrEye)));
  mrGain *= smoothstep(.008,.063,min(mrEdge.x,mrEdge.y));
  vec3 mrDir = reflect(-normalize(mrEye),mrNormal);
  if (mrGain>.002 && abs(mrNormal.y)<.37 && mrDir.y<.87) {
    vec3 mrStart=mrP+mrNormal*1.84;
    float mrS=2.2, mrPrev=.12;
    vec3 mrData=vec3(0.);
    bool mrHit=false;
    for (int i=0;i<18;i++) {
      vec3 p=mrStart+mrDir*mrS;
      if (p.y<.2) break;
      mrData=blockAt(p.xz);
      if(mrData.r>p.y) {mrHit=true;break;}
      mrPrev=mrS;
      mrS+=1.36+.20*mrS;
    }
    if(mrHit) {
      // Locate the near face between steps. Sample the finish inside the
      // perimeter so a half-occupied edge does not read as a dark facade.
      for(int i=0;i<3;i++){
        float d=.5*(mrPrev+mrS);
        vec3 p=mrStart+mrDir*d;
        if(blockAt(p.xz).r>p.y)mrS=d;else mrPrev=d;
      }
      vec3 p=mrStart+mrDir*mrS;
      vec3 deeper=blockAt(p.xz+mrDir.xz*1.6);
      if(deeper.x>mrData.x)mrData=deeper;
      vec3 palette=mix(vec3(.58,.79,1.05),vec3(1.16,.90,.67),smoothstep(.21,.79,mrData.g));
      float level=clamp((mrData.b-.26)*1.57,.02,.98);
      float part=abs(fract(p.y/3.42)-.54);
      float fw=clamp(.021+.0028*mrS+mrPixel*.49,.025,.45);
      float crossbar=smoothstep(.29-fw,.29+fw,part);
      float lit=.5;
      #if NUM_DIR_LIGHTS > 0
        vec3 sunDir=(vec4(directionalLights[0].direction,0.)*viewMatrix).xyz;
        lit=max(0.,dot(normalize(-mrDir.xz),sunDir.xz));
      #endif
      // Attenuate the sky when the ray meets masonry. A ray toward the
      // ground sees sunlit walls as well as the dark ground environment.
      float variation=.64+.36*crossbar;
      float nearWall=smoothstep(1.8,5.6,mrS)*(1.-smoothstep(93.,237.,mrS));
      float daylight=.0;
      #if NUM_DIR_LIGHTS > 0
        daylight=smoothstep(.005,1.1,length(directionalLights[0].color));
      #endif
      vec3 tone=palette*(.155+.415*level+.269*lit)*variation;
      float sky=smoothstep(-.03,.065,mrDir.y);
      vec3 dim=reflectedLight.indirectSpecular*tone;
      vec3 bounced=reflectedLight.indirectSpecular*(.59+tone*1.8)
        +palette*daylight*variation*(.007+.012*level+.024*lit)*(.36+clamp(material.specularColor.g*3.,.0,.78));
      float weight=mrGain*nearWall*.887;
      reflectedLight.indirectSpecular=mix(reflectedLight.indirectSpecular,mix(bounced,dim,sky),weight);
    }
  }
}
`;
export function districtMirror(m) {
  if(!m?.isMeshStandardMaterial || m.userData.cityReflection || !/glass/i.test(m.name))return;
  load();
  m.userData.cityReflection=true;
  const prev=m.onBeforeCompile, key=m.customProgramCacheKey.bind(m);
  m.onBeforeCompile=(s,r)=>{
    prev.call(m,s,r);
    s.uniforms.uNorthBlock=lookup; s.uniforms.uMirrorStrength=strength;
    s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\n'+field)
      .replace('#include <aomap_fragment>',mirror+'\n#include <aomap_fragment>');
  };
  m.customProgramCacheKey=()=>key()+'|north-blocks-1';
  m.needsUpdate=true;
}
