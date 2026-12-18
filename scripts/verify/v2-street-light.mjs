// Node >=22.15; no browser, server, npm install or GPU needed.
//   node scripts/verify/v2-street-light.mjs
// Runs the real city worker on the repo's roads.geojson and checks the street light after dusk (LOOK.STREET_LIGHT, city-worker.js
// lampRow, drawn by v2/street-light.js):
//   1. every road of the data (not the cycle paths) has its lamps: one per spacing over at least 95 % of the road length;
//   2. the two Lady Bird Lake crossings in the owner's view carry their lamps at deck height, not on the water under the deck, and
//      their light stops at the deck's edge;
//   3. the pools the shader draws keep the measured rule (docs/night-reference-package.md 4.5): a dark middle between lamps (the
//      screen's 5x is checked by v2-street-light-screen.mjs), half intensity about a quarter of the spacing from the lamp; stretched far away, the row is its true
//      mean (so nothing jumps as a road recedes; rule 15) and even (no ripple left to crawl);
//   4. a pool is ROUND: across the road it falls off as along it, and it reaches past the kerb (a strip cut at the kerb drew bars
//      with hard edges, 2026-12-17).
// On the old app (no street light: the dusk roads are as dark as by day) it fails at the first check: the worker sends no lamps.
// On the first version (one lit strip per road) it fails at the first check too: it sent strips, not lamps.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const root = new URL('../../', import.meta.url);
const url = (p) => new URL(p, root);
const { LOOK } = await import(url('v2/look.js'));
const { ORIGIN, toLocal } = await import(url('v2/geo.js'));

let lights = null;
const saved = { fetch: globalThis.fetch, postMessage: globalThis.postMessage, onmessage: globalThis.onmessage };
try {
  globalThis.fetch = async (href) => {
    const u = new URL(href);
    assert(u.href.startsWith(url('data/').href), `unexpected worker fetch: ${u}`);
    return { ok: true, json: async () => JSON.parse(await readFile(u, 'utf8')) };
  };
  globalThis.postMessage = (m) => {
    if (m.type === 'lights') lights = m.data;
    if (m.type === 'error') throw new Error(m.msg);
  };
  globalThis.onmessage = null;
  await import(url('v2/city-worker.js'));
  await globalThis.onmessage({ data: { type: 'init', look: LOOK, origin: ORIGIN } });
} finally { Object.assign(globalThis, saved); }

const L = LOOK.STREET_LIGHT;
assert(L && L.ON, 'LOOK.STREET_LIGHT is on');
assert(lights && lights.cls && lights.cls.length, 'the worker sends street lamps (old app: none, the roads are dark after dusk; first version: strips)');

// 1. coverage: the lamps' worth of road (a lamp per spacing; both kerbs count once where the road is wide) against the drawn roads' length
const P = lights.pos, C = lights.cls, keys = Object.keys(L.CLASS);
let lampM = 0;
for (let k = 0; k < C.length; k++) lampM += L.CLASS[keys[C[k]]][0];
// pairs: two lamps at one place along the road (opposite kerbs) are one spacing of road
for (let k = 1; k < C.length; k++) {
  const dx = lights.dir[k * 2], dz = lights.dir[k * 2 + 1], ax = P[k * 3] - P[(k - 1) * 3], az = P[k * 3 + 2] - P[(k - 1) * 3 + 2];
  if (Math.abs(ax * dx + az * dz) < 0.01 && Math.hypot(ax, az) > 0.1) lampM -= L.CLASS[keys[C[k]]][0];
}
const roads = JSON.parse(await readFile(url('data/roads.geojson'), 'utf8')).features;
const lenM = (c) => { let s = 0; for (let i = 1; i < c.length; i++) { const a = toLocal(...c[i - 1]), b = toLocal(...c[i]); s += Math.hypot(b[0] - a[0], b[1] - a[1]); } return s; };
// the roads the worker draws: the ones whose middle point is inside its ROAD_BOX (city-worker.js; the same numbers)
const BOX = { minX: -6000, maxX: 6000, minZ: -5500, maxZ: 7500 };
let roadM = 0;
for (const f of roads) {
  if (!f.geometry || f.geometry.type !== 'LineString' || f.properties.k !== 'road') continue;
  const c = f.geometry.coordinates, m = toLocal(...c[c.length >> 1]);
  if (m[0] >= BOX.minX && m[0] <= BOX.maxX && m[1] >= BOX.minZ && m[1] <= BOX.maxZ) roadM += lenM(c);
}
const share = lampM / roadM;
assert(share > 0.95, `lamps cover ${(share * 100).toFixed(1)} % of the road length (want > 95 %)`);
console.log(`ok  ${C.length} lamps over ${(lampM / 1000).toFixed(0)} km of ${(roadM / 1000).toFixed(0)} km of road (${(share * 100).toFixed(1)} %)`);

// 2. the bridges in the owner's view: light at deck height over the middle of the crossing, none on the water below it
const longestBridge = (name) => roads.filter((f) => f.properties.bg && f.properties.name === name)
  .sort((x, y) => lenM(y.geometry.coordinates) - lenM(x.geometry.coordinates))[0];
