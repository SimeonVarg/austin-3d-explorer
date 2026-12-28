// The photo-made buildings, stored small on the graphics card (only with ?opus=1; ?light=0: as before).
//
// A building of the shapes lane is thousands of small flat surfaces, each with its own four corners: 32 bytes a corner and the
// index, about 149 bytes a surface. Here a surface is ONE record with its four corners in it (36 bytes, glass 60), and the card draws one
// small square as many times as there are records. Its normals and colours stand in a small table that all records share. Nothing is rounded, merged or left out: the same whole numbers for the same
// corners, the same two triangles with the same diagonal, in the same order. So the picture stays the same picture.
//   light(THREE, obj, def)   at the very end of a tile's start(), when every other hook has done its work
// A mesh this cannot do exactly (textures, groups, morphs, an attribute it does not know) stays as it is and is counted in `stats`.
const Q = new URLSearchParams(typeof location !== 'undefined' ? location.search : '')
export const LIGHT = Q.get('opus') === '1' && Q.get('light') !== '0'
export const stats = { meshes: 0, kept: [], records: 0, before: 0, after: 0, table: 0, ms: 0 }   // after: without the tables
if (typeof window !== 'undefined') window.__light = stats

// How far away a new building is still loaded. Beyond that the old block stands there, in another colour and shape, so the change
// must happen where nobody can see it: where the building is only PIXELS pixels of this screen wide or high. Nearer than the
// list's own range it always loads. (Counted for the whole screen, so a window made larger later is covered too.) The gap between loading and leaving is the streamer's own (140 m). ?reach=0: the list's range.
export const REACH = { PIXELS: 2.5, MOST_M: 16000 }                      // (MOST_M: the camera's far plane, nothing is drawn behind it)
export function reach(def, fov, screenPx) { const [x0, z0, x1, z1] = def.bounds, size = Math.max(Math.hypot(x1 - x0, z1 - z0), def.top || 0), mpp = 2 * Math.tan(fov * Math.PI / 360) / screenPx; return Math.round(Math.max(def.localRange, Math.min(REACH.MOST_M, size / (REACH.PIXELS * mpp)))) }
export function reachAll(manifest, camera) {
  if (!LIGHT || Q.get('reach') === '0') return
  const px = Math.max(innerHeight, globalThis.screen?.height || 0) * Math.min(devicePixelRatio || 1, 2); for (const t of manifest.tiles) if (t.shape) t.localRange = reach({ ...t, top: manifest.buildings?.[t.buildings?.[0]]?.top }, camera.fov, px)
}

// The streamer's map of the city (north-grid.js) writes a tile into every 480 m square it can be seen from: hundreds for each of
// these. They are few, so they are simply looked at everywhere, like the skyline tiles.
export function everywhere(districtIndex, tiles) {
  const L = LIGHT ? [...tiles.values()].filter((s) => s.def.shape).map((s) => [s.def, s.def.localRange]) : []; for (const [d] of L) d.localRange = 0
  if (L.length) askAgain([...tiles.values()].filter((s) => s.def.shape))
  try { return districtIndex(tiles) } finally { for (const [d, r] of L) d.localRange = r }
}

// A file that did not come (a broken line): the streamer gives up after two tries within half a second, and the old block would stand
// there until the page is opened again. So a new building is asked for again after 15 s, then 30 s, and so on, at most every 4 minutes.
function askAgain(list) { let wait = 15e3
  const look = () => { const lost = list.filter((s) => s.failed && !s.full); for (const s of lost) s.failed = null; wait = lost.length ? Math.min(wait * 2, 240e3) : 15e3; next() }, next = () => { const t = setTimeout(look, wait); t.unref?.() }; next() }

const column = (a) => a.isInterleavedBufferAttribute ? { v: a.data.array, w: a.data.stride, o: a.offset, n: a.itemSize, norm: a.normalized } : { v: a.array, w: a.itemSize, o: 0, n: a.itemSize, norm: a.normalized }

