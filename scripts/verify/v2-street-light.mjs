// Node >=22.15; no browser, server, npm install or GPU needed.
//   node scripts/verify/v2-street-light.mjs
// Runs the real city worker on the repo's roads.geojson and checks the street light after dusk (LOOK.STREET_LIGHT, city-worker.js
// lightStrip, drawn by v2/street-light.js):
//   1. every road of the data (not the cycle paths) has a light strip, over at least 95 % of the road length;
//   2. the two Lady Bird Lake crossings in the owner's view carry their lamps at deck height, not on the water under the deck;
//   3. the pool profile the shader draws keeps the measured rule (docs/night-reference-package.md 4.5): about 5x brighter under a
//      lamp than midway along its own kerb, half intensity about a quarter of the spacing from the lamp, and the mean it fades
//      to far away is the pattern's true mean (so nothing jumps as a road recedes; rule 15).
// On the old app (no street light: the dusk roads are as dark as by day) it fails at the first check: the worker sends no strips.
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
assert(lights && lights.idx.length, 'the worker sends street light strips (old app: none, the roads are dark after dusk)');

// 1. coverage: total strip length (centre line, one of each vertex pair) against the drawn roads' length
const P = lights.pos, U = lights.u;
let stripM = 0;
for (let v = 2; v < P.length / 3; v += 2) if (U[v * 3] > U[(v - 2) * 3]) stripM += U[v * 3] - U[(v - 2) * 3];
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
const share = stripM / roadM;
assert(share > 0.95, `light strips cover ${(share * 100).toFixed(1)} % of the road length (want > 95 %)`);
console.log(`ok  strips over ${(stripM / 1000).toFixed(0)} km of ${(roadM / 1000).toFixed(0)} km of road (${(share * 100).toFixed(1)} %), ${lights.idx.length / 3} triangles`);

// 2. the bridges in the owner's view: light at deck height over the middle of the crossing, none on the water below it
const longestBridge = (name) => roads.filter((f) => f.properties.bg && f.properties.name === name)
  .sort((x, y) => lenM(y.geometry.coordinates) - lenM(x.geometry.coordinates))[0];
for (const name of ['South Congress Avenue', 'South 1st Street']) {
  const c = longestBridge(name).geometry.coordinates, a = toLocal(...c[0]), b = toLocal(...c[c.length - 1]), mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const ys = [];
  for (let v = 0; v < P.length / 3; v++) if (Math.hypot(P[v * 3] - mid[0], P[v * 3 + 2] - mid[1]) < 25) ys.push(P[v * 3 + 1]);
  assert(ys.length, `${name}: a light strip over the middle of the bridge`);
  if (LOOK.BRIDGE && LOOK.BRIDGE.ON) {
    assert(ys.every((y) => y > LOOK.BRIDGE.DECK_M - 0.5), `${name}: the lamps' light is on the deck (heights ${Math.min(...ys).toFixed(2)}..${Math.max(...ys).toFixed(2)} m, deck ${LOOK.BRIDGE.DECK_M} m)`);
  }
  console.log(`ok  ${name}: light at ${Math.min(...ys).toFixed(2)} m over the water`);
}

// 3. the profile, exactly as v2/street-light.js computes it (x, y in lamp periods; a lamp every period on the +side kerb, and one
//    opposite where the kerb is over PAIR_M from the centre)
const s2 = 2 * L.SIGMA * L.SIGMA, g = (dx, dy) => Math.exp(-(dx * dx + dy * dy) / s2);
const pool = (x, y, kerb, pair) => { let p = L.FLOOR; const n0 = Math.floor(x + 0.5); for (let i = -1; i <= 1; i++) { const dx = x - (n0 + i); p += g(dx, y - kerb) + pair * g(dx, y + kerb); } return p; };
const mean = (y, kerb, pair) => L.FLOOR + L.SIGMA * Math.sqrt(2 * Math.PI) * (g(0, y - kerb) + pair * g(0, y + kerb));
let worst = Infinity;
for (const [cls, [sp]] of Object.entries(L.CLASS)) for (const kerbM of [3, 5, 9, 14]) {
  const kerb = kerbM / sp, pair = kerbM > L.PAIR_M ? 1 : 0;
  const under = pool(0, kerb, kerb, pair), mid = pool(0.5, kerb, kerb, pair), ratio = under / mid;   // along the +side kerb
  worst = Math.min(worst, ratio);
  assert(ratio > 3.5 && ratio < 9, `${cls}, kerb ${kerbM} m: under a lamp / midway = ${ratio.toFixed(2)} (owner's frames: about 5)`);
  let half = 0; for (let x = 0; x <= 0.5; x += 0.0005) if (pool(x, kerb, kerb, pair) - mid >= (under - mid) / 2) half = x;
  assert(half > 0.15 && half < 0.35, `${cls}: half intensity ${(half * sp).toFixed(1)} m from the lamp (spacing ${sp} m; want about a quarter)`);
  for (const y of [kerb, 0, -kerb]) {
    let num = 0; const N = 2000; for (let i = 0; i < N; i++) num += pool((i + 0.5) / N, y, kerb, pair);
    num /= N;
    assert(Math.abs(num / mean(y, kerb, pair) - 1) < 0.02, `${cls}, kerb ${kerbM} m: the far mean ${mean(y, kerb, pair).toFixed(4)} is the pattern's mean ${num.toFixed(4)}`);
  }
}
console.log(`ok  pool profile: under a lamp / midway along its kerb >= ${worst.toFixed(2)}, half intensity about a quarter spacing out, far mean = true mean`);
// side streets far dimmer than the arterials (owner's night frames; at 0.45 x a primary, residential read as bright as an arterial
// at the Lady Bird Lake camera, 2026-12-16)
const lv = (k) => L.CLASS[k][1];
for (const k of ['residential', 'unclassified', 'service']) assert(lv(k) <= 0.3 * lv('primary'), `${k} light ${lv(k)} is at most 0.3 x a primary road's (${lv('primary')})`);
console.log(`ok  road classes: residential ${lv('residential')}, service ${lv('service')} against primary ${lv('primary')}`);
console.log('v2-street-light: all checks passed');
