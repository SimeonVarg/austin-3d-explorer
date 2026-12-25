// Outlying districts have no underlying extrusions. Draw their Blender roof
// and wall faces out to the haze. Keep a single draw for the entire square
// and hide a section when its full-detail tile appears.
export function bindHorizon(root, def, stream) {
  const meshes = [];
  root.traverse(mesh => {
    if (!mesh.isMesh) return;
    const g = mesh.geometry;
    const addresses = g.getAttribute('_building');
    if (!addresses || !g.index) throw new Error('missing district IDs');
    const original = g.index.array.slice();
    const counts = new Uint32Array(def.buildings.length);
    for (let i = 0; i < original.length; i += 3) counts[addresses.getX(original[i])] += 3;
    const start = new Uint32Array(counts.length+1);
    for (let i = 0; i < counts.length; i++) start[i+1] = start[i]+counts[i];
    const offsets = start.slice(), ordered = new original.constructor(original.length);
    for (let i = 0; i < original.length; i += 3) {
      const id = addresses.getX(original[i]);
      ordered[offsets[id]++] = original[i];
      ordered[offsets[id]++] = original[i+1];
      ordered[offsets[id]++] = original[i+2];
    }
    meshes.push({ g, start, ordered });
  });
  const hidden = new Uint8Array(def.buildings.length).fill(2);
  return () => {
    let changed = false;
    for (let i = 0; i < hidden.length; i++) {
      const original = stream.get(def.buildings[i])?.full;
      const hide = original?.parent && original.visible ? 1 : 0;
      if (hidden[i] !== hide) { hidden[i] = hide; changed = true; }
    }
    if (!changed) return false;
    for (const {g, start, ordered} of meshes) {
      let j = 0; const list = new ordered.constructor(ordered.length);   // (24 Dec: a new list, not the old one: lean.js had let that go, and to ask for it made the page wait for the card, once 5 s long, only to write over it)
      for (let i = 0; i < hidden.length; i++) if (!hidden[i]) {
        list.set(ordered.subarray(start[i], start[i+1]), j);
        j += start[i+1] - start[i];
      }
      g.index.array = list; g.setDrawRange(0, j);
      g.index.needsUpdate = true;
    }
    return true;
  };
}