// (24 Dec, calm) The loops of sorted, different, words and packing are small functions of their own: the browser translates a function as a whole, once more for every loop in it that runs hot, for each of its two
// translators and in each worker (opus-proof/calm/CALM.md). The sums and their order are the same, and so is every byte that comes out.
function sizeOf(R, r4, S, w, o, u, N, T) {
  const a = o + R[r4] * w, b = o + R[r4 + 1] * w, c = o + R[r4 + 2] * w, d = o + R[r4 + 3] * w
  const ax = S[b] - S[a], ay = S[b + 1] - S[a + 1], az = S[b + 2] - S[a + 2], bx = S[c] - S[a], by = S[c + 1] - S[a + 1], bz = S[c + 2] - S[a + 2], cx = S[d] - S[b], cy = S[d + 1] - S[b + 1], cz = S[d + 2] - S[b + 2], dx = S[d] - S[c], dy = S[d + 1] - S[c + 1], dz = S[d + 2] - S[c + 2]
  const x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, x2 = cy * dz - cz * dy, y2 = cz * dx - cx * dz, z2 = cx * dy - cy * dx, l = Math.sqrt(x * x + y * y + z * z), area = (l + Math.sqrt(x2 * x2 + y2 * y2 + z2 * z2)) * .5 * u * u
  const h = Math.sqrt(Math.max(ax * ax + ay * ay + az * az, bx * bx + by * by + bz * bz, cx * cx + cy * cy + cz * cz, dx * dx + dy * dy + dz * dz)) * u, t = h > 0 ? area / h : 0
  const k = area > 0 ? Math.max(T / Math.max(t, 1e-6), Math.sqrt(T / area)) : 1e9; return k <= .0625 ? 0 : k >= 1e9 ? N - 1 : Math.min(N - 1, Math.max(0, Math.ceil(4 * (Math.log2(k) + 4))))
}
function sizeAndSide(r, R, S, w, o, u, N, T, key, seen, nx, wall) {
  const r4 = r * 4; const a = o + R[r4] * w, b = o + R[r4 + 1] * w, c = o + R[r4 + 2] * w, d = o + R[r4 + 3] * w
  const ax = S[b] - S[a], ay = S[b + 1] - S[a + 1], az = S[b + 2] - S[a + 2], bx = S[c] - S[a], by = S[c + 1] - S[a + 1], bz = S[c + 2] - S[a + 2], cx = S[d] - S[b], cy = S[d + 1] - S[b + 1], cz = S[d + 2] - S[b + 2], dx = S[d] - S[c], dy = S[d + 1] - S[c + 1], dz = S[d + 2] - S[c + 2]
  const x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, x2 = cy * dz - cz * dy, y2 = cz * dx - cx * dz, z2 = cx * dy - cy * dx, l = Math.sqrt(x * x + y * y + z * z), area = (l + Math.sqrt(x2 * x2 + y2 * y2 + z2 * z2)) * .5 * u * u
  const h = Math.sqrt(Math.max(ax * ax + ay * ay + az * az, bx * bx + by * by + bz * bz, cx * cx + cy * cy + cz * cz, dx * dx + dy * dy + dz * dz)) * u, t = h > 0 ? area / h : 0
  const k = area > 0 ? Math.max(T / Math.max(t, 1e-6), Math.sqrt(T / area)) : 1e9; key[r] = k <= .0625 ? 0 : k >= 1e9 ? N - 1 : Math.min(N - 1, Math.max(0, Math.ceil(4 * (Math.log2(k) + 4))))
  const q = seen(r), f = l > 0 ? (q === 2 ? -1 : 1) / l : 0; nx[r * 3] = x * f; nx[r * 3 + 1] = y * f; nx[r * 3 + 2] = z * f; if ((q === 1 || q === 2) && Math.abs(y) < .1 * l) wall[((Math.round(Math.atan2(z * f, x * f) * 180 / Math.PI) % 90) + 90) % 90] += area
}
function sideOf(r, R, S, w, o, seen, nx, axis, wide, edge, key, N, count) {
  const q = seen(r); let b = q === 0 ? 7 : 6
  if (q === 1 || q === 2) for (let e = 0; e < 6; e++) if (nx[r * 3] * axis[e * 3] + nx[r * 3 + 1] * axis[e * 3 + 1] + nx[r * 3 + 2] * axis[e * 3 + 2] > .985) { b = e; break }   // (within 10 degrees)
  if (b < 6) { const e = b * 3, g = Math.sqrt(Math.max(0, 1 - Math.min(1, nx[r * 3] * axis[e] + nx[r * 3 + 1] * axis[e + 1] + nx[r * 3 + 2] * axis[e + 2]) ** 2)); if (g > wide[b]) wide[b] = g; for (let k = 0; k < 4; k++) { const v = o + R[r * 4 + k] * w, m = (S[v] * axis[e] + S[v + 1] * axis[e + 1] + S[v + 2] * axis[e + 2]) / 32767; if (m < edge[b]) edge[b] = m } }
  key[r] += b * N; count[key[r]]++
}
function always(n, key, more, count) { for (let r = 0; r < n; r++) { const k = key[r] + more; key[r] = k; count[k]++ } }
function inOrder(n, go, key, out, R) {
  for (let r = 0; r < n; r++) { const t = go[key[r]]++ * 4, f = r * 4; out[t] = R[f]; out[t + 1] = R[f + 1]; out[t + 2] = R[f + 2]; out[t + 3] = R[f + 3] }
}
function spot(S, o, m) { let h = 0x811c9dc5; for (let q = o, e = o + m; q < e; q++) { h = Math.imul(h ^ S[q], 0x01000193); h ^= h >>> 15 } return h }
function sameRow(A, o, now, m) { for (let q = 0; q < m; q++) if (A[o + q] !== now[q]) return false; return true }
function wider(H, size, m) { const at = new Int32Array(size).fill(-1); for (let i = 0; i < H.n; i++) { let t = spot(H.all, i * m, m) & (size - 1); while (at[t] >= 0) t = (t + 1) & (size - 1); at[t] = i } return at }
function smallBytes(count, n, v, o, w, flip, sign, B) {
  for (let q = 0; q < n; q++) byteRow(count, v, o + q, w, flip, sign, B, q)
}
function byteRow(count, v, f, w, flip, sign, B, t) { for (let i = 0; i < count; i++, f += w, t += 4) { const x = v[f] ^ flip; B[t] = sign && !x ? 1 : x } }
function wholeRow(count, v, f, w, B, t) { for (let i = 0; i < count; i++, f += w, t += 4) { const x = v[f], b = x & 255; if (x !== b) return false; B[t] = b } return true }
function placesIn(P, R, m, S, so, w) { for (let i = 0, t = 0; i < m; i++, t += 4) { const f = so + R[i] * w; P[t] = S[f]; P[t + 1] = S[f + 1]; P[t + 2] = S[f + 2] } }
function shadesIn(P, R, m, A, ao, w) { for (let i = 0, t = 3; i < m; i++, t += 4) { const a = ao + R[i] * w; P[t] = Math.max(1, A[a] + 256 * A[a + 1]) - 32768 } }
function addBits(A, W, by, V) { for (let i = 0; i < V; i++) A[i] |= W[i] << by }
function looksOf(r, end, R, near, whole, X, Y, a, s) { const x = X.now, y = Y.now; for (; r < end; r++) { lookAt(R, r * 4, near, whole, x, y); a[r] = X.put(); s[r] = Y.put() } }
function lookAt(R, r4, near, whole, x, y) { const i = R[r4], j = R[r4 + 1], k = R[r4 + 2], l = R[r4 + 3]
  for (let e = 0, t = 0; e < near.length; e++, t += 4) { const W = near[e]; x[t] = W[i]; x[t + 1] = W[j]; x[t + 2] = W[k]; x[t + 3] = W[l] }
  for (let t = 0; t < whole.length; t++) y[t] = whole[t][i] }
function rowsIn(T, H, w, per, row) { const A = H.all; for (let i = 0, f = 0; i < H.n; i++) { let t = (row + Math.floor(i / per)) * WIDE + i % per * w; for (const e = f + w; f < e; f++) T[t++] = A[f] } }
function eachCorner(F, n, fw, q0, R, A, o, w) { for (let r = 0, i = 0, g = q0; r < n; r++, i += 4, g += fw) for (let k = 0; k < 4; k++) { const f = o + R[i + k] * w, t = g + k * 2; F[t] = A[f]; F[t + 1] = A[f + 1] } }
function middleRow(F, n, fw, t, A, f) { for (let r = 0; r < n; r++, t += fw, f += 4) F[t] = A[f] }
function firstCorner(F, n, fw, t, R, A, o, w) { for (let r = 0, i = 0; r < n; r++, i += 4, t += fw) F[t] = A[o + R[i] * w] }
function firsts(n, first, id, R) { for (let r = 0; r < n; r++) first[r] = id[R[r * 4]] }

