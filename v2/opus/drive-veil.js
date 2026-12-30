// What the houses hide from a driver. From the height of a car most of the city stands behind the first row of houses, and all of it was drawn: on Guadalupe 1,200 of the 1,288 pieces in the lens
// are more than 400 m away. While somebody drives, opus/speed.js asks here for each piece of the city (houses, squares of far trees) whether it can be seen at all. Only loaded with the car.
// It must never hide what can be seen, so everything is reckoned to the safe side:
//   a house counts only up to its first LOW metres (what stands above that is asked of nobody), one metre lower than its roof, and only for what is wholly behind it;
//   a direction counts as closed only where one house covers all of it; a piece is left out only if its whole box is lower than the line over those walls in every direction of the lens;
//   and never anything nearer than NEAR metres.
const N = 900, STEP = 2 * Math.PI / N, NEAR = 140, REACH = 330, LOW = 10, K = 34, R0 = 10, Q = Math.log(1.12), GROUPS = new Set(['blender-tiles', 'trees']);
export function makeVeil(field) {
  const rise = new Float32Array(N * K), slope = new Float32Array(N), far = new Float32Array(N), seen = new Int32Array(N), walls = new WeakMap(), was = new Map(), boxes = new WeakMap(), state = { asked: 0, hid: 0, houses: 0, ms: 0, made: 0 };
  let ex = 1e9, ey = 0, ez = 0, mark = 0, turn = 0, yaw = 0, half = Math.PI;
  // the height of a house at each of its walls (its roof is not flat: wings, podiums), read once
  function wall(e) {
    const roofs = e.tops ? e.tops.length * 100 + e.tops.reduce((s, t) => s + (t.roof ? 1 : 0), 0) : 0, had = walls.get(e); if (had !== undefined && had.roofs === roofs) return had.h; const C = field.coords, h = [];
    for (const [a0, b0] of e.rings) for (let a = a0, b = b0 - 1; a < b0; b = a++) { let low = LOW + 1; const x = C[a * 2], z = C[a * 2 + 1], dx = C[b * 2] - x, dz = C[b * 2 + 1] - z; for (const t of [.1, .5, .9]) low = Math.min(low, field.topOf(e, x + dx * t, z + dz * t, 2.6)); h.push(low - 1); }
    walls.set(e, { roofs, h }); return h;
  }
  function house(e) {
    mark++; const C = field.coords, h = wall(e); let n = 0, any = false, lo = 1e9, hi = -1e9;
    for (const [a0, b0] of e.rings) for (let a = a0, b = b0 - 1; a < b0; b = a++) {
      const up = h[n++] - ey; if (up < 1) continue; const px = C[a * 2] - ex, pz = C[a * 2 + 1] - ez, qx = C[b * 2] - ex, qz = C[b * 2 + 1] - ez, dx = qx - px, dz = qz - pz, side = px * dz - pz * dx; if (Math.abs(side) < 1e-3) continue;
      let u = Math.atan2(pz, px), w = Math.atan2(qz, qx); if (w - u > Math.PI) w -= 2 * Math.PI; else if (u - w > Math.PI) u -= 2 * Math.PI; const i0 = Math.ceil(Math.min(u, w) / STEP), i1 = Math.floor(Math.max(u, w) / STEP); if (i1 < i0) continue;
      for (let i = i0; i <= i1; i++) { const t = side / (Math.cos(i * STEP) * dz - Math.sin(i * STEP) * dx); if (!(t > .3)) continue; const k = ((i % N) + N) % N, s = up / t; if (seen[k] !== mark) { seen[k] = mark; slope[k] = s; far[k] = t; } else { if (s > slope[k]) slope[k] = s; if (t > far[k]) far[k] = t; } }
      any = true; if (i0 < lo) lo = i0; if (i1 > hi) hi = i1;
    }
    if (!any) return; state.houses++;
    for (let i = lo; i < hi; i++) { const k = ((i % N) + N) % N, m = (k + 1) % N; if (seen[k] !== mark || seen[m] !== mark) continue; const r = Math.max(0, Math.ceil(Math.log(Math.max(far[k], far[m]) / R0) / Q)); if (r >= K) continue; const s = Math.min(slope[k], slope[m]), o = k * K + r; if (s > rise[o]) rise[o] = s; }
  }
  function look(x, y, z) {
    const t0 = performance.now(), B = 32; ex = x; ey = y; ez = z; rise.fill(0); state.houses = 0; const q = ++turn;
    for (let i = Math.floor((x - REACH) / B); i <= Math.floor((x + REACH) / B); i++) for (let j = Math.floor((z - REACH) / B); j <= Math.floor((z + REACH) / B); j++) { const L = field.buckets.get(i * 65536 + j); if (L === undefined) continue;
      for (let n = 0; n < L.length; n++) { const e = L[n]; if (was.get(e) === q) continue; was.set(e, q); if (e.top < 4 || x > e.minX - .5 && x < e.maxX + .5 && z > e.minZ - .5 && z < e.maxZ + .5) continue; house(e); } }
    for (let i = 0; i < N; i++) for (let k = 1, o = i * K; k < K; k++) if (rise[o + k] < rise[o + k - 1]) rise[o + k] = rise[o + k - 1];
    state.made++; state.ms += (performance.now() - t0 - state.ms) * .1;
  }
  // the box of a piece in the city, or null = always drawn
  const V = [0, 0, 0];
  function boxOf(o) {
    let r = null, p = o; while (p.parent && p.parent.parent) p = p.parent; const g = o.geometry, s = g && (o.boundingSphere || g.boundingSphere), m = o.matrixWorld.elements;
    if (GROUPS.has(p.name) && s && s.radius > 0 && o.isInstancedMesh !== true) {
      const c = s.center, k = Math.sqrt(Math.max(m[0] * m[0] + m[1] * m[1] + m[2] * m[2], m[4] * m[4] + m[5] * m[5] + m[6] * m[6], m[8] * m[8] + m[9] * m[9] + m[10] * m[10])), R = s.radius * k, x = m[0] * c.x + m[4] * c.y + m[8] * c.z + m[12], y = m[1] * c.x + m[5] * c.y + m[9] * c.z + m[13], z = m[2] * c.x + m[6] * c.y + m[10] * c.z + m[14]; r = [x - R, x + R, z - R, z + R, y + R];
      const b = g.boundingBox; if (b && b.max.x >= b.min.x) { const q = [1e9, -1e9, 1e9, -1e9, -1e9]; let low = 1e9; for (let i = 0; i < 8; i++) { const X = i & 1 ? b.max.x : b.min.x, Y = i & 2 ? b.max.y : b.min.y, Z = i & 4 ? b.max.z : b.min.z; V[0] = m[0] * X + m[4] * Y + m[8] * Z + m[12]; V[1] = m[1] * X + m[5] * Y + m[9] * Z + m[13]; V[2] = m[2] * X + m[6] * Y + m[10] * Z + m[14]; q[0] = Math.min(q[0], V[0]); q[1] = Math.max(q[1], V[0]); q[2] = Math.min(q[2], V[2]); q[3] = Math.max(q[3], V[2]); q[4] = Math.max(q[4], V[1]); low = Math.min(low, V[1]); }
        // (a box that does not fit its own hull is no box: some pieces carry one of another kind)
        const d = Math.hypot(q[1] - q[0], q[3] - q[2], q[4] - low) / 2; if (d > R * .4 && d < R * 1.8) r = [Math.max(r[0], q[0]), Math.min(r[1], q[1]), Math.max(r[2], q[2]), Math.min(r[3], q[3]), Math.min(r[4], q[4])]; }
      r[0] -= .5; r[1] += .5; r[2] -= .5; r[3] += .5; r[4] += .5; }
    boxes.set(o, r); return r;
  }
  function hides(o) {
    let b = boxes.get(o); if (b === undefined) b = boxOf(o); if (b === null) return false; const nx = Math.max(b[0] - ex, 0, ex - b[1]), nz = Math.max(b[2] - ez, 0, ez - b[3]), near = Math.hypot(nx, nz); state.asked++; if (near < NEAR) return false;
    const up = b[4] - ey, s = up > 0 ? up / near : 0, k = Math.min(K - 1, Math.floor(Math.log(near / R0) / Q)), mid = Math.atan2((b[2] + b[3]) / 2 - ez, (b[0] + b[1]) / 2 - ex); let u = 0, w = 0;
    for (let i = 0; i < 4; i++) { let a = Math.atan2(b[2 + (i >> 1)] - ez, b[i & 1] - ex) - mid; if (a > Math.PI) a -= 2 * Math.PI; else if (a < -Math.PI) a += 2 * Math.PI; if (a < u) u = a; if (a > w) w = a; }
    if (half < Math.PI) { let d = mid - yaw; if (d > Math.PI) d -= 2 * Math.PI; else if (d < -Math.PI) d += 2 * Math.PI; if (Math.abs(d) < Math.PI / 2) { u = Math.max(u, -half - d); w = Math.min(w, half - d); if (w < u) return false; } }      // (only what the lens sees of it)
    for (let i = Math.floor((mid + u) / STEP), e = Math.floor((mid + w) / STEP); i <= e; i++) if (rise[(((i % N) + N) % N) * K + k] <= s) return false;
    state.hid++; return true;
  }
  // for one picture of the city: null = this lens is too high up for it to be worth anything
  function veil(camera) {
    const m = camera.matrixWorld.elements, P = camera.projectionMatrix.elements; if (!field.ready || m[13] > 14 || m[13] < .3 || P[11] === 0) return null; if (Math.abs(m[12] - ex) + Math.abs(m[13] - ey) + Math.abs(m[14] - ez) > .02) look(m[12], m[13], m[14]);
    const flat = Math.hypot(m[8], m[10]); if (flat < .8) half = Math.PI; else { yaw = Math.atan2(-m[10], -m[8]); half = Math.atan((1 + Math.abs(P[8])) / P[0] / Math.max(.3, flat - Math.abs(m[9]) * (1 + Math.abs(P[9])) / P[5])) + .05; } return hides;
  }
  return { veil, state };
}
