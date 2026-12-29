// The heavy work on a block of the city goes to workers, without a copy (Claude Opus 5.6, 23 Dec). On with ?opus=1; ?bake=0 turns it off (then the page does everything itself, as before).
// Behind the loading screen the page's own thread was the limit: 36 ms for each of some 400 blocks. Most of it was simple loops over the block's corners and copying lists for the
// workers that were there already. Now a block LENDS its lists: their memory moves to the worker and comes back with the answer, nothing is copied (lend).
//   blockFile / openBlock   reading, unpacking and taking apart a .glb       lend   one piece of work on a block's lists (bake-worker.js `ops`)
// Until the answer is there the lists of that block are empty, so its steps wait for each other. If a worker fails, the block fails once and is read again the old way.
import { FAST } from '../look.js';   // (a phone stays as it was)
import { rest, LATE } from './pace.js';
import { ROOM } from './rooms.js';   // (imports nothing)
const Q = new URLSearchParams(globalThis.location?.search ?? '');
export const BAKE = { on: FAST && Q.get('opus') === '1' && Q.get('bake') !== '0' && typeof Worker !== 'undefined' && typeof document !== 'undefined', jobs: {}, time: {}, failed: 0 };   // time: per kind of work [how often, ms at work, ms until the answer was here]
globalThis.__bake = BAKE;
// The lists the block loader and the trees ask for one after the other. Each question had to wait for its turn on the busy page: ten of them took 7 s before the first block was asked for.
// Now all are read at once when the page opens, and the answer is simply there (`globalThis.__soon`, in place of fetch).
const LISTS = ['tiles/manifest.json', 'north/coverage.json', 'opus/towers.json', 'opus/shapes/hide.json', 'opus/shapes/index.json', 'tiles/coats.json', 'data/roof_glass.json',
  'north/canopy.json', 'data/trees/safe_city.json', 'data/trees/safe_osm.json', 'opus/trees-city.bin', 'opus/trees-grow.bin', 'opus/drop.json', 'data/trees/exclude.json', 'north/roadtrees.bin', 'data/trees-real/manifest.json'];
const kept = new Map(), first = () => new Promise((r) => { if (globalThis.scheduler?.postTask) scheduler.postTask(r, { priority: 'user-blocking' }); else { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); } });
if (BAKE.on) { for (const f of LISTS) { const href = new URL('../' + f, import.meta.url).href; kept.set(href, fetch(href, /^(tiles|north.cov|opus.shapes)/.test(f) ? { cache: 'no-cache' } : {}).then(async (r) => (r.ok ? { buf: await r.arrayBuffer(), status: r.status } : null)).catch(() => null)); }
  globalThis.__soon = async (url, how) => { const href = new URL(url, location.href).href, p = kept.get(href); kept.delete(href); const k = p && await p; if (!k) return fetch(url, how);
    const text = () => new TextDecoder().decode(k.buf); return { ok: true, status: k.status, arrayBuffer: async () => { await first(); return k.buf; }, text: async () => text(), json: async () => { await first(); return JSON.parse(text()); } }; }; }
