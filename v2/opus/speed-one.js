// Many buildings in one draw (part of opus/speed.js; window.__v2speed.join = false switches it off at any moment).
//
// The photo-made buildings (light.js) are lists of small flat surfaces, one record for each. Every building has its own lists, its own
// place and its own material, so every building was four draws of its own (walls, glass, lights, panes): 650 of the 1,000 draws of a view
// over downtown. But their programs are the same few. Here the records of all buildings lie in one store on the card (instead of, not
// besides, the lists of each building), and the card draws all buildings of one program with one call (WEBGL_multi_draw): the same
// records, the same numbers, the same program text; only where a corner is READ from is another place.
//   for each building: its place (the same three matrices three.js makes for it, made here in the same way), where its records begin,
//   how far it is faded, its lamps  ->  a small block that is sent once in a pass (QJ).
// Nothing is left out or made simpler. A building that does not fit (another kind of list, values of its own) is drawn as before.
import * as THREE from 'three'
import { CUT, scaleStep } from './light.js'
import { lean } from './lean.js'
import { LATE } from './pace.js'

let WINDOW = 2048, MOST = 128; const STEP = 16                       // numbers of four for each building, for each call (32 KB), buildings in a call
const CORNER = '(qK < 1.5 ? (qK < .5 ? qP0 : qP1) : (qK < 2.5 ? qP2 : qP3))', MAIN = /void\s+main\s*\(\s*(?:void)?\s*\)\s*\{/
export const MANY = new Set(['qR', 'qN', 'qF', 'qT', 'qj'])                      // what the stores bring

// which target is read from now? To ask the card for it made the page wait until the card had done all its work (up to 1.7 s in Chrome on Windows), so it is written down here
function readsFrom(gl) { return gl.__reads === undefined ? null : gl.__reads }
export function noteReads(gl) { if (gl.__notes) return; gl.__notes = true; gl.__reads = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING); const bind = gl.bindFramebuffer; gl.bindFramebuffer = function (t, f) { if (t !== gl.DRAW_FRAMEBUFFER) gl.__reads = f; return bind.call(gl, t, f) } }

// ── a store on the card: layers of W x H texels, it grows by layers and keeps what it holds
class Store {
  constructor(c, inner, format, type, W, H, per) { Object.assign(this, { c, inner, format, type, W, H, per, tex: null, layers: 0, free: [], used: 0 }); this.bytes = { [c.gl.RGBA16I]: 8, [c.gl.RG16UI]: 4, [c.gl.RGBA32F]: 16 }[inner] }
  grow(layers) { const { gl, state } = this.c, t = gl.createTexture(), G = gl.TEXTURE_2D_ARRAY; state.bindTexture(G, t, gl.TEXTURE0 + this.c.unit)
    gl.texParameteri(G, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(G, gl.TEXTURE_MAG_FILTER, gl.NEAREST); gl.texParameteri(G, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(G, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); gl.texStorage3D(G, 1, this.inner, this.W, this.H, layers)
    if (this.tex) { const was = readsFrom(gl), f = gl.createFramebuffer(); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, f)
      for (let l = 0; l < this.layers; l++) { gl.framebufferTextureLayer(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, this.tex, 0, l); gl.copyTexSubImage3D(G, 0, 0, 0, l, 0, 0, this.W, this.H) }
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, was); gl.deleteFramebuffer(f); gl.deleteTexture(this.tex) }
    const per = this.W * this.H; this.give(this.layers * per, (layers - this.layers) * per); this.tex = t; this.layers = layers }
  give(at, n) { const F = this.free; let i = 0; while (i < F.length && F[i][0] < at) i++; F.splice(i, 0, [at, n]); if (i + 1 < F.length && F[i][0] + F[i][1] === F[i + 1][0]) { F[i][1] += F[i + 1][1]; F.splice(i + 1, 1) } if (i > 0 && F[i - 1][0] + F[i - 1][1] === F[i][0]) { F[i - 1][1] += F[i][1]; F.splice(i, 1) } }
  // room for n texels, the first at a multiple of `per`
  room(n, more) { n = Math.ceil(n / this.per) * this.per; const find = () => { for (let i = 0; i < this.free.length; i++) { const f = this.free[i]; if (f[1] >= n) { const at = f[0]; f[0] += n; f[1] -= n; if (!f[1]) this.free.splice(i, 1); this.used += n; return at } } return -1 }
    let at = find(); if (at < 0) { this.grow(this.layers + Math.max(more, Math.ceil(n / (this.W * this.H)))); at = find() } return { at, n } }
  drop(r) { this.give(r.at, r.n); this.used -= r.n }
  // the numbers back from the card (lean.js), `parts` of them for a texel
  get(at, A, parts) { const { gl, state } = this.c, W = this.W, L = W * this.H, whole = this.inner !== gl.RGBA32F, was = readsFrom(gl), f = gl.createFramebuffer(), T = !whole ? Float32Array : this.inner === gl.RGBA16I ? Int32Array : Uint32Array; let n = Math.ceil(A.length / parts), o = 0
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, f); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); try { while (n > 0) { const l = Math.floor(at / L), y = Math.floor(at % L / W), x = at % W, h = x || n < W ? 1 : Math.min(this.H - y, Math.floor(n / W)), w = h > 1 || !x && n >= W ? W : Math.min(n, W - x), k = w * h, b = new T(k * 4)
      gl.framebufferTextureLayer(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, this.tex, 0, l); gl.readPixels(x, y, w, h, whole ? gl.RGBA_INTEGER : gl.RGBA, !whole ? gl.FLOAT : T === Int32Array ? gl.INT : gl.UNSIGNED_INT, b)
      for (let i = 0; i < k; i++) for (let p = 0; p < parts; p++) { const q = (o + i) * parts + p; if (q < A.length) A[q] = b[i * 4 + p] } at += k; o += k; n -= k } } finally { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, was); gl.deleteFramebuffer(f) } }
  // the same without waiting (lean.js card): the numbers go into a buffer on the card first, and come from there when the card is done
  later(at, C, n, parts) { const { gl } = this.c, W = this.W, L = W * this.H, whole = this.inner !== gl.RGBA32F, T = !whole ? Float32Array : this.inner === gl.RGBA16I ? Int32Array : Uint32Array, all = Math.ceil(n / parts)
    return lean.card(gl, (b) => { const was = readsFrom(gl), f = gl.createFramebuffer(); let m = all, o = 0; gl.bindFramebuffer(gl.READ_FRAMEBUFFER, f); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, b); gl.bufferData(gl.PIXEL_PACK_BUFFER, all * 16, gl.STREAM_READ)
      try { while (m > 0) { const l = Math.floor(at / L), y = Math.floor(at % L / W), x = at % W, h = x || m < W ? 1 : Math.min(this.H - y, Math.floor(m / W)), w = h > 1 || !x && m >= W ? W : Math.min(m, W - x), k = w * h
        gl.framebufferTextureLayer(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, this.tex, 0, l); gl.readPixels(x, y, w, h, whole ? gl.RGBA_INTEGER : gl.RGBA, !whole ? gl.FLOAT : T === Int32Array ? gl.INT : gl.UNSIGNED_INT, o * 16); at += k; o += k; m -= k } }
      finally { gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, was); gl.deleteFramebuffer(f) } }, new T(all * 4)).then((b) => { if (parts === 4 && b.length === n) return new C(b); const A = new C(n); for (let i = 0; i < all; i++) for (let p = 0; p < parts; p++) { const q = i * parts + p; if (q < n) A[q] = b[i * 4 + p] } return A }) }
  put(at, A, parts) {   // A: the numbers, `parts` of them for a texel
    const { gl, state } = this.c, G = gl.TEXTURE_2D_ARRAY, W = this.W, L = W * this.H; let n = A.length / parts, o = 0; state.bindTexture(G, this.tex, gl.TEXTURE0 + this.c.unit); state.activeTexture(gl.TEXTURE0 + this.c.unit); this.c.plain()   // (three.js does not make the place the present one if the picture is there already)
    while (n > 0) { const l = Math.floor(at / L), y = Math.floor(at % L / W), x = at % W, h = x || n < W ? 1 : Math.min(this.H - y, Math.floor(n / W)), w = h > 1 || !x && n >= W ? W : Math.min(n, W - x)
      gl.texSubImage3D(G, 0, x, y, l, w, h, 1, this.format, this.type, A, o * parts); const k = w * h; at += k; o += k; n -= k } }
}

