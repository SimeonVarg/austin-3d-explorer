// The car as a thing with weight: gas, brake, steering, grip, springs, and what it bumps into. Nothing here draws or asks the page for anything, so a test can run it alone.
// Always in steps of 1/120 s: the same car at 30 and at 60 pictures a second. x east, z south; the heading a looks along (cos a, sin a), its right side is (-sin a, cos a).
export const H = 1 / 120, CAR = { BASE: 2.6, ARM: 1.4, ROUND: .95, HALF: 2.3, SIDE: .82, TOP: 20, GAS: 7.8, BRAKE: 10.5, HAND: 5, BACK: 4.4, BACK_MAX: 8, GRIP: 10.5, SLIDE: 3.8, LEAN: .0058, DIVE: .0046 };
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), AXLE = [1.3152, 1.3152, -1.2816, -1.2816], TRACK = [-.78, .78, -.78, .78], CORNER = [[2.2, -.86], [2.2, .86], [-2.2, -.86], [-2.2, .86]], ARMS = [CAR.ARM, 0, -CAR.ARM];

// others: the driving cars near by (cars-traffic.js `mine`): n of them in `at` as x, z, heading, speed; `age` = seconds since they were noted
export function makeCar(world, others) {
  const c = { x: 0, z: 0, y: 0, a: 0, u: 0, w: 0, r: 0, steer: 0, turn: 0, pitch: 0, roll: 0, slope: 0, bank: 0, lift: 0, ax: 0, brake: 0, up: false, cap: CAR.TOP, h: new Float32Array(4), wy: new Float32Array(4),
    hit: 0, hits: 0, hitAt: '', hitCar: 0, lost: 0, wet: false }; let vp = 0, vr = 0, vl = 0, yb = 0, tick = 0, scraped = false, quiet = 0;
  const NO = { edges: null, n: 0, rounds: null, m: 0, boxes: null, b: 0, things: null, t: 0 };
  c.put = (x, z, a, y = 0) => { Object.assign(c, { x, z, a, y, u: 0, w: 0, r: 0, steer: 0, pitch: 0, roll: 0, slope: 0, bank: 0, lift: 0, ax: 0, hit: 0, lost: 0, wet: false }); vp = vr = vl = 0; c.h.fill(y); for (let k = 0; k < 40; k++) level(H); yb = c.y; };

  // a push out of something: o = how far in front of the middle, d = how deep, (nx, nz) = the way out, (tx, tz) = how fast the other thing moves
  function touch(o, d, nx, nz, tx, tz, what) {
    const cs = Math.cos(c.a), sn = Math.sin(c.a), side = nz * cs - nx * sn; c.x += nx * d; c.z += nz * d; c.a += clamp(o * side * d * .32, -.03, .03);
    let vx = c.u * cs - c.w * sn, vz = c.u * sn + c.w * cs; const vn = (vx - tx) * nx + (vz - tz) * nz; if (vn >= 0) return; const v = -vn;
    vx += nx * v * 1.08; vz += nz * v * 1.08; c.u = vx * cs + vz * sn; c.w = vz * cs - vx * sn; c.r += clamp(o * side * v * .2, -1.6, 1.6);
    if (v > .8) { vp += (nx * cs + nz * sn) * v * .05; vr -= side * v * .05; if (quiet <= 0) { c.hits++; c.hit = v; c.hitAt = what; } quiet = .4; }
    scraped = true;
  }
  function solids(h) {
    const cs = Math.cos(c.a), sn = Math.sin(c.a), N = world.collect(c.x, c.z, c.y) || NO, R = CAR.ROUND, age = others ? others.age : 0; scraped = false;
    for (let q = 0; q < 3; q++) { const o = ARMS[q];
      { const E = N.edges; for (let i = 0, e = N.n * 4; i < e; i += 4) { const X = c.x + Math.cos(c.a) * o, Z = c.z + Math.sin(c.a) * o, ax = E[i], az = E[i + 1], dx = E[i + 2] - ax, dz = E[i + 3] - az, l = dx * dx + dz * dz; if (l < 1e-6) continue; const t = clamp(((X - ax) * dx + (Z - az) * dz) / l, 0, 1), ex = X - ax - dx * t, ez = Z - az - dz * t, d = ex * ex + ez * ez; if (d >= R * R || d < 1e-8) continue; const D = Math.sqrt(d); touch(o, R - D, ex / D, ez / D, 0, 0, 'house'); } }
      { const P = N.rounds, r = R - .12; for (let i = 0, e = N.m * 3; i < e; i += 3) { const ex = c.x + Math.cos(c.a) * o - P[i], ez = c.z + Math.sin(c.a) * o - P[i + 1], w = r + P[i + 2], d = ex * ex + ez * ez; if (d >= w * w || d < 1e-8) continue; const D = Math.sqrt(d); touch(o, w - D, ex / D, ez / D, 0, 0, 'post'); } }
      { const B = N.boxes; for (let i = 0, e = N.b * 5; i < e; i += 5) block(o, B[i], B[i + 1], B[i + 2], B[i + 3], B[i + 4], 0, 'parked car'); }
      { const B = N.things; if (B) for (let i = 0, e = N.t * 5; i < e; i += 5) block(o, B[i], B[i + 1], B[i + 2], B[i + 3], B[i + 4], 0, 'street thing'); }
      if (others) for (let i = 0, e = others.n * 4; i < e; i += 4) { const A = others.at, a = A[i + 2], v = A[i + 3]; block(o, A[i] + Math.cos(a) * v * age, A[i + 1] + Math.sin(a) * v * age, a, 2.32, .9, v, 'driving car'); }
    }
    // bridges: a parapet when the car is up on the deck, the side of the ramp when it is below
    c.up = c.y > 1.2; let bad = 0, nx = 0, nz = 0; for (let k = 0; k < 4; k++) { const f = CORNER[k][0], s = CORNER[k][1], X = c.x + cs * f - sn * s, Z = c.z + sn * f + cs * s; let b; if (c.up) { const g = world.ground(X, Z, c.y); b = g.edge; } else b = world.wall(X, Z, c.y); if (b) { bad++; nx -= cs * f * .4 - sn * s; nz -= sn * f * .4 + cs * s; } }
    if (bad > 0 && bad < 4) { const l = Math.hypot(nx, nz); if (l > 1e-3) touch(0, .035, nx / l, nz / l, 0, 0, c.up ? 'parapet' : 'ramp'); const f = nx * cs + nz * sn; if (Math.abs(f) < .8 * l && Math.abs(c.u) > 1) c.a += clamp((nz * cs - nx * sn) / l, -1, 1) * h * 1.1; }
    if (scraped) c.u -= c.u * h * .9;
  }
  // a car as a box
  function block(o, bx, bz, a, hl, hw, v, what) {
    const X = c.x + Math.cos(c.a) * o - bx, Z = c.z + Math.sin(c.a) * o - bz, R = .88; if (X * X + Z * Z > 14) return; const cs = Math.cos(a), sn = Math.sin(a), lx = X * cs + Z * sn, lz = Z * cs - X * sn, qx = clamp(lx, -hl, hl), qz = clamp(lz, -hw, hw); let ex = lx - qx, ez = lz - qz, d = Math.hypot(ex, ez), deep;
    if (d >= R) return; if (d > 1e-4) { ex /= d; ez /= d; deep = R - d; } else { deep = Math.min(.12, hw - Math.abs(lz) + R); ex = 0; ez = lz < 0 ? -1 : 1; }
    if (v) c.hitCar++; touch(o, Math.min(deep, .12), ex * cs - ez * sn, ex * sn + ez * cs, v * cs, v * sn, what);
  }
  // the four wheels on the ground, the body on its springs
  function level(h) {
    const cs = Math.cos(c.a), sn = Math.sin(c.a); let sum = 0, edge = 0;
    for (let k = 0; k < 4; k++) { const X = c.x + cs * AXLE[k] - sn * TRACK[k], Z = c.z + sn * AXLE[k] + cs * TRACK[k], g = world.ground(X, Z, c.h[k]); if (g.edge) edge++; const to = g.edge ? c.y : g.y; c.h[k] += (to - c.h[k]) * (1 - Math.exp(-h / .028)); sum += c.h[k]; }
    c.lost = edge > 3 ? c.lost + h : 0; const y = sum / 4; c.y = y; for (let k = 0; k < 4; k++) c.wy[k] = c.h[k] - y;
    const slope = (c.h[0] + c.h[1] - c.h[2] - c.h[3]) / 2 / CAR.BASE, bank = (c.h[0] + c.h[2] - c.h[1] - c.h[3]) / 2 / 1.56, f = 1 - Math.exp(-h / .05); c.slope += (slope - c.slope) * f; c.bank += (bank - c.bank) * f;
    vl += ((y - yb) * 340 - vl * 15) * h; yb += vl * h; if (yb < y - .07) { yb = y - .07; vl = Math.max(0, vl); } if (yb > y + .16) { yb = y + .16; vl = Math.min(0, vl); } c.lift = yb - y;
  }
  // gas, brake: 0 to 1. steer: -1 (left) to 1. hand: the hand brake
  c.step = (gas, brake, steer, hand) => {
    const h = H, v = Math.abs(c.u), lim = Math.min(.58, Math.atan(CAR.BASE * 8.6 / (v * v + .1))), to = steer * lim; c.steer += (to - c.steer) * (1 - Math.exp(-h / (steer === 0 ? .075 : .10 + .0035 * v)));
    let f = 0; c.brake = 0;
    if (gas > 0) { if (c.u < -.4) { f += CAR.BRAKE * gas; c.brake = 1; } else f += CAR.GAS * gas * Math.max(0, 1 - Math.pow(Math.max(0, c.u) / c.cap, 1.7)); }
    if (c.u > c.cap) c.u -= Math.min(c.u - c.cap, 7 * h);      // (cap: as fast as the pictures come along, drive-run.js; never more than TOP. On the screen the car was already that slow, so the nose does not dip)
    if (brake > 0) { if (c.u > .5) { f -= CAR.BRAKE * brake; c.brake = 1; } else f -= CAR.BACK * brake * Math.max(0, 1 + c.u / CAR.BACK_MAX); }
    const idle = gas === 0 && brake === 0; if (idle || hand) f -= Math.sign(c.u) * Math.min(v / h, idle ? 1.3 + .035 * v : 0) + (hand ? Math.sign(c.u) * Math.min(v / h, CAR.HAND) : 0); if (hand) c.brake = 1; if (idle && v < .3) c.brake = 1;
    f -= 9.8 * c.slope * .55; const was = c.u; c.u += f * h; if (idle && Math.abs(c.u) < .12 || hand && Math.abs(c.u) < .1) c.u = 0;
    // the front wheels turn the car, the tyres hold it: what is left of its old way slides
    const sharp = hand && v > 4 ? 1.55 : 1, r = c.u * Math.tan(c.steer) / CAR.BASE * sharp; c.r += (r - c.r) * (1 - Math.exp(-h / (hand ? .14 : .075))); const d = c.r * h, cs = Math.cos(d), sn = Math.sin(d), u = c.u * cs + c.w * sn, w = c.w * cs - c.u * sn; c.a += d; c.u = u;
    const grip = hand ? CAR.SLIDE : CAR.GRIP; c.w = w - clamp(w * 13, -grip, grip) * h; if (Math.abs(c.w) > 1.5) c.u -= Math.sign(c.u) * Math.min(Math.abs(c.u), Math.abs(c.w) * .35 * h);
    { const cc = Math.cos(c.a), ss = Math.sin(c.a); c.x += (c.u * cc - c.w * ss) * h; c.z += (c.u * ss + c.w * cc) * h; } if (others) others.age += h; quiet -= h; solids(h); level(h);
    c.ax += ((c.u - was) / h - c.ax) * .12; const ax = clamp(c.ax, -12, 9), ay = clamp(c.r * c.u, -11, 11); vp += ((ax * CAR.DIVE - c.pitch) * 90 - vp * 8.5) * h; c.pitch = clamp(c.pitch + vp * h, -.085, .07); vr += ((-ay * CAR.LEAN - c.roll) * 90 - vr * 8.5) * h; c.roll = clamp(c.roll + vr * h, -.085, .085);
    c.turn = (c.turn + (hand && v > 1 ? c.u * .25 : c.u) / .317 * h) % (Math.PI * 2);
    if (++tick % 12 === 0) c.wet = !c.up && (world.deep || world.water)(c.x, c.z) && !world.ground(c.x, c.z, c.y).deck;
  };
  return c;
}
