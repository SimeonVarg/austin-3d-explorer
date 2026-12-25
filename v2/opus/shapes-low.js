// Old survey buildings that stood too high (?opus=1): opus/heights.json lists them, measured against the laser scan. Made by tools/low.mjs from facts/low.json.
// A band of whole window rows (y to y + d metres) is taken out of the building: all above comes down by d, what lay in the band closes up. Same triangles, same shaders.
//   its own tile by building number; roof units, balconies and far blocks by its outline. ?heights=0 = the old heights. A building with a new model is left alone.
export async function lowList(manifest, base) {
  if (new URLSearchParams(location.search).get('heights') === '0') return
  let H; try { const r = await (globalThis.__soon || fetch)(new URL('opus/heights.json', base).href, {cache: 'no-cache'}); if (!r.ok) return; H = await r.json() } catch (e) { console.warn('[heights]', e.message); return }
  const byId = new Map(manifest.tiles.map((t) => [t.id, t]))
  for (const [id, L] of Object.entries(H)) { const t = byId.get(id); if (!t) continue
    for (const h of L) { const b = manifest.buildings[h.id]; if (!b || t.shapeCut?.includes(h.n) || t.buildings?.[h.n] !== h.id) continue
      ;(t.low ||= []).push(h); manifest.buildings[h.id] = {...b, top: +(b.top - h.d).toFixed(2)}
      if (t.lod1 && t.bytes && !t.coatOff) { t.coatOff = true; t.bytes = [t.bytes[0] + 1, ...t.bytes.slice(1)] }      // its far copy still has the old height
      const X = h.foot.map((p) => p[0]), Z = h.foot.map((p) => p[1]), x0 = Math.min(...X), x1 = Math.max(...X), z0 = Math.min(...Z), z1 = Math.max(...Z)
      for (const o of manifest.tiles) { const q = o.bounds; if (o !== t && (o.horizon || o.attachment) && q && q[0] < x1 && q[2] > x0 && q[1] < z1 && q[3] > z0) (o.lowFoot ||= []).push({...h, box: [x0, z0, x1, z1]}) } } }
}
const inside = (P, x, z) => { let r = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [a, b] = P[i], [c, d] = P[j]; if ((b > z) !== (d > z) && x < (c - a) * (z - b) / (d - b) + a) r = !r } return r }
export function* lower(obj, def) {
  if (!def.low && !def.lowFoot) return
  obj.updateMatrixWorld(true); const list = []; obj.traverse((o) => { if (o.isMesh) list.push(o) })
  const by = new Map((def.low || []).map((h) => [h.n, h])), feet = def.lowFoot || [], done = new Set()
  for (const o of list) { yield
    const g = o.geometry, P = g.attributes.position, id = g.attributes._building, e = o.matrixWorld.elements; if (!P || e[1] || e[9] || !e[5] || done.has(P)) continue; done.add(P)
    let hit = false; for (let i = 0; i < P.count; i++) { if ((i & 16383) === 16383) yield
      const y = e[5] * P.getY(i) + e[13]; if (y < 2.4) continue
      let h = by.size && id ? by.get(Math.round(id.getX(i))) : null
      if (!h && feet.length) { const px = P.getX(i), pz = P.getZ(i), x = e[0] * px + e[8] * pz + e[12], z = e[2] * px + e[10] * pz + e[14]; h = feet.find(({box: b, foot}) => x > b[0] && x < b[2] && z > b[1] && z < b[3] && inside(foot, x, z)) }
      if (h && y > h.y) { P.setY(i, (Math.max(h.y, y - h.d) - e[13]) / e[5]); hit = true } }
    if (hit) { P.needsUpdate = true; if (g.boundingBox) g.computeBoundingBox(); if (g.boundingSphere) g.computeBoundingSphere() } }
}