// ── the small tables of light.js (normals, colours, patterns): all its pictures in one, side by side
// To grow, a store is made new, bigger, and copied: for that moment it is on the card twice. With 1,321 buildings (18.6 million surfaces, 36.4 layers, 41 with the gaps) and one layer more
// each time that was 37 copies in a load and at the end 1.3 GB at once: a card with 4 GB lost the picture. So the first size holds the whole city. (?storefirst=4: as before)
const FIRST = Math.max(4, +(new URLSearchParams(globalThis.location?.search ?? '').get('storefirst') || 42))
const WIDE = 256, TW = 4096
// (28 Dec) With 1,321 own models the tables have up to 530 pages, and 4096 rows hold only 256. Every building after that was drawn alone, from lists of its own: 351 MB of records lay on the card twice.
// So the first size holds the whole city (151 MB in place of 67), and it may grow on to what the card allows. (?tablerows=4096: as before)
const ROWS = +(new URLSearchParams(globalThis.location?.search ?? '').get('tablerows') || 0), FIRST_H = ROWS || 9216
class Tables {
  constructor(c) { this.c = c; this.tex = null; this.H = 0; this.most = Math.min(ROWS || 16384, c.gl.getParameter(c.gl.MAX_TEXTURE_SIZE)); this.high = new Int32Array(TW / WIDE); this.empty = []; this.all = new Set() }
  grow(H) { const { gl, state } = this.c, t = gl.createTexture(), G = gl.TEXTURE_2D; state.bindTexture(G, t, gl.TEXTURE0 + this.c.unit)
    gl.texParameteri(G, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(G, gl.TEXTURE_MAG_FILTER, gl.NEAREST); gl.texParameteri(G, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(G, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); gl.texStorage2D(G, 1, gl.RGBA8, TW, H)
    if (this.tex) { const was = readsFrom(gl), f = gl.createFramebuffer(); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, f); gl.framebufferTexture2D(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, G, this.tex, 0); gl.copyTexSubImage2D(G, 0, 0, 0, 0, 0, TW, this.H); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, was); gl.deleteFramebuffer(f); gl.deleteTexture(this.tex) }
    this.tex = t; this.H = H }   // (copied on the card: the page has let its own copies go, lean.js)
  get(e, A) { const { gl } = this.c, was = readsFrom(gl), f = gl.createFramebuffer(); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, f); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); try { gl.framebufferTexture2D(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.tex, 0); gl.readPixels(e.x, e.y, WIDE, e.h, gl.RGBA, gl.UNSIGNED_BYTE, A) } finally { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, was); gl.deleteFramebuffer(f) } }
  put(p) {   // -> where the picture lies; it is sent again when it has changed
    let e = p.__qp; if (e === undefined || e.of !== this) { const h = p.image.height; let i = this.empty.findIndex((q) => q.h === h), at
      if (i >= 0) at = this.empty.splice(i, 1)[0]; else { i = 0; for (let k = 1; k < this.high.length; k++) if (this.high[k] < this.high[i]) i = k; while (this.high[i] + h > this.H) { if (this.H >= this.most) return null; this.grow(Math.min(this.most, this.H ? this.H + 1024 : FIRST_H)) } at = { x: i * WIDE, y: this.high[i], h }; this.high[i] += h }
      e = p.__qp = { of: this, p, x: at.x, y: at.y, h, seen: -1 }; this.all.add(e); const gone = () => { p.removeEventListener('dispose', gone); this.all.delete(e); if (p.__qp === e) p.__qp = undefined; this.empty.push(at) }; p.addEventListener('dispose', gone) }
    if (e.seen !== p.version) this.send(e); return e }
  send(e) { e.seen = e.p.version; const { gl, state } = this.c; state.bindTexture(gl.TEXTURE_2D, this.tex, gl.TEXTURE0 + this.c.unit); this.c.plain(); state.activeTexture(gl.TEXTURE0 + this.c.unit); gl.texSubImage2D(gl.TEXTURE_2D, 0, e.x, e.y, WIDE, e.h, gl.RGBA, gl.UNSIGNED_BYTE, e.p.image.data); const v = e.seen; lean.table(e.p, (A) => this.get(e, A), () => e.p.__qp === e && e.seen === v) }
  fresh() { for (const e of this.all) if (e.seen !== e.p.version) this.send(e) }
}

