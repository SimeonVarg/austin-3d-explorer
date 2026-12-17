// A hipped roof over ANY simple outline, the way a roofer frames one: every wall's roof slope rises at the same pitch, and where two
// slopes meet they make a hip (over an outside corner) or a valley (over an inside corner). That is the outline's straight skeleton:
// the walls' lines move inward at one speed, and the roof's height over a point is the time the moving outline reached it.
//
// It is simulated, not solved: the moving outline's corners travel in straight lines until an EDGE event (a wall's two corners meet:
// the wall's slope ends in a hip point) or a SPLIT event (an inside corner reaches the far side: the outline splits in two, as an
// L's two wings do). Between events each wall's moving line sweeps a flat strip; the strips of one wall all lie in that wall's roof
// plane, so the roof needs no face tracing and has no seams. Outlines here are small (houses, after the worker's simplify), so the
// O(n^2)-per-event search is cheap. Anything odd (a spike, a numerical tangle) returns null and the building keeps its flat top; the
// last guard is that the strips must cover the outline's area once (COVER_TOL), so a wrong roof is never drawn.
//
// hipRoof(ring, { start, cap }) -> { faces: [{ e, pts: [[x, z, t], ...] }], caps: [[[x, z], ...]], tEnd } | null
//   ring: [[x, z], ...] (either winding); start: the time the roof starts at (-overhang: the eaves stand out past the walls);
//   cap: stop at this time (the roof's height limit) and close what is left with flat tops (caps, at t = cap).
//   A face's t is the distance its wall line has moved in; height = eave + slope * (t - start). e = the outline's edge index.
//   skeletonDepth(ring) -> the time the last of the outline is reached (the ridge), or null.

const EPS = 1e-7, COVER_TOL = 0.02, MAX_SPEED = 1e4, DONE_M2 = 1e-3, PLANE_TOL_M = 0.02;

function signedArea(r) { let s = 0; for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; }

