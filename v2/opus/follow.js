// The view may not run away from the drawn picture (Claude Opus 5.6, 23 Dec). Only with opus/flow.js; ?follow=0 = as before.
// flow.js shows the last drawn picture of the city, moved to the camera of now. A slow card needs .3 to 1.5 s for a new one, and in that time a fast hand can turn the camera
// by 60 degrees and more: the old picture has nothing to show there. So here two cameras are kept apart: the one that is WANTED (hand, keys, a flight of the page) and the one
// that is SHOWN. The shown one goes to the wanted one as fast as there is something to show: at once where the drawn picture (or the picture of all around, flow.js) covers the
// screen, else up to its edge, evenly, as fast as new pictures come. It always ends where the hand wanted to go. Labels, clicks and the city use the shown one.
// Nothing here asks which card it is: only what the drawn picture covers, how far its things would have to be moved, and how long the last pictures took.
// Plain numbers in and out (no three.js), so that tools can test it alone: opus-proof/weak/sim.mjs
const PI = Math.PI, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), turnTo = (a, b) => { const d = (b - a) % (2 * PI); return d > PI ? d - 2 * PI : d < -PI ? d + 2 * PI : d }
export const FOLLOW = { EDGE_PX: 3, PULL_PX: 150, PULL_SHARE: .06, FACE_M: .3, LEAD_DEG: 6, WIDE: 1.6, NORMAL: 1.12, CATCH_MS: 45, CATCH_MAX_MS: 250, COLS: 24, ROWS: 14,
  STAND_MS: 200, EASE: 6, LEASH: 1.5, DROP_PART: .4,   // the longest that the shown camera stands while something asks for a move; how much further things may then be moved; how far the wanted one may run ahead (in ways that one picture allows); a picture is given up only before this part of its time
  MOVER: 380,   // the mover (flow.js) looks for a thing no further away than 420 dots of the drawn picture from its old place: beyond that it shows the old place as if the camera had not moved (24 Dec, wheel up on a full laptop: 10 of 12 pictures). ease may not go past it
  HIGH: 1.35, SKY: 6, CLIMB: 2.5, RISE: .0035, LEAD_HIGH: 1.25,   // up or down (the wheel) a picture is shown from no height that is more than so many times higher or lower than its own (+ SKY metres: near the ground a step up is no way). Beyond that the towers lean and break (24 Dec: 252 m drawn, 488 shown). RISE: the shown camera catches up by no more than this part of its height in a ms; LEAD_HIGH: while the wheel turns the next picture is taken so much further on
  RECOVER_DEG: 180, RECOVER_MS: 4100, TRAIL_DEG: 30, TRAIL_MS: 350, TRAIL_END: 650 }   // the shown camera trails the hand by no more degrees than this, and by no more than what the hand did in the last half second (all of the first TRAIL_MS, then less, nothing after TRAIL_END)

// a place of the camera: x y z (metres), yaw pitch roll (radians, as Euler YXZ)
export const pose = () => ({ x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 })
export const copy = (o, a) => { o.x = a.x; o.y = a.y; o.z = a.z; o.yaw = a.yaw; o.pitch = a.pitch; o.roll = a.roll; return o }
export const mix = (o, a, b, s, r = s) => { o.x = a.x + (b.x - a.x) * s; o.y = a.y + (b.y - a.y) * s; o.z = a.z + (b.z - a.z) * s; o.yaw = a.yaw + turnTo(a.yaw, b.yaw) * r; o.pitch = a.pitch + (b.pitch - a.pitch) * r; o.roll = a.roll + turnTo(a.roll, b.roll) * r; return o }
export const same = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y) + Math.abs(a.z - b.z) < 1e-3 && Math.abs(turnTo(a.yaw, b.yaw)) + Math.abs(a.pitch - b.pitch) + Math.abs(turnTo(a.roll, b.roll)) < 1e-5
export const apart = (a, b) => Math.hypot(turnTo(a.yaw, b.yaw) * Math.cos((a.pitch + b.pitch) / 2), a.pitch - b.pitch, turnTo(a.roll, b.roll) * .5)
export const off = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
// how many times higher is the one than the other?
export const tall = (a, b, F = FOLLOW) => { const x = Math.max(.5, a.y) + F.SKY, y = Math.max(.5, b.y) + F.SKY; return x > y ? x / y : y / x }
// the axes of a camera there: right, up, forward (the same numbers as three.js's Euler YXZ)
export function axes(p, o = new Float64Array(9)) {
  const cy = Math.cos(p.yaw), sy = Math.sin(p.yaw), cx = Math.cos(p.pitch), sx = Math.sin(p.pitch), cz = Math.cos(p.roll), sz = Math.sin(p.roll)
  o[0] = cy * cz + sy * sx * sz; o[1] = cx * sz; o[2] = -sy * cz + cy * sx * sz
  o[3] = -cy * sz + sy * sx * cz; o[4] = cx * cz; o[5] = sy * sz + cy * sx * cz
  o[6] = -sy * cx; o[7] = sx; o[8] = -cy * cx; return o }