export function one(E) {
  const { speed, stats, I, gl, state, MD, HOOK, LIT, FOGU, STD, X, words, ready, slow, stale, refresh, hooked } = E, { renderer } = I, MP = THREE.Material.prototype, O3 = THREE.Object3D.prototype
  if (gl.getParameter(gl.MAX_UNIFORM_BLOCK_SIZE) < WINDOW * 16) { WINDOW = 1024; MOST = WINDOW / STEP }   // (a Mac gives 16 KB: half as many buildings in a call; opus/warm.js changes its texts in the same way)
  const can = MD !== null && gl.getParameter(gl.MAX_UNIFORM_BLOCK_SIZE) >= WINDOW * 16 && gl.getExtension('EXT_color_buffer_float') !== null && speed.pins.length > 8
  const units = can ? [speed.pins.pop(), speed.pins.pop(), speed.pins.pop(), speed.pins.pop()] : [0, 0, 0, 0], c = { gl, state, unit: units[0], plain: () => { state.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); state.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); state.pixelStorei(gl.UNPACK_ALIGNMENT, 1) } }
  const WANT = new URLSearchParams(globalThis.location?.search ?? '').get('stripcover') !== '0', cover = () => WANT && !!gl.getContextAttributes()?.antialias   // (only where edges are smoothed: 4 samples in each dot. Asked late: main.js answers for the lens only after the start)
  // corners: 4 texels a record (x y z shade), 512 K records in a layer; places in the tables: 1 texel; other numbers: a quarter, 1, 3 or 5 texels
  const R = new Store(c, gl.RGBA16I, gl.RGBA_INTEGER, gl.SHORT, 4096, 512, 64 * 4), Nn = new Store(c, gl.RG16UI, gl.RG_INTEGER, gl.UNSIGNED_SHORT, 4096, 128, 64), Fl = new Store(c, gl.RGBA32F, gl.RGBA, gl.FLOAT, 1024, 256, 1), T = new Tables(c)
  const own = stats.one = { groupN: 0, buildings: 0, records: 0, enrolled: 0, enrolMs: 0, fillMs: 0, renewed: 0, calls: 0, kept: {}, store: () => [R, Nn, Fl].reduce((n, s) => n + s.layers * s.W * s.H * s.bytes, TW * T.H * 4), layers: () => [R.layers, Nn.layers, Fl.layers, T.H, R.used, Fl.used], groups: () => [...passes.values(), shade].map((p) => p.name + ': ' + p.groups.map((g) => g.name + ' ' + g.n + '/' + g.L.length).join(', ')) }
  const ext = [0, 1, 2, 3].map(() => new THREE.ExternalTexture(null)), wrap = () => { ext[0].sourceTexture = R.tex; ext[1].sourceTexture = Nn.tex; ext[2].sourceTexture = Fl.tex; ext[3].sourceTexture = T.tex }
  const no = (why) => { own.kept[why] = (own.kept[why] || 0) + 1; return 0 }

  // ── the buildings' parts: one place (slot) for each mesh
  const slots = [null], spare = [], buildings = new WeakMap(); let W = new Float64Array(16 * 256)
  class Slot { constructor(o, s) { const g = o.geometry; this.o = o; this.s = s; this.g = g; this.gv = g.__gv; this.m = real(o.material); this.w = -1; this.v = -1; this.rs = o.receiveShadow; this.n = 0; this.pd = null; this.pv = 0; this.r = null; this.f = null; this.stride = 0; this.flats = []; this.lists = ''; this.pic = null; this.page = null; this.clear = false; this.of = null; this.G = null; this.Q = null; this.in = new Map(); this.q = []; this.far = 0; this.dead = false } }
  function enter(o) {   // -> the number of its place here; 0 = it is drawn as before
    const g = o.geometry; if (!can || !g || g.table === undefined || o.isMesh !== true) return 0
    const x = o.__x, was = x.one; if (was !== null && !was.dead) { if (right(was.s, o)) return was.s } if (x.oneNo === g && x.oneGv === g.__gv) return 0
    const t = performance.now(), S = fill(o); own.fillMs += performance.now() - t; if (S === null) { x.oneNo = g; x.oneGv = g.__gv; return 0 } x.one = S; return S.s }
  const real = (m) => m && !Array.isArray(m) && !Object.prototype.hasOwnProperty.call(m, 'uuid') ? Object.getPrototypeOf(m) : m   // (the water's mirror draws with twins that inherit from the real material)
  const cannot = (why) => { no(why); return null }
  function fill(o) {
    const g = o.geometry, m = real(o.material), A = g.attributes, e = o.matrixWorld.elements; if (g.__gv === undefined) g.__gv = 0
    if (Array.isArray(m) || m.isMeshStandardMaterial !== true || m.isMeshPhysicalMaterial === true || m.onBeforeRender !== MP.onBeforeRender || m.wireframe || m.alphaToCoverage || o.onBeforeRender !== O3.onBeforeRender || o.onAfterRender !== O3.onAfterRender || o.onBeforeShadow !== O3.onBeforeShadow || o.onAfterShadow !== O3.onAfterShadow || o.renderOrder !== 0 || g.groups.length > 0 || g.drawRange.start !== 0 || g.drawRange.count !== Infinity) return cannot('own ways')
    if (o.matrixWorld.determinantAffine() < 0 || e[3] !== 0 || e[7] !== 0 || e[11] !== 0 || e[15] !== 1) return cannot('mirrored')
    if (m.transparent === true && (m.side !== THREE.DoubleSide || m.forceSinglePass === true)) return cannot('clear, one side')
    const P = A.qP0 && A.qP0.data, L = A.qL; if (!P || !(P.array instanceof Int16Array) || P.stride !== 16 || !L || !(L.array instanceof Uint16Array) || L.itemSize !== 2) return cannot('other lists')
    let F = null; const flats = []; for (const k in A) { if (/^(qK|qP[0-3]|qL|normal)$/.test(k)) continue; const a = A[k]; if (!a.isInterleavedBufferAttribute || !(a.data.array instanceof Float32Array) || F !== null && F !== a.data || (a.offset & 3) + a.itemSize > 4) return cannot('list ' + k); F = a.data; flats.push([k, a.itemSize, a.offset]) }
    const n = g.instanceCount; if (!(n > 0) || n * 16 !== P.array.length || L.array.length !== n * 2) return cannot('count')
    const s = spare.length ? spare.pop() : slots.length, S = new Slot(o, s); slots[s] = S; if (s * 16 + 16 > W.length) { const b = new Float64Array(W.length * 2); b.set(W); W = b }
    S.n = n; if ((S.of = buildings.get(o.parent)) === undefined) buildings.set(o.parent, S.of = { L: [], now: 0 }); S.pd = P; S.pv = P.version; S.flats = flats; S.lists = flats.join(';'); S.clear = m.transparent === true; W.set(e, s * 16); S.cuts = g.cuts || null; if (S.cuts !== null) stands(S)
    S.r = R.room(n * 4, R.layers ? 2 : FIRST); const base = S.r.at / 4; R.put(S.r.at, P.array, 4); while (Nn.layers < R.layers) Nn.grow(R.layers); Nn.put(base, L.array, 2)   // (both stores hold the same number of records in a layer)
    if (F !== null) { const f = F.array, q = F.stride; let D = f; S.stride = q === 1 ? .25 : Math.ceil(q / 4); const w = S.stride * 4, all = Math.ceil(n * S.stride) * 4; if (q !== w || f.length !== all) { D = new Float32Array(all); for (let i = 0; i < n; i++) for (let k = 0; k < q; k++) D[i * w + k] = f[i * q + k] } S.f = Fl.room(all / 4, Fl.layers ? 2 : Math.ceil(FIRST / 2) + 1); Fl.put(S.f.at, D, 4) }
    const there = () => !S.dead; lean.stored(P, (o) => R.get(S.r.at, o, 4), there); lean.stored(L, (o) => Nn.get(S.r.at / 4, o, 2), there)
    if (F !== null) lean.stored(F, (o) => { const q = F.stride, w = S.stride * 4, D = new Float32Array(Math.ceil(n * S.stride) * 4); Fl.get(S.f.at, D, 4); for (let i = 0; i < n; i++) for (let k = 0; k < q; k++) o[i * q + k] = D[i * w + k] }, there); S.lists3 = [P, L, F]
    for (const t of o.children) { const Z = t.geometry && t.geometry.attributes.position, z = Z && Z.data; if (z && z !== P && z.array === P.array) lean.stored(z, Object.assign((o) => R.get(S.r.at, o, 4), { later: (C, n) => R.later(S.r.at, C, n, 4) }), there), S.lists3.push(z) }   // (the same numbers, for clicks)
    if (Fl.tex === null) Fl.grow(1); own.buildings++; own.records += n; wrap()
    const out = () => { g.removeEventListener('dispose', out); leave(S, true) }; g.addEventListener('dispose', out); return S }
  function leave(S, gone) { if (S.dead) return; if (!gone) for (const a of S.lists3) if (a !== null) void a.array; S.dead = true;   // (its lists come back from the store before the place is given away)
    out(S); R.drop(S.r); if (S.f) Fl.drop(S.f); slots[S.s] = null; spare.push(S.s); own.buildings--; own.records -= S.n }
  function out(S) { for (const [p, q] of S.in) { const G = q.G; if (q.jm) { q.jm.dispose(); q.jm = null } if (G !== null && --G.n === 0) { p.groups.splice(p.groups.indexOf(G), 1); G.jm.dispose() } else if (G !== null && G.rep === S) G.rep = null } S.in.clear(); S.q.length = 0 }
  // looked at from time to time: does it still stand there, is it still the same part?
  function right(s, o) { const S = slots[s]; if (S === null || S.o !== o) return false; const e = o.matrixWorld.elements, b = s * 16; for (let i = 0; i < 16; i++) if (W[b + i] !== e[i]) { W.set(e, b); if (S.cuts !== null) stands(S); break }
    if (S.g !== o.geometry || S.gv !== S.g.__gv || S.n !== S.g.instanceCount || S.pv !== S.pd.version || S.rs !== o.receiveShadow || o.renderOrder !== 0) { leave(S); return false } return true }

  // ── the program: the same text, but a corner is read from the stores
  let serial = 0; const SIZE = ['', 'float', 'vec2', 'vec3', 'vec4'], body = (t) => { const i = t.search(MAIN); if (i < 0) throw Error('no main'); return t.indexOf('{', i) + 1 }
  const BLOCK = `layout(std140) uniform QJ { highp vec4 qj[${WINDOW}]; };\n`
  // (The last row of the matrices comes from the block too, and a corner's number is divided with one step of correction, as the card does it
  // when it reads a list: so every sum is rounded like the sum of the single draw, and an edge falls on the same pixels.)
  function vary(m, S, shadow) {
    const j = Object.create(m); Object.defineProperty(j, 'id', { value: 1e9 + ++serial }); j._listeners = {}; j.extensions = { ...(m.extensions || {}), multiDraw: true }; if (S.clear && !shadow) j.forceSinglePass = true
    const top = 'uniform highp isampler2DArray qR; uniform highp usampler2DArray qN; uniform highp sampler2DArray qF;\n' + BLOCK + 'float qK; vec4 qPk; vec2 qL; ivec2 qO; mat4 qMV, qMM; mat3 qNM;\n#define modelViewMatrix qMV\n#define modelMatrix qMM\n#define normalMatrix qNM\n' + (shadow ? '' : 'flat varying float uFade; flat varying ivec2 qSd; flat varying float qSide;\n')
    let load = `\n{ int b = gl_DrawID * ${STEP}; vec4 a = qj[b], c = qj[b + 1], d = qj[b + 2], e = qj[b + 3]; vec4 z = qj[b + 11]; qMV = mat4(vec4(a.xyz, z.x), vec4(c.xyz, z.y), vec4(d.xyz, z.z), vec4(e.xyz, z.w)); int r = int(a.w) + gl_InstanceID, t = r * 4 + gl_VertexID; qK = float(gl_VertexID); vec4 whole = vec4(texelFetch(qR, ivec3(t & 4095, (t >> 12) & 511, t >> 21), 0)), part = whole * (1. / 32767.); part += ((whole - part * 32768.) + part) * (1. / 32767.); qPk = max(part, -1.);\n`
    if (!shadow) { load += `qL = vec2(texelFetch(qN, ivec3(r & 4095, (r >> 12) & 127, r >> 19), 0).xy); qO = ivec2(d.w, e.w); vec4 f = qj[b + 4], g = qj[b + 5], h = qj[b + 6], k = qj[b + 7]; qMM = mat4(vec4(f.xyz, z.x), vec4(g.xyz, z.y), vec4(h.xyz, z.z), vec4(k.xyz, z.w)); qNM = mat3(qj[b + 8].xyz, qj[b + 9].xyz, qj[b + 10].xyz); uFade = f.w; qSd = ivec2(g.w, h.w); qSide = k.w;\n`
      const at = (w) => `texelFetch(qF, ivec3(${w} & 1023, (${w} >> 10) & 255, ${w} >> 18), 0)`
      if (S.stride === .25) load += `int u = int(c.w * 4.) + gl_InstanceID, w = u >> 2; ${S.flats[0][0]} = ${at('w')}[u & 3];\n`
      else if (S.stride) load += `int u = int(c.w) + gl_InstanceID * ${S.stride}, w;\n` + [...new Set(S.flats.map((f) => f[2] >> 2))].map((q) => `w = u + ${q}; vec4 q${q}_ = ${at('w')};\n`).join('') + S.flats.map(([k, n, o]) => `${k} = q${o >> 2}_.${'xyzw'.slice(o & 3, (o & 3) + n)};\n`).join('') }
    load += '}\n'
    const prev = m.onBeforeCompile, key = m.customProgramCacheKey, names = new Map(S.flats.map((f) => [f[0], f[1]]))
    j.onBeforeCompile = (sh, r) => { prev.call(m, sh, r); const v0 = sh.vertexShader, f0 = sh.fragmentShader, text = () => { let v = v0, f = f0; const must = (a, b) => { if (!v.includes(a)) throw Error('not found: ' + a); v = v.split(a).join(b) }
      must('attribute float qK;', ''); must('attribute vec4 qP0, qP1, qP2, qP3;', ''); must(CORNER, 'qPk'); if (!shadow) { must('attribute vec2 qL;', ''); must('texelFetch(qT, ivec2(', 'texelFetch(qT, qO + ivec2(') } else if (v.includes('qT')) throw Error('a table in the shadow')
      v = v.replace(/vec4 qAt\(int i\) \{[^\n]*\n/, `vec4 qAt(int i) { int t = (int(qj[gl_DrawID * ${STEP}].w) + gl_InstanceID) * 4 + i; return vec4(texelFetch(qR, ivec3(t & 4095, (t >> 12) & 511, t >> 21), 0)) * (1. / 32767.); }\n`)   // (strips: shapes-dress.js)
      v = v.replace('high=shDots;', `high=qj[gl_DrawID * ${STEP} + 8].w;`)
      const left = new Set(names.keys()); v = v.replace(/attribute\s+(\w+)\s+([\w\s,]+);/g, (all, type, list) => { const L = list.split(',').map((x) => x.trim()); if (!L.every((x) => names.has(x) && SIZE[names.get(x)] === type)) return all; for (const x of L) left.delete(x); return `${type} ${L.join(', ')};` }); if (!shadow && left.size) throw Error('lists: ' + [...left])
      let i = body(v); v = top + v.slice(0, i) + load + v.slice(i)
      if (!shadow) { f = f.replace(/uniform\s+float\s+uFade\s*;/, 'flat varying float uFade;')
        if (/uniform\s+int\s+sdCount\s*;/.test(f)) f = f.replace(/uniform\s+vec4\s+sdAt\[[^\]]*\]\s*;/, BLOCK + 'flat varying ivec2 qSd;').replace(/uniform\s+vec3\s+sdRgb\[[^\]]*\]\s*;/, '').replace(/uniform\s+int\s+sdCount\s*;/, '').replace(/\bsdAt\[(\w+)\]/g, 'qj[qSd.y + $1 * 2]').replace(/\bsdRgb\[(\w+)\]/g, 'qj[qSd.y + $1 * 2 + 1].xyz').replace(/\bsdCount\b/g, 'qSd.x')
        if (S.clear) { f = 'flat varying float qSide;\n' + f; i = body(f); f = f.slice(0, i) + '\n if (gl_FrontFacing == (qSide < 1.5)) discard;\n' + f.slice(i) } }   // (1 = only its inside, 2 = only its outside)
      if (!shadow && cover()) f = f.replace('gl_FragColor.rgb*=vStrip.x;', '{ float a=vStrip.y*4., k=clamp(floor(a+.5),1.,4.); gl_FragColor=vec4(gl_FragColor.rgb*vStrip.z*(a<1.?.5+.5*a:min(a/k,1.5)),k*.25); }')
      return [v, f] }
      if (!shadow) { const pic = sh.uniforms.qT && sh.uniforms.qT.value; if (!pic || !pic.isTexture || pic.image.width !== WIDE) throw Error('no table'); S.pic = pic }
      j.holds = { fade: sh.uniforms.uFade || null, n: sh.uniforms.sdCount || null, at: sh.uniforms.sdAt || null, rgb: sh.uniforms.sdRgb || null }
      // (28 Dec) the text is made only when somebody reads it, and that is only a program that is not there yet: for most parts three.js finds the program by its key (LATE)
      let done = null; const read = (i) => ({ configurable: true, enumerable: true, get: () => (done || (done = text()))[i] }); if (LATE) Object.defineProperties(sh, { vertexShader: read(0), fragmentShader: read(1) }); else [sh.vertexShader, sh.fragmentShader] = text(); ext.forEach((t, k) => { sh.uniforms['qR qN qF qT'.split(' ')[k]] = { value: t } }) }
    j.customProgramCacheKey = () => key.call(m) + '|one ' + speed.gen + ' ' + S.lists + (shadow ? ' s' : S.clear ? ' c' : ''); return j }

  // one empty square stands for all: three.js makes the program and its values with it (a draw of nothing)
  const JG = new THREE.InstancedBufferGeometry(); JG.setIndex(new THREE.BufferAttribute(new Uint16Array([0, 1, 2, 2, 1, 3]), 1)); JG.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(12), 3)); JG.setDrawRange(0, 0); JG.instanceCount = 1; JG.boundingSphere = new THREE.Sphere(); JG.__gv = 0
  const JO = new THREE.Mesh(JG, new THREE.MeshBasicMaterial()); JO.name = 'many buildings'; JO.matrixAutoUpdate = false; const jx = new X(JO); let sent = false
  function make(jm, rs, p) {   // -> what speed.js remembers of a draw, or null
    if (!sent) { I.objects.update(JO); sent = true } bind(p, 0); JO.material = jm; JO.receiveShadow = rs; jx.main = null; const [cam, sc] = E.pass(); if (sc !== null) jm.onBeforeRender(renderer, sc, cam, JG, JO, null)
    slow(jx, 'main', JO, JG, jm, null); const d = jx.main; if (d === null) return null; const r = d.mr, ps = r.ps; if (ps.mv !== null || ps.nm !== null || ps.mm !== null || !ps.free) { no('matrices'); return null } if (ps.p.diagnostics !== undefined && ps.p.diagnostics.runnable === false) { no('program'); return null } if (stale(r, jm)) refresh(r, jm); if (sc !== null) { jm.onBeforeRender(renderer, sc, cam, JG, JO, null); hooked(r) } return d }   // (the values of this frame once more: its list of values is there only now)

  // ── a kind of picture (the city, the water's mirror, the sun's map): the parts sorted into groups that one call can draw
  let passN = 0; class Pass { constructor(name) { this.name = name; this.no = passN++; this.groups = []; this.fresh = []; this.all = []; this.pend = false; this.R = null; this.runs = []; this.calls = []; this.late = []; this.runAt = 0; this.D = new Float32Array(STEP * 4 * 128); this.at = 0; this.count = 0; this.sizes = new Int32Array(1024); this.ubo = null; this.held = 0 } }
  const passes = new Map(), shade = new Pass('shadow'); let now = null, depthOf = null
  function open(name, RL, mirror) { let p = passes.get(name); if (p === undefined) passes.set(name, p = new Pass(name)); now = p; p.R = RL; p.mirror = mirror; RL.opaque.__pass = RL.transparent.__pass = p; p.fresh.length = p.all.length = 0; p.pend = true; p.took = 0; p.short = false }
  function take(s, far) {   // 1 = it is drawn here, 2 = here, but in its turn among the clear things, 0 = as before, -1 = it is another part now
    if (speed.join === false) return 0; const S = slots[s]; if (S === null) return -1; const o = S.o, m = o.material, b = S.m
    if (o.geometry !== S.g || m !== b && !now.mirror || S.clear !== (b.transparent === true)) { leave(S); return -1 } if (S.w !== (b.__w | 0) || S.v !== b.version) { if (S.w !== -1) own.changed = (own.changed | 0) + 1; out(S); S.w = b.__w | 0; S.v = b.version }
    if (m.visible !== true) return 3
    const q = S.q[now.no]; S.far = far; if (q === undefined) { now.fresh.push(S); return S.clear ? 2 : 1 } if (q.G === null) { if (q.jm === null) return 0; if (q.tick === tickNow()) return 3; now.fresh.push(S); return S.clear ? 2 : 1 } if (S.clear) return 2; now.all.push(S); return 1 }
  const late = () => renderer.waitless || null, tickNow = () => { const w = late(); return w === null ? 0 : w.tick }, asked = new Map()   // (which kind of program was asked for in vain in this turn)
  const alike = (a, b) => { if (a === b) return true; if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object' || a.isTexture || b.isTexture) return false; if (Array.isArray(a) && Array.isArray(b) || ArrayBuffer.isView(a) && ArrayBuffer.isView(b)) { if (a.length !== b.length) return false; for (let i = 0; i < a.length; i++) if (!alike(a[i], b[i])) return false; return true } const x = words(a); return x[0] !== '#' && x === words(b) }
  function fits(a, r) { if (a.ps !== r.ps || a.stdId !== r.stdId || a.st !== r.st || a.env !== r.env || a.fogOn !== r.fogOn || a.toned !== r.toned) return false
    for (const u of r.ps.p.getUniforms().seq) { const n = u.id; if (MANY.has(n) || LIT.has(n) || FOGU.has(n) || HOOK.has(n) || STD.has(n) || n === 'envMap' || n === 'dfgLUT' || n === 'receiveShadow' || n === 'toneMappingExposure') continue; const x = a.mu[n], y = r.mu[n]; if (x === y) continue; if (x === undefined || y === undefined || !alike(x.value, y.value)) return false } return true }
  function enroll(p, S) {   // which group draws this part? (asked once for each part and kind of picture)
    // 0 = never, 1 = yes, 2 = its program is not ready yet
    const t = performance.now(), w = late(); let q = S.q[p.no]
    // (28 Dec) two parts that share a group in one kind of picture (the city) share one in the other (the mirror) too: the second one is not asked again. A question costs 3 to 7 ms
    if (LATE && q === undefined) for (const [o, a] of S.in) { const G = o !== shade && a.G ? a.G.mate?.get(p) : undefined; if (G === undefined || G.n === 0 || G.rs !== S.rs || G.lists !== S.lists) continue
      q = { G, fade: a.fade, n: a.n, at: a.at, rgb: a.rgb, jm: null, tick: 0, key: a.key }; S.in.set(p, q); S.q[p.no] = q; G.n++; own.enrolled++; own.mated = (own.mated | 0) + 1; own.enrolMs += performance.now() - t; return 1 }
    if (q === undefined) { q = { G: null, fade: null, n: null, at: null, rgb: null, jm: vary(S.o.material, S, false), tick: 0, key: '' }; q.key = q.jm.customProgramCacheKey() + S.rs; S.in.set(p, q); S.q[p.no] = q; own.enrolled++ }
    if (w !== null && asked.get(q.key) === w.tick) { q.tick = w.tick; return 2 }
    const jm = q.jm, missed = w !== null ? w.missed : 0; let d = null
    try { d = make(jm, S.rs, p) } catch (e) { console.warn('[opus speed-one]', S.o.name, e.message) } if (d === null && w !== null && w.missed !== missed) { q.tick = w.tick; asked.set(q.key, w.tick); own.enrolMs += performance.now() - t; return 2 }
    q.jm = null; asked.delete(q.key); if (d === null) return no('no draw')
    S.page = T.put(S.pic); if (S.page === null) return no('no room in the tables'); wrap(); const h = jm.holds; q.fade = h.fade; if (h.n) { q.n = h.n; q.at = h.at; q.rgb = h.rgb }
    let G = p.groups.find((G) => G.rs === S.rs && G.lists === S.lists && G.d !== null && fits(G.d.mr, d.mr)); if (G === undefined) p.groups.push(G = { name: S.m.name || S.o.name, cover: cover() && S.o.material.userData.strips === true, rs: S.rs, lists: S.lists, jm, d, rep: S, n: 0, L: [], no: ++own.groupN, now: 0, i: 0, sum: 0, num: 0 }); else jm.dispose()
    G.n++; q.G = G; if (LATE) for (const [o, a] of S.in) if (o !== p && o !== shade && a.G) { (a.G.mate ||= new Map()).set(p, G); (G.mate ||= new Map()).set(o, a.G) }
    own.enrolMs += performance.now() - t; return 1 }

  // ── the block of numbers of all buildings of a pass
  const six = new Int32Array(MOST).fill(6), zero = new Int32Array(MOST)
  function bind(p, at) { if (p.ubo === null) { p.ubo = gl.createBuffer(); gl.bindBuffer(gl.UNIFORM_BUFFER, p.ubo); p.held = 1 << 17; gl.bufferData(gl.UNIFORM_BUFFER, p.held, gl.DYNAMIC_DRAW) } gl.bindBufferRange(gl.UNIFORM_BUFFER, 0, p.ubo, at * 16, WINDOW * 16) }
  function space(p, n) { const need = (p.at + n) * 4; if (need > p.D.length) { const b = new Float32Array(Math.max(need, p.D.length * 2)); b.set(p.D); p.D = b } if (p.count + 2 > p.sizes.length) { const b = new Int32Array(p.sizes.length * 2); b.set(p.sizes); p.sizes = b } }
  function send(p) { bind(p, 0); const n = p.at * 4, bytes = p.at * 16 + WINDOW * 16; if (bytes > p.held) { p.held = bytes * 2; gl.bufferData(gl.UNIFORM_BUFFER, p.held, gl.DYNAMIC_DRAW) } if (n > 0) gl.bufferSubData(gl.UNIFORM_BUFFER, 0, p.D, 0, n) }
  // the same sums in the same order as Matrix4.multiplyMatrices and Matrix3.getNormalMatrix
  function place(p, S, q, a, k, side) {
    const D = p.D, b = S.s * 16, t = k * 4, b11 = W[b], b21 = W[b + 1], b31 = W[b + 2], b12 = W[b + 4], b22 = W[b + 5], b32 = W[b + 6], b13 = W[b + 8], b23 = W[b + 9], b33 = W[b + 10], b14 = W[b + 12], b24 = W[b + 13], b34 = W[b + 14]
    const a11 = a[0], a21 = a[1], a31 = a[2], a12 = a[4], a22 = a[5], a32 = a[6], a13 = a[8], a23 = a[9], a33 = a[10], a14 = a[12], a24 = a[13], a34 = a[14]   // (the last row of both is 0 0 0 1)
    const n11 = a11 * b11 + a12 * b21 + a13 * b31, n21 = a21 * b11 + a22 * b21 + a23 * b31, n31 = a31 * b11 + a32 * b21 + a33 * b31, n12 = a11 * b12 + a12 * b22 + a13 * b32, n22 = a21 * b12 + a22 * b22 + a23 * b32, n32 = a31 * b12 + a32 * b22 + a33 * b32, n13 = a11 * b13 + a12 * b23 + a13 * b33, n23 = a21 * b13 + a22 * b23 + a23 * b33, n33 = a31 * b13 + a32 * b23 + a33 * b33
    D[t] = n11; D[t + 1] = n21; D[t + 2] = n31; D[t + 3] = S.r.at / 4; D[t + 4] = n12; D[t + 5] = n22; D[t + 6] = n32; D[t + 7] = S.f === null ? 0 : S.f.at; D[t + 8] = n13; D[t + 9] = n23; D[t + 10] = n33; D[t + 12] = a11 * b14 + a12 * b24 + a13 * b34 + a14; D[t + 13] = a21 * b14 + a22 * b24 + a23 * b34 + a24; D[t + 14] = a31 * b14 + a32 * b24 + a33 * b34 + a34
    D[t + 44] = D[t + 45] = D[t + 46] = 0; D[t + 47] = 1; if (q === null) return
    D[t + 11] = S.page.x; D[t + 15] = S.page.y; D[t + 16] = b11; D[t + 17] = b21; D[t + 18] = b31; D[t + 19] = q.fade === null ? 0 : q.fade.value; D[t + 20] = b12; D[t + 21] = b22; D[t + 22] = b32; D[t + 23] = 0; D[t + 24] = b13; D[t + 25] = b23; D[t + 26] = b33; D[t + 27] = 0; D[t + 28] = b14; D[t + 29] = b24; D[t + 30] = b34; D[t + 31] = side
    D[t + 35] = tall   // (strips: half the height of this picture in dots)
    const t11 = n33 * n22 - n32 * n23, t12 = n32 * n13 - n33 * n12, t13 = n23 * n12 - n22 * n13, det = n11 * t11 + n21 * t12 + n31 * t13, z = det === 0 ? 0 : 1 / det
    D[t + 32] = t11 * z; D[t + 36] = (n31 * n23 - n33 * n21) * z; D[t + 40] = (n32 * n21 - n31 * n22) * z; D[t + 33] = t12 * z; D[t + 37] = (n33 * n11 - n31 * n13) * z; D[t + 41] = (n31 * n12 - n32 * n11) * z; D[t + 34] = t13 * z; D[t + 38] = (n21 * n13 - n23 * n11) * z; D[t + 42] = (n22 * n11 - n21 * n12) * z }
  // Which records of a part does this picture need? (light.js, CUT)  -> RA, RN: where they begin and how many; the number of such pieces
  const RA = new Int32Array(CUT.SIDES), RN = new Int32Array(CUT.SIDES), eye = { x: 0, y: 0, z: 0, k: 0, flat: 0 }, inv = new THREE.Matrix4(), at3 = new THREE.Vector3(); let RT = new Int32Array(3 * 4096)
  function stands(S) { const g = S.g; if (!g.boundingBox) g.computeBoundingBox(); S.hull = new THREE.Box3().copy(g.boundingBox).applyMatrix4(S.o.matrixWorld); S.back = Float64Array.from(inv.copy(S.o.matrixWorld).invert().elements); S.size = g.boundingBox.min.distanceTo(g.boundingBox.max) }
  let tall = 1
  function look(p) { const [cam] = E.pass(), t = I.target(), high = t !== null ? t.height : gl.drawingBufferHeight, e = cam.matrixWorld.elements, P = cam.projectionMatrix.elements; tall = high / 2; eye.x = e[12]; eye.y = e[13]; eye.z = e[14]
    if (p === shade) { eye.flat = P[5] * high / 2 / CUT.SUN; eye.k = 0 } else { eye.flat = 0; eye.k = Math.abs(P[5]) * high / 2 * 1.2 / (p.mirror ? CUT.MIRROR : 1) } }   // (1.2: at the picture's edge things are larger than their distance says)
  function pieces(S) { const c = S.cuts; if (c === null || speed.cut === false) { RA[0] = 0; RN[0] = S.n; return S.n > 0 ? 1 : 0 }
    let k = eye.flat, x = 0, y = 0, z = 0, far = 0; const sun = k > 0; if (!sun) { const b = S.hull, i = b.min, a = b.max, dx = Math.max(i.x - eye.x, 0, eye.x - a.x), dy = Math.max(i.y - eye.y, 0, eye.y - a.y), dz = Math.max(i.z - eye.z, 0, eye.z - a.z); k = eye.k / Math.max(.5, Math.sqrt(dx * dx + dy * dy + dz * dz))
      const m = S.back; x = m[0] * eye.x + m[4] * eye.y + m[8] * eye.z + m[12]; y = m[1] * eye.x + m[5] * eye.y + m[9] * eye.z + m[13]; z = m[2] * eye.x + m[6] * eye.y + m[10] * eye.z + m[14]; far = Math.sqrt(x * x + y * y + z * z) + S.size }
    const s = scaleStep(k), N = CUT.STEPS; let n = 0
    for (let b = 0; b < 7; b++) { const q = c.sum[b * N + s]; if (q === 0) continue; if (b < 6 && !sun && x * c.axis[b * 3] + y * c.axis[b * 3 + 1] + z * c.axis[b * 3 + 2] < c.edge[b] - c.wide[b] * far) continue
      if (n > 0 && RA[n - 1] + RN[n - 1] === c.at[b]) RN[n - 1] += q; else { RA[n] = c.at[b]; RN[n++] = q } } return n }
  const nearer = (a, b) => a.far - b.far || a.o.id - b.o.id
  // The parts of one building often lie exactly in one plane (a wall and its window): there the part that is drawn later is seen, and that
  // was the order of main.js, from near to far by the middle of each part. So a building's parts keep that order here too: the groups come in
  // the order that is right for most buildings, and a part that is due before its group's turn waits for a second turn of the group.
  let stamp = 0; const turns = [], busy = []
  function plan(p) { const A = p.all, B = busy, U = []; stamp++; B.length = 0; turns.length = 0
    for (let i = 0; i < A.length; i++) { const S = A[i], b = S.of.host || S.of, L = b.L, G = (S.Q = S.q[p.no]).G; S.G = G; if (G.now !== stamp) { G.now = stamp; G.sum = 0; G.num = 0; U.push(G) } if (b.now !== stamp) { b.now = stamp; L.length = 0; B.push(b) } let k = L.length; L.push(S); while (k > 0 && nearer(L[k - 1], S) > 0) { L[k] = L[k - 1]; k-- } L[k] = S }
    for (let i = 0; i < B.length; i++) { const L = B[i].L, n = L.length - 1; if (n > 0) for (let k = 0; k <= n; k++) { const G = L[k].G; G.sum += k / n; G.num++ } }
    U.sort((a, b) => (a.num ? a.sum / a.num : .5) - (b.num ? b.sum / b.num : .5) || a.no - b.no); const m = U.length; for (let i = 0; i < m; i++) U[i].i = i
    for (let i = 0; i < B.length; i++) { const L = B[i].L; let at = 0; for (let k = 0; k < L.length; k++) { const S = L[k]; let t = at - at % m + S.G.i; if (t < at) t += m; at = t; (turns[t] || (turns[t] = [])).push(S) } } }
  // Here and there the old copy of a building still stands in its survey tile, in the very same planes as the new one. Of two things in one plane
  // the later one is seen, so a building keeps its place before or after the tile it stands in: what comes after it is drawn in a second round.
  const ground = new Map(), NONE = []; let tiles = [], tilesN = 0, treeN = -1, root = null
  function lands() { if (treeN === speed.graph) return; treeN = speed.graph; root = speed.scene.getObjectByName('blender-tiles') || null; if (root === null) return; hosts()
    const L = [], here = new Set(); for (const q of slots) if (q !== null) here.add(q.o); let fresh = false; for (const t of root.children) { t.traverseVisible((o) => { if (o.isMesh !== true || here.has(o) || o.isInstancedMesh === true || o.material.isMaterial !== true || o.material.transparent === true) return; const g = o.geometry, was = ground.get(o); if (was !== undefined && was.g === g) { L.push(was); return }
      if (g.boundingBox === null) g.computeBoundingBox(); const b = box.copy(g.boundingBox).applyMatrix4(o.matrixWorld), e = { o, g, x0: b.min.x, z0: b.min.z, x1: b.max.x, z1: b.max.z, size: (b.max.x - b.min.x) * (b.max.z - b.min.z) }; ground.set(o, e); L.push(e); fresh = true }) }
    if (fresh || L.length !== tiles.length) { tiles = L; tilesN++; if (ground.size > L.length * 2 + 50) { ground.clear(); for (const e of L) ground.set(e.o, e) } } }
  const box = new THREE.Box3()
  // An older front of a building, kept in its survey tile, may be a list of records too: then it is sorted together with the building it stands in (b.host).
  function hosts() { const A = new Map(); for (const S of slots) if (S !== null && S.g.boundingBox && S.o.parent) { box.copy(S.g.boundingBox).applyMatrix4(S.o.matrixWorld); const e = A.get(S.of), a = box.min, b = box.max; if (e === undefined) A.set(S.of, { x0: a.x, z0: a.z, x1: b.x, z1: b.z, deep: S.o.parent.parent !== root }); else { e.x0 = Math.min(e.x0, a.x); e.z0 = Math.min(e.z0, a.z); e.x1 = Math.max(e.x1, b.x); e.z1 = Math.max(e.z1, b.z) } }
    for (const [b, e] of A) { b.host = b; b.box = e; if (!e.deep) continue; let most = .5 * (e.x1 - e.x0) * (e.z1 - e.z0); for (const [c, f] of A) { if (f.deep) continue; const w = Math.min(e.x1, f.x1) - Math.max(e.x0, f.x0), h = Math.min(e.z1, f.z1) - Math.max(e.z0, f.z0); if (w > 0 && h > 0 && w * h > most) { most = w * h; b.host = c } } } }
  // b.home: the older parts of the same building (more than half of such a part lies over it); without one, the tile that covers most of it
  function home(b) { b.gen = tilesN; b.home = NONE; const f = b.box, own = []; let most = 0, wide = null; if (f === undefined) { b.gen = -1; return }
    for (const e of tiles) { const w = Math.min(e.x1, f.x1) - Math.max(e.x0, f.x0), h = Math.min(e.z1, f.z1) - Math.max(e.z0, f.z0); if (w <= 0 || h <= 0) continue; const a = w * h; if (a > .5 * e.size) own.push(e.o); else if (a > most) { most = a; wide = e.o } } b.home = own.length > 0 ? own : wide !== null ? [wide] : NONE }
  // (of an older part only the side towards the lens is seen, and that one is nearer than the building's middle: one nearer part is enough)
  function after(S, list) { const b = S.of; if (b.gen !== tilesN) home(b); const H = b.home; for (let i = 0; i < H.length; i++) { const x = H[i].__x; if (x !== undefined && x.farIn === list && x.farNo === stamp && (x.far < S.far || x.far === S.far && H[i].id < S.o.id)) return true } return false }
  const lamps = (S, p) => { const q = S.Q; return q.n === null ? 0 : q.n.value * 2 }
  function lay(p, G, L, view, calls) {   // a list of parts of one group -> calls { at: where its numbers begin, from: its first building, n: how many }
    const sun = p === shade; if (L.length > 1 && !sun) L.sort(nearer); let i = 0
    while (i < L.length) { let n = 0, extra = 0, u = 0; const first = i; for (; i < L.length; i++) { const e = sun ? 0 : lamps(L[i], p), m = pieces(L[i]); if (n > 0 && (n + m > MOST || (n + m) * STEP + extra + e > WINDOW)) break; if (m === 0) continue
          if (u * 3 + m * 3 > RT.length) { const b = new Int32Array(RT.length * 2); b.set(RT); RT = b } for (let z = 0; z < m; z++) { RT[u * 3] = i; RT[u * 3 + 1] = RA[z]; RT[u * 3 + 2] = RN[z]; u++ } extra += e; n += m }
      if (n === 0) continue; space(p, n * STEP + extra + 16); let k = p.at, sd = p.at + n * STEP, was = -1; const C = { G, S: L[RT[0]], at: p.at, from: p.count, n }
      for (let j = 0; j < n; j++, k += STEP) { const S = L[RT[j * 3]], q = sun ? null : S.Q, a = RT[j * 3 + 1]; space(p, n * STEP + extra + 16); p.sizes[p.count++] = RT[j * 3 + 2]
        if (RT[j * 3] === was) { const D = p.D; D.copyWithin(k * 4, (k - STEP) * 4, k * 4); D[k * 4 + 3] = S.r.at / 4 + a; if (S.f !== null) D[k * 4 + 7] = S.f.at + a * S.stride; continue } was = RT[j * 3]
        place(p, S, q, view, k, 0); if (a > 0) { const D = p.D; D[k * 4 + 3] += a; if (S.f !== null) D[k * 4 + 7] += a * S.stride }
        if (!sun && q.n !== null) { const D = p.D, P = q.at.value, Q = q.rgb.value, m = q.n.value; D[k * 4 + 23] = m; D[k * 4 + 27] = sd - p.at; for (let z = 0; z < m; z++, sd += 2) { const v = P[z], w = Q[z], o = sd * 4; D[o] = v.x; D[o + 1] = v.y; D[o + 2] = v.z; D[o + 3] = v.w; if (w.isColor) { D[o + 4] = w.r; D[o + 5] = w.g; D[o + 6] = w.b } else { D[o + 4] = w.x; D[o + 5] = w.y; D[o + 6] = w.z } } } }
      p.at = Math.ceil(sd / 16) * 16; calls.push(C) } }
  // what the card must know before a group's calls; false = its program is an old one now
  function set(G) { const d = G.d; if (d === null) return false; const r = d.mr, [cam, sc] = E.pass(); JO.receiveShadow = G.rs; if (sc !== null && (r.hook !== E.hookVersion() || r.mu !== r.mp.uniforms)) { G.jm.onBeforeRender(renderer, sc, cam, JG, JO, null); if (r.mu === r.mp.uniforms) hooked(r) } if (!ready(d, JO, JG, G.jm)) return false
    const P = r.ps; if (P.oneU === undefined) { const M = P.p.getUniforms().map; P.oneU = [M.qR, M.qN, M.qF, M.qT].map((u) => u || null) }
    for (let i = 0; i < 4; i++) { const u = P.oneU[i]; if (u !== null && u.cache[0] !== units[i]) { gl.uniform1i(u.addr, units[i]); u.cache[0] = units[i] } } return true }
  function sure(p, G, S, shadow) {   // the same, and a new program for the group when the light, the fog or the surroundings became others
    if (G.rep !== null && set(G)) return true; const w = late(), missed = w !== null ? w.missed : 0; if (w !== null && G.tick === w.tick) return false; own.renewed++; const old = G.jm
    try { if (G.rep !== null && (G.d = make(old, G.rs, p)) !== null && set(G)) return true; if (w !== null && w.missed !== missed) { G.tick = w.tick; if (shadow) w.shade = true; return false }
      G.jm = vary(shadow ? G.dm : S.o.material, S, shadow); if (shadow) G.jm.side = G.side; old.dispose(); G.rep = S; if ((G.d = make(G.jm, G.rs, p)) !== null && set(G)) return true; if (w !== null && w.missed !== missed) { G.tick = w.tick; if (shadow) w.shade = true; return false } } catch (e) { console.warn('[opus speed-one]', G.name, e.message) } no('lost'); return false }
  function textures() { const A = gl.TEXTURE_2D_ARRAY, z = gl.TEXTURE0; state.bindTexture(A, R.tex, z + units[0]); state.bindTexture(A, Nn.tex, z + units[1]); state.bindTexture(A, Fl.tex, z + units[2]); if (T.tex !== null) state.bindTexture(gl.TEXTURE_2D, T.tex, z + units[3]) }
  // (strips: a strip thinner than a dot covers only a part of the dot's samples, and what is behind it shows through: shapes-dress.js. ?stripcover=0 = it is made darker instead)
  function call(p, C) { const part = C.G.cover === true; if (part) gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE); bind(p, C.at); let n = 0; for (let i = 0; i < C.n; i++) n += p.sizes[C.from + i]; if (speed.trace !== null) speed.trace(JO, C.G); MD.multiDrawElementsInstancedWEBGL(gl.TRIANGLES, six, 0, gl.UNSIGNED_SHORT, zero, 0, p.sizes, C.from, C.n); I.info.update(6, gl.TRIANGLES, n); own.calls++; stats.fast++; if (part) gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE) }

  // New parts find their group here: 3 ms each. A flight that comes to the river for the first time has 130 of them, 430 ms in one go. So opus/flow.js takes them
  // a few at a time (admit, before start), and the water's mirror takes only some in one picture: the others are in the next one.
  function take1(p, S) { if (S.dead || S.in.has(p) && S.q[p.no].jm === null) return; const ok = enroll(p, S); if (ok === 2) return; if (ok && !S.clear) p.all.push(S); else if (!ok && !S.clear) E.alone(S.o, p.mirror) }
  function admit(list, ms) { const p = list.__pass; if (p === undefined || !p.pend || own.buildings === 0) return false; const t = performance.now(); if (p.took === 0) p.fresh.reverse()
    while (p.fresh.length > 0) { if (p.mirror ? p.took > 60 : p.hurry === true && p.took > 120) { p.fresh.length = 0; p.short = true; break } const d = performance.now() - t; if (d > ms) { p.took += d; return true } take1(p, p.fresh.pop()) } p.took += .01 + performance.now() - t; return false }
  // before the first list of a pass: everything solid that is drawn here, and the numbers for the clear things
  function start(list, view) {
    const p = list.__pass; if (p === undefined) return false; if (!p.pend) return list === p.R.opaque && p.calls.length + p.late.length > 0
    const v = view.elements, calls = p.calls; p.pend = false; p.runs.length = calls.length = p.late.length = 0; p.runAt = 0; p.count = 0; p.at = 0; if (own.buildings === 0) return false
    for (const S of p.fresh) take1(p, S); p.fresh.length = 0; T.fresh()
    if (p.all.length > 0) { look(p); lands(); plan(p); const O = p.R.opaque; for (let i = 0; i < O.length; i++) { const x = O[i].object.__x; if (x !== undefined) { x.far = O[i].far; x.farIn = O; x.farNo = stamp } }
      const second = []; for (let i = 0; i < turns.length; i++) if (turns[i] !== undefined) { const G = turns[i][0].G, A = [], B = []; for (const S of turns[i]) (after(S, O) ? B : A).push(S); if (A.length > 0) lay(p, G, A, v, calls); if (B.length > 0) second.push(G, B) } for (let i = 0; i < second.length; i += 2) lay(p, second[i], second[i + 1], v, p.late) }
    // the clear panes, two draws each (its inside, its outside), in the order of the list: as many in one call as follow each other
    const L = p.R.transparent; let C = null, last = -2
    for (let i = 0; i < L.length; i++) { const it = L[i]; if (!(it.one > 0)) continue; const S = slots[it.one]; if (S === null || S.o !== it.object) { it.one = 0; continue } const q = S.q[p.no]; if (q !== undefined && q.G === null && q.jm !== null || q === undefined && p.short) { it.one = -1; continue } if (q === undefined || q.G === null) { it.one = 0; E.up(S.o); continue }
      if (C === null || C.G !== q.G || last !== i - 1 || C.n + 2 > MOST) { p.at = Math.ceil(p.at / 16) * 16; p.runs.push(C = { G: q.G, at: p.at, from: p.count, n: 0, first: i, last: i, S }) }
      space(p, STEP * 2 + 16); for (let side = 1; side < 3; side++) { place(p, S, q, v, p.at, side); p.at += STEP; p.sizes[p.count++] = S.n; C.n++ } C.last = last = i }
    if (p.count === 0) return false; send(p); return calls.length + p.late.length > 0 }
  function go(list, late) { const p = list.__pass, calls = late ? p.late : p.calls; if (calls.length === 0) return; textures(); for (const C of calls) if (sure(p, C.G, C.S, false)) call(p, C) }
  // (opus/flow.js: the same calls one by one)
  const callsOf = (list, late) => { const p = list.__pass; return p === undefined ? [] : late ? p.late : p.calls }
  function goOne(list, C) { const p = list.__pass; textures(); if (sure(p, C.G, C.S, false)) call(p, C) }
  function load(list, C) { const p = list.__pass; let n = 0; for (let i = 0; i < C.n; i++) n += p.sizes[C.from + i]; return n * 2 }
  function clear(list, i) { const p = list.__pass; if (p === undefined) return -1; while (p.runAt < p.runs.length && p.runs[p.runAt].first < i) p.runAt++; const C = p.runs[p.runAt]; if (C === undefined || C.first !== i || list[i].object !== C.S.o) return -1; textures(); if (sure(p, C.G, C.S, false)) call(p, C); p.runAt++; return C.last }

  // ── the sun's map: the corners alone, one group for each side that casts
  const shadeWait = new Map()
  function openShadow(f) { depthOf = f; for (const G of shade.groups) G.L.length = 0 }
  function cast(s, seen) { if (speed.join === false) return false; const S = slots[s]; if (S === null || S.o.geometry !== S.g) return false; if (S.o.material.visible !== true) return true
    let q = S.q[shade.no]; if (q === undefined) { const dm = depthOf(S.o, S.o.material), side = dm.side; let G = shade.groups.find((G) => G.dm === dm && G.side === side)
      if (G === undefined) { const w = late(), k = dm.uuid + side; if (w !== null && asked.get(k) === w.tick) { w.shade = true; return true } const jm = shadeWait.get(k) || vary(dm, S, true), missed = w !== null ? w.missed : 0; jm.side = side; let d = null; try { d = make(jm, false, shade) } catch (e) { console.warn('[opus speed-one] shadow', e.message) } if (d === null && w !== null && w.missed !== missed) { shadeWait.set(k, jm); asked.set(k, w.tick); w.shade = true; return true } shadeWait.delete(k); if (d !== null) shade.groups.push(G = { name: 'side ' + side, dm, side, rs: false, lists: '', jm, d, rep: S, n: 0, L: [] }) }
      S.in.set(shade, q = { G: G || null }); S.q[shade.no] = q; if (G) G.n++; else no('shadow') }
    if (q.G === null) return false; q.G.L.push(S); return true }
  function castAll(view) { const p = shade, calls = []; p.count = 0; p.at = 0; look(p); for (const G of p.groups) if (G.L.length > 0) lay(p, G, G.L, view.elements, calls); if (calls.length === 0) return; textures(); send(p); for (const C of calls) if (sure(p, C.G, C.S, true)) call(p, C) }

  function free() { for (const s of [R, Nn, Fl, T]) if (s.tex) gl.deleteTexture(s.tex); for (const p of [...passes.values(), shade]) if (p.ubo) gl.deleteBuffer(p.ubo); for (const S of slots) if (S !== null) S.dead = true }
  own.peek = () => ({ slots, R, Nn, Fl, T, tiles, root, ground })
  return { free, enter, right, open, take, admit, start, go, callsOf, goOne, load, clear, openShadow, cast, castAll, own }
}
