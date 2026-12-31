// The Red Line train and its crossings (Claude Opus 5.6, 31 Dec): a diesel train of 41 m that drives from the Downtown Station to the north and back, gates that close before it, red lamps that flash, cars that wait.
// Built here by numbers after photographs of the real one, with the attributes of the far cars (position, normal, color, bodyPanel): the car paint draws it and no new card program is made. x = forward, y = up from the top of the rail.
// Where it is and when: train-way.js. ?opus=1, off with &train=0
import * as THREE from 'three';
import { TRAIN, readTrain, stopCars } from './train-way.js';
const WHITE = [.23, .236, .243], SILVER = [.14, .145, .15], RED = [.120, .0032, .0062], ROOF = [.125, .129, .133], PLANT = [.085, .088, .092], DARK = [.0080, .0086, .0095], RIM = [.0045, .0048, .0054], GLASS = [.0060, .0085, .0105], STEEL = [.022, .021, .020], INK = [.0090, .0096, .0108], LAMP = [.85, .82, .72], TAIL = [.45, .012, .010], AMBER = [.95, .40, .04];
const X0 = -13.7, CX = 5.0;      // the end car: s from X0 (its inner end) to 0 is straight, 0..1 is the nose; x = s + CX - ... (its middle is x = 0)

// (the numbers are .3 to .4 of the measured ones, like the cars' own paint, CARS.PAINT: this sun is 8 times the light of a photo's middle grey)

// ── writing faces ──
function pen() {
  const P = [], N = [], C = [], B = []; const nor = (a, b, c) => { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1; return [n[0] / l, n[1] / l, n[2] / l]; };
  const tri = (a, b, c, na, nb, nc, ink, shine) => { for (const [p, n] of [[a, na], [b, nb], [c, nc]]) { P.push(p[0], p[1], p[2]); N.push(n[0], n[1], n[2]); C.push(ink[0], ink[1], ink[2]); B.push(shine); } };
  // a flat piece whose front looks to the side of `out`
  const flat = (p, out, ink, shine = 0) => { let n = nor(p[0], p[1], p[2]); if (n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0) { p = p.slice().reverse(); n = nor(p[0], p[1], p[2]); } for (let i = 1; i + 1 < p.length; i++) tri(p[0], p[i], p[i + 1], n, n, n, ink, shine); };
  // a quad of a round surface: its corners bring their own normals
  const soft = (p, n, ink, shine) => { const m = nor(p[0], p[1], p[2]), k = m[0] * n[0][0] + m[1] * n[0][1] + m[2] * n[0][2] < 0 ? [0, 3, 2, 1] : [0, 1, 2, 3]; tri(p[k[0]], p[k[1]], p[k[2]], n[k[0]], n[k[1]], n[k[2]], ink, shine); tri(p[k[0]], p[k[2]], p[k[3]], n[k[0]], n[k[2]], n[k[3]], ink, shine); };
  const box = (x0, x1, y0, y1, z0, z1, ink, skip = '', shine = 0) => { const q = (a, b, c, d, o, k, f = 1) => skip.includes(k) || flat([a, b, c, d], o, ink.map((v) => v * f), shine);
    q([x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1], [0, 1, 0], 't'); q([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], 'u'); q([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], 'r'); q([x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [0, 0, -1], 'l'); q([x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0], [1, 0, 0], 'f'); q([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], 'b'); };
  const wheel = (x, y, r, z, d, ink, n = 14) => { const q = []; for (let i = 0; i < n; i++) q.push([x + Math.cos(i / n * Math.PI * 2) * r, y + Math.sin(i / n * Math.PI * 2) * r, z]); flat(q, [0, 0, d], ink); };
  const done = () => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('bodyPanel', new THREE.Uint8BufferAttribute(B, 1, true)); g.setIndex(new THREE.BufferAttribute(P.length / 3 > 65535 ? Uint32Array.from({ length: P.length / 3 }, (_, i) => i) : Uint16Array.from({ length: P.length / 3 }, (_, i) => i), 1)); return g; };
  return { flat, soft, box, wheel, done, get n() { return P.length / 9; } };
}

