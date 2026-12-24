// What kind of building a wall belongs to, and the small packing steps the worker and the page share (Claude Opus 5.6, "walls").
import { hash } from './walls-palette.js';
export const strKey = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
export const sizeKind = (plan, top) => (plan < 330 && top < 9.5 ? 1 : plan > 2500 && top < 13 ? 4 : 3);       // no survey word: judge by plan (m2) and height
// The wall colours the survey gives to buildings nobody looked at (a census of all of them, tools/census.mjs: each is on dozens to
// hundreds of buildings). Any other colour was picked for one building, from a photograph: that one stays.
const FILLER = new Set([0x23201a, 0x180703, 0x281f14, 0x281a0f, 0x0d0d0d, 0x21130a, 0x3a3830, 0x343029, 0x040505, 0x271206, 0x050608, 0x020405, 0x1d0602, 0x0a0302, 0x140602, 0x020705, 0x010101, 0x090403, 0x1a1713, 0x3b3732, 0x1e1812, 0x15120d]);
export const KEPT = 10, TOO_TALL = 27;                                          // kind 10: not ours. Above 27 m: opus/towers.js
const houseKind = (plan, top) => (plan > 700 && top > 8 || top > 13 ? 2 : 1);                                 // nobody's cottage is four floors high
// k: houses (a tile of homes), homes (per building: 1 house, 2 apartments, 0 other), spots (far shells: x, z, kind of the buildings they hold), keys
export function rules(k) {
  const near = (x, z) => { let best = 1e9, hit = null; for (const e of k.spots) { const d = (e[0] - x) ** 2 + (e[1] - z) ** 2; if (d < best) { best = d; hit = e; } } return hit; };
  return { keyOf: k.keys ? (b, x, z) => k.keys[b] ?? hash(Math.floor(x / 4), Math.floor(z / 4)) : null,
    ownPaint: k.keys ? (b, x, z, old) => !FILLER.has(old) : null,                       // (only the tiles with named buildings; the others have far shells in shifted colours)
    kindOf: (b, x, z, plan, top) => { if (k.tops && k.tops[b] > TOO_TALL) return KEPT; if (k.houses) return houseKind(plan, top); let v = 0; if (k.homes) v = k.homes[b] || 0; else if (k.spots) { const e = near(x, z); if (e) { if (e[2] === 9) return houseKind(plan, top); v = e[2]; } } return (v === 1 && top > 13 ? 2 : v) || sizeKind(plan, top); } };
}
export function panesOf(job, islands, boxes) {
  if (!job.gp) return null; const I = islands(job.gn, job.gi), b = boxes(job.gp, job.gn, I), k = I.count, p = { count: k, x: new Float32Array(k), y: new Float32Array(k), z: new Float32Array(k), w: new Float32Array(k), h: new Float32Array(k), b: new Uint16Array(k) };
  for (let i = 0; i < k; i++) { const a = i * 3; p.x[i] = (b.lo[a] + b.hi[a]) / 2; p.y[i] = (b.lo[a + 1] + b.hi[a + 1]) / 2; p.z[i] = (b.lo[a + 2] + b.hi[a + 2]) / 2; p.w[i] = Math.hypot(b.hi[a] - b.lo[a], b.hi[a + 2] - b.lo[a + 2]); p.h[i] = b.hi[a + 1] - b.lo[a + 1]; p.b[i] = job.gb ? job.gb[b.first[i]] : 0; }
  return { panes: p, of: I.of };
}
// per pane -> per corner; a pane without a frame piece grows by CASE metres on each side, the shader paints that rim as its casing
export const CASE = .1;
export function spread(glass, p, job) {
  if (!glass || !p) return null; const n = job.gn, out = new Uint8Array(n * 4); let grown = null;
  for (let i = 0; i < n; i++) { const c = p.of[i], o = c * 4, t = i * 4, a = i * 3; out[t] = glass[o]; out[t + 1] = glass[o + 1]; out[t + 2] = glass[o + 2]; out[t + 3] = glass[o + 3];
    if (glass[o + 3] && Math.floor((glass[o + 3] - 1) / 42) % 2) { grown ||= new Float32Array(n * 3); const dx = job.gp[a] - p.panes.x[c], dz = job.gp[a + 2] - p.panes.z[c], l = Math.hypot(dx, dz) || 1; grown[a] = dx / l * CASE; grown[a + 1] = (job.gp[a + 1] > p.panes.y[c] ? 1 : -1) * CASE; grown[a + 2] = dz / l * CASE; } }
  return { glass: out, grown };
}
export const finish = (r, g) => ({ wA: r.wA, wB: r.wB, wC: r.wC, wD: r.wD, color: r.color, moved: r.moved, glass: g && g.glass, grown: g && g.grown, stats: r.stats });
