// Draw only what the picture can show (Claude Opus 5.6, 31 Dec 2026). ?clip=0 = as before.
// A square of the light city is one piece of 250 m, a layer like the bridges is one piece for the whole town: the graphics chip worked out every corner of it, also of all the houses beside
// and behind the camera (campus view on a phone: 2.6 million triangles, 2 in 100 of them on the screen). Here the triangles of a piece are sorted once into small heaps (place, height, side
// they look to); before each picture the heaps outside it, and the walls that look away, are left out. The picture is the same to the last dot: nothing that shows is taken away.
const Q = new URLSearchParams(location.search), OFF = Q.get('clip') === '0', TURN = Q.get('clipturn') !== '0'; let ext, info, gl0 = null
export const clipStats = { pieces: 0, heaps: 0, all: 0, drawn: 0, sortMs: 0 }; globalThis.__clip = clipStats
const T0 = 17.5 * Math.PI / 180, morton = (x, y) => { let r = 0; for (let b = 0; b < 5; b++) r |= (x >> b & 1) << 2 * b | (y >> b & 1) << 2 * b + 1; return r }
// planes of a camera, worked out once per picture
const E = new Float64Array(16), eye = [0, 0, 0]; let persp = false
function look(cam) { const p = cam.projectionMatrix.elements, v = cam.matrixWorldInverse.elements, w = cam.matrixWorld.elements; for (const r of [0, 1, 3]) for (let c = 0; c < 4; c++) E[c * 4 + r] = p[r] * v[c * 4] + p[4 + r] * v[c * 4 + 1] + p[8 + r] * v[c * 4 + 2] + p[12 + r] * v[c * 4 + 3]; eye[0] = w[12]; eye[1] = w[13]; eye[2] = w[14]; persp = p[15] === 0 }
const PL = new Float64Array(16)
function planes() { for (let k = 0; k < 4; k++) { const r = k >> 1, s = k & 1 ? -1 : 1; for (let c = 0; c < 4; c++) PL[k * 4 + c] = E[c * 4 + 3] + s * E[c * 4 + r] } }