// ── the skin of an end car: lines that run along it, each a curve in the nose. [s, x, y, z] knots; between them a smooth curve ──
const LINES = [      // from the skirt up to the middle of the roof (which becomes the middle of the windscreen)
  [[0, 5.0, .36, 1.40], [.35, 6.3, .38, 1.38], [.7, 7.45, .46, 1.26], [1, 8.15, .60, 1.02]],
  [[0, 5.0, .74, 1.455], [.35, 6.35, .76, 1.44], [.7, 7.62, .82, 1.32], [1, 8.38, .88, 1.05]],
  [[0, 5.0, 1.30, 1.475], [.35, 6.3, 1.30, 1.46], [.7, 7.45, 1.30, 1.36], [1, 8.32, 1.30, 1.06]],
  [[0, 5.0, 1.52, 1.475], [.35, 6.25, 1.50, 1.455], [.7, 7.20, 1.43, 1.38], [1, 8.24, 1.34, 1.07]],
  [[0, 5.0, 2.78, 1.445], [.35, 6.05, 2.58, 1.42], [.7, 7.03, 1.86, 1.365], [1, 8.12, 1.39, 1.10]],
  [[0, 5.0, 2.96, 1.415], [.35, 6.12, 2.80, 1.39], [.7, 7.20, 2.06, 1.325], [1, 8.14, 1.42, 1.09]],
  [[0, 5.0, 3.36, 1.20], [.35, 6.42, 3.14, 1.16], [.7, 7.60, 2.30, 1.09], [1, 8.32, 1.44, .97]],
  [[0, 5.0, 3.60, .80], [.35, 6.55, 3.36, .78], [.7, 7.84, 2.42, .74], [1, 8.50, 1.45, .66]],
  [[0, 5.0, 3.70, .34], [.35, 6.62, 3.46, .33], [.7, 7.95, 2.49, .31], [1, 8.585, 1.455, .28]],
  [[0, 5.0, 3.71, 0], [.35, 6.63, 3.47, 0], [.7, 7.965, 2.50, 0], [1, 8.60, 1.46, 0]]];
const curve = LINES.map((K) => { const s = K.map((k) => k[0]), n = K.length, slope = [1, 2, 3].map((c) => { const d = []; for (let i = 0; i < n; i++) d.push(i === 0 ? (c === 1 ? (K[1][1] - K[0][1]) / s[1] : 0) : i === n - 1 ? (K[i][c] - K[i - 1][c]) / (s[i] - s[i - 1]) : (K[i + 1][c] - K[i - 1][c]) / (s[i + 1] - s[i - 1])); return d; });
  return (t) => { if (t <= 0) return [K[0][1] + t, K[0][2], K[0][3]]; let i = 0; while (i < n - 2 && t > s[i + 1]) i++; const h = s[i + 1] - s[i], u = (t - s[i]) / h, u2 = u * u, u3 = u2 * u; return [1, 2, 3].map((c) => (2 * u3 - 3 * u2 + 1) * K[i][c] + (u3 - 2 * u2 + u) * h * slope[c - 1][i] + (3 * u2 - 2 * u3) * K[i + 1][c] + (u3 - u2) * h * slope[c - 1][i + 1]); }; });
