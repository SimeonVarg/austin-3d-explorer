// The flat roofs of a model that get the roof sheet, away from the page (28 Dec). The same sums in the same order as roofSheets in shapes-dress.js, which stays for ?late=0 and when no worker is there.
// No three.js here: bake-worker.js asks it (`sheets`). It also says whether a mesh has a face in pool paint at all: most have none, and then the page need not look (pool-water.js).
import { findPools } from './pool-find.js'
const find = (root, i) => { while (root[i] !== i) i = root[i] = root[root[i]]; return i }
const unit = (a) => a.norm ? 1 / ({ 1: a.v instanceof Int8Array ? 127 : 255, 2: a.v instanceof Int16Array ? 32767 : 65535 }[a.v.BYTES_PER_ELEMENT] || 1) : 1
export function turnOf(foot) {
  const turn = new Float32Array(90); foot.forEach((p, i) => { const q = foot[(i + 1) % foot.length], x = q[0] - p[0], z = q[1] - p[1]; turn[Math.round(Math.atan2(z, x) * 180 / Math.PI + 360) % 90] += Math.hypot(x, z) })
  let deg = 0, most = 0; for (let i = 0; i < 90; i++) { const s = turn[(i + 89) % 90] * .6 + turn[i] + turn[(i + 1) % 90] * .6; if (s > most) { most = s; deg = i } }
  return deg
}
function flats(n, e, N, nw, n0, up, P, pw, p0, pk, C, cw, c0, S, sw, s0) {
  let root = null, X = null, Z = null
  for (let i = 0, a = n0 + 1; i < n; i++, a += nw) { if (N[a] < up) continue; const s = S ? S[s0 + i * sw] : 0; if (s && s !== 8 && s !== 10) continue
    const q = p0 + i * pw, x = P[q] * pk, y = P[q + 1] * pk, z = P[q + 2] * pk; if (e[1] * x + e[5] * y + e[9] * z + e[13] < 3.2) continue
    const c = c0 + i * cw, r = C[c], v = C[c + 1], b = C[c + 2], hi = Math.max(r, v, b); if (hi - Math.min(r, v, b) > .25 * hi) continue
    if (!root) { root = new Int32Array(n).fill(-1); X = new Float32Array(n); Z = new Float32Array(n) }
    root[i] = i; X[i] = e[0] * x + e[4] * y + e[8] * z + e[12]; Z[i] = e[2] * x + e[6] * y + e[10] * z + e[14] }
  return root && { root, X, Z }
}
function join(ix, root, bad, flat) {
  for (let i = 0; i < ix.length; i += 3) { const a = ix[i], b = ix[i + 1], c = ix[i + 2], k = (root[a] >= 0) + (root[b] >= 0) + (root[c] >= 0); if (!k) continue
    if (k < 3) { if (root[a] >= 0) bad.push(a); if (root[b] >= 0) bad.push(b); if (root[c] >= 0) bad.push(c); continue }
    flat.push(a, b, c); const r = find(root, a); root[find(root, b)] = r; root[find(root, c)] = r }
}
function sheet({ n, e, ix, normal, position, color, skin }, deg) {
  const S = skin && skin.v, f = flats(n, e, normal.v, normal.w, normal.o, .97 / unit(normal), position.v, position.w, position.o, unit(position), color.v, color.w, color.o, S, skin?.w, skin?.o); if (!f) return null
  const { root, X, Z } = f, cs = Math.cos(deg * Math.PI / 180), sn = Math.sin(deg * Math.PI / 180), bad = [], flat = [], piece = new Map(); join(ix, root, bad, flat)
  for (let i = 0; i < flat.length; i += 3) { const a = flat[i], b = flat[i + 1], c = flat[i + 2], r = find(root, a); let p = piece.get(r); if (!p) piece.set(r, p = [0, Infinity, -Infinity, Infinity, -Infinity])
    p[0] += Math.abs((X[b] - X[a]) * (Z[c] - Z[a]) - (X[c] - X[a]) * (Z[b] - Z[a])) / 2; for (let k = 0; k < 3; k++) { const v = flat[i + k], u = X[v] * cs + Z[v] * sn, w = Z[v] * cs - X[v] * sn; if (u < p[1]) p[1] = u; if (u > p[2]) p[2] = u; if (w < p[3]) p[3] = w; if (w > p[4]) p[4] = w } }
  for (const v of bad) piece.delete(find(root, v)); let A = null
  for (const v of flat) { const p = piece.get(find(root, v)); if (!p || p[0] < 25 || Math.min(p[2] - p[1], p[4] - p[3]) < 3.6) continue; if (!A) { A = new Float32Array(n); if (S) for (let j = 0; j < n; j++) A[j] = S[skin.o + j * skin.w] } A[v] = (p[2] - p[1] >= p[4] - p[3] ? 36 : 37) + deg / 100 }
  return A
}
function wet(slug, { e, ix, normal: N, position: P, color: C }) {
  const pk = unit(P), ck = unit(C), upAt = .9 / unit(N)
  return findPools(slug, ix.length, ix, (i, out) => { const j = P.o + i * P.w, x = P.v[j] * pk, y = P.v[j + 1] * pk, z = P.v[j + 2] * pk; out[0] = e[0] * x + e[4] * y + e[8] * z + e[12]; out[1] = e[1] * x + e[5] * y + e[9] * z + e[13]; out[2] = e[2] * x + e[6] * y + e[10] * z + e[14] },
    (i) => N.v[N.o + i * N.w + 1] > upAt, (i, out) => { const j = C.o + i * C.w; out[0] = C.v[j] * ck; out[1] = C.v[j + 1] * ck; out[2] = C.v[j + 2] * ck }).length > 0
}
// foot: the outline (null: no roof sheets here). -> { skins: one list or null for each mesh, dry: no pool in any of them }
export function sheets({ slug, foot, meshes }, go) {
  const deg = foot ? turnOf(foot) : 0, skins = meshes.map((m) => { const A = foot && m.roof ? sheet(m, deg) : null; if (A) go.push(A.buffer); return A })
  return { skins, dry: !meshes.some((m) => m.pool && wet(slug, m)) }
}
