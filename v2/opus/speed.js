// The same picture with less script (?opus=1; ?speed=0 = off; window.__v2speed.on = false/true at any moment).
// Measured (lanes/speed/REPORT.md): the graphics card was never the slow part. For every draw three.js refreshes the whole material
// again (30 to 50 values), because here nearly every mesh has its own material and the near-first order changes the program at nearly
// every draw; and it walks the tree of 5,000 objects several times in a frame. That was 100 to 330 ms of script in one frame.
//  1. This file remembers for each mesh what its last draw needed (program, vertex list, pictures, values) and sends only what is another
//     one than the card already has. A change is seen through a door: writing a value of a material, `visible`, `castShadow`, a list of
//     corners and so on counts up a number, and a draw compares that number. What does not fit goes the old way through three.js.
//  2. The city is a flat list of numbers instead of a tree (signature and casters for main.js, the view, the sun's map).
//  3. speed-one.js draws many of light.js's buildings in one call.
// This file must be the FIRST import of main.js. Hooks: vendor/three/build/three.module.js (made by lanes/speed/tools/patch-three.mjs).
import * as THREE from 'three'
import { one, MANY, noteReads } from './speed-one.js'
import './lean.js'
import { CUT, which } from './light.js'
const q = new URLSearchParams(location.search)
export const SPEED = q.get('opus') === '1' && q.get('speed') !== '0'
export const speed = globalThis.__v2speed || { on: SPEED, join: true, scene: null, F: null, nearFirst: false, trace: null, graph: 1, pins: [], flat: null, masks: 1, stats: { fast: 0, slow: 0, why: {} } }
if (SPEED) window.__v2speed = speed

// ── what changes the tree of the city, a list of corners or a material marks it (nothing else is changed)
const NONE = [], P3 = THREE.Object3D.prototype, OBR = P3.onBeforeRender, OAR = P3.onAfterRender, OBS = P3.onBeforeShadow, OAS = P3.onAfterShadow, UMW = P3.updateMatrixWorld, MP = THREE.Material.prototype
const drop = (m) => { const s = m.__spm; if (s) { for (const r of s.values()) r.dead = true; m.__spm = undefined } }
if (SPEED && !globalThis.__v2speedOn) { globalThis.__v2speedOn = true
  const wrap = (proto, name, after) => { const f = proto[name]; proto[name] = function (...a) { const r = f.apply(this, a); after(this); return r } }
  // (a branch that is built outside the city does not count)
  for (const n of ['add', 'remove']) wrap(P3, n, (o) => { const x = o.__x; if (o === speed.scene || x !== undefined && x.at >= 0 && speed.flat !== null && speed.flat[x.at] === o) speed.graph++ })
  // Shown or hidden, casts a shadow or not: written through a door too, so that the flat list knows it at once
  const flag = (key) => Object.defineProperty(P3, key, { configurable: true, enumerable: false, ...new Function('speed', 'return { get() { return this._$' + key + ' }, set(v) { if (this._$' + key + ' !== v) { this._$' + key + ' = v; if (this.__x !== undefined) speed.F.flag(this, this.__x) } } }')(speed) })
  flag('visible'); flag('castShadow')
  Object.defineProperty(P3, 'matrixWorldNeedsUpdate', { configurable: true, enumerable: false, get() { return this._$moved }, set(v) { this._$moved = v; if (this.__x !== undefined) speed.F.wake(this, this.__x) } })
  for (const n of ['set', 'enable', 'enableAll', 'toggle', 'disable', 'disableAll']) { const f = THREE.Layers.prototype[n]; THREE.Layers.prototype[n] = function (c) { const m = this.mask; f.call(this, c); if (this.mask !== m) speed.masks++ } }
  // a list of corners that changed tells the meshes that use it
  for (const K of [THREE.BufferAttribute, THREE.InterleavedBuffer]) Object.defineProperty(K.prototype, 'needsUpdate', { configurable: true, enumerable: false, set(v) { if (v === true) { this.version++; const G = this.__gs; if (G !== undefined) for (let i = 0; i < G.length; i++) G[i].ok = false } } })
  for (const n of ['setAttribute', 'deleteAttribute', 'setIndex', 'dispose']) wrap(THREE.BufferGeometry.prototype, n, (g) => { g.__gv = (g.__gv | 0) + 1 })
  wrap(THREE.InstancedMesh.prototype, 'dispose', (o) => { if (o.__x) o.__x.forget() })
  wrap(THREE.Texture.prototype, 'dispose', (t) => { t.__gl = null; if (t.__pin !== undefined) { speed.pins.push(t.__pin); t.__pin = undefined; t.__pinPass = 0 } })
  wrap(MP, 'dispose', drop)
  // A plain value of a material (its colour object, a number, a picture, how it is mixed) is written through a door that counts: three.js
  // copies all of them again before every draw, here only after the count has changed. (The values themselves live under "_$name".)
  const NOT = /^(is[A-Z]|_|uuid$|name$|type$|userData$|version$|defines$|onBefore|customProgramCacheKey$|uniforms$|vertexShader$|fragmentShader$|glslVersion$|uniformsNeedUpdate$|uniformsGroups$|extensions$|index0AttributeName$|defaultAttributeValues$|linewidth$)/
  const door = (proto, key) => Object.defineProperty(proto, key, { configurable: true, enumerable: false, ...new Function('return { get() { return this._$' + key + ' }, set(v) { if (this._$' + key + ' !== v) { this._$' + key + ' = v; this.__w = (this.__w | 0) + 1 } } }')() })   // (each with its own code: one shared code for all names is slow in the browser)
  const base = Object.keys(new THREE.Material()).filter((k) => !NOT.test(k)), kinds = [THREE.MeshBasicMaterial, THREE.MeshLambertMaterial, THREE.MeshPhongMaterial, THREE.MeshStandardMaterial, THREE.MeshDepthMaterial], own = kinds.map((K) => Object.keys(new K()).filter((k) => !NOT.test(k) && !base.includes(k)))
  for (const k of base) door(MP, k); kinds.forEach((K, i) => { for (const k of own[i]) door(K.prototype, k) })
  const at = Object.getOwnPropertyDescriptor(MP, 'alphaTest'); if (at && at.set) Object.defineProperty(MP, 'alphaTest', { ...at, set(v) { if (this._alphaTest !== v) this.__w = (this.__w | 0) + 1; at.set.call(this, v) } })
}

// kinds of objects in the flat list
const PLAIN = 0, GROUP = 1, DRAWN = 2, LIGHT = 3, LOD = 4, SPRITE = 5, PROBES = 6
class X {   // what is remembered of one object
  constructor(o) { this.o = o; this.at = -1; this.kind = -1; this.one = this.oneNo = null; this.oneGv = -1; this.main = this.back = this.shadow = this.mir = this.mirBack = null; this.waitT = 0; this.waitS = 0; this.lc = 1
    this.up = null; this.iv = -1; this.ic = -1; this.im = null; this.own = o.updateMatrixWorld !== UMW }
  forget() { this.main = this.back = this.shadow = this.mir = this.mirBack = null; this.iv = -1; this.im = null }
}
class Gi {   // the lists of corners of one shape: ok = the card has the present ones
  constructor(g, old) { this.gv = g.__gv; this.ok = true; const s = new Set(); for (const k in g.attributes) { const a = g.attributes[k]; s.add(a.isInterleavedBufferAttribute ? a.data : a) } this.src = [...s]
    if (old !== undefined) for (const a of old.src) if (a.__gs !== undefined) { const i = a.__gs.indexOf(old); if (i >= 0) a.__gs.splice(i, 1) } for (const a of this.src) (a.__gs || (a.__gs = [])).push(this) } }