// a point of the skin: t along, v = which line (2.5 = half way from line 2 to line 3), d = side, out = metres in front of it
const raw = (t, v) => { const i = Math.max(0, Math.min(LINES.length - 2, Math.floor(v))), u = v - i, a = curve[i](t), b = curve[i + 1](t); return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u]; };
function skin(t, v, d = 1, out = 0) {
  const e = .02, a = raw(t - e, v), b = raw(Math.min(1, t + e), v), lo = raw(t, Math.max(0, v - .35)), hi = v + .35 > LINES.length - 1 ? (() => { const m = raw(t, 2 * (LINES.length - 1) - v - .35); return [m[0], m[1], -m[2]]; })() : raw(t, v + .35), p = raw(t, v), u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]];
  let n = [w[1] * u[2] - w[2] * u[1], w[2] * u[0] - w[0] * u[2], w[0] * u[1] - w[1] * u[0]]; const l = Math.hypot(...n) || 1; n = n.map((q) => q / l); if (n[2] * .6 + n[1] * .5 + n[0] * .3 < 0) n = n.map((q) => -q);
  return { p: [p[0] + n[0] * out, p[1] + n[1] * out, d * (p[2] + n[2] * out)], n: [n[0], n[1], d * n[2]] };
}
const LETTER = { M: [[0, 0, 0, 1], [0, 1, .5, .25], [.5, .25, 1, 1], [1, 1, 1, 0]], E: [[0, 0, 0, 1], [0, 1, .8, 1], [0, .5, .7, .5], [0, 0, .8, 0]], T: [[.4, 0, .4, 1], [0, 1, .8, 1]], R: [[0, 0, 0, 1], [0, 1, .6, 1], [.6, 1, .75, .85], [.75, .85, .75, .65], [.75, .65, .6, .48], [.6, .48, 0, .48], [.4, .48, .8, 0]], O: [[.2, 0, 0, .25], [0, .25, 0, .75], [0, .75, .2, 1], [.2, 1, .65, 1], [.65, 1, .85, .75], [.85, .75, .85, .25], [.85, .25, .65, 0], [.65, 0, .2, 0]], A: [[0, 0, .42, 1], [.42, 1, .84, 0], [.16, .36, .68, .36]], I: [[.1, 0, .1, 1]], L: [[0, 0, 0, 1], [0, 0, .7, 0]] }, WIDE = { M: 1, E: .8, T: .8, R: .8, O: .85, A: .84, I: .2, L: .7 };

