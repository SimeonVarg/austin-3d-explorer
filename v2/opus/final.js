// The answers of the workers for one building model, made once at the release (tools/final-shapes.mjs) and only read here.
// Every number is the one that today's code makes (the release compares all of them, by day and after sunset). This file imports nothing: page, worker and Node read it.
//
//   isFin(buf)               buf: the UNPACKED file (ArrayBuffer). Is it such a file?
//   openFin(buf, { night })  night: ROOM.on() of the page at this moment (rooms.js). A damaged or cut file throws. ->
//   { json      text of a glTF for openBlock (bake.js), views: []. Same nodes, names, materials, extras, bounds (min and max) and number types as the model, but its lists are empty:
//               4 corners of zeros, 6 zeros as triangles. Nobody may read those numbers
//     bytes     length of buf
//     from, src which model (md5 of its .glb.gz) and which lists and code it was made from
//     buffers   the large memories: all of them go into the transfer list of postMessage. The small lists are not in it, they are copied
//     answers   what lend() hands out for this model, plain data (postMessage can carry it):
//       night     the `night` it was opened with. The pane numbers in `pack` belong to it, so a page where ROOM.on() has changed since must not use them
//       sheets    = the answer to 'sheets': { skins, dry }. skins: in the order of the question, null or a Float32Array(4) (it only has to be there: `_skin` for the material). dry is always true:
//                 a model with a pool has no such file
//       parts     = the answer to 'parts': one for each job, in the order of job.list, each with its `kind` (compare it with job.list[i].kind):
//                 { kind: 'glass', A, B, C }   { kind: 'wall', W }   { kind: 'pane', a, s, panes, rooms }     lists of 4 corners, right type; panes: the true number; rooms = night
//       pack      = the answer to 'pack' when the job has a `batch`: { items, other }. items: one for each mesh in the order of light()'s list (every mesh of the model), the whole answer
//                 of pack() in light.js: { n, cuts, P, L, F, fw, ao, flat, corner, surface, cw, sw, T, rows, where: { a, s, top, across, over }, first, looks }.
//                 A model with one mesh is asked without `batch`: hand out items[0]. L is zeros, place() fills it. `first` is undefined when the mesh has no _building
//                 other: how many were packed without a form, as today
//       shop      what shopRooms() in hours.js gives after sunset: null or { kind, pane, lamps }. It does not look at the hour: ask hour.night > .01 as today.
//                 shopRooms also writes v2ShopFloor = kind on every glass material (/^glass/), so the page has to do that when shop is not null
//       raster    = `raster` in the answer to 'cover': null or { x0, z0, nx, nz, C, h } (covers.js rasterOf)
//   }
//
// The file: 'FIN1', u32 length of the head (a multiple of 4), the head (JSON, filled up with spaces), then bytes without gaps.
//   head   v, from, src (which model and which code: the release tool), gltf, dry, skins, parts, shop, raster, meshes: [{ name, h, len, ao, flat, corner, surface, first, night }], other
//   body   for each mesh its 32 rows of bytes (STREAMS), then, if `night`, the pane numbers after sunset; at the end the heights of the raster
const MAGIC = 0x314e4946, FORM = 1, WIDE = 256, STEPS = 42
export const STREAMS = ['key', 'code', 'par', 'ce', 'se', 'cj', 'sj', 'x0', 'x1', 'y0', 'y1', 'z0', 'z1', 'X0', 'X1', 'Y0', 'Y1', 'Z0', 'Z1', 'ao0', 'ao1', 'a0', 'a1', 's0', 's1', 'lk', 'nd', 'nr', 'nk', 'nw', 'Ts', 'F']
const need = (ok, what) => { if (!ok) throw new Error('final: ' + what) }, bad = (what) => need(false, what)      // (a number that points at nothing: the file is damaged, never a guess)

