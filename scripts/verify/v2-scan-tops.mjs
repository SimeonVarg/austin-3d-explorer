// Node >=22.15; no browser, server, npm install or GPU needed.
//   node scripts/verify/v2-scan-tops.mjs
// v2/city-worker.js SLIVER: a downtown massing level that is a taller neighbour's wall (the 2021 scan laid the tower's wall points a
// metre or two onto the next outline) is not drawn as the plain building's own. Seen from anywhere it hides in the neighbour's wall,
// until the neighbour is rebuilt in another shape: then it stands as a phantom tower (The Independent's podium 2026-10-25; the Rainey
// Street garage w971496030 drawn to 94 m beside its tower, found by a rebuild 2026-12-18). Runs the real worker twice, with the rule
// and with LOOK.BUILDING_SLIVERS_OFF (= the page's ?slivers=0, = the worker before the rule), and reads the drawn top of each building
// from the camera's collision polygons (same levels as the drawn walls).
// Also SCAN_TOP: where the bake read a street tree's top as a small building's roof (first return under the canopy), the row stops
// just above the highest point the scan classed as building. And ROOF_ONLY: an outline tagged building=roof (a roof on posts:
// petrol station canopies, car park shades, the Moody Amphitheater canopy) is drawn as its roof alone, raised off the ground.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const root = new URL('../../', import.meta.url);
const url = (p) => new URL(p, root);
const { LOOK } = await import(url('v2/look.js'));
const { ORIGIN } = await import(url('v2/geo.js'));

// Each row the rule must cut, with its real roof from the same scan (p90 of the outline) + 3 m; and the height it drew before.
const CUT = { w971496030: { roof: 27.1, was: 94.1 }, w516187627: { roof: 15.1, was: 33.9 }, w112836385: { roof: 27.5, was: 41.9 } };
// Rainey Street's small bars and their neighbours under trees: the scan's highest building point (max) and the height drawn before.
const TREE = { w312335019: { max: 5.6, was: 17.0 }, w312335022: { max: 6.6, was: 16.4 }, w312335028: { max: 5.7, was: 15.7 },
  w382597230: { max: 3.2, was: 14.4 }, w379166227: { max: 2.9, was: 12.5 }, w382597162: { max: 3.4, was: 11.9 },
  w312335029: { max: 9.3, was: 13.5 }, w379166232: { max: 2.8, was: 6.6 }, w379166218: { max: 2.9, was: 4.7 }, w99868680: { max: 7.0, was: 8.7 } };

let run;
const saved = { fetch: globalThis.fetch, postMessage: globalThis.postMessage, onmessage: globalThis.onmessage };
const tops = async (off) => {
  let data, stats; const low = new Map();   // the lowest drawn point of each building
  globalThis.postMessage = (m) => { if (m.type === 'collide') data = m.data; if (m.type === 'done') stats = m.stats; if (m.type === 'error') throw new Error(m.msg);
    if (m.type === 'buildings') for (const t of m.tiles) for (let i = 0; i < t.ids.length; i++) { let y = Infinity;
      for (let v = t.starts[i]; v < t.starts[i] + t.counts[i]; v++) y = Math.min(y, t.pos[v * 3 + 1]); low.set(String(t.ids[i]), y); } };
  await run({ data: { type: 'init', look: { ...LOOK, BUILDING_SLIVERS_OFF: off }, origin: ORIGIN } });
  assert(data?.ids.length, 'worker must produce collision polygons');
  const top = new Map();
  data.polyId.forEach((k, p) => { const id = String(data.ids[k]); top.set(id, Math.max(top.get(id) || 0, data.polyTop[p])); });
  return { top, low, stats: stats.buildings };
};
let on, off;
try {
  globalThis.fetch = async (href) => {
    const u = new URL(href);
    assert(u.href.startsWith(url('data/').href), `unexpected worker fetch: ${u}`);
    return { ok: true, json: async () => JSON.parse(await readFile(u, 'utf8')) };
  };
  globalThis.onmessage = null;
  await import(url('v2/city-worker.js'));
  run = globalThis.onmessage;
  off = await tops(true);
  on = await tops(false);
} finally { Object.assign(globalThis, saved); }

