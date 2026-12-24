// Cars that drive on the freeways and arterials of the whole city (Claude Opus 5.6). Part of cars.js, only with ?opus=1.
// The lanes come from the City's street centre lines and the measured width of the paving (lanes/cars/build/lanes_bake.py ->
// opus/cars-lanes.bin.gz). Each car keeps its distance to the one ahead and stops at the City's signals; the timing is invented.
// Guadalupe and the West Campus streets already have their own cars near the lens (flow.js): there these stay away.
import * as THREE from 'three';

const DT = .1, LIGHT = 92;                                   // seconds: the step, one round of the signals
const RATE = [19, 7, 12.5];                                    // cars a kilometre and lane: freeway, frontage road, arterial
const rnd = (n) => { let h = Math.imul(n ^ 0x9e3779b9, 2654435761); h ^= h >>> 15; h = Math.imul(h, 2246822519); h ^= h >>> 13; return (h >>> 0) / 4294967296; };

export function readLanes(buf) {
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
      const lane = { id: lanes.length, v, kind, row, X: Float32Array.from(P, (p) => p[0]), Z: Float32Array.from(P, (p) => p[1]), S: Float32Array.from(P, (p) => p[2]), L: b - a, box, next: null, cars: null, deck: null, far: false,
        stops: stops.filter((t) => t[0] >= a && t[0] < b).map((t) => [t[0] - a, t[1], t[2]]), spans: spans.filter((t) => t[1] > a && t[0] < b).map((t) => [t[0] - a, t[1] - a, t[2]]) };
      if (last) last.next = lane; last = lane; lanes.push(lane);
    }
  }
  return lanes;
}

// is the light green for this lane now (axis 0 or 1 of junction j)
// (a stop holds its junction's offset in seconds, so nothing is hashed while driving)
const green = (t, axis, wait) => { const p = (t + wait) % LIGHT; return axis === 1 ? p > 47 && p < 87 : p < 42; };

function fill(lane, seed) {                                  // the cars of a lane when it first comes near
  const cars = []; let s = 4 + rnd(seed) * 30, k = 1; const mean = 1000 / RATE[lane.kind];
  while (s < lane.L - 2 && cars.length < 400) {
    const r = rnd(seed + k * 13), a = rnd(seed + k * 29 + 5); k++;
    cars.push({ s, v: lane.v * .8, want: lane.v * (.88 + .2 * r) * (lane.kind === 0 ? 1.04 - .035 * lane.row : 1), h: rnd(seed + k * 101), at: 0 });
    s += 9 + lane.v * .5 - Math.log(1 - .97 * a) * (mean - 9 - lane.v * .5) * .95;      // bunches and gaps, not a chain
  }
  lane.cars = cars.reverse();                                // the leader first
}
function drive(lane, t, dt) {
  const c = lane.cars, n = c.length, stops = lane.stops, on = lane.next?.cars; let ahead = null; const front = on?.length ? on[on.length - 1] : null;
  for (let i = 0; i < n; i++) {
    const q = c[i]; let gap = ahead ? ahead.s - q.s - 5 : front ? front.s + lane.L - q.s - 5 : 1e4, dv = ahead ? q.v - ahead.v : front ? q.v - front.v : 0;
    for (let e = 0; e < stops.length; e++) { const st = stops[e], g = st[0] - 2.4 - q.s; if (g > 120) break; if (g > -.5 && g < gap && !green(t, st[1], st[2]) && q.v * q.v < 10.4 * Math.max(g, .1) + 1) { gap = g; dv = q.v; } }
    const hope = 2.2 + Math.max(0, q.v * 1.25 + q.v * dv / 4.4), u = q.v / q.want, w = hope / Math.max(gap, .4), acc = 1.9 * (1 - u * u * u * u - w * w);
    q.v = Math.max(0, q.v + Math.max(-7, acc) * dt); q.s += q.v * dt; if (ahead && q.s > ahead.s - 5.3) q.s = ahead.s - 5.3;
    ahead = q;
  }
  // off the end: on to the next piece; where the lane ends, or the next piece is asleep, it comes in again at the start, behind the last
  while (c.length && c[0].s > lane.L) { if (on && on.length < 90) { const q = c.shift(); q.s = Math.max(0, q.s - lane.L); if (front && q.s > on[on.length - 1].s - 5.3) q.s = on[on.length - 1].s - 5.3; q.at = 0; on.push(q); lane.owed = (lane.owed || 0) + 1; continue; }
    const q = c.shift(), last = c[c.length - 1]; q.s = Math.min(q.s - lane.L, last ? last.s - 9 : 0); q.v = Math.min(q.v, lane.v); q.at = 0; c.push(q); }
}
function refill(lane) {                                       // a piece nothing drives into gets fresh cars at its start for those it sent on
  if (!lane.owed) return; const c = lane.cars, last = c[c.length - 1]; if (lane.fed) { lane.owed = 0; return; }
  if (last && last.s < 14 + lane.v * 1.1) return; lane.owed--; const r = Math.random(); c.push({ s: 0, v: lane.v * .85, want: lane.v * (.88 + .2 * r) * (lane.kind === 0 ? 1.04 - .035 * lane.row : 1), h: Math.random(), at: 0 });
}
function where(lane, s, q, out) {
  const S = lane.S, m = S.length; let k = q.at; if (s < S[k]) k = 0; while (k < m - 2 && s > S[k + 1]) k++; q.at = k;
  const u = (s - S[k]) / Math.max(.01, S[k + 1] - S[k]); out.x = lane.X[k] + (lane.X[k + 1] - lane.X[k]) * u; out.z = lane.Z[k] + (lane.Z[k + 1] - lane.Z[k]) * u;
}

