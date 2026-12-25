// The hand-built mid-rises (Claude Opus 5.6, "walls"): their walls were one flat paint each. This pass finds every facade as ONE rectangle
// (all pieces in one plane of one building), so joints start at its corner and its courses at its floors; reads the real floor height
// from the rows of windows; and picks what each wall is made of from the colour its builder matched to photographs. The colour stays.
// Up to TALL metres; taller ones belong to the towers part (opus/towers.js). No three.js in here: node runs it too (tools/mid.mjs).
import { islands, boxes } from './walls-data.js';
import { hash, CLAD as C } from './walls-palette.js';
export const TALL = 27, TW = 12, LOOSE = 65535;
const lin = (v) => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; };

// what a wall of this colour is made of; r: the building's own number for this colour
export function madeOf(rgb, r) {
  const [R, G, B] = rgb.map(lin), mx = Math.max(R, G, B), mn = Math.min(R, G, B), y = .2126 * R + .7152 * G + .0722 * B, sat = mx > 0 ? (mx - mn) / mx : 0;
  let hue = 0; if (mx > mn) hue = mx === R ? ((G - B) / (mx - mn) * 60 + 360) % 360 : mx === G ? 120 + (B - R) / (mx - mn) * 60 : 240 + (R - G) / (mx - mn) * 60;
  const warm = hue < 45 || hue > 345, u = (r % 1000) / 1000; let clad;
  if (y < .018) clad = C.PANEL;
  else if (warm && sat > .55 && y < .24 && hue < 32) clad = C.BRICK;
  else if (warm && sat > .34 && y < .15) clad = C.BRICK;
  else if (y > .5 && sat < .25) clad = u < .5 ? C.PANEL : u < .78 ? C.STUCCO : C.LAP;
  else if ((warm || hue < 62) && sat > .14 && y >= .15) clad = u < .70 ? C.STUCCO : u < .84 ? C.STONE : C.BRICK;
  else if (sat <= .2) clad = u < .46 ? C.PANEL : u < .72 ? C.STUCCO : u < .9 ? C.LAP : C.BATTEN;
  else clad = u < .62 ? C.PANEL : C.LAP;
  // the hue was matched to photographs and stays. Only a weak blue gives way: that was the sky's colour on a wall in the shade
  const keep = hue > 180 && hue < 270 && sat > .12 && sat < .5 ? .72 : .94;
  return { clad, keep };
}

// floor height and where the slabs are, from the panes of one building: rows = [bottom, top, width]
// (24 Dec, calm) The loops of analyseMid and floorsOf are small functions of their own: the browser translates a function as a whole, once more for every loop in it that runs hot, for each of its two
// translators and in each worker (opus-proof/calm/CALM.md). The sums and their order are the same, and so is every byte that comes out.
function areas(index, P, of, area) {
  for (let i = 0; i < index.length; i += 3) { const a = index[i] * 3, b = index[i + 1] * 3, c = index[i + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2]; area[of[index[i]]] += Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2; }
}
function paneRow(o, g, gb, rows) { const a = o * 3, w = Math.hypot(g.hi[a] - g.lo[a], g.hi[a + 2] - g.lo[a + 2]), h = g.hi[a + 1] - g.lo[a + 1]; if (w < .35 || w > 7 || h < .8 || h > 2.9 || g.lo[a + 1] < 2.4) return; const b = gb[g.first[o]]; if (!rows.has(b)) rows.set(b, []); rows.get(b).push([g.lo[a + 1], g.hi[a + 1], Math.min(3, w)]); }
function paneRows(gp, gn, gb, gi) {
  const rows = new Map(); const gI = islands(gn, gi), g = boxes(gp, gn, gI); for (let o = 0; o < gI.count; o++) paneRow(o, g, gb, rows);
  return rows;
}
function facade(o, first, B, tops, N, P, lo, hi, area, face, own, stats) {
    const f = first[o], b = B[f]; if (!(tops[b] > 0 && tops[b] <= TALL)) return; const nx = N[f * 3], ny = N[f * 3 + 1], nz = N[f * 3 + 2], l = Math.hypot(nx, nz); if (Math.abs(ny) > .3 || l < .5) return;
    const a = o * 3, W = Math.hypot(hi[a] - lo[a], hi[a + 2] - lo[a + 2]), H = hi[a + 1] - lo[a + 1]; if (H < .9 || W < .7 || area[o] < 1.4) return;
    const X = nx / l, Z = nz / l, d = P[f * 3] * X + P[f * 3 + 2] * Z, A = Math.round(Math.atan2(Z, X) * 60); let e = null;
    for (const da of [0, 1, -1]) for (const q of [0, 1, -1]) e ||= face.get(b + ':' + (A + da) + ':' + (Math.round(d * 8) + q));
    if (!e) face.set(b + ':' + A + ':' + Math.round(d * 8), e = { X, Z, u0: 1e9, u1: -1e9, y0: 1e9, y1: -1e9, b }); own[o] = e; stats.walls++;
  }
