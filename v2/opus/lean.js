// The numbers of the city are kept once (Claude Opus 5.6, 23 Dec). Only with ?opus=1; ?lean=0 = as before.
// three.js leaves every list of points in the memory of the page after the card has it. For the whole city that is more than 1 GB that nobody
// reads. Here such a list is let go some seconds after it was sent. If a part of the page asks for it later (a click on a house, a late change), it is
// read back from the card at that moment, and then it stays. Lists that change (people, cars, trees near the camera) are left alone.
const q = new URLSearchParams(location.search), ON = q.get('opus') === '1' && q.get('lean') !== '0', WAIT = +(q.get('leanwait') || 12) * 1000, SMALL = 8192, CHECK = q.get('leancheck') === '1'   // leancheck=1: is each list the same again when it comes back?
const sum = (A) => { const b = new Uint8Array(A.buffer, A.byteOffset, A.byteLength); let h = 2166136261; for (let i = 0; i < b.length; i++) h = Math.imul(h ^ b[i], 16777619); return h }
export const lean = { on: ON, freed: 0, mb: 0, back: 0, backMB: 0, backMs: 0, lost: 0, bad: 0, waiting: () => list.length, who: {} }
let list = []
const note = (n, ms) => { lean.back++; lean.backMB += n / 1e6; lean.backMs += ms; const w = (new Error().stack || '').split('\n').slice(3, 6).map((l) => l.trim().replace(/^at /, '').replace(/https?:\/\/[^/]*\//, '')).join(' < '); lean.who[w] = (lean.who[w] || 0) + 1 }
// a = what holds the list as `array`; read(list) fills an empty list of the same kind and size again
function free(a, read) {
  const A = a.array, C = A.constructor, n = A.length, size = A.byteLength, was = CHECK ? sum(A) : 0; lean.freed++; lean.mb += size / 1e6
  const keep = (v) => Object.defineProperty(a, 'array', { value: v, writable: true, configurable: true, enumerable: true })
  Object.defineProperty(a, 'array', { configurable: true, enumerable: true, set: keep, get() { const t = performance.now(), o = new C(n); try { read(o) } catch (e) { lean.lost++; console.warn('[lean]', e.message) } if (CHECK && sum(o) !== was) lean.bad++; keep(o); note(size, performance.now() - t); return o } })
}
const fromBuffer = (gl, b) => (o) => { if (!gl.isBuffer(b)) throw new Error('the list is gone'); gl.bindBuffer(gl.COPY_READ_BUFFER, b); gl.getBufferSubData(gl.COPY_READ_BUFFER, 0, o); gl.bindBuffer(gl.COPY_READ_BUFFER, null) }
// three.js (WebGLAttributes): this list was just sent and is meant to stay as it is
lean.add = (a, b, gl) => { if (ON && a.array.byteLength > SMALL) list.push({ a, v: a.version, t: performance.now(), read: fromBuffer(gl, b), ok: null }) }
// speed-one.js: the records of a building lie in the big store; ok() = they still do
lean.stored = (a, read, ok) => { if (ON && a.array.byteLength > SMALL) list.push({ a, v: a.version, t: performance.now(), read, ok }) }
// a picture made of numbers that is sent once
lean.picture = (t) => { if (!ON) return t; t.onUpdate = () => { t.onUpdate = null; const s = t.source, d = s.data; if (d && d.data) { lean.freed++; lean.mb += d.data.byteLength / 1e6; s.data = { ...d, data: null } } }; return t }
if (ON) {
  globalThis.__lean = lean
  setInterval(() => { const now = performance.now(), next = []; let n = 0; for (const e of list) { if (now - e.t < WAIT || n > 300) next.push(e); else if (e.a.version === e.v && (e.ok === null || e.ok())) { free(e.a, e.read); n++ } } list = next }, 1000)
  addEventListener('webglcontextrestored', () => location.reload(), true)   // (the card forgot everything: start again)
}
