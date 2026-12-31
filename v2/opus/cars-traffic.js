// Cars that drive on the freeways and arterials of the whole city (Claude Opus 5.6). Part of cars.js, only with ?opus=1.
// The lanes come from the City's street centre lines and the measured width of the paving (lanes/cars/build/lanes_bake.py ->
// opus/cars-lanes.bin.gz). Each car keeps its distance to the one ahead and stops at the City's signals; the timing is invented.
// Guadalupe and the West Campus streets already have their own cars near the lens (flow.js): there these stay away.
import * as THREE from 'three';
import { readNet, makeNet, angles, halfOf } from './cars-net.js';

const DT = .1, LIGHT = 92;                                   // seconds: the step, one round of the signals
const RATE = [19, 7, 12.5];                                    // cars a kilometre and lane: freeway, frontage road, arterial
const rnd = (n) => { let h = Math.imul(n ^ 0x9e3779b9, 2654435761); h ^= h >>> 15; h = Math.imul(h, 2246822519); h ^= h >>> 13; return (h >>> 0) / 4294967296; };

export function readLanes(buf, rest) {
  if (new DataView(buf).getUint32(0) === 0x4e455453) return readNet(buf, rest);      // the street net: turns, stop lines, drivers (cars-net.js)
  const d = new DataView(buf); if (d.getUint32(0) !== 0x4c414e45) throw Error('lanes header');
  const n = d.getUint32(4, true), lanes = []; let o = 8;
  for (let q = 0; q < n; q++) {
    const mph = d.getUint8(o), kind = d.getUint8(o + 1), ns = d.getUint8(o + 2), nh = d.getUint8(o + 3), m = d.getUint16(o + 4, true), row = d.getUint16(o + 6, true);
    let x = d.getInt32(o + 8, true), z = d.getInt32(o + 12, true); o += 16;
    const X = new Float32Array(m), Z = new Float32Array(m), S = new Float32Array(m);
    for (let k = 0; k < m; k++) {
      if (k) { x += d.getInt16(o, true); z += d.getInt16(o + 2, true); o += 4; }
      X[k] = x / 10; Z[k] = z / 10; if (k) S[k] = S[k - 1] + Math.hypot(X[k] - X[k - 1], Z[k] - Z[k - 1]);
    }
    const stops = [], spans = [];
    for (let k = 0; k < ns; k++) { stops.push([d.getFloat32(o, true), d.getUint8(o + 4), rnd(d.getUint16(o + 6, true) * 7 + 3) * LIGHT]); o += 8; }
    for (let k = 0; k < nh; k++) { spans.push([d.getFloat32(o, true), d.getFloat32(o + 4, true), d.getFloat32(o + 8, true)]); o += 12; }
    // long lanes are cut into pieces of about 700 m, so only the pieces round the lens have work; a car goes on from one piece to the next
    const L = S[m - 1], n = Math.max(1, Math.round(L / 700)), v = mph * .447 * (kind === 0 ? .96 : .9); let from = 0, last = null;
    const at = (s, k) => { const u = (s - S[k]) / Math.max(.01, S[k + 1] - S[k]); return [X[k] + (X[k + 1] - X[k]) * u, Z[k] + (Z[k + 1] - Z[k]) * u]; };
    for (let c = 0; c < n; c++) {
      const a = L * c / n, b = L * (c + 1) / n, P = [[...at(a, from), 0]]; let k = from + 1; for (; k < m - 1 && S[k] < b - .02; k++) if (S[k] > a + .02) P.push([X[k], Z[k], S[k] - a]);
      from = Math.max(0, k - 1); P.push([...at(b, from), b - a]); const box = [1e9, 1e9, -1e9, -1e9];
      for (const [x, z] of P) { box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], z); box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], z); }
      const lane = { id: lanes.length, v, kind, row, X: Float32Array.from(P, (p) => p[0]), Z: Float32Array.from(P, (p) => p[1]), S: Float32Array.from(P, (p) => p[2]), L: b - a, box, next: null, cars: null, deck: null, far: false, off: null,
        stops: stops.filter((t) => t[0] >= a && t[0] < b).map((t) => [t[0] - a, t[1], t[2]]), spans: spans.filter((t) => t[1] > a && t[0] < b).map((t) => [t[0] - a, t[1] - a, t[2]]) };
      if (last) last.next = lane; last = lane; lanes.push(lane);
    }
  }
  return lanes;
}

