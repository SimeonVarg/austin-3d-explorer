// Night-time diffuse light from the two installed lamp models and measured
// runs of storefront glass. World-space projection onto streets and low
// surfaces, with a signed incident direction to light the right side of a wall.
import {HOURS,hourPools,shopWalk,hourStall,hourWash} from './opus/hours.js';
export async function streetLight(T,params,degree,phone) {
 const use=params.get('spill');
 if(!use||use==='0'||degree==null||degree>4||phone||params.get('north')!=='1')return null;
 const power=use==='test'?1:T.MathUtils.clamp(Number(use)||1,0,2);
 const dusk=1.-T.MathUtils.smoothstep(degree,-4.,4.);
 const lamps=params.get('lamps')!=='0'?1:0;
 const data={value:null,power:(HOURS?hourPools.power(degree):dusk)*power};
 try {
  const r=await fetch(new URL('./north/lamplight.bin.gz',import.meta.url));
  if(!r.ok)throw Error('Light map missing');
  let buf=new Uint8Array(await r.arrayBuffer());
  if(buf[0]===31&&buf[1]===139)buf=new Uint8Array(await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  if(HOURS)buf=await shopWalk(buf);
  const h=buf.length/(4096*4);
  if(!Number.isInteger(h)||h<192||h%64||h>4608)throw Error('Light map length');
  const tex=new T.DataTexture(buf,4096,h,T.RGBAFormat,T.UnsignedByteType);
  tex.flipY=false;tex.colorSpace=T.NoColorSpace;tex.minFilter=tex.magFilter=T.LinearFilter;
  tex.generateMipmaps=false;tex.needsUpdate=true;
  data.value=tex;
 }catch(e){console.warn('Night light unavailable',e);return null;}
 // Give the one shared texture to each material at draw, after Three clones
 // the material's template. A small black texture covers the first draw.
 const blank=new T.DataTexture(new Uint8Array([0,0,0,0]),1,1);blank.needsUpdate=true;
 for(const id of ['standard','physical','lambert','phong','toon'])if(T.ShaderLib[id]){
  const u=T.ShaderLib[id].uniforms;
  u.v2Pools={value:blank};u.v2PoolPower={value:0};
 }
 T.ShaderChunk.lights_pars_begin+='\nuniform sampler2D v2Pools; uniform float v2PoolPower;\n';
 T.ShaderChunk.lights_fragment_end+=`
 {
  vec3 worldEye=(vec4(vViewPosition,0.)*viewMatrix).xyz;
  vec3 pt=cameraPosition-worldEye;
  if(v2PoolPower>.0001 && pt.y<12. && pt.y> -1.3){
    vec2 cell=pt.xz/48.+96.;
    ivec2 id=ivec2(floor(cell));
    if(all(greaterThanEqual(id,ivec2(0)))&&all(lessThan(id,ivec2(192)))){
      vec2 slot=floor(texelFetch(v2Pools,id,0).xy*255.+.5);
      if(slot.y>=3.){
        vec2 uv=(64.*slot+2.+60.*fract(cell))/vec2(textureSize(v2Pools,0));
        vec4 sh=textureLod(v2Pools,uv,0.);
        vec2 energy=4.*sh.xy*sh.xy;
        vec2 direction=sh.zw*2.-1.;
        vec3 n=normalize((vec4(geometryNormal,0.)*viewMatrix).xyz);
        float slope=sqrt(max(.02,1.-dot(direction,direction)));
        float face=dot(n.xz,direction)+n.y*slope;
        float bounce=.145+.855*clamp(face/max(.38,slope),0.,1.12);
        float y=max(.0,pt.y);
        float stall=(1.-smoothstep(${hourWash()},y))*energy.y;
        float road=(1.-smoothstep(1.7,8.9,y))*energy.x*${lamps.toFixed(1)};
        vec3 light=road*vec3(1.,.817,.556)+stall*vec3(${hourStall()});
        // Do not add emission to a window. Use only the diffuse reflectance
        // of the receiving surface. The exposure is set separately by the sun.
        float farFade=1.-smoothstep(${HOURS?hourPools.far:'500.,1425.'},length(worldEye));
        vec3 gain=clamp(diffuseColor.rgb,vec3(.014),vec3(.58));
        reflectedLight.directDiffuse+=gain*light*(v2PoolPower*bounce*farFade*v2NightRadiance);
      }
    }
  }
 }
 `;
 return data;
}
