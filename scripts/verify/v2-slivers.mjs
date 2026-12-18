// Node >=22.15; no browser, server, npm install or GPU needed.
//   node scripts/verify/v2-slivers.mjs
// v2/city-worker.js SLIVER: a downtown massing level that is a taller neighbour's wall (the 2021 scan laid the tower's wall points a
// metre or two onto the next outline) is not drawn as the plain building's own. Seen from anywhere it hides in the neighbour's wall,
// until the neighbour is rebuilt in another shape: then it stands as a phantom tower (The Independent's podium 2026-10-25; the Rainey
// Street garage w971496030 drawn to 94 m beside its tower, found by a rebuild 2026-12-18). Runs the real worker twice, with the rule
// and with LOOK.BUILDING_SLIVERS_OFF (= the page's ?slivers=0, = the worker before the rule), and reads the drawn top of each building
// from the camera's collision polygons (same levels as the drawn walls).
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const root = new URL('../../', import.meta.url);
const url = (p) => new URL(p, root);
const { LOOK } = await import(url('v2/look.js'));
const { ORIGIN } = await import(url('v2/geo.js'));

// Each row the rule must cut, with its real roof from the same scan (p90 of the outline) + 3 m; and the height it drew before.
const CUT = { w971496030: { roof: 27.1, was: 94.1 }, w516187627: { roof: 15.1, was: 33.9 }, w112836385: { roof: 27.5, was: 41.9 } };

let run;
const saved = { fetch: globalThis.fetch, postMessage: globalThis.postMessage, onmessage: globalThis.onmessage };
const tops = async (off) => {
  let data, stats;
  globalThis.postMessage = (m) => { if (m.type === 'collide') data = m.data; if (m.type === 'done') stats = m.stats; if (m.type === 'error') throw new Error(m.msg); };
  await run({ data: { type: 'init', look: { ...LOOK, BUILDING_SLIVERS_OFF: off }, origin: ORIGIN } });
  assert(data?.ids.length, 'worker must produce collision polygons');
  const top = new Map();
  data.polyId.forEach((k, p) => { const id = String(data.ids[k]); top.set(id, Math.max(top.get(id) || 0, data.polyTop[p])); });
  return { top, stats: stats.buildings };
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

const fails = [];
const ok = (c, m) => { console.log(`${c ? 'PASS' : '*FAIL'} ${m}`); if (!c) fails.push(m); };
const f1 = (x) => (x == null ? 'absent' : x.toFixed(1));
// 0. the check sees the fault: without the rule each row is drawn to its neighbour's height
ok(Object.entries(CUT).every(([id, c]) => Math.abs((off.top.get(id) || 0) - c.was) < 0.2),
  `0. without the rule the rows reach their neighbours' walls: ${Object.keys(CUT).map((id) => `${id} ${f1(off.top.get(id))} m`).join(', ')}`);
// 1. with it each is drawn to its own roof
ok(Object.entries(CUT).every(([id, c]) => on.top.has(id) && on.top.get(id) <= c.roof + 3),
  `1. with the rule each stops at its own roof: ${Object.entries(CUT).map(([id, c]) => `${id} ${f1(on.top.get(id))} m (roof ${c.roof})`).join(', ')}`);
// 2. and nothing else moves: a rebake that changes this list is looked at, building by building, before the list is changed
const moved = [...new Set([...on.top.keys(), ...off.top.keys()])].filter((id) => Math.abs((on.top.get(id) ?? -1) - (off.top.get(id) ?? -1)) > 0.05);
ok(moved.length === Object.keys(CUT).length && moved.every((id) => CUT[id]),
  `2. no other building changes height (${moved.length} changed: ${moved.join(', ')}); levels cut ${on.stats.slivers}`);
// 3. The Independent's podium keeps its hand cap (MASSING_CAP_M; its own p90 reads 115.7 m, so the rule alone leaves 116 m)
ok((on.top.get('w516271470') || 0) <= 25.5, `3. The Independent's podium stays at its 25.4 m cap (${f1(on.top.get('w516271470'))} m)`);
console.log(fails.length ? `\n*FAIL ${fails.length}` : '\nall PASS');
process.exit(fails.length ? 1 : 0);