function facades(M, first, B, tops, N, P, lo, hi, area, face, own, stats) {
  for (let o = 0; o < M; o++) facade(o, first, B, tops, N, P, lo, hi, area, face, own, stats);
}
function widen(n, own, of, P) {
  for (let i = 0; i < n; i++) { const e = own[of[i]]; if (!e) continue; const u = -P[i * 3] * e.Z + P[i * 3 + 2] * e.X, y = P[i * 3 + 1]; if (u < e.u0) e.u0 = u; if (u > e.u1) e.u1 = u; if (y < e.y0) e.y0 = y; if (y > e.y1) e.y1 = y; }
}
function rowFor(o, own, first, rgb, made, ids, stats, seen, T, floors, tops, rowOf) { const e = own[o]; if (!e) return; const f = first[o] * 3, col = rgb[f] << 16 | rgb[f + 1] << 8 | rgb[f + 2], key = e.b * 16777216 + col; let m = made.get(key);
    if (!m) { m = madeOf([rgb[f], rgb[f + 1], rgb[f + 2]], hash(ids[e.b], col)); m.n = made.size; made.set(key, m); stats.clad[m.clad] = (stats.clad[m.clad] || 0) + 1; }
    if (e.n == null) e.n = stats.used = (stats.used || 0) + 1; const k = e.n * 4096 + m.n; let r = seen.get(k);
    if (r == null) { if (T.length > 65000) return; const fl = floors.get(e.b); r = T.length; seen.set(k, r);
      T.push([e.X, e.Z, e.u0, e.u1 - e.u0, e.y1, fl ? fl.pitch : 3.2, fl ? fl.phase : 0, e.y0, m.clad, (hash(ids[e.b], 3) & 255) / 255, m.keep, (e.y1 > tops[e.b] - 2.2 && e.y1 - e.y0 > 4 ? 1 : 0) + (fl ? 2 : 0)]); }
    rowOf[o] = r; }
