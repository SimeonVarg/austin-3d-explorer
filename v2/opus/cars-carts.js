// Five small utility carts on UT's Speedway mall (Claude Opus 5.6). Part of cars.js, only with ?opus=1. No car drives on the mall; now and then a service cart stands there.
// One shared model, one draw. It has the attributes of the far cars (position, normal, color, bodyPanel), so the car paint draws it and no new shader is made.
// Places: the City's air photo of March 2025 shows a small vehicle at the first four, within 16 m (an orange cart by the library, a white one by Gregory Gym, two
// service vehicles at the edge of the brick); the fifth, by the north end, is my own. All stand at an edge of the brick, clear of trunks and of the walking people (one turns round at 168, 391) (lanes/cars/tools/malls.py clears the cars).
import * as THREE from 'three';

const WHITE = '#ecebe4', ORANGE = '#ad4d02';      // the university's burnt orange (#bf5700), a little worn
// x, z (city metres), direction the front looks to (degrees: 90 = south, 270 = north), paint
export const CARTS = [[161.5, 296.5, 278, ORANGE], [214, 282, 185, WHITE], [219.1, -77, 275.6, WHITE], [168.1, 394.3, 95.2, WHITE], [231.6, -226, 274.6, ORANGE]];
export const CART_SIZE = [2.72, 1.24], FLOOR_Y = .006;      // plazas.js lays the brick at .006

