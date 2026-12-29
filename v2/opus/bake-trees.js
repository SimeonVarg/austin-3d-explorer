// The heavy work on the trees, for bake-worker.js (Claude Opus 5.6, 23 Dec). Not with ?bake=0. The loops are the page's own (trees-real.js, main.js stemsIn), so the numbers are the same.
import { crownField } from '../boughs.js';
import { sprays } from './sprays.js';
// = trees-real.js trimCards
function trimCards(THREE, geo, oct) {
  const pos = geo.attributes.position, uv = geo.attributes.uv, col = geo.attributes.color, idx = geo.index.array;
  const quads = idx.length / 6;
  for (let q = 0; q < quads; q++) { const v = idx[q * 6]; if (idx[q * 6 + 1] !== v + 1 || idx[q * 6 + 2] !== v + 2 || idx[q * 6 + 5] !== v + 3) return null; }
  const P = new Float32Array(quads * 8 * 3), U = new Float32Array(quads * 8 * 2), C = col ? new Float32Array(quads * 8 * col.itemSize) : null, I = new Uint32Array(quads * 18);
  for (let q = 0; q < quads; q++) {
    const v0 = idx[q * 6], corner = {};
    for (let k = 0; k < 4; k++) corner[Math.round(uv.getX(v0 + k)) + '' + Math.round(uv.getY(v0 + k))] = v0 + k;
    const c00 = corner['00'], c10 = corner['10'], c11 = corner['11'], c01 = corner['01'];
    if ([c00, c10, c11, c01].some((x) => x === undefined)) return null;
    const lerp = (attr, comp, u, w) => { const g = (i) => attr.getComponent(i, comp); return (g(c00) * (1 - u) + g(c10) * u) * (1 - w) + (g(c01) * (1 - u) + g(c11) * u) * w; };
    for (let k = 0; k < 8; k++) {
      const [u, w] = oct[k], o = q * 8 + k;
      for (let c = 0; c < 3; c++) P[o * 3 + c] = lerp(pos, c, u, w);
      U[o * 2] = u; U[o * 2 + 1] = w;
      if (C) for (let c = 0; c < col.itemSize; c++) C[o * col.itemSize + c] = lerp(col, c, u, w);
    }
    for (let k = 0; k < 6; k++) { I[q * 18 + k * 3] = q * 8; I[q * 18 + k * 3 + 1] = q * 8 + k + 1; I[q * 18 + k * 3 + 2] = q * 8 + k + 2; }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2));
  if (C) g.setAttribute('color', new THREE.BufferAttribute(C, col.itemSize));
  g.setIndex(new THREE.BufferAttribute(I, 1));
  return g;
}
const geoOf = (THREE, { at, ix }) => { const g = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(at)) g.setAttribute(k, a.w === a.size && !a.o ? new THREE.BufferAttribute(a.S, a.size, a.norm) : new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(a.S, a.w), a.size, a.o, a.norm)); g.setIndex(new THREE.BufferAttribute(ix, 1)); return g; };
// = trees-real.js prep, for the leaves of one kind of tree: list = [{ near, mid: lists, trims: [near, mid], c: centre, r: crown radius }]; with wood: { wood, shape, seed } the second answer is the sprays (sprays.js) in place of the mid cards
export function crowns(THREE, list, go) {
  return list.map(({ near, mid, trims, c, r, wood, shape, seed }) => { const src = [geoOf(THREE, near), geoOf(THREE, wood || mid)], bake = crownField(src[0].attributes.position, r);
    return src.map((s, k) => { if (k && wood) return sprays(THREE, { leaf: src[0], wood: s, c, r, shape, seed, field: bake }, go); const geo = trimCards(THREE, s, trims[k]); if (!geo) return null; const pos = geo.attributes.position, n = new Float32Array(pos.count * 3);
      for (let i = 0; i < pos.count; i++) {
        let dx = pos.getX(i) - c[0], dy = pos.getY(i) - c[1] + 0, dz = pos.getZ(i) - c[2]; const l = Math.hypot(dx, dy, dz) || 1;
        dx /= l; dy = dy / l + 0.28; dz /= l; const l2 = Math.hypot(dx, dy, dz); n[i * 3] = dx / l2; n[i * 3 + 1] = dy / l2; n[i * 3 + 2] = dz / l2;
      }
      geo.setAttribute('normal', new THREE.BufferAttribute(n, 3)); bake(THREE, geo)(true);
      const A = geo.attributes, out = { index: geo.index.array }; for (const q of ['position', 'uv', 'color', 'normal']) { out[q] = { array: A[q].array, size: A[q].itemSize }; go.push(A[q].array.buffer); } go.push(geo.index.array.buffer); return out; }); });
}
// = main.js stemsIn: the trunks in squares of TB metres
export function stems({ all, TB, PAD }, go) {
  const n = all.length; let i0 = 1e9, i1 = -1e9, j0 = 1e9, j1 = -1e9;
  for (let k = 0; k < n; k += 4) { const r = all[k + 2] + PAD; i0 = Math.min(i0, Math.floor((all[k] - r) / TB)); i1 = Math.max(i1, Math.floor((all[k] + r) / TB)); j0 = Math.min(j0, Math.floor((all[k + 1] - r) / TB)); j1 = Math.max(j1, Math.floor((all[k + 1] + r) / TB)); }
  if (!n) return { n }; const J = j1 - j0 + 1, at = new Uint32Array((i1 - i0 + 1) * J + 1); let D = null, size = 0;
  for (const count of [true, false]) {
    for (let k = 0; k < n; k += 4) { const x = all[k], z = all[k + 1], r = all[k + 2] + PAD;
      for (let i = Math.floor((x - r) / TB); i <= Math.floor((x + r) / TB); i++) for (let j = Math.floor((z - r) / TB); j <= Math.floor((z + r) / TB); j++) {
        const c = (i - i0) * J + j - j0; if (count) { at[c]++; size++; } else { const o = --at[c] * 4; D[o] = x; D[o + 1] = z; D[o + 2] = r; D[o + 3] = all[k + 3]; } } }
    if (count) { D = new Float32Array(size * 4); let s = 0; for (let c = 0; c < at.length; c++) at[c] = s += at[c]; }
  }
  let used = 0; for (let c = 0; c + 1 < at.length; c++) if (at[c] !== at[c + 1]) used++;
  const K = new Uint32Array(used), S = new Uint32Array(used + 1); for (let c = 0, o = 0; c + 1 < at.length; c++) if (at[c] !== at[c + 1]) { K[o] = c; S[o++] = at[c]; } S[used] = size;
  go.push(K.buffer, S.buffer, D.buffer); return { n, i0, i1, j0, j1, J, K, S, D, size, used };
}