const chip = (r) => { if (gl0 !== r.getContext()) { gl0 = r.getContext(); ext = gl0.getExtension('WEBGL_multi_draw') } info = r.info }
export function clip(mesh, { cell = 34, most = 400, turn = mesh.material.side === 0, grow = .6, box = null } = {}) {
  if (OFF || mesh.isInstancedMesh || mesh.isBatchedMesh || Array.isArray(mesh.material)) return mesh
  const g = mesh.geometry, P = g.attributes.position, ix = g.index?.array, src = P?.data || P, A = src?.array; if (!ix || !A || g.isInstancedBufferGeometry || g.groups.length > 1 || ix.length < most * 9) return mesh; const t0 = performance.now()

  mesh.updateWorldMatrix(true, false); const st = P.data ? src.stride : P.itemSize, of = P.offset || 0, div = P.normalized ? (A instanceof Uint16Array ? 65535 : A instanceof Int16Array ? 32767 : A instanceof Uint8Array ? 255 : A instanceof Int8Array ? 127 : 1) : 1
  const m = mesh.matrixWorld.elements, nv = P.count, W = new Float32Array(nv * 3), nt = ix.length / 3 | 0; let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9
  for (let i = 0, a = of, o = 0; i < nv; i++, a += st, o += 3) { const x = A[a] / div, y = A[a + 1] / div, z = A[a + 2] / div, X = W[o] = m[0] * x + m[4] * y + m[8] * z + m[12]; W[o + 1] = m[1] * x + m[5] * y + m[9] * z + m[13]; const Z = W[o + 2] = m[2] * x + m[6] * y + m[10] * z + m[14]; if (X < x0) x0 = X; if (X > x1) x1 = X; if (Z < z0) z0 = Z; if (Z > z1) z1 = Z }
  const span = Math.max(x1 - x0, z1 - z0, 1), n = Math.max(1, Math.min(32, Math.ceil(span / cell), Math.ceil(Math.sqrt(nt / most)))), c = span / n * 1.0001, sides = turn ? 7 : 1, K = 1024 * 4 * sides, key = new Uint16Array(nt), many = new Uint32Array(K + 1)
  if (K > 65535) throw Error('clip'); const code = new Uint16Array(n * n); for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) code[a * n + b] = morton(a, b)
  const flip = mesh.matrixWorld.determinant() < 0 ? -1 : 1, N = turn ? new Float32Array(nt * 3) : null
  for (let t = 0; t < nt; t++) { const a = ix[t * 3] * 3, b = ix[t * 3 + 1] * 3, d = ix[t * 3 + 2] * 3, x = (W[a] + W[b] + W[d]) / 3, y = (W[a + 1] + W[b + 1] + W[d + 1]) / 3, z = (W[a + 2] + W[b + 2] + W[d + 2]) / 3; let s = 0
    if (turn) { const ux = W[b] - W[a], uy = W[b + 1] - W[a + 1], uz = W[b + 2] - W[a + 2], vx = W[d] - W[a], vy = W[d + 1] - W[a + 1], vz = W[d + 2] - W[a + 2]; let nx = (uy * vz - uz * vy) * flip, ny = (uz * vx - ux * vz) * flip, nz = (ux * vy - uy * vx) * flip; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l; N[t * 3] = nx; N[t * 3 + 1] = ny; N[t * 3 + 2] = nz
      if (ny > .985) s = 5; else if (ny < -.985) s = 6; else if (Math.abs(ny) < .17) { const f = (Math.atan2(nz, nx) - T0) / (Math.PI / 2), r = Math.round(f); if (Math.abs(f - r) < .11) s = 1 + (r + 8) % 4 } }
    const k = (code[Math.min(n - 1, (x - x0) / c | 0) * n + Math.min(n - 1, (z - z0) / c | 0)] * 4 + (y < 9 ? 0 : y < 30 ? 1 : y < 75 ? 2 : 3)) * sides + s; key[t] = k; many[k + 1]++ }
  let H = 0; for (let k = 0; k < K; k++) if (many[k + 1]) H++; const start = new Uint32Array(H), count = new Uint32Array(H), B = new Float32Array(H * 6), C = turn ? new Float32Array(H * 4) : null, id = new Uint16Array(K)
  for (let k = 0, h = 0, s = 0; k < K; k++) { const q = many[k + 1]; many[k] = s; if (q) { start[h] = s * 3; count[h] = q * 3; id[k] = h; B.set([1e9, 1e9, 1e9, -1e9, -1e9, -1e9], h * 6); h++ } s += q }
  const out = new ix.constructor(ix.length); if (turn) for (let t = 0; t < nt; t++) { const h = id[key[t]] * 4; C[h] += N[t * 3]; C[h + 1] += N[t * 3 + 1]; C[h + 2] += N[t * 3 + 2] }
  if (turn) for (let h = 0; h < H; h++) { const l = Math.hypot(C[h * 4], C[h * 4 + 1], C[h * 4 + 2]) || 1; C[h * 4] /= l; C[h * 4 + 1] /= l; C[h * 4 + 2] /= l; C[h * 4 + 3] = 1 }
  for (let t = 0; t < nt; t++) { const k = key[t], h = id[k], b = h * 6, w = many[k]++ * 3; for (let q = 0; q < 3; q++) { const v = ix[t * 3 + q], o = v * 3; out[w + q] = v; for (let e = 0; e < 3; e++) { const p = W[o + e]; if (p < B[b + e]) B[b + e] = p; if (p > B[b + 3 + e]) B[b + 3 + e] = p } }
    if (turn) { const o = h * 4, d = C[o] * N[t * 3] + C[o + 1] * N[t * 3 + 1] + C[o + 2] * N[t * 3 + 2]; if (d < C[o + 3]) C[o + 3] = d } }
  for (let h = 0; h < H; h++) { for (let e = 0; e < 3; e++) { B[h * 6 + e] -= grow; B[h * 6 + 3 + e] += grow } if (turn) { const d = C[h * 4 + 3]; C[h * 4 + 3] = d < .3 ? 9 : Math.sqrt(Math.max(0, 1 - d * d)) / d + .01 } }   // (how far the walls of a heap turn from its middle, as a tangent; 9 = they look everywhere)
  ix.set(out); const bytes = ix.BYTES_PER_ELEMENT, type = bytes === 4 ? 5125 : 5123, dr = g.drawRange, full = ix.length, S = new Int32Array(H), L = new Int32Array(H); let runs = 0
  const pick = (cam, away) => { look(cam); planes(); let r = -1, end = -1, sum = 0
    for (let h = 0; h < H; h++) { const b = h * 6; let ok = true; for (let k = 0; k < 16 && ok; k += 4) { const a = PL[k], bb = PL[k + 1], cc = PL[k + 2]; ok = a * B[a > 0 ? b + 3 : b] + bb * B[bb > 0 ? b + 4 : b + 1] + cc * B[cc > 0 ? b + 5 : b + 2] + PL[k + 3] >= 0 }
      if (ok && away && C[h * 4 + 3] < 5) { const o = h * 4, a = C[o], bb = C[o + 1], cc = C[o + 2], near = a * (eye[0] - B[a > 0 ? b : b + 3]) + bb * (eye[1] - B[bb > 0 ? b + 1 : b + 4]) + cc * (eye[2] - B[cc > 0 ? b + 2 : b + 5]), dx = Math.max(eye[0] - B[b], B[b + 3] - eye[0]), dy = Math.max(eye[1] - B[b + 1], B[b + 4] - eye[1]), dz = Math.max(eye[2] - B[b + 2], B[b + 5] - eye[2]); if (near + C[o + 3] * Math.sqrt(dx * dx + dy * dy + dz * dz) < 0) ok = false }
      if (ok) { if (r >= 0 && start[h] - end < 700) L[r] = start[h] + count[h] - S[r]; else { r++; S[r] = start[h]; L[r] = count[h] } end = start[h] + count[h] } }   // (a small gap is drawn too: one order less for the chip)
    sum = 0; for (let q = 0; q <= r; q++) sum += L[q]; runs = r + 1; clipStats.all += full / 3; clipStats.drawn += sum / 3; dr.start = runs ? S[0] : 0; dr.count = runs ? L[0] : 0 }
  const rest = () => { if (runs > 1) { let sum = 0; for (let r = 1; r < runs; r++) { sum += L[r]; S[r] *= bytes } if (ext) ext.multiDrawElementsWEBGL(4, L, 1, type, S, 1, runs - 1); else for (let r = 1; r < runs; r++) gl0.drawElements(4, L[r], type, S[r]); info.update(sum, 4, 1) } dr.start = 0; dr.count = full; runs = 0 }
  const b0 = mesh.onBeforeRender, a0 = mesh.onAfterRender; mesh.onBeforeRender = function (r, s, cam, ...o) { b0.call(this, r, s, cam, ...o); chip(r); pick(cam, turn && TURN && cam.projectionMatrix.elements[15] === 0) }; mesh.onAfterRender = function (...o) { rest(); a0.apply(this, o) }
  mesh.onBeforeShadow = (r, o, cam, scam) => { chip(r); pick(scam, false) }; mesh.onAfterShadow = rest
  clipStats.pieces++; clipStats.heaps += H; clipStats.sortMs += performance.now() - t0; return mesh
}

