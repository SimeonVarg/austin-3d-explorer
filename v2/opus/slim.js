// The lists of corners of the city's blocks, without what says nothing (Claude Opus 5.6, 28 Dec). Only with ?opus=1; ?slim=0 = as before; ?slim=a,b,.. = only these parts. No text of a card program changes, and each corner gets the same numbers bit for bit.
//  own    _building (which house does this corner belong to?): no card program reads it, only the page. It is not sent any more, and the page keeps it as whole numbers of 1 or 2 bytes, not 4.
//  join   residence (1 byte a corner, then 3 empty ones) goes into an empty byte of _ao (2 bytes, then 2 empty ones): same kind of number, same step of 4 bytes.
//  one    every piece of a kind has all lists of its kind (onetile.js), and in about half of them all corners hold one same value (no roof, no wall pattern). Such a list is one entry, read once for a drawing (divisor 1).
//  tight  lists of 1 or 2 bytes a corner that were filled up to 4: without the empty bytes.
//  four   places, normals and colours are 3 numbers and an empty one. Read as 3 parts, Chrome on Windows makes a second list of 4 from each; read as 4 it does not (three.module.js, setupVertexAttributes). On the card nothing changes, the computer's own memory gets it back.
// join, one, tight and four only on Windows (Direct3D 11): Metal (Mac) wants steps and beginnings of 4 bytes, and it builds a card program again for another step or divisor, which would stop a flight.
// tiles.js calls it when a block is ready and nothing of it was sent yet.
import * as THREE from 'three'
import { rest } from './pace.js'
const q = new URLSearchParams(globalThis.location?.search ?? ''), W = q.get('slim'), ON = q.get('opus') === '1' && W !== '0', WIN = /Windows/.test(globalThis.navigator?.userAgent ?? ''), part = (n) => ON && (W === null || W.split(',').includes(n))
globalThis.__four = WIN && part('four')
const OWN = part('own'), JOIN = WIN && part('join'), ONE = WIN && part('one'), TIGHT = WIN && part('tight')
export const slimmed = { on: ON, win: WIN, own: [0, 0], join: [0, 0], one: [0, 0], tight: [0, 0], ms: 0, most: 0, left: {} }; globalThis.__slim = slimmed   // [lists, MB not sent]
const no = (why) => { slimmed.left[why] = (slimmed.left[why] || 0) + 1 }, less = (k, bytes) => { slimmed[k][0]++; slimmed[k][1] += bytes / 1e6 }, full = new WeakSet(), made = new WeakMap()
function own(A) {
  const a = A._building; if (a === undefined || !Object.prototype.propertyIsEnumerable.call(A, '_building')) return
  const f = a.isInterleavedBufferAttribute === true ? null : a.array; if (f) less('own', f.byteLength)
  if (f instanceof Float32Array) { let top = 0, whole = true; for (let i = 0; i < f.length; i++) { const v = f[i]; if (v !== (v & 65535)) { whole = false; break } if (v > top) top = v } if (whole) a.array = top < 256 ? new Uint8Array(f) : new Uint16Array(f); else no('no whole numbers') }
  Object.defineProperty(A, '_building', { value: a, enumerable: false, configurable: true, writable: true })   // (three.js and speed.js send what the loop over the names gives; getAttribute finds it as before)
}
function join(g) {
  const o = g.attributes._ao, r = g.attributes.residence; if (r === undefined || o === undefined || r.isInterleavedBufferAttribute !== true) return
  if (o.isInterleavedBufferAttribute !== true || o.data === r.data || o.data.stride !== 4 || r.data.stride !== 4 || o.itemSize !== 2 || r.itemSize !== 1 || o.offset !== 0 || r.count !== o.count || o.data.isInstancedInterleavedBuffer === true || full.has(o.data)) return no('another form')
  const T = o.data.array, S = r.data.array; if (!(T instanceof Uint8Array) || !(S instanceof Uint8Array)) return no('other numbers')
  const n = o.count * 4; for (let i = 2; i < n; i += 4) if (T[i] !== 0) return no('not empty')   // (somebody else's numbers lie there)
  for (let i = 0, k = r.offset; i < n; i += 4, k += 4) T[i + 2] = S[k]
  full.add(o.data); g.setAttribute('residence', new THREE.InterleavedBufferAttribute(o.data, 1, 2, r.normalized)); less('join', S.byteLength)
}
// the lists that say how a wall, a roof or a window is made. Nobody reads or writes them after this
const SAY = ['wA', 'wB', 'wC', 'wD', 'wG', 'aRf', 'aRe', 'twA', 'twW', 'twC', 'v2paneS'], GAPS = ['_ao', 'mF', 'v2clay']
function one(g, k) {
  const a = g.attributes[k]; if (a === undefined || a.isInterleavedBufferAttribute === true || a.isInstancedBufferAttribute === true || a.count < 2) return
  const A = a.array, w = a.itemSize, by = w * A.BYTES_PER_ELEMENT; if ((by & 3) !== 0 || (A.byteOffset & 3) !== 0) return
  const B = new Uint32Array(A.buffer, A.byteOffset, A.byteLength >> 2), v = by >> 2; for (let i = v; i < B.length; i++) if (B[i] !== B[i - v]) return   // (four bytes at once, and bit for bit; most lists that do say something end this loop after some corners)
  const b = new THREE.InstancedBufferAttribute(A.slice(0, w), w, a.normalized, 1); g.setAttribute(k, b); less('one', A.byteLength - b.array.byteLength)
}
function tight(g, k) {
  const a = g.attributes[k]; if (a === undefined || a.isInterleavedBufferAttribute !== true) return
  const D = a.data, w = a.itemSize, s = D.stride, S = D.array, by = S.BYTES_PER_ELEMENT; if (w * by > 2 || w >= s || full.has(D) || D.isInstancedInterleavedBuffer === true) return
  for (const n in g.attributes) if (g.attributes[n] !== a && g.attributes[n].data === D) return no('shared')
  let b = made.get(D); if (b === undefined || b.from !== a.offset || b.itemSize !== w || b.normalized !== a.normalized) { const n = a.count, T = new S.constructor(n * w); for (let i = 0, j = 0, p = a.offset; i < n; i++, p += s) for (let c = 0; c < w; c++) T[j++] = S[p + c]
    made.set(D, b = new THREE.BufferAttribute(T, w, a.normalized)); b.from = a.offset; less('tight', S.byteLength - T.byteLength) } g.setAttribute(k, b)
}
// piece by piece, with room for a picture between two lists (pace.js): blocks also arrive while the camera flies, and a large one needs up to 40 ms in all
export async function slim(obj) { if (!ON) return; const seen = new Set(), G = []
  obj.traverse((o) => { const g = o.isMesh === true && o.isInstancedMesh !== true && o.geometry; if (!g || !g.attributes || seen.has(g) || g.isInstancedBufferGeometry === true) return; seen.add(g); G.push(g) })
  const go = async (f, g, k) => { const w = rest(); if (w) await w; const t = performance.now(); f(g, k); const d = performance.now() - t; slimmed.ms += d; slimmed.most = Math.max(slimmed.most, d) }
  for (const g of G) { if (OWN) await go(own, g.attributes); if (JOIN && g.attributes.residence !== undefined) await go(join, g); if (ONE) for (const k of SAY) if (g.attributes[k] !== undefined) await go(one, g, k); if (TIGHT) for (const k of GAPS) if (g.attributes[k] !== undefined) await go(tight, g, k) } }
