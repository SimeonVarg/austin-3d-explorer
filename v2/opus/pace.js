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
// (28 Dec) ?late=0 = as before. While the camera flew the jobs got 1.5 ms for each picture, and every step waited for a message of its own that a busy page hands over only after the
// next picture: one step for each picture, four to eight blocks a second, and 435 to 480 of 1585 blocks were still missing 5 s after the opening flight.
export const LATE = ON && q.get('late') !== '0', TICK = 1000 / 60, SPARE = +(q.get('latespare') || 3), MOST = +(q.get('latemost') || 8), BUSY = +(q.get('latebusy') || 1.5)
// While the camera moves the jobs get the time that is really free until the screen asks for the next picture. A picture that misses that moment anyway leaves them no more than before: one new block costs
// the page some 15 ms in all (its steps, its parts in the picture, the answers of the workers), and 4 to 10 ms for each picture made 33 pictures a second into 20. `now`: when this picture was asked for
export const room = (now) => { const free = TICK - (performance.now() - now) - SPARE; return free > BUSY ? Math.min(MOST, free) : BUSY }
if (LATE) pace.still = +(q.get('latestill') || 12)   // (26 ms was never used up as long as each picture had one step; now it is, and the pictures after the flight took over 200 ms)
export const waiting = () => line.length
const seen = globalThis.__paceSeen = { line: () => line.length, slices: 0, steps: 0, full: 0, ms: 0 }   // (for tests)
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
  if (reset) { from = performance.now(); reset = false; seen.slices++ }
  if (!line.length) return
  if (performance.now() - from >= pace.ms) {
    seen.full++
    if (veiled) setTimeout(() => { if (veiled && line.length) schedule(true) }, 2)
    return
  }
  if (LATE) { more(); return }
  seen.steps++; line.shift()()
  if (line.length) schedule()
}
// step after step in one task until the time is used up. (The work of a step runs a few turns of the promises after its call)
async function more() {
  const t0 = performance.now()
  do { seen.steps++; line.shift()(); for (let i = 0; i < 8; i++) await null } while (line.length && performance.now() - from < pace.ms)
  seen.ms += performance.now() - t0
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
// (hold: the camera stands and blocks still come: main.js gather lets those that are ready in together)
export const parts = { open: false, hold: false, line: [], end(most = parts.hold ? 3 : Infinity) { parts.open = false; for (const r of parts.line.splice(0, most)) r() } }
export function between() { return parts.open || parts.hold ? new Promise((r) => parts.line.push(r)) : null }
// main.js, at the start of each picture
export function paceFrame(moving, veil) { veiled = veil; pace.ms = veil ? pace.veil : moving ? pace.moving : pace.still; slice() }
// the same steps for a list
export async function each(list, fn) { let i = 0; for (const x of list) { const w = rest(); if (w) await w; fn(x, i++) } }
