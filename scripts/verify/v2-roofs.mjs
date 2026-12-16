/**
 * v2-roofs.mjs - the pitched-roof rule of the plain buildings (v2/city-worker.js rectOf, coverOrtho, pitchedRoof; LOOK.PITCHED).
 *
 *   node scripts/verify/v2-roofs.mjs
 *
 * Node only (no browser, no server, about a second). It lifts the three functions out of the worker's source and checks, on outlines
 * whose answer is known (a rectangle, L, T, U, a plus, a rotated L, an L with a stray vertex, an angled outline):
 *   - the cover: every rectangle lies inside the outline (no wing of roof over open ground), and together they cover all of it
 *     (sampled on a 0.25 m grid); an angled outline gets no cover (it keeps its flat top);
 *   - the roof: every slope of a hipped and of a gabled roof faces up, and every vertex lies at or under the ridge and at or over
 *     the eave (less the overhang's drop).
 * Exit 1 on any failure.
 */
import fs from 'node:fs';

const src = fs.readFileSync(new URL('../../v2/city-worker.js', import.meta.url), 'utf8');
const grab = (name) => {
  const i = src.indexOf('function ' + name + '(');
  if (i < 0) throw new Error('v2/city-worker.js has no function ' + name);
  let d = 0, j = src.indexOf('{', i);
  for (;; j++) { if (src[j] === '{') d++; if (src[j] === '}' && --d === 0) break; }
  return src.slice(i, j + 1);
};
let fns;
try { fns = new Function(['area', 'pointInRing', 'rectOf', 'coverOrtho', 'pitchedRoof'].map(grab).join('\n') + '; return { area, pointInRing, rectOf, coverOrtho, pitchedRoof };')(); }
catch (e) { console.log('FAIL ' + e.message); process.exit(1); }
const { area, pointInRing, rectOf, coverOrtho, pitchedRoof } = fns;
const look = fs.readFileSync(new URL('../../v2/look.js', import.meta.url), 'utf8');
const MAX_PARTS = +(/MAX_PARTS:\s*(\d+)/.exec(look) || [])[1];

let failed = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failed++; };

const rot = (r, deg, dx = 0, dz = 0) => { const c = Math.cos(deg * Math.PI / 180), s = Math.sin(deg * Math.PI / 180); return r.map(([x, z]) => [x * c - z * s + dx, x * s + z * c + dz]); };
const SHAPES = {
  rectangle: [[0, 0], [12, 0], [12, 7], [0, 7]],
  L: [[0, 0], [10, 0], [10, 5], [5, 5], [5, 10], [0, 10]],
  T: [[0, 0], [12, 0], [12, 4], [8, 4], [8, 10], [4, 10], [4, 4], [0, 4]],
  U: [[0, 0], [12, 0], [12, 10], [8, 10], [8, 4], [4, 4], [4, 10], [0, 10]],
  plus: [[4, 0], [8, 0], [8, 4], [12, 4], [12, 8], [8, 8], [8, 12], [4, 12], [4, 8], [0, 8], [0, 4], [4, 4]],
  'rotated L, far from the origin': rot([[0, 0], [10, 0], [10, 5], [5, 5], [5, 10], [0, 10]], 37, 812, -455),
  'L with a stray vertex on one wall': [[0, 0], [5, 0.15], [10, 0], [10, 5], [5, 5], [5, 10], [0, 10]],
};

const partHas = (q, x, z, tol) => {
  const dx = x - q.c[0], dz = z - q.c[1], u = dx * q.u[0] + dz * q.u[1], v = -dx * q.u[1] + dz * q.u[0];
  return Math.abs(u) <= q.a + tol && Math.abs(v) <= q.b + tol;
};
for (const [name, r] of Object.entries(SHAPES)) {
  const R = rectOf(r);
  const parts = R.k >= 0.9 ? [R] : coverOrtho(r, R, MAX_PARTS || 4);
  if (!parts) { check(false, `${name}: covered`); continue; }
  // inside: the corners of every part, pulled 0.3 m in, are inside the outline
  let outside = 0;
  for (const q of parts) for (const [su, sv] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const u = su * (q.a - 0.3), v = sv * (q.b - 0.3);
    if (!pointInRing(q.c[0] + u * q.u[0] - v * q.u[1], q.c[1] + u * q.u[1] + v * q.u[0], r)) outside++;
  }
  // covered: grid points inside the outline (0.3 m from its walls) are in some part
  let xs = r.map((p) => p[0]), zs = r.map((p) => p[1]), n = 0, missed = 0;
  for (let x = Math.min(...xs); x <= Math.max(...xs); x += 0.25) for (let z = Math.min(...zs); z <= Math.max(...zs); z += 0.25) {
    if (!pointInRing(x, z, r)) continue;
    let near = false; for (const [dx, dz] of [[0.3, 0], [-0.3, 0], [0, 0.3], [0, -0.3]]) if (!pointInRing(x + dx, z + dz, r)) near = true;
    if (near) continue;
    n++; if (!parts.some((q) => partHas(q, x, z, 0.05))) missed++;
  }
  check(outside === 0 && missed === 0 && n > 0, `${name}: ${parts.length} rectangle(s), corners outside the outline ${outside}, inner points not roofed ${missed} of ${n}`);
}
{
  const r = [[0, 0], [10, 0], [14, 6], [0, 8]], R = rectOf(r);
  check(R.k < 0.9 && coverOrtho(r, R, 4) === null, 'an angled outline gets no cover (keeps its flat top)');
}

// the roof itself
for (const SHAPE of ['hip', 'gable']) {
  const buf = { pos: [], nrm: [], col: [], fac: [], idx: [], get n() { return this.pos.length / 3; } };
  const R = rectOf([[0, 0], [12, 0], [12, 7], [0, 7]]), P = { SHAPE, OVERHANG_M: 0.35 };
  pitchedRoof(buf, R, 6, 7.75, [1, 1, 1], [2, 2, 2], P);
  let down = 0, bad = 0;
  for (let t = 0; t < buf.idx.length; t += 3) {
    const [A, B, C] = [0, 1, 2].map((k) => buf.idx[t + k] * 3).map((i) => buf.pos.slice(i, i + 3));
    const e1 = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], e2 = [C[0] - A[0], C[1] - A[1], C[2] - A[2]];
    const ny = e1[2] * e2[0] - e1[0] * e2[2];
    const isRoof = buf.col[buf.idx[t] * 3] === 2;
    if (isRoof && ny <= 0) down++;
  }
  for (let i = 1; i < buf.pos.length; i += 3) if (buf.pos[i] > 7.75 + 1e-6 || buf.pos[i] < 6 - 0.35 * 1.75 / 3.5 - 1e-6) bad++;
  check(down === 0 && bad === 0 && buf.idx.length > 0, `${SHAPE} roof: ${buf.idx.length / 3} triangles, slopes facing down ${down}, vertices outside eave..ridge ${bad}`);
}

console.log(failed ? `${failed} failed` : 'ok');
process.exit(failed ? 1 : 0);