// Two triangles that follow each other and share an edge (in opposite direction, as neighbours on one side do) become one record
// a b c d = the triangles a b c and c b d. A triangle alone becomes a b c c: its second half has no area and draws nothing.
const after = (x, y, z, p, q) => x === p && y === q ? z : y === p && z === q ? x : z === p && x === q ? y : -1      // the third corner of x y z when it holds the edge p q
export function records(ix) {
  const m = ix.length, R = new Uint32Array(m / 3 * 4); let n = 0
  for (let i = 0; i < m; i += 3) {
    let a = ix[i], b = ix[i + 1], c = ix[i + 2], d = -1
    if (i + 5 < m) { const x = ix[i + 3], y = ix[i + 4], z = ix[i + 5]                 // turn the first triangle until its edge b c is the shared one
      if ((d = after(x, y, z, c, b)) < 0) { if ((d = after(x, y, z, a, c)) >= 0) { const t = a; a = b; b = c; c = t } else if ((d = after(x, y, z, b, a)) >= 0) { const t = c; c = b; b = a; a = t } } }
    if (d < 0) d = c; else i += 3
    R[n] = a; R[n + 1] = b; R[n + 2] = c; R[n + 3] = d; n += 4 }
  return R.subarray(0, n)
}
// WHAT IS TOO SMALL TO SEE IS NOT DRAWN (23 Dec). A view over downtown drew 9.4 million triangles of these buildings, most of them window frames 1 to 3 km
// away: there a frame of 5 cm is a twentieth of one screen dot wide. So the records of a building are sorted once: first by the side they face, then from
// large to small, and the card is given only the first ones: those that would colour at least TAU of one dot. Nothing is made simpler, nothing near changes.
//   cuts: { at: where each side's records begin, sum: how many of a side are needed at each of STEPS scales (dots for one metre, four steps for each doubling), axis, edge, wide }
// Sides: 0-3 the four walls, 4 up, 5 down (drawn only when the lens is before them; a record is there only when its back can never be seen: seen.js), 6 always, 7 never.
export const CUT = { TAU: Q.has('cut') ? +Q.get('cut') : .06, MIRROR: 6, SUN: 3, STEPS: 42, SIDES: 8 }   // (MIRROR, SUN: how many times less exact the water's mirror and the shadows may be)
export const scaleStep = (k) => k <= .0625 ? 0 : Math.min(CUT.STEPS - 1, Math.max(0, Math.floor(4 * (Math.log2(k) + 4)) + 1))
export function sorted(R, p, unit, seen) {
  const n = R.length / 4, S = p.v, w = p.w, o = p.o, u = unit / 32767, key = new Uint16Array(n), N = CUT.STEPS, axis = new Float64Array(18), wide = new Float64Array(6), edge = new Float64Array(6).fill(1e9), T = CUT.TAU
  const nx = seen ? new Float32Array(n * 3) : null, wall = seen ? new Float64Array(90) : null; let turn = 0
  if (seen) for (let r = 0; r < n; r++) sizeAndSide(r, R, S, w, o, u, N, T, key, seen, nx, wall); else for (let r = 0; r < n; r++) key[r] = sizeOf(R, r * 4, S, w, o, u, N, T)
  const count = new Uint32Array(N * CUT.SIDES)
  if (seen) { for (let i = 1; i < 90; i++) if (wall[i] > wall[turn]) turn = i; const c = Math.cos(turn * Math.PI / 180), s = Math.sin(turn * Math.PI / 180); axis.set([c, 0, s, -s, 0, c, -c, 0, -s, s, 0, -c, 0, 1, 0, 0, -1, 0])
    for (let r = 0; r < n; r++) sideOf(r, R, S, w, o, seen, nx, axis, wide, edge, key, N, count) }
  else always(n, key, 6 * N, count)
  const at = new Uint32Array(CUT.SIDES + 1), sum = new Uint32Array(N * CUT.SIDES), go = new Uint32Array(N * CUT.SIDES); let all = 0
  for (let b = 0; b < CUT.SIDES; b++) { at[b] = all; for (let i = 0; i < N; i++) { go[b * N + i] = all; all += count[b * N + i]; sum[b * N + i] = all - at[b] } } at[CUT.SIDES] = all
  const out = new Uint32Array(n * 4); inOrder(n, go, key, out, R)
  return { R: out, cuts: { at, sum, axis, edge, wide } }
}
// Compared as plain bytes: one loop for all number types is compiled once and runs fast.
const raw = (v) => new Uint8Array(v.buffer, v.byteOffset, v.byteLength)
// is every value the same in all four corners of a record? (sw, so, s: bytes from corner to corner, the first one, how many)
function steady(S, sw, so, R, s) { for (let r = 0; r < R.length; r += 4) if (!sameFour(S, so + R[r] * sw, so + R[r + 1] * sw, so + R[r + 2] * sw, so + R[r + 3] * sw, s)) return false; return true }
function sameFour(S, a, b, c, d, s) { for (let q = 0; q < s; q++) { const v = S[a + q]; if (v !== S[b + q] || v !== S[c + q] || v !== S[d + q]) return false } return true }
// the middle of the window pane each record belongs to (glass.js gives every corner its way from there): the same for all four corners
function middles(P, S, sw, so, R, n, unit) { const A = new Float32Array(n * 4); let far = 0; const x = (i) => i < -32767 ? -1 : i / 32767
  for (let r = 0; r < n; r++) { for (let q = 0; q < 3; q++) { const m = x(P[r * 16 + q]) - S[so + R[r * 4] * sw + q]; A[r * 4 + q] = m; for (let k = 1; k < 4; k++) { const e = x(P[r * 16 + k * 4 + q]) - S[so + R[r * 4 + k] * sw + q] - m; if (e > far) far = e; else if (-e > far) far = -e } }
    const w = S[so + R[r * 4] * sw + 3]; A[r * 4 + 3] = w; for (let k = 1; k < 4; k++) if (S[so + R[r * 4 + k] * sw + 3] !== w) return null }
  return far * unit < 4e-4 ? A : null }                                       // (.4 mm: the rounding of the numbers themselves, far from the city's middle)

