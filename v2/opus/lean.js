// The numbers of the city are kept once (Claude Opus 5.6, 23 Dec). Only with ?opus=1; ?lean=0 = as before.
// three.js leaves every list of points in the memory of the page after the card has it. For the whole city that is more than 1 GB that nobody
// reads. Here such a list is let go some seconds after it was sent. If a part of the page asks for it later (a click on a house, a late change), it is
// read back from the card at that moment, and then it stays. Lists that change (people, cars, trees near the camera) are left alone.
import { cut } from './letgo.js'
const q = new URLSearchParams(location.search), ON = q.get('opus') === '1' && q.get('lean') !== '0', WAIT = +(q.get('leanwait') || 12) * 1000, SMALL = 8192, CHECK = q.get('leancheck') === '1'   // leancheck=1: is each list the same again when it comes back?
const sum = (A) => { const b = new Uint8Array(A.buffer, A.byteOffset, A.byteLength); let h = 2166136261; for (let i = 0; i < b.length; i++) h = Math.imul(h ^ b[i], 16777619); return h }
export const lean = { on: ON, freed: 0, mb: 0, back: 0, backMB: 0, backMs: 0, lost: 0, bad: 0, waiting: () => list.length, who: {} }
let list = [], lent = null; const away = new WeakMap(), newest = new WeakMap()   // newest: the buffer a list was sent into last
// f only looks at the lists (a click, opus/pick.js): what comes back from the card for it goes again when it is done
lean.look = (f) => { if (!ON || lent !== null) return f(); const L = lent = []; try { f() } finally { lent = null; for (const g of L) g() } }
// a's list for a look, without waiting for the card: the list itself if it is here; or a promise of a copy (undefined in it: did not work); or undefined = this kind can only be read at once. index = it is the order of the corners
lean.soon = (a, index) => { const w = away.get(a); if (w === undefined) return a.array; if (w.read.later === undefined) return undefined; try { return w.read.later(w.C, w.n, index).catch(() => undefined) } catch { return undefined } }
// put(buffer) tells the card to lay numbers into a new buffer; when the card has done so, they come into `into`. Nobody waits: the page asks again every 3 ms
lean.card = (gl, put, into) => new Promise((ok, no) => {
  const b = gl.createBuffer(); let s = null; try { put(b); s = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush() } catch (e) { gl.deleteBuffer(b); return no(e) } const t0 = performance.now()
  const look = () => { try { const r = gl.clientWaitSync(s, 0, 0); if (r === gl.TIMEOUT_EXPIRED && performance.now() - t0 < 3000) return void setTimeout(look, 3); gl.deleteSync(s); if (r !== gl.ALREADY_SIGNALED && r !== gl.CONDITION_SATISFIED) throw new Error('no answer')
      const t = performance.now(); gl.bindBuffer(gl.COPY_READ_BUFFER, b); gl.getBufferSubData(gl.COPY_READ_BUFFER, 0, into); gl.bindBuffer(gl.COPY_READ_BUFFER, null); lean.soonN = (lean.soonN || 0) + 1; lean.soonMs = (lean.soonMs || 0) + performance.now() - t; gl.deleteBuffer(b); ok(into) } catch (e) { gl.deleteBuffer(b); no(e) } }
  setTimeout(look, 3) })