// A drawn picture as numbers: where it was taken, its axes, how wide it sees (tangents of the half angles, and its middle), its size in dots, and how far away things are in it
// (grid: metres in front of the lens, the nearest in each of COLS x ROWS fields; null = not known yet)
export const picture = () => ({ at: pose(), ax: new Float64Array(9), tx: 1, ty: 1, cx: 0, cy: 0, w: 1, h: 1, grid: null, near: 0, have: false })
export function setPicture(o, p, tx, ty, cx, cy, w, h) { copy(o.at, p); axes(p, o.ax); o.tx = tx; o.ty = ty; o.cx = cx; o.cy = cy; o.w = w; o.h = h; o.grid = null; o.near = 0; o.have = true; return o }
// how near are the nearest things of a measured picture? (not the very nearest: the 12th of 336 fields) A new picture that is not measured yet is thought to have things as near as that
export const nearest = (K) => K.grid === null ? K.near : Float32Array.from(K.grid).sort()[11]

// the picture of all around is there, near enough, and has all its five sides
export const whole = (all, p) => all !== null && all.ok(p) && (all.ready === undefined || all.ready === 31 && all.inner(p))
const SIDE = []; for (let i = 0; i <= 12; i++) SIDE.push([i / 6 - 1, -1], [i / 6 - 1, 1]); for (let j = 1; j < 8; j++) SIDE.push([-1, j / 4 - 1], [1, j / 4 - 1])
const A = new Float64Array(9)
// How many dots of the screen lie past the edge of the picture K, at the worst place of the screen's border, for a camera at p that sees sx, sy (tangents)? 1e9 = that place is behind the picture's back.
// around(dx, dy, dz) = true where the picture of all around has something for that direction
export function past(K, p, sx, sy, half, around = null, stop = Infinity, horizon = false) {
  const a = axes(p, A), k = K.ax, ex = p.x - K.at.x, ey = p.y - K.at.y, ez = p.z - K.at.z, far = Math.abs(ex) + Math.abs(ey) + Math.abs(ez) > .01, ground = Math.max(.5, p.y); let worst = 0
  const bx = k[0] * ex + k[1] * ey + k[2] * ez, by = k[3] * ex + k[4] * ey + k[5] * ez, bz = k[6] * ex + k[7] * ey + k[8] * ez
  for (const [u, v] of SIDE) {
    const dx = a[6] + a[0] * sx * u + a[3] * sy * v, dy = a[7] + a[1] * sx * u + a[4] * sy * v, dz = a[8] + a[2] * sx * u + a[5] * sy * v
    const x = k[0] * dx + k[1] * dy + k[2] * dz, y = k[3] * dx + k[4] * dy + k[5] * dz, z = k[6] * dx + k[7] * dy + k[8] * dz; let over = 0
    const at = (s) => { const w = z + bz * s; if (w < 1e-3) return 1e9; const X = ((x + bx * s) / w - K.cx) / K.tx, Y = ((y + by * s) / w - K.cy) / K.ty; X0 = X; Y0 = Y; return Math.max(Math.abs(X) * K.tx - K.tx, Math.abs(Y) * K.ty - K.ty) / sy * half }   // s = 1 / (metres along the line)
    if (!far) over = at(0)
    else { const s0 = dy < 0 ? -dy / ground : 0; over = at(s0)   // the ground, or the sky
      if (K.grid !== null && over < 1e8) for (let n = 0; n < 2; n++) { const d = near(K, X0, Y0), s = d === 0 ? s0 : Math.max(s0, z / Math.max(.3, d - bz)); if (z <= 0) break; over = at(s) }   // what really stands there
      else if (K.grid === null) over = Math.max(over, at(K.near > 0 ? Math.max(s0, z / Math.max(.3, K.near)) : s0 * 2.5)) }
    // A rising camera can see sky past a facade even when the ground
    // projects inside the key. Check distant rays as well as measured depth.
    if (horizon) over = Math.max(over, at(0) + FOLLOW.EDGE_PX - .5)
    if (over > worst && (around === null || !around(dx, dy, dz))) { worst = over; if (worst > stop) return worst } }
  return worst }