// Values that are small whole numbers (normals, colours, wall patterns, what other lanes add) are the same for thousands of
// records: every different set is written once into a small table, a picture that is read number by number and never filtered, and
// the record holds only its place in it. Many buildings share one picture (PAGE), so there are few of them.
const WIDE = 256, PAGE = 256                                              // texels
let page = null
function room(THREE, data, rows) {                                        // -> { tex, row }: where these rows now lie
  if (!page || page.row + rows > page.high) { const high = Math.max(PAGE, rows), tex = new THREE.DataTexture(new Uint8Array(WIDE * high * 4), WIDE, high); if (page) page.tex.image.open = false; tex.image.open = true; page = { tex, high, row: 0, users: 0 }; stats.table += WIDE * high * 4 }
  const p = page, row = p.row; p.tex.image.data.set(raw(data), row * WIDE * 4); p.row += rows; p.users++; p.tex.needsUpdate = true
  return { tex: p.tex, row, free: () => { if (--p.users) return; p.tex.dispose(); stats.table -= WIDE * p.high * 4; if (page === p) { page = null; p.tex.image.open = false } } }
}
// a list of different rows of m words: put() gives the number of the row that is in `now`
function different(m) {
  const now = new Uint32Array(m), H = { now, n: 0, all: new Uint32Array(m * 256) }; let at = new Int32Array(1024).fill(-1)
  H.put = () => { let s = spot(now, 0, m) & (at.length - 1)
    for (let i; (i = at[s]) >= 0; s = (s + 1) & (at.length - 1)) if (sameRow(H.all, i * m, now, m)) return i
    if ((H.n + 1) * m > H.all.length) { const b = new Uint32Array(H.all.length * 2); b.set(H.all); H.all = b }
    H.all.set(now, H.n * m); at[s] = H.n++
    if (H.n * 2 > at.length) at = wider(H, at.length * 2, m)
    return H.n - 1 }
  return H
}
// the up to four small numbers of every corner together in one 32 bit word, or null when they are something else (signed ones: + 128)
function words(c, count) { const W = new Uint32Array(count), B = new Uint8Array(W.buffer), n = c.n, sign = c.v instanceof Int8Array && c.norm
  if (sign || c.v instanceof Uint8Array) { const v = raw(c.v), flip = sign ? 128 : 0; smallBytes(count, n, v, c.o, c.w, flip, sign, B); return W }
  if (!(c.v instanceof Float32Array)) return null
  const v = c.v; for (let q = 0; q < n; q++) if (!wholeRow(count, v, c.o + q, c.w, B, q)) return null
  return W }
// a wall's skin has a part after the point (25.82: the stands of a stadium): the whole number in one byte, the hundredths in the next
function hundredths(c, count, surface) { const v = c.v, W = new Uint32Array(count), H = new Uint32Array(count); for (let i = 0; i < count; i++) { const x = +v[c.o + i * c.w], a = Math.floor(x + 1e-4), b = Math.round((x - a) * 100); if (!(a >= 0 && a < 256) || Math.abs(a + b / 100 - x) > 1e-3) return null; W[i] = a; H[i] = Math.max(0, b) } surface.push({ name: '_skin100', n: 1, W: H, as: 'whole' }); return W }
function alike(W, R) { for (let i = 0; i < R.length; i += 4) { const x = W[R[i]]; if (x !== W[R[i + 1]] || x !== W[R[i + 2]] || x !== W[R[i + 3]]) return false } return true }

