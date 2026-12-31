// The city for phones (?lite=1; Claude Opus 5.6, 30 Dec). My buildings as light copies: squares of 250 m, five grades of detail each (opus-proof/phone/tools/pack.mjs), one material for all.
// The coarsest grade of every square stays; a finer one comes when the camera is near and goes when it is far. A plain map box leaves when the model of its square stands.
import { clip } from './clip.js';
import * as THREE from 'three'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
const Q = new URLSearchParams(location.search), BASE = new URL('./lite/', import.meta.url).href, FAR = (Q.get('liteat') || '150,380,1000,2200').split(',').map(Number), END = FAR.length, MOST = +(Q.get('litejobs') || 3)
const TALL = +(Q.get('litetall') || 2.3)   // (a tower is seen from far: its windows stay up to 2.3 km, not 1 km)
let list = null
if (Q.has('speed')) import('./speedtest.js')   // ?speed=1: the city measures how long a picture takes and shows the numbers
export async function liteList(manifest) {
  const r = await fetch(BASE + 'index.json', { cache: 'no-cache' }); if (!r.ok) throw new Error('lite ' + r.status); list = await r.json()
  const mine = new Set(list.cells.flatMap((c) => c.map)); manifest.tiles = []
  for (const [k, b] of Object.entries(manifest.buildings)) if ((b.map_ids || []).some((x) => mine.has(String(x)))) delete manifest.buildings[k]; else manifest.buildings[k] = { ...b, tile: null }   // (an old model that has no newer one: its plain box stays, its name too)
  for (const c of list.cells) for (const [slug, name, x, z, top, ids] of c.b) manifest.buildings['shape-' + slug] = { tile: 'lite_' + c.id, map_ids: ids || [], name, model: 'photo', x, z, top }
}
const N = { value: 0 }, ROOM = { value: 0 }, ROOM_K = +(Q.get('literoom') || .5)
// The builders give true paint colours; this city's sun is set for darker paint. The same step as opus/shapes-dress.js 'shape-paint'. ?litepaint=0: without it (the first phone version: roofs and walls 2 to 4 times too bright)
const PAINT = Q.get('litepaint') === '0' ? '' : `
vec3 lN = normalize(cross(dFdx(vLw), dFdy(vLw))); float lW = length(fwidth(vLw));
float wet = step(.97, abs(lN.y)) * smoothstep(1.8, 3., vLc.g / max(vLc.r, .004)) * step(vLc.g * .75, vLc.b) * step(vLc.b * .55, vLc.g); if (wet > .5) lGlass = 0.;   // pools and basins (glass or paint in the models)
if (lGlass < .5 && vLk < 2.5) { diffuseColor.rgb *= .30 * pow(clamp(dot(diffuseColor.rgb, vec3(.2126, .7152, .0722)) / .6, .03, 1.2), .3);
  float day = 1. - min(1., uNight), wl = dot(diffuseColor.rgb, vec3(.2126, .7152, .0722)); if (wl > .10) diffuseColor.rgb *= mix(1., (.10 + (wl - .10) * .35) / wl, day);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.008, .042, .050), wet * .9);   // the main version's water has its own drawing, here a calm teal instead of loud cyan
  if (LITE_TILES && vLc.r > vLc.g * 1.55 && vLc.g > vLc.b * 1.05 && vLc.r > .06 && abs(lN.y) > .5 && abs(lN.y) < .992) {   // clay roofs: the barrel tiles of opus/shapes-dress.js skins 22 and 31: round rows, lips, single pale and dark tiles; from far only the uneven tone
    float up = sqrt(max(1. - lN.y * lN.y, .02)); vec2 a = normalize(vec2(-lN.z, lN.x)), u = vec2(dot(vLw.xz, a) / .27, vLw.y / up / .40); float q = fract(u.x) - .5, rr = 1. - 4. * q * q; u.y += .16 * rr; vec2 id = floor(u), hk = fract(sin(vec2(dot(id, vec2(127.1, 311.7)), dot(id, vec2(269.5, 183.3)))) * 43758.55);
    float near = 1. - smoothstep(.022, .085, lW), mid = 1. - smoothstep(.11, .40, lW), v = fract(u.y), e = (.42 + .78 * rr) * (1. - .55 * smoothstep(.78, 1., v)) * (1. + .16 * (1. - smoothstep(0., .12, v)));
    vec3 tt = hk.x < .16 ? vec3(1.32, 1.62, 1.85) : hk.x < .32 ? vec3(.70, .60, .54) : hk.x < .5 ? vec3(1.18, 1.16, 1.06) : vec3(1.); 
    float m = 1. + .10 * (sin(vLw.x * .61 + 1.7 * sin(vLw.z * .37)) * sin(vLw.z * .53 + 1.3 * sin(vLw.x * .29))); diffuseColor.rgb *= .97 * m * mix(vec3(1.), tt * (.84 + .30 * hk.y), .8 * mid) * mix(1., e * 1.08, near); }
  diffuseColor.rgb += max(0., .0075 * day - max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b))); }
`
// What walls and roofs are made of (30 Dec): the builders' materials of opus/shapes-dress.js as one simple thing: courses of pieces with joints, each piece with its own tone. The number comes with every corner (tools/skins.mjs), its measures from
// this list: piece long, piece high, half a joint upright, half a joint level (metres) | how dark the joint, how uneven the pieces, shift of every second course (0 = each course its own), kind: 1 wall, 2 upright, 3 follows a slope, 4 sheet roof. ?liteskin=0 = plain walls
const SKINS = Q.get('liteskin') !== '0', SK = { 1: [.213, .0677, .005, .005, .42, .34, .5, 1], 2: [.213, .0677, .005, .005, .30, .85, .5, 1], 3: [2.4, .145, .004, .0045, .62, .42, 0, 1], 4: [2.4, .145, .004, .0045, .62, .42, 0, 2], 5: [.48, .19, .008, .0085, .5, .5, 0, 1], 7: [1.5, 1.5, .0075, .0075, .45, .10, 1, 1],
  14: [.30, .145, .006, .010, .38, .55, 0, 3], 15: [3.7, .15, .001, .0068, .42, .08, 0, 1], 16: [.115, 90, .026, 0, .22, 0, 1, 1], 17: [90, .115, 0, .026, .22, 0, 1, 1], 18: [.055, 90, .013, 0, .22, 0, 1, 1], 19: [.43, 90, .034, 0, .40, .20, 1, 1], 20: [.67, .67, .006, .006, .25, .5, 1, 1], 21: [.32, 7, 0, 0, 0, .12, 0, 1], 23: [.213, .0677, .005, .005, .36, .34, .5, 1],
  24: [1.2, .30, .008, .016, .27, .14, .5, 1], 25: [.80, .155, .006, .007, .24, .15, 0, 1], 28: [.41, .27, .012, .012, .34, .26, 0, 1], 32: [1.2, .60, .010, .010, .36, .10, .5, 1], 35: [.213, .0677, .005, .005, .30, .20, .5, 1], 36: [14, 1.95, .032, .032, .46, .16, 0, 4], 37: [14, 1.95, .032, .032, .46, .16, 0, 5] }