// night = how bright the lit windows are (0: by day the glass is dark)
export function endCar(night = 0) {
  const w = pen(), top = LINES.length - 1;
  const ink = (v, t) => v < 1 ? SILVER : v < 5 ? WHITE : v < 6 ? RED : t > .16 && v > 6 ? INK : v < 7 ? RED : ROOF;
  const T = [X0, -10.4, -7, -3.5, 0, .05, .1, .16, .22, .28, .35, .42, .49, .56, .63, .7, .77, .84, .9, .95, 1];
  for (const d of [1, -1]) {
    for (let i = 0; i + 1 < T.length; i++) for (let k = 0; k < top; k++) { const m = (T[i] + T[i + 1]) / 2; let c = ink(k + .5, m); if (k === 6 && m < .16) c = ROOF; const q = [skin(T[i], k, d), skin(T[i + 1], k, d), skin(T[i + 1], k + 1, d), skin(T[i], k + 1, d)], glass = k >= 6 && m > .16; w.soft(q.map((a) => a.p), q.map((a) => a.n), glass ? GLASS : c, glass ? 191 : k > 5 && m < .16 ? 0 : 255); }
    // a piece laid on the skin
    const patch = (t0, t1, v0, v1, c, shine = 0, out = .012, slant = 0) => { const n = Math.max(1, Math.ceil(Math.max(0, t1 - Math.max(0, t0)) / .06) + (t0 < 0 ? 1 : 0)), at = (i) => t0 < 0 && t1 > 0 ? (i === 0 ? t0 : (i - 1) / (n - 1) * t1) : t0 + (t1 - t0) * i / n, V = v1 - v0 > .8 ? [0, .5, 1] : [0, 1];
      for (let i = 0; i < n; i++) for (let j = 0; j + 1 < V.length; j++) { const f = (a, b) => skin(at(a) + slant * (V[b] - .5), v0 + (v1 - v0) * V[b], d, out), q = [f(i, j), f(i + 1, j), f(i + 1, j + 1), f(i, j + 1)]; w.soft(q.map((a) => a.p), q.map((a) => a.n), c, shine); } };
    // the dark band with its panes. In the nose it runs to a point; there sits the driver
    const lit = (t0, t1, hi = 1) => { if (!night) { patch(t0, t1, 3.06, 3.94, GLASS, 191, .018); return; } const c = (k) => [1, .86, .62].map((q) => q * night * k * hi); patch(t0, t1, 3.52, 3.94, c(1), 0, .018); patch(t0, t1, 3.06, 3.52, c(.42), 0, .018); for (let x = t0 + .3; x < t1 - .3; x += .78) patch(x, x + .42, 3.06, 3.36, [.10 * night, .012 * night, .012 * night], 0, .022); };
    patch(-13.2, .96, 2.98, 4.02, RIM, 0, .008); for (const [a, b] of [[-13.05, -11.75], [-11.63, -10.33], [-10.21, -8.95], [-6.35, -5.15], [-5.03, -3.83], [-3.71, -2.75]]) lit(a, b); patch(-2.55, -.72, 3.06, 3.94, GLASS, 191, .018); patch(-.6, .90, 3.06, 3.94, GLASS, 191, .018);
    patch(-2.68, -2.62, 1, 5, SILVER, 0, .004); patch(-2.95, -2.72, 3.35, 3.8, RED, 0, .024);
    // the doors: red, two leaves with tall panes
    patch(-8.78, -6.52, .42, 4.28, RIM, 0, .010); for (const [a, b] of [[-8.72, -7.68], [-7.62, -6.58]]) { patch(a, b, .5, 4.2, RED, 255, .020); if (night) patch(a + .2, b - .2, 2.1, 3.9, [1, .86, .62].map((q) => q * night * .8), 0, .026); else patch(a + .2, b - .2, 2.1, 3.9, GLASS, 191, .026); }
    // METRORAIL on the side below the windows
    { const h = .30, y0 = .92, word = 'METRORAIL', gap = .11; let len = 0; for (const l of word) len += WIDE[l] * h * .92 + gap; let x = d > 0 ? CX - 2.55 - 0 : CX - 2.55 + len; word.split('').forEach((l, i) => { for (const [a, b, c, e] of LETTER[l]) { const L = Math.hypot((c - a) * h * .92, (e - b) * h) || 1, ux = (c - a) * h * .92 / L, uy = (e - b) * h / L, k = .026, sl = i > 4 ? .18 : 0, f = (px, py) => { const q = (px + (py) * sl); return [x + d * q, y0 + py, d * (1.455 + (y0 + py - .74) / .56 * .020 + .012)]; };
        const X = a * h * .92, Y = b * h, X2 = c * h * .92, Y2 = e * h; w.flat([f(X - ux * k * .8 - uy * k, Y - uy * k * .8 + ux * k), f(X2 + ux * k * .8 - uy * k, Y2 + uy * k * .8 + ux * k), f(X2 + ux * k * .8 + uy * k, Y2 + uy * k * .8 - ux * k), f(X - ux * k * .8 + uy * k, Y - uy * k * .8 - ux * k)], [0, 0, d], i > 4 ? RED : INK); } x += d * (WIDE[l] * h * .92 + gap); }); }
    // the front below the windscreen: black eyes with the lamps, a red strip, buffers
    const F = (u, y) => { const z = u * 1.06, q = Math.pow(Math.abs(u), 2.6); return [8.62 - .27 * q + (y < 1.0 ? -.03 : 0) - Math.max(0, y - 1.3) * .22, y, d * z]; }, row = (y0, y1, u0, u1, c, shine, out = 0) => { const n = Math.max(1, Math.round((u1 - u0) * 6)); for (let i = 0; i < n; i++) { const a = u0 + (u1 - u0) * i / n, b = u0 + (u1 - u0) * (i + 1) / n, q = [F(a, y0), F(b, y0), F(b, y1), F(a, y1)].map((p) => [p[0] + out, p[1], p[2]]); w.flat(q, [1, 0, .4 * d * (a + b)], c, shine); } };
    row(1.10, 1.46, 0, 1, INK, 255); row(.86, 1.10, 0, 1, RED, 255); row(.60, .86, 0, .97, DARK, 0, -.05);
    for (const [u, y, r, c] of [[.70, 1.28, .10, LAMP], [.70, .98, .075, TAIL]]) { const m = F(u, y), q = []; for (let i = 0; i < 12; i++) q.push([m[0] + .025 - Math.cos(i / 12 * 6.2832) * .02 * d * d, m[1] + Math.sin(i / 12 * 6.2832) * r, m[2] + Math.cos(i / 12 * 6.2832) * r]); w.flat(q, [1, 0, 0], c, 191); }
    w.box(8.30, 9.02, .56, .84, d > 0 ? .52 : -1.02, d > 0 ? 1.02 : -.52, DARK); for (let k = 0; k < 3; k++) w.box(8.42, 9.035, .60 + k * .08, .63 + k * .08, d > 0 ? .50 : -1.04, d > 0 ? 1.04 : -.50, RIM, 'tu');
    // wheels and frame below, seen under the skirt
    for (const x of [3.4, 5.5]) { w.wheel(x, .36, .36, d * .80, d, STEEL); w.wheel(x, .36, .20, d * .815, d, DARK, 10); } w.box(2.4, 6.4, .22, .50, d > 0 ? .84 : -.98, d > 0 ? .98 : -.84, DARK, 'tu');
    // the wiper and the edge of the windscreen
    if (d > 0) for (let i = 0; i < 10; i++) { const f = (u, e) => skin(.95 - .5 * u, 8.5 - 1.3 * u + e, 1, .035).p; w.flat([f(i / 10, -.05), f(i / 10, .05), f((i + 1) / 10, .05), f((i + 1) / 10, -.05)], [1, .6, .1], RIM); }
  }
  // roof plant, the number of the line behind the glass, coupler, the floor from below, the inner end
  w.box(-6.9, -3.6, 3.62, 3.90, -.92, .92, PLANT, 'u'); w.box(-1.2, 2.6, 3.62, 3.88, -.86, .86, SILVER, 'u'); for (let k = 0; k < 4; k++) w.box(-6.6 + k * .78, -6.1 + k * .78, 3.88, 3.92, -.62, .62, RIM, 'u'); for (const x of [-7.9, 3.9]) w.box(x - .3, x + .3, 3.66, 3.80, -.3, .3, SILVER, 'u');
  for (let i = 0; i < 9; i++) { const z = -.42 + i * .095, a = skin(.235, 8.4, 1, .02).p, b = skin(.275, 8.4, 1, .02).p; w.flat([[a[0], a[1], z], [a[0], a[1], z + .06], [b[0], b[1], z + .06], [b[0], b[1], z]], [1, .6, 0], AMBER.map((q) => q * (night ? night * .5 : 1))); }
  w.box(8.3, 9.25, .52, .80, -.14, .14, DARK); w.box(9.05, 9.36, .44, .88, -.24, .24, STEEL); w.box(X0 + CX, 6.9, .30, .37, -1.30, 1.30, RIM, 'tlr'); { const q = []; for (let k = 0; k <= top; k++) q.push(skin(X0, k, 1).p); for (let k = top; k--;) q.push(skin(X0, k, -1).p); w.flat(q, [-1, 0, 0], DARK); }
  return w.done();
}
// the machine in the middle, on its own four wheels, with the two bellows
export function midCar() {
  const w = pen(), L = 2.18, half = [[1.40, .30], [1.455, .74], [1.475, 1.30], [1.455, 2.60], [1.415, 2.96], [1.20, 3.36], [.80, 3.60], [0, 3.71]], inks = [SILVER, WHITE, WHITE, WHITE, RED, ROOF, ROOF];
  for (const d of [1, -1]) {
    for (let k = 0; k + 1 < half.length; k++) w.flat([[-L, half[k][1], d * half[k][0]], [L, half[k][1], d * half[k][0]], [L, half[k + 1][1], d * half[k + 1][0]], [-L, half[k + 1][1], d * half[k + 1][0]]], [0, k > 4 ? 1 : 0, d], inks[k], k < 5 ? 255 : 0);
    const wall = (x0, x1, y0, y1, c, o = .012, shine = 0) => { const z = (y) => d * (1.475 - Math.max(0, y - 1.30) * .0154 - Math.max(0, 1.3 - y) * .036 + o); w.flat([[x0, y0, z(y0)], [x1, y0, z(y0)], [x1, y1, z(y1)], [x0, y1, z(y1)]], [0, 0, d], c, shine); };
    for (const [a, b] of [[-1.98, -.72], [-.60, .60], [.72, 1.98]]) { wall(a, b, .98, 2.72, RIM, .010); for (let y = 1.04; y < 2.66; y += .135) wall(a + .06, b - .06, y, y + .062, PLANT, .022); }
    for (const x of [-1.05, 1.05]) { w.wheel(x, .43, .43, d * .80, d, STEEL); w.wheel(x, .43, .24, d * .815, d, DARK, 10); } w.box(-1.9, 1.9, .24, .56, d > 0 ? .86 : -1.0, d > 0 ? 1.0 : -.86, DARK, 'tu'); }
  for (const e of [1, -1]) for (let i = 0; i < 5; i++) { const x = e * (L + .02 + i * .165), k = i & 1 ? 1.24 : 1.33; w.box(Math.min(x, x + e * .15), Math.max(x, x + e * .15), .46, i & 1 ? 3.30 : 3.40, -k, k, i & 1 ? RIM : DARK); }
  for (const e of [1, -1]) w.flat([[e * L, .3, 1.4], [e * L, .3, -1.4], [e * L, 2.96, -1.41], [e * L, 3.6, -.8], [e * L, 3.6, .8], [e * L, 2.96, 1.41]], [e, 0, 0], DARK);
  w.box(-1.9, -.15, 3.58, 3.92, -.95, .95, PLANT, 'u'); w.box(.15, 1.9, 3.58, 3.92, -.95, .95, PLANT, 'u'); for (const x of [-1.5, -1.0, -.5, .5, 1.0, 1.5]) w.box(x - .17, x + .17, 3.92, 3.935, -.72, .72, RIM, 'u'); return w.done();
}

