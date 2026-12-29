// Real shapes (?opus=1): buildings made from photos by lanes/shapes/tools/build.mjs take the place of their survey copies.
// Each one is its own small tile (opus/shapes/<slug>.glb), so it streams, casts shadows, is walked into, picked and disposed of like any other.
// ?shapes=0 = the survey copies again.
import {dressShape, roofSheets} from './shapes-dress.js'
import {tilePools} from './pool-water.js'
import {takeOut} from './shapes-gone.js'
import {lowList, lower} from './shapes-low.js'
// (cutShapes works between the steps of tiles.js: pace.js)
let list = null

// before the tile states are made: one entry per shape, and the survey tile is told which building to leave out
export async function addShapes(manifest, base, hide) {
  const q = new URLSearchParams(location.search)
  if (q.get('opus') !== '1' || q.get('shapes') === '0' || q.get('north') !== '1') return
  await takeOut(manifest, base, hide)          // buildings that were torn down (hide.json)
  try {
    const r = await (globalThis.__soon || fetch)(new URL('opus/shapes/index.json', base).href, {cache: 'no-cache'})
    if (!r.ok) throw new Error('index ' + r.status)
    list = Object.entries(await r.json()).filter(([, s]) => !s.off)
  } catch (e) { console.warn('[shapes]', e.message); list = null; return }
  const byId = new Map(manifest.tiles.map((t) => [t.id, t])), low = manifest.tiles.filter((t) => (t.horizon || t.attachment || t.swim) && t.bounds)
  for (const [slug, s] of list) {
    if (!s.old.every((k) => manifest.buildings[k])) { console.warn('[shapes] not in this city:', slug); continue }
    // an open roof or open site ("solid": false in its spec) carries no map id, so the outline of the old house kept its height and one bumped into an invisible house under the roof: outline flat, plain block hidden
    if (!s.parts && !s.map_ids?.length) { const ids = s.old.flatMap((k) => manifest.buildings[k].map_ids || []); if (ids.length) { manifest.buildings['open-' + slug] = {map_ids: ids, top: .01}; hide?.(ids) } }
    // the plain block under it now follows the new model: it is hidden while the model is there and comes back if the model cannot load
    for (const k of s.old) manifest.buildings[k] = {...manifest.buildings[k], map_ids: []}
    for (const [id, ids] of Object.entries(s.cut)) { const t = byId.get(id); if (t) { (t.shapeCut ||= []).push(...ids); if (t.lod1 && t.bytes && !t.coatOff) { t.coatOff = true; t.bytes = [t.bytes[0] + 1, ...t.bytes.slice(1)] } } } // coatOff: the tile's far copy still holds the old building, so tiles.js must see it as out of date and keep the full tile
    // feet: tiles that draw a whole street of small houses under ONE building number: there the old houses are cut by their footprint
    for (const id of s.feet || []) { const t = byId.get(id); if (t) { (t.shapeFoot ||= []).push(s.foot); if (t.lod1 && t.bytes && !t.coatOff) { t.coatOff = true; t.bytes = [t.bytes[0] + 1, ...t.bytes.slice(1)] } } }
    const [x0, z0, x1, z1] = s.bounds
    for (const t of low) { const b = t.bounds; if (b[0] < x1 && b[2] > x0 && b[1] < z1 && b[3] > z0) (t.shapeFoot ||= []).push(s.foot) }
    // parts: one file with many houses (lanes/houses): every house keeps its own name, place, height and plain block; _building in the file = its number in this list
    if (s.parts) for (const [i, p] of s.parts.entries()) manifest.buildings['shape-' + slug + '-' + i] = {tile: 'shape_' + slug, map_ids: p.map_ids, name: p.name, model: 'photo', x: p.x, z: p.z, top: p.top}
    else manifest.buildings['shape-' + slug] = {tile: 'shape_' + slug, map_ids: s.map_ids, name: s.name, model: 'photo', x: (x0 + x1) / 2, z: (z0 + z1) / 2, top: s.top}
    manifest.tiles.push({id: 'shape_' + slug, lod0: 'opus/shapes/' + slug + (s.gz ? '.glb.gz' : '.glb'), bounds: s.bounds, buildings: s.parts ? s.parts.map((_, i) => 'shape-' + slug + '-' + i) : ['shape-' + slug], bytes: [s.bytes, 0], localRange: s.range, shape: true, foot: s.foot, ...(s.coat ? {coat: s.coat} : {})})
  }
  await lowList(manifest, base)
}