// A geometry -> its records, or { no: why }.
//   P  Int16 x 16   four times x y z + (near shading + 256 far shading - 32768)
//   L  Uint16 x 2   the place of its four normals (and whatever else changes from corner to corner), the place of its colour and patterns
//   F  Float32      what is no small number: pane middle and seed, pane size, the light of a lamp
// The table has two parts: rows of `sw` texels for the surfaces, then rows of `cw` for the corners (corner k of the e-th value: texel 4 e + k).
// (surfaces first: they are few and up to 256 stand in a row, so the places of a building with very many corners, the Capitol, still fit in 16 bits)
// (in steps: the one who asks may let a picture come between two of them; pack = all in one go)
export function pack(g, unit = 1, form = '') { const G = packing(g, unit, form); for (;;) { const r = G.next(); if (r.done) return r.value } }
function* packing(g, unit = 1, form = '') {   // form 'glass' or 'opaque': the same lists in the same places for every building, so all are one program on the card                                      // unit: metres of one unit of the mesh
  const at = g.attributes, ix = g.index?.array; if (!ix || !ix.length || !at.position) return { no: 'no index' }
  if (g.groups.length || Object.keys(g.morphAttributes || {}).length || g.drawRange.start || g.drawRange.count < ix.length) return { no: 'groups, morphs or a part of it only' }
  const C = {}; for (const k of Object.keys(at)) { if (at[k].isInstancedBufferAttribute || at[k].itemSize > 4) return { no: k }; C[k] = column(at[k]) }
  const { position: p, normal: m, _ao: o } = C, V = at.position.count
  if (p.n !== 3 || !(p.v instanceof Int16Array) || !p.norm || !m || m.n !== 3 || !(m.v instanceof Int8Array) || !m.norm || o && (o.n !== 2 || !(o.v instanceof Uint8Array) || !o.norm)) return { no: 'other number types' }
  const own = records(ix); yield; const cut = CUT.TAU > 0 ? sorted(own, p, unit, null) : null; yield; const  R = cut ? cut.R : own, n = R.length / 4, P = new Int16Array(n * 16), corner = [], surface = [], flat = []
  placesIn(P, R, n * 4, p.v, p.o, p.w); if (o) shadesIn(P, R, n * 4, o.v, o.o, o.w)
  for (const k of Object.keys(C)) { if (k === 'position' || k === '_ao') continue; yield
    const c = C[k], W = form === 'glass' && k === 'twA' ? null : form === 'opaque' && k === '_skin' ? hundredths(c, V, surface) : words(c, V)
    if (W) (k === 'normal' || form === 'opaque' && k === 'twW' || !alike(W, R) ? corner : surface).push({ name: k, n: c.n, W, as: c.v instanceof Int8Array ? 'sign' : c.norm ? 'part' : 'whole' })
    else if (!(c.v instanceof Float32Array)) return { no: k }
    else if (steady(raw(c.v), c.w * 4, c.o * 4, R, c.n * 4)) flat.push({ name: k, n: c.n, A: c.v, w: c.w, o: c.o })
    else { const M = k === 'v2pane' ? middles(P, c.v, c.w, c.o, R, n, unit) : null
      if (M) flat.push({ name: k, n: 4, A: M, w: 4, o: 0, middle: true }); else if (c.n === 2) flat.push({ name: k, n: 8, A: c.v, w: c.w, o: c.o, each: true }); else return { no: k + ' changes inside a surface' } } }
  if (form === 'opaque') { if (!C.twW) corner.push({ name: 'twW', n: 4, W: new Uint32Array(V).fill(0xff000000), as: 'part' }); if (!C._skin) for (const name of ['_skin', '_skin100']) surface.push({ name, n: 1, W: new Uint32Array(V), as: 'whole' })   // (what a list that is not there gives: 0 0 0 1)
    const F = 'normal,twW|_building,_finish,_skin,_skin100,color|'; if ([corner, surface, flat].map((l) => l.map((c) => c.name).sort().join()).join('|') !== F) return { no: 'other form' } }
  corner.sort((a, b) => (b.name === 'normal') - (a.name === 'normal') || (a.name < b.name ? -1 : 1)); surface.sort((a, b) => a.name < b.name ? -1 : 1); flat.sort((a, b) => a.name < b.name ? -1 : 1)   // (always the same order: the same kind of wall is then the same program, whatever order its file has)
  let sw = 0; for (const c of [...surface].sort((a, b) => b.n - a.n)) { let t = 0; while (surface.reduce((s, e) => s + (e.t === t ? e.n : 0), 0) + c.n > 4) t++; c.q = surface.reduce((s, e) => s + (e.t === t ? e.n : 0), 0); c.t = t; sw = Math.max(sw, t + 1) }
  const cw = corner.length * 4, X = different(cw), Y = different(Math.max(1, sw)), L = new Uint16Array(n * 2), across = Math.floor(WIDE / cw), over = Math.floor(WIDE / Math.max(1, sw)), a = new Uint32Array(n), s = new Uint32Array(n)
  const near = corner.map((c) => c.W), whole = Array.from({ length: sw }, (_, t) => { const A = new Uint32Array(V); for (const c of surface) if (c.t === t) { const W = c.W, by = c.q * 8; addBits(A, W, by, V) } return A })
  for (let r = 0; r < n; r += 4096) { yield; looksOf(r, Math.min(n, r + 4096), R, near, whole, X, Y, a, s) }
  yield; const top = Math.ceil(Y.n / over), rows = top + Math.ceil(X.n / across); if (top * over > 65536 || rows * across > 65536 || rows > 2048) return { no: 'too many different looks' }
  const T = new Uint32Array(rows * WIDE)
  rowsIn(T, Y, Math.max(1, sw), over, 0); rowsIn(T, X, cw, across, top)
  yield; let F = null; const fw = flat.reduce((z, c) => z + c.n, 0)
  if (fw) { F = new Float32Array(n * fw); let q0 = 0; for (const c of flat) { c.at = q0
    if (c.each) eachCorner(F, n, fw, q0, R, c.A, c.o, c.w); else if (c.middle) for (let q = 0; q < c.n; q++) middleRow(F, n, fw, q0 + q, c.A, q); else for (let q = 0; q < c.n; q++) firstCorner(F, n, fw, q0 + q, R, c.A, c.o + q, c.w)
    q0 += c.n; c.A = null } }
  yield; const id = surface.find((c) => c.name === '_building')?.W, first = id && new Uint8Array(n); if (id) firsts(n, first, id, R); for (const c of [...corner, ...surface]) c.W = null
  return { n, cuts: cut && cut.cuts, P, L, F, fw, ao: !!o, flat, corner, surface, cw, sw, T, rows, where: { a, s, top, across, over }, first, looks: X.n + Y.n }
}
// (when the table's place in its picture is known)
const place = ({ n, L, where: { a, s, top, across, over } }, row) => { for (let r = 0; r < n; r++) { L[r * 2] = a[r] + (row + top) * across; L[r * 2 + 1] = s[r] + row * over } }
// The packing is plain counting with lists of numbers: a worker does it (light-worker.js reads this same file), 2 of the 30 s behind the loading screen were this. ?veilold=1 = on the page
let away = Q.get('veilold') === '1' || typeof Worker !== 'function' || typeof document === 'undefined' ? false : null, awayNo = 0; const awayWait = new Map()
export function plain(g) {   // the lists of a geometry, for the way to the worker
  const A = {}; for (const k of Object.keys(g.attributes)) { const a = g.attributes[k], i = !!a.isInterleavedBufferAttribute; A[k] = { isInterleavedBufferAttribute: i, isInstancedBufferAttribute: !!a.isInstancedBufferAttribute, array: i ? null : a.array, data: i ? { array: a.data.array, stride: a.data.stride } : null, offset: a.offset || 0, itemSize: a.itemSize, normalized: !!a.normalized, count: a.count } }
  return { attributes: A, index: g.index ? { array: g.index.array } : null, groups: g.groups.map(() => 0), morphAttributes: Object.fromEntries(Object.keys(g.morphAttributes || {}).map((k) => [k, 0])), drawRange: { start: g.drawRange.start, count: g.drawRange.count } } }
function sent(g, unit, form) {
  if (away === null) { try { away = new Worker(new URL('./light-worker.js' + location.search, import.meta.url), { type: 'module' }) } catch (e) { away = false; return null }
    away.onmessage = ({ data: { id, p } }) => { const w = awayWait.get(id); awayWait.delete(id); w?.(p) }
    away.onerror = (e) => { console.warn('light.js worker', e.message); away = false; for (const w of awayWait.values()) w(null); awayWait.clear() } }
  return new Promise((ok) => { awayWait.set(++awayNo, ok); away.postMessage({ id: awayNo, g: plain(g), unit, form }) }) }