// is the light green for this lane now (axis 0 or 1 of junction j)
// (a stop holds its junction's offset in seconds, so nothing is hashed while driving)
const green = (t, axis, wait) => { const p = (t + wait) % LIGHT; return axis === 1 ? p > 47 && p < 87 : p < 42; };

// a car's look is its number h. Cars one behind the other, and side by side when a lane first comes near, get different ones: chosen while the car is not to be seen yet, never changed after
let looks = null;                                            // (h) -> [paint as it reads in the sun, model]; null: by chance alone, as before Dec 24 (?carmix=0)
function unlike(h, near) {
  if (!looks || !near.length) return h; const N = near.map(looks); let g = h, same = h, got = false;
  for (let k = 0; k < 24; k++, g = (g + .6180339887) % 1) { const [ink, m] = looks(g); if (N.some((v) => v[0] === ink)) continue; if (!N.some((v) => v[1] === m)) return g; if (!got) { got = true; same = g; } }
  return same;
}
function mingle(lanes) {                                      // the lanes that came near just now: each car against the one ahead (they meet at the next light) and the new ones within 8.5 m (lanes side by side come near together)
  const cell = new Map(), p = {}, key = (x, z) => Math.floor(x / 9) * 65536 + Math.floor(z / 9), put = (o) => { const k = key(o.x, o.z), l = cell.get(k); if (l) l.push(o); else cell.set(k, [o]); }, todo = [];
  for (let n = lanes.length; n--;) { const l = lanes[n]; if (!l.fresh) continue; let ahead = l.next?.cars?.at(-1) || null; for (const q of l.cars) { where(l, Math.max(0, Math.min(l.L, q.s)), q, p); const o = { x: p.x, z: p.z, q, ahead }; ahead = q; todo.push(o); } }
  for (const o of todo) { const near = o.ahead ? [o.ahead.h] : []; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const e of cell.get(key(o.x + i * 9, o.z + j * 9)) || []) if ((e.x - o.x) ** 2 + (e.z - o.z) ** 2 < 72) near.push(e.q.h); o.q.h = unlike(o.q.h, near); put(o); }
}
function fill(lane, seed) {                                  // the cars of a lane when it first comes near
  const cars = []; let s = 4 + rnd(seed) * 30, k = 1; const mean = 1000 / (RATE[lane.kind] * (lane.net && lane.kind === 2 ? .98 : .95));
  while (s < lane.L - 2 && cars.length < 400) {
    const r = rnd(seed + k * 13), a = rnd(seed + k * 29 + 5); k++;
    cars.push({ s, v: lane.v * .8, want: lane.v * (.88 + .2 * r) * (lane.kind === 0 ? 1.04 - .035 * lane.row : 1), h: rnd(seed + k * 101), at: 0 });
    s += 9 + lane.v * .5 - Math.log(1 - .97 * a) * (mean - 9 - lane.v * .5) * .95;      // bunches and gaps, not a chain
  }
  lane.cars = cars.reverse();                                // the leader first
}
// the car that the visitor drives himself (?drive=1, drive-run.js): the others brake for it and wait. at: those near it, as x, z, heading, speed; age: seconds since then
export const mine = { on: false, x: 0, z: 0, y: 0, cs: 1, sn: 0, vx: 0, vz: 0, n: 0, age: 0, at: new Float32Array(4 * 32), lend: null, late: null, ink: [0, 0, 0],
  see(x, y, z, a, v) { if (this.n < 32 && Math.abs(x - this.x) < 30 && Math.abs(z - this.z) < 30 && Math.abs(y - this.y) < 2) { const o = this.n++ * 4; this.at[o] = x; this.at[o + 1] = z; this.at[o + 2] = a; this.at[o + 3] = v; } } };