// ── heights of the raised bridge decks, read from the deck meshes that are really drawn ──
function deckReader(scene) {
  const cells = new Map(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(); let count = 0;
  scene.traverse((o) => {
    if (o.name !== 'bridge decks' || !o.geometry?.index) return;
    o.updateWorldMatrix(true, false); const P = o.geometry.attributes.position, I = o.geometry.index;
    for (let k = 0; k < I.count; k += 3) {
      a.fromBufferAttribute(P, I.getX(k)).applyMatrix4(o.matrixWorld); b.fromBufferAttribute(P, I.getX(k + 1)).applyMatrix4(o.matrixWorld); c.fromBufferAttribute(P, I.getX(k + 2)).applyMatrix4(o.matrixWorld);
      const area = (b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z); if (Math.abs(area) < .2 || Math.max(a.y, b.y, c.y) < .2) continue;
      const t = [a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z, 1 / area]; count++;
      for (let i = Math.floor(Math.min(a.x, b.x, c.x) / 32); i <= Math.floor(Math.max(a.x, b.x, c.x) / 32); i++)
        for (let j = Math.floor(Math.min(a.z, b.z, c.z) / 32); j <= Math.floor(Math.max(a.z, b.z, c.z) / 32); j++) { const key = i * 100003 + j; (cells.get(key) || cells.set(key, []).get(key)).push(t); }
    }
  });
  if (!count) return null;
  return (x, z, near) => {                                    // the deck height nearest to `near` at a point, or null
    let best = null;
    for (const t of cells.get(Math.floor(x / 32) * 100003 + Math.floor(z / 32)) || []) {
      const u = ((t[3] - x) * (t[8] - z) - (t[6] - x) * (t[5] - z)) * t[9], v = ((t[6] - x) * (t[2] - z) - (t[0] - x) * (t[8] - z)) * t[9], w = 1 - u - v;
      if (u < -.02 || v < -.02 || w < -.02) continue; const y = u * t[1] + v * t[4] + w * t[7]; if (best === null || Math.abs(y - near) < Math.abs(best - near)) best = y;
    }
    return best;
  };
}
const RISE = 6;                                                // metres between height samples
function climb(lane, read) {                                 // a lane goes up a ramp, but never jumps onto a bridge that crosses it
  const n = Math.ceil(lane.L / RISE) + 1, y = new Float32Array(n), q = { at: 0 }, p = {}; let any = false, prev = 0;
  const get = (i, near) => { where(lane, Math.min(lane.L, i * RISE), q, p); return read(p.x, p.z, near); };
  if ((get(0, 3) || 0) > 1.2) { let on = 0; q.at = 0; for (let i = 0; i < 14; i++) if (get(i, 5) !== null) on++; if (on > 11) prev = get(0, 5) || 0; }
  q.at = 0;
  for (let i = 0; i < n; i++) { const h = get(i, prev); if (h !== null && Math.abs(h - prev) < 1.35) { y[i] = h; any ||= h > .1; } else y[i] = prev > .1 ? Math.max(0, prev - .9) : 0; prev = y[i]; }
  lane.deck = any ? y : false;
}

export function makeTraffic({ scene, camera, lanes, REACH = 1700 }) {
  const state = { lanes: lanes.length, active: 0, cars: 0, shown: 0, nearest: 1e9, ms: 0, decks: false, speed: 1, hold: false };
  let clock = 300, left = 0, beat = 0, active = [], at = null, deck = null, look = 0, tries = 0;
  const p = {}, f = {}, r = {};
  function choose(x, z) {                                      // which lanes are in reach
    if (at && Math.hypot(at.x - x, at.z - z) < 150) return; at = { x, z };
    active = lanes.filter((l) => { const dx = Math.max(l.box[0] - x, 0, x - l.box[2]), dz = Math.max(l.box[1] - z, 0, z - l.box[3]); l.far = dx * dx + dz * dz > 700 * 700; return dx * dx + dz * dz < REACH * REACH; });
    for (const l of active) if (!l.cars) { fill(l, l.id * 977 + 11); l.fresh = true; }
    for (let k = 0; k < 40; k++) for (const l of active) if (l.fresh) drive(l, clock - 16 + k * .4, .4); for (const l of active) l.fresh = false;
    const now = new Set(active); for (const l of lanes) if (l.cars && !now.has(l)) { l.cars = null; l.owed = 0; } for (const l of active) { l.fed = false; } for (const l of active) if (l.next?.cars) l.next.fed = true;
    state.active = active.length; state.cars = active.reduce((n, l) => n + l.cars.length, 0);
  }
  function step(seconds) {
    if (state.hold) return; left = Math.min(.6, left + seconds * state.speed);
    while (left >= DT) { left -= DT; clock += DT; beat++; for (const l of active) { if (!l.far) drive(l, clock, DT); else if ((beat + l.id) % 3 === 0) drive(l, clock, DT * 3); refill(l); } }
  }
  // put(x, y, z, angle, chance number, distance to the lens) for every car that can be seen
  // view: { x, y, z (unit), cs, sn } the lens direction and its half angle; what lies outside is skipped before any more work
  function show(put, flowOn, view) {
    const c = camera.position; let shown = 0, nearest = 1e9; choose(c.x, c.z);
    if (!deck && look++ % 40 === 0 && tries < 60) { tries++; deck = deckReader(scene); if (deck) { state.decks = true; for (const l of lanes) l.deck = null; } }
    for (const l of active) {
      { const x = (l.box[0] + l.box[2]) / 2 - c.x, z = (l.box[1] + l.box[3]) / 2 - c.z, r = Math.hypot(l.box[2] - l.box[0], l.box[3] - l.box[1]) / 2, dd = x * x + z * z + c.y * c.y, along = x * view.x - c.y * view.y + z * view.z;      // the whole piece is out of sight
        if (dd > (r + 200) ** 2 && Math.sqrt(Math.max(0, dd - along * along)) * view.cs - along * view.sn > r + 14) continue; }
      if (deck && l.deck === null) climb(l, deck);
      let low = false;
      for (const q of l.cars) {
        const s = q.s + (l.far ? left + (beat + l.id) % 3 * DT : left) * q.v; if (s < .5 || s > l.L - .5) continue;
        where(l, s, q, p); const dx = p.x - c.x, dz = p.z - c.z, dd = dx * dx + dz * dz + c.y * c.y; if (dd > REACH * REACH) continue; const d = Math.sqrt(dd), along = dx * view.x - c.y * view.y + dz * view.z; if (d < nearest) nearest = d;
        if (d > 30 && Math.sqrt(Math.max(0, dd - along * along)) * view.cs - along * view.sn > 14) continue;
        let hide = false; low = false;
        for (let e = 0; e < l.spans.length; e++) { const h = l.spans[e]; if (s > h[0] && s < h[1]) { if (h[2] === 2) low = true; else if (h[2] === 0 || (flowOn && d < 228)) hide = true; } }
        if (hide) continue;
        let a; if (d > 260) a = Math.atan2(l.Z[q.at + 1] - l.Z[q.at], l.X[q.at + 1] - l.X[q.at]); else { where(l, Math.min(l.L, s + 1.3), q, f); where(l, Math.max(0, s - 1.3), q, r); a = Math.atan2(f.z - r.z, f.x - r.x); }
        let y = low ? -.138 : .004; if (l.deck) { const u = s / RISE, i = Math.min(l.deck.length - 2, Math.floor(u)), h = l.deck[i] + (l.deck[i + 1] - l.deck[i]) * (u - i); if (h > .06) y = h + .02; }
        put(p.x, y, p.z, a, q.h, d, q.v); shown++;
      }
    }
    state.shown = shown; state.nearest = nearest; return shown;
  }
  return { state, step, show, green, get active() { return active; } };
}