let X0 = 0, Y0 = 0
// How far does the screen of a camera at p reach past each edge of the picture K (left right down up, in halves of its width and height; 0 = it stays inside)?
const BY = new Float64Array(4)
export function beyond(K, p, sx, sy, o = BY) { const a = axes(p, A), k = K.ax, ex = p.x - K.at.x, ey = p.y - K.at.y, ez = p.z - K.at.z, ground = Math.max(.5, p.y); o.fill(0)
  for (const [u, v] of SIDE) { const dx = a[6] + a[0] * sx * u + a[3] * sy * v, dy = a[7] + a[1] * sx * u + a[4] * sy * v, dz = a[8] + a[2] * sx * u + a[5] * sy * v, s = dy < 0 ? -dy / ground : 0, x1 = dx + ex * s, y1 = dy + ey * s, z1 = dz + ez * s
    const x = k[0] * x1 + k[1] * y1 + k[2] * z1, y = k[3] * x1 + k[4] * y1 + k[5] * z1, w = k[6] * x1 + k[7] * y1 + k[8] * z1; if (w < 1e-3) { o[x > 0 ? 1 : 0] = 9; continue }
    const X = (x / w - K.cx) / K.tx, Y = (y / w - K.cy) / K.ty; o[0] = Math.max(o[0], -1 - X); o[1] = Math.max(o[1], X - 1); o[2] = Math.max(o[2], -1 - Y); o[3] = Math.max(o[3], Y - 1) }
  return o }
const near = (K, X, Y) => { const i = clamp(Math.floor((X * .5 + .5) * FOLLOW.COLS), 0, FOLLOW.COLS - 1), j = clamp(Math.floor((Y * .5 + .5) * FOLLOW.ROWS), 0, FOLLOW.ROWS - 1); return K.grid[j * FOLLOW.COLS + i] }
// Is the straight way from the eye of the (measured) picture K to the place p free, as far as K shows?
export function clear(K, p) { if (K.grid === null) return false; const k = K.ax, x = p.x - K.at.x, y = p.y - K.at.y, z = p.z - K.at.z, w = k[6] * x + k[7] * y + k[8] * z; if (Math.hypot(x, y, z) < 1) return true; if (w < 1) return false
  const X = ((k[0] * x + k[1] * y + k[2] * z) / w - K.cx) / K.tx, Y = ((k[3] * x + k[4] * y + k[5] * z) / w - K.cy) / K.ty; return Math.abs(X) < .9 && Math.abs(Y) < .9 && near(K, X, Y) > w * 1.2 }
// Which share of the picture's fields would be moved by more than px dots of the screen, against what is far behind them, between a camera at a and one at b?
export function pulled(K, a, b, sy, half, px) {
  const mx = b.x - a.x, my = b.y - a.y, mz = b.z - a.z, m = Math.hypot(mx, my, mz); if (m < .01) return 0
  if (K.grid === null) return Math.min(1, FOLLOW.PULL_SHARE * (m / Math.max(10, a.y * .6) / sy * half / px) ** 2)   // (not measured yet: a guess that grows with the way)
  const k = K.ax, C = FOLLOW.COLS, R = FOLLOW.ROWS; let n = 0
  for (let j = 0; j < R; j++) for (let i = 0; i < C; i++) { const d = K.grid[j * C + i]; if (m / d / sy * half < px) continue
    const u = K.cx + ((i + .5) / C * 2 - 1) * K.tx, v = K.cy + ((j + .5) / R * 2 - 1) * K.ty, x = k[6] + k[0] * u + k[3] * v, y = k[7] + k[1] * u + k[4] * v, z = k[8] + k[2] * u + k[5] * v, l = Math.hypot(x, y, z), D = d * l   // (D: metres along the line)
    const along = (mx * x + my * y + mz * z) / l, across = Math.sqrt(Math.max(0, m * m - along * along)); if (across / Math.max(.05 * D, D - along) / sy * half > px) n++ }
  return n / (C * R) }