// every roof on posts the worker reads: downtown's OSM-tagged rows, and the outer bakes' k: 'roof' rows (where those files exist)
const rowsOf = async (f) => { try { return JSON.parse(await readFile(url(f), 'utf8')).rows || []; } catch { return []; } };
const massing = { rows: [...await rowsOf('data/outer/downtown_massing.json'), ...await rowsOf('data/outer/southbank_massing.json'), ...await rowsOf('data/outer/east_massing.json')] };
const ROOFS = massing.rows.filter((r) => (r.t && r.t.building === 'roof') || r.k === 'roof')
  .map((r) => ({ id: r.id, measured: !!(r.p90 || r.osm_h || r.city_h), name: (r.t && r.t.name) || '' }));
const fails = [];
const ok = (c, m) => { console.log(`${c ? 'PASS' : '*FAIL'} ${m}`); if (!c) fails.push(m); };
const f1 = (x) => (x == null ? 'absent' : x.toFixed(1));
// 0. the check sees the fault: without the rule each row is drawn to its neighbour's height
ok(Object.entries(CUT).every(([id, c]) => Math.abs((off.top.get(id) || 0) - c.was) < 0.2),
  `0. without the rule the rows reach their neighbours' walls: ${Object.keys(CUT).map((id) => `${id} ${f1(off.top.get(id))} m`).join(', ')}`);
// 1. with it each is drawn to its own roof
ok(Object.entries(CUT).every(([id, c]) => on.top.has(id) && on.top.get(id) <= c.roof + 3),
  `1. with the rule each stops at its own roof: ${Object.entries(CUT).map(([id, c]) => `${id} ${f1(on.top.get(id))} m (roof ${c.roof})`).join(', ')}`);
// 2. a tree over a small roof is not the roof
ok(Object.entries(TREE).every(([id, c]) => Math.abs((off.top.get(id) || 0) - c.was) < 0.2 && on.top.get(id) <= c.max + 1.6),
  `2. under a street tree each small building stops at its scanned roof: ${Object.entries(TREE).map(([id, c]) => `${id} ${f1(off.top.get(id))} -> ${f1(on.top.get(id))} m (max ${c.max})`).join(', ')}`);
// 2b. and nothing else moves: a rebake that changes this list is looked at, building by building, before the list is changed
const moved = [...new Set([...on.top.keys(), ...off.top.keys()])].filter((id) => Math.abs((on.top.get(id) ?? -1) - (off.top.get(id) ?? -1)) > 0.05);
const expect = new Set([...Object.keys(CUT), ...Object.keys(TREE), ...ROOFS.filter((r) => !r.measured).map((r) => r.id)]);   // (unmeasured roofs: 9 m default -> 5.5)
ok(moved.every((id) => expect.has(id)) && [...Object.keys(CUT), ...Object.keys(TREE)].every((id) => moved.includes(id)),
  `2b. no other building changes height (${moved.length} changed of ${on.top.size}${moved.filter((id) => !expect.has(id)).map((id) => `; NOT EXPECTED ${id} ${f1(off.top.get(id))} -> ${f1(on.top.get(id))}`).join('')}); levels cut ${on.stats.slivers}`);
// 4. a roof on posts stands off the ground (it was a solid block), from the petrol stations to the Moody Amphitheater canopy
const drawn = ROOFS.filter((r) => on.low.has(r.id));
ok(drawn.length > 30 && drawn.every((r) => off.low.get(r.id) < 0.01 && on.low.get(r.id) > 1.5 && on.top.get(r.id) - on.low.get(r.id) <= 1.01),
  `4. ${drawn.length} roofs on posts are drawn as a 1 m roof off the ground (were solid from 0 m): ${['w379166150', 'w379208319', 'w958516771'].map((id) => `${id} ${f1(off.low.get(id))}-${f1(off.top.get(id))} -> ${f1(on.low.get(id))}-${f1(on.top.get(id))} m`).join(', ')}`);
// 3. The Independent's podium keeps its hand cap (MASSING_CAP_M; its own p90 reads 115.7 m, so the rule alone leaves 116 m)
ok((on.top.get('w516271470') || 0) <= 25.5, `3. The Independent's podium stays at its 25.4 m cap (${f1(on.top.get('w516271470'))} m)`);
console.log(fails.length ? `\n*FAIL ${fails.length}` : '\nall PASS');
process.exit(fails.length ? 1 : 0);