// where it stands in each lane: `wall` counts as the place of a car ahead
function inLanes(active) {
  for (const l of active) { if (l.wall) l.wall = 0; const b = l.box; if (!mine.on || mine.x < b[0] - 6 || mine.x > b[2] + 6 || mine.z < b[1] - 6 || mine.z > b[3] + 6) continue; let s = 1e9, v = 0;
    for (let k = 0; k + 1 < l.S.length; k++) { const ax = l.X[k], az = l.Z[k], dx = l.X[k + 1] - ax, dz = l.Z[k + 1] - az, n = Math.max(.01, l.S[k + 1] - l.S[k]);
      for (let e = -2.1; e < 3; e += 2.1) { const x = mine.x + mine.cs * e - ax, z = mine.z + mine.sn * e - az, t = Math.max(0, Math.min(1, (x * dx + z * dz) / (n * n))); if (Math.hypot(x - dx * t, z - dz * t) < 1.75 && l.S[k] + n * t < s) { s = l.S[k] + n * t; v = Math.max(0, (mine.vx * dx + mine.vz * dz) / n); } } }
    if (s > 1e8 || Math.abs((l.deck ? l.deck[Math.min(l.deck.length - 1, Math.round(s / RISE))] : 0) - mine.y) > 2.5) continue; l.wall = s + 2.4; l.wallV = v; }
}
function drive(lane, t, dt) {
  const c = lane.cars, n = c.length, stops = lane.stops, on = lane.next?.cars; let ahead = null; const front = on?.length ? on[on.length - 1] : null, W = lane.wall ? lane.wall : lane.next?.wall ? lane.next.wall + lane.L : 0;
  for (let i = 0; i < n; i++) {
    const q = c[i]; let gap = ahead ? ahead.s - q.s - 5 : front ? front.s + lane.L - q.s - 5 : 1e4, dv = ahead ? q.v - ahead.v : front ? q.v - front.v : 0, near = -7;
    if (W > 0 && W > q.s && W - q.s - 5 < gap) { gap = W - q.s - 5; dv = q.v - (lane.wall ? lane.wallV : lane.next.wallV); near = -13; }
    for (let e = 0; e < stops.length; e++) { const st = stops[e], g = st[0] - 2.4 - q.s; if (g > 120) break; if (g > -.5 && g < gap && !green(t, st[1], st[2]) && q.v * q.v < 10.4 * Math.max(g, .1) + 1) { gap = g; dv = q.v; } }
    const hope = 2.2 + Math.max(0, q.v * 1.25 + q.v * dv / 4.4), u = q.v / q.want, w = hope / Math.max(gap, .4), acc = 1.9 * (1 - u * u * u * u - w * w);
    q.v = Math.max(0, q.v + Math.max(near, acc) * dt); q.s += q.v * dt; if (ahead && q.s > ahead.s - 5.3) q.s = ahead.s - 5.3;
    ahead = q;
  }
  // off the end: on to the next piece; where the lane ends, or the next piece is asleep, it comes in again at the start, behind the last
  while (c.length && c[0].s > lane.L) { if (on && on.length < 90) { const q = c.shift(); q.s = Math.max(0, q.s - lane.L); if (front && q.s > on[on.length - 1].s - 5.3) q.s = on[on.length - 1].s - 5.3; q.at = 0; on.push(q); lane.owed = (lane.owed || 0) + 1; continue; }
    const q = c.shift(), last = c[c.length - 1]; q.s = Math.min(q.s - lane.L, last ? last.s - 9 : 0); q.v = Math.min(q.v, lane.v); q.at = 0; if (last) q.h = unlike(q.h, [last.h]); c.push(q); }
}
function refill(lane) {                                       // a piece nothing drives into gets fresh cars at its start for those it sent on
  if (!lane.owed) return; const c = lane.cars, last = c[c.length - 1]; if (lane.fed) { lane.owed = 0; return; }
  if (last && last.s < 14 + lane.v * 1.1) return; lane.owed--; const r = Math.random(); c.push({ s: 0, v: lane.v * .85, want: lane.v * (.88 + .2 * r) * (lane.kind === 0 ? 1.04 - .035 * lane.row : 1), h: unlike(Math.random(), last ? [last.h] : []), at: 0 });
}
function where(lane, s, q, out) {
  const S = lane.S, m = S.length; let k = q.at; if (s < S[k]) k = 0; while (k < m - 2 && s > S[k + 1]) k++; q.at = k;
  const u = (s - S[k]) / Math.max(.01, S[k + 1] - S[k]); out.x = lane.X[k] + (lane.X[k + 1] - lane.X[k]) * u; out.z = lane.Z[k] + (lane.Z[k + 1] - lane.Z[k]) * u;
}