export function cartShape() {
  const P = [], N = [], C = [], B = [], put = (p, n, ink, k = 1) => { P.push(...p); N.push(...n); C.push(...(ink || [k, k, k])); B.push(ink ? 0 : 1); };      // ink null = the cart's paint
  const DARK = [.022, .023, .025], TYRE = [.014, .014, .015], HUB = [.30, .30, .29], SEAT = [.085, .078, .068], STEEL = [.10, .105, .11], LAMP = [.62, .62, .58], RED = [.23, .012, .010], TOOL = [.05, .07, .10];
  const face = (pts, ink, k) => {      // flat, corners counter-clockwise from outside
    const [a, b, c] = pts, u = b.map((v, i) => v - a[i]), v = c.map((w, i) => w - a[i]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1, m = n.map((x) => x / l);
    for (let i = 1; i + 1 < pts.length; i++) for (const p of [pts[0], pts[i], pts[i + 1]]) put(p, m, ink, k);
  };
  // a side view (x, y; counter-clockwise) drawn out to the width z0..z1
  const slab = (S, z0, z1, ink, k) => {
    const tri = THREE.ShapeUtils.triangulateShape(S.map(([x, y]) => new THREE.Vector2(x, y)), []);
    for (const t of tri) { const q = t.map((i) => S[i]); face(q.map(([x, y]) => [x, y, z1]), ink, k); face(q.reverse().map(([x, y]) => [x, y, z0]), ink, k); }
    S.forEach(([x, y], i) => { const [a, b] = S[(i + 1) % S.length]; face([[x, y, z1], [x, y, z0], [a, b, z0], [a, b, z1]], ink, k); });
  };
  const box = (x0, x1, y0, y1, z0, z1, ink, k) => slab([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], z0, z1, ink, k);
  const both = (f) => { f(1); f(-1); }, side = (d, a, b) => d > 0 ? [a, b] : [-b, -a];
  const arch = (cx, r = .30) => [180, 150, 120, 90, 60, 30, 0].map((g) => { const t = g * Math.PI / 180; return [cx + r * Math.cos(t), .235 + r * Math.sin(t)]; });
  const FRONT = .88, REAR = -.86;
  // frame and floor
  box(-1.28, 1.24, .24, .33, -.40, .40, DARK); box(-.10, .72, .31, .355, -.57, .57, STEEL); box(1.26, 1.36, .30, .44, -.50, .50, DARK); box(-1.36, -1.30, .30, .40, -.46, .46, DARK);
  // nose: a sloping cowl with the wheel cut out of its sides
  slab([[.52, .33], ...arch(FRONT), [1.27, .30], [1.32, .56], [1.24, .74], [1.02, .90], [.80, .97], [.70, .97], [.66, .60]], -.58, .58, null);
  // body under the seat and the load bed
  slab([[-1.34, .34], [REAR - .30, .34], ...arch(REAR).slice(1, -1), [REAR + .30, .34], [-.12, .34], [-.06, .60], [-.44, .60], [-.46, .67], [-1.34, .67]], -.58, .58, null);
  box(-1.34, -.50, .67, .685, -.56, .56, DARK); both((d) => box(-1.34, -.50, .67, .93, ...side(d, .555, .60), null)); box(-.53, -.49, .67, .93, -.555, .555, null, .96); box(-1.36, -1.32, .67, .93, -.60, .60, null, .96);
  box(-.98, -.60, .685, .97, -.50, -.06, TOOL);      // a tool box
  // seat
  slab([[-.40, .60], [.06, .60], [.09, .67], [.05, .715], [-.36, .70]], -.52, .52, SEAT); slab([[-.42, .74], [-.33, .74], [-.40, 1.12], [-.47, 1.12]], -.52, .52, SEAT);
  // wheels: a round tyre with a bright hub
  const K = 14, R = .235; for (const cx of [FRONT, REAR]) both((d) => { const zi = d * .40, zo = d * .585, at = (i, r, z) => { const t = i / K * Math.PI * 2; return [cx + r * Math.cos(t), R + r * Math.sin(t), z]; };
    for (let i = 0; i < K; i++) { const n = (j) => [Math.cos(j / K * Math.PI * 2), Math.sin(j / K * Math.PI * 2), 0], q = [[at(i, R, zo), n(i)], [at(i, R, zi), n(i)], [at(i + 1, R, zi), n(i + 1)], [at(i + 1, R, zo), n(i + 1)]]; if (d < 0) q.reverse(); for (const j of [0, 1, 2, 0, 2, 3]) put(...q[j], TYRE); }
    const disc = (r, z, ink, step = 1) => { const q = []; for (let i = 0; i < K; i += step) q.push(at(i, r, z)); if (d < 0) q.reverse(); face(q, ink); }; disc(R, zo, TYRE); disc(R * .55, zo + d * .012, HUB); disc(R * .2, zo + d * .02, DARK, 2); });
  // posts: a square bar from a to b
  const bar = (a, b, w, ink) => { const h = w / 2, p = (q, x, z) => [q[0] + x, q[1], q[2] + z]; for (const [u, v] of [[[h, h], [h, -h]], [[h, -h], [-h, -h]], [[-h, -h], [-h, h]], [[-h, h], [h, h]]]) face([p(a, ...u), p(a, ...v), p(b, ...v), p(b, ...u)], ink); };
  both((d) => { bar([.80, .96, d * .54], [.56, 1.86, d * .54], .035, DARK); bar([-.47, .66, d * .54], [-.52, 1.86, d * .54], .035, DARK); }); box(.555, .585, 1.80, 1.83, -.54, .54, DARK); box(-.50, -.465, 1.16, 1.19, -.54, .54, DARK);
  // roof: a shell with round corners and a soft edge
  const ring = (x0, x1, w, r, y) => { const q = []; for (const [sx, sz, a] of [[1, 1, 0], [-1, 1, 90], [-1, -1, 180], [1, -1, 270]]) for (const g of [0, 30, 60, 90]) { const t = (a + g) * Math.PI / 180; q.push([(sx > 0 ? x1 - r : x0 + r) + r * Math.cos(t), y, sz * (w - r) + r * Math.sin(t)]); } return q; };
  const L = [ring(-.74, .74, .62, .12, 1.86), ring(-.76, .76, .64, .13, 1.895), ring(-.70, .70, .58, .12, 1.94)]; for (let k = 0; k < 2; k++) L[k].forEach((p, i) => { const j = (i + 1) % L[k].length; face([L[k][j], p, L[k + 1][i], L[k + 1][j]], null); }); face([...L[2]].reverse(), null, 1.02); face(L[0], [.16, .16, .155]);
  // steering wheel
  const c = [.50, 1.03, -.27], e = [[-.42, .907, 0], [0, 0, 1]], S = 10, rim = (i, r, h) => { const t = i / S * Math.PI * 2, u = Math.cos(t) * r, v = Math.sin(t) * r; return [c[0] + e[0][0] * u + h * .907, c[1] + e[0][1] * u + h * .42, c[2] + v]; };
  for (let i = 0; i < S; i++) { face([rim(i, .185, 0), rim(i, .155, 0), rim(i + 1, .155, 0), rim(i + 1, .185, 0)], DARK); face([rim(i, .155, .02), rim(i, .185, .02), rim(i + 1, .185, .02), rim(i + 1, .155, .02)], DARK); } bar([.72, .80, -.27], [.51, 1.02, -.27], .035, DARK); box(.66, .78, .97, 1.0, -.50, .50, DARK);
  // lamps
  both((d) => { box(1.285, 1.33, .575, .665, ...side(d, .34, .50), LAMP); box(-1.375, -1.36, .72, .80, ...side(d, .48, .57), RED); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('bodyPanel', new THREE.Uint8BufferAttribute(B, 1)); return g;
}

// the list in the form cars.js keeps its parked cars in (one cell)
export function cartCell(paint) {
  const n = CARTS.length, at = new Float32Array(n * 4), ink = new Uint8Array(n * 4), size = new Uint8Array(n * 4), x = Math.round(CARTS.reduce((s, c) => s + c[0], 0) / n), z = Math.round(CARTS.reduce((s, c) => s + c[1], 0) / n);
  CARTS.forEach(([cx, cz, a, h], i) => { const c = new THREE.Color(h).multiplyScalar(paint * 255); at.set([cx - x, cz - z, FLOOR_Y, a * Math.PI / 180], i * 4); ink.set([c.r, c.g, c.b, 60 + i * 40], i * 4); size.set([CART_SIZE[0] / 8 * 255, CART_SIZE[1] / 8 * 255, 0, 128], i * 4); });
  return { x, z, n, at, ink32: new Uint32Array(ink.buffer), size32: new Uint32Array(size.buffer) };
}