function looseOne(o, first, B, rowOf, tops, N, rgb, stats) { const f = first[o], b = B[f]; if (rowOf[o] || !(tops[b] > 0 && tops[b] <= TALL) || N[f * 3 + 1] > .3) return; const j = f * 3; rowOf[o] = madeOf([rgb[j], rgb[j + 1], rgb[j + 2]], 0).keep < .8 ? LOOSE - 1 : LOOSE; stats.loose = (stats.loose || 0) + 1; }
function looseOnes(M, first, B, rowOf, tops, N, rgb, stats) {
  for (let o = 0; o < M; o++) looseOne(o, first, B, rowOf, tops, N, rgb, stats);
}
function spread(n, mF, rowOf, of) {
  for (let i = 0; i < n; i++) mF[i] = rowOf[of[i]];
}
function fitOf(sills, p) {
  let c = 0, s = 0, w = 0; for (let i = 0; i < sills.length; i++) { const a = sills[i][0] / p * 2 * Math.PI, k = sills[i][1]; c += k * Math.cos(a); s += k * Math.sin(a); w += k; } return Math.hypot(c, s) / w;
}
export function floorsOf(rows) {
  if (rows.length < 6) return null; let best = 0; const bins = new Map(); for (const [a, , k] of rows) { const b = Math.round(a * 25); bins.set(b, (bins.get(b) || 0) + k); } const sills = [...bins].map(([b, k]) => [b / 25, k]);      // panes share a few dozen sill heights
  const T = 106, fit = new Float64Array(T);
  for (let t = 0; t < T; t++) { fit[t] = fitOf(sills, 2.6 + t * .02); if (fit[t] > best) best = fit[t]; }
  if (best < .45) return null; let lo = 1e9, hi = -1e9; for (let i = 0; i < rows.length; i++) { if (rows[i][0] < lo) lo = rows[i][0]; if (rows[i][1] > hi) hi = rows[i][1]; } if (hi - lo < 4.5) return null;
  let at0 = T - 1; while (at0 > 0 && fit[at0] <= best * .985) at0--; const pitch = 2.6 + at0 * .02;                 // the largest that fits: half a floor fits too
  const N = 48, cov = new Float32Array(N); const spans = new Map(); for (const [a, b, k] of rows) { const q = Math.round(a * 25) * 4096 + Math.round(b * 25); spans.set(q, (spans.get(q) || 0) + k); }
  for (const [q, k] of spans) for (let y = Math.floor(q / 4096) / 25, b = q % 4096 / 25; y < b; y += pitch / N) cov[Math.floor(((y / pitch) % 1 + 1) % 1 * N) % N] += k;
  const lim = Math.min(...cov) + .12 * (Math.max(...cov) - Math.min(...cov)); let run = 0, top = 0, at = 0;
  for (let i = 0; i < N * 2; i++) { if (cov[i % N] <= lim) { run++; if (run > top && run <= N) { top = run; at = i; } } else run = 0; }
  return { pitch, phase: ((at - top / 2 + .5) / N % 1 + 1) % 1 * pitch };
}

// tops: each building's height; ids: its own number; rgb: the palette colour of each corner
export function analyseMid({ n, P, N, B, rgb, index, gp, gn, gb, gi, tops, ids }) {
  const isl = islands(n, index), { lo, hi, first } = boxes(P, n, isl), M = isl.count, area = new Float32Array(M), of = isl.of;
  areas(index, P, of, area);
  // floors
  const rows = gp ? paneRows(gp, gn, gb, gi) : new Map();
  const floors = new Map(); for (const [b, r] of rows) { const f = floorsOf(r); if (f) floors.set(b, f); }
  // facades: same building, same plane
  const face = new Map(), own = new Array(M), stats = { islands: M, walls: 0, faces: 0, floors: floors.size, clad: {} };
  facades(M, first, B, tops, N, P, lo, hi, area, face, own, stats);
  stats.faces = face.size;
  widen(n, own, of, P);
  // One row of TW numbers per facade and colour; a corner only carries its row (2 bytes). Row 0: not a wall.
  const mF = new Uint16Array(n), rowOf = new Uint16Array(M), made = new Map(), seen = new Map(), T = [new Array(TW).fill(0)];
  for (let o = 0; o < M; o++) rowFor(o, own, first, rgb, made, ids, stats, seen, T, floors, tops, rowOf);
  // small upright pieces and undersides (returns, sills, balconies) get no pattern, only the same paint scale as the walls beside them: 65535, or 65534 for a weak blue
  looseOnes(M, first, B, rowOf, tops, N, rgb, stats); spread(n, mF, rowOf, of);
  const wide = TW / 4 * 64, table = new Float32Array(wide * 4 * Math.ceil(T.length / 64)); T.forEach((r, k) => table.set(r, k * TW)); stats.rows = T.length;
  return { mF, table, wide, stats, floors };
}
