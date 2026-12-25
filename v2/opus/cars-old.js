// Two West Campus garages (26 West, the deck beside The Standard) have cars of plain boxes baked into their model. Real cars stand at the
// same places now (cars.bin.gz), so the boxes' triangles are left out of the tile when it has loaded. opus/cars-old.json lists them
// (made by lanes/cars/build/oldcars.mjs). Part of cars.js, only with ?opus=1.
import * as THREE from 'three';
let list = null, tiles = null, next = 0, work = null;
if (new URLSearchParams(location.search).get('opus') === '1') fetch(new URL('./cars-old.json', import.meta.url)).then((r) => (r.ok ? r.json() : null)).then((l) => { list = l; }).catch(() => {});
// (it was done in one go when such a tile came: 100 to 175 ms, a stop in the flight. Now 2 ms a picture)
export function dropBoxes(scene, now, state) {
  if (!list || work === null && now < next) return false; const t0 = performance.now();
  if (work === null) { next = now + 300; tiles ||= scene.getObjectByName('blender-tiles'); if (!tiles || !tiles.children.some((o) => !o.userData.boxCars && list[o.name.replace(' far', '')])) return false; work = clear(state); }
  try { for (;;) { const r = work.next(); if (r.done) { work = null; return r.value > 0; } if (performance.now() - t0 > 2) return false; } } catch { work = null; return false; }   // (the tile went away in between)
}
function* clear(state) { let cut = 0;
  for (const o of [...tiles.children]) {
    const boxes = !o.userData.boxCars && list[o.name.replace(' far', '')]; if (!boxes) continue; o.userData.boxCars = true; o.updateMatrixWorld(true);
    const v = new THREE.Vector3(), turn = boxes.map((b) => [Math.cos(b[2]), Math.sin(b[2])]), x0 = Math.min(...boxes.map((b) => b[0])) - 4, x1 = Math.max(...boxes.map((b) => b[0])) + 4, z0 = Math.min(...boxes.map((b) => b[1])) - 4, z1 = Math.max(...boxes.map((b) => b[1])) + 4;
    const parts = []; o.traverse((m) => parts.push(m));
    for (const m of parts) {
      if (!m.isMesh || !m.geometry.index || !m.geometry.attributes.position?.array) continue; const g = m.geometry, p = g.attributes.position, ix = g.index.array, own = new Int16Array(p.count).fill(-1), e = m.matrixWorld.elements; let any = false;
      for (let i = 0; i < p.count; i++) { if ((i & 2047) === 2047) yield;      // which box each corner lies in
        const a = p.getX(i), b_ = p.getY(i), c = p.getZ(i); v.x = e[0] * a + e[4] * b_ + e[8] * c + e[12]; if (v.x < x0 || v.x > x1) continue; v.z = e[2] * a + e[6] * b_ + e[10] * c + e[14]; if (v.z < z0 || v.z > z1) continue; v.y = e[1] * a + e[5] * b_ + e[9] * c + e[13]; if (v.y < 5) continue;
        for (let k = 0; k < boxes.length; k++) { const b = boxes[k], dx = v.x - b[0], dz = v.z - b[1]; if (v.y > b[5] && v.y < b[6] && Math.abs(dx * turn[k][0] + dz * turn[k][1]) < b[3] && Math.abs(dz * turn[k][0] - dx * turn[k][1]) < b[4]) { own[i] = k; any = true; break; } }
      }
      if (!any) continue; const keep = [];
      for (let i = 0; i < ix.length; i += 3) { if (i % 12288 === 12285) yield; const k = own[ix[i]]; if (k >= 0 && k === own[ix[i + 1]] && k === own[ix[i + 2]]) continue; keep.push(ix[i], ix[i + 1], ix[i + 2]); }
      if (keep.length !== ix.length) { cut += (ix.length - keep.length) / 3; g.setIndex(new THREE.BufferAttribute(new ix.constructor(keep), 1)); }
      yield;
    }
  }
  state.boxes = (state.boxes || 0) + cut; return cut > 0;
}