// Many copies of one small thing (5,447 sign posts) that fade out at `reach` metres from the camera: only the near ones are sent. Chosen again when the camera has gone 4 m.
const sets = []; let hooked = null
export function clipCopies(im, scene, reach) {
  if (OFF || !im.isInstancedMesh || im.count < 64) return im; im.updateWorldMatrix(true, false)
  const all = im.instanceMatrix.array.slice(), n = im.count, m = im.matrixWorld.elements; sets.push({ im, all, n, reach: reach + 6, dx: m[12], dz: m[14], x: 1e9, y: 0, z: 0 }); clipStats.copies = (clipStats.copies || 0) + n
  if (hooked !== scene) { hooked = scene; const was = scene.onBeforeRender; scene.onBeforeRender = function (r, s, cam, ...o) { was?.call(this, r, s, cam, ...o); const e = cam.matrixWorld.elements
    for (const q of sets) { if (Math.abs(e[12] - q.x) + Math.abs(e[13] - q.y) + Math.abs(e[14] - q.z) < 4) continue; q.x = e[12]; q.y = e[13]; q.z = e[14]; const A = q.im.instanceMatrix.array, R = q.reach * q.reach, px = q.x - q.dx, pz = q.z - q.dz; let k = 0
      if (q.y < q.reach + 60) for (let i = 0; i < q.n; i++) { const dx = q.all[i * 16 + 12] - px, dz = q.all[i * 16 + 14] - pz; if (dx * dx + dz * dz < R) { A.set(q.all.subarray(i * 16, i * 16 + 16), k * 16); k++ } }
      q.im.count = k; if (k) { const a = q.im.instanceMatrix; a.clearUpdateRanges(); a.addUpdateRange(0, k * 16); a.needsUpdate = true } } } }
  return im
}