// ── the shown camera
export function follower(F = FOLLOW) {
  const V = pose(), W = pose(), T = pose(), U = pose(); let here = false, behind = false
  // ease: how much further than usual things may be moved now (1 .. EASE); stand: ms since the shown camera last moved although it should
  const s = { V, W, get behind() { return behind }, held: 0, sx: 1, sy: 1, half: 500, high: F.HIGH, ease: 1, stand: 0, stands: [0, 0], cut: 0 }
  s.most = (K) => Math.min(F.PULL_PX * Math.max(s.ease, s.route || 1), K.h > 1 ? F.MOVER * (s.half / s.sy) / (K.h / 2 / K.ty) : 1e9)   // so many dots of the screen may a thing be moved now
  // a way up or down that the picture K does not show to its end: then pictures are made quickly, one after the other, each as far ahead as it still shows the place of now (rise)
  s.climbs = (K) => behind && K.have && s.high < 1e6 && tall(K.at, W) > s.high * .95 && tall(V, W) > 1.03
  // may the camera stand there, with the picture K (and the picture of all around: { ok(p) = is it near enough to its eye, sees(dx, dy, dz) })?
  s.may = (K, p, all, from = null) => {
    if (!K.have) return true
    const all1 = all !== null && all.ok(p)
    const partial = s.high < 1e6 && (!all1 || all.ready !== 31)
    const o = past(K, p, s.sx, s.sy, s.half, all1 ? all.sees : null, 1e8, partial)
    const edge = F.EDGE_PX
    let limit = edge
    if (o > limit) { if (from === null || (limit = past(K, from, s.sx, s.sy, s.half, all !== null && all.ok(from) ? all.sees : null, 1e8, partial)) <= edge || o > limit + .01) return false }   // (already past it, a new window size for example: it may only get better)
    if (tall(K.at, p) > s.high && (from === null || tall(K.at, p) > tall(K.at, from) + 1e-4)) return false
    if (all1 && partial && missingFace(K, p, s.sx, s.sy, all, .5*s.sy/s.half) >= 0) return false
    const px = s.most(K), q = pulled(K, K.at, p, s.sy, s.half, px); return q <= F.PULL_SHARE || from !== null && q <= pulled(K, K.at, from, s.sy, s.half, px) }
  const far = (K, all, a, b, put) => { if (s.may(K, put(T, a, b, 1), all, a)) return 1; let lo = 0, hi = 1; for (let i = 0; i < 7; i++) { const m = (lo + hi) / 2; if (s.may(K, put(T, a, b, m), all, a)) lo = m; else hi = m } return lo }
  const both = (o, a, b, k) => mix(o, a, b, k), turn = (o, a, b, k) => mix(o, a, b, 0, k), go = (o, a, b, k) => mix(o, a, b, k, 0)
  s.jump = (p) => { own.length = 0; recoverUntil = 0; lastRise = -Infinity; copy(V, p); copy(W, p); here = true; behind = false }
  // how far towards b can it get from a? (first both together, then the turn alone, then the way alone)
  s.reach = (o, K, all, a, b) => { let k = far(K, all, a, b, both); both(o, a, b, k); if (k === 1) return 1; const U2 = copy(U, o); let r = far(K, all, U2, b, turn); turn(o, U2, b, r); if (r > 0) copy(U, o); const g = far(K, all, copy(U, o), b, go); go(o, copy(T2, U), b, g); return k }
  const T2 = pose(), R = pose()
  // does the picture N, which is being drawn, show all that a camera at p sees? (its things are as far away as those of K)
  s.fits = (N, K, p) => tall(N.at, p) <= s.high && past(N, p, s.sx, s.sy, s.half, null, F.EDGE_PX) <= F.EDGE_PX && (K === null || pulled(K, N.at, p, s.sy, s.half, F.PULL_PX) <= F.PULL_SHARE)
  // After zooming up, side views taken near the ground cannot cover a turn safely.
  // Keep the requested angle while a replacement is drawn. Only the shown pose
  // is interpolated. A reversal, a jump, or a long stall cancels the extra lag.
  let recoverUntil = 0, lastRise = -Infinity, riseGrace = 0
  const own = []
  s.hand = (w, now, rate = 1) => {
    if (recoverUntil <= now) recoverUntil = 0
    if (here) {
      const y = turnTo(W.yaw, w.yaw)
      if ((w.y + F.SKY) > 1.002 * (W.y + F.SKY)) {
        // A street-to-skyline climb needs several extra depth passes.
        if (now - lastRise > 850) riseGrace = V.y < 30 ? 750 : 0
        lastRise = now
        recoverUntil = now + F.RECOVER_MS
      }
      // Count from the turn itself when it begins just after a fast climb.
      // Limit the grace period even if the user continues to rotate.
      if (Math.abs(y) > .002 && now - lastRise < 850) {
        if (y * turnTo(V.yaw, W.yaw) < 0) {
          recoverUntil = 0
          lastRise = -Infinity
        } else recoverUntil = now + F.RECOVER_MS + riseGrace
      } else if (Math.abs(y) > .002 && y * turnTo(V.yaw, W.yaw) < 0) recoverUntil = 0
      own.push({ t: now, a: apart(W, w), y, m: off(W, w) / Math.max(.05, rate) })
    }
    while (own.length && now - own[0].t > F.TRAIL_END) own.shift()
  }
  s.trail = (k, now) => { let n = 0; for (const x of own) n += x[k] * clamp((F.TRAIL_END - now + x.t) / (F.TRAIL_END - F.TRAIL_MS), 0, 1); return n }
  s.turning = (now) => { let n = 0, d = 100; for (const x of own) if (now - x.t < 200) { n += x.y; d = Math.max(d, now - x.t + 16) } return clamp(n / d * 500, -1, 1) }   // how far the hand turns in half a second if it goes on as in the last fifth (radians, 57 degrees at most)
  s.rein = (now) => { const d = apart(V, W), most = Math.max(Math.min(F.TRAIL_DEG * PI / 180, s.trail('a', now)), F.RECOVER_DEG * PI / 180 * clamp((recoverUntil - now) / 350, 0, 1)); if (!behind || d <= most) return false; mix(W, V, W, 1, most / d); s.cut += d - most; return true }
  // how far may the wanted camera run ahead? As far as the next picture can bring the shown one. 1 = it goes at full speed, 0 = it is at the end of the leash
  const E1 = pose(); s.leash = (K, w, most = Infinity) => {
    const d = off(V, w); if (!here || !K.have || d < .3) return 1; let lo = 0, hi = 1; const at = (m) => pulled(K, V, mix(E1, V, w, m, 0), s.sy, s.half, F.PULL_PX) <= F.PULL_SHARE
    if (at(1)) lo = 1e9; else for (let i = 0; i < 7; i++) { const m = (lo + hi) / 2; if (at(m)) lo = m; else hi = m }
    return clamp(2 - 2 * d / Math.min(F.LEASH * Math.max(.5, d * lo), Math.max(most, V.y * .1)), 0, 1) }
  // one picture of the screen: w = the wanted camera, dt = ms since the last one, left = ms until the next drawn picture is ready (a guess), N = the one that is being drawn, when it has to be a good one: the shown camera does not leave it any more
  s.step = (w, K, all, dt, left, N = null) => {
    copy(W, w); if (!here) { s.jump(w); return V }
    if (same(V, W)) { copy(V, W); behind = false; s.stand = 0; s.ease = Math.max(1, s.ease - dt / 300); return V }
    if (s.high < 1e6 && tall(V, W) > 1.08) s.ease = Math.max(s.ease, F.CLIMB)   // (up and down the height is the limit: nothing to wait for)
    copy(V0, V); let k = s.reach(R, K, all, V, W)
    if (N !== null && N.have && !whole(all, V) && s.fits(N, K, V) && !s.fits(N, K, R)) { let lo = 0, hi = 1; for (let i = 0; i < 6; i++) { const m = (lo + hi) / 2; if (s.fits(N, K, mix(U, V, R, m))) lo = m; else hi = m } mix(R, V, R, lo); k = 0 }
    // A height limit should not also freeze yaw. Apply it only to
    // translation and validate the resulting intermediate view below.
    const turningUp = W.y > V.y && recoverUntil > 0
    const yawStep = 1 - Math.exp(-dt / 95)
    const slow = s.high < 1e6 && tall(V, W) > 1.05 ? (V.y + F.SKY) * Math.abs(Math.exp((W.y > V.y ? 1 : -1) * dt * F.RISE) - 1) / Math.abs(W.y - V.y) : 1   // (up and down evenly: no leap when the last picture of the way is there)
    if (k === 1) {
      if (!behind) copy(V, W)
      else {
        const e = Math.min(slow, 1 - Math.exp(-dt / clamp(left * .3, F.CATCH_MS, F.CATCH_MAX_MS)))
        mix(V, V, W, e, turningUp ? yawStep : e)
        if (apart(V, W) < 2e-4 && off(V, W) < .02) copy(V, W)
        behind = !same(V, W)
      }
    } else {
      behind = true
      s.held++
      const e = Math.min(1, off(V, R) < .01 ? 1 : slow * off(V, W) / off(V, R), clamp(dt / Math.max(dt, left), 0, 1))
      mix(V, V, R, e, turningUp ? Math.max(e, yawStep) : e)
    }
    // Endpoints can each be covered even though an interpolated pose
    // crosses a gap between faces, especially on a simultaneous climb and turn.
    if (behind && (all || turningUp) && !whole(all, V) && !s.may(K, V, all, V0)) {
      const k = far(K, all, V0, V, both)
      mix(V, V0, V, k)
    }
    // (the turn and the way each for itself: a way that stood for a second while the turn went on counted as no stand)
    const k1 = s.half / s.sy, k2 = k1 / Math.max(5, V.y * .7); s.stands[0] = apart(V0, V) * k1 < .03 * dt && apart(V0, W) * k1 > 8 ? s.stands[0] + dt : 0; s.stands[1] = off(V0, V) * k2 < .015 * dt && off(V0, W) * k2 > 8 ? s.stands[1] + dt : 0
    s.stand = Math.max(s.stands[0], s.stands[1]); if (s.stand > F.STAND_MS) s.ease = Math.min(F.EASE, s.ease * Math.exp(dt / 200)); else if (!behind) s.ease = Math.max(1, s.ease - dt / 300); return V }
  const V0 = pose()
  // Is the picture that is being drawn no good any more? part = the share of its time that is over. '' = go on with it
  s.spoiled = (K, N, all, part, low = .8) => {
    const up = s.climbs(K); if (part > (up ? .7 : F.DROP_PART) || !N.have || !K.have) return ''; const far1 = (p) => past(N, p, s.sx, s.sy, s.half, null, 40) > 40
    if (s.may(K, W, null) && far1(V) && far1(W)) return 'turned back'   // the picture on the screen shows the place where the hand wants to go, this one does not
    if (!behind || whole(all, V) && !up) return ''   // begun before the hand showed where it goes: one that is begun now would bring the shown camera at least twice as far
    const way = (Q) => { const o = pose(); s.reach(o, Q, null, V, W); return apart(V, o) + off(V, o) / Math.max(30, V.y) }, r = aim(s, K, null, W, undefined, low), n = setPicture(picture(), r.at, s.sx * r.wide, s.sy * (1 + (r.wide - 1) * .85), 0, -(low - .5) * 2 * s.sy * (r.wide - 1) * .85, 1, 1); n.near = nearest(K)
    // (up or down: the time counts. Going on brings the shown camera so far after the rest of this picture, and the next one comes sooner; a new one has to bring more than both)
    if (up) { const gets = (Q) => { const o = pose(); s.reach(o, Q, null, V, W); return Math.log(tall(o, V)) }; return gets(n) > gets(N) + part * .55 + .08 ? 'wrong place' : '' }
    const b = way(n)
    return b > .03 && b > 2 * way(N) ? 'wrong place' : '' }
  return s
}