// The same names for the program: "position" is the corner's own place in the record, and so on.
const VEC = ['', 'float', 'vec2', 'vec3', 'vec4'], own = (a) => `(qK < 1.5 ? (qK < .5 ? ${a}0 : ${a}1) : (qK < 2.5 ? ${a}2 : ${a}3))`
export function program(p) {
  const top = ['attribute float qK;', 'attribute vec4 qP0, qP1, qP2, qP3;'], names = [`#define position ${own('qP')}.xyz`], drop = []
  if (p) { const read = (c, t) => c.as === 'part' ? t : c.as === 'sign' ? `((floor(${t} * 255. + .5) - 128.) / 127.)` : `floor(${t} * 255. + .5)`
    top.push('attribute vec2 qL;', 'uniform highp sampler2D qT;', `vec4 qCorner(int e) { int i = int(qL.x); return texelFetch(qT, ivec2((i % ${Math.floor(WIDE / p.cw)}) * ${p.cw} + e * 4 + int(qK), i / ${Math.floor(WIDE / p.cw)}), 0); }`)
    if (p.sw) top.push(`vec4 qSurface(int t) { int i = int(qL.y); return texelFetch(qT, ivec2((i % ${Math.floor(WIDE / p.sw)}) * ${p.sw} + t, i / ${Math.floor(WIDE / p.sw)}), 0); }`)
    p.corner.forEach((c, e) => { drop.push(c.name); names.push(`#define ${c.name} ${read(c, `qCorner(${e}).${'xyzw'.slice(0, c.n)}`)}`) })
    for (const c of p.surface) { drop.push(c.name); names.push(`#define ${c.name} ${read(c, `qSurface(${c.t}).${'xyzw'.slice(c.q, c.q + c.n)}`)}`) }
    if (p.surface.some((c) => c.name === '_skin100')) { const i = names.findIndex((x) => x.startsWith('#define _skin ')); names[i] = '#define _skin (' + names[i].slice(14) + ' + .01 * _skin100)' }
    if (p.ao) { drop.push('_ao'); top.push('vec2 qShade(float w) { float s = floor(w * 32767. + 32768.5), y = floor(s / 256.); return vec2(s - y * 256., y) / 255.; }'); names.push(`#define _ao qShade(${own('qP')}.w)`) }
    for (const c of p.flat) if (c.middle) { drop.push(c.name); top.push(`attribute vec4 q${c.name};`); names.push(`#define ${c.name} vec4(position - q${c.name}.xyz, q${c.name}.w)`) }
      else if (c.each) { drop.push(c.name); top.push(`attribute vec4 q${c.name}0, q${c.name}1;`); names.push(`#define ${c.name} (qK < 1.5 ? (qK < .5 ? q${c.name}0.xy : q${c.name}0.zw) : (qK < 2.5 ? q${c.name}1.xy : q${c.name}1.zw))`) } }
  const a = top.join('\n') + '\n', b = names.join('\n') + '\n'
  // (the names are given just before main(): a function above it may use the same word for something of its own)
  return { key: a + b, patch: (vs) => { for (const d of drop) vs = vs.replace(new RegExp('attribute\\s+\\w+\\s+' + d + '\\s*;', 'g'), ''); const i = vs.search(/void\s+main\s*\(/); if (i < 0) throw Error('light.js: no main'); return a + vs.slice(0, i) + b + (vs.includes('qAt(') ? 'vec4 qAt(int i) { return i < 1 ? qP0 : i < 2 ? qP1 : i < 3 ? qP2 : qP3; }\n' : '') + vs.slice(i) } }
}
function programHook(m, P, tex) { const prev = m.onBeforeCompile, key = m.customProgramCacheKey ? m.customProgramCacheKey.bind(m) : () => ''
  m.onBeforeCompile = (sh, r) => { prev?.call(m, sh, r); sh.vertexShader = P.patch(sh.vertexShader); if (tex) sh.uniforms.qT = { value: tex } }; m.customProgramCacheKey = () => key() + '|light' + P.key; m.needsUpdate = true }

// the order of the corners is the same for every record: one list for all buildings, as long as the largest needs
let order = new Uint32Array(0)
function corners(n) { if (order.length < n * 6) { const m = Math.max(n, 20000), I = new Uint32Array(m * 6); for (let r = 0, k = 0; r < m; r++) { const a = r * 4; I[k++] = a; I[k++] = a + 1; I[k++] = a + 2; I[k++] = a + 2; I[k++] = a + 1; I[k++] = a + 3 } order = I } return order.subarray(0, n * 6) }

let depth = null                                                         // the shadow map's program: the same, with the corners alone
function depthOf(THREE, o) { const f = o.customDepthMaterial; if (depth) return depth; depth = f ? f.clone() : new THREE.MeshDepthMaterial(); programHook(depth, program(null)); return depth }

export const bytesOf = (g) => { const seen = new Set(); let b = g.index?.array.byteLength || 0; for (const a of Object.values(g.attributes)) { const v = a.isInterleavedBufferAttribute ? a.data.array : a.array; if (!seen.has(v)) { seen.add(v); b += v.byteLength } } return b }

// (an error here must not cost the building: it then stays as it was)
const ONE = new URLSearchParams(globalThis.location?.search ?? '').get('oneform') !== '0' && new URLSearchParams(globalThis.location?.search ?? '').get('opus') === '1', packingOptions = o => {
  const unit = o.matrixWorld.getMaxScaleOnAxis(), n = o.material.name, form = !ONE ? '' : n === 'opaque' ? 'opaque' : /^glass/.test(n) ? 'glass' : ''; 
  return { unit, form }
}
const one = async (g, o, obj) => { const {unit,form} = packingOptions(o); let p = await tried(g, unit, form, obj); if (p.no && form) { stats.other = (stats.other || 0) + 1; p = await tried(g, unit, '', obj) } return p }
let turn = Promise.resolve()   // (one building at a time: the steps share some lists)
const bake = () => typeof document !== 'undefined' && globalThis.__bake?.on ? globalThis.__bake : null   // (opus/bake.js, ?bake=1: the lists themselves go to a worker and come back)
const tried = async (g, unit, form, obj) => { if (bake() && g.index && g.index.count) { const p = await bake().lend(obj, 'pack', { g: plain(g), unit, form }); if (p) return p }
  if (away !== false && g.index && g.index.count) { try { const p = await sent(g, unit, form); if (p) return p } catch (e) { stats.away = String(e) } } return here(g, unit, form) }
const here = (g, unit, form) => { const mine = turn.then(async () => { try { const G = packing(g, unit, form); for (;;) { const w = rest(); if (w) await w; const r = G.next(); if (r.done) return r.value } } catch (e) { return { no: 'error ' + e.message } } }); turn = mine; return mine }
// The same rule for the older tiles: they stay ordinary meshes in their own order; behind the full list stand shorter ones, each for "this far or farther",
// without the triangles that would colour less than TAU of a dot from there. The full list stays the mesh's list for everything else (drawRange).
//   g.fewer = { v: version of the index, box: where it stands, L: [{ k: dots for one metre, from, n }] near to far }
export const FEWER = [2.2, 1.1, .55, .28, .14, .07]
export async function fewer(THREE, obj, def) {   // (in small steps, opus/pace.js: 85 ms in one go for a large tile)
  if (!LIGHT || !(CUT.TAU > 0) || Q.get('fewer') === '0' || def.horizon) return
  const t0 = performance.now(); obj.updateMatrixWorld(true)
  const all = []; obj.traverse((o) => { all.push(o) })
  if (bake()) { const L = []; for (const o of all) { const j = shortJob(o); if (j && !L.some((x) => x.g === o.geometry)) L.push({ o, g: o.geometry, j }) } const R = L.length ? await bake().lend(obj, 'short', { list: L.map((x) => x.j) }) : []
    if (R) { L.forEach((x, i) => { if (R[i]) shortSet(THREE, x.o, R[i]) }); stats.fewerMs = (stats.fewerMs || 0) + performance.now() - t0; return } }
  for (const o of all) await shorter(THREE, o)
  stats.fewerMs = (stats.fewerMs || 0) + performance.now() - t0
}
const rest = () => (globalThis.__rest ? globalThis.__rest() : null)   // (opus/pace.js puts it there; this file imports nothing, tools and workers read it too)
const shortJob = (o) => { const g = o.geometry, ix = g?.index, p = g?.attributes?.position; if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || g.isInstancedBufferGeometry || !ix || !p || ix.count < 1200 || g.groups.length || g.fewer || Object.keys(g.morphAttributes || {}).length || g.drawRange.start || g.drawRange.count < ix.count) return null
    const c = column(p), S = c.v, whole = c.norm ? (S instanceof Int16Array ? 32767 : S instanceof Uint16Array ? 65535 : S instanceof Int8Array ? 127 : 0) : 1; return whole ? { S, w: c.w, o: c.o, I: ix.array, u: o.matrixWorld.getMaxScaleOnAxis() / whole } : null }