// The loops are small functions of their own, as in light.js: the browser translates a function as a whole.
const un = (z) => (z >>> 1) ^ -(z & 1)                                    // 0 1 2 3 4 -> 0 -1 1 -2 2
// The records stand in the file in the model's own order. The place of each in the sorted list: a stable count by its size step, as sorted() in light.js.
function placesOf(n, key, to) {
  const go = new Uint32Array(STEPS + 1); for (let i = 0; i < n; i++) { need(key[i] < STEPS, 'size step'); go[key[i] + 1]++ }
  for (let i = 0; i < STEPS; i++) go[i + 1] += go[i]
  const sum = go.slice(1); for (let i = 0; i < n; i++) to[i] = go[key[i]]++
  return sum
}
// The corners. code: 1..250 = the same point as so many new points before this record; 255 = as the corner before; 254 = b + c - a; 253 = that and a small rest (par); 0 = a step from a corner that is
// known (or from the last free point): one of the last 127 steps, forwards or back, with a small rest (ce se, cj sj), or a new one (x y z, X Y Z). Whole numbers of 16 bits that wrap.
function corners(n, s, to, P, at, nf, ne, nj) {
  const { code, par, ce, se, cj, sj, x0, x1, y0, y1, z0, z1, X0, X1, Y0, Y1, Z0, Z1 } = s, Q = new Int16Array(nf * 3), E = new Int32Array(ne * 3), J = new Int32Array(nj * 3)
  let f = 0, ip = 0, ic = 0, is = 0, jc = 0, js = 0, e = 0, j = 0, jx = 0, jy = 0, jz = 0
  for (let i = 0, g = 0; i < n; i++, g += 4) { const p = to[i] * 16, b0 = f; let kn = 0
    for (let k = 0; k < 4; k++) { const c = code[g + k]; if (c > 0 && c <= 250) { if (c > b0) bad('corners'); const h = b0 - c, q = h * 3, t = p + k * 4; P[t] = Q[q]; P[t + 1] = Q[q + 1]; P[t + 2] = Q[q + 2]; at[g + k] = h; kn |= 1 << k } }
    if (kn !== 15) for (let k = 0; k < 4; k++) { if (kn >> k & 1) continue
      const c = code[g + k], t = p + k * 4; if (c === 255) { if (k !== 3) bad('corners'); P[t] = P[t - 4]; P[t + 1] = P[t - 3]; P[t + 2] = P[t - 2]; at[g + k] = at[g + k - 1]; kn |= 1 << k; continue }
      const O = p + (3 - k) * 4, ku = k === 0 || k === 3 ? 1 : 0, kv = k === 0 || k === 3 ? 2 : 3, u = p + ku * 4, v = p + kv * 4; let x, y, z
      if (c >= 253) { x = P[u] + P[v] - P[O]; y = P[u + 1] + P[v + 1] - P[O + 1]; z = P[u + 2] + P[v + 2] - P[O + 2]; if (c === 253) { let r = par[ip++]; z += r % 5 - 2; r = r / 5 | 0; y += r % 5 - 2; x += (r / 5 | 0) - 2 } }
      else if (kn !== 0) {
        if ((kn | 1 << k) === 15) { x = P[u] + P[v] - P[O]; y = P[u + 1] + P[v + 1] - P[O + 1]; z = P[u + 2] + P[v + 2] - P[O + 2] } else { const w = kn >> ku & 1 ? u : kn >> kv & 1 ? v : O; x = P[w]; y = P[w + 1]; z = P[w + 2] }
        let m = ce[ic++]; if (m) { let r = se[is++], G = 1; if (m > 127) { m -= 127; G = -1 } if (m > e) bad('corners'); const q = (e - m) * 3; z += G * E[q + 2] + r % 5 - 2; r = r / 5 | 0; y += G * E[q + 1] + r % 5 - 2; x += G * E[q] + (r / 5 | 0) - 2 }
        else { const q = e * 3; x += E[q] = un(x0[e] | x1[e] << 8); y += E[q + 1] = un(y0[e] | y1[e] << 8); z += E[q + 2] = un(z0[e] | z1[e] << 8); e++ } }
      else { x = jx; y = jy; z = jz
        let m = cj[jc++]; if (m) { let r = sj[js++], G = 1; if (m > 127) { m -= 127; G = -1 } if (m > j) bad('corners'); const q = (j - m) * 3; z += G * J[q + 2] + r % 5 - 2; r = r / 5 | 0; y += G * J[q + 1] + r % 5 - 2; x += G * J[q] + (r / 5 | 0) - 2 }
        else { const q = j * 3; x += J[q] = un(X0[j] | X1[j] << 8); y += J[q + 1] = un(Y0[j] | Y1[j] << 8); z += J[q + 2] = un(Z0[j] | Z1[j] << 8); j++ }
        jx = x << 16 >> 16; jy = y << 16 >> 16; jz = z << 16 >> 16 }
      P[t] = x; P[t + 1] = y; P[t + 2] = z; const q = f * 3; Q[q] = x; Q[q + 1] = y; Q[q + 2] = z; at[g + k] = f++; kn |= 1 << k } }
  need(f === nf && e === ne && j === nj && ip === par.length && ic === ce.length && is === se.length && jc === cj.length && js === sj.length, 'corners')
}
// near and far shade: the near one against the record before and inside the record, the far one against the last value at the same point
function shades(n, A, B, to, P, at, nf) {
  const S = new Int16Array(nf).fill(-1); let l0 = 0, l1 = 0
  for (let i = 0, g = 0; i < n; i++, g += 4) { const p = to[i] * 16, u0 = l0 + un(A[i]) & 255, u1 = u0 + un(A[n + i]) & 255, u2 = u0 + un(A[2 * n + i]) & 255, u3 = u1 + u2 - u0 + un(A[3 * n + i]) & 255
    let h = at[g], q = S[h]; const v0 = (q < 0 ? l1 : q) + un(B[i]) & 255; S[h] = v0
    h = at[g + 1]; q = S[h]; const v1 = (q < 0 ? v0 : q) + un(B[n + i]) & 255; S[h] = v1
    h = at[g + 2]; q = S[h]; const v2 = (q < 0 ? v0 : q) + un(B[2 * n + i]) & 255; S[h] = v2
    h = at[g + 3]; q = S[h]; const v3 = (q < 0 ? Math.max(0, Math.min(255, v1 + v2 - v0)) : q) + un(B[3 * n + i]) & 255; S[h] = v3
    P[p + 3] = (v0 << 8 | u0) - 32768; P[p + 7] = (v1 << 8 | u1) - 32768; P[p + 11] = (v2 << 8 | u2) - 32768; P[p + 15] = (v3 << 8 | u3) - 32768; l0 = u0; l1 = v0 }
}
// Which look a record has: 0 = a new one, else how many looks back. pack() numbers them as they come in the SORTED list, so they are numbered again. -> file number -> true number
function looks(n, lo, hi, to, out, m, first) {
  let c = 0; for (let i = 0; i < n; i++) { const d = lo[i] | hi[i] << 8; let e; if (d > c || c > m) bad('looks'); if (d === 0) { e = c; first[c++] = i } else e = c - d; out[to[i]] = e }
  need(c === m, 'looks'); const name = new Int32Array(m).fill(-1); let k = 0; for (let r = 0; r < n; r++) { const e = out[r]; let v = name[e]; if (v < 0) v = name[e] = k++; out[r] = v }
  return name
}
function surfaces(T, m, name, w, over, B) { for (let g = 0; g < m; g++) { const e = name[g], f = (Math.floor(e / over) * WIDE + e % over * w) * 4; for (let b = 0; b < w * 4; b++) T[f + b] = B[b * m + g] } }
const face = [0, 0, 0]
function faceOf(P, p) { const ux = P[p + 4] - P[p], uy = P[p + 5] - P[p + 1], uz = P[p + 6] - P[p + 2], vx = P[p + 8] - P[p], vy = P[p + 9] - P[p + 1], vz = P[p + 10] - P[p + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.sqrt(x * x + y * y + z * z) || 1
  face[0] = Math.round(x / l * 127); face[1] = Math.round(y / l * 127); face[2] = Math.round(z / l * 127) }
// The rows for the corners: the normal of the first corner is the surface's own and a small rest, or written out; lk says which, and whether the other corners and the other texels are something else
function normals(T, m, name, cw, across, top, s, P, to, first) {
  const { lk, nd, nr, nk, nw } = s; let a = 0, b = 0, c = 0, d = 0
  for (let g = 0; g < m; g++) { const e = name[g], f = ((top + Math.floor(e / across)) * WIDE + e % across * cw) * 4, t = lk[g]; if (t > 15) bad('normals')
    if (t & 4) { T[f] = nr[b++]; T[f + 1] = nr[b++]; T[f + 2] = nr[b++] } else { faceOf(P, to[first[g]] * 16); const G = t & 2 ? -1 : 1; let r = nd[a++]; T[f + 2] = G * face[2] + 128 + r % 5 - 2; r = r / 5 | 0; T[f + 1] = G * face[1] + 128 + r % 5 - 2; T[f] = G * face[0] + 128 + (r / 5 | 0) - 2 }
    if (t & 1) for (let k = 1; k < 4; k++) for (let j = 0; j < 3; j++) T[f + k * 4 + j] = T[f + j] + nk[c++]; else for (let k = 1; k < 4; k++) { T[f + k * 4] = T[f]; T[f + k * 4 + 1] = T[f + 1]; T[f + k * 4 + 2] = T[f + 2] }
    if (t & 8) for (let j = 16; j < cw * 4; j++) T[f + j] = nw[d++]; else for (let j = 19; j < cw * 4; j += 4) T[f + j] = 255 }
  need(a === nd.length && b === nr.length && c === nk.length && d === nw.length, 'normals')
}
// one column of numbers: each against the record before (its bits), the four bytes apart
function column(n, fw, B, q, to, U, c) { const b = q + n, d = b + n, e = d + n; let l = 0; for (let i = 0; i < n; i++) { l ^= B[q + i] << 24 | B[b + i] << 16 | B[d + i] << 8 | B[e + i]; U[to[i] * fw + c] = l } }
function firstOf(n, s, T, over, w, t, first) { for (let r = 0; r < n; r++) { const i = s[r]; first[r] = T[(Math.floor(i / over) * WIDE + i % over * w) * 4 + t] } }

function mesh(M, B, at, night, buffers) {
  const { n, nf, cw, sw, fw, X, Y, ne, nj } = M.h, s = {}; STREAMS.forEach((k, i) => { s[k] = B.subarray(at, at += M.len[i]) })
  need(s.key.length === n && s.code.length === n * 4 && s.ao0.length === n * 4 && s.ao1.length === n * 4 && s.a0.length === n && s.s1.length === n && s.lk.length === X && s.F.length === n * fw * 4, 'rows')
  const w = Math.max(1, sw), across = Math.floor(WIDE / cw), over = Math.floor(WIDE / w), top = Math.ceil(Y / over), rows = top + Math.ceil(X / across)
  const to = new Uint32Array(n), points = new Uint32Array(n * 4), P = new Int16Array(n * 16), L = new Uint16Array(n * 2), a = new Uint32Array(n), b = new Uint32Array(n), T = new Uint32Array(rows * WIDE), T8 = new Uint8Array(T.buffer)
  const steps = placesOf(n, s.key, to); corners(n, s, to, P, points, nf, ne, nj); shades(n, s.ao0, s.ao1, to, P, points, nf)
  const fa = new Uint32Array(X), na = looks(n, s.a0, s.a1, to, a, X, fa), nb = looks(n, s.s0, s.s1, to, b, Y, new Uint32Array(Y))
  surfaces(T8, Y, nb, w, over, s.Ts); normals(T8, X, na, cw, across, top, s, P, to, fa)
  let F = null; if (fw) { F = new Float32Array(n * fw); const U = new Uint32Array(F.buffer), v = M.night ? M.flat.find((c) => c.name === 'v2pane').at + 3 : -1
    for (let c = 0; c < fw; c++) if (night && c === v) column(n, fw, B, at, to, U, c); else column(n, fw, s.F, c * n * 4, to, U, c) }
  if (M.night) at += n * 4
  let first; if (M.first) { const c = M.surface.find((c) => c.name === '_building'); first = new Uint8Array(n); firstOf(n, b, T8, over, w, c.t * 4 + c.q, first) }
  const ends = new Uint32Array(9), sum = new Uint32Array(STEPS * 8); ends[7] = ends[8] = n; sum.set(steps, 6 * STEPS)      // (cuts: every record is of side 6)
  for (const A of [P, L, F, T, a, b, first]) if (A) buffers.push(A.buffer)
  return [{ n, cuts: { at: ends, sum, axis: new Float64Array(18), edge: new Float64Array(6).fill(1e9), wide: new Float64Array(6) }, P, L, F, fw, ao: M.ao, flat: M.flat, corner: M.corner, surface: M.surface, cw, sw, T, rows, where: { a, s: b, top, across, over }, first, looks: X + Y }, at]
}
const PART = { glass: () => ({ kind: 'glass', A: new Float32Array(8), B: new Float32Array(16), C: new Uint8Array(16) }), wall: () => ({ kind: 'wall', W: new Uint8Array(16) }),
  pane: (p, night) => ({ kind: 'pane', a: new Float32Array(16), s: new Float32Array(8), panes: p.panes, rooms: night }) }

export const isFin = (buf) => buf.byteLength > 8 && new DataView(buf).getUint32(0, true) === MAGIC
export function openFin(buf, { night = false } = {}) {
  need(isFin(buf), 'no such file'); night = !!night; const len = new DataView(buf).getUint32(4, true); need(len % 4 === 0 && 8 + len <= buf.byteLength, 'head')
  const H = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, len))), B = new Uint8Array(buf, 8 + len), R = H.raster, buffers = [], items = []; need(H.v === FORM, 'form ' + H.v)
  let all = R ? R.nx * R.nz : 0; for (const M of H.meshes) { need(M.len.length === STREAMS.length, 'rows'); for (const l of M.len) all += l; if (M.night) all += M.h.n * 4 } need(all === B.length, 'length')
  let at = 0; for (const M of H.meshes) { const [p, end] = mesh(M, B, at, night, buffers); items.push(p); at = end }
  let raster = null; if (R) { const h = B.slice(at, at + R.nx * R.nz); buffers.push(h.buffer); raster = { x0: R.x0, z0: R.z0, nx: R.nx, nz: R.nz, C: R.C, h } }
  return { json: JSON.stringify(H.gltf), bytes: buf.byteLength, from: H.from, src: H.src, buffers,
    answers: { night, sheets: { skins: H.skins.map((k) => (k ? new Float32Array(4) : null)), dry: H.dry }, parts: H.parts.map((p) => PART[p.kind](p, night)), pack: { items, other: H.other }, shop: H.shop, raster } }
}