// (one number per corner travels, the measures are looked up only for a pixel that shows them)
const THIN = { value: new THREE.Vector2(...(Q.get('litethin') || '60,110').split(',').map(Number)) }
const SKN = { value: Array.from({length: 76}, (_, i) => { const r = SK[i >> 1]; return new THREE.Vector4(...(r ? (i & 1 ? r.slice(4) : r.slice(0, 4)) : i & 1 ? [0, 0, 0, 0] : [1, 1, 1, 1])) }) }
const SKIN_F = `
float skP = max(length(dFdx(vLw)), length(dFdy(vLw)));
if (vSkn > .7 && lGlass < .5 && vLk < .5) { float sk = floor(vSkn + (vSkn > 35.9 ? .004 : .5)); int ki = int(sk) * 2; vec4 vSa = uSkn[ki], vSb = uSkn[ki + 1]; if (ki == 52) { float h = clamp(vSkn - 25.5, .1, .95); vSa = vec4(90., h, 0., h * .14); vSb = vec4(.5, .06, 1., 3.); }
  if (vSb.w > .5) { float px = skP, roof = step(3.5, vSb.w), fit = px / vSa.y;
  if (fit < 1.4) { vec3 aN = abs(lN); vec2 t; if (roof > .5) { float th = (sk - 36. + (vSkn - sk) / .9) * 1.5708; vec2 vSt = vec2(cos(th), sin(th)); t = vec2(dot(vLw.xz, vSt), dot(vLw.xz, vec2(-vSt.y, vSt.x))); } else if (aN.y > (vSb.w > 2.5 ? .992 : .6)) t = vLw.xz; else { t = vec2(aN.x > aN.z ? vLw.z : vLw.x, vLw.y); if (vSb.w > 2.5) t.y /= sqrt(max(1. - lN.y * lN.y, .02)); else if (vSb.w > 1.5) t = t.yx; }
    vec2 u = t / vSa.xy; float row = floor(u.y); u.x += vSb.z > .01 ? vSb.z * mod(row, 2.) : 7. * fract(sin(row * 12.9898) * 437.585); vec2 id = floor(u), d = (.5 - abs(fract(u) - .5)) * vSa.xy, w = vSa.zw; vec4 h = fract(sin(vec4(dot(id, vec2(127.1, 311.7)), dot(floor(u / vec2(3., 4.)), vec2(269.5, 183.3)), row * 78.233, dot(floor(t / 23.), vec2(41.3, 97.1)))) * 43758.55);
    vec2 g = mix(clamp((d + w) / px + .5, 0., 1.) - clamp((d - w) / px + .5, 0., 1.), 2. * w / vSa.xy, smoothstep(vec2(.35), vec2(.85), px / vSa.xy)); float near = 1. - smoothstep(.22, .75, fit), k = 1. + vSb.y * mix((h.x - .5) * near + (h.y - .5) * .45 * (1. - smoothstep(.75, 1.4, fit)), (h.z - .5) * (1. - smoothstep(.5, 1.4, fit)), roof);
    k *= 1. - vSb.x * max(g.x, g.y) * mix(1.2, 1., roof); if (roof > .5) { float n = sin(vLw.x * .31 + 1.9 * sin(vLw.z * .17)) * sin(vLw.z * .27 + 1.6 * sin(vLw.x * .13)); k *= (1. + (h.w < .34 ? -.09 : h.w > .8 ? .05 : 0.)) * (1. + .13 * smoothstep(-.1, .7, n) - .08 * smoothstep(.1, .8, -n)); }
    else if (aN.y < .6) k *= 1. - .14 * (1. - smoothstep(.05, 1.2, vLw.y)); diffuseColor.rgb *= k; } } }
`
// Glass: the far glass of opus/shapes-dress.js ('shape-farglass': blue sky above the eye, the darker city below it, hardly any paint light), at every distance. In it stands a skyline that is only a sum:
// blocks of 34 m, 110 m away, 8 to 70 m high. ?liteglass=<paint light>,<sky>,<skyline>,<coated mirror>
const CITY = `
if (lGlass > .5) { vec3 R = inverseTransformDirection(reflect(-geometryViewDir, geometryNormal), viewMatrix); float h = max(length(R.xz), .02); vec2 q = (vLw.xz + R.xz / h * 110.) / 34., i = floor(q); vec4 t = fract(vec4(dot(i, vec2(.1031, .3137)), dot(i, vec2(.2713, .0973)), dot(i, vec2(.3719, .1931)), 0.) * 7.13);
  float up = R.y / h, top = (mix(8., 70., t.x * t.x) - vLw.y) / 110., w = max(fwidth(up), .004) + .006, c = 1. - smoothstep(top - w, top + w, up); vec3 wall = mix(vec3(.52, .47, .41), vec3(.30, .34, .40), t.y) * (.55 + .6 * t.z);
  float F = pow(1. - saturate(dot(geometryNormal, geometryViewDir)), 4.), side = 1. - smoothstep(.5, .9, abs(inverseTransformDirection(geometryNormal, viewMatrix).y)); vec3 k = vLk > 1.5 ? vLc * uGlass.w : vec3(.20, .225, .25) + vLc * .9; k = mix(k, vec3(dot(k, vec3(.2126, .7152, .0722))), .35) * (1. + F * .8);
  vec3 land = irradiance * RECIPROCAL_PI, lit = land;
  #if NUM_DIR_LIGHTS > 0
  lit += directionalLights[0].color * max(dot((viewMatrix * vec4(0., 1., 0., 0.)).xyz, directionalLights[0].direction), 0.) * RECIPROCAL_PI;
  #endif
  vec3 seen = radiance * vec3(.50, .55, .61) * uGlass.y; seen = mix(seen, land * wall * uGlass.z, c * smoothstep(-.12, .02, R.y));
  // below the eye the glass shows the town at its feet: roofs in the sun, their shaded sides, streets and trees of a city grid, met by the mirrored ray 10 m above the ground (31 Dec: it was nearly black there, 'like dark concrete')
  if (R.y < .1) { float dn = max(-R.y, .035), far = max(vLw.y - 10., 1.5) / dn; vec2 g = vLw.xz + R.xz * far; g = vec2(g.x * .957 - g.y * .29, g.x * .29 + g.y * .957); float px = (length(vViewPosition) + far) * .0011 / dn;
    vec2 bl = g / vec2(100., 104.), lt = fract(bl) * vec2(5., 4.); vec4 h = fract(sin(vec4(dot(floor(bl) * 5. + floor(lt), vec2(12.99, 78.23)), dot(floor(bl) * 5. + floor(lt), vec2(39.35, 11.13)), dot(floor(g / 7.), vec2(26.65, 91.7)), 0.)) * 43758.55);
    vec2 e = min(lt, vec2(5., 4.) - lt) * vec2(20., 26.), le = min(fract(lt), 1. - fract(lt)) * vec2(20., 26.); float st = 1. - smoothstep(9. - px, 11. + px, min(e.x, e.y)), sd = (1. - smoothstep(1., 5. + px, le.x)) * step(.35, h.y);
    vec3 rf = mix(vec3(.24, .235, .23), vec3(.68, .68, .67), h.x * h.x) * mix(1., .30, sd), rd = mix(vec3(.17, .17, .18), vec3(.10, .125, .085), step(.62, h.z)); vec3 tn = mix(mix(rf, rd, st), vec3(.27, .275, .28), smoothstep(3., 15., px));
    tn = mix(tn, vec3(.50, .60, .72), .8 * (1. - exp(-far / 2600.))); seen = mix(lit * tn * vec3(.90, 1., 1.12) * uTown, seen, smoothstep(-.10, .06, R.y)); }
  reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular, seen * k, side); float body = mix(1., uGlass.x, side) * (vLk > 1.5 ? .15 : 1.); reflectedLight.directDiffuse *= body; reflectedLight.indirectDiffuse *= body; }`
