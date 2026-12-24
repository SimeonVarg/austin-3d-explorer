// Make the tree-shadow shell porous. Project a reproducible, mipmapped
// density field through the crown. A fixed coordinate on a tree always
// sees the same patch, independent of the viewer or shadow-map ladder.
export function crownDepth(THREE) {
  let seed = 77497;
  const next = () => ((seed=Math.imul(seed,1664525)+1013904223>>>0) / 4294967296);
  const size = 256, layers = [8,16,32,64,128].map(n => {
    const r = Float32Array.from({length:n*n},next);
    return (x,y) => {
      const u=x*n/size,v=y*n/size,i=u|0,j=v|0;
      const mix=(p,q,w)=>p+(q-p)*w;
      const sample=(j)=>mix(r[(j%n)*n+i],r[(j%n)*n+(i+1)%n],u-i);
      return mix(sample(j),sample(j+1),v-j);
    };
  });
  const field = new Uint8Array(size*size);
  for (let y=0;y<size;y++) for (let x=0;x<size;x++) {
    let v=0;
    for (const f of layers) v+=f(x,y);
    field[y*size+x] = Math.round(255*v/layers.length);
  }
  const tex = new THREE.DataTexture(field,size,size,THREE.RedFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  const depth = new THREE.MeshDepthMaterial({depthPacking: THREE.RGBADepthPacking});
  depth.onBeforeCompile=sh=>{
    sh.uniforms.uGrove={value:tex};
    const vary = 'varying vec3 vCrown; varying vec2 vGrove;\n';
    sh.vertexShader=vary+sh.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      vCrown = normalize(mat3(viewMatrix) * position);
      vGrove = vCrown.xy * .57 + instanceMatrix[3].xz*.057;
    `);
    sh.fragmentShader=vary+'uniform sampler2D uGrove;\n'+sh.fragmentShader.replace('#include <clipping_planes_fragment>',`#include <clipping_planes_fragment>
      float edge = smoothstep(.40,.97, length(vCrown.xy));
      float d = texture2D(uGrove,vGrove).r;
      if (d < .407 + edge*.173) discard;
    `);
  };
  depth.customProgramCacheKey=()=>'porous-crown-1';
  return depth;
}
