// The page's half of sheets-core.js (28 Dec): roofSheets and the search for pools took 5 to 6 of the 19 ms that one new building costs the page. ?late=0 = as before
import { lend, listOf, BAKE } from './bake.js'
import { LATE } from './pace.js'
const Q = new URLSearchParams(globalThis.location?.search ?? '')
export async function sheetsAhead(obj, def, THREE) {
  if (!LATE || !BAKE.on || !def.shape || Q.get('oneform') === '0') return
  const foot = Q.get('roofsheet') === '0' || !def.foot?.length || /garage|parking|stadium|bridge/.test(def.id) ? null : def.foot, list = [], meshes = []; obj.updateMatrixWorld(true)
  obj.traverse((o) => { const g = o.isMesh && o.geometry, a = g && g.attributes, name = o.material?.name; if (!g || !g.index || !a.normal || !a.color) return
    const roof = name === 'opaque', pool = /^(opaque|glass|glass_mirror)$/.test(name); if (!roof && !pool) return
    const of = (b) => { const l = listOf(b); return { v: l.S, w: l.w, o: l.o, norm: l.norm } }
    list.push(o); meshes.push({ n: a.position.count, e: Float64Array.from(o.matrixWorld.elements), ix: g.index.array, normal: of(a.normal), position: of(a.position), color: of(a.color), skin: a._skin ? of(a._skin) : null, roof, pool }) })
  if (!list.length) return
  const r = await lend(obj, 'sheets', { slug: String(def.id || '').replace(/^shape_/, ''), foot, meshes }); if (!r) return
  r.skins.forEach((A, i) => { if (A) list[i].geometry.setAttribute('_skin', new THREE.BufferAttribute(A, 1)) })
  obj.userData.sheeted = true; if (r.dry) obj.userData.dry = true
}
