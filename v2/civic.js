import {creekLight} from './creek-light.js';
import {wear} from './walkway.js';
// Measured coursed stone with a continuous height field. The running bond is
// generated in metres and filtered by the GPU, independent of the lighting.
import * as THREE from 'three';
const block={value:null},ready={value:0};
let requested=false;
function texture(){
  if(requested)return;
  requested=true;
  new THREE.TextureLoader().load(new URL('./north/ashlar.webp',import.meta.url).href,t=>{
    t.wrapS=t.wrapT=THREE.RepeatWrapping;
    t.colorSpace=THREE.NoColorSpace;t.anisotropy=6;
    block.value=t;ready.value=1;window.__v2?.redraw?.();
  });
}
const v='varying vec3 civicP; varying vec3 civicN;\n';
const c=`
vec3 civicNormal=normalize(civicN);
vec2 civicT=abs(civicNormal.y)<.75 ? vec2(dot(civicP.xz,normalize(vec2(-civicNormal.z,civicNormal.x))),civicP.y) : civicP.xz;
float civicSize=max(length(dFdx(civicP)),length(dFdy(civicP)));
`;
const surface=`
vec2 ashUv=civicT*.125;
vec3 course=texture2D(civicAshlar,ashUv).rgb;
vec3 broad=texture2D(civicAshlar,ashUv.yx*.269+.36).rgb;
float faceAge=clamp(.87+.13*smoothstep(-2.,4.7,civicP.y),.75,1.);
// Limestone around the reading room windows. Retain the dressed faces
// and coarse split faces as separate values in the same eight metre tile.
// A very broad variation breaks the repeat without tilting the mortar lines.
float grit=course.r-.51;
float age=broad.g-.5;
float tan=course.g-.50;
float stripe=smoothstep(.026,.136,abs(grit));
float vol=clamp(.906+grit*3.74+age*.65-.044*stripe,.31,1.59);
vec3 variation=vec3(1.012,.974,.941)+vec3(.23,-.12,-.83)*tan;
float glaze=clamp(.0012/max(.001,civicSize),0.,1.);
float mineral=mix(1.,.885+.235*course.b,glaze);
diffuseColor.rgb*=mix(vec3(1.),variation*vol*faceAge*mineral,civicReady);
`;
const relief=`
// Derivative of an irregular height field, using the view-space surface basis.
vec3 du=dFdx(-vViewPosition),dv=dFdy(-vViewPosition);
vec3 uAcross=cross(dv,normal),vAcross=cross(normal,du);
float signedArea=dot(du,uAcross);
vec3 relief=(dFdx(course.b)*uAcross+dFdy(course.b)*vAcross)*sign(signedArea);
normal=normalize(normal-.028*civicReady*relief/max(.0000005,abs(signedArea)));
`;
const wood=`
float grain=1.-smoothstep(.003,.029,civicSize);
float board=sin(civicT.x*19.48+.24*sin(civicT.y*.79));
float joint=1.-smoothstep(.0,.14+min(1.,civicSize*8.),abs(board));
diffuseColor.rgb*=.93+.055*board-.31*joint*(1.-smoothstep(.025,.15,civicSize))+.08*grain*sin(civicT.x*159.+sin(civicT.y*2.));
`;
const lapJoint=`
float pitch=(civicP.y-3.54)/.33;
float fw=min(.94,max(.001,fwidth(pitch)));
float recess=abs(fract(pitch+.5)-.5);
float dark=1.-smoothstep(.023-.56*fw,.031+.56*fw,recess);
float lip=1.-smoothstep(.015-.43*fw,.026+.43*fw,abs(fract(pitch+.443)-.5));
float scale=1.-smoothstep(.26,.94,fw);
diffuseColor.rgb*=.84+scale*(.19*lip-.63*dark+.032*sin(floor(pitch)*137.4));
`;
export function civicFinish(m){
 wear(m);creekLight(m);
 const ash=m.name==='ashlar',timber=m.name==='timber';
 if(!(ash||timber||m.name==="lap")||m.userData.civic)return;
 m.userData.civic=true;
 if(ash)texture();
 const old=m.onBeforeCompile, key=m.customProgramCacheKey.bind(m);
 m.onBeforeCompile=(sh,r)=>{
  old(sh,r);
  sh.vertexShader=v+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ncivicP=(modelMatrix*vec4(transformed,1.)).xyz; civicN=(vec4(transformedNormal,0.)*viewMatrix).xyz;');
  sh.fragmentShader=v+(ash?'uniform sampler2D civicAshlar; uniform float civicReady;\n':'')+sh.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\n'+c+(ash?surface:timber?wood:lapJoint));
  if(ash){
   sh.uniforms.civicAshlar=block;sh.uniforms.civicReady=ready;
   sh.fragmentShader=sh.fragmentShader.replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n'+relief);
  }
 };
 m.customProgramCacheKey=()=>key()+'|civic2-'+m.name;
}
