// How the driving cars behave (Claude Opus 5.6, 30 Dec). Part of cars-traffic.js; ?carnet=0 = lanes without crossings, as before.
// opus/cars-net.bin.gz (opus-proof/next/zl/traffic/tools: side.py, fit.py, net.py) holds the lanes, the painted stop lines, and a curve for every turn at a crossing, every lane that ends and every
// lane that begins. A driver keeps a gap that grows with his speed, stops with the nose behind the line, starts a moment after the one ahead, brakes before a bend, and turns when the way is free.
const LIGHT = 92, AMBER = 3.4, LONG = [2.34, 2.235, 2.06, 2.575, 2.42], KIND = [.27, .61, .72, .89, 1], BUS = 6.15;
const rnd = (n) => { let h = Math.imul(n ^ 0x9e3779b9, 2654435761); h ^= h >>> 15; h = Math.imul(h, 2246822519); h ^= h >>> 13; return (h >>> 0) / 4294967296; };
export const halfOf = (q) => (q.bus ? BUS : LONG[q.h < KIND[0] ? 0 : q.h < KIND[1] ? 1 : q.h < KIND[2] ? 2 : q.h < KIND[3] ? 3 : 4]);

// lanes and curves are one kind of object, cars too: the program reads them twice as fast
const road = (o) => ({ id: o.id, link: o.link, every: 2, far: false, cars: o.link ? [] : null, L: o.L, X: o.X, Z: o.Z, S: o.S, box: o.box, r: Math.hypot(o.box[2] - o.box[0], o.box[3] - o.box[1]) / 2, stops: o.stops, slow: o.slow, spans: o.spans, outs: [], feeds: [], cuts: [], clean: null, nout: 0, nin: 0, ncut: 0, next: null, prev: o.prev, from: o.from, to: o.to, sa: o.sa, toS: o.toS, turn: o.turn, A: null, v: o.v, p: o.p, conf: null, over: o.over, gate: null, sig: o.sig, low: false, clear: .5, claim: -9.5, ask: -9.5, askH: 2.5, hold: -1e9, asked: -9.5,
  wall: 0, wallV: 0, deck: o.link ? false : null, off: null, kind: o.kind, row: o.row, bus: o.bus, dead: o.dead, begin: o.begin, due: .5, by: null, n0: 0, of: o.of, a: o.a, fresh: false, fed: false, owed: 0, net: true });
