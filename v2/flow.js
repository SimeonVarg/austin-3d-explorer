import {roadLight} from './low-beams.js';
// Optional Guadalupe street life study. Simulated demand and signal timing.
// Near and far models use the same paint and glass as the parked fleet.
import {parseStream} from './stream.js';
import {readFleet,packed,contacts,bodyMaterial,middleCars,GOOD_M} from './vehicles.js';
import {streetMirror} from './street-mirror.js';

function lighting(m,level){
  const prior=m.onBeforeCompile,key=m.customProgramCacheKey();
  m.onBeforeCompile=(s,r)=>{
    prior.call(m,s,r);
    s.uniforms.drivePower=level;
    s.vertexShader='attribute vec2 pivot; attribute float roll; attribute vec2 lampLens; attribute float slowing; varying vec3 vLamps;\n'+s.vertexShader
      .replace('#include <beginnormal_vertex>',`#include <beginnormal_vertex>
        mat2 wheelRot=mat2(cos(roll),-sin(roll),sin(roll),cos(roll));
        if(pivot.y>0.) objectNormal.xy=wheelRot*objectNormal.xy;`)
      .replace('#include <begin_vertex>','#include <begin_vertex>\n vLamps=vec3(lampLens,slowing); if(pivot.y>0.) transformed.xy=wheelRot*(transformed.xy-pivot)+pivot;');
    s.fragmentShader='uniform vec3 drivePower; varying vec3 vLamps;\n'+s.fragmentShader
      .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
        totalEmissiveRadiance += vec3(1.,.904,.764)*vLamps.x*drivePower.x
          + vec3(1.,.013,.005)*vLamps.y*(drivePower.y+vLamps.z*drivePower.z);`);
  };
  m.customProgramCacheKey=()=>key+'|GuadalupeLight1';
}
function lenses(T,raw,row,inks,g,n){
  const many=g.attributes.position.count,own=g.userData.dye;      // own: a copy of opus/cars-mid.js, whose wheels stand still
  const dye=own||new Uint8Array(raw,row.offset+9*row.vertices,row.vertices);
  const type=new Float32Array(many*2),p=g.attributes.position;
  for(let j=0;j<many;j++){
    const ink=inks[dye[j]],x=p.getX(j);
    type[2*j]=Number((ink==='lens'||ink==='driving')&&x>1.4);
    type[2*j+1]=x< -1.4?(ink==='redlit'?1:ink==='red'?.42:0):0;
  }
  const pivot=new Float32Array(many*2);
  if(!own)for(const [axle,start,count] of row.spans)for(let j=start;j<start+count;j++){
    pivot[2*j]=axle;pivot[2*j+1]=row.radius;
  }
  g.setAttribute('pivot',new T.BufferAttribute(pivot,2));
  g.setAttribute('roll',new T.InstancedBufferAttribute(new Float32Array(n),1));
  g.setAttribute('lampLens',new T.BufferAttribute(type,2));
  g.setAttribute('slowing',new T.InstancedBufferAttribute(new Float32Array(n),1));
}

export function traffic({T,camera,scene,params,moment}){
  const west=params.get('west')==='1'&&params.get('paving')==='1';
  const root=new T.Group();
  root.name='Guadalupe  |  simulated traffic';
  const lights={value:new T.Vector3()};
  const paint=bodyMaterial(T);
  lighting(paint,lights);
  const glass=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,metalness:.31,roughness:.167});
  glass.name='Automotive glass';
  glass.transparent=true;glass.opacity=.72;glass.depthWrite=false;glass.forceSinglePass=true;
  glass.roughness=.096;
  glass.metalness=.24;
  if(params.get('mirrorcity')==='2')streetMirror(glass);
  const car=new T.Object3D(),shade=new T.Object3D(),pose={};
  const palette=[0xf0ede7,0x7e868d,0x282b32,0xa33426,0x244769,0x22282e,0xdddfe1,0x595e64,0xf6f6f2,0x8e202b,0x17242c,0x85a2aa,0xb5aba1,0x35453c];
  const batches=[],ahead=new T.Vector3();let good=null;
  const stats={ready:false,failed:false,live:0,near:0,braking:0,seconds:0};
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  let beam,stream,contact,meta,start=null,hold=null,prev=-1;
  const extra=west?packed('west-drive.bin.gz').then(d=>parseStream(d,true))
    .catch(e=>{stats.westError=true;console.warn('West Campus playback unavailable',e.message);return null}):null;
  Promise.all([...['drag-drive.bin.gz','moving.bin.gz','moving.json'].map(packed),extra]).then(async([raw,models,info,local])=>{
    const more=await middleCars();
    meta=info;
    stream=parseStream(raw);
    if(local){
      // The two files use separate buffers. Keep the original sequence and
      // colour assignment at the head of the combined instance list.
      for(const row of local.rows)row.west=local.sample;
      stream.rows.push(...local.rows);
    }
    stats.westRoutes=local?9:0;
    const geo=readFleet(T,models,meta),ink=Object.keys(meta.colors);
    if(more)for(let i=0;i<5;i++)geo[2*i]=more.mid[i];
    const n=stream.rows.length;
    contact=contacts(T,n);
    beam=roadLight(T,n);
    root.add(contact,beam.mesh);
    for(const [i,g] of geo.entries()){
      lenses(T,models,meta.models[i],ink,g,n);
      g.setAttribute('pigment',new T.InstancedBufferAttribute(new Float32Array(3*n),3));
      const group=new T.InstancedMesh(g,meta.models[i].detail?[paint,glass]:paint,n);
      group.name='Driving '+meta.models[i].name;
      group.receiveShadow=true;group.castShadow=meta.models[i].detail;
      group.renderOrder=1.1;
      batches.push(group);root.add(group);
    }
    if(more)good=more.good.map((g,i)=>{
      lenses(T,models,meta.models[2*i],ink,g,n);
      g.setAttribute('pigment',new T.InstancedBufferAttribute(new Float32Array(3*n),3));
      const group=new T.InstancedMesh(g,paint,n);
      group.name='Driving '+meta.models[2*i].name+' good';group.receiveShadow=true;group.renderOrder=1.1;root.add(group);return group;
    });
    for(const g of root.children){
      g.visible=false;g.count=0;g.frustumCulled=false;g.raycast=()=>{};
      g.instanceMatrix.setUsage(T.DynamicDrawUsage);
    }
    for(const [i,row]of stream.rows.entries()){
      const h=(i*71+17)%97;
      row.model=h<28?0:h<53?1:h<71?2:h<91?3:4;
      row.body=new T.Color(palette[(i*47+row.direction+Math.floor(i/3))%palette.length]).multiplyScalar(.326);
    }
    scene.add(root);stats.ready=true;
  }).catch(e=>{stats.failed=true;console.warn('Guadalupe traffic unavailable',e.message);});
  function update(now){
    if(!stats.ready)return false;
    if(start===null)start=now;
    const time=hold??(reduce.matches?0:(now-start)*.001);
    const loc=camera.position;
    if(time===prev&&loc.x===stats.camX&&loc.z===stats.camZ&&loc.y===stats.camY)return false;
    const old=stats.live;
    prev=time;
    stats.camX=loc.x;stats.camZ=loc.z;stats.camY=loc.y;
    stats.seconds=time%stream.period;stats.live=stats.near=stats.braking=stats.westLive=0;
    const night=1-T.MathUtils.smoothstep(moment()?.el??60,-3,8);
    // Night solar irradiance is zero. Keep the static shadow map and contact
    // decals. By day refresh the instance bounds used for shadow view culling.
    const cast=(moment()?.el??60)>.25;
    const norm=1/Math.max(1,moment()?.exposure||1);
    lights.value.set((.05+night*2.9)*norm,(.025+night*.52)*norm,1.85*norm);
    for(let i=1;i<batches.length;i+=2){
      const g=batches[i];g.castShadow=cast;g.boundingSphere=null;
    }
    for(const g of root.children)g.count=0;
    if(loc.y<235&&loc.x>(west?-1410:-585)&&loc.x<190&&loc.z>-1600&&loc.z<(west?680:385)){
      if(good!==null)camera.getWorldDirection(ahead);
      for(const row of stream.rows){
        if(!(row.west||stream.sample)(row,time,pose))continue;
        const {x,z,angle,brake}=pose;
        const distance=(loc.x-x)**2+(loc.z-z)**2+loc.y**2;
        if(distance>225**2)continue;
        row.near=distance<(row.near?62:54)**2;
        if(row.near)stats.near++;
        if(brake)stats.braking++;
        const k=row.model*2+Number(row.near),fine=good!==null&&!row.near&&distance<GOOD_M**2&&(x-loc.x)*ahead.x-loc.y*ahead.y+(z-loc.z)*ahead.z>-5,target=fine?good[row.model]:batches[k],j=target.count++;
        const model=meta.models[k],c=row.body;
        car.position.set(x,-.138,z);car.rotation.y=-angle;car.updateMatrix();
        target.setMatrixAt(j,car.matrix);
        target.geometry.attributes.pigment.setXYZ(j,c.r,c.g,c.b);
        target.geometry.attributes.roll.setX(j,pose.distance/model.radius%(Math.PI*2));
        target.geometry.attributes.slowing.setX(j,Number(brake));
        shade.position.set(x,-.133,z);shade.rotation.y=-angle;
        shade.scale.set(model.length*1.226,1,model.width*1.54);
        shade.updateMatrix();contact.setMatrixAt(contact.count++,shade.matrix);
        beam.add(pose,model,night);
        stats.live++;if(row.west)stats.westLive++;
      }
    }
    if(!stats.live&&!old)return false;
    for(const g of root.children){
      g.visible=g.count>0;
      if(g.visible)for(const a of [g.instanceMatrix,g.geometry.attributes.slowing,g.geometry.attributes.roll,g.geometry.attributes.vehicle,g.geometry.attributes.pigment]){
        if(!a)continue;
        a.clearUpdateRanges();a.addUpdateRange(0,g.count*a.itemSize);a.needsUpdate=true;
      }
    }
    return true;
  }
  function state(seconds){
    if(seconds===null||Number.isFinite(seconds))hold=seconds;
    return {...stats,hold};
  }
  return {update,state,root};
}
