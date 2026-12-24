// Blender face classifications, baked per triangle. No additional draw calls.
// 1 standing seam metal, 2 coursed limestone, 3 shingle tile, 4 water, 5 timber, 6 terrace paving. Frequencies measured in metres.
// Pull fine components out of the colour before their repeats approach Nyquist.
export const FINISH = { rib:.298, panel:1.192, course:.336, intensity:.80 };
export function facadeFinish(m){
  if(!m?.isMeshStandardMaterial || m.userData.faceFinish)return;
  m.userData.faceFinish=true;
  const prior=m.onBeforeCompile,key=m.customProgramCacheKey.bind(m);
  m.onBeforeCompile=(s,r)=>{
    prior.call(m,s,r);
    const varying='\nflat varying float vCladding;\n';
    s.vertexShader='attribute float _finish;'+varying+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvCladding=_finish;');
    const localNoise=`
    float finishHash(vec2 p){
      vec3 q=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
      q+=dot(q,q.yzx+33.33);
      return fract((q.x+q.y)*q.z);
    }
    float finishNoise(vec2 p){
      vec2 i=floor(p),q=fract(p);
      q=q*q*(3.-2.*q);
      return mix(mix(finishHash(i),finishHash(i+vec2(1.,0.)),q.x),
        mix(finishHash(i+vec2(0.,1.)),finishHash(i+1.),q.x),q.y)-.5;
    }
    `;
    s.fragmentShader=localNoise+varying+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
    vec2 poolSlope=vec2(0.);
    bool isBasin=abs(vCladding-4.)<.25;
    {
      vec3 wallPoint=cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz;
      vec3 majorNormal=normalize((vec4(vNormal,0.)*viewMatrix).xyz);
      vec2 dir=normalize(vec2(-majorNormal.z,majorNormal.x)+vec2(.00001));
      float wallU=dot(wallPoint.xz,dir);
      float d=max(abs(dFdx(wallU)),abs(dFdy(wallU)));
      float e=max(abs(dFdx(wallPoint.y)),abs(dFdy(wallPoint.y)));
      float span=max(length(dFdx(wallPoint)),length(dFdy(wallPoint)));
      if(isBasin){
        vec2 t=wallPoint.xz;
        float closeup=1.-smoothstep(.036,.26,span);
        float r=finishNoise(t*vec2(3.7,2.3));
        float v=finishNoise(t.yx*vec2(2.1,4.8)+r);
        float gleam=.5+.5*sin(18.*r+6.*v);
        diffuseColor.rgb*=1.+.24*finishNoise(t*.55)*(1.-smoothstep(.28,1.2,span))
          +closeup*(.16*r+.105*v+.119*gleam*gleam);
        poolSlope=closeup*vec2(r*.164,v*.148);
      }else if(abs(vCladding-5.)<.25){
        float u=abs(majorNormal.y)>.5 ? dot(wallPoint.xz,vec2(.99688,.07894)):wallU;
        float h=abs(majorNormal.y)>.5 ? dot(wallPoint.xz,vec2(-.07894,.99688)):wallPoint.y;
        float fade=1.-smoothstep(.026,.121,span);
        float grain=finishNoise(vec2(u*31.,h*1.72))+finishNoise(vec2(u*17.,h*.57));
        float broad=finishNoise(vec2(u*4.45,h*.349));
        diffuseColor.rgb*=1.+.118*fade*grain+.138*broad*(1.-smoothstep(.091,.28,span));
      }else if(abs(vCladding-6.)<.25){
        vec2 t=mat2(.99688,-.07894,.07894,.99688)*wallPoint.xz/.578;
        vec2 grid=abs(fract(t+.5)-.5);
        float seam=1.-smoothstep(.006,.02+2.1*span,min(grid.x,grid.y));
        diffuseColor.rgb*=1.+(.097*finishNoise(t)-.211*seam)*(1.-smoothstep(.034,.143,span));
      }else if(abs(majorNormal.y)<.2&&vCladding>.5){
        float k=0.;
        if(vCladding<1.5) {
          float w=wallU/${FINISH.rib};
          float phase=6.2831853*w;
          float a=1.-smoothstep(.186,.419,d/${FINISH.rib});
          float b=1.-smoothstep(.072,.22,d/${FINISH.rib});
          float c=1.-smoothstep(.202,.424,d/${FINISH.panel});
          k=a*(.109*sin(phase)-.068*cos(phase))-b*(.095*cos(2.*phase));
          k+=c*(.028*cos(.25*phase)+.021*sin(.5*phase));
        }else if(vCladding>2.5){
          float f=wallPoint.y/.274;
          float a=1.-smoothstep(.116,.43,e/.274);
          float b=1.-smoothstep(.119,.434,d/.366);
          float shingle=wallU/.366+mod(floor(f),2.)*.5;
          k=a*(.079*sin(6.2831853*f)-.056*cos(6.2831853*f)-.069*b*cos(6.2831853*shingle));
        }else{
          float row=wallPoint.y/${FINISH.course};
          float a=1.-smoothstep(.112,.38,e/${FINISH.course});
          float b=1.-smoothstep(.14,.41,d/.685);
          float off=mod(floor(row),2.)*.5;
          float x=wallU/.685+off;
          float bed=1.-smoothstep(.008,.022+e*1.35,abs(fract(row+.5)-.5));
          float head=1.-smoothstep(.008,.015+d*.66,abs(fract(x+.5)-.5));
          k=-a*(.157*bed+b*.122*head);
        }
        diffuseColor.rgb*=1.+k*${FINISH.intensity};
      }
    }`).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
      if(isBasin)roughnessFactor=.17;`)
    .replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
      if(isBasin)metalnessFactor=.13;`)
    .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
      if(isBasin)normal=normalize(normal+mat3(viewMatrix)*vec3(poolSlope.x,0.,poolSlope.y));`);
  };
  m.customProgramCacheKey=()=>key()+'|architectural-cladding-v2';
  m.needsUpdate=true;
}