const DULL = Q.get('litepaint') === '0' ? '' : 'if (lGlass < .5) { reflectedLight.directSpecular *= .3; reflectedLight.indirectSpecular *= .3; }\n'
const TOWN = { value: +(Q.get('litetown') || .32) }   // how bright the town stands in the glass below the eye
const GLASS = { value: new THREE.Vector4(...(Q.get('liteglass') || '.15,1,.25,1.5').split(',').map(Number)) }   
// The copies carry no normals, so three.js could not move the place where it asks for the shadow away from the wall (normalBias): every roof lay in its own shadow, a pattern of fine lines and dots. The normal comes from the picture here. ?liteshade=0 = before
const BIAS = { value: 0 }, SHADE = (sh) => { if (Q.get('liteshade') === '0') return; sh.uniforms.uBias = BIAS
  sh.fragmentShader = sh.fragmentShader.replace('#include <shadowmap_pars_fragment>', '#include <shadowmap_pars_fragment>\nuniform float uBias;\n#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0 && !defined( V2_DSM )\nuniform mat4 directionalShadowMatrix[ NUM_DIR_LIGHT_SHADOWS ];\n#endif')
    .replace('#include <lights_fragment_begin>', '#ifdef USE_SHADOWMAP\nvec3 liteN = inverseTransformDirection( normal, viewMatrix ) * uBias;\n#endif\n' + THREE.ShaderChunk.lights_fragment_begin.replaceAll('vDirectionalShadowCoord[ i ]', '( vDirectionalShadowCoord[ i ] + directionalShadowMatrix[ i ] * vec4( liteN, 0. ) )')) }
