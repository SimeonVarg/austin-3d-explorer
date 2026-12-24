import {beds} from './tree-wells.js';
// Local instanced scooter and bicycle library. Exact surface height at each
// parking spot. Only visible rows retain active geometry on the street.
async function read(file){
  const r=await fetch(new URL('./north/'+file,import.meta.url));
  if(!r.ok)throw Error('Cycles HTTP '+r.status);
  return file.endsWith('.gz')?new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer():r.json();
}
function models(T,raw,meta,step=.0001){
 if(raw.byteLength!==meta.size)throw Error('Cycles payload');
 const palette=Object.entries(meta.palette).map(([name,hex])=>{
    const k=['lens','rear','reflect'].includes(name)?.65:['lime','leaf','green','orange','sun'].includes(name)?.54:.382;
    return new T.Color('#'+hex).multiplyScalar(k).toArray();
 });
 return meta.models.map(({name,near,vertices:n,index:count,offset:o})=>{
    if(n>=65536||count%3)throw Error('Cycles mesh');
    const xyz=new Int16Array(raw,o,n*3);
    const normal=new Int8Array(raw,o+n*6,n*3);
    const inks=new Uint8Array(raw,o+n*9,n);
    const idx=new Uint16Array(raw,o+n*10,count);
    const g=new T.BufferGeometry(),c=new Float32Array(n*3);
    for(let i=0;i<n;i++)c.set(palette[inks[i]],3*i);
    g.setAttribute('position',new T.BufferAttribute(Float32Array.from(xyz,v=>v*step),3));
    g.setAttribute('normal',new T.BufferAttribute(normal,3,true));
    if(name==='Bell standard'){
      const lamp=Object.keys(meta.palette).indexOf('opal');
      g.setAttribute('globe',new T.BufferAttribute(Float32Array.from(inks,i=>Number(i===lamp)),1));
    }
    g.setAttribute('color',new T.BufferAttribute(c,3));
    g.setIndex(new T.BufferAttribute(idx,1));g.computeBoundingSphere();
    return {g,name,near};
 });
}
function shadow(T,count){
 const g=new T.PlaneGeometry(1.48,.55).rotateX(-Math.PI*.5);
 const m=new T.ShaderMaterial({transparent:true,depthWrite:false,toneMapped:false,
   vertexShader:'varying vec2 p;void main(){p=position.xz;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}',
   fragmentShader:`varying vec2 p;
     void main(){
       float tires=length((abs(p)-vec2(.435,0.))*vec2(1.,1.6));
       float body=length(max(abs(p)-vec2(.276,.031),vec2(0.)));
       float ink=.49*(1.-smoothstep(.013,.116,tires))+.32*(1.-smoothstep(.016,.229,body));
       gl_FragColor=vec4(.02,.016,.011,ink);
     }`});
 return new T.InstancedMesh(g,m,count);
}
export function installCycles(T,scene,camera,redraw){
 const opts=new URLSearchParams(location.search),block=beds(opts);
 const group=new T.Group();
 group.name='Sidewalk parking';
 const state={ready:false,error:false,near:0,far:0,loaded:0};
 let rows=[],parts=[],shadows,previous=new T.Vector3(Infinity,0,0);
 function update(force=false){
    if(!state.ready||(!force&&previous.distanceToSquared(camera.position)<.16))return;
    previous.copy(camera.position);
    let changed=force;
    for(const r of rows){
      const d=camera.position.distanceToSquared(r.point);
      const near=r.slot===2*r.kind+1;
      const limit=r.kind===2?202:110;
      const slot=d>limit*limit?-1:r.kind*2+Number(d<(near?26*26:22*22));
      if(slot!==r.slot){r.slot=slot;changed=true;}
    }
    if(!changed)return;
    state.near=0;state.far=0;
    for(const m of parts)m.count=0;
    shadows.count=0;
    for(const r of rows){
      if(r.slot===-1)continue;
      const m=parts[r.slot];
      m.setMatrixAt(m.count++,r.mat);
      if(r.kind<2)shadows.setMatrixAt(shadows.count++,r.shadow);
      if(r.slot%2)state.near++;else state.far++;
    }
    for(const m of [...parts,shadows]){
      m.visible=m.count>0;
      m.instanceMatrix.needsUpdate=true;
      if(m.visible)m.computeBoundingSphere();
    }
    redraw();
 }
 Promise.all(['cycles.bin.gz','cycles.json','cycles-sites.json'].map(read)).then(async ([data,meta,sites])=>{
    const library=models(T,data,meta),pose=new T.Object3D();
    if(block){
      const [raw,desc]=await Promise.all(['streetscape.bin.gz','streetscape.json'].map(read));
      library.push(...models(T,raw,desc,.0002));
      for(const r of [[-666.969,-153.741,1.658,0,2],[-654.377,-152.639,1.658,0,2],[-638.299,-151.233,1.658,0,2],[-620.148,-149.646,1.658,0,2],[-672.622,-154.646,1.7032,0,0],[-671.757,-154.555,1.6959,0,0],[-670.896,-154.525,1.6759,0,0],[-670.035,-154.378,1.6484,0,0],[-666.162,-154.133,1.6206,0,0],[-662.715,-153.722,1.5997,0,0],[-668.492,-154.125,0.0872,0,1],[-649.623,-152.595,1.658,0,3],[-648.637,-152.509,1.658,0,3],[-647.651,-152.423,1.658,0,3],[-641.374,-151.763,3.2288,0,4],[-639.466,-151.315,3.2288,0,5],[-360.659,212.268,-1.4906,0,4],[-360.289,207.669,-1.4906,0,4],[-359.721,200.231,0.0802,0,3],[-359.641,199.235,0.0802,0,3],[-359.578,198.446,0.0802,0,3],[-359.51,197.599,0.0802,0,3],[-359.074,192.779,-1.4906,0,1]])if(r[4]!==2||opts.get('lamps')!=='0')sites.push(r);
    }
    rows=sites.map(([x,z,a,y,kind])=>{
      pose.position.set(x,y,z);pose.rotation.y=-a;pose.scale.setScalar(1);pose.updateMatrix();
      const point=pose.position.clone(),mat=pose.matrix.clone();
      pose.position.y+=.0075;pose.scale.set(kind?1.26:1,1,kind?.74:1);pose.updateMatrix();
      return {point,mat,kind,slot:-1,shadow:pose.matrix.clone()};
    });
    const material=new T.MeshStandardMaterial({vertexColors:true,metalness:.12,roughness:.48});
    const light=material.clone();
    const sun=scene.children.find(o=>o.isDirectionalLight);
    const night=1-T.MathUtils.smoothstep(sun?.position.clone().normalize().y??1,-.07,.07);
    light.onBeforeCompile=sh=>{
      sh.vertexShader='attribute float globe; varying float lit;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nlit=globe;');
      sh.fragmentShader='varying float lit;\n'+sh.fragmentShader.replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance+=lit*vec3(1.,.794,.538)*'+(.065+night*2.6).toFixed(4)+';');
    };
    for(const {g,name,near} of library){
      const m=new T.InstancedMesh(g,name==='Bell standard'?light:material,rows.length);
      m.name=name+(near?' • Street':' • Approach');m.castShadow=true;m.receiveShadow=true;
      group.add(m);parts.push(m);
    }
    shadows=shadow(T,rows.length);shadows.renderOrder=3;group.add(shadows);
    state.ready=true;state.loaded=rows.length;scene.add(group);update(true);
 }).catch(e=>{state.error=true;group.visible=false;console.error('Cycle library',e.message);});
 return {state,update};
}
