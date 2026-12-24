// Short plants placed from the front walk inventory. Keep one mesh for each
// habit, with per-instance size, rotation and colour. Use metres throughout.
export function planting(THREE, scene) {
  const plants=[], max=1900;
  const mat=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.81});
  mat.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vec3 center=(modelMatrix*instanceMatrix[3]).xyz;
      transformed *= 1.-smoothstep(65.,93.,distance(center,cameraPosition));
    `);
  };
  mat.customProgramCacheKey=()=>'front-bed';
  const dummy=new THREE.Object3D(), colour=new THREE.Color();
  function geometry(type) {
    const pos=[], rgb=[];
    const tri=(a,b,c,k)=>{
      pos.push(...a,...b,...c);
      for(const p of [a,b,c]) {
        const m=k*(.28+.75*Math.min(1.,p[1]));
        rgb.push(m, m, m);
      }
    };
    let seed=2328+type*354;
    const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    const unit=(a,r,h)=>[Math.sin(a)*r,h,Math.cos(a)*r];
    if(type===0||type===2) {
      // Rounded mounds with a recessed underside, tufted side shoots and new tips.
      const profile=type===0?[[-.08,.37],[.28,.75],[.63,.863],[1.033,.657],[1.22,.12]]:[[-.08,.32],[.38,.49],[.99,.66],[1.57,.5],[1.88,.12]];
      let prev;
      for(const [h,w] of profile) {
        const ring=[];
        for(let j=0;j<9;j++)ring.push(unit(j*.69813+h*.39,w*(.89+.28*rand()),h*(.9+.16*rand())));
        if(prev)for(let j=0;j<9;j++){
          const i=(j+1)%9;
          tri(prev[j],prev[i],ring[j],.72+rand()*.31);tri(ring[j],prev[i],ring[i],.74+rand()*.36);
        }
        prev=ring;
      }
      for(let i=0;i<187;i++) {
        const a=i*2.39996, phi=rand()*2.35-.68;
        const r=Math.cos(phi)*(type===0?.88:.65), h=(.62+Math.sin(phi)*.62)*(type===0?1:1.51);
        const t=unit(a,r+.214*rand(),h+.12*rand()),p=unit(a-.138,r-.073,h-.135),q=unit(a+.144,r-.052,h-.094);
        tri(p,t,q,.64+rand()*.82);
      }
    } else {
      // Arching, strap-shaped leaves; dark at the crown and fresh at the ends.
      for(let i=0;i<41;i++){
        const a=i*2.39996, t=i/41, r=.18+.91*t, h=(1.96-t*1.14)*(.78+.4*rand());
        const at=(f,w,y)=>[r*f*Math.sin(a)+Math.cos(a)*w,h*y,r*f*Math.cos(a)-Math.sin(a)*w];
        const l=at(.53,-.077,.71),q=at(.53,.077,.71),tip=at(1,0,1-.27*t),mid=at(.544,0,.76);
        tri(at(.09,-.032,0),at(.09,.032,0),l,.89);tri(l,at(.09,.032,0),q,1.11);
        tri(l,mid,tip,1.28);tri(mid,q,tip,1.06+rand()*.27);
      }
    }
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
    g.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
    g.computeVertexNormals();
    return g;
  }
  for(let k=0;k<3;k++){
    const mesh=new THREE.InstancedMesh(geometry(k),mat,max);
    mesh.count=0;mesh.visible=false;mesh.castShadow=true;mesh.receiveShadow=true;
    mesh.name='Front gardens';mesh.userData.noReflect=true;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(mesh);plants.push(mesh);
  }
  let active=0;
  return {
    visible(yes) {for(const mesh of plants)mesh.visible=yes && mesh.count>0;},
    update(entries,x,z,size){
      const candidates=[];
      for(const p of entries){
        const d=(p[0]-x-size/2)**2+(p[1]-z-size/2)**2;
        if(d<=131**2)candidates.push([d,p]);
      }
      for(const mesh of plants)mesh.count=0;
      active=0;
      for(const [,[X,Z,r,k]] of candidates.sort((a,b)=>a[0]-b[0])){
        const turn=Math.sin(7.17*X+1.219*Z)*834.19;
        const f=turn-Math.floor(turn), t=(k%4===1?1:k%4===2&&f>.212?2:0);
        const mesh=plants[t];if(mesh.count>=max)continue;
        dummy.position.set(X,.018,Z);dummy.rotation.y=f*Math.PI*2;
        dummy.scale.set(r,r*(.79+.38*f),r*(.88+.23*f));dummy.updateMatrix();
        mesh.setMatrixAt(mesh.count,dummy.matrix);
        colour.setHex([0x475e31,0x69885d,0x384f2e,0x5c6b35,0x485630,0x5a795b,0x34492a,0x52662c][k]).multiplyScalar(.159+.095*f);
        mesh.setColorAt(mesh.count++,colour);active++;
      }
      for(const mesh of plants){
        mesh.instanceMatrix.needsUpdate=true;
        if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
        mesh.computeBoundingSphere();
        mesh.visible=mesh.count>0;
      }
    },
    count:()=>active
  };
}