globalThis.__liteMat = (cut) => material(cut)
function material(cut = {}) {
  if (cut.basic) return new THREE.MeshBasicMaterial({ color: 0x808080, fog: false })
  const m = new THREE.MeshStandardMaterial({ roughness: .86, metalness: 0, flatShading: true, side: Q.get('liteboth') ? THREE.DoubleSide : THREE.FrontSide, shadowSide: THREE.DoubleSide }); m.name = 'lite'
  if (cut.fog0) m.fog = false; m.onBeforeCompile = (sh) => { if (!cut.shade0) SHADE(sh); sh.uniforms.uNight = N; sh.uniforms.uRoom = ROOM; sh.uniforms.uGlass = GLASS; sh.uniforms.uTown = TOWN; if (SKINS) { sh.uniforms.uSkn = SKN; sh.uniforms.uThin = THIN }
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aCol; ' + (SKINS ? 'attribute float aSkin; flat varying float vSkn; uniform vec2 uThin; ' : '') + 'varying vec3 vLw; varying vec3 vLc; varying float vLa; flat varying float vLk;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLc = aCol.rgb * aCol.rgb; vLw = (modelMatrix * vec4(position, 1.)).xyz; { float w = floor(aCol.a * 255. + .5); vLk = floor(w / 64.); vLa = (w - vLk * 64.) / 63.; }' + (SKINS ? '\nvSkn = aSkin > 32767.5 ? 0. : aSkin / 256.;' : ''))
      // thin window bars and joints (tools/threads.mjs): only from near, farther away they are thinner than a pixel and flicker. The number holds the place of the whole bar, so all its corners decide the same
      .replace('#include <project_vertex>', '#include <project_vertex>' + (SKINS ? '\nif (aSkin > 32767.5) { float tq = aSkin - 32768.; vec3 ta = (vec3(floor(tq / 1024.), floor(mod(tq, 1024.) / 64.), floor(mod(tq, 64.) / 2.)) + .5) / vec3(32., 16., 32.); if (distance((modelMatrix * vec4(ta, 1.)).xyz, cameraPosition) > (mod(tq, 2.) > .5 ? uThin.y : uThin.x)) gl_Position = vec4(2., 2., 2., 1.); }' : ''))
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n#define LITE_TILES ' + (Q.get('litetiles') !== '0') + (SKINS ? '\nflat varying float vSkn; uniform vec4 uSkn[76];' : '') + '\nvarying vec3 vLw; varying vec3 vLc; varying float vLa; flat varying float vLk; uniform float uNight, uRoom, uTown; uniform vec4 uGlass;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = vLc; float lGlass = vLk > .5 && vLk < 2.5 ? 1. : 0.;' + (cut.paint0 ? '' : PAINT) + (SKINS && !cut.skin0 ? (PAINT && !cut.paint0 ? '' : 'vec3 lN = normalize(cross(dFdx(vLw), dFdy(vLw)));') + SKIN_F : ''))
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .07, lGlass);')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nif (lGlass > .5) { material.specularColor = vec3(vLk > 1.5 ? .42 : .24); material.specularColorBlended = material.specularColor; }')
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n' + DULL + (cut.city0 ? '' : CITY) + '\n{ float a = mix(1., vLa, .85); reflectedLight.indirectDiffuse *= a; reflectedLight.indirectSpecular *= mix(a, 1., .4); }')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nif (vLk > 2.5) totalEmissiveRadiance += vLc * uNight;\nif (lGlass > .5 && uNight > .01) {   // rooms with the light on: one in three, a storey is 3.4 m, a room about 3 m\n  vec3 wn = abs(normalize(cross(dFdx(vLw), dFdy(vLw)))); if (wn.y < .5) { vec2 rm = floor(vec2((wn.x > wn.z ? vLw.z : vLw.x + 7.) / 3.1, vLw.y / 3.4)); vec2 h = fract(sin(vec2(dot(rm, vec2(127.1, 311.7)), dot(rm, vec2(269.5, 183.3)))) * 43758.55);\n    totalEmissiveRadiance += step(.7, h.x) * uNight * mix(vec3(1., .55, .22), vec3(1., .78, .5), h.y) * (.35 + .5 * h.y) * uRoom; } }') }
  { const f = m.onBeforeCompile; m.onBeforeCompile = (sh, r) => { f(sh, r); if (cut.skip) sh.fragmentShader = sh.fragmentShader.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (vLw.x < 1e7) { gl_FragColor = vec4(vLc, 1.); return; }'); if (cut.bare) sh.fragmentShader = sh.fragmentShader.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\ngl_FragColor = vec4(vLc, 1.); return;') } }
  m.customProgramCacheKey = () => 'lite13' + JSON.stringify(cut) + SKINS + PAINT.length + CITY.length; return m
}
export function startLite({ scene, camera, renderer, sun, hide, night, redraw }) {
  const G = new THREE.Group(); G.name = 'lite'; scene.add(G); const mat = material(), cells = list.cells.map((c) => ({ c, box: new THREE.Box3(new THREE.Vector3(...c.lo), new THREE.Vector3(...c.hi)), g: Array(END + 1).fill(null), job: -1, tries: 0, late: Array(END + 1).fill(0), hid: false, d: 0, want: END })), st = { cells: cells.length, loaded: 0, bytes: 0, tris: 0, failed: 0, ready: false, near: false, reach: 1 }
  const free = function () { this.array = null }
  async function get(s, k) {
    s.job = k; try { const [nv, ni, a, , tag] = s.c.lv[k], r = await fetch(BASE + s.c.id + '.' + k + '.gz?v=' + tag); if (!r.ok) throw new Error(r.status)
      let b = new Uint8Array(await r.arrayBuffer()); st.bytes += b.length; if (b[0] === 31 && b[1] === 139) b = new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
      await MeshoptDecoder.ready; const V = new Uint8Array(nv * 12), I = nv < 65536 ? new Uint16Array(ni) : new Uint32Array(ni); MeshoptDecoder.decodeVertexBuffer(V, nv, 12, b.subarray(0, a)); MeshoptDecoder.decodeIndexBuffer(new Uint8Array(I.buffer), ni, I.BYTES_PER_ELEMENT, b.subarray(a))
      const g = new THREE.BufferGeometry()
      const col = new Uint8Array(nv * 4); for (let v = 0; v < nv; v++) col.set(V.subarray(v * 12 + 8, v * 12 + 12), v * 4); const pos = new Uint16Array(nv * 4), U = new Uint16Array(V.buffer); for (let v = 0; v < nv; v++) { pos[v * 4] = U[v * 6]; pos[v * 4 + 1] = U[v * 6 + 1]; pos[v * 4 + 2] = U[v * 6 + 2]; pos[v * 4 + 3] = U[v * 6 + 3] }
      { const B = new THREE.InterleavedBuffer(pos, 4).onUpload(free); g.setAttribute('position', new THREE.InterleavedBufferAttribute(B, 3, 0, true)); if (SKINS) g.setAttribute('aSkin', new THREE.InterleavedBufferAttribute(B, 1, 3, false)) } g.setAttribute('aCol', new THREE.BufferAttribute(col, 4, true).onUpload(free)); g.setIndex(new THREE.BufferAttribute(I, 1).onUpload(free))
      g.boundingBox = new THREE.Box3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(1, 1, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(.5, .5, .5), .8661)
      const o = new THREE.Mesh(g, mat), L = s.c.lo, H = s.c.hi; o.position.set(...L); o.scale.set(Math.max(1, H[0] - L[0]), Math.max(1, H[1] - L[1]), Math.max(1, H[2] - L[2])); o.castShadow = o.receiveShadow = true; o.onBeforeRender = () => { BIAS.value = sun ? sun.shadow.normalBias : 0; }; o.matrixAutoUpdate = false; o.updateMatrix(); o.name = s.c.id + '.' + k; o.visible = false; o.userData.tris = ni / 3; G.add(o); clip(o); s.g[k] = o; st.loaded++; s.tries = 0
      if (!s.hid) { s.hid = true; hide(s.c.map) } show(s)
    } catch (e) { s.tries++; st.failed++; console.warn('[lite]', s.c.id, k, e.message) } s.job = -1; plan() }
  const show = (s) => { let k = s.want; while (k <= END && !s.g[k]) k++; if (k > END) { k = s.want; while (k >= 0 && !s.g[k]) k-- } let ch = false; for (let q = 0; q <= END; q++) if (s.g[q] && s.g[q].visible !== (q === k)) { s.g[q].visible = q === k; ch = true } if (ch) redraw() }
  const eye = new THREE.Vector3(), fr = new THREE.Frustum(), M = new THREE.Matrix4()
  function plan() { const now = performance.now(); camera.getWorldPosition(eye); fr.setFromProjectionMatrix(M.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); let jobs = 0, tris = 0; const need = []; N.value = night()?.nightK || 0; ROOM.value = ROOM_K / Math.max(.01, renderer.toneMappingExposure)   // (a lit room looks the same whatever the camera's exposure)
    for (const s of cells) { s.d = s.box.distanceToPoint(eye); let w = END; for (let q = END - 1; q >= 0; q--) if (s.d < FAR[q] * (q === 2 && s.c.hi[1] - s.c.lo[1] > 50 ? TALL : 1) * st.reach * (s.want <= q ? 1.12 : 1)) w = q; while (w < END && !s.c.lv[w]) w++; s.want = w; show(s); if (s.job >= 0) jobs++
      for (let q = 0; q < END; q++) if (s.g[q] && q !== w && !s.g[q].visible) { if (!s.late[q]) s.late[q] = now; else if (now - s.late[q] > 6000) { const o = s.g[q]; G.remove(o); o.geometry.dispose(); s.g[q] = null; s.late[q] = 0 } } else s.late[q] = 0
      for (const o of s.g) if (o?.visible) tris += o.userData.tris
      if (s.job < 0 && s.tries < 3) { const seen = fr.intersectsBox(s.box); if (!s.g[END]) need.push([(seen ? 0 : 1e5) + s.d, s, END]); else if (!s.g[w]) need.push([(seen ? 3000 : 2e5) + s.d, s, w]) } }
    st.tris = tris; st.near = cells.every((s) => s.g[s.want] || s.tries > 2 || !fr.intersectsBox(s.box)); st.ready = cells.every((s) => s.g[END] || s.tries > 2); need.sort((a, b) => a[0] - b[0]); for (const [, s, k] of need) { if (jobs >= (st.ready && !document.getElementById('veil') ? MOST : 8)) break; jobs++; get(s, k) } }
  fetch(new URL('./shapes/hide.json', import.meta.url).href, { cache: 'no-cache' }).then((r) => r.json()).then((j) => hide(Object.values(j.buildings).flatMap((b) => b.map_ids || []))).catch(() => {})   // (torn down, still in the survey)
  // A phone that is slow draws the finer grades a little less far (one step only: with .34 the UT Tower fell to pieces). Measured on pictures that follow each other; a step that does not help is taken back (a phone that saves its battery shows 30 pictures a second whatever it draws).
  let f0 = 0, t0 = 0, ms = [], was = 0, end = false; const slow = Q.get('litesteady') !== '0' ? 0 : 23   // (31 Dec: off. It tore the glass towers at 1 km on every slow phone; opus/clip.js makes the time good)
 
  function beat(t) { if (end) return; requestAnimationFrame(beat); const f = renderer.info.render.frame; if (st.ready && !document.getElementById('veil') && f > f0 && t0) { ms.push(t - t0); if (ms.length >= 70) { const m = ms.sort((a, b) => a - b)[35]; ms = []; st.ms = +m.toFixed(1)
        if (was) { if (m > was * .93) st.reach = 1; end = true } else if (m > slow) { was = m; st.reach = .75 } } } t0 = f > f0 ? t : 0; f0 = f }
  if (slow) requestAnimationFrame(beat)
  setInterval(plan, 300); plan(); window.__lite = { GLASS, st, cells, group: G, mat, plan }; return window.__lite }
