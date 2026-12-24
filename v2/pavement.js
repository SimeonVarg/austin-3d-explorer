// Shared, band-limited paving material, in the same metres as the carriageway.
// The road mask is a scalar distance-based wear estimate from the existing street polygons.
// Finishing is optional: if material data cannot be loaded the surveyed colours stay as authored.
const surface={value:null},wear={value:null},amount={value:0},wearReady={value:0};
let requested=false,intensity=1,failed=false;
export function setPavement(value){
  if(Number.isFinite(value))intensity=Math.max(0,Math.min(1.5,value));
  amount.value=surface.value?intensity:0;
  return {ready:!!surface.value && !!wear.value,gain:amount.value,failed};
}
export function preparePavement(THREE,redraw,query){
  if(requested)return;
  requested=true;
  intensity=query.get('paving')==='1'?1:0;
  function settings(t){
    t.colorSpace=THREE.NoColorSpace;t.flipY=false;t.generateMipmaps=true;
    t.minFilter=THREE.LinearMipmapLinearFilter;t.magFilter=THREE.LinearFilter;
    t.anisotropy=1;t.needsUpdate=true;
    return t;
  }
  new THREE.TextureLoader().load(new URL('./north/pavement.webp',import.meta.url).href,t=>{
    t.wrapS=t.wrapT=THREE.RepeatWrapping;
    surface.value=settings(t);setPavement();redraw();
  },undefined,()=>{failed=true});
  (async()=>{
    // One channel is 21.3 MiB with mip levels. Avoid an RGBA copy on the GPU.
    const res=await fetch(new URL('./north/road-wear.bin.gz',import.meta.url));
    if(!res.ok)throw Error('wear data unavailable');
    let data=new Uint8Array(await res.arrayBuffer());
    if(data[0]===31 && data[1]===139){
      const stream=new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'));
      data=new Uint8Array(await new Response(stream).arrayBuffer());
    }
    if(data.length!==4096*4096)throw Error('wear data length');
    wear.value=settings(new THREE.DataTexture(data,4096,4096,THREE.RedFormat,THREE.UnsignedByteType));
    globalThis.__lean?.picture(wear.value);wearReady.value=1;redraw();
  })().catch(()=>{failed=true});
}
export function applyPavement(sh,kind,which){   // kind 'one': all fading paving in one program; which = 0 nothing, 1 concrete, 2 paint
  if(kind==='one')sh.uniforms.paveKind={value:which};
  Object.assign(sh.uniforms,{paveDetail:surface,paveWear:wear,paveAmount:amount,paveCity:wearReady});
  const road=kind==='road',paint=kind==='paint';
  sh.fragmentShader='uniform sampler2D paveDetail, paveWear;\nuniform float paveAmount, paveCity;\n'+(kind==='one'?'uniform float paveKind;\n':'')+sh.fragmentShader
  .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
  {
    vec2 p=vNearW.xz;
    vec2 dx=dFdx(p),dy=dFdy(p);
    float area=max(length(dx),length(dy));
    float scale=paveAmount*(1.-smoothstep(.19,.74,area))${kind==='one'?'*min(paveKind,1.)':''};
    if(scale>.001){
      vec3 det=textureGrad(paveDetail,p/3.61,dx/3.61,dy/3.61).rgb;
      vec2 r=vec2(p.y,-p.x);
      vec3 weathering=textureGrad(paveDetail,r/13.18,vec2(dx.y,-dx.x)/13.18,vec2(dy.y,-dy.x)/13.18).rgb;
      float grit=(det.r-.486)*6.24;
      float tint=(det.g-.502)*7.08;
      float stain=(weathering.g-.502)*7.08;
      float cut=(weathering.b-.3398)*1.83;
      ${road?`
      vec2 uv=(p+vec2(1728.,1920.))/3072.;
      vec2 room=min(uv,1.-uv);
      float city=paveCity*smoothstep(.0,.02,min(room.x,room.y));
      float tracks=(textureGrad(paveWear,uv,dx/3072.,dy/3072.).r-.5039)*.7544;
      float age=1.+city*tracks+.052*stain+.031*tint+.158*grit-.40*cut;
      vec3 appearance=max(vec3(.25),vec3(age)+vec3(.008,.002,-.0035)*(tint+stain));
      diffuseColor.rgb*=mix(vec3(1.),appearance,scale);
      roughnessFactor=clamp(roughnessFactor+scale*(-.076+.021*tint-.028*grit+.145*tracks*city-.17*cut),.52,1.);
      `:kind==='one'?`
      float bare=clamp(.075-.106*grit-.055*tint+.18*cut,.0,.66);
      float concrete=.066*grit+.021*tint+.024*stain;
      diffuseColor.rgb*=1.+(paveKind>1.5?-bare:concrete)*scale;
      `:paint?`
      float bare=clamp(.075-.106*grit-.055*tint+.18*cut,.0,.66);
      diffuseColor.rgb*=1.-bare*scale;
      `:`
      float concrete=.066*grit+.021*tint+.024*stain;
      diffuseColor.rgb*=1.+concrete*scale;
      `}
    }
  }`);
}