// would a picture taken at p, w times wider than the screen, show all that a camera at q sees?
const shows = (s, K, N, p, w, q, low, F = FOLLOW) => { const d = N.near; setPicture(N, p, s.sx * w, s.sy * (1 + (w - 1) * .85), 0, -(low - .5) * 2 * s.sy * (w - 1) * .85, 1, 1); N.near = d; return past(N, q, s.sx, s.sy, s.half, null, F.EDGE_PX) <= F.EDGE_PX && pulled(K, p, q, s.sy, s.half, Math.min(F.PULL_PX * (s.route || 1), s.most(K)) * .8) <= F.PULL_SHARE }
// Up or down over more than one picture can show (the wheel): the next one is taken as far ahead as it still shows the place `then`, and so wide that it shows alone all the places from where it will be seen: from below a picture lacks the
// ground right under the eye (taken from the picture of all around, a roof under the eye was pulled over the lower third of the screen)
function rise(s, K, all, then, ahead, N, wides, low, F) {
  const free = whole(all, then), px = Math.min(s.most(K), F.PULL_PX * F.CLIMB) * .9, at = pose(), end = pose(), turns = (m) => free ? 1 : m
  const plan = (p, w) => setPicture(N, p, s.sx * w, s.sy * (1 + (w - 1) * .85), 0, -(low - .5) * 2 * s.sy * (w - 1) * .85, 1, 1), most = (good) => { if (good(1)) return 1; let lo = 0, hi = 1; for (let i = 0; i < 8; i++) { const m = (lo + hi) / 2; if (good(m)) lo = m; else hi = m } return lo }
  const near1 = N.near, sees = (p) => { N.near = near1; return free ? Math.max(...beyond(N, p, s.sx, s.sy)) < .02 : past(N, p, s.sx, s.sy, s.half, null, F.EDGE_PX) <= F.EDGE_PX }, w1 = wides[wides.length - 1]
  const m = most((m) => { mix(at, then, ahead, m, turns(m)); return tall(at, then) <= s.high * .97 && pulled(K, at, then, s.sy, s.half, px) <= F.PULL_SHARE && (free || sees(then, plan(at, w1))) }); mix(at, then, ahead, m, turns(m))
  mix(end, at, ahead, most((k) => tall(mix(end, at, ahead, k), at) <= s.high)); let wide = w1; for (const w of wides) { plan(at, w); if (sees(then) && Math.max(...beyond(N, end, s.sx, s.sy)) < .02) { wide = w; break } }
  return { at, wide, then } }
