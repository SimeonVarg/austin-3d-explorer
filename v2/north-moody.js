// The existing Moody Center tile has a raised walk whose northern edge
// runs into the adjacent track. Preserve the rim and the building, bringing
// the approach back to the south edge of the running lanes in the 2025 image.
export function fitMoodyWalk(THREE, root, def) {
  const id = def.buildings.indexOf('moody-center');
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
      const x=v.x-892, z=v.z-382;
      const side=.96363*x+.26724*z, along=-.26724*x+.96363*z;
      if (along >= 117 || v.y>5.2 || Math.abs(side)>114) continue;
      const amount = 1-THREE.MathUtils.smoothstep(Math.abs(side),54,114);
      const step = Math.max(0,(117-along)*.735)*amount;
      v.x -= .26724*step;
      v.z += .96363*step;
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