const shortSet = (THREE, o, { J, L, more }) => { const g = o.geometry, X = new THREE.BufferAttribute(J, 1); X.name = g.index.name; const m = g.index.count; g.setIndex(X); g.setDrawRange(0, m); if (!g.boundingBox) g.computeBoundingBox()
    g.fewer = { v: X.version, box: g.boundingBox.clone().applyMatrix4(o.matrixWorld), L }; stats.fewer = (stats.fewer || 0) + 1; stats.fewerBytes = (stats.fewerBytes || 0) + more * J.BYTES_PER_ELEMENT }
async function shorter(THREE, o) { const g = o.geometry, ix = g?.index, p = g?.attributes?.position; if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || g.isInstancedBufferGeometry || !ix || !p || ix.count < 1200 || g.groups.length || g.fewer || Object.keys(g.morphAttributes || {}).length || g.drawRange.start || g.drawRange.count < ix.count) return
    const c = column(p), S = c.v, w = c.w, o0 = c.o, I = ix.array, m = ix.count, whole = c.norm ? (S instanceof Int16Array ? 32767 : S instanceof Uint16Array ? 65535 : S instanceof Int8Array ? 127 : 0) : 1; if (!whole) return
    const u = o.matrixWorld.getMaxScaleOnAxis() / whole, N = FEWER.length, need = new Uint8Array(m / 3), count = new Uint32Array(N + 1), T = CUT.TAU
    for (let i = 0, t = 0; i + 2 < m; i += 3, t++) { if (t % 8192 === 0) { const w = rest(); if (w) await w }
      const a = o0 + I[i] * w, b = o0 + I[i + 1] * w, d = o0 + I[i + 2] * w, ax = (S[b] - S[a]) * u, ay = (S[b + 1] - S[a + 1]) * u, az = (S[b + 2] - S[a + 2]) * u, bx = (S[d] - S[a]) * u, by = (S[d + 1] - S[a + 1]) * u, bz = (S[d + 2] - S[a + 2]) * u, cx = bx - ax, cy = by - ay, cz = bz - az
      const x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, area = Math.sqrt(x * x + y * y + z * z), h = Math.sqrt(Math.max(ax * ax + ay * ay + az * az, bx * bx + by * by + bz * bz, cx * cx + cy * cy + cz * cz)), k = area > 0 ? Math.max(T * h / area, Math.sqrt(T / area)) : 1e9   // (area: of the whole four-sided surface this triangle is half of)
      let e = 0; while (e < N && k <= FEWER[e]) e++; need[t] = e; count[e]++ }                                                       // in the first e lists
    const L = []; let left = m / 3, last = m / 3, more = 0; for (let e = 0; e < N; e++) { left -= count[e]; if (left < last * .8) { L.push({ k: FEWER[e], e, from: 0, n: left * 3 }); last = left; more += left * 3 } }
    if (!L.length) return
    const J = new I.constructor(m + more); J.set(I.subarray(0, m)); let q = m; for (const l of L) { { const w = rest(); if (w) await w } l.from = q; for (let i = 0, t = 0; i + 2 < m; i += 3, t++) if (need[t] > l.e) { J[q] = I[i]; J[q + 1] = I[i + 1]; J[q + 2] = I[i + 2]; q += 3 } }
    const X = new THREE.BufferAttribute(J, 1); X.name = ix.name; g.setIndex(X); g.setDrawRange(0, m); if (!g.boundingBox) g.computeBoundingBox()
    g.fewer = { v: X.version, box: g.boundingBox.clone().applyMatrix4(o.matrixWorld), L }; stats.fewer = (stats.fewer || 0) + 1; stats.fewerBytes = (stats.fewerBytes || 0) + more * J.BYTES_PER_ELEMENT }
