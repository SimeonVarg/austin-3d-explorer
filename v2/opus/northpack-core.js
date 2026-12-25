// North packs, the reading half (Claude Opus 5.6, 2026-12-22). Runs in a worker (northpack-worker.js); node runs the same code to check
// every packed file. The packs are made by tools/build-packs.mjs. One pack = many files of v2/north, next to each other on the map.
//
// How a file is held (its code in the index):
//   s  as it is            z  deflated            t  a tile, "N1" form, deflated            0-9  a JPEG without its first bytes (index.heads)
//
// N1: the tiles are meshopt-compressed GLBs, and meshopt's bytes hardly deflate. So the builder undoes meshopt for the three big streams
// and stores them in a form that deflates well. Reading gives a GLB with the SAME numbers in every attribute (checked at build):
//   POSITION  most vertices repeat a recent vertex (three faces share a corner): one byte says how many vertices back (0 = a new one);
//             new ones are the difference from the vertex before, low bytes and high bytes apart
//   NORMAL    the stored octahedral form; opened here with the same arithmetic as meshopt's own filter
//   COLOR_0   as it is
//   the rest  (indices, _BUILDING, _AO...) stays meshopt, and the app's GLTFLoader opens it as before
const HEAD = 16, OP = 16;

export function decodeTile(src) {                       // Uint8Array (the inflated N1 bytes, 4-byte aligned) -> ArrayBuffer (a GLB)
  const h = new Uint32Array(src.buffer, src.byteOffset, 4), nOps = h[3], jsonLen = h[1], binLen = h[2];
  if (h[0] !== 0x31504e41) throw new Error('not an N1 tile');
  const ops = new Uint32Array(src.buffer, src.byteOffset + HEAD, nOps * 4);
  const total = 28 + jsonLen + binLen, out = new ArrayBuffer(total), u8 = new Uint8Array(out), dv = new DataView(out);
  dv.setUint32(0, 0x46546c67, true); dv.setUint32(4, 2, true); dv.setUint32(8, total, true);
  dv.setUint32(12, jsonLen, true); dv.setUint32(16, 0x4e4f534a, true);
  let p = HEAD + nOps * OP;
  u8.set(src.subarray(p, p + jsonLen), 20); p += jsonLen;
  dv.setUint32(20 + jsonLen, binLen, true); dv.setUint32(24 + jsonLen, 0x004e4942, true);
  const bin = 28 + jsonLen;
  for (let i = 0; i < nOps; i++) {
    const kind = ops[i * 4], at = bin + ops[i * 4 + 1], count = ops[i * 4 + 2], extra = ops[i * 4 + 3];
    if (kind === 0) { u8.set(src.subarray(p, p + extra), at); p += extra; }
    else if (kind === 1) { p = positions(src, p, new Uint16Array(out, at, count * 4), count, extra); }
    else if (kind === 2) { octahedral(src, p, new Int8Array(out, at, count * 4), count); p += count * 4; }
    else throw new Error('N1 part ' + kind);
  }
  if (p !== src.length) throw new Error('N1 length');
  return out;
}
function positions(src, p, o, count, fresh) {
  const x0 = p + count, x1 = x0 + fresh, y0 = x1 + fresh, y1 = y0 + fresh, z0 = y1 + fresh, z1 = z0 + fresh;
  let n = 0;
  for (let i = 0, q = 0; i < count; i++, q += 4) {
    const back = src[p + i];
    if (back) { const r = q - back * 4; o[q] = o[r]; o[q + 1] = o[r + 1]; o[q + 2] = o[r + 2]; continue; }
    const a = src[x0 + n] | (src[x1 + n] << 8), b = src[y0 + n] | (src[y1 + n] << 8), c = src[z0 + n] | (src[z1 + n] << 8); n++;
    const X = (a >>> 1) ^ -(a & 1), Y = (b >>> 1) ^ -(b & 1), Z = (c >>> 1) ^ -(c & 1);     // (signed difference; the array wraps at 16 bits)
    if (q) { o[q] = o[q - 4] + X; o[q + 1] = o[q - 3] + Y; o[q + 2] = o[q - 2] + Z; } else { o[0] = X; o[1] = Y; o[2] = Z; }
  }
  if (n !== fresh) throw new Error('N1 positions');
  return z1 + fresh;
}
function octahedral(src, p, o, count) {
  const f = Math.fround, s = new Int8Array(src.buffer, src.byteOffset + p, count * 4);
  let k0 = NaN, r0 = 0, r1 = 0, r2 = 0; const w = new Int32Array(1), b = new Int8Array(w.buffer);
  for (let q = 0, e = count * 4; q < e; q += 4) {
    let x = s[q], y = s[q + 1]; const one = s[q + 2];
    b[0] = x; b[1] = y; b[2] = one;                                         // walls repeat their normal: keep the last answer
    if (w[0] !== k0) {
      k0 = w[0];
      let z = one - Math.abs(x) - Math.abs(y); const t = z >= 0 ? 0 : z;
      x += x >= 0 ? t : -t; y += y >= 0 ? t : -t;
      const g = f(127 / f(Math.sqrt(f(x * x + y * y + z * z))));
      const v = f(x * g), u = f(y * g), c = f(z * g);
      r0 = Math.trunc(f(v + (v >= 0 ? 0.5 : -0.5))); r1 = Math.trunc(f(u + (u >= 0 ? 0.5 : -0.5))); r2 = Math.trunc(f(c + (c >= 0 ? 0.5 : -0.5)));
    }
    o[q] = r0; o[q + 1] = r1; o[q + 2] = r2; o[q + 3] = s[q + 3];
  }
}

