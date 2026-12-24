// The loops over a block's corners that the page used to do itself, for bake-worker.js (Claude Opus 5.6, 23 Dec). Not with ?bake=0.
// Each is the page's own loop, number by number (walls.js, clay.js, roofs.js, light.js); opus-proof/bake/same.mjs compares every list bit by bit.
// A list of corners comes as { S: numbers, w: step, o: first, n: how many, norm: whole numbers that stand for -1..1 }. This file imports nothing from three.
const MAXI = (S) => S instanceof Int16Array ? 32767 : S instanceof Uint16Array ? 65535 : S instanceof Int8Array ? 127 : S instanceof Uint8Array ? 255 : S instanceof Int32Array ? 2147483647 : S instanceof Uint32Array ? 4294967295 : 1;
const signed = (S) => S instanceof Int16Array || S instanceof Int8Array || S instanceof Int32Array;
// = three's attribute.getX/Y/Z(i)
export const reader = (d) => { const { S, w, o, norm } = d, k = MAXI(S), low = signed(S); return !norm || k === 1 ? (i, c) => S[o + i * w + c] : low ? (i, c) => Math.max(S[o + i * w + c] / k, -1) : (i, c) => S[o + i * w + c] / k; };
// = walls.js flat
export function flat(d, size, scale, shift) {
  const { S: src, w: st, o: off, n } = d, out = new Float32Array(n * size), k = d.norm ? (src instanceof Int16Array ? 1 / 32767 : src instanceof Int8Array ? 1 / 127 : src instanceof Uint16Array ? 1 / 65535 : src instanceof Uint8Array ? 1 / 255 : 1) : 1;
  if (size === 3) { const a = scale ? scale[0] : 1, b = scale ? scale[1] : 1, e = scale ? scale[2] : 1, x = shift ? shift[0] : 0, y = shift ? shift[1] : 0, z = shift ? shift[2] : 0;
    for (let i = 0, f = off, t = 0; i < n; i++, f += st, t += 3) { out[t] = src[f] * k * a + x; out[t + 1] = src[f + 1] * k * b + y; out[t + 2] = src[f + 2] * k * e + z; } return out; }
  for (let i = 0; i < n; i++) for (let c = 0; c < size; c++) out[i * size + c] = src[i * st + off + c] * k * (scale ? scale[c] : 1) + (shift ? shift[c] : 0);
  return out;
}
const whole = (d) => { const f = flat(d, 1), b = new Uint16Array(f.length); for (let i = 0; i < b.length; i++) b[i] = Math.round(f[i]); return b; };
// walls.js midPrepare: the lists for analyseMid
export function midJob({ pos, nor, bld, uv: U, pal: d, index, tops, ids, F, glass: G }) {
  const n = pos.n, uv = flat(U, 2), rgb = new Uint8Array(n * 3);
  for (let i = 0; i < n; i++) { const j = (Math.min(d.height - 1, Math.max(0, Math.floor(uv[i * 2 + 1] * d.height))) * d.width + Math.min(d.width - 1, Math.max(0, Math.floor(uv[i * 2] * d.width)))) * 4; rgb[i * 3] = d.data[j]; rgb[i * 3 + 1] = d.data[j + 1]; rgb[i * 3 + 2] = d.data[j + 2]; }
  return { mid: true, n, P: flat(pos, 3, F.s, F.t), N: flat(nor, 3), B: whole(bld), rgb, index: new Uint32Array(index), tops, ids,
    gp: G ? flat(G.pos, 3, G.s, G.t) : null, gn: G ? G.pos.n : 0, gb: G ? whole(G.bld) : null, gi: G ? new Uint32Array(G.index) : null };
}
// walls.js wallsPrepare: the lists for analyse
export function wallJob({ pos, nor, col, bld, index, far, byId, hold, kinds, F, glass: G }) {
  const n = pos.n, P = flat(pos, 3, F.s, F.t), N = flat(nor, 3), Cf = flat(col, 3), C = new Uint8Array(n * 3), Bf = flat(bld, 1), B = new Uint16Array(n);
  for (let i = 0; i < Cf.length; i++) C[i] = Math.round(Cf[i] * 255); for (let i = 0; i < n; i++) B[i] = Math.round(Bf[i]);
  return { n, P, N, C, B, index: new Uint32Array(index), far, byId, hold, kinds, gp: G ? flat(G.pos, 3, G.s, G.t) : null, gn: G ? G.pos.n : 0, gb: G?.bld ? new Uint16Array(flat(G.bld, 1)) : null, gi: G ? new Uint32Array(G.index) : null };
}
// ...and what comes back, laid on the block's own lists (colours, and corners that move): S of col and pos are changed in place
export function wallLay({ pos, col, F }, r) {
  const n = pos.n, cs = col.S, cst = col.w, co = col.o, u8 = cs instanceof Uint8Array;
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) cs[i * cst + co + c] = u8 ? r.color[i * 3 + c] : r.color[i * 3 + c] / 255 * (cs instanceof Uint16Array ? 65535 : 1);
  if (r.moved) { const S = pos.S, box = pos.norm || !(S instanceof Float32Array), k = box ? (v) => Math.max(-1, Math.min(1, v)) : (v) => v, get = reader(pos), m = pos.norm ? MAXI(S) : 1, put = (i, c, v) => { S[pos.o + i * pos.w + c] = m === 1 ? v : Math.round(v * m); };
    for (let i = 0; i < n; i++) { const t = i * 3; if (!r.moved[t] && !r.moved[t + 1] && !r.moved[t + 2]) continue; const x = k(get(i, 0) + r.moved[t] / F.s[0]), y = k(get(i, 1) + r.moved[t + 1] / F.s[1]), z = k(get(i, 2) + r.moved[t + 2] / F.s[2]); put(i, 0, x); put(i, 1, y); put(i, 2, z); } }
}
// clay.js clayPrepare: which corners are clay roof
export function clayMarks({ uv, bld, px, e, want }) {
  const W = new Map(want.map(([b, cs, lv]) => [b, { cs, lv }])), n = uv.n, mark = new Uint8Array(n), U = reader(uv), B = reader(bld); let any = 0;
  for (let i = 0; i < n; i++) {
    const w = W.get(Math.round(B(i, 0))); if (!w) continue;
    const u0 = U(i, 0), v0 = U(i, 1), u = e[0] * u0 + e[3] * v0 + e[6], v = e[1] * u0 + e[4] * v0 + e[7];
    const x = Math.min(px.w - 1, Math.max(0, Math.floor(u * px.w))), y = Math.min(px.h - 1, Math.max(0, Math.floor(v * px.h)));
    const k = (y * px.w + x) * 4, r = px.d[k], gg = px.d[k + 1], bb = px.d[k + 2];
    for (const c of w.cs) if (Math.abs(c[0] - r) <= 2 && Math.abs(c[1] - gg) <= 2 && Math.abs(c[2] - bb) <= 2) { mark[i] = w.lv; any++; break; }
  }
  return { mark: any ? mark : null, any };
}
// roofs.js palette: the plain colour of every corner of a hand made building (linear, 0..255)
const LIN = Float32Array.from({ length: 256 }, (_, i) => { const s = i / 255; return 255 * (s <= .04045 ? s / 12.92 : ((s + .055) / 1.055) ** 2.4); });
export function paletteOf({ uv, p, e, k }) {
  const n = uv.n, out = new Uint8Array(n * 4), G = reader(uv);
  for (let i = 0; i < n; i++) { const u = G(i, 0), v = G(i, 1), x = e[0] * u + e[3] * v + e[6], y = e[1] * u + e[4] * v + e[7], q = (Math.min(p.h - 1, Math.max(0, Math.floor((y - Math.floor(y)) * p.h))) * p.w + Math.min(p.w - 1, Math.max(0, Math.floor((x - Math.floor(x)) * p.w)))) * 4;
    for (let c = 0; c < 3; c++) out[i * 4 + c] = Math.min(255, LIN[p.d[q + c]] * k[c]); }
  return { array: out, itemSize: 4, stride: 4, offset: 0, count: n, normalized: true };
}
// light.js shorter: the shorter lists of triangles for far away
export function shortLists({ S, w, o: o0, I, u }, FEWER, T) {
  const m = I.length, N = FEWER.length, need = new Uint8Array(m / 3), count = new Uint32Array(N + 1);
  for (let i = 0, t = 0; i + 2 < m; i += 3, t++) {
    const a = o0 + I[i] * w, b = o0 + I[i + 1] * w, d = o0 + I[i + 2] * w, ax = (S[b] - S[a]) * u, ay = (S[b + 1] - S[a + 1]) * u, az = (S[b + 2] - S[a + 2]) * u, bx = (S[d] - S[a]) * u, by = (S[d + 1] - S[a + 1]) * u, bz = (S[d + 2] - S[a + 2]) * u, cx = bx - ax, cy = by - ay, cz = bz - az;
    const x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, area = Math.sqrt(x * x + y * y + z * z), h = Math.sqrt(Math.max(ax * ax + ay * ay + az * az, bx * bx + by * by + bz * bz, cx * cx + cy * cy + cz * cz)), k = area > 0 ? Math.max(T * h / area, Math.sqrt(T / area)) : 1e9;
    let e = 0; while (e < N && k <= FEWER[e]) e++; need[t] = e; count[e]++; }
  const L = []; let left = m / 3, last = m / 3, more = 0; for (let e = 0; e < N; e++) { left -= count[e]; if (left < last * .8) { L.push({ k: FEWER[e], e, from: 0, n: left * 3 }); last = left; more += left * 3; } }
  if (!L.length) return null;
  const J = new I.constructor(m + more); J.set(I.subarray(0, m)); let q = m; for (const l of L) { l.from = q; for (let i = 0, t = 0; i + 2 < m; i += 3, t++) if (need[t] > l.e) { J[q] = I[i]; J[q + 1] = I[i + 1]; J[q + 2] = I[i + 2]; q += 3; } }
  return { J, L, more };
}
// a .glb -> its text and its lists, each in a buffer of its own; packed lists (EXT_meshopt_compression) are unpacked. null: something this does not know
export function openGlb(buf, M) {
  const dv = new DataView(buf); if (buf.byteLength < 20 || dv.getUint32(0, true) !== 0x46546C67 || dv.getUint32(16, true) !== 0x4E4F534A) return null;
  const jn = dv.getUint32(12, true), json = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, jn))), at = 28 + jn, EXT = 'EXT_meshopt_compression', V = json.bufferViews || [];
  if ((json.buffers || []).some((b) => b.uri) || V.length && dv.getUint32(24 + jn, true) !== 0x004E4942) return null;
  const views = V.map((v) => { const x = v.extensions?.[EXT];
    if (!x) return buf.slice(at + (v.byteOffset || 0), at + (v.byteOffset || 0) + v.byteLength);
    const out = new Uint8Array(x.count * x.byteStride); M.decodeGltfBuffer(out, x.count, x.byteStride, new Uint8Array(buf, at + (x.byteOffset || 0), x.byteLength || 0), x.mode, x.filter); delete v.extensions[EXT]; if (!Object.keys(v.extensions).length) delete v.extensions; return out.buffer; });
  for (const k of ['extensionsUsed', 'extensionsRequired']) if (json[k]) { json[k] = json[k].filter((e) => e !== EXT); if (!json[k].length) delete json[k]; }
  return { json: JSON.stringify(json), views, bytes: buf.byteLength };
}
