// Swimming pools that look like water (?opus=1). ?poolwater=0 = the flat blue shapes of before.
// One small program draws them all: the 3,500 pools of the city seen from afar (cityPools, from opus/surface.js), the old pool tiles that lie over them near by (tilePools, from opus/shapes.js) and the pools on roofs
// and in courts of the building models (poolsOf, from opus/shapes-dress.js; pool-find.js says which faces are a pool). There is no basin in any model. The program works it out from the edge of the pool: it follows the bent look into the water to the floor or to a wall and asks how far that is.
//   floor and walls     pale plaster, a row of dark tiles under the rim, water that takes the red out of the light with every metre
//   net of light        one picture (pool-net.webp, 256 x 256, tools/bake-net.py: real light bent by small waves). It only bends the light of the SUN, so in the shade of a house it is gone
//   the sun side        a wall throws its shadow on the floor
//   the surface         small waves bend the mirrored sky and the look down; flat looks mirror more (Fresnel)
//   city pools          a pale stone edge, the water 10 cm under it
//   night               lamps under water (all pools of apartment houses and hotels, large city pools, some of the small ones)
// Nothing moves: the pattern depends on the place only, so the page still draws only when the camera moves. Past 180 to 250 m only the mean colour is left (no loop, no pattern, no flicker).
import {findPools, islands, outline, guess} from './pool-find.js'
import {OFF, STILL} from './pools-tiles.js'
const Q = new URLSearchParams(globalThis.location?.search ?? '')
export const ON = Q.get('poolwater') !== '0'
const WIDE = 256, LIFT = .012, num = (k, d) => { const v = parseFloat(Q.get(k)); return (Number.isFinite(v) ? v : d).toFixed(4) }
export const stats = {models: 0, pools: 0, tiles: 0, tilePools: 0, tileMs: 0, tileMost: 0, ms: 0, most: 0, city: 0, cityMs: 0}
if (typeof window !== 'undefined') window.__poolwater = stats