export async function readNet(buf, rest) {      // (rest: pace.js, a pause for the page when its share of the picture is used up)
  const d = new DataView(buf), hn = d.getUint32(4, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, hn))); let o = 8 + hn;
  const [LA, ST, CF, SP, SL, LK, PX, PZ] = head.n.map((n, i) => { const a = new Int32Array(n), b = new Uint8Array(buf, o, n * 4), c = [9, 4, 3, 3, 3, 10, 1, 1][i], m = n / c; o += n * 4; for (let k = 0; k < n; k++) { const u = b[k] | b[k + n] << 8 | b[k + 2 * n] << 16 | b[k + 3 * n] << 24; a[(k % m) * c + (k / m | 0)] = (u >>> 1) ^ -(u & 1); } return a; }), lanes = [], first = [], conf = [], later = [];
  let p = 0, st = 0, cf = 0, sp = 0, sl = 0;
  const line = (n, L) => { const X = new Float64Array(n), Z = new Float64Array(n), S = new Float64Array(n); let x = 0, z = 0; for (let k = 0; k < n; k++, p++) { x += PX[p]; z += PZ[p]; X[k] = x / 100; Z[k] = z / 100; if (k) S[k] = S[k - 1] + Math.hypot(X[k] - X[k - 1], Z[k] - Z[k - 1]); } if (L) { const f = L / (S[n - 1] || 1); for (let k = 0; k < n; k++) S[k] *= f; } return [X, Z, S]; };
  const boxOf = (X, Z) => { const b = [1e9, 1e9, -1e9, -1e9]; for (let k = 0; k < X.length; k++) { b[0] = Math.min(b[0], X[k]); b[1] = Math.min(b[1], Z[k]); b[2] = Math.max(b[2], X[k]); b[3] = Math.max(b[3], Z[k]); } return b; };
  const some = (n) => { const l = [[], []]; for (let k = 0; k < n; k++, cf += 3) { const e = CF[cf + 2] / 100, c = [CF[cf], CF[cf + 1] / 100, Math.abs(e)]; l[e < 0 ? 1 : 0].push(c); } later.push(l[0], l[1]); return l; };      // [the lanes he gives way to, the lanes he only crosses]
  // the places on a lane where something happens: no piece is cut near one
  const marks = Array.from({ length: LA.length / 9 }, () => []); for (let k = 0; k < LK.length; k += 10) { marks[LK[k]].push(LK[k + 1] / 100); marks[LK[k + 2]].push(LK[k + 3] / 100); }
  for (let i = 0; i < LA.length; i += 9) {
    { const w = rest?.(); if (w) await w; }
    const [mph, kind, row, bus, n, ns, nh, nl, cm] = LA.subarray(i, i + 9), L = cm / 100, [X, Z, S] = line(n, L), stops = [], spans = [], slow = [], M = marks[i / 9];
    for (let k = 0; k < ns; k++, st += 4) { stops.push([ST[st] / 100, ST[st + 1], rnd(ST[st + 2] * 7 + 3) * LIGHT, ...some(ST[st + 3])]); M.push(ST[st] / 100, ST[st] / 100 + 24); }
    for (let k = 0; k < nh; k++, sp += 3) spans.push([SP[sp] / 100, SP[sp + 1] / 100, SP[sp + 2]]); for (let k = 0; k < nl; k++, sl += 3) slow.push([SL[sl] / 100, SL[sl + 1] / 100, SL[sl + 2] / 100]);
    const N = Math.max(1, Math.round(L / 700)), cuts = [0]; for (let c = 1; c < N; c++) { let best = L * c / N, free = -1; for (let e = -200; e <= 200; e += 20) { const s = L * c / N + e; if (s < cuts[c - 1] + 60 || s > L - 60) continue; let r = 90 - Math.abs(e) * .05; for (const m of M) r = Math.min(r, Math.abs(m - s)); if (r > free) { free = r; best = s; } } cuts.push(best); } cuts.push(L);
    const v = mph * .447 * (kind === 0 ? .96 : .9), at = (s, k) => { const u = (s - S[k]) / Math.max(.01, S[k + 1] - S[k]); return [X[k] + (X[k + 1] - X[k]) * u, Z[k] + (Z[k + 1] - Z[k]) * u]; }; let from = 0, last = null; first.push(lanes.length);
    for (let c = 0; c < N; c++) {
      const a = cuts[c], b = cuts[c + 1], P = [[...at(a, from), 0]]; let k = from + 1; for (; k < n - 1 && S[k] < b - .02; k++) if (S[k] > a + .02) P.push([X[k], Z[k], S[k] - a]); from = Math.max(0, k - 1); P.push([...at(b, from), b - a]);
      const lx = Float32Array.from(P, (q) => q[0]), lz = Float32Array.from(P, (q) => q[1]), cut = (l) => l.filter((t) => t[1] > a && t[0] < b).map((t) => [t[0] - a, t[1] - a, t[2]]);
      const lane = road({ id: lanes.length, of: i / 9, a, v, kind, row, bus: (bus & 1) === 1, dead: (bus & 2) > 0, begin: c ? 0 : bus >> 2, link: false, every: 2, due: 0, wall: 0, wallV: 0, fresh: false, fed: false, owed: 0, X: lx, Z: lz, S: Float32Array.from(P, (q) => q[2]), L: b - a, box: boxOf(lx, lz), next: null, prev: last, cars: null, deck: null, far: false, off: null, spans: cut(spans), slow: cut(slow),
        stops: stops.filter((t) => t[0] >= a && t[0] < b).map((t) => [t[0] - a, t[1], t[2], t[3], t[4], Math.min(40, Math.max(7, ...t[3].map((e) => e[2] + 2.5), ...t[4].map((e) => e[2] + 2.5)))]), outs: [], feeds: [], cuts: [], nout: 0, nin: 0, ncut: 0, asked: -9, n0: 0, net: true, from: null, to: null, sa: 0, toS: 0, turn: -1, p: 0, over: null, sig: false });
      if (last) last.next = lane; last = lane; lanes.push(lane);
    }
  }
  const piece = (i, s) => { let k = first[i]; while (lanes[k].next && s >= lanes[k].next.a) k = lanes[k].next.id; return lanes[k]; }, links = [];
  for (let k = 0; k < LK.length; k += 10) {
    if (k % 80 === 0) { const w = rest?.(); if (w) await w; }
    const [a, sa, b, sb, kind, v, pr, n, nc, sig] = LK.subarray(k, k + 10), [X, Z, S] = line(n), from = piece(a, sa / 100), to = piece(b, sb / 100);
    const o = road({ id: links.length, link: true, every: 2, wall: 0, wallV: 0, next: null, from, to, sa: sa / 100 - from.a, toS: sb / 100 - to.a, turn: kind, v: v / 100, p: pr / 100, X: Float32Array.from(X), Z: Float32Array.from(Z), S: Float32Array.from(S), L: S[n - 1], box: boxOf(X, Z), cars: [], conf: null, over: some(nc), sig: sig === 1, spans: [], slow: [], stops: [], outs: [], feeds: [], cuts: [], deck: false, off: null, kind: from.kind, bus: false, gate: null, ask: -9, claim: -9, asked: -9, nout: 0, nin: 0, ncut: 0, net: true, far: false, prev: null, row: 0, dead: false, begin: 0, of: -1, a: 0 });
    o.conf = o.over[0]; o.over = o.over[0].concat(o.over[1]); o.low = from.spans.some((h) => h[2] === 2 && o.sa > h[0] && o.sa < h[1]); if (kind < 2) for (const t of from.stops) if (t[0] <= o.sa + 1 && t[0] > o.sa - 32) o.gate = t; if (kind < 2) for (const t of to.stops) if (t[0] <= o.toS + 1 && t[0] > o.toS - o.L - 14) o.hold = t[0];
    { const h = Math.hypot(X[1] - X[0], Z[1] - Z[0]) || 1, nx = -(Z[1] - Z[0]) / h, nz = (X[1] - X[0]) / h; let c = 0; while (c < n - 1 && Math.abs((X[c] - X[0]) * nx + (Z[c] - Z[0]) * nz) < 2.15) c++; o.clear = kind === 4 ? 1e3 : S[c]; }      // so far his tail is still in the old lane
    links.push(o); from.outs.push(o); to.feeds.push(o);
  }
  for (const l of later) for (const c of l) { if (c[0] >= 1e5) { c[0] = links[c[0] - 1e5]; continue; } const q = piece(c[0], c[1]); c[1] -= q.a; c[0] = q; } for (const o of links) for (const [q, s, e] of o.over) if (!q.link) q.cuts.push([o, s, Math.max(0, e - (o.gate ? o.sa - o.gate[0] : 0))]);
  for (const l of lanes) { l.outs.sort((a, b) => a.sa - b.sa); l.clean = l.cuts.filter((c) => c[0].turn < 2).map((c) => c[1]).sort((a, b) => b - a); } lanes.links = links; lanes.net = true; return lanes;
}

