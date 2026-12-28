// A worker that has nothing to do gives its garbage back (Claude Opus 5.6, 24 Dec). Lists of numbers that a finished piece of work used stay in memory until the browser collects them, and in a
// worker that does nothing more that never happens: 13 workers held 330 to 530 MB, 76 to 220 MB of it in use. There is no call for "collect now", but whoever asks for more memory than there can be
// gets a no only after everything that is free was collected. That costs about .2 s of this worker, so it happens only when enough lists went through it: MUCH after a short rest, a little after a long one.
// The worker stays, and its compiled code too. ?keep=workers (or keep=all) turns it off.
const K = (new URLSearchParams(globalThis.location?.search ?? '').get('keep') || '').split(','), ON = !K.includes('workers') && !K.includes('all'), SHORT = 2500, LONG = 15000, MUCH = 16e6, SOME = 1e6
export const before = []   // what else can go when there is a rest (28 Dec: the working lists of parts.js, 44 MB for the largest block it ever had)
let last = 0, timer = 0, open = 0, heavy = 0   // (open: pieces of work whose answer is not out yet; one that waits for its turn counts too)
const look = () => { timer = 0; if (open > 0 || heavy < SOME) return; const w = (heavy > MUCH ? SHORT : LONG) - (performance.now() - last); if (w > 20) { timer = setTimeout(look, w); return } heavy = 0; for (const f of before) f(); try { new ArrayBuffer(2 ** 35 - 65536) } catch {} }   // (32 GB: just under the size that Chrome refuses at once, without collecting; it never gives more than 2 GB in one piece)
// at the start of a piece of work, before its lists go away with the answer, and at its end
export const busy = () => { open++ }
export const weigh = (...all) => { for (const l of all) for (const b of l || []) heavy += b.byteLength || 0 }
export const tidy = () => { open--; if (!ON) return; last = performance.now(); clearTimeout(timer); timer = setTimeout(look, heavy > MUCH ? SHORT : LONG) }
