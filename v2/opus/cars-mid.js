// The two car copies between the good near one (10,400 triangles) and the far one (34): opus/cars-mid.bin.gz, made from the near models by
// opus-proof/next/carmid/tools/make.mjs (Claude Opus 5.6, 29 Dec). Part of cars.js, only with ?opus=1. ?carmidgood=0: without them, as before.
//   good (to 130 m)  1,590 to 1,700 triangles: lamps, grille, pillars, mirrors, spoked wheels; closed dark glass, nothing inside
//   mid  (to 210 m; outside the view to 150 m)  480 to 520, in the place of the old box of 310
// They wear the near cars' paint material and its attributes: no new program for the card. Only vehicles.js asks for this file (it may be missing).
import * as THREE from 'three';
const ask = new URLSearchParams(globalThis.location?.search);
export const GOOD = ask.get('opus') === '1' && ask.get('carmidgood') !== '0';

// New shapes for each caller (cars.js lifts the roof rails of its own), from one download. null: no file, or not here in time, then the caller stays with the old box.
let file = null;
const load = async () => { const r = await fetch(new URL('./cars-mid.bin.gz', import.meta.url)); if (!r.ok) throw Error('cars-mid ' + r.status); let b = new Uint8Array(await r.arrayBuffer()); if (b[0] === 31 && b[1] === 139) b = new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()); return b.buffer; };
export const askMiddle = () => GOOD ? file ||= load().catch((e) => { console.info('Opus cars: no middle copies', e.message); return null; }) : null;
export async function middleCars(wait = 1500) { const asked = askMiddle(), b = asked && await Promise.race([asked, new Promise((r) => setTimeout(r, wait, null))]); try { return b ? { ...readMiddle(b), Queue } : null; } catch (e) { console.info('Opus cars: no middle copies', e.message); return null; } }

export function readMiddle(buf) {      // -> { good: [5 shapes], mid: [5 shapes] }
  const head = new Uint32Array(buf, 0, 2); if (head[0] !== 0x44494d43) throw Error('cars-mid header');
  const ink = new Float32Array(buf, 8, head[1] * 4), out = []; let o = 8 + head[1] * 16;
  const take = (Kind, n) => { const a = new Kind(buf, o, n); o += Math.ceil(a.byteLength / 4) * 4; return a; };
  for (let m = 0; m < 10; m++) {
    const [n, k] = take(Uint32Array, 2), p = take(Int16Array, n * 3), ix = take(Uint16Array, k * 3), nr = take(Int8Array, n * 3), dye = take(Uint8Array, n), col = new Float32Array(n * 3), panel = new Uint8Array(n);
    for (let i = 0; i < n; i++) { const c = dye[i] * 4; col[i * 3] = ink[c]; col[i * 3 + 1] = ink[c + 1]; col[i * 3 + 2] = ink[c + 2]; panel[i] = ink[c + 3] * 255 + .5; }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(p, (v) => v * .0002), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(nr), 3, true));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('bodyPanel', new THREE.BufferAttribute(panel, 1, true)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(ix), 1)); g.userData.dye = dye.map((d) => d === 37 || d > 38 ? 18 : d); out.push(g);      // dye: the colour's number in vehicles.json. flow.js lights the lamps by it: 37 (the good copy's lamp glass), 39 and 40 (the glass and the rings of a front lamp: dark by day, lit after dark) count as 'lens'
  }
  return { good: out.slice(0, 5), mid: out.slice(5) };
}

// Cars that want the good copy, nearest first, `most` of them. Filled anew for each list of parked cars; the same arrays every time.
// Nearest first without sorting: the squared distances are counted in 128 steps, and the step where the places run out is found.
const ROOM = 3000, STEPS = 128;
export class Queue {
  constructor() { this.e = new Float32Array(ROOM); this.c = new Array(ROOM).fill(null); this.m = new Uint8Array(ROOM); this.i = new Uint16Array(ROOM); this.count = new Uint16Array(STEPS); this.n = 0; }
  put(e, c, m, i) { const n = this.n; if (n >= ROOM) return false; this.e[n] = e; this.c[n] = c; this.m[n] = m; this.i[n] = i; this.n++; return true; }
  // the good copies into `good`, the rest into `mid`; the number of good ones
  share(good, mid, most, reach2) {
    let cut = STEPS, left = 0, done = 0; const k = STEPS / reach2;
    if (this.n > most) { this.count.fill(0); for (let n = 0; n < this.n; n++) this.count[Math.min(STEPS - 1, this.e[n] * k | 0)]++; let sum = 0; for (cut = 0; sum + this.count[cut] <= most; cut++) sum += this.count[cut]; left = most - sum; }
    for (let n = 0; n < this.n; n++) { const s = Math.min(STEPS - 1, this.e[n] * k | 0), yes = s < cut || s === cut && left-- > 0; (yes ? good : mid)[this.m[n]].car(this.c[n], this.i[n]); if (yes) done++; }
    return done;
  }
}
