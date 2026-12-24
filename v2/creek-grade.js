// The streamed 3D creek bed replaces this patch of the street-level ground.
// Never leave a hole if the creek model failed to load or has been discarded.
const url=new URLSearchParams(location.search);
const use=url.get('north')==='1'&&url.get('library')==='1'&&url.get('bank')!=='0';
const live={value:0};
export function syncBed(states){
  if(!use)return;
  const part=states.get('library_bank')?.full;
  live.value=part?.visible&&part?.parent ? 1 : 0;
}
export function creekCut(material){
  if(!use||material.userData.basin)return;
  material.userData.basin=true;
  const before=material.onBeforeCompile,key=material.customProgramCacheKey.bind(material);
  material.onBeforeCompile=(sh,r)=>{
    before(sh,r);
    sh.uniforms.creekActive=live;
    sh.fragmentShader='uniform float creekActive;\n'+sh.fragmentShader.replace('#include <clipping_planes_fragment>',`#include <clipping_planes_fragment>
      if(creekActive>.5){
        vec2 q=cameraPosition.xz-(vec4(vViewPosition,0.)*viewMatrix).xz-vec2(-1214.94238,2192.10341);
        vec2 uvC=mat2(.96198,-.27312,.27312,.96198)*q;
        if(uvC.x>52.2 && uvC.x<129.8 && uvC.y>0.55 && uvC.y<72.1) discard;
      }`);
  };
  material.customProgramCacheKey=()=>key()+'|shoal-cut';
}
