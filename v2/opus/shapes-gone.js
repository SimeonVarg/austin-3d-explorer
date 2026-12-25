// Buildings that were torn down but are still in the survey (?opus=1): opus/shapes/hide.json lists them, each with its proof.
// Made by tools/gone.mjs. Called by addShapes before the new shapes are added; &shapes=0 or &gone=0 leaves the old city as it was.
//   triangles   cutShapes() leaves the building's number out of its tile, and its footprint out of far blocks, roof parts and far copies
//   plain block hidden for good through the streamer's own onShow (main.js setHidden keeps the id for blocks that arrive later)
//   walking     its outline gets a top of 1 cm, so nothing is bumped into
//   names       the building loses its name; campus names on the lot follow "names" in the list (a new name, or none)
let gone = null
export async function takeOut(manifest, base, hide) {
  if (new URLSearchParams(location.search).get('gone') === '0') return
  try { const r = await (globalThis.__soon || fetch)(new URL('opus/shapes/hide.json', base).href, {cache: 'no-cache'}); if (!r.ok) return; gone = (await r.json()).buildings } catch (e) { console.warn('[gone]', e.message); return }
  const byId = new Map(manifest.tiles.map((t) => [t.id, t]))
  for (const [key, g] of Object.entries(gone)) {
    const b = manifest.buildings[key]; if (!b) { if (g.plain) { manifest.buildings['gone-' + key] = {map_ids: g.map_ids, top: .01}; hide?.(g.map_ids) } continue }   // plain: a block straight from the map, not in the survey tiles
    const t = byId.get(b.tile), n = t ? (t.buildings || []).indexOf(key) : -1
    if (n >= 0) (t.shapeCut ||= []).push(n)
    const X = g.foot.map((p) => p[0]), Z = g.foot.map((p) => p[1]), x0 = Math.min(...X), x1 = Math.max(...X), z0 = Math.min(...Z), z1 = Math.max(...Z)
    for (const o of manifest.tiles) { const q = o.bounds; if (o !== t && (o.horizon || o.attachment || g.street?.includes(o.id)) && q && q[0] < x1 && q[2] > x0 && q[1] < z1 && q[3] > z0) { (o.shapeFoot ||= []).push(g.foot); if (g.street?.includes(o.id) && o.lod1 && o.bytes && !o.coatOff) { o.coatOff = true; o.bytes = [o.bytes[0] + 1, ...o.bytes.slice(1)] } } }   // street: tiles with a whole street of small houses that has houses on this lot
    manifest.buildings[key] = {...b, name: '', map_ids: [], top: 0}          // the tile no longer switches the block on and off
    manifest.buildings['gone-' + key] = {map_ids: g.map_ids, top: .01}       // the outline is flat from now on
    hide?.(g.map_ids)
  }
}
// campus names whose building stood on such a lot: renamed or dropped (labels.js asks once per list)
export function nameGone(items) {
  if (!gone) return items
  const N = {}; for (const g of Object.values(gone)) Object.assign(N, g.names || {})
  return items.map((it) => N[it.name] ? {...it, name: N[it.name]} : it).filter((it) => N[it.name] !== null)
}
