export function fitGregory(THREE, root, def) {
  const id = def.buildings.indexOf('gregory-gym');
  if (id < 0) return;
  root.updateMatrixWorld(true);
  root.traverse(obj => {
    if (!obj.isMesh) return;
    const g = obj.geometry;
    const building = g.getAttribute('_building');
    if (!building) return;
    const pos = g.getAttribute('position');
    const inv = obj.matrixWorld.clone().invert();
    const v = new THREE.Vector3();
    const copy = new THREE.BufferAttribute(new Float32Array(pos.count*3),3);
    let changed = false;
    for (let i=0; i<pos.count; i++) {
      v.fromBufferAttribute(pos,i);
      copy.setXYZ(i,v.x,v.y,v.z);
      if (building.getX(i) !== id) continue;
      v.applyMatrix4(obj.matrixWorld);
      // The pool wing of the old block used ridge height for the
      // eaves and raised the entrance canopy to the same scale.
      const x=v.x-352.65,z=v.z-186.37;
      const along=.99625*z-.08657*x, side=.99625*x+.08657*z;
      if (along<-.1 || along>39.75 || side< -50.29) continue;
      if (Math.abs(v.y-17)<.15) v.y=9.93;
      else if (Math.abs(v.y-12)<.15 && side>-.2) v.y=3.81;
      else continue;
      v.applyMatrix4(inv);
      copy.setXYZ(i,v.x,v.y,v.z);
      changed = true;
    }
    if (changed) {
      g.setAttribute('position',copy);
      g.computeBoundingBox();
      g.computeBoundingSphere();
    }
  });
}

// A balcony spans the first landing of the original Leon Street model.
// Open only this bay. Leave the original tile and the upper floors alone.
export function fitWaterford(THREE, root, def) {
  maskEntry(THREE,root,def,'waterford-condominiums',v=>{
    if (v.y<2.78 || v.y>4.16) return false;
    const x=v.x+947.5, z=v.z+262.8;
    const u=.08056*x-.99675*z, d=-.99675*x-.08056*z;
    return u>16.19 && u<23.6 && d> -1.46 && d<.07;
  });
}

// The old church has stairs below grade and another gable in front
// of the new porch. Retain the full nave and the principal tile roof.
export function fitPresbyterian(THREE, root, def) {
  maskEntry(THREE,root,def,'university-presbyterian-church',v=>{
    if (v.y>5.55) return false;
    const x=v.x+297.3, z=v.z-90.3;
    const u=-.99605*x-.08869*z, d=-.08869*x+.99605*z;
    return u>29.88 && u<36.68 && d>-.052 && d<5.81;
  });
}

function maskEntry(THREE,root,def,name,covered) {
  const id = def.buildings.indexOf(name);
  if (id < 0) return;
  root.updateMatrixWorld(true);
  const v = new THREE.Vector3();
  root.traverse(obj => {
    if (!obj.isMesh) return;
    const g = obj.geometry, b = g.getAttribute('_building');
    if (!b || !g.index) return;
    const pos = g.getAttribute('position'), mask = new Uint8Array(pos.count);
    for (let i=0; i<pos.count; i++) {
      if (b.getX(i)!==id) continue;
      v.fromBufferAttribute(pos,i).applyMatrix4(obj.matrixWorld);
      if (covered(v)) mask[i]=1;
    }
    const tri = g.index.array;
    for(let i=0; i<tri.length; i+=3) {
      if (mask[tri[i]] && mask[tri[i+1]] && mask[tri[i+2]]) tri[i+1]=tri[i+2]=tri[i];
    }
  });
}
