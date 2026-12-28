// Per-tile local contrast map. Grey is neutral and fills the spaces outside
// the measured roof planes. No aerial colour or street shadows on walls.
import * as THREE from 'three';
import { numbers } from './opus/letgo.js';
const strength={value:1};
export function roofStrength(v) {
  if (Number.isFinite(v)) strength.value=Math.max(0, Math.min(1,v));
  return true;
}
export async function roofMap(def, signal) {
  try {
    const url=new URL('./north/membrane/'+def.id+'.jpg',import.meta.url);
    const res=await fetch(url,{signal});
    if(!res.ok)throw Error(String(res.status));
    const pic=await createImageBitmap(await res.blob(),{colorSpaceConversion:'none'});
    try {
      if(signal.aborted)return null;
      const {width:w,height:h}=pic;
      const cv=new OffscreenCanvas(w,h);
      const ctx=cv.getContext('2d',{alpha:false,willReadFrequently:true});
      ctx.drawImage(pic,0,0);
      const rgba=ctx.getImageData(0,0,w,h).data;
      // Keep rows 4-byte aligned on Metal even when the crop width is odd.
      const stride=(w+3)&~3;
      const grey=new Uint8Array(stride*h);
      for(let y=0;y<h;y++){
        for(let x=0;x<w;x++)grey[y*stride+x]=rgba[(y*w+x)*4];
        grey.fill(180,y*stride+w,(y+1)*stride);
      }
      return {grey,w:stride,h,scale:stride/w};
    }finally{pic.close();}
  } catch(e) {
    if(!signal.aborted)console.warn('[north] skipped roof texture',def.id,e.message);
    return null;
  }
}
export function roofFinish(material,def,mapping) {
  if (!mapping || !material?.userData.atxFinish || material.userData.atxRoof || /glass/i.test(material.name))return;
  const tex=new THREE.DataTexture(mapping.grey,mapping.w,mapping.h,THREE.RedFormat);
  tex.generateMipmaps=true;
  tex.minFilter=THREE.LinearMipmapLinearFilter;
  tex.magFilter=THREE.LinearFilter;
  tex.anisotropy=2;
  tex.needsUpdate=true;numbers(tex);
  material.addEventListener('dispose',()=>tex.dispose());
  material.userData.atxRoof=true;
  const box=new THREE.Vector4(...def.membrane);
  box.z*=mapping.scale;
  const old=material.onBeforeCompile, key=material.customProgramCacheKey.bind(material);
  material.onBeforeCompile=(sh,renderer)=>{
    old.call(material,sh,renderer);
    sh.uniforms.atxRoofMap={value:tex};
    sh.uniforms.atxRoofBox={value:box};
    sh.uniforms.atxRoofGain=strength;
    sh.fragmentShader='uniform sampler2D atxRoofMap; uniform vec4 atxRoofBox; uniform float atxRoofGain;\n'+sh.fragmentShader.replace('#include <alphamap_fragment>',`
      vec2 roofUV=(vSurveyPos.xz-atxRoofBox.xy)/atxRoofBox.zw;
      float roofDelta=texture2D(atxRoofMap,roofUV).r-.70588235;
      if(atxN.y>.998 && vSurveyPos.y>2.6) {
        float effect=clamp(roofDelta*2.43,-.764,.354);
        diffuseColor.rgb *= 1.+effect*atxRoofGain;
      }
      #include <alphamap_fragment>
    `);
  };
  material.customProgramCacheKey=()=>key()+'|membrane-v1';
}