function simulate(ring, start, cap) {
  let P = signedArea(ring) > 0 ? ring.slice() : ring.slice().reverse();   // interior to the LEFT of each edge
  const n = P.length;
  if (n < 3) return null;
  const E = [];   // the outline's edges: a point on the line, unit direction, inward normal
  for (let i = 0; i < n; i++) {
    const a = P[i], b = P[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (L < 1e-3) return null;
    const d = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
    E.push({ q: a, d, n: [-d[1], d[0]] });
  }
  // a corner between edges a (in) and b (out) moves so it stays on both moving lines: v.n_a = 1, v.n_b = 1
  const vel = (ea, eb) => {
    const A = E[ea].n, B = E[eb].n, det = A[0] * B[1] - A[1] * B[0];
    const v = Math.abs(det) < 1e-6 ? null : [(B[1] - A[1]) / det, (A[0] - B[0]) / det];
    // (near) parallel walls: straight on, the corner moves with them; facing each other, a closed sliver that is finished
    if (!v || Math.hypot(v[0], v[1]) > MAX_SPEED) return A[0] * B[0] + A[1] * B[1] > 0 ? A.slice() : [0, 0];
    return v;
  };
  const reflexOf = (ea, eb) => E[ea].d[0] * E[eb].d[1] - E[ea].d[1] * E[eb].d[0] < -1e-9;
  const mk = (p, t0, ea, eb) => { const v = vel(ea, eb); return v && { p, t0, v, eIn: ea, eOut: eb, reflex: reflexOf(ea, eb) }; };
  const at = (V, t) => [V.p[0] + V.v[0] * (t - V.t0), V.p[1] + V.v[1] * (t - V.t0)];

  let lavs = [[]];
  for (let i = 0; i < n; i++) { const V = mk(P[i], 0, (i + n - 1) % n, i); if (!V) return null; lavs[0].push(V); }
  // piece: corner V -> the face its outgoing wall has swept since V was made: V's own path is one straight line (its start, then its
  // end when it dies); the far side (R) follows V's next corner, and moves on to the new next corner when an event changes it (turn)
  const faces = [], piece = new Map();
  const pt = (V, t) => { const p = at(V, t); return [p[0], p[1], t]; };
  const open = (V, W, t) => piece.set(V, { W, v0: pt(V, t), R: [pt(W, t)] });
  const turn = (V, W, t) => { const s = piece.get(V); if (!s) return open(V, W, t); s.R.push(pt(s.W, t), pt(W, t)); s.W = W; };
  const close = (V, t) => {
    const s = piece.get(V); if (!s) return;
    piece.delete(V);
    s.R.push(pt(s.W, t));
    const same = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-6 && Math.abs(a[2] - b[2]) < 1e-9;
    const out = [];
    for (const p of [s.v0, ...s.R, pt(V, t)]) if (!out.length || !same(p, out[out.length - 1])) out.push(p);
    while (out.length > 3 && same(out[0], out[out.length - 1])) out.pop();
    if (out.length >= 3 && Math.abs(signedArea(out)) > 1e-8) faces.push({ e: V.eOut, pts: out });
  };
  for (const L of lavs) L.forEach((V, i) => open(V, L[(i + 1) % L.length], start));

  let t = start;
  for (let iter = 0; iter < 8 * n + 20; iter++) {
    if (!lavs.length) return { faces, caps: [], tEnd: t, open: false };
    // the next event over all moving outlines
    let best = null;
    for (const L of lavs) {
      const m = L.length;
      for (let i = 0; i < m; i++) {
        const A = L[i], B = L[(i + 1) % m], d = E[A.eOut].d;
        const pa = at(A, t), pb = at(B, t), len = (pb[0] - pa[0]) * d[0] + (pb[1] - pa[1]) * d[1];
        const rate = (B.v[0] - A.v[0]) * d[0] + (B.v[1] - A.v[1]) * d[1];
        if (rate < -EPS) { const te = t + Math.max(0, len) / -rate; if (!best || te < best.t - 1e-9) best = { t: te, kind: 'edge', L, i }; }
      }
      for (let r = 0; r < m; r++) {
        const R = L[r]; if (!R.reflex) continue;
        const pr = at(R, t);
        for (let k = 0; k < m; k++) {
          const K = L[k], K1 = L[(k + 1) % m], e = E[K.eOut];
          if (K === R || K1 === R) continue;
          const f = (pr[0] - e.q[0]) * e.n[0] + (pr[1] - e.q[1]) * e.n[1] - t, den = 1 - (R.v[0] * e.n[0] + R.v[1] * e.n[1]);
          if (den < EPS || f < -1e-6) continue;
          const th = t + Math.max(0, f) / den;
          if (best && th >= best.t - 1e-9) continue;
          const H = at(R, th), a = at(K, th), b = at(K1, th);
          const len = (b[0] - a[0]) * e.d[0] + (b[1] - a[1]) * e.d[1], s = (H[0] - a[0]) * e.d[0] + (H[1] - a[1]) * e.d[1];
          if (len > -1e-6 && s > -1e-6 && s < len + 1e-6) best = { t: th, kind: 'split', L, r, k };
        }
      }
    }
    if (!best || best.t > cap) {
      // nothing left to happen, or the height limit: close every strip there and put a flat top on what is left
      const tc = best ? Math.min(cap, best.t) : Number.isFinite(cap) ? cap : t;
      const caps = [];
      for (const L of lavs) { for (const V of L) close(V, tc); const ring2 = L.map((V) => at(V, tc)); if (Math.abs(signedArea(ring2)) > 1e-4) caps.push(ring2); }
      return { faces, caps, tEnd: tc, open: !!best };
    }
    t = best.t;
    const L = best.L, m = L.length, li = lavs.indexOf(L);
    // an outline that has closed to a line (a wing's ridge, both of its walls met) is finished, whatever its corners still do
    let gone = false;
    for (let j = lavs.length - 1; j >= 0; j--) if (Math.abs(signedArea(lavs[j].map((V) => at(V, t)))) < DONE_M2) { for (const V of lavs[j]) close(V, t); lavs.splice(j, 1); gone = true; }
    if (gone) continue;
    if (best.kind === 'edge') {
      const A = L[best.i], B = L[(best.i + 1) % m], Pv = L[(best.i + m - 1) % m];
      close(A, t); close(B, t);
      const C = mk(at(A, t), t, A.eIn, B.eOut); if (!C) return null;
      const L2 = [];
      for (let j = 0; j < m; j++) { const V = L[j]; if (V === A) L2.push(C); else if (V !== B) L2.push(V); }
      if (L2.length < 3) { lavs.splice(li, 1); for (const V of L2) close(V, t); continue; }
      lavs[li] = L2;
      const ci = L2.indexOf(C);
      turn(Pv, C, t); open(C, L2[(ci + 1) % L2.length], t);
    } else {
      const R = L[best.r], Rp = L[(best.r + m - 1) % m], Rn = L[(best.r + 1) % m], K = L[best.k], K1 = L[(best.k + 1) % m];
      const H = at(R, t);
      close(R, t);
      const V1 = mk(H, t, R.eIn, K.eOut), V2 = mk(H, t, K.eOut, R.eOut);
      if (!V1 || !V2) return null;
      // L1: V1, K1 ... Rp ; L2: V2, Rn ... K
      const L1 = [V1], L2 = [V2];
      for (let j = (best.k + 1) % m; L[j] !== R; j = (j + 1) % m) L1.push(L[j]);
      for (let j = (best.r + 1) % m; ; j = (j + 1) % m) { L2.push(L[j]); if (L[j] === K) break; }
      lavs.splice(li, 1);
      for (const Ln of [L1, L2]) {
        if (Ln.length < 3) { for (const V of Ln) close(V, t); continue; }
        lavs.push(Ln);
      }
      // the strips that changed: into V1 (Rp -> V1), out of V1, into V2 (K -> V2), out of V2
      if (L1.length >= 3) { turn(Rp, V1, t); open(V1, L1[1], t); }
      if (L2.length >= 3) { turn(K, V2, t); open(V2, L2[1], t); }
    }
  }
  return null;   // too many events: a tangle
}

// the plan area of a face (its x, z), always positive
const faceArea = (pts) => Math.abs(signedArea(pts));

export function hipRoof(ring, { start = 0, cap = Infinity } = {}) {
  const P = signedArea(ring) > 0 ? ring : ring.slice().reverse();
  const S = simulate(P, start, cap);
  if (!S) return null;
  // the guard: the strips and flat tops must cover the outline (moved out to `start`) once, no more, no less
  const S0 = simulate(P, start, start);
  if (!S0 || S0.caps.length !== 1) return null;
  const want = faceArea(S0.caps[0]);
  let got = 0; for (const f of S.faces) got += faceArea(f.pts); for (const c of S.caps) got += faceArea(c);
  if (!(Math.abs(got - want) <= COVER_TOL * want)) return null;
  // ...and every strip must lie in its own wall's roof plane (t = how far in from that wall's line)
  for (const f of S.faces) {
    const a = P[f.e], b = P[(f.e + 1) % P.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / L, nz = (b[0] - a[0]) / L;
    for (const p of f.pts) if (Math.abs((p[0] - a[0]) * nx + (p[1] - a[1]) * nz - p[2]) > PLANE_TOL_M) return null;
  }
  return { faces: S.faces, caps: S.caps, tEnd: S.tEnd, ccw: P };
}

export function skeletonDepth(ring) {
  const P = signedArea(ring) > 0 ? ring : ring.slice().reverse();
  const S = simulate(P, 0, Infinity);
  return S ? S.tEnd : null;
}

// drop corners that sit within tol metres of the line through their neighbours (a traced outline's small jogs), repeatedly
export function simplifyRing(r, tol) {
  const q = r.slice();
  for (let again = true; again && q.length > 3;) {
    again = false;
    for (let i = 0; i < q.length; i++) {
      const a = q[(i + q.length - 1) % q.length], b = q[i], c = q[(i + 1) % q.length], L = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1;
      if (Math.abs((c[0] - a[0]) * (a[1] - b[1]) - (a[0] - b[0]) * (c[1] - a[1])) / L < tol) { q.splice(i, 1); again = true; break; }
    }
  }
  return q;
}