// ── heights of the raised bridge decks, read from the deck meshes that are really drawn ──
function deckReader(scene) {
  const cells = new Map(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(); let count = 0;
  scene.traverse((o) => {
    const low = o.name === 'bridge foot road' || o.name.startsWith('bridge foot sheet'); if (o.name !== 'bridge decks' && !low || !o.geometry?.index) return;      // low: the short road bridges over the creeks, a hand above the water (foot-bridges.bin.gz)
    o.updateWorldMatrix(true, false); const P = o.geometry.attributes.position, I = o.geometry.index;
    for (let k = 0; k < I.count; k += 3) {
      a.fromBufferAttribute(P, I.getX(k)).applyMatrix4(o.matrixWorld); b.fromBufferAttribute(P, I.getX(k + 1)).applyMatrix4(o.matrixWorld); c.fromBufferAttribute(P, I.getX(k + 2)).applyMatrix4(o.matrixWorld);
      const area = (b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z); if (Math.abs(area) < .2 || Math.max(a.y, b.y, c.y) < (low ? .04 : .2)) continue;
      const up = HOLD && !low && area > 0 ? 1.85 : 0;      // the slab's underside counts as the deck 1.85 m above it: lanes that slipped off the side caught on it and drove inside the slab, seen by nobody
      const t = [a.x, a.y + up, a.z, b.x, b.y + up, b.z, c.x, c.y + up, c.z, 1 / area, up]; count++;
      for (let i = Math.floor(Math.min(a.x, b.x, c.x) / 32); i <= Math.floor(Math.max(a.x, b.x, c.x) / 32); i++)
        for (let j = Math.floor(Math.min(a.z, b.z, c.z) / 32); j <= Math.floor(Math.max(a.z, b.z, c.z) / 32); j++) { const key = i * 100003 + j; (cells.get(key) || cells.set(key, []).get(key)).push(t); }
    }
  });
  if (!count) return null;
  const read = (x, z, near) => {                              // the deck height nearest to `near` at a point, or null; read.rim: there is only the underside of the parapet, no road
    let best = null; read.rim = false;
    for (const t of cells.get(Math.floor(x / 32) * 100003 + Math.floor(z / 32)) || []) {
      const u = ((t[3] - x) * (t[8] - z) - (t[6] - x) * (t[5] - z)) * t[9], v = ((t[6] - x) * (t[2] - z) - (t[0] - x) * (t[8] - z)) * t[9], w = 1 - u - v;
      if (u < -.02 || v < -.02 || w < -.02) continue; const y = u * t[1] + v * t[4] + w * t[7]; if (best === null || Math.abs(y - near) < Math.abs(best - near) - .01 || (read.rim && !t[10] && Math.abs(y - best) < .1)) { best = y; read.rim = t[10] > 0; }
    }
    return best;
  };
  return read;
}
const RISE = 6;                                                // metres between height samples
const HOLD = new URLSearchParams(globalThis.location?.search ?? '').get('lanedeck') !== '0';      // ?lanedeck=0: heights from one end only, as before Dec 23
function climb(lane, read) {                                 // a lane goes up a ramp, but never jumps onto a bridge that crosses it
  const n = Math.ceil(lane.L / RISE) + 1, q = { at: 0 }, p = {}, X = new Float32Array(n), Z = new Float32Array(n); let over = false; lane.deck = false; lane.off = null;
  for (let i = 0; i < n; i++) { where(lane, Math.min(lane.L, i * RISE), q, p); X[i] = p.x; Z[i] = p.z; over ||= read(p.x, p.z, 0) !== null; }
  if (!over) return;                                         // no deck anywhere along it
  const get = (i, near) => read(X[i], Z[i], near);
  // a lane that is up already may run 1.8 m beside the deck (into the gap between the two halves of a freeway)
  const wide = (i, near) => { const h = get(i, near); if (h !== null || !HOLD || near < 1.2) return h; const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), dx = X[b] - X[a], dz = Z[b] - Z[a], f = 1.8 / Math.max(.1, Math.hypot(dx, dz));
    const u = read(X[i] - dz * f, Z[i] + dx * f, near), v = read(X[i] + dz * f, Z[i] - dx * f, near); return u === null ? v : v === null || Math.abs(u - near) < Math.abs(v - near) ? u : v; };
  const sweep = (back) => {                                  // from the start, or from the end
    const y = new Float32Array(n), at = (k) => (back ? n - 1 - k : k); let prev = 0;
    if ((get(at(0), 3) || 0) > 1.2) { let on = 0; for (let k = 0; k < Math.min(n, 14); k++) if (get(at(k), 5) !== null) on++; if (on > 11) prev = get(at(0), 5) || 0; }
    for (let k = 0; k < n; k++) { const i = at(k), h = wide(i, prev); if (h !== null && Math.abs(h - prev) < 1.35) y[i] = h; else y[i] = prev > .1 ? Math.max(0, prev - .9) : 0; prev = y[i]; }
    return y;
  };
  const y = sweep(false);
  // A deck is drawn narrower than its paving here and there: a lane that slipped off its side sank to the water and stayed under the deck to its end (I-35 at the
  // lake, Dec 23). So it is climbed from the end too and the higher answer counts; between two stretches on the deck it keeps its height; and where the lane is up in
  // the air beside the deck for 18 m or more, nothing is drawn.
  if (HOLD) {
    const w = sweep(true), on = new Uint8Array(n), bad = new Uint8Array(n); let any = false, last = -1;
    for (let i = 0; i < n; i++) { if (w[i] > y[i]) y[i] = w[i]; if (y[i] > .6) { const h = get(i, y[i]); on[i] = h !== null && !read.rim && Math.abs(h - y[i]) < .5 ? 1 : 0; } }
    // a lane so near the edge of its deck that half of the car would stand in the parapet moves inward, 1.6 m at most (Dec 24: the narrow bridge east of I-35 at the lake)
    const side = new Float32Array(n), fits = (i, dx, dz, d) => { for (const e of [d - 1.05, d + 1.05]) { const h = read(X[i] - dz * e, Z[i] + dx * e, y[i]); if (h === null || read.rim || Math.abs(h - y[i]) > .5) return false; } return true; }; let moved = false;
    for (let i = 0; i < n; i++) if (y[i] > 2) { const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), l = Math.max(.1, Math.hypot(X[b] - X[a], Z[b] - Z[a])), dx = (X[b] - X[a]) / l, dz = (Z[b] - Z[a]) / l; if (fits(i, dx, dz, 0)) continue; for (let d = .4; d < 1.7; d += .4) { if (fits(i, dx, dz, d)) { side[i] = d; break; } if (fits(i, dx, dz, -d)) { side[i] = -d; break; } } }
    for (let i = 0, k; i < n; i = k) { const g = Math.sign(side[i]); for (k = i + 1; k < n && Math.sign(side[k]) === g; k++); if (g && k - i < 4) side.fill(0, i, k); else if (g) { moved = true; for (let e = i; e < k; e++) on[e] = 1; } }      // a short piece is a ramp that crosses the edge: it stays
    if (moved) { for (let i = 1; i < n; i++) if (Math.abs(side[i]) < Math.abs(side[i - 1]) - .3) side[i] = side[i - 1] - Math.sign(side[i - 1]) * .3; for (let i = n - 2; i >= 0; i--) if (Math.abs(side[i]) < Math.abs(side[i + 1]) - .3) side[i] = side[i + 1] - Math.sign(side[i + 1]) * .3; 
      // the step goes into the line of the lane itself, once: nothing more to do for each car in each picture
      const T = [], add = (s) => { where(lane, s, q, p); const u = Math.min(n - 1.001, s / RISE), i = Math.floor(u), d = side[i] + (side[i + 1] - side[i]) * (u - i), k = q.at, dx = lane.X[k + 1] - lane.X[k], dz = lane.Z[k + 1] - lane.Z[k], f = d / Math.max(.01, Math.hypot(dx, dz)); T.push([p.x - dz * f, p.z + dx * f, s]); };
      q.at = 0; for (let i = 0, k = 0; i < n || k < lane.S.length;) { const u = i < n ? Math.min(lane.L, i * RISE) : 1e9, v = k < lane.S.length ? lane.S[k] : 1e9, s = Math.min(u, v); if (u <= s + .4) i++; if (v <= s + .4) k++; add(s); }
      lane.X = Float32Array.from(T, (t) => t[0]); lane.Z = Float32Array.from(T, (t) => t[1]); lane.S = Float32Array.from(T, (t) => t[2]); lane.A = null; }
    for (let i = 0; i < n; i++) if (on[i]) { if (last >= 0 && i - last > 1 && i - last < 40 && y[last] > 3 && y[i] > 3) for (let k = last + 1; k < i; k++) y[k] = Math.max(y[k], y[last] + (y[i] - y[last]) * (k - last) / (i - last)); last = i; }
    for (let i = 0, k; i < n; i = k + 1) { for (k = i; k < n && y[k] > .6 && !on[k]; k++); if (k - i > 2) { any = true; bad.fill(1, i, k); } }
    if (any) lane.off = bad;
  }
  lane.deck = y.some((v) => v > .1) ? y : false;
}

