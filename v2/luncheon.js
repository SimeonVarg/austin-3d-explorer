import {scaled,table} from './fastnum.js';
// Survey-supported canopy north of the diner. Use the original model
// if the replacement package cannot be decoded.
let pending;
export async function lunchroom(T){
 try{
  if(!pending)pending=(async()=>{
   const r=await fetch(new URL('./north/luncheon.bin.gz',import.meta.url));
   if(!r.ok)throw Error('North patio response '+r.status);
   const bytes=await r.arrayBuffer();
   return new Uint8Array(bytes,0,1)[0]===31?
     new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer():bytes;
  })();
  const b=await pending,[code,n,f]=new Uint32Array(b,0,4);
  if(code!==0x50415431||n>=65536||n<300||!f||b.byteLength!==16+12*n+6*f)throw Error('North patio layout');
  const positions=scaled(new Int16Array(b,16,3*n),.001);
  const normal=new Int8Array(b,16+n*6,n*3);
  const col=table(new Uint8Array(b,16+n*9,n*3),x=>Math.pow(x/255,2.2)*.345);
  const index=new Uint16Array(b,16+12*n,f*3);
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.BufferAttribute(positions,3));
  g.setAttribute('normal',new T.BufferAttribute(normal,3,true));
  g.setAttribute('color',new T.BufferAttribute(col,3));
  g.setIndex(new T.BufferAttribute(index,1));
  const material=new T.MeshStandardMaterial({roughness:.79,metalness:.028,vertexColors:true,side:T.DoubleSide});
  material.name='Open patio';
  const mesh=new T.Mesh(g,material);
  mesh.position.set(-292,0,-908);mesh.name='Dirty Martin’s · terrace';
  mesh.castShadow=mesh.receiveShadow=true;mesh.renderOrder=1.18;
  // Camera-facing north edge. East is on the left from the courtyard.
  const image=await new T.TextureLoader().loadAsync(new URL('./north/lunch-enamel.webp',import.meta.url).href);
  image.colorSpace=T.SRGBColorSpace;image.anisotropy=4;
  const fascia=new T.MeshStandardMaterial({roughness:.58,metalness:.062,map:image,color:new T.Color(.34,.34,.34)});
  fascia.emissiveMap=image;fascia.emissive.setScalar(.162);
  fascia.onBeforeCompile=s=>{
    s.fragmentShader=s.fragmentShader.replace('#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\n totalEmissiveRadiance*=v2NightRadiance*mix(2.8,1.,smoothstep(.01,.6,v2NightRadiance));');
  };
  fascia.customProgramCacheKey=()=> 'fountain-service-1';
  const band=new T.Mesh(new T.PlaneGeometry(16.918,.83),fascia);
  const u=7.84,d=2.753+2.0+1.4;  // W71 annex and deeper porch.
  band.position.set(-299.11+.999838*u+.017999*d,3.62,-894.11+.017999*u-.999838*d);
  band.rotation.y=Math.PI-.018;
  band.receiveShadow=true;band.renderOrder=1.22;band.name='Fountain Service';
  const group=new T.Group();group.add(mesh,band);
  return group;
 }catch(e){pending=null;console.warn('North patio',e.message);return null}
}
