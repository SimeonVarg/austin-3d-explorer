// The people make room for the visitor's car (?drive=1, drive-run.js). The car does not run into anybody and the lens does not go through anybody: whoever stands or walks where the two will be
// in the next second and a half steps aside, to the side he is already on, and goes back when they have passed. Where there is no room beside him (a wall), or it is too late, he is not drawn until the car is gone.
// Two kinds: the walkers (sidewalk-activity.js, one matrix each, set anew in every picture) and those who stand or sit (campus.js, 62 m of them in one mesh). Neither file knows of this one: what
// they have placed is moved here, just after they placed it, and only within 40 m of the car.
export const ROOM = { SIDE: 1.62, LENS: 1.2, SEC: 1.5, FAR: 40, FAST: 6.5, BACK: 1.4, GONE: -60 };
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// car: x z a (heading) u (speed) r (turning) of the car now; lens: x z of the camera that is shown; wall(x, z): is somebody inside a house there. Plain numbers, so that a test can run it alone (tools/r3/people-alone.mjs)
export function makeRoom(wall, F = ROOM) {
  const K = { x: 0, z: 0, cs: 1, sn: 0, v: 0, k: 0, reach: 0, lx: 0, lz: 0, ex: 0, ez: 0, el: 0, on: false }, rec = new Map(), stats = { aside: 0, gone: 0 };
  function car(c, lens, on) {
    K.on = on; if (!on) return; const way = c.u < -.3 ? -1 : 1; K.x = c.x; K.z = c.z; K.cs = Math.cos(c.a) * way; K.sn = Math.sin(c.a) * way; K.v = Math.abs(c.u); K.k = K.v > 1.5 ? clamp(c.r / K.v * way, -.16, .16) : 0; K.reach = 2.9 + K.v * F.SEC;
    K.lx = lens.x; K.lz = lens.z; const ex = lens.x - c.x, ez = lens.z - c.z; K.el = Math.hypot(ex, ez); if (K.el > 40) { K.el = 0; return; } K.ex = K.el > .1 ? ex / K.el : 0; K.ez = K.el > .1 ? ez / K.el : 0;
  }
  // How far is (x, z) from being out of the way? need = metres sideways, (nx, nz) = the way out, time = seconds until the car is there. more: a little wider (for the way back)
  const O = { need: 0, nx: 0, nz: 0, time: 9 };
  function way(x, z, more) {
    O.need = 0; O.time = 9; const dx = x - K.x, dz = z - K.z, f = dx * K.cs + dz * K.sn, s = dz * K.cs - dx * K.sn, back = -2.9 - more * 3;
    if (f > back && f < K.reach + more * 4) { const bend = f > 2.3 ? .5 * K.k * f * f : 0, d = s - bend, w = F.SIDE + more, n = w - Math.abs(d); if (n > 0) { const g = d < 0 ? -1 : 1, t = f > 2.3 ? 2 * Math.atan(K.k * f * .5) : 0, c = Math.cos(t), q = Math.sin(t), hx = K.cs * c - K.sn * q, hz = K.sn * c + K.cs * q; O.need = n; O.nx = -hz * g; O.nz = hx * g; O.time = Math.max(0, f - 2.6) / Math.max(1, K.v); } }
    // the line from the car to the lens, and a little behind it
    if (K.el > 1) { const f2 = dx * K.ex + dz * K.ez, s2 = dz * K.ex - dx * K.ez, w = F.LENS + more, n = w - Math.abs(s2); if (f2 > 0 && f2 < K.el + 1 + more * 3 && n > O.need) { const g = s2 < 0 ? -1 : 1; O.need = n; O.nx = -K.ez * g; O.nz = K.ex * g; O.time = 0; } }
    return O.need > 0;
  }
  // somebody whose own place is (x, z), dt seconds later. null = nobody has to be moved; else where he is now: R.x, R.z (against his own place), R.y (up; GONE = not drawn)
  function step(key, x, z, dt, sits) {
    let R = rec.get(key); if (R === undefined) { if (!K.on || Math.abs(x - K.x) > F.FAR || Math.abs(z - K.z) > F.FAR || !way(x, z, 0)) return null; rec.set(key, R = { x: 0, z: 0, y: 0, side: 0, sx: 0, sz: 0, went: 0, gone: false, sits: !!sits }); }
    const near = K.on && Math.hypot(x - K.x, z - K.z) < F.FAR; let run = 0, tx = 0, tz = 0;
    if (R.gone) { if (!near || Math.hypot(x - K.x, z - K.z) > 13 && !way(x, z, .4)) { rec.delete(key); return null; } R.y = F.GONE; return R; }
    if (near && way(x + R.x, z + R.z, 0)) {
      // who sits stays; if the car really comes that near he is not drawn
      if (R.sits) { if (O.need > F.SIDE - 1.15) { R.gone = true; R.y = F.GONE; stats.gone++; } return R; }
      let nx = O.nx, nz = O.nz, need = O.need + .06; const px = x + R.x, pz = z + R.z; if (R.side !== 0 && nx * R.sx + nz * R.sz < -.2) { nx = -nx; nz = -nz; need = 2 * F.SIDE - O.need + .06; }      // (he has begun to go to the other side: he does not turn round)
      if (wall(px + nx * need, pz + nz * need)) { const far = 2 * F.SIDE - need + .12; if (R.side !== 0 || wall(px - nx * far, pz - nz * far)) { R.gone = true; R.y = F.GONE; stats.gone++; return R; } nx = -nx; nz = -nz; need = far; }
      if (R.side === 0) stats.aside++; R.side = 1; R.sx = nx; R.sz = nz; run = Math.min(need, clamp(need / Math.max(.12, O.time * .6), 2.2, F.FAST) * dt); tx = nx; tz = nz;
      const d = Math.hypot(x + R.x + tx * run - K.x, z + R.z + tz * run - K.z), f = (px + tx * run - K.x) * K.cs + (pz + tz * run - K.z) * K.sn, s = (pz + tz * run - K.z) * K.cs - (px + tx * run - K.x) * K.sn;
      if (Math.abs(f) < 2.65 && Math.abs(s) < 1.2 || Math.hypot(px + tx * run - K.lx, pz + tz * run - K.lz) < .75 || d < .9) { R.gone = true; R.y = F.GONE; stats.gone++; return R; }
    } else if (!near || !way(x, z, .35)) { const l = Math.hypot(R.x, R.z); if (l < .02) { rec.delete(key); return null; } run = Math.min(l, F.BACK * dt); tx = -R.x / l; tz = -R.z / l; if (near && way(x + R.x + tx * run, z + R.z + tz * run, .05)) run = 0; }
    R.x += tx * run; R.z += tz * run; R.went += run; const quick = run / Math.max(dt, 1e-3) > 1.8; R.y = quick ? .075 * Math.abs(Math.sin(R.went * 3.6)) : R.y * Math.exp(-dt / .06); return R;
  }
  return { car, step, stats, rec, clear: () => rec.clear() };
}