export async function inflate(bytes) {
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
}
export async function open(code, bytes, heads) {        // the stored bytes of one file -> ArrayBuffer of the file
  if (code === 's') return bytes.slice().buffer;
  if (code === 'z') return (await inflate(bytes)).buffer;
  if (code === 't') return decodeTile(await inflate(bytes));
  const h = heads[code]; if (!h) throw new Error('unknown code ' + code);
  const o = new Uint8Array(h.length + bytes.length); o.set(h); o.set(bytes, h.length); return o.buffer;
}

// index.json -> name -> where it is. Names are kept short in the index: "~" = the roof map (membrane/ID.jpg) of the tile before it.
// A BLOCK is what one request brings: files that are always wanted together lie side by side, so a tile comes with its roof map, a
// lawn cell with its walks and plants, a photo tile with its three siblings (the ground asks for all four children of a square).
const blockKey = (name) => { const m = /^base\/(\d+)_(\d+)_(\d+)\./.exec(name); return m ? `${m[1]}/${m[2] >> 1}/${m[3] >> 1}` : name.replace(/^membrane\//, '').replace(/\..*$/, ''); };
export function readIndex(json) {
  if (json.v !== 1) throw new Error('north packs: index version ' + json.v);
  const files = new Map(), heads = (json.heads || []).map((b) => Uint8Array.from(atob(b), (c) => c.charCodeAt(0)));
  let blocks = 0;
  for (const p of json.packs) {
    const names = p.n.split('|'), lens = p.l.split(' '); let off = 0, before = '', key = null, block = null;
    names.forEach((s, i) => {
      const name = s === '~' ? 'membrane/' + before + '.jpg' : (p.p || '') + s, len = parseInt(lens[i], 36), k = blockKey(name);
      if (s !== '~') before = s.replace(/\.[^.]*$/, '');
      if (k !== key) { block = { pack: p.f, off, len: 0, files: [] }; key = k; blocks++; }
      const e = { name, off, len, code: p.c.length === 1 ? p.c : p.c[i], block };
      block.files.push(e); block.len += len; files.set(name, e); off += len;
    });
  }
  return { files, heads, blocks, bases: json.bases && json.bases.length ? json.bases : ['./'], spare: json.spare || null };
}

const TYPE = { glb: 'model/gltf-binary', jpg: 'image/jpeg', png: 'image/png', json: 'application/json' };
export const typeOf = (name) => TYPE[name.slice(name.lastIndexOf('.') + 1)] || 'application/octet-stream';

// The reader: get(name) -> { promise of an ArrayBuffer, cancel() }, or null when the packs do not hold that file.
//   - one HTTP range request a block. The same block is always the same range of the same address, so the browser keeps it for the next
//     visit. "?r=" makes each range its own address: Chrome lets only ONE request at a time read an address it is storing (measured:
//     6 ranges of one file 1488 ms, with their own ?r= 239 ms). Vercel's and GitHub's CDN ignore it (checked: still a cache HIT).
//   - what came along and was not asked for yet waits in memory (the last KEEP files).
//   - cancel() drops one file; the request is stopped when nobody waits for its block any more.
export function makeReader(index, indexUrl, opt = {}) {
  const KEEP = opt.keep ?? 256, TRIES = 3, doFetch = opt.fetch || ((u, o) => fetch(u, o)), bases = index.bases.map((b) => new URL(b, indexUrl).href);
  const stats = { files: 0, requests: 0, bytes: 0, cancelled: 0, failed: 0 }, kept = new Map(), whole = new Map();
  const spare = index.spare && new URL(index.spare, indexUrl).href, two = spare && !opt.fetch && globalThis.__again?.lines ? globalThis.__again.lines() : null;   // (opus/again.js: a second address of the same files, for when the way to the first one stalls)
  let base = 0, noRange = 0;                                 // noRange: blocks in a row that only came as a whole pack (a browser or host without ranges)

  function get(name) {
    const e = index.files.get(name); if (!e) return null;
    const job = { e, done: false };
    job.promise = new Promise((res, rej) => { job.res = res; job.rej = rej; }); job.promise.catch(() => {});
    const bytes = kept.get(name), b = e.block;
    if (bytes) { kept.delete(name); finish(job, bytes); }
    else if (b.jobs) b.jobs.push(job);                       // (its block is on the way)
    else { b.jobs = [job]; b.ctrl = new AbortController(); load(b, b.ctrl); }
    return { promise: job.promise, cancel() {
      if (job.done) return; job.done = true; stats.cancelled++;
      job.rej(Object.assign(new Error('aborted'), { name: 'AbortError' }));
      if (b.jobs && b.jobs.every((j) => j.done)) { b.ctrl.abort(); b.jobs = b.ctrl = null; }
    } };
  }
  async function finish(job, bytes) {
    if (job.done) return;
    try { const buf = await open(job.e.code, bytes, index.heads); if (!job.done) { job.done = true; stats.files++; job.res(buf); } } catch (err) { fail(job, err); }
  }
  function fail(job, err) { if (!job.done) { job.done = true; stats.failed++; job.rej(err); } }

  async function load(b, ctrl) {
    let bytes = null, error = null; const first = base;          // (the address that answered last)
    for (let n = 0; n < TRIES * bases.length && !bytes && !ctrl.signal.aborted && noRange < 2; n++) {
      if (n) await new Promise((r) => setTimeout(r, 250 * n));   // once more; then the next address, if the index lists one
      const at = (first + Math.floor(n / TRIES)) % bases.length;
      try { bytes = await range(b, bases[at], ctrl.signal); base = at; } catch (err) { error = err; }
    }
    if (!bytes && !ctrl.signal.aborted) for (let n = 0; n < bases.length && !bytes; n++) try { const at = (first + n) % bases.length; bytes = await all(b, bases[at]); base = at; noRange++; } catch (err) { error = error || err; }
    if (b.ctrl !== ctrl) return;                             // (cancelled, and perhaps asked for again since)
    const jobs = b.jobs; b.jobs = b.ctrl = null;
    if (!bytes) { for (const j of jobs) fail(j, error || new Error('no answer')); return; }
    for (const e of b.files) {
      const part = bytes.subarray(e.off - b.off, e.off - b.off + e.len), mine = jobs.filter((j) => j.e === e);
      if (mine.length) for (const j of mine) finish(j, part);
      else { kept.delete(e.name); kept.set(e.name, part.slice()); if (kept.size > KEEP) kept.delete(kept.keys().next().value); }
    }
  }
  async function range(b, from, signal) {
    if (whole.has(b.pack)) return cut(b, whole.get(b.pack));
    stats.requests++;
    const file = `${b.pack}?r=${b.off.toString(36)}-${b.len.toString(36)}`, how = { headers: { Range: `bytes=${b.off}-${b.off + b.len - 1}` }, signal, credentials: 'omit', cache: 'force-cache' };   // (a pack's name changes with its content: a kept copy is always right)
    let r, u = null;
    if (two) ({ r, u } = await two((i, stop) => doFetch((i ? spare : from) + file, { ...how, signal: stop }), signal)); else r = await doFetch(from + file, how);
    if (r.status === 206) {
      u ||= new Uint8Array(await r.arrayBuffer()); stats.bytes += u.length;
      if (u.length !== b.len) throw new Error(`pack ${b.pack}: ${u.length} bytes, not ${b.len}`);
      noRange = 0; return u;
    }
    if (r.status !== 200) throw new Error('pack ' + b.pack + ' ' + r.status);
    return cut(b, keepWhole(b.pack, u ? new Response(u) : r));                     // a server without ranges sends the whole pack
  }
  function all(b, from) {                                    // the last way: the whole pack, no range asked
    if (!whole.has(b.pack)) { stats.requests++; keepWhole(b.pack, doFetch(from + b.pack, { credentials: 'omit', cache: 'force-cache' })); }
    return cut(b, whole.get(b.pack));
  }
  function keepWhole(pack, answer) {                         // (the last 4 stay in memory: up to 12 MB each)
    const bytes = (async () => { const r = await answer; if (!r.ok) throw new Error('pack ' + pack + ' ' + r.status); const u = new Uint8Array(await r.arrayBuffer()); stats.bytes += u.length; return u; })();
    whole.set(pack, bytes); bytes.catch(() => { if (whole.get(pack) === bytes) whole.delete(pack); }); if (whole.size > 4) whole.delete(whole.keys().next().value);
    return bytes;
  }
  async function cut(b, bytes) { const u = await bytes; if (u.length < b.off + b.len) throw new Error('pack ' + b.pack + ' is too short'); return u.subarray(b.off, b.off + b.len); }
  return { get, has: (name) => index.files.has(name), stats };
}

// Messages in, messages out (the worker and the in-page fallback share it).   in: {id,name} {id,cancel} {id,stats}
// out: {id,buf,type} | {id,none} (not in the packs) | {id,error} | {id,stats}
export async function serve(indexUrl, send) {
  let reader = null;
  for (let n = 0; n < 3 && !reader; n++) {
    try {
      const r = await fetch(indexUrl, { cache: 'no-cache' });
      if (r.status === 404) break;                           // no packs here: everything stays loose
      if (!r.ok) throw new Error('index ' + r.status);
      reader = makeReader(readIndex(await r.json()), indexUrl);
    } catch (e) { if (n === 2) console.warn('[northpack] no index:', e.message); else await new Promise((r) => setTimeout(r, 400 * (n + 1))); }
  }
  const running = new Map();
  return (m) => {
    if (m.cancel) { running.get(m.id)?.cancel(); running.delete(m.id); return; }
    if (m.stats) { send({ id: m.id, stats: reader ? { ...reader.stats, second: globalThis.__again?.second, won: globalThis.__again?.won } : null }); return; }
    const job = reader && reader.get(m.name); if (!job) { send({ id: m.id, none: true }); return; }
    running.set(m.id, job);
    job.promise.then((buf) => { if (running.delete(m.id)) send({ id: m.id, buf, type: typeOf(m.name) }); }, (e) => { if (running.delete(m.id)) send({ id: m.id, error: e.message }); });
  };
}