// ── the arms of the gates: one list of corners, written again while an arm moves. Its places are given 9 m too low and the piece stands 9 m up: the car paint takes a height over 4 m for a mark ──
const WX = .97 + .07 * (17 * 6 / 255 % 1), WY = .96 + .09 * (61 * 6 / 255 % 1);      // the car paint gives every car its own length and height; with the chance number 6 these: taken out of the arms here
const LIFT = 9, STRIPE = .42, SEG = 23, ARM = (SEG + 2) * 24, MAX = 12, UP = .10;
function armShape() { const n = ARM * MAX, g = new THREE.BufferGeometry(), I = new Uint16Array(n / 4 * 6); for (let q = 0; q < n / 4; q++) I.set([0, 1, 2, 0, 2, 3].map((k) => q * 4 + k), q * 6);
  for (const [k, s, A] of [['position', 3, Float32Array], ['normal', 3, Float32Array], ['color', 3, Float32Array]]) g.setAttribute(k, new THREE.BufferAttribute(new A(n * s), s).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('bodyPanel', new THREE.BufferAttribute(new Uint8Array(n), 1, true)); g.setIndex(new THREE.BufferAttribute(I, 1)); return g; }
function writeArm(g, slot, [x, z, ang, w], down, ox, oz) {
  const P = g.attributes.position.array, N = g.attributes.normal.array, C = g.attributes.color.array; let o = slot * ARM * 3; const end = o + ARM * 3, E = [Math.cos(ang), 0, Math.sin(ang)], D = [E[2], 0, -E[0]], a = UP + (Math.PI / 2 - UP) * down, c = Math.cos(a), s = Math.sin(a), A = [-E[0] * s, c, -E[2] * s], B = [E[0] * c, s, E[2] * c], q0 = [x - ox - E[0] * .02 - D[0] * .30, 1.12 - LIFT, z - oz - E[2] * .02 - D[2] * .30], L = Math.max(3.4, w - .4);
  const box = (at, ha, hb, hd, ink) => { const m = q0.map((v, i) => v + A[i] * at); for (const [U, V, W, u, v, h] of [[A, B, D, ha, hb, hd], [B, D, A, hb, hd, ha], [D, A, B, hd, ha, hb]]) for (const e of [1, -1]) { const f = (U[1] * V[2] - U[2] * V[1]) * W[0] + (U[2] * V[0] - U[0] * V[2]) * W[1] + (U[0] * V[1] - U[1] * V[0]) * W[2] > 0 ? e : -e; for (const [i, j] of f > 0 ? [[-1, -1], [1, -1], [1, 1], [-1, 1]] : [[-1, -1], [-1, 1], [1, 1], [1, -1]]) { for (let k = 0; k < 3; k++) { P[o + k] = (m[k] + U[k] * u * i + V[k] * v * j + W[k] * h * e) / (k === 0 ? WX : k === 1 ? WY : 1); N[o + k] = W[k] * e; C[o + k] = ink[k]; } o += 3; } } };
  box(-.62, .5, .07, .05, [.15, .152, .155]); box(-1.0, .16, .20, .07, [.006, .006, .0065]); for (let t = 0, i = 0; t < L && i < SEG; t += STRIPE, i++) { const h = Math.min(STRIPE, L - t) / 2; box(t + h, h, .055 - .02 * t / L, .018, i & 1 ? [.27, .27, .262] : [.150, .0050, .0045]); }
  P.fill(0, o, end); return { A, L, q0 };
}

const get = (n) => fetch(new URL('./' + n, import.meta.url)).then((r) => { if (!r.ok) throw Error(n + ' ' + r.status); return r.json(); }), files = TRAIN ? Promise.all([get('train.json'), get('rails.json')]) : null; files?.catch(() => {});
// root = the group of the driving cars, Batch and Lamps = its kinds of lists (cars.js)
export async function makeTrain({ root, Batch, Lamps, paint, camera, lanes, night }) {
  if (!TRAIN) return null;
  const [d, rails] = await files, way = readTrain(d), { rest } = await import('./pace.js'); { const w = rest(); if (w) await w; }
  const cut = stopCars(way, lanes.concat(lanes.links), rails.gates); { const w = rest(); if (w) await w; }
  const end = new Batch(root, endCar(night ? 1 : 0), paint, 'Red Line end cars', 12), mid = new Batch(root, midCar(), paint, 'Red Line power cars', 6), arms = new Batch(root, armShape(), paint, 'Crossing arms', 1), lamps = new Lamps(root, 120); lamps.mesh.name = 'Train lamps';
  const gates = way.gates.map((g) => ({ ...g, rows: rails.gates.slice(g.i, g.i + 2), x: (rails.gates[g.i][0] + rails.gates[g.i + 1][0]) / 2, z: (rails.gates[g.i][1] + rails.gates[g.i + 1][1]) / 2 })), state = { trains: 0, nearest: 1e9, crossings: cut.state, arms: 0, wrote: 0, at: [] };
  const one = { x: 0, z: 0, at: new Float32Array(4), ink: new Uint8Array([255, 255, 255, 6]) }, size = { x: 0, z: 0, at: one.at, ink: new Uint8Array([255, 94, 0, 0]) }, h = { at: 0 }, a = {}, b = {}; let was = '';
  function put(clock, dark, ox, oz, tall, moving) {
    const eye = camera.position; end.n = mid.n = arms.n = lamps.n = 0; state.trains = 0; state.nearest = 1e9; state.at.length = 0;
    const lamp = (x, y, z, dir, side) => { if (lamps.n >= lamps.room) return; const k = lamps.n++; lamps.at[k * 4] = x - ox; lamps.at[k * 4 + 1] = y; lamps.at[k * 4 + 2] = z - oz; lamps.at[k * 4 + 3] = dir; lamps.side[k] = side; };
    way.trains(clock, (w, s, stands) => {
      way.where(w, s, a, h); const far = Math.hypot(a.x - eye.x, a.z - eye.z, eye.y); state.at.push([a.x, a.z, s, stands]); if (far > 2700) return; state.trains++; state.nearest = Math.min(state.nearest, Math.max(0, far - 20)); const S = w.S[w.S.length - 1];
      const piece = (list, p, q, along, turned) => {      // stands on the track with two points; `along` = where the first of them is in the piece
        way.where(w, Math.max(0, Math.min(S, p)), a, h); way.where(w, Math.max(0, Math.min(S, q)), b, h); let dir = Math.atan2(a.z - b.z, a.x - b.x); const c = Math.cos(dir), e = Math.sin(dir), x = a.x - c * along, z = a.z - e * along, y = (a.y + b.y) / 2, I = one.at; one.ink[0] = one.ink[1] = one.ink[2] = 255; I[0] = x; I[1] = z; I[2] = y; I[3] = turned ? dir + Math.PI : dir; list.one(one, 0, ox, oz);
        if (far < 760) for (const u of list === mid ? [0] : [-5.7, 0, 5.7]) { I[0] = x + c * u; I[1] = z + e * u; I[2] = y - .15; I[3] = dir; moving.contact.one(size, 0, ox, oz); }
        if (list === mid) return; const f = turned ? -1 : 1, front = f > 0; for (const m of [1, -1]) { const px = x + c * f * 8.62 - e * .74 * m, pz = z + e * f * 8.62 + c * .74 * m; lamp(px, y + (front ? 1.28 : .98), pz, dir, front ? 1 : -1); } if (front) lamp(x + c * 7.2, y + 3.0, z + e * 7.2, dir, 1);
        if (front && dark > .03 && moving.beam && far < 420) { I[0] = x + c * 6; I[1] = z + e * 6; I[2] = y - .15; I[3] = dir; moving.beam.one(size, 0, ox, oz); } };
      piece(end, s + 11.75 + 4.45, s + 11.75 - 8.4, 4.45, false); piece(mid, s + 1.05, s - 1.05, 1.05, false); piece(end, s - 11.75 + 8.4, s - 11.75 - 4.45, 8.4, true);
    });
    // the gates near the eye
    let n = 0, key = ox + ' ' + oz; const near = []; for (const g of gates) { const far = Math.hypot(g.x - eye.x, g.z - eye.z, eye.y); if (far < 440) near.push([far, g]); } near.sort((p, q) => p[0] - q[0]); near.length = Math.min(near.length, MAX / 2);
    for (const [, g] of near) { g.down = way.arm(g.p, clock); key += ' ' + g.i + ':' + g.down.toFixed(3); }
    if (key !== was) { was = key; state.wrote++; let k = 0; for (const [, g] of near) g.tips = g.rows.map((r) => writeArm(arms.g, k++, r, g.down, ox, oz)); for (const t of ['position', 'normal', 'color']) { const A = arms.g.attributes[t]; A.clearUpdateRanges(); A.addUpdateRange(0, k * ARM * 3); A.needsUpdate = true; } arms.g.setDrawRange(0, k * ARM / 4 * 6); }
    for (const [, g] of near) { n += 2; if (!way.bell(g.p, clock)) continue; const beat = Math.floor(clock / .55) & 1; g.rows.forEach((r, i) => { const E = [Math.cos(r[2]), Math.sin(r[2])], dir = Math.atan2(E[0], -E[1]), on = beat ? 1 : -1, x = r[0] - E[1] * .19 + E[0] * .40 * on, z = r[1] + E[0] * .19 + E[1] * .40 * on; lamp(x, 2.62, z, dir, 5); const t = g.tips[i]; for (const u of [.35, .65, .97]) lamp(t.q0[0] + ox + t.A[0] * t.L * u, t.q0[1] + LIFT + t.A[1] * t.L * u + .07, t.q0[2] + oz + t.A[2] * t.L * u, dir + Math.PI, -1); }); }
    state.arms = n; if (n) { one.at[0] = ox; one.at[1] = oz; one.at[2] = LIFT; one.at[3] = 0; arms.one(one, 0, ox, oz); if (near[0][0] < 260) state.nearest = Math.min(state.nearest, near.some(([, g]) => g.down > 0 && g.down < 1 || way.bell(g.p, clock)) ? near[0][0] : 1e9); }
    end.put(); mid.put(); arms.put(); lamps.put(.95 + .65 * dark, tall);
  }
  return { state, put, way, gates };
}