// ── where the next picture is taken: K = the picture on the screen, V, W = the shown and the wanted camera, ahead = the wanted camera when the next picture is ready.
// The next one must show what the screen shows at that moment (V then), and as much as it can of the way to go. -> { at, wide }: wide = how much more than the screen it sees
export function aim(s, K, all, ahead, wides = [FOLLOW.NORMAL, 1.35, FOLLOW.WIDE], low = .8, F = FOLLOW) {
  const then = pose(), at = pose(), N = picture(); N.near = nearest(K); const free = (p) => whole(all, p)
  if (K.have && s.high < 1e6 && (s.climbs(K) || tall(s.V, ahead) > 1.1)) { s.reach(then, K, all, s.V, s.W); return rise(s, K, all, then, ahead, N, wides, low, F) }
  s.reach(then, K, all, s.V, ahead)
  const covers = (p, w) => shows(s, K, N, p, w, then, low)
  // the picture of all around shows what this one does not: so it may look where the hand looks at once, but its eye may only be so far away that its things can be moved to the shown camera's place
  if (free(then) || !K.have) { const good = (m) => pulled(K, mix(at, then, ahead, m, 1), then, s.sy, s.half, F.PULL_PX * .8) <= F.PULL_SHARE; let lo = 1; if (K.have && !good(1)) { let hi = 1; lo = 0; for (let i = 0; i < 7; i++) { const m = (lo + hi) / 2; if (good(m)) lo = m; else hi = m } }
    return { at: mix(at, then, ahead, lo, 1), wide: wides[0], then } }
  for (const w of wides) if (covers(ahead, w)) return { at: copy(at, ahead), wide: w, then }
  const w = wides[wides.length - 1]; let lo = 0, hi = 1; for (let i = 0; i < 8; i++) { const m = (lo + hi) / 2; if (covers(mix(at, then, ahead, m), w)) lo = m; else hi = m }
  return { at: mix(at, then, ahead, lo * .96), wide: w, then } }

