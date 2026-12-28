// The number lists of the windows and walls of a block (towers.js glassParts and wallParts, glass.js paneIds), made in a worker (Claude Opus 5.6, 23 Dec).
// Only with ?opus=1; ?parts=0 = on the page, as before. They took 7 ms of the page's time for each block, and behind the loading screen the page's time is
// the limit. The sums are the same ones in the same order (opus-proof/veil/tools/same-parts.mjs compares every list bit by bit). When a list is missing, or
// the piece has changed since it was sent, the page makes it itself. This file imports nothing: the worker has no import map.
import { joinRooms } from './rooms.js';
const KEEP = {}, tmp = (k, T, n) => { let a = KEEP[k]; if (!a || a.length < n) a = KEEP[k] = new T(Math.ceil(n * 1.3)); return a; };
export const rest = () => { for (const k in KEEP) delete KEEP[k]; };   // (28 Dec, opus/tidy.js: this worker has nothing to do)
function corners({ S, w, o, k, low, n }, e, P) {
  const [e0, e1, e2, e3, e4, e5, e6, e7, e8, e9, e10, e11, e12, e13, e14, e15] = e;
  for (let i = 0, f = o, t = 0; i < n; i++, f += w, t += 3) { const x = Math.max(S[f] / k, low), y = Math.max(S[f + 1] / k, low), z = Math.max(S[f + 2] / k, low), d = 1 / (e3 * x + e7 * y + e11 * z + e15);
    P[t] = (e0 * x + e4 * y + e8 * z + e12) * d; P[t + 1] = (e1 * x + e5 * y + e9 * z + e13) * d; P[t + 2] = (e2 * x + e6 * y + e10 * z + e14) * d; }
  return P;
}
const firsts = ({ S, w, o }, n, key) => { const out = tmp(key, Float64Array, n); for (let i = 0, f = o; i < n; i++, f += w) out[i] = S[f]; return out; };
// (24 Dec, calm) The loops of glass, wall and pane are small functions of their own: the browser translates a function as a whole, once more for every loop in it that runs hot, for each of its two
// translators and in each worker (opus-proof/calm/CALM.md). The sums and their order are the same, and so is every byte that comes out.
function ownRoots(n, par) { for (let i = 0; i < n; i++) par[i] = i; return par; }
function findRoot(par, a) { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; }
function unite(m, ix, par) { for (let i = 0; i < m; i += 3) { const a = findRoot(par, ix ? ix[i] : i); par[findRoot(par, ix ? ix[i + 1] : i + 1)] = a; par[findRoot(par, ix ? ix[i + 2] : i + 2)] = a; } }
function allRoots(n, par, root) { for (let i = 0; i < n; i++) root[i] = findRoot(par, i); }
function normalSums(m, ix, P, root, N) {
  for (let i = 0; i < m; i += 3) {
    const i0 = ix ? ix[i] : i, a = i0 * 3, b = (ix ? ix[i + 1] : i + 1) * 3, c = (ix ? ix[i + 2] : i + 2) * 3, r = root[i0] * 3;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], wx = P[c] - P[a], wy = P[c + 1] - P[a + 1], wz = P[c + 2] - P[a + 2];
    N[r] += uy * wz - uz * wy; N[r + 1] += uz * wx - ux * wz; N[r + 2] += ux * wy - uy * wx; }
}
function directions(n, root, N, TX, TZ, FLAT) {
  for (let r = 0; r < n; r++) if (root[r] === r) { const x = N[r * 3], z = N[r * 3 + 2], l = Math.hypot(x, z) || 1; TX[r] = -z / l; TZ[r] = x / l; FLAT[r] = Math.abs(N[r * 3 + 1]) > .7 * Math.hypot(N[r * 3], N[r * 3 + 1], N[r * 3 + 2]) ? 1 : 0; }
}
function extents(n, root, TX, TZ, u, P, box) {
  for (let i = 0; i < n; i++) { const r = root[i], tx = TX[r], tz = TZ[r], k = r * 4; const s = u[i] = P[i * 3] * tx + P[i * 3 + 2] * tz, y = P[i * 3 + 1];
    if (s < box[k]) box[k] = s; if (-s < box[k + 1]) box[k + 1] = -s; if (y < box[k + 2]) box[k + 2] = y; if (-y < box[k + 3]) box[k + 3] = -y; }
}
function glassCorner(i, r, L, box, FLAT, u, P, A, B, C) {
  const k = r * 4, w = -box[k + 1] - box[k], h = -box[k + 3] - box[k + 2];
  const flat = FLAT[r] === 1, sheet = !flat && (w > 4.4 || h > 4.8);
  const nu = sheet ? Math.max(1, Math.round(w / L.bay)) : 1, nv = sheet ? Math.max(1, Math.round(h / L.st)) : 1;
  A[i * 2] = (u[i] - box[k]) / Math.max(w, .05) * nu; A[i * 2 + 1] = (P[i * 3 + 1] - box[k + 2]) / Math.max(h, .05) * nv;
  B[i * 4] = (Math.abs(Math.round(box[k] * 7) * 31 + Math.round(box[k + 2] * 9) * 17 + L.h) % 1009);
  B[i * 4 + 1] = flat ? -1 : sheet ? (L.real || 1) : L.home && h > .5 && h < 2.7 && (h > 1.2 || w < 1.25 * h) && (L.home < 2 || box[k + 2] > 3.2) ? .25 : 0; B[i * 4 + 2] = Math.max(w / nu, .1); B[i * 4 + 3] = Math.max(h / nv, .1);
  C[i * 4] = L.coat[0] * 255; C[i * 4 + 1] = L.coat[1] * 255; C[i * 4 + 2] = L.coat[2] * 255; C[i * 4 + 3] = L.coat[3] * 500;
}
function wallCorners(n, own, high, seed, st, W) { let some = false; for (let i = 0; i < n; i++) { const k = own[i], t = high[k] || 0; if (t) some = true; W[i * 4] = t; W[i * 4 + 1] = seed[k] || 0; W[i * 4 + 3] = st[k] || 144; } return some; }
function wallPiece(p, q, r, X, W) {
  const p3 = p * 3, q3 = q * 3, r3 = r * 3;
    const ax = X[p3], ay = X[p3 + 1], az = X[p3 + 2], bx = X[q3] - ax, by = X[q3 + 1] - ay, bz = X[q3 + 2] - az, cx = X[r3] - ax, cy = X[r3 + 1] - ay, cz = X[r3 + 2] - az;
    const kx = by * cz - bz * cy, ky = bz * cx - bx * cz, kz = bx * cy - by * cx, area = Math.sqrt(kx * kx + ky * ky + kz * kz) / 2; if (!(area > 5)) return;
    const hi = Math.max(0, by, cy) - Math.min(0, by, cy); if (!(hi > 2.6) || !(Math.max(Math.hypot(bx, bz), Math.hypot(cx, cz), Math.hypot(bx - cx, bz - cz)) > 2.6)) return;
    const f = Math.min(255, Math.round(area * 8)); if (W[p * 4 + 2] < f) W[p * 4 + 2] = f; if (W[q * 4 + 2] < f) W[q * 4 + 2] = f; if (W[r * 4 + 2] < f) W[r * 4 + 2] = f;
}
function paneCorner(i, S, f, sk, low, m, world, r, had, lo, hi) {
  const x = Math.max(S[f] / sk, low), y = Math.max(S[f + 1] / sk, low), z = Math.max(S[f + 2] / sk, low), w = 1 / (m[3] * x + m[7] * y + m[11] * z + m[15]);
  const X = (m[0] * x + m[4] * y + m[8] * z + m[12]) * w, Y = (m[1] * x + m[5] * y + m[9] * z + m[13]) * w, Z = (m[2] * x + m[6] * y + m[10] * z + m[14]) * w;
  world[i * 3] = X; world[i * 3 + 1] = Y; world[i * 3 + 2] = Z;
  const q = r * 3;
  if (!had[r]) { had[r] = 1; lo[q] = hi[q] = X; lo[q + 1] = hi[q + 1] = Y; lo[q + 2] = hi[q + 2] = Z; }
  else { if (X < lo[q]) lo[q] = X; if (Y < lo[q + 1]) lo[q + 1] = Y; if (Z < lo[q + 2]) lo[q + 2] = Z; if (X > hi[q]) hi[q] = X; if (Y > hi[q + 1]) hi[q + 1] = Y; if (Z > hi[q + 2]) hi[q + 2] = Z; }
}
function paneBox(r, lo, hi, mid, hw, hh, seed, most) {
  const q = r * 3, sx = hi[q] - lo[q], sy = hi[q + 1] - lo[q + 1], sz = hi[q + 2] - lo[q + 2], horiz = Math.hypot(sx, sz);
    mid[q] = (lo[q] + hi[q]) * 0.5; mid[q + 1] = (lo[q + 1] + hi[q + 1]) * 0.5; mid[q + 2] = (lo[q + 2] + hi[q + 2]) * 0.5; hw[r] = horiz / 2; hh[r] = sy / 2;
    seed[r] = Math.max(horiz, sy) > most ? -1 : seedOf(mid[q], mid[q + 1], mid[q + 2]);
}
function paneOut(n, root, world, mid, e, seed, hw, hh, a, s) {
  for (let i = 0; i < n; i++) { const r = root[i], q = r * 3, x = world[i * 3] - mid[q], y = world[i * 3 + 1] - mid[q + 1], z = world[i * 3 + 2] - mid[q + 2];
    a[i * 4] = e[0] * x + e[4] * y + e[8] * z; a[i * 4 + 1] = e[1] * x + e[5] * y + e[9] * z; a[i * 4 + 2] = e[2] * x + e[6] * y + e[10] * z; a[i * 4 + 3] = seed[r];
    s[i * 2] = Math.max(hw[r], 0.05); s[i * 2 + 1] = Math.max(hh[r], 0.05); }
}
const make = {
  glass({ pos, ix, id: ID, e, look, any }) {
    const n = pos.n, m = ix ? ix.length : n, id = ID ? firsts(ID, n, 'id') : null, P = corners(pos, e, tmp('P', Float32Array, n * 3));
    const par = ownRoots(n, tmp('par', Int32Array, n)); unite(m, ix, par);
    const root = tmp('root', Int32Array, n); allRoots(n, par, root);
    const N = tmp('N', Float32Array, n * 3).fill(0, 0, n * 3);
    normalSums(m, ix, P, root, N);
    const box = tmp('box', Float32Array, n * 4).fill(1e9, 0, n * 4), TX = tmp('TX', Float64Array, n), TZ = tmp('TZ', Float64Array, n), FLAT = tmp('FLAT', Uint8Array, n);
    directions(n, root, N, TX, TZ, FLAT);
    const u = tmp('u', Float32Array, n);
    extents(n, root, TX, TZ, u, P, box);
    const A = new Float32Array(n * 2), B = new Float32Array(n * 4), C = new Uint8Array(n * 4);
    for (let i = 0; i < n; i++) glassCorner(i, root[i], look[id ? id[i] : 0] || any, box, FLAT, u, P, A, B, C);
    return { A, B, C };
  },
  wall({ pos, ix, id, skin: SK, e, high, seed, st }) {
    const n = pos.n, m = ix ? ix.length : n, skin = SK ? firsts(SK, n, 'skin') : null, W = new Uint8Array(n * 4), own = firsts(id, n, 'id'), some = wallCorners(n, own, high, seed, st, W);
    const X = some ? corners(pos, e, tmp('X', Float64Array, n * 3)) : null;
    if (some) for (let i = 0; i < m; i += 3) { const p = ix ? ix[i] : i; if (!W[p * 4] || skin && skin[p] > .5) continue; wallPiece(p, ix ? ix[i + 1] : i + 1, ix ? ix[i + 2] : i + 2, X, W); }
    return { W };
  },
  pane({ pos, ix: idx, e: m, back: e, most, rooms }) {
    const n = pos.n, par = ownRoots(n, tmp('par', Int32Array, n)), tri = idx ? idx.length : n; unite(tri, idx, par);
    const lo = tmp('lo', Float64Array, n * 3), hi = tmp('hi', Float64Array, n * 3), had = tmp('had', Uint8Array, n).fill(0, 0, n), root = tmp('root', Int32Array, n), world = tmp('world', Float32Array, n * 3), { S, w: sw, o: so, k: sk } = pos;
    for (let i = 0; i < n; i++) paneCorner(i, S, so + i * sw, sk, pos.low, m, world, root[i] = findRoot(par, i), had, lo, hi);
    const a = new Float32Array(n * 4), s = new Float32Array(n * 2), mid = tmp('mid', Float64Array, n * 3), hw = tmp('hw', Float64Array, n), hh = tmp('hh', Float64Array, n), seed = tmp('seed', Float64Array, n); let panes = 0;
    for (let r = 0; r < n; r++) if (had[r]) { panes++; paneBox(r, lo, hi, mid, hw, hh, seed, most); }
    if (rooms) joinRooms({ n, world, root, had, lo, hi, seed, ix: idx, tri });   // (after sunset: one window, one room)
    paneOut(n, root, world, mid, e, seed, hw, hh, a, s);
    return { a, s, panes, rooms: !!rooms };
  },
};
function seedOf(x, y, z) {   // (= glass.js)
  let h = 2166136261 >>> 0;
  for (const v of [Math.round(x * 20), Math.round(y * 20), Math.round(z * 20)]) { h ^= v & 0xffff; h = Math.imul(h, 16777619); h ^= v >>> 16; h = Math.imul(h, 16777619); }
  h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15; return (h >>> 8) / 16777216;
}
export const work = (list) => list.map((j) => make[j.kind](j));