export function install(I) {
  if (speed.F !== null) speed.F.free()
  const { gl, state, properties, textures, environments, attributes, bindingStates, objects, materials, info, clipping, renderer } = I
  noteReads(gl)
  const LIT = new Set(Object.keys(THREE.UniformsLib.lights)), FOGU = new Set(['fogColor', 'fogNear', 'fogFar', 'fogDensity']), T0 = gl.TEXTURE0, PINS = gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS), MD = gl.getExtension('WEBGL_multi_draw')
  // what three.js itself writes into a material's uniforms (numbers and matrices): sent when they are other ones than the program has
  const STD = new Set('diffuse opacity mapTransform alphaMapTransform alphaTest envMapRotation envMapIntensity reflectivity ior refractionRatio lightMapIntensity lightMapTransform aoMapIntensity aoMapTransform bumpMapTransform bumpScale normalMapTransform normalScale displacementMapTransform displacementScale displacementBias roughness roughnessMapTransform metalness metalnessMapTransform emissive emissiveMapTransform specular shininess specularMapTransform'.split(' '))
  const D2 = new Set([gl.SAMPLER_2D, gl.INT_SAMPLER_2D, gl.UNSIGNED_INT_SAMPLER_2D, gl.SAMPLER_2D_SHADOW]), D3 = new Set([gl.SAMPLER_3D, gl.INT_SAMPLER_3D, gl.UNSIGNED_INT_SAMPLER_3D]), CU = new Set([gl.SAMPLER_CUBE, gl.INT_SAMPLER_CUBE, gl.UNSIGNED_INT_SAMPLER_CUBE]), DA = new Set([gl.SAMPLER_2D_ARRAY, gl.INT_SAMPLER_2D_ARRAY, gl.UNSIGNED_INT_SAMPLER_2D_ARRAY])
  const SAMPLER = new Set([...D2, ...D3, ...CU, ...DA, gl.SAMPLER_2D_ARRAY_SHADOW, gl.SAMPLER_CUBE_SHADOW]), kindOf = (u) => u.type === undefined ? 'a' : SAMPLER.has(u.type) ? 't' : u.size !== undefined ? 'a' : u.type === gl.FLOAT || u.type === gl.INT || u.type === gl.BOOL ? 's' : 'v'
  const gen = speed.gen = (speed.gen || 0) + 1; speed.pins.length = 0; for (let i = Math.min(63, gl.getParameter(gl.MAX_COMBINED_TEXTURE_IMAGE_UNITS) - 1); i > PINS; i--) speed.pins.push(i)
  const SHADE = PINS < gl.getParameter(gl.MAX_COMBINED_TEXTURE_IMAGE_UNITS) ? PINS : 0   // (the sun's map has the first place of its own)
  const stats = speed.stats, NOTHING = new THREE.Texture(), ids = new Map(), things = new WeakMap(); let thingN = 0, idN = 0
  const idOf = (s) => { let i = ids.get(s); if (i === undefined) { if (ids.size > 8000) ids.clear(); ids.set(s, i = ++idN) } return i }   // (the same words, the same number)
  const thing = (v) => { if (v === null || v === undefined || typeof v !== 'object') return String(v); let i = things.get(v); if (i === undefined) things.set(v, i = ++thingN); return '#' + i }
  const words = (v) => { if (v === null || v === undefined || typeof v !== 'object') return String(v); if (v.isColor) return v.r + ' ' + v.g + ' ' + v.b; if (v.elements) return v.elements.join(' '); if (v.isVector2) return v.x + ' ' + v.y; if (v.isVector3) return v.x + ' ' + v.y + ' ' + v.z; if (v.isVector4) return v.x + ' ' + v.y + ' ' + v.z + ' ' + v.w; return thing(v) }

  // ── the pass that draws now
  let pass = 0, epoch = 0, cam = null, sc = null, lights = null, colorSpace = '', tone = 0, asScreen = false, env = null, envI = 1, fog = null, hookV = 0, envRot = '', envGen = 0, slowN = 0, fastSince = false, progNow = null, stateNow = -1, cwNow = false, litPass = 0
  const camAt = new THREE.Vector3(), MV = new THREE.Matrix4(), NM = new THREE.Matrix3(), viewNM = new THREE.Matrix3(), IDENT = new THREE.Matrix4(), f16 = new Float32Array(16), f9 = new Float32Array(9), bound = new Array(64).fill(null), touched = []; let view = null
  function colours() { const rt = I.target(); asScreen = rt !== null && rt.asScreen === true && renderer.toneMapping !== THREE.NoToneMapping; if (asScreen) { colorSpace = renderer.outputColorSpace; tone = renderer.toneMapping; return } colorSpace = rt === null ? renderer.outputColorSpace : rt.isXRRenderTarget === true ? rt.texture.colorSpace : I.workingColorSpace(); tone = rt === null || rt.isXRRenderTarget === true ? renderer.toneMapping : THREE.NoToneMapping }
  function begin(camera, scene) {
    I.forget(); pass++; epoch++; cam = camera; sc = scene; view = camera.matrixWorldInverse; viewNM.getNormalMatrix(view); camAt.setFromMatrixPosition(camera.matrixWorld); loose()
    lights = I.renderState().state.lights.state; colours()
    const e = scene !== null ? scene.environment : null; env = (e ? environments.get(e, true) : null) || null; envI = e ? scene.environmentIntensity : -1; fog = scene !== null ? scene.fog : null
    if (scene !== null) { const r = scene.environmentRotation, k = r.x + ',' + r.y + ',' + r.z; if (k !== envRot) { envRot = k; envGen++ } askHook() }
  }
  const loose = () => { progNow = null; stateNow = -1; bound.fill(null) }   // what the card has now is not known
  function settle() { if (!fastSince) return; fastSince = false; for (const p of touched) { if (p.mv !== null) p.mv.cache[0] = NaN; if (p.nm !== null) p.nm.cache[0] = NaN; if (p.mm !== null) p.mm.cache[0] = NaN; p.listed = false } touched.length = 0; I.forget() }   // three.js draws next: its own notes must be right

  // Material.onBeforeRender hands every material the values of this frame (main.js). They are the same for all of them: one stand-in material
  // is asked in every pass, and only when it gets other values than the last time are the real ones asked again.
  const HOOK = new Set(), stand = new THREE.Material(), standU = {}, standAsk = new Proxy(standU, { get: (t, k) => { if (typeof k !== 'string') return undefined; if (!HOOK.has(k)) { HOOK.add(k); hookV++ } return t[k] || (t[k] = { value: undefined }) } }); let hookNow = ''
  properties.get(stand).uniforms = standAsk
  function askHook() { MP.onBeforeRender.call(stand, renderer, sc, cam); let k = ''; for (const n of HOOK) { const v = standU[n]; if (v) k += thing(v.value) + ' ' } if (k !== hookNow) { hookNow = k; hookV++ } }

  // the light, once for a pass: which of its numbers are other ones than in the pass before
  const lit = new Map(), flat8 = []; const num = (v) => { if (typeof v === 'number') flat8.push(v); else if (typeof v === 'boolean') flat8.push(v ? 1 : 0); else if (v === null || v === undefined) flat8.push(-1); else if (v.isTexture) flat8.push(v.id, v.version); else if (ArrayBuffer.isView(v) || Array.isArray(v)) for (let i = 0; i < v.length; i++) num(v[i]); else if (v.elements) num(v.elements); else for (const k in v) num(v[k]) }
  function scanLight(mu) { litPass = pass; for (const n of LIT) { const h = mu[n]; if (h === undefined) continue; flat8.length = 0; num(h.value); let e = lit.get(n); if (e === undefined) lit.set(n, e = { v: 1, a: flat8.slice(), of: h.value }); else { let same = e.a.length === flat8.length && e.of === h.value; for (let i = 0; same && i < flat8.length; i++) if (e.a[i] !== flat8[i]) same = false; if (!same) { e.a = flat8.slice(); e.of = h.value; e.v++ } } } }

  // ── a program: the camera, the light and what all its materials share are sent once in a pass
  class Prog { constructor(p) { this.p = p; this.gen = gen; this.gl = p.program; const u = p.getUniforms(), m = u.map; this.pass = 0; this.epoch = 0; this.proj = m.projectionMatrix || null; this.view = m.viewMatrix || null; this.eye = m.cameraPosition || null; this.ortho = m.isOrthographic || null; this.exp = m.toneMappingExposure || null
    this.mv = m.modelViewMatrix || null; this.nm = m.normalMatrix || null; this.mm = m.modelMatrix || null; this.recv = m.receiveShadow || null; this.sh = m.directionalShadowMap || null; this.lit = u.seq.filter((e) => LIT.has(e.id)); this.litV = this.lit.map(() => 0); this.fog = u.seq.filter((e) => FOGU.has(e.id)); this.listed = false
    this.envU = m.envMap || null; this.envNow = undefined; this.std = u.seq.filter((e) => STD.has(e.id)); this.hook = []; this.hookSeen = -1; this.hold = new Map(); this.mixed = new Set(); this.build = 1; this.laid = 0; this.shared = []; this.S = []; this.V = []; this.A = []; this.T = []; this.nS = []; this.nA = []; this.unit = []
    this.stdNow = 0; this.hookNow = 0; this.recvNow = 2; this.home = false; this.free = Object.keys(p.getAttributes()).every((n) => n.startsWith('gl_')); this.low = new Map(); this.names = HOOK.size; this.poor = false; this.mats = 0; this.many = m.qR !== undefined; this.oneU = undefined; this.lows() }
    lows() { for (const u of this.p.getUniforms().seq) if (u.type !== undefined && u.size === undefined && SAMPLER.has(u.type) && u.cache[0] !== undefined && u.cache[0] < PINS) this.low.set(u, u.cache[0]) } }   // (the places three.js gave to its pictures)
  const progOf = (p) => p.__sp !== undefined && p.__sp.gen === gen ? p.__sp : (p.__sp = new Prog(p))
  function lay(ps) { ps.laid = ps.build; ps.S = []; ps.V = []; ps.A = []; ps.T = []; for (const u of ps.mixed) if (!HOOK.has(u.id)) ps[kindOf(u).toUpperCase()].push(u); ps.nS = ps.S.map(() => NaN); ps.nA = ps.A.map(() => null); ps.unit = ps.T.map((u) => ps.low.has(u) ? ps.low.get(u) : -1); ps.shared = [...ps.hold].filter(([u, h]) => h !== undefined && !ps.mixed.has(u) && !HOOK.has(u.id)) }
  const picture = (u, t, place) => { if (D2.has(u.type)) textures.setTexture2D(t, place); else if (CU.has(u.type)) textures.setTextureCube(t, place); else if (DA.has(u.type)) textures.setTexture2DArray(t, place); else textures.setTexture3D(t, place) }
  function pin(u, v) {   // a picture that many materials use keeps one place on the card: it is not bound again and again
    if (u.size !== undefined || u.type === gl.SAMPLER_2D_SHADOW || u.type === gl.SAMPLER_2D_ARRAY_SHADOW || u.type === gl.SAMPLER_CUBE_SHADOW) return false
    let t = v; if (t === null || t === undefined) { if (u.type !== gl.SAMPLER_2D) return false; t = NOTHING } if (t.isTexture !== true) { if (t.texture && t.texture.isTexture) t = t.texture; else return false }
    let p = t.__pinGen === gen ? t.__pin : undefined; if (p === undefined) { if (speed.pins.length === 0) return false; p = t.__pin = speed.pins.pop(); t.__pinGen = gen; t.__pinPass = 0 }
    if (t.__pinPass !== pass) { t.__pinPass = pass; picture(u, t, p) } if (u.cache[0] !== p) { gl.uniform1i(u.addr, p); u.cache[0] = p } return true }
  function share(ps, r) { ps.epoch = epoch
    for (let i = 0; i < ps.shared.length; i++) { const e = ps.shared[i], u = e[0], v = e[1].value; if (u.type !== undefined && SAMPLER.has(u.type)) { if (ps.mats < 2 || !pin(u, v)) { ps.mixed.add(u); ps.build++ } } /* (a place of its own only for a picture that several materials share) */ else if (v !== undefined) u.setValue(gl, v, textures) } }
  function prime(ps, r) {
    ps.pass = pass; ps.nA.fill(null); if (ps.names !== HOOK.size) { ps.names = HOOK.size; ps.build++ } if (!ps.listed) { ps.listed = true; touched.push(ps) }
    if (ps.proj !== null) ps.proj.setValue(gl, cam.projectionMatrix); if (ps.view !== null) ps.view.setValue(gl, view); if (ps.eye !== null) ps.eye.setValue(gl, camAt)
    if (ps.ortho !== null) ps.ortho.setValue(gl, cam.isOrthographicCamera === true); if (ps.exp !== null) ps.exp.setValue(gl, renderer.toneMappingExposure)
    const mu = r.mu; if (r.lit) { if (litPass !== pass) scanLight(mu); const L = ps.lit, V = ps.litV; for (let i = 0; i < L.length; i++) { const h = mu[L[i].id]; if (h === undefined) continue; const w = lit.get(L[i].id).v; if (V[i] !== w) { L[i].setValue(gl, h.value, textures); V[i] = w } }
      if (ps.sh !== null && lights.directionalShadowMap.length > 0) { if (lights.directionalShadowMap.length === 1 && SHADE) { textures.setTexture2D(lights.directionalShadowMap[0], SHADE); if (ps.sh.cache[0] !== SHADE) { gl.uniform1iv(ps.sh.addr, [SHADE]); ps.sh.cache[0] = SHADE } } else { textures.setTextureUnits(0); ps.sh.setValue(gl, lights.directionalShadowMap, textures) } } }
    if (fog && r.fogOn && ps.fog.length) { materials.refreshFogUniforms(mu, fog); for (const u of ps.fog) if (mu[u.id]) u.setValue(gl, mu[u.id].value, textures) }
    ps.home = false; ps.hookNow = -1; ps.envNow = undefined; share(ps, r)
  }

  // ── a material in one program
  const stateKey = (m, side) => [side, m.blending, m.transparent, m.blendEquation, m.blendSrc, m.blendDst, m.blendEquationAlpha, m.blendSrcAlpha, m.blendDstAlpha, m.blendColor ? m.blendColor.r + ' ' + m.blendColor.g + ' ' + m.blendColor.b : '', m.blendAlpha, m.premultipliedAlpha, m.depthFunc, m.depthTest, m.depthWrite, m.colorWrite, m.stencilWrite, m.stencilWriteMask, m.stencilFunc, m.stencilRef, m.stencilFuncMask, m.stencilFail, m.stencilZFail, m.stencilZPass, m.polygonOffset, m.polygonOffsetFactor, m.polygonOffsetUnits, m.alphaToCoverage].join()
  const LOOK = 'blending transparent blendEquation blendSrc blendDst blendEquationAlpha blendSrcAlpha blendDstAlpha blendColor blendAlpha premultipliedAlpha depthFunc depthTest depthWrite colorWrite stencilWrite stencilWriteMask stencilFunc stencilRef stencilFuncMask stencilFail stencilZFail stencilZPass polygonOffset polygonOffsetFactor polygonOffsetUnits alphaToCoverage'.split(' '), looks = new Map()   // (one small object for all materials that are mixed the same way)
  const side = (m, s) => { if (m._$side !== undefined) m._$side = s; else m.side = s }   // (for the length of one call: the door does not count it)
  class Mat { constructor(m, p, mp) { const ps = progOf(p), mu = mp.uniforms; this.m = m; this.ps = ps; this.mp = mp; this.mu = mu; this.version = m.version; this.dead = false; this.hook = -1; this.hid = 0; this.lit = !!mp.needsLights; this.lv = mp.lightsStateVersion; this.cs = mp.outputColorSpace; this.tm = mp.toneMapping; this.side = m.side; this.slow = slowN
    const door = m._$side !== undefined; this.kind = m.isShaderMaterial ? 2 : door && !m.isMeshPhysicalMaterial && (m.isMeshStandardMaterial || m.isMeshBasicMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial || m.isMeshDepthMaterial) ? 1 : 0; this.door = door
    ps.mats++; this.look = null; this.std = !!(m.isMeshStandardMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial); this.fog = mp.fog; this.env = mp.envMap || null; this.w = -1; this.build = 0; this.sH = []; this.vH = []; this.aH = []; this.tH = []; this.color = null; this.emi = null; this.cr = this.cg = this.cb = this.er = this.eg = this.eb = 0; this.rot = envGen; this.ei = -2
    this.tx = []; this.tv = []; this.stdId = 0; this.st = 0; this.two = false; this.fogOn = false; this.toned = true; this.clear = m.transparent === true; this.ownEnv = false; this.up = Object.prototype.hasOwnProperty.call(m, 'uuid') ? null : Object.getPrototypeOf(m); this.uw = -1   // (the mirror of the water draws with twins that inherit from the real material)
    for (const u of p.getUniforms().seq) { const h = mu[u.id]; if (h === undefined || ps.many && MANY.has(u.id) || LIT.has(u.id) || FOGU.has(u.id) || HOOK.has(u.id) || u.id === 'receiveShadow' || u.id === 'toneMappingExposure' || this.kind !== 2 && (STD.has(u.id) || u.id === 'envMap')) continue
      if (!ps.hold.has(u)) { ps.hold.set(u, h); ps.build++ } else if (ps.hold.get(u) !== h && !ps.mixed.has(u) && u.id !== 'dfgLUT') { ps.mixed.add(u); ps.build++ } } }
    lay() { const ps = this.ps, mu = this.mu, H = (u) => mu[u.id] || SKIP; this.build = ps.build; this.sH = ps.S.map(H); this.vH = ps.V.map(H); this.aH = ps.A.map(H); this.tH = ps.T.map(H) } }
  const SKIP = { value: undefined }, turned = (t) => t.offset.x + ' ' + t.offset.y + ' ' + t.repeat.x + ' ' + t.repeat.y + ' ' + t.rotation + ' ' + t.center.x + ' ' + t.center.y + (t.matrixAutoUpdate ? '' : t.matrix.elements.join(' '))
  // is a picture's place on the surface (offset, repeat, turn) still the same? asked once for each picture in a pass
  const turn = (t) => { if (t.__tp !== pass) { t.__tp = pass; const k = turned(t); if (t.__tk !== k) { t.__tk = k; t.__tv = (t.__tv | 0) + 1 } } return t.__tv }
  function refresh(r, m) {   // three.js's own copy from the material into its uniforms
    const mu = r.mu; if (r.kind !== 2) { const s = m.side; if (s !== r.side) side(m, r.side); materials.refreshMaterialUniforms(mu, m, I.pixelRatio(), I.height(), undefined); if (s !== r.side) side(m, s)
      if (r.std && envI >= 0) { r.ei = envI; if (m.envMap === null) mu.envMapIntensity.value = envI }
      const c = r.color = m.color || null, e = r.emi = m.emissive || null; if (c) { r.cr = c.r; r.cg = c.g; r.cb = c.b } if (e) { r.er = e.r; r.eg = e.g; r.eb = e.b }
      r.tx.length = 0; for (const k of ['map', 'alphaMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap', 'bumpMap', 'lightMap', 'displacementMap', 'specularMap']) if (m[k] && !r.tx.includes(m[k])) r.tx.push(m[k]); r.tv = r.tx.map(turn)
      let k = ''; for (const u of r.ps.std) if (mu[u.id] !== undefined) k += words(mu[u.id].value) + '|'; r.stdId = idOf(k) }
    r.st = idOf(stateKey(m, r.side)); if ((r.look = looks.get(r.st) || null) === null) { r.look = { side: r.side }; for (const k of LOOK) r.look[k] = m[k]; if (m.blendColor) r.look.blendColor = m.blendColor.clone(); looks.set(r.st, r.look) } r.two = m.transparent === true && m.side === THREE.DoubleSide && m.forceSinglePass === false; r.fogOn = m.fog === true; r.toned = m.toneMapped; r.clear = m.transparent === true; r.ownEnv = r.std && !!m.envMap; r.rot = envGen; r.w = m.__w | 0; if (r.up !== null) r.uw = r.up.__w | 0 }
  function stale(r, m) { if (r.w !== (m.__w | 0) || r.rot !== envGen || !r.door || r.up !== null && r.uw !== (r.up.__w | 0)) return true; if (r.kind === 2) return false; if (r.kind === 0 || r.std && r.ei !== envI && envI >= 0) return true
    const c = r.color, e = r.emi; if (c !== null && (c.r !== r.cr || c.g !== r.cg || c.b !== r.cb) || e !== null && (e.r !== r.er || e.g !== r.eg || e.b !== r.eb)) return true
    const T = r.tx, V = r.tv; for (let i = 0; i < T.length; i++) if (turn(T[i]) !== V[i]) return true; return false }

  // ── one mesh in one kind of pass
  class Rec { constructor(o, g, m, mr) { this.m = m; this.mr = mr; this.g = g; this.gv = g.__gv; this.vao = bindingStates.current(); const x = g.index; this.x = x; this.xv = x ? x.version : 0; const a = x ? attributes.get(x) : null; this.type = a ? a.type : 0; this.bytes = a ? a.bytesPerElement : 1
    this.inst = o.isInstancedMesh === true; this.im = this.inst ? o.instanceMatrix : null; this.ic = this.inst && o.instanceColor !== null; this.pos = g.attributes.position || null; this.ig = g.isInstancedBufferGeometry === true } }

  let want = null, slot = ''
  function note(scene, geometry, material, object, program) {
    slowN++; const ps = program.__sp; if (ps !== undefined && ps.gen === gen) { ps.lows(); ps.pass = 0; ps.stdNow = 0; ps.recvNow = 2; ps.laid = 0; ps.litV.fill(0) } loose()
    if (want === null) return
    const x = want, s = slot; want = null
    if (x.o !== object || object.isMesh !== true || object.isSkinnedMesh === true || object.isBatchedMesh === true || material.wireframe === true || material.transmission > 0 || material.isNodeMaterial === true || material.uniformsGroups !== undefined && material.uniformsGroups.length > 0 || clipping.numPlanes > 0) return
    const ma = geometry.morphAttributes; if (ma.position !== undefined || ma.normal !== undefined || ma.color !== undefined) return
    if (geometry.__gv === undefined) geometry.__gv = 0
    const mp = properties.get(material); let set = material.__spm; if (set === undefined || set.gen !== gen || !Object.prototype.hasOwnProperty.call(material, '__spm')) { set = material.__spm = new Map(); set.gen = gen }
    let mr = set.get(program); if (mr === undefined || mr.dead || mr.mu !== mp.uniforms || mr.version !== material.version || mr.lv !== mp.lightsStateVersion || mr.cs !== mp.outputColorSpace || mr.tm !== mp.toneMapping || mr.fog !== mp.fog || mr.env !== (mp.envMap || null)) { if (mr) mr.dead = true; set.set(program, mr = new Mat(material, program, mp)) }
    mr.slow = slowN; x[s] = new Rec(object, geometry, material, mr)
  }

  const no = (w) => { stats.why[w] = (stats.why[w] || 0) + 1; return false }
  const list32 = (u, v) => {   // a list of points or colours of one material (lamps): as plain numbers, read again now and then
    const a = v[0]; if (!Array.isArray(v) || a === undefined || typeof a !== 'object' || !(a.isVector3 || a.isVector4 || a.isColor)) { u.setValue(gl, v, textures); return }
    const w = a.isVector4 ? 4 : 3; if (v.__f === undefined || v.__f.length !== v.length * w || pass - v.__fp > 60) { const f = v.__f || (v.__f = new Float32Array(v.length * w)); for (let i = 0; i < v.length; i++) v[i].toArray(f, i * w); v.__fp = pass }
    if (w === 4) gl.uniform4fv(u.addr, v.__f); else gl.uniform3fv(u.addr, v.__f); u.cache[0] = NaN }
  const atHome = (e) => e[12] === 0 && e[14] === 0 && e[13] === 0 && e[0] === 1 && e[5] === 1 && e[10] === 1 && e[1] === 0 && e[2] === 0 && e[4] === 0 && e[6] === 0 && e[8] === 0 && e[9] === 0
  // The three matrices of a mesh: the same sums in the same order as Matrix4.multiplyMatrices, Matrix3.getNormalMatrix and determinantAffine
  // (so the same numbers to the last bit), written straight into the lists for the card. Gives back whether the mesh is mirrored.
  function put(ps, b, a) {
    const b11 = b[0], b21 = b[1], b31 = b[2], b41 = b[3], b12 = b[4], b22 = b[5], b32 = b[6], b42 = b[7], b13 = b[8], b23 = b[9], b33 = b[10], b43 = b[11], b14 = b[12], b24 = b[13], b34 = b[14], b44 = b[15]
    if (ps.mv !== null || ps.nm !== null) {
      const a11 = a[0], a21 = a[1], a31 = a[2], a41 = a[3], a12 = a[4], a22 = a[5], a32 = a[6], a42 = a[7], a13 = a[8], a23 = a[9], a33 = a[10], a43 = a[11], a14 = a[12], a24 = a[13], a34 = a[14], a44 = a[15]
      const n11 = a11 * b11 + a12 * b21 + a13 * b31 + a14 * b41, n21 = a21 * b11 + a22 * b21 + a23 * b31 + a24 * b41, n31 = a31 * b11 + a32 * b21 + a33 * b31 + a34 * b41
      const n12 = a11 * b12 + a12 * b22 + a13 * b32 + a14 * b42, n22 = a21 * b12 + a22 * b22 + a23 * b32 + a24 * b42, n32 = a31 * b12 + a32 * b22 + a33 * b32 + a34 * b42
      const n13 = a11 * b13 + a12 * b23 + a13 * b33 + a14 * b43, n23 = a21 * b13 + a22 * b23 + a23 * b33 + a24 * b43, n33 = a31 * b13 + a32 * b23 + a33 * b33 + a34 * b43
      if (ps.mv !== null) { const t = f16; t[0] = n11; t[1] = n21; t[2] = n31; t[3] = a41 * b11 + a42 * b21 + a43 * b31 + a44 * b41; t[4] = n12; t[5] = n22; t[6] = n32; t[7] = a41 * b12 + a42 * b22 + a43 * b32 + a44 * b42; t[8] = n13; t[9] = n23; t[10] = n33; t[11] = a41 * b13 + a42 * b23 + a43 * b33 + a44 * b43
        t[12] = a11 * b14 + a12 * b24 + a13 * b34 + a14 * b44; t[13] = a21 * b14 + a22 * b24 + a23 * b34 + a24 * b44; t[14] = a31 * b14 + a32 * b24 + a33 * b34 + a34 * b44; t[15] = a41 * b14 + a42 * b24 + a43 * b34 + a44 * b44; gl.uniformMatrix4fv(ps.mv.addr, false, t) }
      if (ps.nm !== null) { const t11 = n33 * n22 - n32 * n23, t12 = n32 * n13 - n33 * n12, t13 = n23 * n12 - n22 * n13, det = n11 * t11 + n21 * t12 + n31 * t13, k = det === 0 ? 0 : 1 / det, t = f9
        t[0] = t11 * k; t[3] = (n31 * n23 - n33 * n21) * k; t[6] = (n32 * n21 - n31 * n22) * k; t[1] = t12 * k; t[4] = (n33 * n11 - n31 * n13) * k; t[7] = (n31 * n12 - n32 * n11) * k; t[2] = t13 * k; t[5] = (n21 * n13 - n23 * n11) * k; t[8] = (n22 * n11 - n21 * n12) * k; gl.uniformMatrix3fv(ps.nm.addr, false, t) } }
    if (ps.mm !== null) { const t = f16; t[0] = b11; t[1] = b21; t[2] = b31; t[3] = b41; t[4] = b12; t[5] = b22; t[6] = b32; t[7] = b42; t[8] = b13; t[9] = b23; t[10] = b33; t[11] = b43; t[12] = b14; t[13] = b24; t[14] = b34; t[15] = b44; gl.uniformMatrix4fv(ps.mm.addr, false, t) }
    return b11 * (b22 * b33 - b23 * b32) - b12 * (b21 * b33 - b23 * b31) + b13 * (b21 * b32 - b22 * b31) < 0 }
  // makes the card ready for one mesh the short way; false = it must go through three.js
  function ready(d, o, g, m) {
    if (d === null) return no('new')
    const r = d.mr
    if (d.m !== m || d.g !== g) return no('changed')
    if (d.gv !== g.__gv || r.version !== m.version || r.dead) return no('version')
    if (r.slow !== slowN) { if (r.mu !== r.mp.uniforms) return no('program'); r.slow = slowN }
    if (sc === null && r.side !== m.side) { r.side = m.side; refresh(r, m) } else if (stale(r, m)) refresh(r, m)   // (the sun's map: one material for all, three.js sets which side of each mesh it takes)
    if (r.cs !== (asScreen && !r.toned ? I.workingColorSpace() : colorSpace) || r.tm !== (r.toned ? tone : THREE.NoToneMapping)) return no('colours')
    if (r.lit && r.lv !== lights.version) return no('lights')
    if (d.xv !== 0 && d.xv !== d.x.version) return no('index')
    if (d.inst && (d.im !== o.instanceMatrix || d.ic !== (o.instanceColor !== null) || o.morphTexture)) return no('instances')
    if (sc !== null) { if (r.std && (r.ownEnv ? (environments.get(m.envMap, true) || null) !== r.env : env !== r.env)) return no('environment'); if (r.fogOn && r.fog !== fog) return no('fog') }

    const ps = r.ps; if (progNow !== ps) { state.useProgram(ps.gl); progNow = ps; fastSince = true }
    if (ps.pass !== pass) prime(ps, r); else if (ps.epoch !== epoch) share(ps, r)
    if (ps.laid !== ps.build) { lay(ps); if (ps.epoch === epoch) share(ps, r); if (ps.laid !== ps.build) lay(ps) } if (r.build !== ps.build) r.lay()
    if (r.kind !== 2) { if (ps.stdNow !== r.stdId) { const U = ps.std, mu = r.mu; for (let i = 0; i < U.length; i++) { const h = mu[U[i].id]; if (h !== undefined) U[i].setValue(gl, h.value, textures) } ps.stdNow = r.stdId }
      if (ps.envU !== null && ps.envNow !== r.env) { if (!pin(ps.envU, r.env)) { const n = ps.low.get(ps.envU); if (n === undefined) return no('no place'); textures.setTextureUnits(n); ps.envU.setValue(gl, r.env, textures); bound[n] = null } ps.envNow = r.env } } else if (m.uniformsNeedUpdate === true) m.uniformsNeedUpdate = false
    if (r.hook !== hookV) hooked(r)
    if (ps.hookNow !== r.hid) { const mu = r.mu; if (ps.hookSeen !== hookV) { ps.hookSeen = hookV; ps.hook = ps.p.getUniforms().seq.filter((u) => HOOK.has(u.id)) } for (const u of ps.hook) { const h = mu[u.id]; if (h === undefined) continue; if (u.type !== undefined && SAMPLER.has(u.type)) { if (!pin(u, h.value)) { const n = ps.low.get(u); if (n === undefined) return no('no place'); textures.setTextureUnits(n); u.setValue(gl, h.value, textures); bound[n] = null; ps.poor = true } } else if (h.value !== undefined) u.setValue(gl, h.value, textures) } ps.hookNow = ps.poor ? -1 : r.hid }

    // its own values
    let H = r.sH, N = ps.nS; for (let i = 0; i < H.length; i++) { const v = H[i].value; if (N[i] !== v && v !== undefined) { ps.S[i].setValue(gl, v); N[i] = v } }
    H = r.vH; for (let i = 0; i < H.length; i++) { const v = H[i].value; if (v !== null && v !== undefined) ps.V[i].setValue(gl, v, textures) }
    H = r.aH; N = ps.nA; for (let i = 0; i < H.length; i++) { const v = H[i].value; if (v !== null && v !== undefined && N[i] !== v) { list32(ps.A[i], v); N[i] = v } }
    H = r.tH; for (let i = 0; i < H.length; i++) { if (H[i] === SKIP) continue; const v = H[i].value || null, u = ps.T[i], n = ps.unit[i]; if (n < 0) return no('no place')
      if (v === null) { if (bound[n] !== NOTHING || u.cache[0] !== n) { textures.setTextureUnits(n); u.setValue(gl, null, textures); bound[n] = u.type === gl.SAMPLER_2D ? NOTHING : null } }
      else if (v.__gl && v.__glv === v.version) { if (bound[n] !== v.__gl) { state.bindTexture(gl.TEXTURE_2D, v.__gl, T0 + n); bound[n] = v.__gl } if (u.cache[0] !== n) { gl.uniform1i(u.addr, n); u.cache[0] = n } }
      else { bound[n] = null; textures.setTextureUnits(n); u.setValue(gl, v, textures)
        if (v.isTexture === true && u.type === gl.SAMPLER_2D && v.isRenderTargetTexture !== true && v.isDepthTexture !== true && v.isExternalTexture !== true && v.isVideoTexture !== true && !v.renderTarget) { const tp = properties.get(v); if (tp.__webglTexture !== undefined && tp.__version === v.version) { v.__gl = tp.__webglTexture; v.__glv = v.version } } } }
    const rs = o.receiveShadow; if (ps.recvNow !== rs) { if (ps.recv !== null) ps.recv.setValue(gl, rs); ps.recvNow = rs }

    // where it stands (many meshes stand at the origin: for them the camera's own matrices are right)
    const w = o.matrixWorld, e = w.elements; let cw = false
    if (atHome(e)) {
      if (!ps.home) { ps.home = true; if (ps.mv !== null) { f16.set(view.elements); gl.uniformMatrix4fv(ps.mv.addr, false, f16) } if (ps.nm !== null) { f9.set(viewNM.elements); gl.uniformMatrix3fv(ps.nm.addr, false, f9) } if (ps.mm !== null) { f16.set(IDENT.elements); gl.uniformMatrix4fv(ps.mm.addr, false, f16) } } }
    else { ps.home = false; cw = put(ps, e, view.elements) }
    if (stateNow !== r.st || cwNow !== cw) { state.setMaterial(r.look, cw); stateNow = r.st; cwNow = cw }
    bindingStates.use(d.vao); return true
  }
  // how many dots a metre has in this picture (light.js, which: far away a shorter list of triangles is enough)
  const seen = { cam: null, high: 0, k: 0, flat: 0, x: 0, y: 0, z: 0 }
  function sharp() { const t = I.target(), high = t !== null ? t.height : gl.drawingBufferHeight, e = cam.matrixWorld.elements, P = cam.projectionMatrix.elements, s = seen; s.x = e[12]; s.y = e[13]; s.z = e[14]
    if (cam.isPerspectiveCamera === true || P[11] !== 0) { s.flat = 0; s.k = Math.abs(P[5]) * high / 2 * 1.2 / (cam.userData?.waterMirror === true ? CUT.MIRROR : 1) } else { s.k = 0; s.flat = Math.abs(P[5]) * high / 2 / CUT.SUN } return s }
  function go(d, o, g, group) {
    const dr = g.drawRange, x = d.x; let from = dr.start, to = dr.start + dr.count
    if (g.fewer !== undefined && group === null && x !== null && speed.cut !== false && x.version === g.fewer.v && !d.inst && !d.ig) { const s = sharp(), l = which(g.fewer, s.k, s.flat, s.x, s.y, s.z); if (l !== null) { from = l.from; to = l.from + l.n; if (l.n === 0) return } }
    if (group !== null) { from = Math.max(from, group.start); to = Math.min(to, group.start + group.count) }
    if (x !== null) { from = Math.max(from, 0); to = Math.min(to, x.count) } else if (d.pos !== null) { from = Math.max(from, 0); to = Math.min(to, d.pos.count) }
    const n = to - from; stats.fast++; if (n < 0 || n === Infinity) return
    if (speed.trace !== null) speed.trace(o)
    if (d.inst || d.ig) { const c = d.inst ? o.count : Math.min(g.instanceCount, g._maxInstanceCount !== undefined ? g._maxInstanceCount : Infinity); if (c === 0) return
      if (x !== null) gl.drawElementsInstanced(gl.TRIANGLES, n, d.type, from * d.bytes, c); else gl.drawArraysInstanced(gl.TRIANGLES, from, n, c); info.update(n, gl.TRIANGLES, c) }
    else { if (x !== null) gl.drawElements(gl.TRIANGLES, n, d.type, from * d.bytes); else gl.drawArrays(gl.TRIANGLES, from, n); info.update(n, gl.TRIANGLES, 1) } }
  const quick = (d, o, g, m, group) => { if (!ready(d, o, g, m)) return false; go(d, o, g, group); return true }
  function slow(x, s, o, g, m, group) { settle(); stats.slow++; o.modelViewMatrix.multiplyMatrices(view, o.matrixWorld); o.normalMatrix.getNormalMatrix(o.modelViewMatrix); want = group === null ? x : null; slot = s; const w = renderer.waitless || null, n = w !== null ? w.missed : 0; renderer.renderBufferDirect(cam, sc, g, m, o, group); want = null
    if (w !== null && w.missed !== n) { if (s === 'shadow') w.shade = true; if (group === null) { if (x.waitT !== w.tick) { x.waitT = w.tick; x.waitS = 0 } x.waitS |= WAIT[s] } } }
  // its card program is still being built: it is not asked again before one is ready (to ask costs as much as ten draws)
  const WAIT = { main: 1, back: 1, mir: 2, mirBack: 2, shadow: 4 }, waits = (x, bit) => (x.waitS & bit) !== 0 && renderer.waitless && x.waitT === renderer.waitless.tick

  // Meshes whose program makes its corners itself (it reads no list of corners: the far trees, one mesh for each square) are one call to the
  // card, in the same order from near to far (but not past a thing that writes no depth, the far ground: there the order is seen).
  let firsts = new Int32Array(256), counts = new Int32Array(256), spans = 0, corners = 0
  function span(e) { const dr = e.g.drawRange, f = Math.max(0, dr.start), c = Math.min(dr.start + dr.count, e.pos !== null ? e.pos.count : Infinity) - f; if (!(c > 0) || c === Infinity) return
    if (spans === firsts.length) { const p = new Int32Array(spans * 2), q2 = new Int32Array(spans * 2); p.set(firsts); q2.set(counts); firsts = p; counts = q2 } firsts[spans] = f; counts[spans++] = c; corners += c }
  function sendSpans(o) { if (spans === 0) return; if (speed.trace !== null) speed.trace(o); MD.multiDrawArraysWEBGL(gl.TRIANGLES, firsts, 0, counts, 0, spans); info.update(corners, gl.TRIANGLES, 1); spans = corners = 0 }
  let rounds = 0
  function many(L, i, slotName, hooks, round) { const it = L[i], d = it.object.__x[slotName], m = d.m, r = d.mr
    for (let j = i; j < L.length; j++) { const b = L[j]; if (b.material !== m) { if (b.material.depthWrite === false) break; continue } if (b.group !== null || b.joined === round) continue; const o = b.object, e = (o.__x || (o.__x = new X(o)))[slotName]; if (e === null || e.mr !== r || e.g !== b.geometry || e.gv !== e.g.__gv || e.x !== null || e.inst || e.ig || o.receiveShadow !== it.object.receiveShadow || !atHome(o.matrixWorld.elements)) continue
      b.joined = round; hooks(o, b, 0); span(e); hooks(o, b, 1) }
    stats.fast++; sendSpans(it.object) }
  const joins = (d, o) => d !== null && MD !== null && speed.join !== false && d.mr.ps.free && !d.mr.clear && d.x === null && !d.inst && !d.ig && atHome(o.matrixWorld.elements)

  // ── what light.js stores as records is drawn many buildings at a time (opus/speed-one.js)
  const both = [null, null], up = (o) => { const x = o.__x || (o.__x = new X(o)), g = o.geometry; if (!same(o, g, x)) upload(o, x); return x }
  const ONE = one({ speed, stats, I, gl, state, MD, HOOK, LIT, FOGU, STD, X, words, ready, slow, stale, refresh, hooked, up, hookVersion: () => hookV, pass: () => { both[0] = cam; both[1] = sc; return both },
    alone: (o, mirror) => { const x = up(o), m = o.material; m.onBeforeRender(renderer, sc, cam, o.geometry, o, null); slow(x, mirror ? 'mir' : 'main', o, o.geometry, m, null) } })

  // ── the list of one pass
  // (In parts, opus/flow.js: `slicing` on = it stops before every thing and tells what comes next; the one who asks decides if it goes on now or
  // in the next picture of the screen. Off = it never stops, as before.)
  let slicing = false; const next = { x: null, tris: 0, i: -1, far: 0, all: false }
  const about = (it) => { const o = it.object, g = it.geometry, x = o.__x, dr = g.drawRange, n = Math.min(dr.count, g.index !== null ? g.index.count : g.attributes.position !== undefined ? g.attributes.position.count : 0); next.x = x; next.i = x.at; next.far = it.far; next.all = o.frustumCulled === false; next.tris = n / 3 * (o.isInstancedMesh === true ? o.count : 1); return next }
  const aboutOne = (list, C) => { next.x = C.G; next.i = -1; next.far = 0; next.all = false; next.tris = ONE.load(list, C); return next }
  const size = (i) => i >= 0 && i < N ? wr[i] : 0
  function parts(list, scene, camera) { slicing = true; const g = run(list, scene, camera), back = begin; return { next() { slicing = true; try { return g.next() } finally { slicing = false } }, again: () => back(camera, scene) } }
  function draw(list, scene, camera) { slicing = false; run(list, scene, camera).next() }
  function* run(list, scene, camera) {
    begin(camera, scene); const mirror = camera.userData.waterMirror === true, sF = mirror ? 'mir' : 'main', sB = mirror ? 'mirBack' : 'back'
    const hooks = (o, it, k) => { if (k === 0) { if (o.onBeforeRender !== OBR) o.onBeforeRender(renderer, scene, camera, it.geometry, it.material, null) } else if (o.onAfterRender !== OAR) o.onAfterRender(renderer, scene, camera, it.geometry, it.material, null) }
    const round = ++rounds; if (slicing) while (ONE.admit(list, 5)) { next.x = null; next.i = -1; next.far = 0; next.all = false; next.tris = 0; yield next }
    let wait = ONE.start(list, view), late = wait   // (the joined buildings: after what is drawn before all others, the sky; the second round after the last common thing)
    for (let i = 0, l = list.length; i < l; i++) { const it = list[i]; if (wait && (it.groupOrder > 0 || it.groupOrder === 0 && it.renderOrder >= 0)) { wait = false; if (slicing) { for (const C of ONE.callsOf(list, false)) { yield aboutOne(list, C); ONE.goOne(list, C) } } else ONE.go(list, false) } if (late && (it.groupOrder > 0 || it.groupOrder === 0 && it.renderOrder > 0)) { late = false; if (slicing) { for (const C of ONE.callsOf(list, true)) { yield aboutOne(list, C); ONE.goOne(list, C) } } else ONE.go(list, true) } if (it.joined === round) continue; if (slicing && it.object.__x !== undefined) yield about(it); const o = it.object, g = it.geometry, m = it.material, group = it.group
      if (it.one > 0) { const j = ONE.clear(list, i); if (j >= 0) { i = j; continue } it.one = 0; up(it.object) } else if (it.one < 0) continue   // (< 0: waits for its joined program)
      const x = o.__x || (o.__x = new X(o)); if (group === null && waits(x, mirror ? 2 : 1)) continue
      const d = mirror ? x.mir : x.main, r = d !== null ? d.mr : null
      if (r === null || d.m !== m || r.hook !== hookV || m.onBeforeRender !== MP.onBeforeRender || r.slow !== slowN && r.mu !== r.mp.uniforms) { m.onBeforeRender(renderer, scene, camera, g, o, group); if (m.onBeforeRender !== MP.onBeforeRender) epoch++; if (r !== null && d.m === m && r.mu === r.mp.uniforms) hooked(r); const b = mirror ? x.mirBack : x.back; if (b !== null && b.m === m && b.mr.mu === b.mr.mp.uniforms) hooked(b.mr) }
      if (group === null && joins(d, o) && ready(d, o, g, m)) { many(list, i, sF, hooks, round); continue }
      const own = o.onBeforeRender !== OBR; if (own) { o.onBeforeRender(renderer, scene, camera, g, m, group); epoch++; if (cam !== camera) begin(camera, scene) }
      if (r !== null && d.m === m && r.w === (m.__w | 0) ? r.two || x.back !== null && isTwo(m) : isTwo(m)) {   // first its inside, then its outside
        let old = false; const b = group === null ? (mirror ? x.mirBack : x.back) : null
        if (!quick(b !== null && b.mr.side === THREE.BackSide ? b : null, o, g, m, group)) { m.side = THREE.BackSide; m.needsUpdate = true; slow(x, sB, o, g, m, group); old = true }
        if (old || !quick(group === null && d !== null && d.mr.side === THREE.FrontSide ? d : null, o, g, m, group)) { m.side = THREE.FrontSide; m.needsUpdate = true; slow(x, sF, o, g, m, group); old = true }
        if (old) { m.side = THREE.DoubleSide; if (group === null) { const a = x[sF], c = x[sB]; if (a !== null) a.mr.version = m.version; if (c !== null) c.mr.version = m.version } }
      } else if (!quick(group === null && d !== null && d.mr.side === m.side ? d : null, o, g, m, group)) slow(x, sF, o, g, m, group)
      if (o.onAfterRender !== OAR) { o.onAfterRender(renderer, scene, camera, g, m, group); epoch++; if (cam !== camera) begin(camera, scene) }
    } if (slicing) { if (wait) for (const C of ONE.callsOf(list, false)) { yield aboutOne(list, C); ONE.goOne(list, C) } if (late) for (const C of ONE.callsOf(list, true)) { yield aboutOne(list, C); ONE.goOne(list, C) } } else { if (wait) ONE.go(list, false); if (late) ONE.go(list, true) }
  }
  const isTwo = (m) => m.transparent === true && m.side === THREE.DoubleSide && m.forceSinglePass === false
  function hooked(r) { r.hook = hookV; let k = ''; for (const n of HOOK) { const h = r.mu[n]; if (h !== undefined) k += n + thing(h.value) + ' ' } r.hid = idOf(k) }

  // ── the city as a flat list: every object with the end of its branch, so a hidden branch is one step. What each pass asks of every
  // object (is it shown, where is its hull, does it cast a shadow) stands in plain lists of numbers: the processor need not fetch 5,000
  // objects from memory again and again. A mark (the doors above) or a look at the object keeps them right: what moved lately is looked at
  // in every frame, what has stood still for LIMIT frames in every 16th, everything once when the picture rests and at the first frame after that.
  const LIMIT = 20, TURN = 15
  let flat = [], xs = [], N = 0, built = 0, root = null, tick = 0, lastWorld = -1e9, open = false, masksSeen = 0, mapSeen = null, expect = false, chosen = false, away = false
  let end, par, kind, hide, chg, calm, cull, cast, inm, take, mask, sg, jn, gro, order, wx, wy, wz, wr, trs
  function room(n) { end = new Int32Array(n); par = new Int32Array(n); kind = new Uint8Array(n); hide = new Uint8Array(n); chg = new Uint8Array(n); calm = new Uint8Array(n); cull = new Uint8Array(n); cast = new Uint8Array(n); inm = new Uint8Array(n); take = new Uint8Array(n)
    mask = new Int32Array(n); sg = new Int32Array(n); jn = new Int32Array(n); gro = new Float64Array(n); order = new Float64Array(n); wx = new Float64Array(n); wy = new Float64Array(n); wz = new Float64Array(n); wr = new Float64Array(n); trs = new Float64Array(n * 10) }
  room(0)
  const kindOfObject = (o) => o.isGroup ? GROUP : o.isLOD ? LOD : o.isLightProbeGrid ? PROBES : o.isLight ? LIGHT : o.isSprite ? SPRITE : o.isMesh || o.isLine || o.isPoints ? DRAWN : PLAIN
  // (on its own, not made anew in each build(): V8 compiled each new one again)
  function walk(o, p, L, XS, P, E, was) { const i = L.length, x = o.__x || (o.__x = new X(o)); L.push(o); XS.push(x); was.push(x.at >= 0 && flat[x.at] === o && x.up === o.parent ? x.at : -1); x.up = o.parent; x.at = i; if (x.kind < 0) x.kind = kindOfObject(o); P.push(p); E.push(0); const c = o.children; for (let j = 0; j < c.length; j++) walk(c[j], i, L, XS, P, E, was); E[i] = L.length }
  function build() {
    const L = [], XS = [], P = [], E = [], was = []; built = speed.graph; root = speed.scene
    walk(root, -1, L, XS, P, E, was); const a = { hide, calm, cull, cast, inm, mask, sg, jn, gro, wx, wy, wz, wr, trs }; N = L.length; flat = speed.flat = L; xs = XS; room(N); end.set(E); par.set(P); stats.builds = (stats.builds || 0) + 1; stats.objects = N
    for (let i = 0; i < N; i++) { const w = was[i]; kind[i] = xs[i].kind
      if (w >= 0) { hide[i] = a.hide[w]; calm[i] = a.calm[w]; cull[i] = a.cull[w]; cast[i] = a.cast[w]; inm[i] = a.inm[w]; mask[i] = a.mask[w]; sg[i] = a.sg[w]; jn[i] = a.jn[w]; gro[i] = a.gro[w]; wx[i] = a.wx[w]; wy[i] = a.wy[w]; wz[i] = a.wz[w]; wr[i] = a.wr[w]; for (let k = 0; k < 10; k++) trs[i * 10 + k] = a.trs[w * 10 + k] }
      else { hide[i] = L[i].visible === false ? 1 : 0; jn[i] = -1; for (let k = 0; k < 10; k++) trs[i * 10 + k] = NaN; renew(i, L[i]) } }
    chosen = false }
  const list = () => { if (built !== speed.graph || root !== speed.scene) build() }
  const known = (o, x) => x.at >= 0 && flat[x.at] === o
  function flag(o, x) { if (!known(o, x)) return; const i = x.at; hide[i] = o.visible === false ? 1 : 0; calm[i] = 0; const c = kind[i] === DRAWN && o.castShadow === true && o.geometry ? 1 : 0; if (c === 1) sg[i] = look(o); cast[i] = c }
  function wake(o, x) { if (known(o, x)) calm[x.at] = 0 }
  const maskOf = (o) => o.layers !== undefined ? o.layers.mask : 0
  function remask() { if (masksSeen === speed.masks) return; masksSeen = speed.masks; for (let i = 0; i < N; i++) mask[i] = maskOf(flat[i]) }

  let cx = 0, cy = 0, cz = 0, cr = 0
  function ball(o) {   // the round hull of a mesh, in the city
    let s = o.boundingSphere; if (s === undefined) { const g = o.geometry; s = g.boundingSphere; if (s === null) { g.computeBoundingSphere(); s = g.boundingSphere } } else if (s === null) { o.computeBoundingSphere(); s = o.boundingSphere }
    const e = o.matrixWorld.elements, c = s.center, x = c.x, y = c.y, z = c.z; cx = e[0] * x + e[4] * y + e[8] * z + e[12]; cy = e[1] * x + e[5] * y + e[9] * z + e[13]; cz = e[2] * x + e[6] * y + e[10] * z + e[14]
    const a = e[0] * e[0] + e[1] * e[1] + e[2] * e[2], b = e[4] * e[4] + e[5] * e[5] + e[6] * e[6], d = e[8] * e[8] + e[9] * e[9] + e[10] * e[10]; cr = s.radius * Math.sqrt(a > b ? (a > d ? a : d) : b > d ? b : d) }
  // what main.js asks of a caster before every frame: is it still the same thing at the same place?
  let ha = 0; const mix = (v) => { ha = Math.imul(ha ^ (v | 0), 0x01000193); ha ^= ha >>> 15 }
  function look(o) { ha = 0x811c9dc5; const g = o.geometry, p = g.attributes.position, e = o.matrixWorld.elements; mix(o.id); mix(g.id); mix(p ? p.version : -1); mix(g.index ? g.index.version : -1); mix(g.drawRange.start); mix(Math.min(g.drawRange.count, 2e9)); if (o.isInstancedMesh === true) { mix(o.count); mix(o.instanceMatrix.version) }
    mix(e[12] * 256); mix(e[13] * 256); mix(e[14] * 256); mix(e[0] * 4096); mix(e[5] * 4096); mix(e[10] * 4096); return ha }
  function renew(i, o) {   // the numbers of one object again; true = they were right
    let same = true; const mk = maskOf(o), cl = o.frustumCulled === false ? 0 : 1, k = kind[i]; if (mask[i] !== mk) { mask[i] = mk; same = false } if (cull[i] !== cl) { cull[i] = cl; same = false }
    if (k === DRAWN) { if (o.geometry) { ball(o); if (!(wx[i] === cx && wy[i] === cy && wz[i] === cz && wr[i] === cr)) { wx[i] = cx; wy[i] = cy; wz[i] = cz; wr[i] = cr; same = false } }
      const c = o.castShadow === true && o.geometry ? 1 : 0; if (cast[i] !== c) { cast[i] = c; same = false } if (c === 1) { const h = look(o); if (sg[i] !== h) { sg[i] = h; same = false } }
      if (jn[i] > 0 && !ONE.right(jn[i], o)) { jn[i] = -1; same = false } }
    else if (k === GROUP) gro[i] = o.renderOrder
    return same }

  // three.js: every matrix of every object made again in each frame. Here: only where the place, the turn or the size is another one
  function world(all) {
    list(); const now = performance.now(); if (!open || now - lastWorld > 500) all = true; if (away) { away = false; all = true; trs.fill(NaN) }   // (the old way drew in between: what stands in `trs` is not what the matrices were made from)
    lastWorld = now; open = true; tick++; let news = 0
    for (let i = 0; i < N; i++) { const p = par[i], pf = p >= 0 && chg[p] === 1; if (!pf && calm[i] >= LIMIT && all !== true && ((i + tick) & TURN) !== 0) { chg[i] = 0; continue }
      const o = flat[i], x = xs[i]; let f = pf
      if (x.own) { const c = o.children; o.children = NONE; try { o.updateMatrixWorld(f) } finally { o.children = c } if (o.matrixAutoUpdate) f = true }
      else { if (o.matrixAutoUpdate === true) { const a = o.position, b = o.quaternion, s = o.scale, t = i * 10
          if (trs[t] !== a.x || trs[t + 1] !== a.y || trs[t + 2] !== a.z || trs[t + 3] !== b._x || trs[t + 4] !== b._y || trs[t + 5] !== b._z || trs[t + 6] !== b._w || trs[t + 7] !== s.x || trs[t + 8] !== s.y || trs[t + 9] !== s.z || o.pivot) { trs[t] = a.x; trs[t + 1] = a.y; trs[t + 2] = a.z; trs[t + 3] = b._x; trs[t + 4] = b._y; trs[t + 5] = b._z; trs[t + 6] = b._w; trs[t + 7] = s.x; trs[t + 8] = s.y; trs[t + 9] = s.z; o.updateMatrix() } }
        if (f || o.matrixWorldNeedsUpdate === true) { if (o.matrixWorldAutoUpdate === true) { if (o.parent === null) o.matrixWorld.copy(o.matrix); else o.matrixWorld.multiplyMatrices(o.parent.matrixWorld, o.matrix) } o._$moved = false; f = true } }
      chg[i] = f ? 1 : 0; const same = renew(i, o); if ((f || !same) && calm[i] >= LIMIT) news++
      if (f || !same || p <= 0 || cull[i] === 0) calm[i] = 0; else if (calm[i] < LIMIT) calm[i]++ }
    return news }
  // the picture rests: one look at everything, a last frame if something was missed
  const idle = () => { if (!open || performance.now() - lastWorld < 200 || globalThis.__v2?.flow?.()?.active === true) return false;   // (opus/flow.js draws a picture in parts: on a slow computer this look at everything ran up to three times inside one, 13 to 94 ms each, and the next picture did it again anyway)
    const n = world(true); open = false; return n > 0 }

  // are the corner lists on the card the present ones?
  function same(o, g, x) { const t = g.__gi; if (t === undefined || t.ok !== true || t.gv !== g.__gv) return false
    if (o.isInstancedMesh === true) { const a = o.instanceMatrix, c = o.instanceColor; if (x.im !== a || x.iv !== a.version || x.ic !== (c !== null ? c.version : -1)) return false }
    return o.isSkinnedMesh !== true }
  function upload(o, x) { const g = objects.update(o); if (g.__gv === undefined) g.__gv = 0; const t = g.__gi; if (t === undefined || t.gv !== g.__gv) g.__gi = new Gi(g, t); else t.ok = true; if (o.isInstancedMesh === true) { x.im = o.instanceMatrix; x.iv = x.im.version; x.ic = o.instanceColor !== null ? o.instanceColor.version : -1 } return g }

  const F6 = new Float64Array(24)
  const planes = (frustum) => { for (let i = 0; i < 6; i++) { const p = frustum.planes[i]; F6[i * 4] = p.normal.x; F6[i * 4 + 1] = p.normal.y; F6[i * 4 + 2] = p.normal.z; F6[i * 4 + 3] = p.constant } }
  const inside = (i) => { const x = wx[i], y = wy[i], z = wz[i], r = -wr[i]; for (let j = 0; j < 24; j += 4) if (F6[j] * x + F6[j + 1] * y + F6[j + 2] * z + F6[j + 3] < r) return false; return true }

  function project(camera, R) { R.turn = (R.turn | 0) + 1   // (three.js fills the same list again for the next picture of this scene: flow.js looks at the number before each part of a picture that it holds)
    list(); remask(); colours(); const mirror = camera.userData.waterMirror === true; ONE.open((mirror ? 'mirror ' : 'city ') + colorSpace + tone, R, mirror)
    const rs = I.renderState(), S = I.screen.elements, cm = camera.layers.mask, sort = renderer.sortObjects, eye = camera.matrixWorld.elements, ex = eye[12], ey = eye[13], ez = eye[14]; planes(I.frustum); const veil = speed.veil && !mirror ? speed.veil(camera) : null   // (while somebody drives, drive-veil.js: what stands wholly behind the houses beside the street is left out)
    for (let i = 0; i < N;) { if (hide[i] === 1) { i = end[i]; continue }
      const k = kind[i], p = par[i]; let go = p < 0 ? 0 : order[p]; if (k !== PLAIN && (mask[i] & cm) !== 0) {
        if (k === DRAWN) { if (cull[i] === 0 || inside(i) && (veil === null || !veil(flat[i]))) { const x0 = wx[i], y0 = wy[i], z0 = wz[i], far = Math.sqrt((x0 - ex) * (x0 - ex) + (y0 - ey) * (y0 - ey) + (z0 - ez) * (z0 - ez)), z = sort ? S[2] * x0 + S[6] * y0 + S[10] * z0 + S[14] : 0
          if (jn[i] < 0) jn[i] = ONE.enter(flat[i]); let how = jn[i] > 0 && go === 0 ? ONE.take(jn[i], far) : 0; if (how < 0) { jn[i] = ONE.enter(flat[i]); how = jn[i] > 0 ? ONE.take(jn[i], far) : 0 }
          if (how !== 1 && how !== 3) { const o = flat[i], x = xs[i], g = o.geometry, m = o.material; if (how === 0 && !same(o, g, x)) upload(o, x)
            if (Array.isArray(m)) { const G = g.groups; for (let j = 0; j < G.length; j++) { const mm = m[G[j].materialIndex]; if (mm && mm.visible) { const it = R.push(o, g, mm, go, z, G[j], camera); it.far = far; it.one = 0 } } } else if (m.visible) { const it = R.push(o, g, m, go, z, null, camera); it.far = far; it.one = how === 2 ? jn[i] : 0 } } } }
        else if (k === GROUP) go = gro[i]
        else { const o = flat[i]
          if (k === LIGHT) { rs.pushLight(o); if (o.castShadow) rs.pushShadow(o) }
          else if (k === LOD) { if (o.autoUpdate === true) o.update(camera) }
          else if (k === PROBES) rs.pushLightProbeGrid(o)
          else if (k === SPRITE && (!o.frustumCulled || o.intersectsFrustum(I.frustum))) { const w = o.matrixWorld.elements, g = objects.update(o); if (o.material.visible) { const it = R.push(o, g, o.material, go, S[2] * w[12] + S[6] * w[13] + S[10] * w[14] + S[14], null, camera); it.far = 0; it.one = 0 } } } }
      order[i] = go; i++ }
  }
  // main.js sorts solid things near to far by the middle of their hull (that distance is in the list already)
  const near = (a, b) => (a.groupOrder !== b.groupOrder ? a.groupOrder - b.groupOrder : a.renderOrder !== b.renderOrder ? a.renderOrder - b.renderOrder : a.far - b.far || a.id - b.id)
  function sort(R, opaque, clear) { if (!speed.nearFirst || opaque === null || clear !== null) return false; R.sort(near, clear); return true }

  // ── the sun's map: the same walk as three.js's own, over the flat list
  function shadow(camera, light, sun, type, frustum, depthOf) {
    list(); remask(); const map = sun, batches = [], some = chosen; begin(light, null); planes(frustum); const cm = camera.layers.mask; ONE.openShadow((o, m) => depthOf(o, m, map, type))
    for (let i = 0; i < N;) { if (hide[i] === 1) { i = end[i]; continue }
      if (cast[i] === 1 && (!some || take[i] === 1) && (mask[i] & cm) !== 0 && (cull[i] === 0 || inside(i))) { if (jn[i] < 0) jn[i] = ONE.enter(flat[i])
        if (jn[i] === 0 || !ONE.cast(jn[i])) { const o = flat[i], g = o.geometry, x = xs[i], m = o.material; if (!same(o, g, x)) upload(o, x)
          if (Array.isArray(m)) { const G = g.groups; for (let j = 0; j < G.length; j++) { const mm = m[G[j].materialIndex]; if (mm && mm.visible) one1(o, g, mm, G[j], x) } } else if (m.visible) one1(o, g, m, null, x) } }
      i++ }
    for (const b of batches) { const o = b[0].o; if (ready(b[0].x.shadow, o, o.geometry, b[0].dm)) { stats.fast++; for (const e of b) { hook(e.o, e.dm, 0); span(e.x.shadow); hook(e.o, e.dm, 1) } sendSpans(o) } else for (const e of b) { hook(e.o, e.dm, 0); slow(e.x, 'shadow', e.o, e.o.geometry, e.dm, null); hook(e.o, e.dm, 1) } }
    if (cam !== light || sc !== null) begin(light, null); ONE.castAll(view); if (some) { inm.set(take); expect = true; chosen = false }
    function hook(o, dm, k) { if (k === 0) { if (o.onBeforeShadow !== OBS) o.onBeforeShadow(renderer, o, camera, light, o.geometry, dm, null) } else if (o.onAfterShadow !== OAS) o.onAfterShadow(renderer, o, camera, light, o.geometry, dm, null) }
    function one1(o, g, m, group, x) { if (group === null && waits(x, 4)) { renderer.waitless.shade = true; return } const dm = depthOf(o, m, map, type), d = x.shadow
      if (group === null && d !== null && d.m === dm && d.g === g && d.gv === g.__gv && joins(d, o)) { let b = batches.find((q) => q[0].x.shadow.mr === d.mr); if (b === undefined) batches.push(b = []); b.push({ o, x, dm }); return }
      if (o.onBeforeShadow !== OBS) { o.onBeforeShadow(renderer, o, camera, light, g, dm, group); epoch++ } if (cam !== light) begin(light, null)
      if (!quick(group === null ? x.shadow : null, o, g, dm, group)) slow(x, 'shadow', o, g, dm, group)
      if (o.onAfterShadow !== OAS) o.onAfterShadow(renderer, o, camera, light, g, dm, group) }
  }

  // ── main.js asks before every frame whether the sun's map is still right: the same questions, over the flat list
  function signature() { list(); let a = 0x811c9dc5, b = 0; for (let i = 0; i < N;) { if (hide[i] === 1) { i = end[i]; continue } if (cast[i] === 1) { const h = sg[i]; a = Math.imul(a ^ h, 0x01000193); b = (b + Math.imul(h, 0x9e3779b1)) | 0 } i++ } return a + ':' + b }
  // A caster that the view needs and the map does not have makes main.js draw the whole map again. So a redraw also takes the casters a
  // bit outside the view (WIDE_M metres and WIDE of the way to them): then the next metres and degrees of a flight need no new map. Such a
  // caster only shades what is off the screen, the picture is the same. (`take`: the casters for a redraw now; the third list stays empty.)
  const WIDE_M = 60, WIDE = .14
  function casters(frustum, margin, sunDir, inMap, needed) { list(); planes(frustum); let missing = false; const dx = sunDir.x, dy = sunDir.y, dz = sunDir.z
    if (inMap !== mapSeen) { mapSeen = inMap; if (expect) expect = false; else for (let i = 0; i < N; i++) inm[i] = inMap.has(flat[i]) ? 1 : 0 } take.fill(0); chosen = true
    const sx = F6[0] + F6[4] + F6[8] + F6[12], sy = F6[1] + F6[5] + F6[9] + F6[13], sz = F6[2] + F6[6] + F6[10] + F6[14], front = F6[16] * sx + F6[17] * sy + F6[18] * sz > 0 ? 16 : 20   // (the plane in front of the lens looks the way the four sides open)
    for (let i = 0; i < N;) { if (hide[i] === 1) { i = end[i]; continue }
      if (cast[i] === 1) { let need = true, close = true
        if (cull[i] === 1) { const cx = wx[i], cy = wy[i], cz = wz[i], r = wr[i] + margin, k = Math.max(0, cy + r) / dy, x1 = cx - dx * k, y1 = cy - dy * k, z1 = cz - dz * k, ax = Math.min(cx, x1) - r, ay = Math.min(cy, y1) - r, az = Math.min(cz, z1) - r, bx = Math.max(cx, x1) + r, by = Math.max(cy, y1) + r, bz = Math.max(cz, z1) + r
          const deep = F6[front] * (F6[front] > 0 ? bx : ax) + F6[front + 1] * (F6[front + 1] > 0 ? by : ay) + F6[front + 2] * (F6[front + 2] > 0 ? bz : az) + F6[front + 3], room = WIDE_M + Math.max(0, deep) * WIDE
          for (let j = 0; j < 24; j += 4) { const v = F6[j] * (F6[j] > 0 ? bx : ax) + F6[j + 1] * (F6[j + 1] > 0 ? by : ay) + F6[j + 2] * (F6[j + 2] > 0 ? bz : az) + F6[j + 3]; if (v < 0) { need = false; if (v < (j < 16 ? -room : -WIDE_M)) { close = false; break } } } }
        if (need && inm[i] === 0) missing = true; if (close) { take[i] = 1; needed.push(flat[i]) } }
      i++ }
    return missing }

  const F = { ready: (s) => { if (!speed.on) { if (s === speed.scene) away = true; return false } return s === speed.scene && s !== null && s.overrideMaterial === null && renderer.localClippingEnabled === false }, world, project, sort, draw, parts, girth: size, shadow, note, end: () => { I.forget(); cam = null; want = null }, signature, casters, flag, wake, idle, free: ONE.free, get list() { list(); return flat }, get size() { return N } }
  // main.js, labels.js and maplite.js ask for the size of the canvas several times in a frame, between two changes of the names on the page:
  // then the browser must lay out the whole page again for the same answer. Here it is asked once in a piece of script.
  const box = renderer.domElement; if (speed.box !== box && typeof Element !== 'undefined') { speed.box = box; for (const k of ['clientWidth', 'clientHeight']) { const real = Object.getOwnPropertyDescriptor(Element.prototype, k).get; let v = 0, asked = false; const old = () => { asked = false }
      Object.defineProperty(box, k, { configurable: true, get() { if (!speed.on) return real.call(this); if (!asked) { asked = true; queueMicrotask(old); v = real.call(this) } return v } }) } }
  if (!speed.timer) speed.timer = setInterval(() => { if (speed.on && speed.scene && speed.F.idle()) globalThis.__v2?.redraw?.() }, 250)
  speed.F = F; speed.I = I; return F
}
if (SPEED) globalThis.__opusSpeed = install
