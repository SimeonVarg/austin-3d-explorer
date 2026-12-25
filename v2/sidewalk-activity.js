import { bring } from './opus/again.js';
const { pathFor,sample } = await bring(() => import('./footfall.js'), './footfall.js');
const file=async (name)=>{
 const r=await fetch(new URL('./north/'+name,import.meta.url));
 if(!r.ok)throw Error(name+' '+r.status);
 if(name.endsWith('.gz'))return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
 return name.endsWith('.json')?r.json():r.arrayBuffer();
};
function unpack(T,meta,straight,bend) {
 const count=meta.models.reduce((sum,[n])=>sum+n,0);
 const width=2048,height=Math.ceil(count*(meta.poses+meta.turn)/width);
 const array=new Uint16Array(width*height*4);
 let ptr=0;
 const bases=[];
 for(const [frames,source]of [[24,straight],[48,bend]]){
  const bytes=new Uint16Array(source);
  if(bytes.length!==frames*count*4)throw Error('wrong walk data');
  let offset=0;
  for(const [id,[n]]of meta.models.entries()){
   if(!bases[id])bases[id]=[];
   bases[id].push(ptr/4);
   const line=n*4;
   for(let i=0;i<line*frames;i++){
    array[ptr]=bytes[offset++]+(i<line?0:array[ptr-line]);
    ptr++;
   }
  }
 }
 const map=new T.DataTexture(array,width,height,T.RGBAIntegerFormat,T.UnsignedShortType);
 map.internalFormat='RGBA16UI';map.needsUpdate=true;globalThis.__lean?.picture(map);map.name='Sidewalk poses';
 return {map,bases};
}
const declarations=`
uniform highp usampler2D motionAtlas;
attribute vec4 poseMix;
uvec4 getPose(float offset) {
 int q=int(offset)+gl_VertexID;
 return texelFetch(motionAtlas,ivec2(q&2047,q>>11),0);
}
vec3 skinPosition(uvec4 data){
 ivec3 val=ivec3(data.xyz);
 val=(val^ivec3(32768))-ivec3(32768);
 return vec3(float(val.x),float(val.z),-float(val.y))/12300.;
}
vec3 skinNormal(uvec4 data){
 vec2 v=(vec2(float(data.w&255u),float(data.w>>8u))-128.)/127.;
 float z=1.-abs(v.x)-abs(v.y);
 if(z<0.)v=(1.-abs(v.yx))*mix(vec2(-1.),vec2(1.),step(vec2(0.),v));
 return normalize(vec3(v.x,z,-v.y));
}
`;
function deform(mat,map,palette){
 mat.customProgramCacheKey=()=>palette?'street-pose-color-1':'street-pose-depth-1';
 mat.onBeforeCompile=shader=>{
  shader.uniforms.motionAtlas={value:map};
  shader.vertexShader=declarations+shader.vertexShader.replace('#include <begin_vertex>',`
   vec3 transformed=mix(skinPosition(getPose(poseMix.x)),skinPosition(getPose(poseMix.y)),poseMix.z);
  `);
  if(palette){
   shader.uniforms.garments={value:palette};
   shader.vertexShader='uniform sampler2D garments;\nattribute vec2 threadColor;\n'+shader.vertexShader
    .replace('#include <beginnormal_vertex>',`#include <beginnormal_vertex>
      objectNormal=normalize(mix(skinNormal(getPose(poseMix.x)),skinNormal(getPose(poseMix.y)),poseMix.z));`)
    .replace('#include <color_vertex>',`#include <color_vertex>
      vColor.rgb=texelFetch(garments,ivec2(int(threadColor.x),int(poseMix.w)),0).rgb*threadColor.y;`);
  }
 };
 return mat;
}
function bodies(T,models,far,meta,paths,map,colors) {
 const cloth=new Uint8Array(32*4*paths.length);
 for(const row of paths)colors(row.seed).forEach((c,i)=>cloth.set([...c,255],(32*row.index+i)*4));
 const palette=new T.DataTexture(cloth,32,paths.length);palette.needsUpdate=true;
 const mat=deform(new T.MeshStandardMaterial({vertexColors:true,roughness:.84}),map,palette);
 const depth=deform(new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking}),map);
 const groups=[];
 let count=0;
 for(let id=0;id<8;id++){
  const capacity=paths.filter(p=>p.style===id).length;
  const {n,b,ao,v,indices}=models[id];
  if(meta.models[id][0]!==n||meta.models[id][1]!==indices.length)throw Error('wrong mesh '+id);
  const low=new Uint16Array(far,count*2,meta.distant[id]);count+=low.length;
  for(const detail of [0,1]){
   const g=new T.BufferGeometry();
   const base=new Float32Array(3*n),shade=new Float32Array(2*n);
   for(let j=0;j<n;j++){
    base[j*3]=v[j*5]*.0001;base[j*3+1]=v[j*5+1]*.0001;base[j*3+2]=v[j*5+2]*.0001;
    shade[j*2]=b[j*10+9];shade[j*2+1]=ao[j]/255;
   }
   g.setAttribute('position',new T.BufferAttribute(base,3));
   g.setAttribute('threadColor',new T.BufferAttribute(shade,2));
   g.setAttribute('poseMix',new T.InstancedBufferAttribute(new Float32Array(capacity*4),4).setUsage(T.DynamicDrawUsage));
   g.setIndex(new T.BufferAttribute(detail?indices:low,1));
   g.boundingSphere=new T.Sphere(new T.Vector3(0,.91,0),1.24);
   const mesh=new T.InstancedMesh(g,mat,capacity);
   mesh.name='Walk '+id+(detail?' nearby':' distant');
   mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
   mesh.customDepthMaterial=depth;mesh.receiveShadow=true;mesh.castShadow=!!detail;
   groups.push(mesh);
  }
 }
 if(count*2!==far.byteLength)throw Error('stride-far.bin length');
 return groups;
}
function shadows(T,paths){
 const m=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
  vertexShader:'varying vec2 v;void main(){v=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}',
  fragmentShader:'varying vec2 v; void main(){float q=max(0.,1.-dot(v,v)); gl_FragColor=vec4(.042,.029,.021,.48*q*q*q);}'});
 const g=new T.PlaneGeometry(1,1).rotateX(-Math.PI/2);
 const mesh=new T.InstancedMesh(g,m,paths.length*2);mesh.renderOrder=1.017;
 mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);mesh.name='Foot contact';return mesh;
}
export async function buildWalkers(T,camera,rows,models,colors){
 const [meta,walk,bend,far]=await Promise.all(['walks.json','stride.bin.gz','turn.bin.gz','stride-far.bin'].map(file));
 const {map,bases}=unpack(T,meta,walk,bend);
 const paths=meta.paths.map((trail,i)=>pathFor(trail,rows,meta.stride,i));
 const remove=new Set(paths.map(a=>a.key));
 // The Second Street slab is above grade. The checked points use the deck's
 // actual geometry. Avoid adding these walkers to the static West Campus rows.
 if(new URLSearchParams(location.search).get('library')==='1'){
   const crossing=[[[-1116.49956,2216.63461,0,5,0.96,847213,0.19953],[-1128.20057,2212.81259,-1076.06927,2229.84077]],[[-1111.15451,2217.2137,0,0,1.01,190413,0.19953],[-1103.44897,2219.73064,-1128.37305,2211.58942]],[[-1084.13756,2226.03852,0,3,1.02,150122,0.19953],[-1101.45124,2220.38317,-1075.95637,2228.71083]],[[-1112.18316,2215.71087,0,7,0.98,791328,0.19953],[-1127.02346,2210.86343,-1099.4833,2219.85916]],[[-1086.49804,2224.10067,0,4,0.95,50152,0.19953],[-1075.55807,2227.6741,-1094.28919,2221.55576]]];
   for(const [pose,segment] of crossing){
     const person=pathFor([0,...segment],[[...pose.slice(0,6),0]],meta.stride,paths.length);
     person.key=rows.length+paths.length-meta.paths.length;
     person.y=pose[6];
     paths.push(person);
   }
 }

 const groups=bodies(T,models,far,meta,paths,map,colors);
 const shade=shadows(T,paths);
 const root=new T.Group();root.name='Austin on foot';
 for(const mesh of [...groups,shade]){
  mesh.frustumCulled=false;mesh.visible=false;mesh.count=0;mesh.raycast=()=>{};root.add(mesh);
 }
 const person=new T.Object3D(),sole=new T.Object3D(),pos={},last=new T.Vector3(Infinity,0,0);
 const stats={ready:true,active:0,near:0,turning:0,paths:paths.length,seconds:0};
 const reduce=matchMedia('(prefers-reduced-motion: reduce)');
 let start=null,hold=null,prev=-1;
 function update(now,visible){
  if(!visible){root.visible=false;prev=-1;return false;}
  root.visible=true;
  if(start===null)start=now;
  const seconds=hold??(reduce.matches?0:(now-start)*.001);
  const p=camera.position;
  if(seconds===prev&&last.equals(p))return false;
  prev=seconds;last.copy(p);
  const old=stats.active;
  stats.active=stats.near=stats.turning=0;stats.seconds=seconds;
  for(const g of root.children)g.count=0;
  for(const r of paths){
   if((p.x-r.x)**2+(p.z-r.z)**2+p.y*p.y>300*300)continue;
   sample(r,seconds,pos);
   const dist=(p.x-pos.x)**2+(p.z-pos.z)**2+p.y*p.y;
   if(dist>218*218)continue;
   r.close=dist<(r.close?46:41)**2;
   const i=r.style,g=groups[i*2+Number(r.close)],j=g.count++;
   const n=models[i].n,[a,b]=bases[i];
   const from=pos.frame<24?a+pos.frame*n:b+(pos.frame-24)*n;
   const to=pos.next<24?a+pos.next*n:b+(pos.next-24)*n;
   g.geometry.attributes.poseMix.setXYZW(j,from,to,pos.mix,r.index);
   person.position.set(pos.x,r.y,pos.z);
   person.rotation.y=-pos.heading-Math.PI/2;
   person.scale.setScalar(r.h);person.updateMatrix();
   g.setMatrixAt(j,person.matrix);
   if(r.close){
    stats.near++;
    for(let k=0;k<2;k++){
     const q=meta.foot[i][pos.frame][k],w=meta.foot[i][pos.next][k];
     const height=q[2]+pos.mix*(w[2]-q[2]);
     if(height>.059)continue;
     sole.position.set(q[0]+pos.mix*(w[0]-q[0]),.004,-q[1]-pos.mix*(w[1]-q[1]));
     sole.position.applyMatrix4(person.matrix);
     sole.rotation.y=person.rotation.y;
     const strength=Math.max(.05,1-height*14);
     sole.scale.set(.39*strength,1,.63*strength);
     sole.updateMatrix();shade.setMatrixAt(shade.count++,sole.matrix);
    }
   }
   if(pos.turn)stats.turning++;
   stats.active++;
  }
  if(!stats.active&&!old)return false;
  for(const mesh of root.children){
   mesh.visible=mesh.count>0;
   if(mesh.visible)for(const a of [mesh.instanceMatrix,mesh.geometry.attributes.poseMix]){
    if(a){a.clearUpdateRanges();a.addUpdateRange(0,mesh.count*a.itemSize);a.needsUpdate=true;}
   }
  }
  return true;
 }
 function state(s){
  if(s===null||Number.isFinite(s))hold=s;
  return {...stats,hold};
 }
 return {root,remove,update,state};
}