for (const name of ['South Congress Avenue', 'South 1st Street']) {
  const c = longestBridge(name).geometry.coordinates, a = toLocal(...c[0]), b = toLocal(...c[c.length - 1]), mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const ys = [];
  const edges = [];
  for (let v = 0; v < P.length / 3; v++) if (Math.hypot(P[v * 3] - mid[0], P[v * 3 + 2] - mid[1]) < 40) { ys.push(P[v * 3 + 1]); edges.push(lights.edge[v]); }
  assert(ys.length, `${name}: lamps over the middle of the bridge`);
  if (LOOK.BRIDGE && LOOK.BRIDGE.ON) {
    assert(ys.every((y) => y > LOOK.BRIDGE.DECK_M - 0.5), `${name}: the lamps' light is on the deck (heights ${Math.min(...ys).toFixed(2)}..${Math.max(...ys).toFixed(2)} m, deck ${LOOK.BRIDGE.DECK_M} m)`);
  }
  assert(edges.every((e) => Math.abs(e) === 1), `${name}: the deck's lamps stop their light at the deck's edge (not a glow over the water)`);
  console.log(`ok  ${name}: light at ${Math.min(...ys).toFixed(2)} m over the water`);
}

// 3. the pools, exactly as v2/street-light.js draws them: a lamp every period (x in periods), a Gaussian of SIGMA periods, its light
//    kept when it is stretched along the road to sa periods (amplitude SIGMA / sa)
const row = (x, yM, sa) => { let p = 0; for (let i = -6; i <= 6; i++) { const dx = x - i; if (Math.abs(dx) < L.REACH * sa) p += (L.SIGMA / sa) * Math.exp(-0.5 * (dx * dx / (sa * sa) + (yM * yM) / (L.ACROSS_M * L.ACROSS_M))); } return p; };
// (the model's ratio is NOT the screen's: neighbouring pools and the far kerb's lamps fill the middle on screen. The screen's 5x is
//  checked by v2-street-light-screen.mjs in a browser: 5.3-6.3x at SIGMA 0.17, 2x at the model's '5x' of 0.23. Here: the model
//  keeps the dark middle that the screen needs, at least 10x.)
const under = row(0, 0, L.SIGMA), mid = row(0.5, 0, L.SIGMA), ratio = under / mid;
assert(ratio > 10, `under a lamp / midway along its kerb in the model = ${ratio.toFixed(2)} (want > 10: on screen that is about 5)`);
let half = 0; for (let x = 0; x <= 0.5; x += 0.0005) if (row(x, 0, L.SIGMA) - mid >= (under - mid) / 2) half = x;
assert(half > 0.15 && half < 0.35, `half intensity ${half.toFixed(3)} of the spacing from the lamp (want about a quarter)`);
const N = 4000, meanOf = (sa) => { let s = 0; for (let i = 0; i < N; i++) s += row((i + 0.5) / N, 0, sa); return s / N; };
const m0 = meanOf(L.SIGMA), mF = meanOf(L.SPREAD);
assert(Math.abs(mF / m0 - 1) < 0.01, `stretched far away the row keeps its mean (${mF.toFixed(4)} against ${m0.toFixed(4)})`);
let lo = Infinity, hi = 0; for (let i = 0; i <= 200; i++) { const v = row(i / 200, 0, L.SPREAD); lo = Math.min(lo, v); hi = Math.max(hi, v); }
assert(hi / lo < 1.01, `stretched, the row is even (ripple ${((hi / lo - 1) * 100).toFixed(2)} %, want < 1 %)`);
console.log(`ok  pools: under a lamp / midway ${ratio.toFixed(2)}, half intensity ${half.toFixed(2)} spacing out; far: mean kept, ripple ${((hi / lo - 1) * 100).toFixed(2)} %`);

// 4. a pool, not a bar: it is not cut at the kerb (3 m behind the lamp the light is over half of that under it), it reaches well
//    past the kerb, and it is longer along the road than across, as a street head throws its light.
for (const [cls, [sp]] of Object.entries(L.CLASS)) {
  const behind = row(0, 3, L.SIGMA) / under, reach = L.REACH * L.ACROSS_M;
  assert(behind > 0.5, `${cls}: 3 m behind the kerb the pool is ${(behind * 100).toFixed(0)} % of under the lamp (want > 50 %: no cut at the kerb)`);
  // past the pavement (3-5 m) and a setback, not over the block: 9-14 m (4.5 m sigma, 15.8 m, read as beads over the blocks, 2026-12-17)
  assert(reach > 9 && reach < 14, `${cls}: a pool reaches ${reach.toFixed(1)} m past its kerb (want 9-14 m)`);
  assert(L.SIGMA * sp >= L.ACROSS_M, `${cls}: a pool is longer along the road (${(L.SIGMA * sp).toFixed(1)} m) than across (${L.ACROSS_M} m)`);
}
console.log(`ok  pools spill past the kerb (${L.ACROSS_M} m across) and are longer along the road`);
// side streets far dimmer than the arterials (owner's night frames; at 0.45 x a primary, residential read as bright as an arterial
// at the Lady Bird Lake camera, 2026-12-16)
const lv = (k) => L.CLASS[k][1];
for (const k of ['residential', 'unclassified', 'service']) assert(lv(k) <= 0.3 * lv('primary'), `${k} light ${lv(k)} is at most 0.3 x a primary road's (${lv('primary')})`);
console.log(`ok  road classes: residential ${lv('residential')}, service ${lv('service')} against primary ${lv('primary')}`);
console.log('v2-street-light: all checks passed');