// which list does this picture need? k: dots for one metre at one metre (or everywhere, for the sun's map: flat)
export function which(F, k, flat, x, y, z) { let s = flat; if (!(s > 0)) { const i = F.box.min, a = F.box.max, dx = Math.max(i.x - x, 0, x - a.x), dy = Math.max(i.y - y, 0, y - a.y), dz = Math.max(i.z - z, 0, z - a.z); s = k / Math.max(.5, Math.sqrt(dx * dx + dy * dy + dz * dz)) }
  let r = null; for (const l of F.L) if (s <= l.k) r = l; else break; return r }
export async function light(THREE, obj, def) {
  globalThis.__partsDone?.(obj)   // (opus/parts.js; this file imports nothing)
  if (LIGHT && !def.shape) return fewer(THREE, obj, def)
  if (!LIGHT || !def.shape) return
  const t0 = performance.now(), list = []; obj.traverse((o) => { if (o.isMesh && !o.isInstancedMesh && !o.geometry.isInstancedBufferGeometry && o.material.name !== 'cap') list.push(o) })
  const users = new Map(); for (const o of list) users.set(o.material, (users.get(o.material) || 0) + 1)
  obj.updateMatrixWorld(true)
  // One trip to the worker per detailed model. Interleaved lists can
  // share a buffer, so transfer all the parts together, never concurrently.
  // (28 Dec) An answer is TAKEN OUT of this list, not only read: the clicks' function of each mesh (o.raycast below) keeps everything that a function in here has in its hands for as long as the building stands,
  // so all lists the worker had answered stayed in the page, sent or not: 970 of 1780 MB after four places.
  const packed = new Map(), taken = (o) => { const p = packed.get(o); packed.delete(o); return p }
  if (bake() && Q.get('packtogether') !== '0') {
    const meshes = list.filter(o => !Array.isArray(o.material) && users.get(o.material) === 1 && o.geometry.index?.count)
    if (meshes.length > 1) {
      const batch = meshes.map(o => ({g:plain(o.geometry), ...packingOptions(o)}))
      const reply = await bake().lend(obj,'pack',{batch})
      if (reply?.items?.length === meshes.length) {
        meshes.forEach((o,i) => packed.set(o,reply.items[i]))
        stats.other = (stats.other || 0) + reply.other
        stats.grouped = (stats.grouped || 0) + meshes.length
        stats.groups = (stats.groups || 0) + 1
      }
    }
  }
  for (const o of list) { const g = o.geometry, was = bytesOf(g); stats.before += was; stats.meshes++
    const p = Array.isArray(o.material) || users.get(o.material) > 1 ? { no: 'shared material' } : taken(o) || await one(g, o, obj); { const w = rest(); if (w) await w }
    if (p.no) { stats.kept.push(def.id + ' ' + o.name + ': ' + p.no); stats.after += was; continue }
    const G = new THREE.InstancedBufferGeometry(), n = p.n, set = (B, name, size, at, norm) => G.setAttribute(name, new THREE.InterleavedBufferAttribute(B, size, at, norm)), many = (A, w) => new THREE.InstancedInterleavedBuffer(A, w), table = room(THREE, p.T, p.rows); place(p, table.row)
    G.setIndex(new THREE.BufferAttribute(new Uint16Array([0, 1, 2, 2, 1, 3]), 1)); G.setAttribute('qK', new THREE.BufferAttribute(new Float32Array([0, 1, 2, 3]), 1))
    const bp = many(p.P, 16), bf = p.F && many(p.F, p.fw); for (let k = 0; k < 4; k++) set(bp, 'qP' + k, 4, k * 4, true)
    G.setAttribute('qL', new THREE.InstancedBufferAttribute(p.L, 2))
    for (const c of p.flat) if (c.each) for (let k = 0; k < 2; k++) set(bf, 'q' + c.name + k, 4, c.at + k * 4, false); else set(bf, c.middle ? 'q' + c.name : c.name, c.n, c.at, false)
    if (Object.keys(G.attributes).length > 16) { table.free(); stats.kept.push(def.id + ' ' + o.name + ': too many lists'); stats.after += was; continue }
    G.setAttribute('normal', G.attributes.qP0)                           // (three.js shades flat where no attribute has that name; it is not sent twice, and the program reads the corner's own)
    G.table = true; G.cuts = p.cuts; G.addEventListener('dispose', table.free)
    G.instanceCount = n; if (!g.boundingSphere) g.computeBoundingSphere(); if (!g.boundingBox) g.computeBoundingBox(); G.boundingSphere = g.boundingSphere; G.boundingBox = g.boundingBox; G.name = g.name; G.userData = g.userData
    // What clicks, the camera's walls and covers.js read: the same corners as an ordinary mesh that is never drawn (it shares the numbers above).
    const cpu = new THREE.BufferGeometry()
    cpu.setAttribute('position', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(p.P, 4), 3, 0, true)); cpu.setIndex(new THREE.BufferAttribute(corners(n), 1)); cpu.boundingSphere = g.boundingSphere; cpu.boundingBox = g.boundingBox
    if (p.first) { const first = p.first; cpu.attributes._building = { getX: (i) => first[i >> 2], count: n * 4, itemSize: 1 } }   // (only this list: `p` would keep all the others)
    const twin = new THREE.Mesh(cpu, o.material); twin.name = o.name + ' corners'; twin.visible = false; twin.castShadow = false; twin.raycast = () => {}
    o.raycast = (ray, hits) => { twin.matrixWorld.copy(o.matrixWorld); const from = hits.length; THREE.Mesh.prototype.raycast.call(twin, ray, hits); for (let i = from; i < hits.length; i++) hits[i].object = o }
    programHook(o.material, program(p), table.tex); o.customDepthMaterial = depthOf(THREE, o); g.dispose(); o.geometry = G; o.add(twin)
    stats.records += n; stats.after += bytesOf(G) }
  stats.ms += performance.now() - t0
}