// the heading of each piece, worked out once
export const angles = (g) => { const A = g.A = new Float32Array(g.X.length); for (let k = 0; k < A.length - 1; k++) A[k] = Math.atan2(g.Z[k + 1] - g.Z[k], g.X[k + 1] - g.X[k]); return A; };

export function makeNet(green) {
  const busy = [], state = { pool: 0, turned: 0, home: 0 };
  const phase = (t, st) => { const p = (t + st[2]) % LIGHT, x = st[1] === 1 ? p - 47 : p, long = st[1] === 1 ? 40 : 42; return x >= 0 && x < long ? 0 : (x < 0 ? x + LIGHT : x) - long; };      // 0 = green, else seconds since it ended
  function plan(l, q) {      // where will he go at the next crossing
    q.out = null; q.nx = 1e9; const O = l.outs; let i = 0; while (i < O.length && O[i].sa < q.s + 2) i++; if (i === O.length) return;
    let j = i, best = null, r = (q.h * 977.13 + O[i].sa * .6180339887 + O[i].id * .37) % 1; const end = O[i].sa + 14; while (j < O.length && O[j].sa < end) j++; q.nx = O[j - 1].sa + .4;
    const must = !l.next && j === O.length && (l.kind === 2 || l.L < O[j - 1].sa + 30);
    for (let k = i; k < j; k++) { const o = O[k]; if (!o.to.cars || (q.bus && !o.to.bus && !must)) continue; if (l.far && o.p < 1 && !must) continue; if (!best || o.p > best.p) best = o; if (r >= 0) { if (r < o.p) { q.out = o; return; } r -= o.p; } }
    if (must) q.out = best;
  }
  // he waited long at a green light: he goes straight on, or takes another turn when his lane has to turn
  function detour(l, q) { const o = q.out, m = q.nx - .4, must = !l.next && l.L < m + 30 && (l.kind === 2 || l.L < m + 12); if (!must) { q.out = null; return; } for (const f of l.outs) if (f !== o && f.to.cars && f.sa > q.s + 1 && f.sa < m + 1 && f.turn < 2 && (!q.bus || f.to.bus)) { q.out = f; if (q.h * 31 % 1 < .5) return; } }
  // where he is now: his state holds for the moment q.t, since then he goes on with q.a
  const put = (q, t) => { const d = t - q.t; if (q.t < 0) { q.t = t; return; } if (d <= 0) return; const v = q.v, a = q.a; if (v + a * d < 0) { q.s -= v * v / (2 * a); q.v = 0; } else { q.s += (v + a * d * .5) * d; q.v = v + a * d; } q.t = t; };
  const now = (r, t) => { const d = t - r.t; return d > 0 && r.t > 0 ? r.s + r.v * d : r.s; };
  const open = (l, s, front, back, me, t) => {
    const c = l.cars; for (let k = 0; k < c.length; k++) { const r = c[k], d = now(r, t) - s; if (d < -80) break; if (d < front + r.hl && d > -(back + r.hl + r.v * 1.7)) return false; }
    if (l.nin || l.asked > t - 3) for (const f of l.feeds) if (f !== me) { if (t - f.claim < 2.5 && Math.abs(f.toS - s) < 14) return false; for (const r of f.cars) { const d = f.toS - f.L + now(r, t) - s; if (d < front + r.hl && d > -(back + r.hl + Math.max(r.v, 3) * me.L * .2)) return false; } } return true; };
  const held = (l, r, s, t) => { const n = r.s + r.hl; for (const st of l.stops) { if (st[0] < n - 1) continue; if (st[0] > s || r.go === st) return false; return true; } return false; };      // he stands behind his own line and may not go yet: nobody waits for him
  const free = (conf, room, t, sit = 0) => { const less = 1 - .55 * Math.min(1, sit / 7); for (let i = 0; i < conf.length; i++) { const l = conf[i][0], s = conf[i][1], c = l.cars; if (!c) continue; if (l.link && t - l.claim < 2.5) return false; if (!c.length) continue; const T = (1.3 + (conf[i][2] + room) / 5) * less;      // the longer he waits, the smaller the gap that he takes: the one who comes can still brake
    for (let k = 0; k < c.length; k++) { const r = c[k], d = s - now(r, t); if (d < -room - r.hl) continue; if (d > 90) break; if (r.v < 1 && d > 1.4 + r.hl && (r.wait || (d > 3 + r.hl && ((r.out && r.out.sa < s - 2 && d > 6 + r.hl) || held(l, r, s, t))))) continue; if (d < 6 + r.hl + Math.max(r.v, 3) * T) return false; } } return true; };
  const gone = (over, t) => { for (let i = 0; i < over.length; i++) { const l = over[i][0], s = over[i][1], c = l.cars; if (c) for (let k = 0; k < c.length; k++) { const r = c[k], d = s - now(r, t); if (d > 20) break; if (d > -r.hl - 2 && d < r.hl + 1 + r.v * 1.5 && !(l.link && r.s > l.L - 2)) return false; } } return true; };
  // one lane or one curve: first everybody is moved to now, then each driver decides for the next h seconds. The far ones look at less, and less often (l.every)
  function drive(l, t, h) {
    const c = l.cars, n = c.length; if (!n) return; const link = l.link === true, stops = l.stops, slow = l.slow, lite = l.far, to = link ? l.to : l.next, T = to ? to.cars : null, zip = link && l.turn > 1; for (let i = 0; i < n; i++) put(c[i], t);
    let ahead = null, e = stops.length, front = null, frontS = 0;
    if (T && T.length) { if (link) { for (let k = T.length, at = l.toS - l.L + c[0].s + .01; k--;) if (now(T[k], t) > at) { if (now(T[k], t) + T[k].hl < l.hold + .6) continue; front = T[k]; frontS = now(front, t) - l.toS + l.L; break; } } else { front = T[T.length - 1]; frontS = now(front, t) + l.L; } }
    const W = l.wall ? l.wall : l.next?.wall ? l.next.wall + l.L : 0;
    for (let i = 0; i < c.length; i++) {
      const q = c[i]; if (q.s > q.nx && !q.out) plan(l, q); const half = q.hl, nose = q.s + half, v0 = q.v, o = q.out; let gap = 1e4, lv = 0, near = -7, want = q.want;
      if (ahead) { gap = ahead.s - ahead.hl - nose; lv = ahead.v; } else if (front) { gap = frontS - front.hl - nose; lv = front.v; }
      if (zip && T) { const at = l.toS - l.L; for (let k = T.length; k--;) { const g = now(T[k], t) - at; if (g > q.s + .01) { if (g - T[k].hl - nose < gap) { gap = g - T[k].hl - nose; lv = T[k].v; } break; } } }      // beside each other: like a zip
      if (l.nout) for (const f of l.outs) { const m = f.cars.length; if (!m || f.sa < q.s) continue; const r = f.cars[m - 1], b = now(r, t) - r.hl; if (b < f.clear || f === o) { const g = f.sa + b - nose; if (g < gap) { gap = g; lv = r.v; } } }      // he who turns off still stands in the way with his tail
      if (l.nin) for (const f of l.feeds) for (const r of f.cars) { const b = f.toS - f.L + now(r, t); if (b > q.s) { const g = b - r.hl - nose; if (g < gap) { gap = g; lv = r.v; } } }      // he who turns in
      if (!lite) {
        if (t - l.asked < .5) for (const f of l.feeds) if (t - f.ask < .5) { const g = f.toS - f.L - f.askH - 2.2 - nose; if (g > v0 * v0 / 5 && g < gap) { gap = g; lv = Math.min(v0, 2); } }      // one waits where his lane ends: he who still can lets him in
        if (link && to.nin > n) for (const f of to.feeds) if (f !== l) for (const r of f.cars) { const b = f.toS - f.L - l.toS + l.L + now(r, t); if (b > q.s) { const g = b - r.hl - nose; if (g < gap && g > -2) { gap = g; lv = r.v; } } }
        if (l.ncut) for (const [f, s, on] of l.cuts) if (f.cars.length && s - 2 > nose && s - nose < 60) for (const r of f.cars) if (now(r, t) - r.hl < on + 1.6) { const g = s - 1.4 - nose; if (g < gap) { gap = g; lv = 0; } break; }      // somebody turns across
        for (let k = 0; k < slow.length; k++) { const b = slow[k]; if (b[1] < q.s) continue; const d = b[0] - q.s; if (d > 90) break; const v = d > 0 ? Math.sqrt(b[2] * b[2] + 3 * d) : b[2]; if (v < want) want = v; }
      }
      if (W > 0 && W > q.s && W - q.s - 5 < gap) { gap = W - q.s - 5; lv = l.wall ? l.wallV : l.next.wallV; near = -13; }
      if (o) { const d = o.sa - q.s; if (d < 90) { const v = d > 0 ? Math.sqrt(o.v * o.v + 3 * d) : o.v; if (v < want) want = v; } } else if (link && l.v < want) want = l.v;
      // the stop line
      let halt = 1e4; while (e > 0 && stops[e - 1][0] > nose - 1) e--;
      for (let k = e; k < stops.length && k < e + 2; k++) { const st = stops[k], g = st[0] - q.gap - nose; if (g > 95) break; if (q.go === st) continue;
        const need = v0 * v0 / (2 * Math.max(g, .1)), out = o && o.gate === st ? o : null; let ok = true;
        if (st[1] === 3) { const b = st[2](t); if (b > 0) ok = b < 4 && need > 2.6; }      // a train is coming (train-way.js)
        if (out && out.shut && out.shut(t) > 0) ok = false;
        if (st[1] < 2) { const r = phase(t, st); if (r > 0) ok = out && out.turn === 1 && r < (q.sit > 3 ? AMBER + .8 : 2.2) && g < 1.5 ? true : r < AMBER && need > 3.1; }
        if (ok && !lite && g < 14 + v0 * 1.6) { const conf = out ? out.conf : st[3];
          if (st[1] < 2 && g < 5 + v0 * 1.6 && st[4].length && !gone(st[4], t)) ok = false;      // green, but the other street is not out of the crossing yet
          if (ok && !out && lv < 3.5 && gap < 1e3) { const room = nose + gap - st[0]; if (room > 0 && room < st[5] + half * 2 + 1) ok = false; }      // no room behind the crossing: he does not block it
          if (ok && (conf.length || out)) ok = free(conf, 5, t, out ? q.sit : 0) && (!out || open(out.to, out.toS - 1, half + 2, half + 1, out, t)); }
        if (!ok) { halt = Math.max(g, .02); if (out && v0 < .3 && (st[1] === 2 || phase(t, st) <= 0)) q.sit += h; break; } if (g < v0 * v0 / 7 + .5 + v0 * h) { q.go = st; q.sit = 0; if (out) out.claim = t; } }
      if (q.sit > 14 && o) { q.sit = 0; detour(l, q); }
      if (o && halt > 1e3) { const d = o.sa - q.s; if (!o.to.cars) q.out = null; else if (!o.gate && o.turn !== 4 && d < 8 + v0 * 1.6 && !(!(o.shut && o.shut(t) > 0) && (lite || free(o.conf, 5, t, q.sit)) && open(o.to, o.toS - o.L + Math.max(0, -d), half + 1.5 + v0 * v0 / 5, half + 1.5, o, t))) { if (o.turn === 3) q.out = null; else { o.ask = o.to.asked = t; o.askH = half; if (v0 < .3 && o.turn < 2) q.sit += h; halt = Math.max(.02, d - half * .2); } } }
      let clear = false; if (!lite && !link && l.clean.length && lv < 3.5 && gap < 40) { let end = nose + gap - q.gap; for (const s of l.clean) { if (s > end + 3) continue; if (s < nose + 1.6) break; if (end - s - 1.8 < half * 2) end = s - 1.8; else break; } const g = end - nose; if (g < gap - q.gap - .1 && g > v0 * v0 / 7 && g < halt) { halt = Math.max(g, .02); clear = true; } }      // he does not stand where others turn across
      let acc = (v0 > want ? Math.max(-2.6, 1.7 * (1 - (v0 / want) ** 4)) : 1.7 * (1 - (v0 / want) ** 4));
      if (gap < 90) { const w = (q.gap + 1.1 + Math.max(0, v0 * q.T + v0 * (v0 - lv) / 3.9)) / Math.max(gap, .3), hard = Math.max(3, 1.3 * Math.max(0, v0 * v0 - lv * lv) / (2 * Math.max(gap - 1, .3))); acc -= Math.min(hard + 1.7, 1.7 * w * w); }
      if (halt < 1e3) { const need = v0 * v0 / (2 * Math.max(halt, .1)); if (need > 1.5 || halt < 1 + v0 * .4) acc = Math.min(acc, -need * 1.06); else if (halt < 5 + v0 * v0 / 2.2) acc = Math.min(acc, 0); }
      if (v0 < .12) { if (acc <= .15 || halt < .3) { q.late = 0; acc = Math.min(acc, 0); q.v = 0; } else if ((q.late += h) < q.react) acc = 0; }      // he looks up, then he drives
      if (acc < near) acc = near; q.slows = acc < -.7 || v0 < .3; q.wait = v0 < .3 && (gap < 5 || clear);
      const room = Math.min(gap - .5 + (acc < 0 ? 0 : lv * h * .5), halt), v = q.v; if ((v + acc * h * .5) * h > room && (v + acc * h > 0 || v * v > -2 * acc * room)) { if (v < .4) { q.v = 0; acc = 0; } else acc = Math.min(acc, -v * v / (2 * Math.max(room, .06))); }      // never into the one ahead, never over the line
      q.a = acc; ahead = q;
    }
    // into the curve, off the end
    if (!link) for (let i = 0; i < c.length; i++) { const q = c[i], f = q.out; if (!f || q.s < f.sa) continue; c.splice(i--, 1); q.s -= f.sa; q.at = 0; q.out = null; q.nx = 1e9; q.go = null; f.cars.push(q); l.nout++; f.to.nin++; for (const k of f.over) k[0].ncut++; if (f.cars.length === 1) busy.push(f); f.far = l.far; f.every = l.every; state.turned++; }
    while (c.length && c[0].s > l.L) { const q = c.shift(); if (link) { q.s += l.toS - l.L; l.from.nout--; l.to.nin--; for (const k of l.over) k[0].ncut--; } else { if (!T) { state.pool++; continue; } q.s -= l.L; }
      if (!T) { state.pool++; continue; } q.at = 0; q.nx = -1; q.out = null; q.go = null; let k = T.length; while (k > 0 && now(T[k - 1], t) < q.s) k--; T.splice(k, 0, q); }
  }
  function home(l, t, h) { const c = l.cars; for (let i = c.length; i--;) { const q = c[i]; if (q.v > .5) { q.stood = 0; continue; } if ((q.stood += h) > 70 && t - q.seen > 3 && !(q.out && q.out.cars.length)) { c.splice(i, 1); state.home++; state.pool++; } } }      // (only from lanes: a curve's cars are counted)
  const turn = (l, beat) => (beat + (l.link ? l.from.id : l.id)) % l.every === 0;
  function links(t, h, beat) { for (let k = busy.length; k--;) { const o = busy[k]; if (beat < 0) drive(o, t, h); else if (turn(o, beat)) drive(o, t, h * o.every); if (!o.cars.length) { o.wall = 0; busy.splice(k, 1); } } }
  function sleep() { for (let k = busy.length; k--;) { const o = busy[k]; if (o.from.cars && o.to.cars) { o.far = o.from.far; o.every = o.from.every; continue; } if (o.cars.length) { const n = o.cars.length; o.from.nout -= n; o.to.nin -= n; for (const c of o.over) c[0].ncut -= n; o.cars.length = 0; } o.wall = 0; busy.splice(k, 1); } }
  // a car gets its driver: how close he follows, how fast he looks up, how near to the line he stops
  function dress(q) { const r = q.h * 7919 % 1, k = q.h * 104729 % 1, bus = q.bus === true; return { s: q.s + 1e-7, v: q.v + 1e-7, a: 1e-7, t: -.5, hl: bus ? BUS : halfOf(q), want: q.want + 1e-7, T: .95 + .6 * r, gap: .5 + .9 * (1 - r), react: .3 + .75 * k, late: 1e-7, sit: 1e-7, seen: -9.5, stood: 1e-7, nx: -.5, h: q.h, at: 0, out: null, go: null, bus, slows: false, wait: false }; }
  return { drive, links, home, sleep, dress, turn, busy, state, green, phase };
}