const MANY = Math.max(2, Math.min(+(Q.get('bakers') || 6), (globalThis.navigator?.hardwareConcurrency || 4) - 2)), pool = [], waits = new Map(); let seq = 0;
function off(why) { if (BAKE.on) console.warn('[bake] off:', why); BAKE.on = false; for (const w of waits.values()) w.no(new Error('bake ' + why)); waits.clear(); }
// Each worker has to translate a loop into fast code for itself, and that cost as much processor time as the loops (59 s on six workers). So each kind of work has its own worker.
// (final: not on all six, each would have to translate the decoder; ?finalcrew=2,4 = which ones, for measuring)
const HOME = { final: (Q.get('finalcrew') || (MANY < 3 ? '0,1' : '2,4')).split(',').map(Number), roofs: [0, 1], cover: [2], crowns: [2], trees: [2], stems: [2], pack: [3], short: [3], parts: [4], clay: [4], walls: [5], mid: [5] };
// (28 Dec) The crowns of the trees and the trees of the city (7 to 17 s of work) had the same worker as the covers, which every block needs: until they were done not one block stood, for 5 to 10 s of the loading screen
if (LATE) Object.assign(HOME, { crowns: [0, 1, 5], trees: [0, 1, 5], stems: [0, 1, 5], cover: [2, 4], sheets: [0, 1] });
function crew(op) {
  while (pool.length < MANY) { const w = new Worker(new URL('./bake-worker.js' + location.search, import.meta.url), { type: 'module' }); w.load = 0; pool.push(w);
    w.onmessage = ({ data }) => { w.load--; const j = waits.get(data.no); if (!j) return; waits.delete(data.no); const t = BAKE.time[j.op] ||= [0, 0, 0]; t[0]++; t[1] += data.ms || 0; t[2] += performance.now() - j.t0; j.yes(data); };
    w.onerror = (e) => off(e.message || 'worker'); }
  const at = HOME[op], some = at ? pool.filter((w, i) => at.some((k) => k % MANY === i)) : pool; return some.reduce((a, b) => (b.load < a.load ? b : a));
}
function ask(op, job, lent = [], signal = null, more = []) {
  return new Promise((yes, no) => { const id = ++seq, w = crew(op); w.load++; BAKE.jobs[op] = (BAKE.jobs[op] || 0) + 1;
    const stop = () => { if (!waits.delete(id)) return; w.postMessage({ stop: id }); no(new DOMException('aborted', 'AbortError')); };
    waits.set(id, { yes: (d) => { signal?.removeEventListener('abort', stop); yes(d); }, no, op, t0: performance.now() }); signal?.addEventListener('abort', stop, { once: true });
    w.postMessage({ no: id, op, job, lent }, [...lent, ...more]); });
}
const swap = (v, b, c) => (!v || typeof v !== 'object' ? v : ArrayBuffer.isView(v) ? (v.buffer === b ? new v.constructor(c, v.byteOffset, v.length) : v) : Array.isArray(v) ? v.map((x) => swap(x, b, c)) : v.constructor === Object ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, swap(x, b, c)])) : v);
// every list of a block, by the memory it lies in
function holders(obj) {
  const H = new Map(), put = (h) => { const A = h.array; if (!A?.buffer) return; let l = H.get(A.buffer); if (!l) H.set(A.buffer, l = []); if (!l.some((x) => x.h === h)) l.push({ h, C: A.constructor, o: A.byteOffset, n: A.length }); };
  obj.traverse((o) => { const g = o.geometry; if (!g) return; for (const k in g.attributes) { const a = g.attributes[k]; put(a.isInterleavedBufferAttribute ? a.data : a); } if (g.index) put(g.index); });
  return H;
}
const lists = (v, f, deep = 0) => { if (!v || typeof v !== 'object') return; if (ArrayBuffer.isView(v)) { f(v); return; } if (deep > 6) return; for (const k in v) lists(v[k], f, deep + 1); };
// Only a list that came out of the block's own file, or from a worker, is lent. Any other one may also belong to a model that is kept for the next time (terraces, courtyards): it is copied once, the copy is lent.
const own = new WeakSet();
// -> what the worker made, or null (then the page does it itself: every list is back in its place)
export async function lend(obj, op, job) {
  const A = answers.get(obj); if (A) return answer(A, op, job, obj);   // (?final=1, below: the file of this model says it)
  const H = holders(obj), lent = new Set(); lists(job, (A) => { if (H.has(A.buffer)) lent.add(A.buffer); });
  for (const b of lent) if (!own.has(b)) { const c = b.slice(0), l = H.get(b); own.add(c); BAKE.copied = (BAKE.copied || 0) + b.byteLength; H.delete(b); H.set(c, l); for (const x of l) x.h.array = new x.C(c, x.o, x.n); job = swap(job, b, c); lent.delete(b); lent.add(c); }
  const all = [...lent], { out, back, error } = await ask(op, job, all);
  back.forEach((b, i) => { for (const x of H.get(all[i])) x.h.array = new x.C(b, x.o, x.n); own.add(b); }); lists(out, (A) => own.add(A.buffer));
  if (BAKE.seen) { const w = rest(); if (w) await w; }   // (after the loading screen what the page does with an answer waits for its turn between two pictures: three answers at once made a stop)
  if (error) { BAKE.failed++; console.warn('[bake]', op, error); if (BAKE.failed > 5) off('too many errors'); return null; }
  return out;
}
// work on lists that belong to no block (trees): they are copied to the worker. null: the page does it itself
export async function away(op, job) { try { const { out, error } = await ask(op, job); if (error) throw new Error(error); return out; } catch (e) { console.warn('[bake]', op, e.message); return null; } }
BAKE.away = away;
// Files that come packed (cars, windows of the sky, marks ...) are unpacked in a worker too: twenty places of the page ask for it in the same words, so it is done here once for all of them.
if (BAKE.on && typeof DecompressionStream !== 'undefined') { const Own = BAKE.gzip = DecompressionStream;
  globalThis.DecompressionStream = class { constructor(kind) { if (kind !== 'gzip') return new Own(kind); const got = [];
    const t = new TransformStream({ transform(c) { got.push(c instanceof Uint8Array ? c : new Uint8Array(c.buffer || c)); },
      async flush(to) { const all = new Blob(got), r = BAKE.on ? await away('unzip', { all }) : null; to.enqueue(new Uint8Array(r ? r.b : await new Response(all.stream().pipeThrough(new Own('gzip'))).arrayBuffer())); } });
    this.readable = t.readable; this.writable = t.writable; } }; }