// ---- the page's side ----
const Q = new URLSearchParams(globalThis.location?.search ?? ''), ON = Q.get('opus') === '1' && Q.get('parts') !== '0' && typeof Worker !== 'undefined' && typeof document !== 'undefined';
export const parts = { sent: 0, used: 0, missed: 0, failed: 0 };
if (ON && !/[?&]keep=[^&]*(leftovers|all)/.test(globalThis.location?.search ?? '')) globalThis.__partsDone = (obj) => partsDone(obj);
const made = new WeakMap(), waits = new Map(); let worker = null, seq = 0;
const raw = (a) => { const il = a.isInterleavedBufferAttribute; return { S: il ? a.data.array : a.array, w: il ? a.data.stride : a.itemSize, o: il ? a.offset : 0 }; };
export const placesOf = (a) => { const r = raw(a), k = !a.normalized ? 1 : r.S instanceof Int16Array ? 32767 : 0; return k ? { ...r, k, low: a.normalized ? -1 : -Infinity, n: a.count } : null; };
export const numbersOf = (a) => a && !a.normalized ? raw(a) : null;
// list: [{ g: geometry, job }]; the answer waits in `made` until towers.js and glass.js ask for it
export async function ahead(list, obj) {
  if (!ON || !list.length || parts.failed > 3) return;
  if (obj && globalThis.__bake?.on) { const out = await globalThis.__bake.lend(obj, 'parts', { list: list.map((x) => x.job) }); if (!out) return; parts.sent += list.length;   // (opus/bake.js: the lists themselves, not copies)
    list.forEach((x, i) => { let m = made.get(x.g); if (!m) made.set(x.g, m = {}); m[x.job.kind] = { out: out[i], S: raw(x.g.attributes.position).S, ix: x.g.index ? x.g.index.array : null, e: x.job.e }; }); return; }
  try {
    worker ||= Object.assign(new Worker(new URL('./parts-worker.js', import.meta.url), { type: 'module' }), {
      onmessage: (ev) => { const w = waits.get(ev.data.no); waits.delete(ev.data.no); w?.(ev.data.out || null); }, onerror: (ev) => { parts.failed = 9; console.warn('[parts] worker', ev.message || ''); for (const w of waits.values()) w(null); waits.clear(); } });
    const no = ++seq, back = new Promise((r) => waits.set(no, r)); worker.postMessage({ no, list: list.map((x) => x.job) }); parts.sent += list.length;
    const out = await back; if (!out) { parts.failed++; return; }
    list.forEach((x, i) => { let m = made.get(x.g); if (!m) made.set(x.g, m = {}); m[x.job.kind] = { out: out[i], S: x.job.pos.S, ix: x.job.ix, e: x.job.e }; });
  } catch (e) { parts.failed++; console.warn('[parts]', e.message); }
}
// the block is ready: answers that nobody asked for go
export const partsDone = (obj) => { obj.traverse((o) => { if (o.geometry) made.delete(o.geometry); }); };
// the lists of this piece, if they were made from exactly these corners, triangles and place
export function took(g, kind, e) {
  const m = made.get(g)?.[kind]; if (!m) return null; delete made.get(g)[kind];
  if (raw(g.attributes.position).S !== m.S || (g.index ? g.index.array : null) !== m.ix || m.e.some((v, i) => v !== e[i])) { parts.missed++; return null; }
  parts.used++; return m.out;
}