// where will the hand be in `ms`? Its turn goes on only while it is even: none when it slows down or turns back, a few degrees at most, never past the limits of the camera
export function handAhead(o, path, now, ms, sy, F = FOLLOW) {   // path: the last wanted cameras, newest first: [{ t, p }]
  if (path.length === 0) return o; copy(o, path[0].p); const mid = path.find((x) => now - x.t >= 40) || path[path.length - 1], old = path.find((x) => mid.t - x.t >= 40) || path[path.length - 1], d1 = now - mid.t, d2 = mid.t - old.t; if (!(d1 > 10) || !(d2 > 10)) return o
  const v = (k, a, b, d) => (k === 'yaw' || k === 'roll' ? turnTo(b[k], a[k]) : a[k] - b[k]) / d, most = F.LEAD_DEG * PI / 180
  for (const k of ['yaw', 'pitch', 'x', 'y', 'z']) { const a = v(k, path[0].p, mid.p, d1), b = v(k, mid.p, old.p, d2); let g = a * b <= 0 ? 0 : Math.sign(a) * Math.min(Math.abs(a), Math.abs(b)) * ms; if (k === 'yaw' || k === 'pitch') g = clamp(g, -most, most); o[k] += g }
  o.pitch = clamp(o.pitch, Math.min(path[0].p.pitch, -85 * PI / 180), Math.max(path[0].p.pitch, -2 * PI / 180)); o.y = Math.max(o.y, Math.min(path[0].p.y, 1.7)); return o }

