// The heavy work on a block of the city, away from the page's own thread (Claude Opus 5.6, 23 Dec). Not with ?bake=0; the page's half is bake.js.
// in  { no, op, job, lent }: the lists in `job` lie in the buffers `lent`, which come here without a copy and go back with the answer
// out { no, out, back, error }
import './again.js';   // (24 Dec: a block behind a stalled connection is asked for on a second one. Before, a hung file kept its place in the queue for the whole visit)
import { analyse, islands, boxes } from './walls-data.js';
import { rules, finish, panesOf, spread } from './walls-rules.js';
import { analyseMid } from './walls-mid-data.js';
import { buildRoofs, transfers } from './roofs-core.js';
import { pack, FEWER, CUT } from './light.js';
import { work as parts, rest as partsRest } from './parts.js';
import { before } from './tidy.js';
import { opened } from './n1.js';
import { midJob, wallJob, wallLay, clayMarks, paletteOf, shortLists, openGlb } from './bake-lists.js';
import { crowns, stems } from './bake-trees.js';
import { sheets } from './sheets-core.js';
import { busy, weigh, tidy } from './tidy.js';
const stops = new Map(); let mesh = null; before.push(partsRest);
const ops = {
  async file({ url, buf, zip, dec, no }, go) {
    if (!buf) { const c = new AbortController(); stops.set(no, c); try { const r = await fetch(url, { signal: c.signal }); if (!r.ok) throw new Error(url + ' ' + r.status); buf = await r.arrayBuffer(); } finally { stops.delete(no); } }
    if (zip && new Uint8Array(buf, 0, 1)[0] === 31) buf = opened(await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
    mesh ||= import(dec).then(async (m) => { await m.MeshoptDecoder.ready; return m.MeshoptDecoder; });
    const r = openGlb(buf, await mesh); if (!r) { go.push(buf); return { raw: buf, bytes: buf.byteLength }; }
    go.push(...r.views); return r;
  },
  // (?final=1) the file with the answers that were made at the release, in place of the model and of the work on it
  async final({ url, night, from, src, no }, go) {
    const c = new AbortController(); stops.set(no, c); let buf; try { const r = await fetch(url, { signal: c.signal }); if (!r.ok) throw new Error(url + ' ' + r.status); buf = await r.arrayBuffer(); } finally { stops.delete(no); }
    if (new Uint8Array(buf, 0, 1)[0] === 31) buf = await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    const { isFin, openFin } = await import('./final.js'), t0 = performance.now(); if (!isFin(buf)) throw new Error(url + ' is no such file');
    const r = openFin(buf, { night }), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, new DataView(buf).getUint32(4, true)))); if (r.from !== from || r.src !== src) throw new Error(url + ' is not the one in the list');   // (an old copy)
    go.push(...r.buffers); return { json: r.json, views: [], bytes: r.bytes, fin: { ...r.answers, names: head.meshes.map((m) => m.name) }, took: performance.now() - t0 };
  },
  async unzip({ all }, go) { const b = await new Response(all.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); go.push(b); return { b }; },
  parts({ list }, go) { const out = parts(list); for (const r of out) for (const v of Object.values(r)) if (v?.buffer) go.push(v.buffer); return out; },
  clay({ list }, go) { return list.map((j) => { const r = clayMarks(j); if (r.mark) go.push(r.mark.buffer); return r; }); },
  mid(j, go) { const o = analyseMid(midJob(j)); go.push(o.mF.buffer, o.table.buffer); return { mF: o.mF, table: o.table, wide: o.wide, stats: o.stats }; },
  walls(j, go) { const job = wallJob(j), p = panesOf(job, islands, boxes), r = analyse({ ...job, panes: p && p.panes, ...rules(job.kinds) }), out = finish(r, spread(r.glass, p, job)); wallLay(j, out);
    const { color, moved, ...rest } = out; go.push(out.wA.buffer, out.wB.buffer, out.wC.buffer, out.wD.buffer, ...(out.glass ? [out.glass.buffer] : []), ...(out.grown ? [out.grown.buffer] : [])); return rest; },
  roofs({ msg }, go) { const t0 = performance.now(); for (const m of msg.meshes) if (m.pal) { m.attrs.color = paletteOf(m.pal); m.pal = null; } const out = buildRoofs(msg); out.ms = performance.now() - t0; go.push(...transfers(out)); return out; },
  pack({ g, unit, form, batch }, go) {
    if (batch) {
      let other = 0
      const items = batch.map(job => {
        const result = ops.pack(job,go)
        if (!result.no || !job.form) return result
        other++
        return ops.pack({...job,form:''},go)
      })
      return { items, other }
    }
    const p = pack(g, unit, form); if (!p.no) for (const a of [p.P, p.L, p.F, p.T, p.first, p.where.a, p.where.s]) if (a) go.push(a.buffer); return p; },
  short({ list }, go) { return list.map((j) => { const r = shortLists(j, FEWER, CUT.TAU); if (r) go.push(r.J.buffer); return r; }); },
  async crowns({ list, three }, go) { return crowns(await import(three), list, go); },
  stems(job, go) { return stems(job, go); },
  sheets(job, go) { return sheets(job, go); },   // (28 Dec) flat roofs and pools of a model
  async trees(job, go) { globalThis.window ||= globalThis; const { packCity } = await import('./trees-city.js'), r = packCity(job); go.push(r.A.buffer, r.B.buffer, r.data.buffer, r.lift.buffer, r.start.buffer); return r; },
  async cover({ meshes, known, ids, ends, at, C }, go) { const { rasterOf, coveredBy } = await import('../covers.js'), t0 = performance.now();
    const outlines = []; let r = 0, f = 0; ids.forEach((id, i) => { const rings = []; for (; r < ends[i]; r++) { rings.push(C.subarray(f, at[r])); f = at[r]; } outlines.push({ id, rings }); });
    const raster = known || rasterOf(meshes), covered = coveredBy(raster, outlines); if (raster) go.push(raster.h.buffer); return { covered, raster, ms: performance.now() - t0 }; },
};
onmessage = async ({ data: { no, op, job, lent, stop } }) => {
  if (stop) { stops.get(stop)?.abort(); return; }
  busy(); const go = [], t0 = performance.now(); let out = null, error = null;
  try { if (op === 'file' || op === 'final') job.no = no; out = await ops[op](job, go); } catch (e) { error = e?.name === 'AbortError' ? 'AbortError' : String(e?.stack || e); go.length = 0; }
  weigh(lent, go); try { postMessage({ no, out, back: lent, error, ms: performance.now() - t0 }, [...new Set([...(lent || []), ...go])]); } catch (e) { postMessage({ no, out: null, back: lent, error: String(e) }, lent || []); }
  tidy();   // (nothing to do for a while: the garbage goes)
};