const HEAD = `
uniform highp sampler2D plEdge; uniform sampler2D plNet;
flat varying highp vec2 vPool; flat varying vec4 vBed; varying highp vec3 vPw;
vec2 plSlope; float plSun, plWet; vec3 plGlow;
const mat2 plTurn = mat2(.8, .6, -.6, .8);
// how far the point p is from the edge (d), which way the water lies from there (n), and how far along that side (s): inside > 0
float plRim(highp vec2 p, out vec2 n, out float s) { highp float best = 1e9; bool in1 = false; int a = int(vPool.x + .5), c = int(vPool.y + .5);
  for (int i = 0; i < c; i++) { int k = a + i; highp vec4 e = texelFetch(plEdge, ivec2(k & ${WIDE - 1}, k >> 8), 0); highp vec2 v = e.zw - e.xy, w = p - e.xy; highp float l = dot(v, v), t = clamp(dot(w, v) / l, 0., 1.); highp vec2 q = w - v * t; highp float d = dot(q, q);
    if (d < best) { best = d; n = q; s = t * sqrt(l); } if ((e.y > p.y) != (e.w > p.y) && w.x < v.x * w.y / v.y) in1 = !in1; }
  best = sqrt(best); n /= max(best, 1e-4); if (!in1) { n = -n; best = -best; } return best; }
// the same for the floor point f and for the place g where its sun comes through the surface, and the light of the lamps in the long walls
void plBed(highp vec2 f, highp vec2 g, bool lamps, out float df, out float dg, out float glow) { highp float a1 = 1e9, a2 = 1e9; bool in1 = false, in2 = false; int a = int(vPool.x + .5), c = int(vPool.y + .5); glow = 0.;
  for (int i = 0; i < c; i++) { int k = a + i; highp vec4 e = texelFetch(plEdge, ivec2(k & ${WIDE - 1}, k >> 8), 0); highp vec2 v = e.zw - e.xy, w = f - e.xy, u = g - e.xy; highp float l = dot(v, v); highp vec2 q = w - v * clamp(dot(w, v) / l, 0., 1.), r = u - v * clamp(dot(u, v) / l, 0., 1.);
    a1 = min(a1, dot(q, q)); a2 = min(a2, dot(r, r)); if ((e.y > f.y) != (e.w > f.y) && w.x < v.x * w.y / v.y) in1 = !in1; if ((e.y > g.y) != (e.w > g.y) && u.x < v.x * u.y / v.y) in2 = !in2;
    if (lamps && l > 9.) { vec2 m = w - v * .5; glow += 1. / (.30 + .75 * dot(m, m)); } }
  df = in1 ? sqrt(a1) : -sqrt(a1); dg = in2 ? sqrt(a2) : -sqrt(a2); }
`
const LIT = '(1.-smoothstep(.03,.62,v2NightRadiance))'
const BODY = `
{
  vec3 V = cameraPosition - vPw; float far = length(V); V /= far; V.y = max(abs(V.y), .02); float near = 1. - smoothstep(180., 250., far), night = ${LIT};
  highp vec2 P = vPw.xz; vec2 gx = dFdx(P), gy = dFdy(P); float pix = max(length(gx), length(gy));
  vec3 A = texture2D(plNet, P * .43).rgb, B = texture2D(plNet, plTurn * P * .137).rgb;
  plSlope = ((A.gb - .50196) * .7 * ${num('poolwave', .30)} + (B.gb - .50196) * .7 * .24) * (.55 + 1.1 * smoothstep(.36, .64, B.b));
  bool stone = vBed.z > .75, shelf = !stone && vBed.z > .25; float tone = vBed.y * 1.275, lampOn = step(.5, vBed.w), hue = fract(vBed.w * 1.9921875), mid = shelf ? .30 : 1.05 + .85 * vBed.x;
  float cosT = sqrt(1. - (1. - V.y * V.y) * .5653); const vec3 K = vec3(.54, .135, .046), MILK = vec3(.001, .010, .013);
  vec3 bed = mix(vec3(.104, .114, .106), vec3(.096, .106, .117), hue) * tone * vec3(1., mix(.93, 1., smoothstep(.2, .8, tone)), mix(1.12, 1., smoothstep(.2, .8, tone)));
  float way = mid / cosT + 1.1 * mid; vec3 mean = bed * exp(-K * way) * .93 + MILK * (1. - exp(-.6 * way)); float sun = .84; vec3 glow = mean * 1.05;
  plWet = 1.; vec3 col = mean;
  if (near > 0.) {
    float s, h = stone ? .10 : 0.; vec2 n; float d = plRim(P, n, s), edge = max(pix, .004);
    vec3 S = vec3(0., 1., 0.);
    #if NUM_DIR_LIGHTS > 0
      S = inverseTransformDirection(directionalLights[0].direction, viewMatrix);
    #endif
    S.y = max(S.y, .12);
    vec2 drop = -V.xz / V.y * h; highp vec2 W = P + drop; float dw = d + dot(n, drop);             // where the look meets the water
    float deep = shelf ? .30 : 1.05 + .85 * vBed.x * smoothstep(.3, 3.2, d);
    vec2 bend = (-.75 * V.xz + (cosT - .75 * V.y) * plSlope) / cosT, in2 = .75 * S.xz; float cosS = sqrt(1. - dot(in2, in2)); in2 /= cosS;
    highp vec2 F = W + bend * deep; float df, dg, lamp = 0., reach = length(drop) + length(bend) * deep; bool lit = night > .01 && lampOn > .5;
    if (lit || d < reach + length(in2) * deep + .8) plBed(F, F + in2 * deep, lit, df, dg, lamp); else { df = d - reach; dg = 1.; }      // (in the middle by day no wall is near: the edge is not asked twice)
    // the net of light on the floor
    vec2 u1 = F * .53, u2 = plTurn * F * .41 + .37; float net = mix(textureGrad(plNet, u1, gx * .53, gy * .53).r, textureGrad(plNet, u2, plTurn * gx * .41, plTurn * gy * .41).r, smoothstep(.42, .58, B.g)) * 3.984;
    net = mix(1., net, ${num('poolnet', .80)} * mix(.45, 1., smoothstep(.38, .60, B.b)) * (shelf ? .6 : 1.));
    // floor
    float onFloor = smoothstep(-.02 - edge, .02 + edge, df), sunF = net * mix(.10, 1., smoothstep(-.10, .12, dg)); way = deep / cosT + 1.1 * deep;
    vec3 cF = bed * (1. - .24 * exp(-max(df, 0.) * 4.)) * exp(-K * way) + MILK * (1. - exp(-.6 * way));
    // wall
    float hit = deep * clamp(max(dw, 0.) / max(dw - df, .001), 0., 1.), sunW = clamp(dot(n, S.xz) / S.y, 0., 1.2) * mix(1., net, .6); way = hit / cosT + 1.1 * hit;
    float tile = 1. - smoothstep(.155, .165 + edge, hit); vec3 cW = mix(bed * .86, vec3(.012, .032, .055) * (.8 + .5 * tone), tile) * exp(-K * way);
    col = mix(cW, cF, onFloor); sun = mix(sunW, sunF, onFloor); glow = col * (.42 + .80 * min(lamp, 2.2)) * mix(1., net, .22);
    if (stone) {      // the edge: cast stone, a joint every 60 cm, wet and round toward the water
      float dry = 1. - smoothstep(-edge, edge, dw), rim = 1. - smoothstep(-edge * .7, edge * .7, d), j = abs(fract(s / .60 + .5) - .5) * .60, fade = 1. - smoothstep(.02, .10, pix);
      col = mix(col, vec3(.014, .036, .060), dry); sun = mix(sun, sunW, dry); plWet = 1. - max(dry, rim);
      vec3 cap = vec3(.178, .160, .136) * (.93 + .14 * fract(sin(floor(s / .60 + .5) * 12.9 + vPool.x) * 43758.5)) * (1. - .40 * fade * (1. - smoothstep(.004, .010 + pix, j))) * (1. - .35 * smoothstep(-.05, 0., d));
      col = mix(col, cap, rim); sun = mix(sun, 1., rim); glow *= 1. - .9 * rim;
    }
    col = mix(mean, col, near); sun = mix(.84, sun, near); glow = mix(mean * 1.05, glow, near); plWet = mix(1., plWet, near);
  }
  plSun = sun; plSlope *= plWet; vec2 over = V.xz * (min(0., .44 * V.y - dot(plSlope, V.xz)) / max(dot(V.xz, V.xz), .01)); plSlope += over;   // (no wave may mirror what lies under the horizon)
  float mirror = .02 + .98 * pow(1. - V.y, 5.); diffuseColor.rgb = col * (1. - mirror * plWet);
  plGlow = glow * (${num('poolglow', 2.2)} * night * lampOn * mix(.35, 1., step(.2, plWet))); roughnessFactor0 = mix(.85, mix(.05, .17, smoothstep(.02, .5, pix)), plWet);
}
`
let net = null, onNet = []
function netPicture(THREE) {
  if (net) return net
  const t = new THREE.DataTexture(new Uint8Array([64, 128, 128, 255]), 1, 1); t.needsUpdate = true; net = {value: t}
  fetch(new URL('./pool-net.webp', import.meta.url)).then((r) => { if (!r.ok) throw new Error('pool-net ' + r.status); return r.blob() }).then((b) => createImageBitmap(b, {colorSpaceConversion: 'none', premultiplyAlpha: 'none'})).then((b) => {
    const p = new THREE.Texture(b); p.flipY = false; p.wrapS = p.wrapT = THREE.RepeatWrapping; p.minFilter = THREE.LinearMipmapLinearFilter; p.magFilter = THREE.LinearFilter; p.anisotropy = 4; p.colorSpace = THREE.NoColorSpace; p.needsUpdate = true; net.value = p; for (const f of onNet) f(); onNet = [] }).catch((e) => console.warn('[pool water]', e.message))
  return net
}
// closed, as the lid in shapes-dress.js: whatever later code wants to add to "every material" of a building finds nothing to change here, so there is one program for all
function water(THREE, edges) {
  const m = new THREE.MeshStandardMaterial({color: 0xffffff, roughness: .06, metalness: 0}), look = netPicture(THREE); m.name = 'pool water'; m.polygonOffset = true; m.polygonOffsetFactor = 0; m.polygonOffsetUnits = -2
  m.transparent = true; m.blending = THREE.NoBlending      // solid, but drawn after the solid things: speed-one.js takes every solid mesh over a building for an old part of it and draws the whole building again late, behind everything else (26 ms a picture on the AMD chip for one pool). renderOrder -1 below: before all clear things, or a glass railing in front of a pool would be painted over
  const build = (s) => { s.uniforms.plEdge = {value: edges}; s.uniforms.plNet = look
    s.vertexShader = 'attribute vec2 aPool; attribute vec4 aBed;\nflat varying highp vec2 vPool; flat varying vec4 vBed; varying highp vec3 vPw;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvPool = aPool; vBed = aBed; vPw = (modelMatrix * vec4(transformed, 1.)).xyz;')
    s.fragmentShader = s.fragmentShader.replace('void main() {', HEAD + 'void main() {\n float roughnessFactor0;').replace('#include <color_fragment>', '#include <color_fragment>\n' + BODY)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = roughnessFactor0;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize((viewMatrix * vec4(-plSlope.x, 1., -plSlope.y, 0.)).xyz);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += plGlow * v2NightRadiance;')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularColor = material.specularColorBlended = vec3(.02);')
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.directDiffuse *= plSun; reflectedLight.directSpecular = min(reflectedLight.directSpecular, vec3(2.)) * plWet; reflectedLight.indirectSpecular *= mix(.3, .92, plWet);') }
  const key = () => 'pool-water'
  return Object.defineProperties(m, {onBeforeCompile: {get: () => build, set() {}}, customProgramCacheKey: {get: () => key, set() {}}})
}
const still = (o) => Object.defineProperty(o, 'castShadow', {get: () => false, set() {}, configurable: true})
function edgePicture(THREE, data, n) { const h = Math.max(1, Math.ceil(n / WIDE)), t = new THREE.DataTexture(data, WIDE, h, THREE.RGBAFormat, THREE.FloatType); t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true; return t }
function shape(THREE, n) { const g = new THREE.BufferGeometry(), a = {pos: new Float32Array(n * 3), nor: new Int8Array(n * 4), pool: new Uint16Array(n * 2), bed: new Uint8Array(n * 4)}; for (let i = 0; i < n; i++) a.nor[i * 4 + 1] = 127
  g.setAttribute('position', new THREE.BufferAttribute(a.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(a.nor, 4, true)); g.setAttribute('aPool', new THREE.BufferAttribute(a.pool, 2)); g.setAttribute('aBed', new THREE.BufferAttribute(a.bed, 4, true)); return [g, a] }

// a building model, just read: its pools get a surface of their own, a finger over the flat face (which stays, and is there while this program is still being built)
const column = (a) => { const I = a.isInterleavedBufferAttribute, v = I ? a.data.array : a.array, B = {Int8Array: 127, Uint8Array: 255, Int16Array: 32767, Uint16Array: 65535}[v.constructor.name]; return {v, w: I ? a.data.stride : a.itemSize, o: I ? a.offset : 0, k: a.normalized && B ? 1 / B : 1} }
export function poolsOf(obj, THREE, id) {
  if (!ON || obj.userData.dry) return   // (dry: a worker has looked already, opus/sheets.js)
  const t0 = performance.now(), slug = String(id || '').replace(/^shape_/, ''), L = []; obj.updateMatrixWorld(true)
  obj.traverse((o) => { if (!o.isMesh || !o.geometry.index || !/^(opaque|glass|glass_mirror)$/.test(o.material.name) || !o.geometry.attributes.color || !o.geometry.attributes.normal) return
    const g = o.geometry, P = column(g.attributes.position), N = column(g.attributes.normal), C = column(g.attributes.color), e = o.matrixWorld.elements, own = g.attributes._building, upAt = .9 / N.k
    for (const p of findPools(slug, g.index.count, g.index.array, (i, out) => { const j = P.o + i * P.w, x = P.v[j] * P.k, y = P.v[j + 1] * P.k, z = P.v[j + 2] * P.k; out[0] = e[0] * x + e[4] * y + e[8] * z + e[12]; out[1] = e[1] * x + e[5] * y + e[9] * z + e[13]; out[2] = e[2] * x + e[6] * y + e[10] * z + e[14] },
      (i) => N.v[N.o + i * N.w + 1] > upAt, (i, out) => { const j = C.o + i * C.w; out[0] = C.v[j] * C.k; out[1] = C.v[j + 1] * C.k; out[2] = C.v[j + 2] * C.k })) { if (p.stone) for (const t of p.tris) for (let k = 0; k < 3; k++) { const j = C.o + g.index.array[t.i + k] * C.w; for (let c = 0; c < 3; c++) C.v[j + c] = p.stone[c] / C.k }
      if (!p.edges.length) continue; p.own = own ? own.getX(p.tris[0].t.v) : 0; L.push(p) } })
  if (L.length) { surface(obj, THREE, L); stats.models++; stats.pools += L.length }
  const ms = performance.now() - t0; stats.ms += ms; stats.most = Math.max(stats.most, ms)
}
// one mesh for the pools L of one tile
function surface(obj, THREE, L) {
    const nv = L.reduce((s, p) => s + p.tris.length * 3, 0), ne = L.reduce((s, p) => s + p.edges.length, 0), [g, a] = shape(THREE, nv), E = new Float32Array(WIDE * Math.ceil(ne / WIDE) * 4), own = new Float32Array(nv); let v = 0, e = 0
    for (const p of L) { const deep = Math.min(1, Math.max(0, (2 * p.m2 / p.rim - 1) / 2.2)), all = p.guess?.tone ?? Math.min(1.12, Math.max(.36, Math.pow(p.lum / .235, .62))), hue = p.guess?.hue ?? Math.min(1, Math.max(0, (1.02 - p.tone[1] / p.tone[2]) / .42)), lamps = p.guess && !p.guess.lamps ? 0 : 128
      for (const {t, kind, lum} of p.tris) { const shelf = lum > 1.28 && lum * p.lum > .2, line = kind === 1 && lum < .62, y = p.top + LIFT + (shelf || line ? .004 : 0) + (kind ? .002 : 0)
        const flip = (t[2] - t[0]) * (t[5] - t[1]) - (t[3] - t[1]) * (t[4] - t[0]) > 0      // (seen from above)
        for (const k of flip ? [0, 4, 2] : [0, 2, 4]) { a.pos[v * 3] = t[k]; a.pos[v * 3 + 1] = y; a.pos[v * 3 + 2] = t[k + 1]; a.pool[v * 2] = e; a.pool[v * 2 + 1] = p.edges.length; a.bed[v * 4] = deep * 255; a.bed[v * 4 + 1] = Math.min(255, all * (line ? .16 : 1) * 200); a.bed[v * 4 + 2] = shelf ? 128 : 0; a.bed[v * 4 + 3] = lamps + hue * 127; own[v++] = p.own } }
      for (const s of p.edges) E.set(s, e++ * 4) }
    g.setAttribute('_building', new THREE.BufferAttribute(own, 1))
    const edges = edgePicture(THREE, E, ne), m = water(THREE, edges); m.addEventListener('dispose', () => edges.dispose())
    const o = still(new THREE.Mesh(g, m)); o.name = 'pool water'; o.receiveShadow = true; o.renderOrder = -1; o.matrixAutoUpdate = false; o.matrix.copy(obj.matrixWorld).invert(); o.matrix.decompose(o.position, o.quaternion, o.scale); obj.add(o)
}

// an old pool tile, just read (its stone edges stay): the water becomes ours. OFF = pools that a building model has by now, and places without a pool: water and stone edge go away. STILL = fountains and ponds: as they were
const at = (L, g) => L.some(([x, z]) => Math.abs(g.x - x) < 1.5 && Math.abs(g.z - z) < 1.5)
export function tilePools(obj, THREE, def) {
  if (!ON || def.id === 'littlefield') return
  const t0 = performance.now(), L = [], gone = [], M = []; obj.updateMatrixWorld(true); obj.traverse((o) => { if (o.isMesh && o.geometry.index) M.push(o) })
  const reader = (o) => { const P = column(o.geometry.attributes.position), e = o.matrixWorld.elements; return (i, out) => { const j = P.o + i * P.w, x = P.v[j] * P.k, y = P.v[j + 1] * P.k, z = P.v[j + 2] * P.k; out[0] = e[0] * x + e[4] * y + e[8] * z + e[12]; out[1] = e[1] * x + e[5] * y + e[9] * z + e[13]; out[2] = e[2] * x + e[6] * y + e[10] * z + e[14] } }
  for (const o of M) { if (o.material.name !== 'pool') continue; const ix = o.geometry.index.array, own = o.geometry.attributes._building, keep = [], left = new Map(); for (let i = 0; i < ix.length; i += 3) left.set(ix[i], [...(left.get(ix[i]) || []), i])
    for (const g of islands(ix.length, ix, reader(o))) {
      if (at(STILL, g)) { for (const v of new Set(g.tris.map((t) => t.v))) for (const i of left.get(v)) keep.push(ix[i], ix[i + 1], ix[i + 2]); continue }
      if (at(OFF, g)) { gone.push(g); continue }
      g.edges = outline(g.tris); g.rim = g.edges.reduce((s, q) => s + Math.hypot(q[2] - q[0], q[3] - q[1]), 0); g.guess = guess(g.x, g.z, g.m2); if (!def.id.startsWith('pools_')) g.guess.lamps = true; g.own = own ? own.getX(g.tris[0].v) : 0; g.tris = g.tris.map((t) => ({t, kind: 0, lum: 1})); L.push(g) }
    if (keep.length) o.geometry.setIndex(keep); else { o.parent.remove(o); o.geometry.dispose(); o.material.dispose() } }
  if (gone.length && def.id.startsWith('pools_')) for (const o of M) { if (o.material.name === 'pool') continue; const ix = o.geometry.index.array, pos = reader(o), p = [0, 0, 0], keep = []
    for (let i = 0; i < ix.length; i += 3) { let x = 0, z = 0; for (let k = 0; k < 3; k++) { pos(ix[i + k], p); x += p[0] / 3; z += p[2] / 3 } if (!gone.some(({box: b}) => x > b[0] - 2.2 && x < b[2] + 2.2 && z > b[1] - 2.2 && z < b[3] + 2.2)) keep.push(ix[i], ix[i + 1], ix[i + 2]) }
    if (keep.length < ix.length) o.geometry.setIndex(keep) }
  if (L.length) { surface(obj, THREE, L); stats.tiles++; stats.tilePools += L.length }
  const ms = performance.now() - t0; stats.tileMs += ms; stats.tileMost = Math.max(stats.tileMost, ms)
}

// the pools of the city: pools-city.bin.gz (tools/bake-city.mjs; the file says what is in it). Gives back the numbers of the ones that stay as they were
export async function cityPools({THREE, scene, redraw}) {
  const r = await fetch(new URL('./pools-city.bin.gz', import.meta.url)); if (!r.ok) throw new Error('pools-city ' + r.status); let b = new Uint8Array(await r.arrayBuffer()); if (b[0] === 31 && b[1] === 139) b = new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
  const t0 = performance.now(), D = new DataView(b.buffer, b.byteOffset, b.byteLength), [N, nv, nt, ne] = [0, 4, 8, 12].map((i) => D.getUint32(i, true)), [g, a] = shape(THREE, nv), E = new Float32Array(WIDE * Math.ceil(ne / WIDE) * 4), ix = new Uint32Array(nt * 3)
  const I = new Int16Array(b.buffer, b.byteOffset, b.byteLength >> 1), U = new Uint16Array(b.buffer, b.byteOffset, b.byteLength >> 1); let v = 0, e = 0, t = 0, pv = 8 + N * 10, pe = pv + nv * 2, pt = pe + ne * 2
  for (let i = 0; i < N; i++) { const at = 16 + i * 20, h = at >> 1, ox = D.getInt32(at, true), oz = D.getInt32(at + 4, true), cv = U[h + 4], ce = U[h + 5], ct = U[h + 6] * 3, v0 = v, B0 = b[at + 16], B1 = b[at + 17], B2 = b[at + 18], B3 = b[at + 19]
    for (let k = 0; k < cv; k++, v++, pv += 2) { const j = v * 3, q = v * 4; a.pos[j] = (ox + I[pv]) / 100; a.pos[j + 1] = .06; a.pos[j + 2] = (oz + I[pv + 1]) / 100; a.pool[v * 2] = e; a.pool[v * 2 + 1] = ce; a.bed[q] = B0; a.bed[q + 1] = B1; a.bed[q + 2] = B2; a.bed[q + 3] = B3 }
    let x = (ox + I[pe + ce * 2 - 2]) / 100, z = (oz + I[pe + ce * 2 - 1]) / 100
    for (let k = 0; k < ce; k++, pe += 2) { const o = (e + (k || ce) - 1) * 4; E[o] = x; E[o + 1] = z; E[o + 2] = x = (ox + I[pe]) / 100; E[o + 3] = z = (oz + I[pe + 1]) / 100 }
    e += ce; for (let k = 0; k < ct; k++) ix[t++] = v0 + U[pt++] }
  g.setIndex(new THREE.BufferAttribute(ix, 1)); const o = new THREE.Mesh(g, water(THREE, edgePicture(THREE, E, ne))); o.name = 'opus pools'; o.receiveShadow = true; o.renderOrder = -1; scene.add(o); onNet.push(redraw); if (net.value.image.width > 1) redraw()
  stats.city = N; stats.cityMs = performance.now() - t0; redraw(); return o
}
