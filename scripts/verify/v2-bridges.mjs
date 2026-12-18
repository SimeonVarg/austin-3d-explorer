// Node >=22.15; no browser, server, npm install or GPU needed.
//   node scripts/verify/v2-bridges.mjs
// Runs the real city worker on the repo's roads.geojson and checks the raised bridge decks (LOOK.BRIDGE, city-worker.js
// buildBridges): the long Lady Bird Lake crossings stand DECK_M over the water with an edge and an underside, a short creek
// crossing stays flat at street grade, and nothing is raised away from a bridge. On the old app (bridges as flat road strips
// on the water) it fails at the first check: the worker sends no deck at all.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const root = new URL('../../', import.meta.url);
const url = (p) => new URL(p, root);
const { LOOK } = await import(url('v2/look.js'));
const { ORIGIN, toLocal } = await import(url('v2/geo.js'));

let decks = null, stats = null, ribbons = null;
const saved = { fetch: globalThis.fetch, postMessage: globalThis.postMessage, onmessage: globalThis.onmessage };
try {
  globalThis.fetch = async (href) => {
    const u = new URL(href);
    assert(u.href.startsWith(url('data/').href), `unexpected worker fetch: ${u}`);
    return { ok: true, json: async () => JSON.parse(await readFile(u, 'utf8')) };
  };
  globalThis.postMessage = (m) => {
    if (m.type === 'bridges') decks = m.tiles;
    if (m.type === 'roads') ribbons = m.tiles;
    if (m.type === 'done') stats = m.stats;
    if (m.type === 'error') throw new Error(m.msg);
  };
  globalThis.onmessage = null;
  await import(url('v2/city-worker.js'));
  await globalThis.onmessage({ data: { type: 'init', look: LOOK, origin: ORIGIN } });
} finally { Object.assign(globalThis, saved); }

assert(decks && decks.length, 'the worker sends raised bridge decks (old app: bridges are flat strips on the water)');
const B = LOOK.BRIDGE;
// every deck vertex: [x, y, z, normal y]; every triangle as three of them (the flat road strips' triangles apart, in roadTris)
const verts = [], tris = [], roadTris = [];
const take = (list, into, hasNormals) => {
  for (const t of list) {
    const o = verts.length;
    for (let i = 0; i < t.pos.length; i += 3) verts.push([t.pos[i], t.pos[i + 1], t.pos[i + 2], hasNormals ? t.nrm[i + 1] / 127 : 1]);
    for (let i = 0; i < t.idx.length; i += 3) into.push([verts[o + t.idx[i]], verts[o + t.idx[i + 1]], verts[o + t.idx[i + 2]]]);
  }
  return verts.splice(0);
};
take(ribbons, roadTris, false);
verts.push(...take(decks, tris, true));
const near = (p, r) => verts.filter((v) => Math.hypot(v[0] - p[0], v[2] - p[1]) < r);
// the surfaces straight above / below ground point p: [height, normal y] of every triangle whose plan contains p
const at = (p, list = tris) => {
  const out = [];
  for (const [a, b, c] of list) {
    const d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]);
    if (Math.abs(d) < 1e-9) continue;
    const u = ((b[2] - c[2]) * (p[0] - c[0]) + (c[0] - b[0]) * (p[1] - c[2])) / d, v = ((c[2] - a[2]) * (p[0] - c[0]) + (a[0] - c[0]) * (p[1] - c[2])) / d;
    if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) continue;
    out.push([u * a[1] + v * b[1] + (1 - u - v) * c[1], (a[3] + b[3] + c[3]) / 3]);
  }
  return out;
};

const roads = JSON.parse(await readFile(url('data/roads.geojson'), 'utf8')).features;
const lenM = (c) => { let L = 0; for (let i = 1; i < c.length; i++) { const a = toLocal(...c[i - 1]), b = toLocal(...c[i]); L += Math.hypot(b[0] - a[0], b[1] - a[1]); } return L; };
const midOf = (c) => { const a = toLocal(...c[0]), b = toLocal(...c[c.length - 1]); return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; };
const longestBridge = (name) => roads.filter((f) => f.properties.bg && f.properties.name === name)
  .sort((x, y) => lenM(y.geometry.coordinates) - lenM(x.geometry.coordinates))[0];

// 1. the two crossings in the owner's Lady Bird Lake view: a deck top at full height over the middle, an edge, an underside
for (const name of ['South Congress Avenue', 'South 1st Street']) {
  const f = longestBridge(name);
  assert(f, `${name}: a bridge piece in roads.geojson`);
  const mid = midOf(f.geometry.coordinates), s = at(mid);
  const top = Math.max(...s.filter((q) => q[1] > 0.9).map((q) => q[0]));
  assert(top >= B.DECK_M - 0.05 && top <= B.DECK_M + 0.2, `${name}: deck top ${top.toFixed(2)} m over the water (want ${B.DECK_M})`);
  assert(s.some((q) => q[1] < -0.9 && q[0] > 1), `${name}: the deck has an underside above the water`);
  assert(near(mid, lenM(f.geometry.coordinates)).some((q) => Math.abs(q[3]) < 0.1 && q[1] > 1), `${name}: the deck has an edge (vertical faces)`);
  assert.equal(at(mid, roadTris).length, 0, `${name}: no flat road strip left on the water under the deck`);
  console.log(`ok  ${name}: deck top ${top.toFixed(2)} m, edge + underside, no flat strip under it`);
}

// 2. a short creek crossing (Cesar Chavez over Shoal Creek, under MIN_RUN_M) stays at street grade
const creek = roads.find((f) => f.properties.bg && f.properties.name === 'West Cesar Chavez Street' && lenM(f.geometry.coordinates) < 30);
assert(creek, 'a short West Cesar Chavez bridge piece exists');
const creekTop = Math.max(0, ...at(midOf(creek.geometry.coordinates)).map((q) => q[0]));
assert(creekTop < 0.5, `short creek bridge stays flat (found ${creekTop.toFixed(2)} m)`);
console.log(`ok  short creek crossing stays flat (${creekTop.toFixed(2)} m)`);

// 3. nothing raised in the middle of downtown (Congress Avenue at 6th Street)
const sixth = toLocal(-97.74287, 30.26826);
assert.equal(near(sixth, 60).length, 0, 'no deck on Congress Avenue at 6th Street');
console.log('ok  no deck away from bridges');

// 4. every deck comes down to the ground somewhere (no deck ending in the air): each run has top vertices at the lift height
const feet = verts.filter((q) => q[3] > 0.9 && q[1] < 0.2).length;
assert(feet >= 2 * stats.bridges.bridges, `ramp feet ${feet} for ${stats.bridges.bridges} runs`);
console.log(`ok  ${stats.bridges.bridges} bridge runs, ${stats.bridges.bridgeM} m of deck, ${tris.length} triangles in ${decks.length} meshes, ${feet} ramp-foot vertices`);
