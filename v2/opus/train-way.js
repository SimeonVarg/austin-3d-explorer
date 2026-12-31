// The Red Line train, the part without pictures (Claude Opus 5.6, 31 Dec): where every train is at a moment, when a crossing is shut, and the stop lines of the streets that cross the track.
// train.json (lanes/street/work/train/train.py) holds the way in both directions, one place for every second of a run and the crossings with gates. The times are invented: one train every 12 minutes each way.
const q = typeof location === 'undefined' ? new URLSearchParams('opus=1') : new URLSearchParams(location.search);
export const TRAIN = q.get('opus') === '1' && q.get('lite') !== '1' && q.get('rails') !== '0' && q.get('carnet') !== '0' && q.get('opustraffic') !== '0' && q.get('train') !== '0';
const HALF = 20.6, BELL = 21, FREE = 4, START = 420;      // half a train; the lamps begin so many seconds before it is there; cars go so many after it is gone; the first one leaves downtown two minutes after a visit begins (the cars' clock begins at 300)
export function readTrain(d) {
  const H = d.every, off = d.south, way = (w) => { const [X, Z, Y] = w.way.map((a) => Float32Array.from(a, (v) => v / 100)), S = new Float32Array(X.length); for (let i = 1; i < X.length; i++) S[i] = S[i - 1] + Math.hypot(X[i] - X[i - 1], Z[i] - Z[i - 1]); return { X, Z, Y, S, L: S[S.length - 1], q: Float32Array.from(w.s, (v) => v / 10), T: w.s.length - 1 }; };
  const N = way(d.N), S = way(d.S);
  const run = (w, t) => { const i = Math.max(0, Math.min(w.T - 1, Math.floor(t))), u = Math.max(0, Math.min(1, t - i)); return w.q[i] + (w.q[i + 1] - w.q[i]) * u; };
  function where(w, s, out, h) {      // the place s metres along; h.at = where it was last
    let i = Math.min(h.at || 0, w.S.length - 2); while (i > 0 && w.S[i] > s) i--; while (i < w.S.length - 2 && w.S[i + 1] < s) i++; h.at = i; const n = w.S[i + 1] - w.S[i] || 1, u = (s - w.S[i]) / n; out.x = w.X[i] + (w.X[i + 1] - w.X[i]) * u; out.z = w.Z[i] + (w.Z[i + 1] - w.Z[i]) * u; out.y = w.Y[i] + (w.Y[i + 1] - w.Y[i]) * u; return out; }
  // every train of this moment: put(way, metres along, stands). One train comes from the north, stands downtown and goes north again
  function trains(t, put) { for (let k = Math.floor((t - START) / H) - 1; ; k++) { const u = t - START - k * H, v = u + 2 * H - off; if (v < 0) return; if (u >= 0) { if (u <= N.T) put(N, run(N, u), false, k); } else if (v <= S.T) put(S, run(S, v), false, k); else put(S, S.q[S.T], true, k); } }
  // when is a train at the place s: [front there, tail gone] in seconds of the run
  const when = (w, s) => { let a = 0, b = w.T; while (b - a > 1) { const m = (a + b) >> 1; if (w.q[m] < s) a = m; else b = m; } const n = w.q[b] - w.q[a]; return a + (n > 0 ? Math.max(0, Math.min(1, (s - w.q[a]) / n)) : 0); };
  const pass = (sN, sS) => [sN == null || sN < N.q[0] + HALF ? null : [when(N, sN - HALF - 3), when(N, sN + HALF + 3)], sS == null || sS > S.q[S.T] - HALF ? null : [when(S, sS - HALF - 3), when(S, sS + HALF + 3)]];
  // for a crossing with the passes p: put(seconds since the lamps began, seconds since the tail was gone) of the train that has it now, if any
  function has(p, t) { let best = null; for (const [w, r] of [[0, p[0]], [off - 2 * H, p[1]]]) if (r) { const u = ((t - START - w) % H + H) % H; for (let e = u; e < r[1] + 14; e += H) if (e > r[0] - BELL) { const a = e - r[0] + BELL, b = e - r[1]; if (!best || b < best[1]) best = [a, b]; } } return best; }
  const shut = (p) => (t) => { const h = has(p, t); return h && h[1] < FREE ? h[0] : 0; };      // seconds since cars must wait, 0 = free
  const arm = (p, t) => { const h = has(p, t); if (!h) return 0; const s = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); }; return h[1] > 1.5 ? 1 - s((h[1] - 1.5) / 7) : s((h[0] - 4) / 8); }, bell = (p, t) => { const h = has(p, t); return !!h && h[1] < 7; };
  const gates = d.cross.filter((r) => r[1] >= 0).map((r) => ({ i: r[0], p: [[r[1], r[2]], [r[3], r[4]]] }));
  return { N, S, level: d.level, where, trains, pass, has, shut, arm, bell, gates, stations: d.stations };
}
// the streets that cross the track get a stop line there: cars wait before the gate (or 5 m before the track) while a train has the crossing, and never stand on the track; who wants to turn over the track waits before he turns.
// rows = the gates of rails.json; way.level = the crossings that lie level (a freeway and Pleasant Valley Road go over it)
export function stopCars(way, lanes, rows) {
  const R = 26, T = [way.N, way.S], state = { crossings: 0, gated: 0, turns: 0, before: 0 }, hits = [], put = (l, at, shut, reach) => { l.stops.push([at, 3, shut, [], [], reach]); l.stops.sort((x, y) => x[0] - y[0]); };
  let X0 = 1e9, X1 = -1e9, Z0 = 1e9, Z1 = -1e9; for (const [x, z] of way.level) { X0 = Math.min(X0, x - R); X1 = Math.max(X1, x + R); Z0 = Math.min(Z0, z - R); Z1 = Math.max(Z1, z + R); } const some = lanes.filter((l) => l.box[0] < X1 && l.box[2] > X0 && l.box[1] < Z1 && l.box[3] > Z0);
  for (const [cx, cz] of way.level) {
    const seg = []; T.forEach((w, n) => { for (let i = 0; i + 1 < w.X.length; i++) if (Math.min(w.X[i], w.X[i + 1]) < cx + R && Math.max(w.X[i], w.X[i + 1]) > cx - R && Math.min(w.Z[i], w.Z[i + 1]) < cz + R && Math.max(w.Z[i], w.Z[i + 1]) > cz - R) seg.push([n, i]); });
    for (const l of some) { if (l.box[0] > cx + R || l.box[2] < cx - R || l.box[1] > cz + R || l.box[3] < cz - R) continue;
      const H = []; for (const [n, i] of seg) { const w = T[n], ax = w.X[i], az = w.Z[i], ux = w.X[i + 1] - ax, uz = w.Z[i + 1] - az;
        for (let k = 0; k + 1 < l.S.length; k++) { const bx = l.X[k], bz = l.Z[k], vx = l.X[k + 1] - bx, vz = l.Z[k + 1] - bz, D = ux * vz - uz * vx; if (Math.abs(D) < 1e-6) continue; const e = ((bx - ax) * vz - (bz - az) * vx) / D, f = ((bx - ax) * uz - (bz - az) * ux) / D; if (e < 0 || e >= 1 || f < 0 || f >= 1) continue;
          const x = bx + vx * f, z = bz + vz * f; if (Math.hypot(x - cx, z - cz) > R) continue; const m = Math.hypot(vx, vz); H.push({ s: l.S[k] + f * m, n, r: w.S[i] + e * Math.hypot(ux, uz), sin: Math.abs(D) / m / Math.hypot(ux, uz), dx: vx / m, dz: vz / m, x, z }); } }
      if (!H.length) continue; H.sort((a, b) => a.s - b.s); const h = H[0], e = H[H.length - 1], both = [null, null]; for (const k of H) both[k.n] ??= k.r; if (h.sin < .25) continue;      // along the track, not across it
      const p = way.pass(both[0], both[1]); if (!p[0] && !p[1]) continue; const shut = way.shut(p); if (l.link) { l.shut = shut; state.turns++; hits.push({ l, at: 0, x: h.x, z: h.z, sin: h.sin, link: true }); continue; }
      let at = h.s - Math.min(9, 4.8 / h.sin), gate = false; for (const g of rows) { const u = (g[0] - h.x) * h.dx + (g[1] - h.z) * h.dz, v = Math.abs((g[1] - h.z) * h.dx - (g[0] - h.x) * h.dz); if (u < 0 && u > -17 && v < 11 && h.s + u - 1.5 < at) { at = h.s + u - 1.5; gate = true; } }
      const reach = Math.min(40, e.s - at + 4); for (const f of l.feeds || []) if (f.toS > at - 3 && f.toS < e.s + 2 && !f.shut) { f.shut = shut; state.turns++; }
      if (at >= 5) put(l, at, shut, reach); else { state.before++; for (const o of some) if (!o.link && o.next === l && o.L + at > 5) put(o, o.L + Math.min(at, -.5), shut, reach); }      // the line lies before this lane begins
      state.crossings++; if (gate) state.gated++; hits.push({ l, at, x: h.x, z: h.z, sin: h.sin, gate }); } }
  return { state, hits };
}