// ── a flight of the page stays on its way; where pictures come too slowly its clock goes slower, so that it is never further than the drawn picture reaches
// ok(ms) = may the camera stand where the flight is after so many ms? go = ms since the last picture of the screen, left = ms until the next drawn picture is ready. -> the ms that it may go on now
export function paced(ok, go, left) { if (ok(go) && ok(go + left * .7)) return go; const span = go + left; if (ok(span)) return go; let lo = 0, hi = 1; for (let i = 0; i < 6; i++) { const m = (lo + hi) / 2; if (ok(span * m)) lo = m; else hi = m } return lo * go }
// How far does it get in `ms`, with the picture that is on the screen?
export function gets(ok, ms) { if (ok(ms)) return ms; let lo = 0, hi = ms; for (let i = 0; i < 7; i++) { const m = (lo + hi) / 2; if (ok(m)) lo = m; else hi = m } return lo }
// Where on the way is the next picture taken? way: the places of the flight from the moment when that picture is ready (the first one) until the one after it is. It must show the first one, and then as many as it can. only = just the first one
export function aimWay(s, K, all, way, only = false, wides = [FOLLOW.NORMAL, 1.35, FOLLOW.WIDE], low = .8) {
  const N = picture(), mid = way.length >> 1; N.near = nearest(K); if (all !== null && !only && way.every((p) => all.ok(p))) return { at: copy(pose(), way[mid]), wide: wides[0], n: mid }
  let best = { at: copy(pose(), way[0]), wide: wides[0], n: 0 }, most = 0; if (only) return best
  for (let c = way.length - 2; c >= 0; c--) for (const w of wides) { if (!shows(s, K, N, way[c], w, way[0], low)) continue; let n = 1; while (n < way.length && shows(s, K, N, way[c], w, way[n], low)) n++
    if (n > most) { most = n; best = { at: copy(pose(), way[c]), wide: w, n: c }; if (n === way.length) return best } }
  return best }

// The visible part of a missing panorama face is a convex polygon of
// directions. Clip the four screen rays to each missing face, then test
// every vertex against the main camera. A seam can lie entirely inside
// the screen, beyond the depth grid and between all four screen edges.
const faceA = new Float64Array(36), faceB = new Float64Array(36), faceBasis = new Float64Array(9)
function clipFace(src, n, dst, x, y, z) {
  if (!n) return 0
  let i = n - 3, u = src[i], v = src[i+1], w = src[i+2], a = u*x + v*y + w*z, count = 0
  for (i = 0; i < n; i += 3) {
    const U = src[i], V = src[i+1], W = src[i+2], b = U*x + V*y + W*z
    if ((a < 0) !== (b < 0)) {
      const k = a / (a - b)
      dst[count++] = u + (U-u)*k
      dst[count++] = v + (V-v)*k
      dst[count++] = w + (W-w)*k
    }
    if (b >= 0) { dst[count++] = U; dst[count++] = V; dst[count++] = W }
    u=U; v=V; w=W; a=b
  }
  return count
}
export function missingFace(K, p, sx, sy, fill, pad=0) {
  if (!K.have || !fill?.at || !fill.ready || fill.ready === 31) return -1
  const a=axes(p,faceBasis), m=K.ax, c=Math.cos(fill.at.yaw), s=Math.sin(fill.at.yaw)
  for (let side=0; side<5; side++) {
    if (fill.ready & (1 << side)) continue
    for (let i=0; i<4; i++) {
      const x=i===0||i===3 ? -sx : sx, y=i<2 ? -sy : sy
      for (let k=0; k<3; k++) faceA[i*3+k]=a[6+k]+x*a[k]+y*a[3+k]
    }
    let n=12, rays
    if (side===4) {
      n=clipFace(faceA,n,faceB,c,-1,-s)
      n=clipFace(faceB,n,faceA,-c,-1,s)
      n=clipFace(faceA,n,faceB,s,-1,c)
      n=clipFace(faceB,n,faceA,-s,-1,-c)
      rays=faceA
    } else {
      const dx=side===0?-s:side===1?c:side===2?s:-c
      const dz=side===0?-c:side===1?-s:side===2?c:s
      n=clipFace(faceA,n,faceB,dx+dz,0,dz-dx)
      n=clipFace(faceB,n,faceA,dx-dz,0,dz+dx)
      n=clipFace(faceA,n,faceB,dx,1,dz)
      rays=faceB
    }
    for (let i=0; i<n; i+=3) {
      const x=rays[i], y=rays[i+1], z=rays[i+2]
      const d=m[6]*x+m[7]*y+m[8]*z
      if (d<=1e-5 || Math.abs(m[0]*x+m[1]*y+m[2]*z-d*K.cx)>d*(K.tx+pad)
          || Math.abs(m[3]*x+m[4]*y+m[5]*z-d*K.cy)>d*(K.ty+pad)) return side
    }
  }
  return -1
}
