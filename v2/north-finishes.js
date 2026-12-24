// Private study. Scene coordinates are in metres, with a flat ground plane.
// Filter all surface variation by projected size, including the mortar.
const vary = 'varying vec3 vSurveyPos;\nvarying vec3 vSurveyNor;\n';
const tools = `
float atxHash(vec2 p) {
  vec3 q = fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
  q += dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
float atxNoise(vec2 v) {
  vec2 p=floor(v), s=fract(v);
  s=s*s*(3.-2.*s);
  return mix(mix(atxHash(p),atxHash(p+vec2(1.,0.)),s.x),
             mix(atxHash(p+vec2(0.,1.)),atxHash(p+1.),s.x),s.y)-.5;
}
float atxEdge(float x, float halfSeam, float wid) {
  return 1.-smoothstep(halfSeam-wid, halfSeam+wid,abs(fract(x+.5)-.5));
}
`;
const finish = `
  vec3 atxN = normalize(vSurveyNor);
  bool atxWall = abs(atxN.y)<.28;
  vec2 atxT = atxWall ? vec2(dot(vSurveyPos.xz,normalize(vec2(-atxN.z,atxN.x))),vSurveyPos.y) : vSurveyPos.xz;
  float atxFootprint = max(length(dFdx(vSurveyPos)), length(dFdy(vSurveyPos)));
  float atxHot = max(diffuseColor.r-diffuseColor.g,0.)/max(.025,diffuseColor.r);
  float atxRed = smoothstep(.30,.63,atxHot) * (1.-smoothstep(.12,.215,diffuseColor.r));
  float atxMid = 1.-smoothstep(.16,.46,atxFootprint);
  float atxClose = 1.-smoothstep(.011,.036,atxFootprint);
  if (atxWall) {
    // The ground is darker under projecting edges. Keep the correction local to the foot of each wall.
    diffuseColor.rgb *= (1. - .17*(1.-smoothstep(.06,1.8,vSurveyPos.y)));
    if(atxMid>0.) {
      float atxField=atxNoise(atxT*vec2(.97,.64))*.103+atxNoise(atxT*vec2(.31,.12))*.063;
      diffuseColor.rgb *= 1.+atxField*atxMid;
    }
    if(atxClose>0.) {
      vec2 atxUnit=atxT/vec2(.245,.083);
      atxUnit.x+=mod(floor(atxUnit.y),2.)*.5;
      vec2 atxWidth=clamp(atxFootprint*.64/vec2(.245,.083),vec2(.002),vec2(.4));
      float atxMortar=max(atxEdge(atxUnit.x,.019,atxWidth.x),atxEdge(atxUnit.y,.058,atxWidth.y));
      vec3 atxClay=diffuseColor.rgb*(1.+.26*(atxHash(floor(atxUnit))-.5));
      atxClay=mix(atxClay,vec3(.135,.116,.094),.67*atxMortar);
      diffuseColor.rgb=mix(diffuseColor.rgb,atxClay,atxRed*atxClose);
      diffuseColor.rgb *= 1.+atxNoise(atxT*17.)*.104*atxClose;
    }
  } else if (atxN.y>.66) {
    float atxFade=1.-smoothstep(.25,1.2,atxFootprint);
    diffuseColor.rgb *= .91+atxFade*(atxNoise(atxT*.16)*.147+atxNoise(atxT*.58)*.123*atxMid);
  }
`;
// amount: only for the new buildings (opus/shapes): 1 = with this finish, 0 = without, in one card program (opus/onetile.js)
const wrap=(t,amount)=>amount===undefined?t:'if(atxAmount>.5){\n'+t+'\n}\n';
export function surveyFinish(material,amount) {
  if (!material) return;
  if (material.userData.atxFinish) { if (amount === undefined || material.userData.atxHook || /glass/i.test(material.name)) return; amount = 0; }   // (a new model says 'no survey stone' in its file: the same program, amount 0)
  if (amount !== undefined) material.userData.atxHook = true;
  material.userData.atxFinish = true;
  if (/glass/i.test(material.name)) {
    if(amount===0)return;
    material.metalness = .365;
    material.roughness = .119;
    material.color.setRGB(.86,.92,.96);
    return;
  }
  const old=material.onBeforeCompile, key=material.customProgramCacheKey.bind(material);
  material.onBeforeCompile=(sh,renderer)=>{
    if(old)old(sh,renderer);
    sh.vertexShader = vary+sh.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      vSurveyPos=(modelMatrix*vec4(transformed,1.)).xyz;
      vSurveyNor=mat3(modelMatrix)*objectNormal;
    `);
    if(amount!==undefined)sh.uniforms.atxAmount={value:amount};
    sh.fragmentShader=vary+(amount===undefined?'':'uniform float atxAmount;\n')+tools+sh.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\n'+wrap(finish,amount));
  };
  material.customProgramCacheKey=()=>key()+'|survey-stone-1'+(amount===undefined?'':'v');
}

// Tiled porcelain and a narrow waterline are geometry. Surface normals
// break up the reflected sky only while the ripples still cover pixels.
export function poolWater(m) {
  if (m.name !== 'pool' || m.userData.atxWater) return;
  m.userData.atxWater=true;
  m.metalness=.18;
  m.roughness=.148;
  const prior=m.onBeforeCompile, key=m.customProgramCacheKey.bind(m);
  m.onBeforeCompile=(sh,renderer)=>{
    if(prior)prior(sh,renderer);
    sh.vertexShader='varying vec2 vPool;\n'+sh.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      vPool=(modelMatrix*vec4(transformed,1.)).xz;
    `);
    sh.fragmentShader='varying vec2 vPool;\n'+tools+sh.fragmentShader
      .replace('#include <color_fragment>',`#include <color_fragment>
      float footprint=max(length(dFdx(vPool)),length(dFdy(vPool)));
      float closeWater=1.-smoothstep(.028,.24,footprint);
      float wave1=atxNoise(vPool*vec2(2.5,4.1));
      float wave2=atxNoise(vPool.yx*vec2(4.8,3.7)+wave1);
      diffuseColor.rgb*=1.+.26*atxNoise(vPool*.48)*(1.-smoothstep(.24,1.38,footprint))
        +closeWater*(.21*wave1+.085*wave2);
      `)
      .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
      normal = normalize(normal+closeWater*mat3(viewMatrix)*vec3(wave2*.152,0.,wave1*.127));
      `);
  };
  m.customProgramCacheKey=()=>key()+'|pool-water-1';
}