const inside = (P, x, z) => { let r = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [a, b] = P[i], [c, d] = P[j]; if ((b > z) !== (d > z) && x < (c - a) * (z - b) / (d - b) + a) r = !r } return r }
const rims = new WeakMap(), rim = (P) => { let b = rims.get(P); if (!b) { b = [Infinity, Infinity, -Infinity, -Infinity]; for (const [x, z] of P) { if (x < b[0]) b[0] = x; if (z < b[1]) b[1] = z; if (x > b[2]) b[2] = x; if (z > b[3]) b[3] = z } rims.set(P, b) } return b }
// (an outline's edges in bands by z: only those of the point's band can turn the answer round; the same sums, 137 ms -> 10)
const banded = new WeakMap(); function insideFast(P, b, x, z) { if (P.length < 12) return inside(P, x, z); let B = banded.get(P)
  if (!B) { const n = Math.min(64, P.length), h = (b[3] - b[1]) / n || 1; B = { n, h, L: Array.from({ length: n }, () => []) }; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const lo = Math.min(P[i][1], P[j][1]), hi = Math.max(P[i][1], P[j][1]), k1 = Math.min(n - 1, Math.floor((hi - b[1]) / h) + 1); for (let k = Math.max(0, Math.floor((lo - b[1]) / h) - 1); k <= k1; k++) B.L[k].push(P[i][0], P[i][1], P[j][0], P[j][1]) } banded.set(P, B) }
  const E = B.L[Math.max(0, Math.min(B.n - 1, Math.floor((z - b[1]) / B.h)))]; let r = false; for (let i = 0; i < E.length; i += 4) { const a0 = E[i], b0 = E[i + 1], c = E[i + 2], d = E[i + 3]; if ((b0 > z) !== (d > z) && x < (c - a0) * (z - b0) / (d - b0) + a0) r = !r } return r }
// right after a tile is read: take the survey copy's triangles out (by building number; roof units, balconies, old roof pools and far blocks by place)
// (22 Dec: only the feet that touch this mesh are asked, and a foot's own box before its outline. The first version asked every foot for every triangle: up to 3.4 s in one go)
export function cutShapes(obj, def, THREE) { for (const _ of cutting(obj, def, THREE)); }
// (the same in small steps: tiles.js lets a picture come between two of them)
export function* cutting(obj, def, THREE) { yield* cuts(obj, def, THREE); if (def.swim) { yield; tilePools(obj, THREE, def) } }      // swimming pools of the old tiles get their water, after the cut (?poolwater=0: flat)
function* cuts(obj, def, THREE) {
  if (def.shape) { yield* roofSheets(obj, def.foot, THREE, def.id); dressShape(obj, THREE, def.id); yield }
  if (def.low || def.lowFoot) yield* lower(obj, def)          // old buildings that stood too high (heights.json)
  if (!def.shapeCut && !def.shapeFoot) return
  const drop = new Set(def.shapeCut || []), all = def.shapeFoot || []
  obj.updateMatrixWorld(true)
  const list = []; obj.traverse((o) => { if (o.isMesh && o.geometry.index) list.push(o) })
  for (const o of list) {
    yield
    const g = o.geometry, id = g.attributes._building, ix = g.index.array, n = ix.length, P = g.attributes.position; let feet = [], X = null, Z = null, k = 0
    if (all.length) { const N = P.count, e = o.matrixWorld.elements, b = [Infinity, Infinity, -Infinity, -Infinity]; X = new Float64Array(N); Z = new Float64Array(N)
      for (let i = 0; i < N; i++) { if ((i & 8191) === 8191) yield; const x = P.getX(i), y = P.getY(i), z = P.getZ(i), u = X[i] = e[0] * x + e[4] * y + e[8] * z + e[12], w = Z[i] = e[2] * x + e[6] * y + e[10] * z + e[14]; if (u < b[0]) b[0] = u; if (w < b[1]) b[1] = w; if (u > b[2]) b[2] = u; if (w > b[3]) b[3] = w }
      feet = all.map((f) => [f, rim(f)]).filter(([, r]) => r[0] <= b[2] && r[2] >= b[0] && r[1] <= b[3] && r[3] >= b[1]) }
    if (!feet.length && !(id && drop.size)) continue
    const keep = new ix.constructor(n)
    // (which feet lie over a square of 16 m: a street of houses has 100 of them, and a triangle asks only those of its square)
    const squares = new Map(), none = []; for (const f of feet) { const b = f[1]; for (let u = Math.floor(b[0] / 16); u <= Math.floor(b[2] / 16); u++) for (let w = Math.floor(b[1] / 16); w <= Math.floor(b[3] / 16); w++) { const k = u * 65536 + w, l = squares.get(k); if (l) l.push(f); else squares.set(k, [f]) } }
    for (let i = 0; i < n; i += 3) { if (i % 12288 === 12285) yield; const p = ix[i], q = ix[i + 1], r = ix[i + 2]
      if (id && drop.has(Math.round(id.getX(p)))) continue
      if (feet.length) { const x = X[p] / 3 + X[q] / 3 + X[r] / 3, z = Z[p] / 3 + Z[q] / 3 + Z[r] / 3; const near = squares.get(Math.floor(x / 16) * 65536 + Math.floor(z / 16)) || none; let out = false; for (let j = 0; j < near.length; j++) { const b = near[j][1]; if (x >= b[0] && x <= b[2] && z >= b[1] && z <= b[3] && insideFast(near[j][0], b, x, z)) { out = true; break } } if (out) continue }
      keep[k++] = p; keep[k++] = q; keep[k++] = r
    }
    if (k !== n) g.setIndex(new THREE.BufferAttribute(keep.slice(0, k), 1))
  }
}
