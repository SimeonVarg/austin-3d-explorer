// The city for phones (?lite=1; Claude Opus 5.6, 30 Dec). My buildings as light copies: squares of 250 m, five grades of detail each (opus-proof/phone/tools/pack.mjs), one material for all.
// The coarsest grade of every square stays; a finer one comes when the camera is near and goes when it is far. A plain map box leaves when the model of its square stands.
import * as THREE from 'three'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
const Q = new URLSearchParams(location.search), BASE = new URL('./lite/', import.meta.url).href, FAR = (Q.get('liteat') || '110,290,720,1500').split(',').map(Number), END = FAR.length, MOST = +(Q.get('litejobs') || 3)
let list = null
export async function liteList(manifest) {
  const r = await fetch(BASE + 'index.json', { cache: 'no-cache' }); if (!r.ok) throw new Error('lite ' + r.status); list = await r.json()
  const mine = new Set(list.cells.flatMap((c) => c.map)); manifest.tiles = []
  for (const [k, b] of Object.entries(manifest.buildings)) if ((b.map_ids || []).some((x) => mine.has(String(x)))) delete manifest.buildings[k]; else manifest.buildings[k] = { ...b, tile: null }   // (an old model that has no newer one: its plain box stays, its name too)
  for (const c of list.cells) for (const [slug, name, x, z, top, ids] of c.b) manifest.buildings['shape-' + slug] = { tile: 'lite_' + c.id, map_ids: ids || [], name, model: 'photo', x, z, top }
}
const N = { value: 0 }, ROOM = { value: 0 }, ROOM_K = +(Q.get('literoom') || .5)
function material() {
  const m = new THREE.MeshStandardMaterial({ roughness: .86, metalness: 0, flatShading: true, side: Q.get('liteboth') ? THREE.DoubleSide : THREE.FrontSide, shadowSide: THREE.DoubleSide }); m.name = 'lite'
  m.onBeforeCompile = (sh) => { sh.uniforms.uNight = N; sh.uniforms.uRoom = ROOM
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aCol; varying vec3 vLw; varying vec3 vLc; varying float vLa; flat varying float vLk;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLc = aCol.rgb * aCol.rgb; vLw = (modelMatrix * vec4(position, 1.)).xyz; { float w = floor(aCol.a * 255. + .5); vLk = floor(w / 64.); vLa = (w - vLk * 64.) / 63.; }')
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLw; varying vec3 vLc; varying float vLa; flat varying float vLk; uniform float uNight, uRoom;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = vLc; float lGlass = vLk > .5 && vLk < 2.5 ? 1. : 0.;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .07, lGlass);')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nif (lGlass > .5) { material.specularColor = vec3(vLk > 1.5 ? .42 : .24); material.specularColorBlended = material.specularColor; }')
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n{ float a = mix(1., vLa, .85); reflectedLight.indirectDiffuse *= a; reflectedLight.indirectSpecular *= mix(a, 1., .4); }')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nif (vLk > 2.5) totalEmissiveRadiance += vLc * uNight;\nif (lGlass > .5 && uNight > .01) {   // rooms with the light on: one in three, a storey is 3.4 m, a room about 3 m\n  vec3 wn = abs(normalize(cross(dFdx(vLw), dFdy(vLw)))); if (wn.y < .5) { vec2 rm = floor(vec2((wn.x > wn.z ? vLw.z : vLw.x + 7.) / 3.1, vLw.y / 3.4)); vec2 h = fract(sin(vec2(dot(rm, vec2(127.1, 311.7)), dot(rm, vec2(269.5, 183.3)))) * 43758.55);\n    totalEmissiveRadiance += step(.7, h.x) * uNight * mix(vec3(1., .55, .22), vec3(1., .78, .5), h.y) * (.35 + .5 * h.y) * uRoom; } }') }
  m.customProgramCacheKey = () => 'lite3'; return m
}
export function startLite({ scene, camera, renderer, hide, night, redraw }) {
  const G = new THREE.Group(); G.name = 'lite'; scene.add(G); const mat = material(), cells = list.cells.map((c) => ({ c, box: new THREE.Box3(new THREE.Vector3(...c.lo), new THREE.Vector3(...c.hi)), g: Array(END + 1).fill(null), job: -1, tries: 0, late: Array(END + 1).fill(0), hid: false, d: 0, want: END })), st = { cells: cells.length, loaded: 0, bytes: 0, tris: 0, failed: 0, ready: false, near: false, reach: 1 }
  const free = function () { this.array = null }
  async function get(s, k) {
    s.job = k; try { const [nv, ni, a, , tag] = s.c.lv[k], r = await fetch(BASE + s.c.id + '.' + k + '.gz?v=' + tag); if (!r.ok) throw new Error(r.status)
      let b = new Uint8Array(await r.arrayBuffer()); st.bytes += b.length; if (b[0] === 31 && b[1] === 139) b = new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
      await MeshoptDecoder.ready; const V = new Uint8Array(nv * 12), I = nv < 65536 ? new Uint16Array(ni) : new Uint32Array(ni); MeshoptDecoder.decodeVertexBuffer(V, nv, 12, b.subarray(0, a)); MeshoptDecoder.decodeIndexBuffer(new Uint8Array(I.buffer), ni, I.BYTES_PER_ELEMENT, b.subarray(a))
      const g = new THREE.BufferGeometry(), P = new THREE.InterleavedBuffer(new Uint16Array(V.buffer), 6), C = new THREE.InterleavedBuffer(V, 12); g.setAttribute('position', new THREE.InterleavedBufferAttribute(P, 3, 0, true))
      const col = new Uint8Array(nv * 4); for (let v = 0; v < nv; v++) col.set(V.subarray(v * 12 + 8, v * 12 + 12), v * 4); const pos = new Uint16Array(nv * 4), U = new Uint16Array(V.buffer); for (let v = 0; v < nv; v++) { pos[v * 4] = U[v * 6]; pos[v * 4 + 1] = U[v * 6 + 1]; pos[v * 4 + 2] = U[v * 6 + 2] }
      g.setAttribute('position', new THREE.BufferAttribute(pos, 4, true).onUpload(free)); g.setAttribute('aCol', new THREE.BufferAttribute(col, 4, true).onUpload(free)); g.setIndex(new THREE.BufferAttribute(I, 1).onUpload(free))
      g.boundingBox = new THREE.Box3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(1, 1, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(.5, .5, .5), .8661)
      const o = new THREE.Mesh(g, mat), L = s.c.lo, H = s.c.hi; o.position.set(...L); o.scale.set(Math.max(1, H[0] - L[0]), Math.max(1, H[1] - L[1]), Math.max(1, H[2] - L[2])); o.castShadow = o.receiveShadow = true; o.matrixAutoUpdate = false; o.updateMatrix(); o.name = s.c.id + '.' + k; o.visible = false; o.userData.tris = ni / 3; G.add(o); s.g[k] = o; st.loaded++; s.tries = 0
      if (!s.hid) { s.hid = true; hide(s.c.map) } show(s)
    } catch (e) { s.tries++; st.failed++; console.warn('[lite]', s.c.id, k, e.message) } s.job = -1; plan() }
  const show = (s) => { let k = s.want; while (k <= END && !s.g[k]) k++; if (k > END) { k = s.want; while (k >= 0 && !s.g[k]) k-- } let ch = false; for (let q = 0; q <= END; q++) if (s.g[q] && s.g[q].visible !== (q === k)) { s.g[q].visible = q === k; ch = true } if (ch) redraw() }
  const eye = new THREE.Vector3(), fr = new THREE.Frustum(), M = new THREE.Matrix4()
  function plan() { const now = performance.now(); camera.getWorldPosition(eye); fr.setFromProjectionMatrix(M.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); let jobs = 0, tris = 0; const need = []; N.value = night()?.nightK || 0; ROOM.value = ROOM_K / Math.max(.01, renderer.toneMappingExposure)   // (a lit room looks the same whatever the camera's exposure)
    for (const s of cells) { s.d = s.box.distanceToPoint(eye); let w = END; for (let q = END - 1; q >= 0; q--) if (s.d < FAR[q] * st.reach * (s.want <= q ? 1.12 : 1)) w = q; while (w < END && !s.c.lv[w]) w++; s.want = w; show(s); if (s.job >= 0) jobs++
      for (let q = 0; q < END; q++) if (s.g[q] && q !== w && !s.g[q].visible) { if (!s.late[q]) s.late[q] = now; else if (now - s.late[q] > 6000) { const o = s.g[q]; G.remove(o); o.geometry.dispose(); s.g[q] = null; s.late[q] = 0 } } else s.late[q] = 0
      for (const o of s.g) if (o?.visible) tris += o.userData.tris
      if (s.job < 0 && s.tries < 3) { const seen = fr.intersectsBox(s.box); if (!s.g[END]) need.push([(seen ? 0 : 1e5) + s.d, s, END]); else if (!s.g[w]) need.push([(seen ? 3000 : 2e5) + s.d, s, w]) } }
    st.tris = tris; st.near = cells.every((s) => s.g[s.want] || s.tries > 2 || !fr.intersectsBox(s.box)); st.ready = cells.every((s) => s.g[END] || s.tries > 2); need.sort((a, b) => a[0] - b[0]); for (const [, s, k] of need) { if (jobs >= (st.ready && !document.getElementById('veil') ? MOST : 8)) break; jobs++; get(s, k) } }
  fetch(new URL('./shapes/hide.json', import.meta.url).href, { cache: 'no-cache' }).then((r) => r.json()).then((j) => hide(Object.values(j.buildings).flatMap((b) => b.map_ids || []))).catch(() => {})   // (torn down, still in the survey)
  // A phone that is slow draws the finer grades a little less far (one step only: with .34 the UT Tower fell to pieces). Measured on pictures that follow each other; a step that does not help is taken back (a phone that saves its battery shows 30 pictures a second whatever it draws).
  let f0 = 0, t0 = 0, ms = [], was = 0, end = false; const slow = Q.get('litesteady') === '1' ? 0 : 23
  function beat(t) { if (end) return; requestAnimationFrame(beat); const f = renderer.info.render.frame; if (st.ready && !document.getElementById('veil') && f > f0 && t0) { ms.push(t - t0); if (ms.length >= 70) { const m = ms.sort((a, b) => a - b)[35]; ms = []; st.ms = +m.toFixed(1)
        if (was) { if (m > was * .93) st.reach = 1; end = true } else if (m > slow) { was = m; st.reach = .75 } } } t0 = f > f0 ? t : 0; f0 = f }
  if (slow) requestAnimationFrame(beat)
  setInterval(plan, 300); plan(); window.__lite = { st, cells, group: G, mat, plan }; return window.__lite }
