// The first thing that a ray meets (Claude Opus 5.6, 24 Dec). Only with ?opus=1; ?keep=clicks (or keep=all) = as before.
// A click asked every triangle of every block on the ray, also far behind the house in front. For that the points, the normals and the picture places of all these blocks were
// read back from the card, one after the other, and stayed in the page: the page stood still for one to two seconds at each click. Here:
//  1. the blocks are asked from near to far, and as soon as something is hit nearer than the next block begins, no other block can change the answer;
//  2. in a block one quick pass over the corners leaves only the triangles that lie around the ray, and only these are asked, by three.js's own test: the same point to the last digit;
//  3. only the points and the order of the corners are read back, and nothing of it stays;
//  4. a press of the mouse button (rayHitSoon) does not wait for the card: the card lays the lists ready, the page goes on drawing, and the answer comes some pictures later, worked out in small pieces.
import * as THREE from 'three'
const q = new URLSearchParams(globalThis.location?.search ?? ''), ON = q.get('opus') === '1' && !/(^|,)(clicks|all)(,|$)/.test(q.get('keep') || ''), PIECE = 7   // ms of work before the page may draw again
const M = new THREE.Matrix4(), R = new THREE.Ray(), S = new THREE.Sphere(), P = new THREE.Vector3(), MISS = -1, slow = THREE.Mesh.prototype.raycast
const T = new THREE.Mesh(new THREE.BufferGeometry(), undefined), one = T.geometry; let side = new Uint8Array(1 << 16)
const lean = () => globalThis.__lean, clone = (c) => { const n = new THREE.Raycaster(); n.ray.copy(c.ray); n.near = c.near; n.far = c.far; n.camera = c.camera; n.layers.mask = c.layers.mask; return n }
// what is asked for this thing: itself, or (light.js: a building of records) its twin with ordinary corners, that is never drawn; null = it has a way of its own
const bodyOf = (o) => { if (o.raycast === slow) return o; for (const c of o.children) if (c.isMesh === true && c.visible === false && c.name === o.name + ' corners' && c.geometry.attributes.position) return c; return null }
// how far away the ray enters the room of this thing (the same ball and box that three.js uses to leave a thing out)
function enters(ray, o, g) {
  const b = g.boundingBox, s = g.boundingSphere; let d = 0
  if (s) { S.copy(s).applyMatrix4(o.matrixWorld); if (!S.containsPoint(ray.origin)) { if (ray.intersectSphere(S, P) === null) return MISS; d = P.distanceTo(ray.origin) } }
  if (b) { R.copy(ray).applyMatrix4(M.copy(o.matrixWorld).invert()); if (!b.containsPoint(R.origin)) { if (R.intersectBox(b, P) === null) return MISS; d = Math.max(d, P.applyMatrix4(o.matrixWorld).distanceTo(ray.origin)) } }
  return d
}
const PART = new Map([[Int16Array, 32767], [Int8Array, 127], [Uint16Array, 65535], [Uint8Array, 255], [Float32Array, 0]])
const plain = (o, b) => { const g = b.geometry, A = g.attributes.position; return A !== undefined && !Array.isArray(o.material) && o.material !== undefined && o.isSkinnedMesh !== true && o.isBatchedMesh !== true && g.morphAttributes.position === undefined && A.isFloat16BufferAttribute !== true }
const source = (A) => (A.isInterleavedBufferAttribute === true ? A.data : A)
// the triangles of one thing: L = its points, X = the order of its corners (or null). Mesh.raycast of three.js with the quick pass before it
function ask(o, b, L, X, caster, hits) {
  const g = b.geometry, A = g.attributes.position, inter = A.isInterleavedBufferAttribute === true, step = inter ? A.data.stride : A.itemSize, at = A.offset || 0, part = PART.get(L.constructor); if (part === undefined) return slow.call(b, caster, hits)
  R.copy(caster.ray).applyMatrix4(M.copy(o.matrixWorld).invert())
  // each corner: on which side of the ray does it lie, seen along the ray (left 1, right 2, below 4, above 8)? A triangle whose three corners lie on one same side cannot be hit
  const f = A.normalized === true && part !== 0 ? 1 / part : 1, D = R.direction.toArray(), O = R.origin.toArray(), dx = Math.abs(D[0]), dy = Math.abs(D[1]), dz = Math.abs(D[2]), k = dx >= dy && dx >= dz ? 0 : dy >= dz ? 1 : 2, i = k === 0 ? 1 : 0, j = k === 2 ? 1 : 2
  const si = D[i] / D[k], sj = D[j] / D[k], oi = O[i] - si * O[k], oj = O[j] - sj * O[k], n = A.count
  const E = (Math.abs(O[0]) + Math.abs(O[1]) + Math.abs(O[2]) + 1) * 1e-7 + (f !== 1 ? f * 1.01 * (1 + Math.abs(si) + Math.abs(sj)) : 0); if (side.length < n) side = new Uint8Array(Math.ceil(n * 1.3))   // (a little wider than nothing: this pass may only leave out what is surely beside the ray; the smallest whole number counts as -1 in three.js)
  const c = side; for (let v = 0, p = at; v < n; v++, p += step) { const z = L[p + k] * f, x = L[p + i] * f - si * z - oi, y = L[p + j] * f - sj * z - oj; c[v] = (x < -E ? 1 : 0) | (x > E ? 2 : 0) | (y < -E ? 4 : 0) | (y > E ? 8 : 0) }
  const r = g.drawRange, end = Math.min(X === null ? n : X.length, r.start + r.count), from = hits.length
  one.attributes.position = inter ? new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(L, step), A.itemSize, at, A.normalized) : new THREE.BufferAttribute(L, A.itemSize, A.normalized)
  one.index = X === null ? null : new THREE.BufferAttribute(X, 1); T.material = o.material; T.matrixWorld = o.matrixWorld
  for (let t = Math.max(0, r.start); t < end; t += 3) { if ((X === null ? c[t] & c[t + 1] & c[t + 2] : c[X[t]] & c[X[t + 1]] & c[X[t + 2]]) !== 0) continue; one.drawRange.start = t; one.drawRange.count = 3; T._computeIntersections(caster, hits, R) }
  for (let h = from; h < hits.length; h++) hits[h].object = o
  one.index = null; delete one.attributes.position; T.material = undefined
}
// everything on the ray, from near to far; what has a way of its own is asked at once
function gather(caster, roots) {
  const todo = [], hits = []
  const walk = (o) => { let on = true
    if (o.layers.test(caster.layers) && o.isInstancedMesh !== true) { const from = hits.length, b = o.isMesh === true ? bodyOf(o) : null
      if (b !== null) { if (o.visible) { const g = b.geometry, d = o.isSkinnedMesh === true || o.isBatchedMesh === true ? 0 : enters(caster.ray, o, g); if (d !== MISS) todo.push({ o, b, d }) } }
      else { if (o.raycast(caster, hits) === false) on = false; if (!o.visible) hits.length = from } }
    if (on) for (const c of o.children) walk(c) }
  for (const r of roots) walk(r); todo.sort((a, b) => a.d - b.d); return { todo, hits }
}
const nearest = (hits, best) => { for (const h of hits) if (best === null || h.distance < best.distance) best = h; hits.length = 0; return best }
const now = (e, caster, hits) => (plain(e.o, e.b) ? ask(e.o, e.b, source(e.b.geometry.attributes.position).array, e.b.geometry.index === null ? null : e.b.geometry.index.array, caster, hits) : (() => { const from = hits.length; e.b.matrixWorld.copy(e.o.matrixWorld); slow.call(e.b, caster, hits); for (let h = from; h < hits.length; h++) hits[h].object = e.o })())
const looked = (x) => { if (globalThis.__clicktest) globalThis.__clicktest(x) }
function firstHit(caster, roots) {
  let best = null, asked = 0, of = 0
  const look = () => { const { todo, hits } = gather(caster, roots); best = nearest(hits, best); of = todo.length; for (const e of todo) { if (best !== null && e.d > best.distance + .01) break; asked++; now(e, caster, hits); best = nearest(hits, best) } }
  const L = lean(); if (L && L.look) L.look(look); else look()
  looked({ caster, roots, best, asked, of }); return best
}
// what labels.js asks: [the nearest hit], or all hits as before
export function rayHits(caster, roots) { if (!ON) return caster.intersectObjects(roots, true).filter((h) => h.object.visible && !h.object.isInstancedMesh); const h = firstHit(caster, roots); return h === null ? [] : [h] }
// The same answer without a stop of the page: -> the nearest hit or null, some pictures later. still() = false: nobody waits for it any more, the rest is left out
const breath = () => new Promise((r) => setTimeout(r)), some = (A) => { for (let i = 0; i < A.length; i++) if (A[i] !== 0) return true; return false }   // (only zeros = the card gave nothing)
export async function rayHitSoon(from, roots, still = () => true) {
  const caster = clone(from), L = lean(); let t = performance.now(), best = null, asked = 0, longest = 0, waits = 0, left = false; const t0 = t, piece = () => { longest = Math.max(longest, performance.now() - t) }
  const { todo, hits } = gather(caster, roots); best = nearest(hits, best); const far = (e) => best !== null && e.d > best.distance + .01
  for (let i = 0, many = 4; i < todo.length && !left && !far(todo[i]); many *= 2) {
    const few = []; while (i < todo.length && few.length < many && !far(todo[i])) few.push(todo[i++])
    for (const e of few) { e.P = undefined; if (!L || !L.soon || !plain(e.o, e.b)) continue; const g = e.b.geometry; e.P = L.soon(source(g.attributes.position), false); e.X = g.index === null ? null : L.soon(g.index, true) }
    for (const e of few) { if (far(e)) break; if (!still()) { left = true; break } asked++
      let p = e.P, x = e.X; if (p instanceof Promise || x instanceof Promise) { piece(); waits++; p = await p; x = await x; t = performance.now(); if (!still()) { left = true; break } }
      if (p === undefined || x === undefined || e.P instanceof Promise && !some(p) || e.X instanceof Promise && !some(x)) { const f = () => now(e, caster, hits); if (L && L.look) L.look(f); else f() } else ask(e.o, e.b, p, x, caster, hits)
      best = nearest(hits, best); e.P = e.X = undefined
      if (performance.now() - t > PIECE) { piece(); await breath(); t = performance.now() } } }
  piece(); looked({ caster, roots, best, asked, of: todo.length, longest, waits, left, ms: performance.now() - t0 }); return left ? null : best
}
rayHitSoon.on = ON