BAKE.lend = lend;   // (light.js and parts.js import nothing: workers and tools read them too)
export const listOf = (a) => { const il = a.isInterleavedBufferAttribute; return { S: il ? a.data.array : a.array, w: il ? a.data.stride : a.itemSize, o: il ? a.offset : 0, n: a.count, norm: !!a.normalized }; };
// ?final=1 (28 Dec). The answers of the workers for a building model are made once, at the release (final.js, tools/final-shapes.mjs), and the page asks for that file in place of the model. It has the
// same names, materials and bounds, but its lists hold four zeros each. All steps of the page stay as they are; only lend() hands out what the file says. Nobody may read the zeros: a question that is not in
// the file is an error, never `null` (then the page would work on them and draw a wrong building), and tiles.js reads the model itself. ?final=check: a list that is read all the same throws and stands in __fin.threw
const FINAL = Q.get('final') || '1', CHECK = FINAL === 'check';   // (|| '1' = on for all, ?final=0 = off)
// with one of these in the address a list would be another one than in the file
const OTHER = ['oneform', 'roofsheet', 'poolwater', 'glassreal', 'towers', 'ownbars', 'ao', 'light', 'cut', 'rooms', 'hours', 'hshop', 'parts', 'packtogether', 'veilold', 'pits', 'cover', 'late', 'strips', 'shapes', 'display', 'cladding', 'finish', 'membrane'];
// asked: files; used: models that stand; fell: went back to the model itself, `why`; early: asked for before the list was here; misfit: the list has a file, but of another model; ms: decoding; off: the switch that turns it off
export const FIN = FINAL !== '0' ? { asked: 0, used: 0, fell: 0, threw: [], why: [], early: 0, misfit: 0, files: 0, ms: 0, off: !BAKE.on ? 'bake' : !LATE ? 'late' : OTHER.find((k) => Q.has(k)) || '' } : null; if (FIN) globalThis.__fin = FIN;
let files = null; const answers = new WeakMap(), heights = new WeakMap();
if (FIN && !FIN.off) fetch(new URL('./final/fin.json', import.meta.url), { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).then((j) => { if (j) { files = j; FIN.files = Object.keys(j).length; } }).catch((e) => console.warn('[final]', e.message));
const must = (ok, what) => { if (!ok) throw new Error('final: ' + what); };
// the file for this block, or null = the model itself
export function finOf(s, level) {
  const d = s.def; if (!FIN || FIN.off || !BAKE.on || !d.shape || level !== 'lod0' || s.nofin || d.low || d.lowFoot || d.shapeCut || d.shapeFoot || d.swim || d.membrane) return null;
  if (!files) { FIN.early++; return null; }
  const k = d.id.slice(6), e = Object.hasOwn(files, k) ? files[k] : null; if (!e) return null;
  // `of`: the size of the model the file was made from. The release puts other models in place of some (murals without the artwork) and changes the size in shapes/index.json: then the file is of the old one
  if (!(e.of > 0) || e.of !== d.bytes?.[0]) { if (!FIN.misfit++) console.warn('[final]', d.id, 'the file in the list is of another model (size', e.of, 'and', d.bytes?.[0] + '): the model itself is read, here and wherever it is so'); return null; }
  return { url: new URL(`./final/${k}.fin.gz?v=${encodeURIComponent(e.src)}${String(e.from).slice(0, 8)}`, import.meta.url).href, from: e.from, src: e.src };
}
export async function finFile(f, signal) {
  FIN.asked++; const { out, error } = await ask('final', { ...f, night: ROOM.on() }, [], signal); if (error) throw failure(error);
  lists(out.fin, (A) => own.add(A.buffer)); FIN.ms += out.took; if (BAKE.seen) { const w = rest(); if (w) await w; } return out;
}
// the model is open: from now on its questions are answered from the file. (`file` lets go of the lists: an old function that kept such an answer once held 970 MB)
export function finKeep(obj, file) {
  const A = file.fin; file.fin = null; obj.traverse((o) => { if (o.isMesh) must(o.geometry.boundingBox && o.geometry.boundingSphere, 'no bounds'); });
  heights.set(obj, A.raster); A.raster = null; answers.set(obj, A);
  if (CHECK) obj.traverse((o) => { const g = o.geometry; if (!g) return; for (const k in g.attributes) g.attributes[k].array = watched(g.attributes[k].array, o.name + ' ' + k); if (g.index) g.index.array = watched(g.index.array, o.name + ' index'); });
}
export const finHas = (obj) => answers.has(obj);
BAKE.shop = (obj) => answers.get(obj)?.shop;   // (hours.js. undefined: no such file; null: no shop)
// the model's heights for main.js, once. undefined: no such file; null: nothing of it is tall enough
export function finHeights(obj) { const h = heights.get(obj); heights.delete(obj); return h; }
async function answer(A, op, job, obj) {
  let out = op === 'sheets' || op === 'parts' || op === 'pack' ? A[op] : null; must(out, op + ' is not in the file'); A[op] = null;   // (taken out: each is asked for once)
  if (op === 'sheets') must(out.dry === true && out.skins.length === job.meshes.length, 'sheets of other meshes');
  else if (op === 'parts') must(out.length === job.list.length && out.every((p, i) => p.kind === job.list[i].kind && (p.kind !== 'pane' || !!job.list[i].rooms === A.night)), 'other glass or walls');
  else { const jobs = job.batch || [job]; must(ROOM.on() === A.night, 'another time of day'); const L = []; obj.traverse((o) => { if (o.isMesh) L.push(o); });
    must(out.items.length === jobs.length && out.items.every((p, i) => same(p, jobs[i].g.attributes) && L.some((o) => o.name === A.names[i] && o.geometry.attributes.position.array === jobs[i].g.attributes.position.array)), 'other meshes'); if (!job.batch) out = out.items[0]; }
  if (CHECK && op !== 'pack') for (const o of op === 'parts' ? out : [out.skins]) for (const k in o) if (ArrayBuffer.isView(o[k])) o[k] = watched(o[k], op + ' ' + k);
  if (BAKE.seen) { const w = rest(); if (w) await w; } return out;
}
// the packed lists belong to this mesh: each list it has is in them. (Glass and mirror glass have the same lists: the name of the mesh is asked for too)
const same = (p, g) => { const L = new Set([...p.corner, ...p.surface, ...p.flat].map((c) => c.name)); return !!p.ao === ('_ao' in g) && Object.keys(g).every((k) => k === 'position' || k === '_ao' || L.has(k)); };
// light.js is through: all was asked for, and no piece kept its zeros. (It leaves a piece as it is when two share a material, with too many lists, or when the workers were turned off in the middle)
export function finDone(obj) {
  const A = answers.get(obj); must(A && !A.sheets && !A.pack && !A.parts?.length, 'not all was asked for');
  obj.traverse((o) => { if (o.isMesh) must(o.geometry.isInstancedBufferGeometry || o.parent.geometry?.isInstancedBufferGeometry, o.name + ' was not packed'); }); answers.delete(obj); FIN.used++;
}
export function finFell(id, e) { FIN.fell++; if (FIN.why.length < 60) FIN.why.push(id + ': ' + e.message); console.warn('[final]', id, e.message, '- the model itself is read'); }
// (?final=check) a list that knows how long it is, and nothing else
const OPEN = new Set(['length', 'byteLength', 'BYTES_PER_ELEMENT', 'constructor', Symbol.toStringTag]);
function watched(list, name) {
  const no = (k) => { const e = new Error(`final: ${name} [${String(k)}] was read`); FIN.threw.push(name + ' [' + String(k) + '] ' + (e.stack || '').split('\n').slice(3, 6).map((l) => l.trim().replace(/^at |https?:\/\/[^/]*/g, '')).join(' < ')); throw e; };
  return new Proxy(list, { get: (t, k) => (OPEN.has(k) ? t[k] : no(k)), set: (t, k) => no(k), has: (t, k) => no(k), ownKeys: () => no('all') });
}
const failure = (error) => (error === 'AbortError' ? new DOMException('aborted', 'AbortError') : new Error(error.split('\n')[0]));
// a block's file, read and taken apart in a worker. (north/ comes out of packs on the live site, and only the page can ask those: opus/northpack.js)
const views = new WeakMap(), ready = new WeakSet(); let dec = '';
export async function blockFile(url, zip, signal) {
  let buf = null; if (globalThis.__northpack && url.includes('/north/')) { const r = await fetch(url, { signal }); if (!r.ok) throw new Error(url + ' ' + r.status); buf = await r.arrayBuffer(); }
  dec ||= import.meta.resolve('three/addons/libs/meshopt_decoder.module.js');
  const { out, error } = await ask('file', { url, buf, zip, dec }, [], signal, buf ? [buf] : []);
  if (error) throw failure(error);
  for (const b of out.views || []) own.add(b); if (BAKE.seen) { const w = rest(); if (w) await w; } return out;
}
export function openBlock(loader, file, path) {
  if (file.raw) return loader.parseAsync(file.raw, path);
  if (!ready.has(loader)) { ready.add(loader); loader.register((parser) => ({ name: 'BAKE_lists', loadBufferView: (i) => { const v = views.get(parser.json); return v ? Promise.resolve(v[i]) : null; } })); }
  const json = JSON.parse(file.json); views.set(json, file.views); return loader.parseAsync(json, path);
}
