// What the page no longer needs goes out of its memory (Claude Opus 5.6, 24 Dec). Only with ?opus=1. Each cut can be turned off alone:
// ?keep=pictures  ?keep=numbers  ?keep=tables  ?keep=workers ...  (several: ?keep=pictures,tables), all of them: ?keep=all
// No cut changes a number that the card has: what goes is the second copy, after the card (or somebody else) has the first.
const q = new URLSearchParams(globalThis.location?.search ?? ''), KEEP = new Set((q.get('keep') || '').split(',')), LITE = q.get('lite') === '1', ON = (q.get('opus') === '1' || LITE) && !KEEP.has('all')   // (30 Dec: the phone's city too)
export const cut = (name) => ON && !KEEP.has(name)
export const gone = { pictures: 0, pictureMB: 0 }; if (ON) globalThis.__letgo = gone
// A picture made of numbers that is sent once and that nobody in the page reads again (lean.js picture)
const once = (t) => { t.onUpdate = () => { t.onUpdate = null; const s = t.source, d = s.data; if (d && d.data) { gone.pictures++; gone.pictureMB += d.data.byteLength / 1e6; s.data = { ...d, data: null } } }; return t }   // (the phone has no lean.js: the same cut)
export const numbers = (t) => (!cut('numbers') ? t : globalThis.__lean ? globalThis.__lean.picture(t) : LITE ? once(t) : t)
// An unpacked picture (ImageBitmap) that is sent to the card once: after that only its size stays. four bytes a dot, a picture of 3072 x 4992 is 61 MB
export function sentOnce(t) {
  if (!cut('pictures')) return t
  const b = t.image; if (!b || typeof b.close !== 'function') return t
  t.onUpdate = () => { t.onUpdate = null; gone.pictures++; gone.pictureMB += b.width * b.height * 4 / 1e6; t.source.data = { width: b.width, height: b.height }; b.close() }
  return t
}
// A canvas that was drawn once and is sent to the card once (the names over the shops): after that the canvas gives its dots back, only the size stays
export function drawnOnce(t) {
  if (!cut('pictures')) return t
  t.onUpdate = () => { t.onUpdate = null; const c = t.image, width = c.width, height = c.height; gone.pictures++; gone.pictureMB += width * height * 4 / 1e6; t.source.data = { width, height }; c.width = c.height = 0 }
  return t
}
