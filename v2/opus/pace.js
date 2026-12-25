// Long jobs in small steps (Claude Opus 5.6, 22 Dec). Only with ?opus=1; ?pace=0 = every job in one go, as before.
// To prepare one part of the city took .1 to 3.4 s in one go, and the picture stood still for as long. A job now asks between two steps
//     const w = rest(); if (w) await w
// All jobs together get a few ms after each picture; when those are used up, the job waits for the next picture. Many games load a world this way.
const q = new URLSearchParams(location.search), ON = q.get('opus') === '1' && q.get('pace') !== '0'
export const pace = { ms: 60, moving: +(q.get('pacems') || 6), still: 26, veil: 60, waits: 0, now: false }   // now: no waiting (tests, a picture that must be whole)
const LOG = q.has('pacelog') ? (globalThis.__pacelog = []) : null   // (?pacelog=1: names each step that took over 30 ms)
let veiled = false, from = 0, line = [], spare = 0
// (behind the loading screen nothing is to be seen: the jobs do not wait for a picture there, which comes late while the card's programs are built)
// A chain of nested timeouts is clamped to 4 ms per job in Chrome.
// Yield to the browser between jobs, sharing one deadline per frame. Never
// let several outstanding timers each start a new budget on the same frame.
let queued = false, reset = false, channel
function schedule(fresh = false) {
  reset ||= fresh
  if (queued) return
  queued = true
  if (!channel) {
    channel = new MessageChannel()
    channel.port1.onmessage = go
  }
  channel.port2.postMessage(0)
}
function go() {
  queued = false
  if (reset) { from = performance.now(); reset = false }
  if (!line.length) return
  if (performance.now() - from >= pace.ms) {
    if (veiled) setTimeout(() => { if (veiled && line.length) schedule(true) }, 2)
    return
  }
  line.shift()()
  if (line.length) schedule()
}
const slice = () => schedule(true)
export function rest() {
  if (!ON || pace.now || performance.now() - from < pace.ms) return null
  pace.waits++; if (!spare) spare = setInterval(() => { if (!line.length) { clearInterval(spare); spare = 0 } else if (performance.now() - from > 240) slice() }, 250)   // (a tab in the background makes no pictures: the city still gets ready)
  if (LOG) { const at = String(new Error().stack).split('\n').slice(2, 5).map((s) => s.trim().replace(/https?:\/\/[^/]*\/v2\//, '')).join(' < '); return new Promise((r) => line.push(() => { const t = performance.now(); r(); setTimeout(() => { const d = performance.now() - t; if (d > 30) LOG.push([Math.round(t), Math.round(d), at]) }) })) }
  return new Promise((r) => line.push(r))
}
globalThis.__rest = rest   // (for files that import nothing: opus/light.js)
// A picture of the city may be drawn in parts (opus/flow.js). What adds, changes or removes something it shows waits for the time between two such pictures
//     const g = between(); if (g) await g
export const parts = { open: false, line: [], end() { parts.open = false; for (const r of parts.line.splice(0)) r() } }
export function between() { return parts.open ? new Promise((r) => parts.line.push(r)) : null }
// main.js, at the start of each picture
export function paceFrame(moving, veil) { veiled = veil; pace.ms = veil ? pace.veil : moving ? pace.moving : pace.still; slice() }
// the same steps for a list
export async function each(list, fn) { let i = 0; for (const x of list) { const w = rest(); if (w) await w; fn(x, i++) } }