export function makeTraffic({ scene, camera, lanes, REACH = 1700, paints = null }) { looks = paints;
  const net = lanes.net ? makeNet(green) : null, D = net ? net.drive : drive, NONE = [];
  const state = { lanes: lanes.length, active: 0, cars: 0, shown: 0, nearest: 1e9, ms: 0, decks: false, speed: 1, hold: false };
  let clock = 300, left = 0, beat = 0, active = [], at = null, deck = null, look = 0, tries = 0;
  const p = {}, f = {}, r = {};
  function choose(x, z) {                                      // which lanes are in reach
    if (at && Math.hypot(at.x - x, at.z - z) < 150) return; at = { x, z };
    active = lanes.filter((l) => { const dx = Math.max(l.box[0] - x, 0, x - l.box[2]), dz = Math.max(l.box[1] - z, 0, z - l.box[3]); l.far = dx * dx + dz * dz > 700 * 700; if (net) l.every = dx * dx + dz * dz > 1150 * 1150 ? 16 : l.far ? 8 : dx * dx + dz * dz > 250 * 250 ? 4 : 2; return dx * dx + dz * dz < REACH * REACH; });
    for (const l of active) if (!l.cars) { fill(l, l.id * 977 + 11); l.fresh = true; if (net) { if (l.dead) l.cars.length = 0; if (l.bus) for (const q of l.cars) q.bus = q.h * 6151 % 1 < .09; l.cars = l.cars.map(net.dress); l.n0 = l.cars.length; } }
    if (net) net.sleep();
    for (let k = 0; k < 40; k++) { for (const l of active) if (l.fresh) D(l, clock - 16 + k * .4, .4); if (net) net.links(clock - 16 + k * .4, .4, -1); } if (looks && active.some((l) => l.fresh)) mingle(active); for (const l of active) { if (net && l.fresh) for (const q of l.cars) q.hl = halfOf(q); l.fresh = false; }
    const now = new Set(active); for (const l of lanes) if (l.cars && !now.has(l)) { l.cars = null; l.owed = 0; } if (net) net.sleep(); for (const l of active) { l.fed = false; } for (const l of active) if (l.next?.cars) l.next.fed = true;
    if (net) { for (const l of turns) l.length = 0; for (const l of active) for (let k = 0; k < 16; k++) if (net.turn(l, k)) turns[k].push(l); }
    state.active = active.length; state.cars = active.reduce((n, l) => n + l.cars.length, 0); if (net) root = active.filter((l) => !l.prev?.cars && !l.dead && !l.feeds.some((o) => o.from.cars && (!l.far || o.p >= 1)));
  }
  let root = NONE, all = null; const turns = Array.from({ length: 16 }, () => []), hand = { at: 0 }, spot = {};
  function spawn(l, h) {                                       // cars come in at the begins of the streets, as many as the street is made for and as went away at the ends; never close to the lens
    l.due = Math.min(2, l.due + h * l.v * RATE[l.kind] * .0011 * Math.min(2.5, .7 + net.state.pool * .006)); if (l.due < 1 || net.state.pool < 1) return; const c = l.cars, last = c[c.length - 1], p = camera.position; if ((last && last.s < l.begin + 16 + l.v * 1.3) || Math.hypot(l.X[0] - p.x, l.Z[0] - p.z) < 170) return;
    l.due -= .35; hand.at = 0; where(l, l.begin, hand, spot); const x = spot.x, z = spot.z, ul = Math.max(.01, l.S[hand.at + 1] - l.S[hand.at]), ux = (l.X[hand.at + 1] - l.X[hand.at]) / ul, uz = (l.Z[hand.at + 1] - l.Z[hand.at]) / ul; l.by ||= (all ||= lanes.concat(lanes.links)).filter((o) => o !== l && o.box[0] < x + 9 && o.box[2] > x - 9 && o.box[1] < z + 9 && o.box[3] > z - 9); for (const o of l.by) if (o.cars?.length) for (const e of o.cars) { hand.at = 0; where(o, e.s, hand, spot); const X = spot.x - x, Z = spot.z - z; if (Math.abs(X * ux + Z * uz) < 9 && Math.abs(X * uz - Z * ux) < 2.3) return; }
    net.state.pool--; l.due -= .65; const r = Math.random(), q = { s: l.begin, v: l.v * .8, want: l.v * (.88 + .2 * r) * (l.kind === 0 ? 1.04 - .035 * l.row : 1), h: unlike(Math.random(), last ? [last.h] : []), at: 0 }; q.bus = l.bus && Math.random() < .09; const n = net.dress(q); n.t = clock; c.push(n);
  }
  // front and rear wheels: a wheel that is still in the lane before, or already in the one behind, stands there
  function along2(g, s, h, out) { let o = g, e = s; if (s < 0) { if (g.link) { o = g.from; e = g.sa + s; } else if (g.prev) { o = g.prev; e = o.L + s; } } else if (s > g.L) { if (g.link) { o = g.to; e = g.toS + s - g.L; } else if (g.next) { o = g.next; e = s - g.L; } } if (o !== g) { hand2.at = 0; where(o, e, hand2, out); } else where(o, e, h, out); }
  const hand2 = { at: 0 };
  function step(seconds) {
    if (state.hold) return; if (mine.on || mine.was) { inLanes(net ? active.concat(net.busy) : active); mine.was = mine.on; } left = Math.min(.6, left + seconds * state.speed);
    while (left >= DT) { left -= DT; clock += DT; beat++; if (net) { const T = turns[beat & 15]; for (let k = 0; k < T.length; k++) if (T[k].cars.length) { net.drive(T[k], clock, DT * T[k].every); if ((beat >> 4) % 4 === 0) net.home(T[k], clock, DT * 64 / (16 / T[k].every)); } net.links(clock, DT, beat); for (let k = beat % 10; k < root.length; k += 10) spawn(root[k], DT * 10); continue; }
      for (const l of active) { if (!l.far) drive(l, clock, DT); else if ((beat + l.id) % 3 === 0) drive(l, clock, DT * 3); refill(l); } }
  }
  // put(x, y, z, angle, chance number, distance to the lens) for every car that can be seen
  // view: { x, y, z (unit), cs, sn } the lens direction and its half angle; what lies outside is skipped before any more work
  function show(put, flowOn, view) {
    const c = camera.position; let shown = 0, nearest = 1e9, spent = 0; choose(c.x, c.z); if (mine.on) { flowOn = false; mine.n = 0; mine.age = 0; } const late = mine.on && mine.late ? mine.late() : 0;      // (late: the picture shows the visitor's car where it was so many seconds ago, so the others too)
    if (!deck && look++ % 40 === 0 && tries < 60) { tries++; deck = deckReader(scene); if (deck) { state.decks = true; for (const l of lanes) l.deck = null; } }
    for (let n = 0, far = net ? net.busy.length : 0, N = active.length; n < N + far; n++) { const l = n < N ? active[n] : net.busy[n - N]; if (!l.cars.length) continue;
      { const x = (l.box[0] + l.box[2]) / 2 - c.x, z = (l.box[1] + l.box[3]) / 2 - c.z, r = l.r ??= Math.hypot(l.box[2] - l.box[0], l.box[3] - l.box[1]) / 2, dd = x * x + z * z + c.y * c.y, along = x * view.x - c.y * view.y + z * view.z;      // the whole piece is out of sight
        if (dd > (r + 200) ** 2 && Math.sqrt(Math.max(0, dd - along * along)) * view.cs - along * view.sn > r + 14) continue; }
      if (deck && l.deck === null && !l.link && (spent < 4 || !HOLD)) { const t = performance.now(); climb(l, deck); spent += performance.now() - t; }      // 4 ms a picture: all lanes in view at once stopped the page for .1 s when the bridges came
      let low = false;
      for (const q of l.cars) {
        let s, v = q.v, g = l, h = q; if (net) { const d = clock + left - late - q.t, A = d < 0 ? 0 : q.a, u = v + A * d; if (u < 0 && A < 0) { s = q.s - v * v / (2 * A); v = 0; } else { s = q.s + (v + A * d * .5) * d; v = u; } if (q.out && s > q.out.sa) { g = q.out; s -= g.sa; h = hand; h.at = 0; } }
        else { s = q.s + ((l.far ? left + (beat + l.id) % 3 * DT : left) - late) * v; if (s < .5 || s > l.L - .5) continue; }
        where(g, s, h, p); const dx = p.x - c.x, dz = p.z - c.z, dd = dx * dx + dz * dz + c.y * c.y; if (dd > REACH * REACH) continue; const d = Math.sqrt(dd), along = dx * view.x - c.y * view.y + dz * view.z; if (d < nearest) nearest = d;
        if (d > 30 && Math.sqrt(Math.max(0, dd - along * along)) * view.cs - along * view.sn > 14) continue;
        let hide = g.off ? g.off[Math.round(s / RISE)] === 1 : false; low = false;
        for (let e = 0; e < g.spans.length; e++) { const h = g.spans[e]; if (s > h[0] && s < h[1]) { if (h[2] === 2) low = true; else if (h[2] === 3 ? HOLD : h[2] === 0 || (flowOn && d < 228)) hide = true; } }
        if (hide) continue; if (d < 130) q.seen = clock;
        let a; if (d > (!net ? 260 : g.link ? 220 : 140)) a = net ? (g.A || angles(g))[h.at] : Math.atan2(g.Z[h.at + 1] - g.Z[h.at], g.X[h.at + 1] - g.X[h.at]); else if (net) { const e = q.bus ? 3 : 1.3; along2(g, s + e, h, f); along2(g, s - e, h, r); a = Math.atan2(f.z - r.z, f.x - r.x); } else { where(l, Math.min(l.L, s + 1.3), q, f); where(l, Math.max(0, s - 1.3), q, r); a = Math.atan2(f.z - r.z, f.x - r.x); }
        let y = low || g.low ? -.138 : .004; if (g.link) { const D = g.from.deck; if (D) y = Math.max(y, D[Math.min(D.length - 1, Math.round(g.sa / RISE))] + .02); } else if (l.deck) { const u = s / RISE, i = Math.max(0, Math.min(l.deck.length - 2, Math.floor(u))), h = l.deck[i] + (l.deck[i + 1] - l.deck[i]) * (u - i); if (h > .06) y = h + .02; }
        put(p.x, y, p.z, a, q.h, d, v, q.bus ? 5 : undefined, q.slows); shown++; if (mine.on) mine.see(p.x + Math.cos(a) * late * v, y, p.z + Math.sin(a) * late * v, a, v);
      }
    }
    if (mine.on && mine.lend) { const S = mine.lend(); if (S) put(S.x, S.y, S.z, S.a, -1, 5, 0); }      // until the card's programs for the visitor's own car are there, it is one of these
    state.shown = shown; state.nearest = nearest; return shown;
  }
  function near(x, z) { let least = 1e9; for (const l of active) if (x > l.box[0] - 12 && x < l.box[2] + 12 && z > l.box[1] - 12 && z < l.box[3] + 12) for (const q of l.cars) { where(l, Math.max(0, Math.min(l.L, q.s)), q, p); least = Math.min(least, Math.hypot(p.x - x, p.z - z)); } return least; }      // how far is the nearest driving car
  return { state, step, show, green, near, net, get clock() { return clock; }, get now() { return clock + left; }, get deck() { return deck; }, get active() { return active; } };
}