export function makePeople({ campus, world, redraw }) {
  const room = makeRoom((x, z) => world.inside(x, z)), at = { x: 1e9, z: 1e9 }; let on = false, walk = null, walkWas = null, stand = null, standWas = null, t1 = 0, t2 = 0, state = null; const low = new Map();
  const seat = (id) => { let v = low.get(id); if (v === undefined) { const L = campus()?.low?.()?.[id]?.v; if (!L) return false; let top = 0; for (let i = 1; i < L.length; i += 5) top = Math.max(top, L[i]); low.set(id, v = top * .0001 < 1.45); } return v; };
  // the walkers: poseMix.w is each one's own number
  function walkers(root) {
    const now = performance.now(), dt = clamp((now - t1) / 1000, 0, .12); t1 = now; let soles = null, moved = null;
    for (const m of root.children) { if (m.name === 'Foot contact') { soles = m; continue; } const e = m.instanceMatrix.array, P = m.geometry.attributes.poseMix; for (let k = 0; k < m.count; k++) { const o = k * 16, x = e[o + 12], z = e[o + 14], R = room.step(P.getW(k), x, z, dt, false); if (R === null) continue; e[o + 12] = x + R.x; e[o + 13] += R.y; e[o + 14] = z + R.z; (moved ||= []).push(x, z, R); } }
    if (moved && soles) { const e = soles.instanceMatrix.array; for (let k = 0; k < soles.count; k++) { const o = k * 16; for (let i = 0; i < moved.length; i += 3) if (Math.abs(e[o + 12] - moved[i]) < .75 && Math.abs(e[o + 14] - moved[i + 1]) < .75) { const R = moved[i + 2]; e[o + 12] += R.x; e[o + 14] += R.z; if (R.y < -1) e[o + 13] = R.y; break; } } }
  }
  // those who stand: their corners are moved in the mesh of their 62 m
  const shift = (g, a, b, x, y, z) => { const p = g.attributes.position, A = p.array; for (let i = a * 3; i < b * 3; i += 3) { A[i] += x; A[i + 1] += y; A[i + 2] += z; } p.addUpdateRange(a * 3, (b - a) * 3); p.needsUpdate = true; };
  function standing(cells) {
    const now = performance.now(), dt = clamp((now - t2) / 1000, 0, .4); t2 = now; let any = false; const c = state.car;
    for (const cell of cells.values()) {
      const m = cell.mesh; if (!m || !cell.ends || Math.abs(cell.x - c.x) > 75 || Math.abs(cell.z - c.z) > 75) continue; const done = m.userData.aside ||= new Map();
      for (let i = 0; i < cell.rows.length; i++) { const row = cell.rows[i], was = done.get(i), R = room.step(row, row[0], row[1], dt, seat(row[3])); if (R === null && was === undefined) continue; const x = R ? R.x : 0, y = R ? R.y : 0, z = R ? R.z : 0, w = was || [0, 0, 0], dx = x - w[0], dy = y - w[1], dz = z - w[2]; if (Math.abs(dx) + Math.abs(dy) + Math.abs(dz) < 2e-3) { if (R === null) done.delete(i); continue; }
        const s = m.children[0];
        shift(m.geometry, i ? cell.ends[i - 1] : 0, cell.ends[i], dx, dy, dz); if (s && cell.soles) shift(s.geometry, i ? cell.soles[i - 1] : 0, cell.soles[i], dx, y < -1 ? dy : w[1] < -1 ? -w[1] : 0, dz); any = true; if (R === null) done.delete(i); else done.set(i, [x, y, z]); }
    }
    if (any) redraw();
  }
  function tie() {
    const C = campus?.(); if (!C) return; if (standWas === null && C.cells) { stand = C; standWas = C.update; C.update = (...a) => { const r = standWas.apply(C, a); standing(C.cells); return r; }; }
    const W = C.walkers?.(); if (W && walkWas === null) { walk = W; walkWas = W.update; W.update = (...a) => { const r = walkWas.apply(W, a); if (r && a[1] !== false) walkers(W.root); return r; }; }
  }
  function untie() { if (stand) stand.update = standWas; if (walk) walk.update = walkWas; stand = walk = standWas = walkWas = null; }
  return { room, stats: room.stats,
    // in every picture while somebody drives
    step(c, lens) { state = { car: c }; on = true; at.x = lens.x; at.z = lens.z; room.car(c, at, true); tie(); },
    // he got out: they go back to their places, and then nothing is left of this
    stop() { if (!on) return; on = false; const end = () => { if (on) return; if (room.rec.size === 0 || performance.now() - t0 > 6000) { room.clear(); if (stand) standing(stand.cells); untie(); } else { redraw(); setTimeout(end, 200); } }, t0 = performance.now(); room.car(state.car, at, false); end(); } };
}