const note = (n, ms) => { lean.back++; lean.backMB += n / 1e6; lean.backMs += ms; const w = (new Error().stack || '').split('\n').slice(3, 6).map((l) => l.trim().replace(/^at /, '').replace(/https?:\/\/[^/]*\//, '')).join(' < '); lean.who[w] = (lean.who[w] || 0) + 1 }
// a = what holds the list as `array`; read(list) fills an empty list of the same kind and size again
function free(a, read, key = 'array') {
  const A = a[key], C = A.constructor, n = A.length, size = A.byteLength, was = CHECK ? sum(A) : 0; lean.freed++; lean.mb += size / 1e6
  const keep = (v) => { away.delete(a); Object.defineProperty(a, key, { value: v, writable: true, configurable: true, enumerable: true }) }; away.set(a, { read, C, n })
  Object.defineProperty(a, key, { configurable: true, enumerable: true, set: keep, get() { const t = performance.now(), o = new C(n); try { read(o) } catch (e) { lean.lost++; console.warn('[lean]', e.message) } if (CHECK && sum(o) !== was) lean.bad++; keep(o); note(size, performance.now() - t); if (lent !== null) lent.push(() => free(a, read, key)); return o } })
}
const fromBuffer = (gl, b) => Object.assign((o) => { if (!gl.isBuffer(b)) throw new Error('the list is gone'); gl.bindBuffer(gl.COPY_READ_BUFFER, b); gl.getBufferSubData(gl.COPY_READ_BUFFER, 0, o); gl.bindBuffer(gl.COPY_READ_BUFFER, null) }, {
  // (a list that tells the order of the corners may only be copied into a buffer of the same kind; the buffer gets its kind where it is bound first, and that place belongs to the present vertex array: so none is bound meanwhile)
  later: (C, n, index) => { const o = new C(n), k = o.byteLength; return lean.card(gl, (q) => { if (index) { const v = gl.getParameter(gl.VERTEX_ARRAY_BINDING); gl.bindVertexArray(null); const e = gl.getParameter(gl.ELEMENT_ARRAY_BUFFER_BINDING); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, q); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, e); gl.bindVertexArray(v) }
    gl.bindBuffer(gl.COPY_READ_BUFFER, b); gl.bindBuffer(gl.COPY_WRITE_BUFFER, q); gl.bufferData(gl.COPY_WRITE_BUFFER, k, gl.STREAM_READ); gl.copyBufferSubData(gl.COPY_READ_BUFFER, gl.COPY_WRITE_BUFFER, 0, 0, k); gl.bindBuffer(gl.COPY_READ_BUFFER, null); gl.bindBuffer(gl.COPY_WRITE_BUFFER, null) }, o) } })
// three.js (WebGLAttributes): this list was just sent and is meant to stay as it is. a.stays = true: the page rewrites or reads it later, it is not let go
// (a list may be thrown away and sent again while it waits here: only its newest buffer counts, the one before is deleted)
lean.add = (a, b, gl) => { if (ON && a.stays !== true && a.array.byteLength > SMALL) { newest.set(a, b); list.push({ a, v: a.version, t: performance.now(), read: fromBuffer(gl, b), ok: () => newest.get(a) === b }) } }
// speed-one.js: the records of a building lie in the big store; ok() = they still do
lean.stored = (a, read, ok) => { if (ON && a.array.byteLength > SMALL) list.push({ a, v: a.version, t: performance.now(), read, ok }) }
// speed-one.js: a small table of light.js lies in the one big picture on the card. later() = more will be written into it
lean.table = (p, read, ok) => { if (ON && cut('tables')) list.push({ a: p, o: p.image, key: 'data', v: p.version, t: performance.now(), read, ok, later: () => p.image.open === true }) }
// a picture made of numbers that is sent once
lean.picture = (t) => { if (!ON) return t; t.onUpdate = () => { t.onUpdate = null; const s = t.source, d = s.data; if (d && d.data) { lean.freed++; lean.mb += d.data.byteLength / 1e6; s.data = { ...d, data: null } } }; return t }
if (ON) {
  globalThis.__lean = lean
  setInterval(() => { const now = performance.now(), next = []; let n = 0; for (const e of list) { if (e.a.awaited === true || now - e.t < WAIT || n > 300 || e.later !== undefined && e.a.version === e.v && e.later()) next.push(e); else if (e.a.version === e.v && (e.ok === null || e.ok())) { free(e.o || e.a, e.read, e.key); n++ } } list = next }, 1000)
  // The card gave up (too little memory, a new driver, the lid was closed): one line says so, and the page starts again as soon as the card is back, or after a few seconds. Twice within ten minutes = this city is too much for it: the light one (look=lite, best.js: the phone's city; if that one is lost too, its own guard goes on to look=plain)
  let gone = false; const KEY = 'v2-card-lost', again = () => { if (gone === 'left') return; gone = 'left'; const now = Date.now(); let last = 0; try { last = +(localStorage.getItem(KEY) || 0) } catch {} try { last = Math.max(last, +(history.state?.lost || 0)) } catch {} const twice = now - last < 6e5   // (kept in two places: where a browser stores nothing, the page would start again for ever)
    try { localStorage.setItem(KEY, String(now)) } catch {} try { history.replaceState({ ...history.state, lost: now }, '') } catch {}
    if (!twice) return location.reload(); location.replace(location.pathname + '?look=lite' + location.hash) }   // (a clean address: best.js has written all its switches into the old one, and with them the heavy city came again)
  addEventListener('webglcontextlost', (e) => { if (gone || !e.target?.isConnected) return; gone = true; const d = document.createElement('div'); d.setAttribute('role', 'status'); d.textContent = 'The graphics stopped. The city starts again in a moment.'
    d.style.cssText = 'position:fixed;left:50%;top:45%;transform:translate(-50%,-50%);z-index:99999;padding:14px 22px;border-radius:14px;background:rgba(24,20,16,.92);color:#fff;font:600 17px/1.4 system-ui,sans-serif;text-align:center'; document.body.append(d); setTimeout(again, 6000) }, true)
  addEventListener('webglcontextrestored', () => { if (gone) setTimeout(again, 1200) }, true)   // (the card forgot everything: start again)
}
