// The geometry pass off the main thread (Claude Opus 5.6, "walls").
import { analyse, islands, boxes } from './walls-data.js';
import { rules, finish, panesOf, spread } from './walls-rules.js';
import { analyseMid } from './walls-mid-data.js';
import { busy, weigh, tidy } from './tidy.js';
const size = (o) => { let n = 0; for (const v of Object.values(o || {})) n += v?.byteLength || (v && typeof v === 'object' && !ArrayBuffer.isView(v) ? size(v) : 0); return n; };
onmessage = (e) => { busy(); work(e); tidy(); };   // (opus/tidy.js: nothing to do for a while = the garbage goes)
const work = (e) => { const { id, job } = e.data; weigh([{ byteLength: 2 * size(job) }]); try { if (job.mid) { const o = analyseMid(job); postMessage({ id, out: { mF: o.mF, table: o.table, wide: o.wide, stats: o.stats } }, [o.mF.buffer, o.table.buffer]); return; } const p = panesOf(job, islands, boxes), r = analyse({ ...job, panes: p && p.panes, ...rules(job.kinds) }), out = finish(r, spread(r.glass, p, job));
  postMessage({ id, out }, [out.wA.buffer, out.wB.buffer, out.wC.buffer, out.wD.buffer, out.color.buffer, ...(out.moved ? [out.moved.buffer] : []), ...(out.glass ? [out.glass.buffer] : []), ...(out.grown ? [out.grown.buffer] : [])]); } catch (err) { postMessage({ id, error: String(err && err.stack || err) }); } };
