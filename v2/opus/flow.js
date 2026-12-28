// Smooth flight (Claude Opus 5.6, 23 Dec). Only with ?opus=1 and the lens (optics=1); ?flow=0 = every picture of the screen is a whole new city, as before.
// To draw the whole city takes 40 to 80 ms on the laptop. The screen wants a picture every 16.7 ms. So, as games do now ("frame generation"):
//  1. While the camera moves, the city is drawn into a picture of its own, in PARTS, some ms of work after each picture of the screen.
//  2. The screen shows the last complete picture, MOVED to where the camera is now: the depth of each dot says where it is in the city, so near
//     things move more than far ones. A turn is exact. What the old picture could not see (behind a corner) is filled from beside it for some
//     hundredths of a second, until the next complete picture.
//  3. The screen never shows more than was drawn (opus/follow.js): the camera of the screen goes to where the hand wants it as fast as pictures of that place come. A drag from
//     a place of rest need not wait at all: there a small picture of all around was made (`around`), it fills what the drawn picture does not see, softly, until that is there.
// When the camera rests, the picture is a plain, whole one, as before. The moving part follows the city's own glide.js (Astra, 12 Nov).
import { parts as gate } from './pace.js'
import { FOLLOW, missingFace, pose, copy, mix, same, whole, clear, off, apart, tall, picture, setPicture, past, beyond, follower, aim, aimWay, paced, gets, handAhead, nearest as nearOf } from './follow.js'
const Q = new URLSearchParams(location.search), num = (k, d) => (Q.has(k) && isFinite(+Q.get(k)) ? +Q.get(k) : d)
export const FLOW = { ON: Q.get('opus') === '1' && Q.get('flow') !== '0' && Q.get('optics') === '1', FORCE: Q.get('flow') === '1',
  CARD: num('flowcard', .6),     // the share of a picture's time that a part may use on the card
  LEAP_MS: num('flowleap', 100), NOBACK: num('flownoback', 1), ROOM_MS: 170, ROOM_LEFT: num('flowroomleft', 3), ROOM_FAR: num('flowroom', 30), ROOM_LOW: num('flowroomlow', .7), ROOM_NONE: num('flowroomnone', .68), WORK_MS: num('flowwork', 6), OLD_MS: num('flowold', 140), HASTE: num('flowhaste', 3.5), RUSH: num('flowrush', 4), TEAR_PX: num('flowtear', 60),   // ...and the page's own work for it
  OVER_X: num('flowx', .06), OVER_Y: num('flowy', .05), LOW: num('flowlow', .8),   // the drawn picture is wider and higher than the screen: what a turn brings in is there already
  SCALE: num('flowscale', .8), LEAD_MS: num('flowlead', 700), LEAD_MOST_MS: 200,   // (a picture that is taken ahead of the camera gets old later, but no more than so much later: with a slow card the long way ahead made the parts small, the picture took longer, and the next way ahead was longer still: 5 s for one)
  PATH_MS: num('flowpath', 90),   // the dots of the drawn picture for each dot of the screen, one way, in flight (never under one for each point of the page)
  HOLD_MS: num('flowhold', 250), SLOW_MS: 21,                   // a card that draws the whole city faster than this needs none of it
  FACE: num('flowface', 768), WAY_FACE: num('flowway', 0), FACE_REST_MS: 500, FACE_AGE_MS: 8000,   // the picture of all around: dots of one of its five sides (four walls and the floor), how long after the last move it is begun, when it is made again for new blocks
  KEY_MS: num('flowkey', 200), FLY_MS: num('flowfly', 315), HOP_MS: 200, LEAST: num('flowleast', .45), BLUR_PX: 90, BORDER: num('flowborder', .4),   // a card that needs longer than this for one drawn picture gets fewer dots to draw while things move fast (never fewer than so many for each point of the page, one way); a slow move may take the time that it needs to go so many points
  ADMIT_MS: num('flowadmit', 12),  // new buildings find their joined draw (speed-one.js admit) for so long in one picture of the screen, then in the next. They count nothing for the card, so until 23 Dec nothing stopped them: 760 ms in one go (?flowadmit=0)
  STOP_MS: 90, STOP_ALL_MS: 200, END_MS: num('flowend', 600), GOES: 3, FLY_END_MS: num('flowflyend', 1300), FLY_STOP_MS: 24, FLY_STOP_ALL_MS: 70,   // the latest end of a picture: what is not drawn after so many ms comes in at most so many goes (24 Dec: on a card that other programs use too, each thing seemed to cost 30 times as much, a part held two of 4,500, one picture took half a minute, and the shown camera stood)
  OLDEST_MS: num('flowoldest', 1500),   // no drawn picture of the city should get older than this on the screen
  CLIMB_MS: num('flowclimb', 240), CLIMB_LEAST: .6, CLIMB_FROM: .0012,   // the wheel: up and down one picture shows only a small part of the way (follow.js HIGH), so there the pictures are cheap ones: ready in so many ms, with at least so many dots for each point of the page. From this speed on (parts of the height in a ms: Q and E are slower, and need none of it)
  LAND_MS: num('flowland', 5000), LAND_WAIT_MS: 1000, LAND_FADE_MS: 350, LAND_GLIDE_MS: 1400, LAND_LEAST_MS: 600, LAND_DROPS: 12,   // a flight of the page (Explore, Finder) that would take longer than this here is cut short: a picture close before its goal, a fade, and the rest as a flight (0 = never)
  QUICK_MS: 120,   // a card that draws the whole city in less (measured behind the loading screen, without the pauses between the parts) always draws all dots, and a side of the picture of all around in one go
  TRI_MS: 3e-6, PX_MS: 4e-6, COVER: .3, GROUP_MS: .35,
  MORE: num('flowmore', 1), MORE_WORK: 9, MORE_CARD: .9, MORE_OLD: -60, MORE_DROP: .15, CRISP: num('flowcrisp', 1) }   // while every picture of the screen comes in time, the next complete picture gets more of the time, step by step up to these (?flowmore=0: never)
const KEY = 'v2-flow-slow'
export function installFlow({ THREE, renderer, scene, camera, lensOf, dpr, waterOf = () => null, main = null, content = () => 0 }) {
  const gl = renderer.getContext(), reversed = !!renderer.capabilities.reversedDepthBuffer, F = () => renderer.__fast, size = new THREE.Vector2(), real = renderer.getDrawingBufferSize
  const stats = { keys: 0, shows: 0, parts: 0, late: 0, keyMs: 0, partsOf: 0, card: 0, work: 0, slow: null, whole: 0, steps: {}, size: [0, 0], faces: 0, faceMs: 0, held: 0, slipped: 0, dropped: 0, why: {}, started: 0, waited: 0, pace: 1 }
  let slow = FLOW.FORCE; try { slow = slow || Date.now() - +localStorage.getItem(KEY) < 3 * 864e5 } catch {}   // (kept with its date: a new driver or a charger may change it)
  const isSlow = () => { slow = true; try { localStorage.setItem(KEY, String(Date.now())) } catch {} }
  // ── is the camera on its way? (one jump is not a flight)
  const last = { p: new THREE.Vector3(), q: new THREE.Quaternion(), t: 0, move: -1e9, run: 0, dts: [] }, mo = { dt: 0, vel: new THREE.Vector3(), quat: new THREE.Quaternion(), have: false }, path = Array.from({ length: 24 }, () => ({ t: -1e9, p: new THREE.Vector3(), q: new THREE.Quaternion() })); let pathN = 0
  // A hand stops for a moment in the middle of a turn: the mode stays on for that time (a whole picture there, .1 s, made the next move late, and so on: 34 stops in one turn).
  let held = 0, touched = -1e9; for (const [k, f] of [['pointerdown', () => { held = performance.now() }], ['pointerup', () => { held = 0; touched = performance.now() }], ['pointercancel', () => { held = 0 }], ['blur', () => { held = 0 }], ['wheel', () => { touched = performance.now() }], ['keydown', () => { touched = performance.now() }]]) addEventListener(k, f, { capture: true, passive: true })
  const hold1 = (now) => held > 0 ? 5000 : now - touched < 1000 ? 450 : FLOW.HOLD_MS
  let ticks = [], tick = 0, heavy = 0, active = false; if (globalThis.__warm) globalThis.__warm.calm = () => performance.now() - last.move > 900
  function wants(now) {
    const dt = now - last.t, d = last.p.distanceTo(camera.position), turn = 1 - Math.abs(last.q.dot(camera.quaternion)), moved = d > 1e-4 || turn > 1e-10 || view.behind || flies
    if (moved) { const far = jumped; last.run = far ? 0 : now - last.move < (slow ? 250 : 2500) ? last.run + 1 : 1; if (!slow && !far && last.run > 1) { if (dt > 200 && dt < 2500) { if (++heavy >= 2) isSlow() } else heavy = 0 } last.move = now; if (far) key.have = false } jumped = false
    // its speed: over the last tenth of a second (from one picture to the next the clock is not exact enough)
    if (last.run <= 1) { pathN = 0; mo.have = false } const h = path[pathN++ % 24]; h.t = now; h.p.copy(camera.position); h.q.copy(camera.quaternion)
    if (pathN > 1) { let a = null; for (let i = 2; i <= Math.min(24, pathN); i++) { a = path[(pathN - i) % 24]; if (now - a.t >= FLOW.PATH_MS) break } mo.dt = now - a.t; if (mo.dt > 0) { mo.vel.copy(camera.position).sub(a.p).multiplyScalar(1 / mo.dt); mo.quat.copy(a.q); mo.have = true } }
    last.p.copy(camera.position); last.q.copy(camera.quaternion); last.t = now
    if (!slow && last.run > 2 && dt < 2000) { last.dts.push(dt); if (last.dts.length >= 4) { const s = last.dts.sort((a, b) => a - b); if (s[1] > FLOW.SLOW_MS) isSlow(); last.dts = [] } }
    stats.slow = slow; stats.step = frameMs; const was = active; active = slow && last.run >= 1 && now - last.move < hold1(now) && F() && F().ready(scene) && built()
    if (was !== active) { if (!active) { endFade(); if (land !== null) unland() } if (stage !== '' && J.face < 0) { stats.why.rest = (stats.why.rest || 0) + 1 } drop() }
    return active
  }
  // ── the size of the drawn picture
  const S = { W: 0, H: 0, SW: 0, SH: 0 }
  function sizes() { real.call(renderer, size); const k = Math.min(1, Math.max(crisp ? 1 : FLOW.SCALE, 1 / dpr())), SW = Math.round(size.x * k), SH = Math.round(size.y * k); if (S.SW !== SW || S.SH !== SH) { S.SW = SW; S.SH = SH; S.W = Math.round(SW * (1 + 2 * FLOW.OVER_X)); S.H = Math.round(SH * (1 + 2 * FLOW.OVER_Y)); if (key.have && past(key.pic, view.V, view.sx, view.sy, view.half, null, 1e8) > FOLLOW.EDGE_PX) key.have = false; drop() } stats.size = [S.W, S.H] }
  // what is being drawn: the next picture of the city (all of S, `wide` times more than the screen sees), or one side of the picture of all around
  const J = { land: false, face: -1, W: 0, H: 0, SW: 0, SH: 0, x: 0, y: 0, fov: 40, aspect: 1, lens: null, q: 1, wide: 1, near: 1, far: 1 }
  // Two lenses. A picture of the same size as the one on the screen is drawn into the same lens (the old picture stays whole until the last step); one of another size into the other lens, and the first one is emptied after the change.
  const rooms = []; let lens = null
  function room(w, h) { let r = rooms.find((x) => x.w === w && x.h === h); if (r === undefined) { r = rooms.find((x) => !(key.have && x.L.done && key.tex === x.L.done.texture)); if (r === undefined) { r = { w, h, L: null }; const own = r; r.L = lensOf({ size: () => [own.w, own.h] }); rooms.push(r) } r.w = w; r.h = h } return r.L }
  let inKey = false; renderer.getDrawingBufferSize = function (t) { return inKey ? t.set(J.W, J.H) : real.call(this, t) }
  // ── one picture of the city, in parts
  const record = () => ({ have: false, eye: new THREE.Vector3(), M: new THREE.Matrix4(), row: new THREE.Vector4(), ground: new THREE.Vector3(), R: new THREE.Vector3(), U: new THREE.Vector3(), F: new THREE.Vector3(), far: 1, pic: picture() })
  const key = record(), side = record(), next = picture()   // key: the picture on the screen; next: the one that is being drawn
  const kp = new THREE.Vector3(), kq = new THREE.Quaternion(), livePos = new THREE.Vector3(), liveQuat = new THREE.Quaternion(), keyProj = new THREE.Matrix4(), vp = new THREE.Matrix4(), inv = new THREE.Matrix4(), tr = new THREE.Matrix4()
  let stage = '', hold = null, gen = null, lists = [], t0 = 0, parts = 0, more = false, doneAt = 0, haste = 1, leadOf = 0, wet = false; let nothing = 0
  let river = [], graph = -1, worldAt = -1e9; const drop = () => { if (river.length > 0) for (const P of river) P.wasOn = false; river = []; stage = ''; hold = null; gen = null; gate.end() }, sp = () => globalThis.__v2speed, NOP = () => {}
  function atKey(fn) {   // the page's own camera stands at the drawn picture's place for the length of a part
    livePos.copy(camera.position); liveQuat.copy(camera.quaternion); const fov = camera.fov, aspect = camera.aspect, close = camera.near, wide = camera.far; camera.position.copy(kp); camera.quaternion.copy(kq); camera.updateMatrixWorld(true); inKey = true
    camera.fov = J.fov; camera.near = J.near; camera.far = J.far; if (J.face < 0) camera.setViewOffset(J.SW, J.SH, J.x, J.y, J.W, J.H); camera.aspect = J.aspect; camera.updateProjectionMatrix()   // (the lens of its start: a boost, or a way down to the street, changes it on the way. setViewOffset puts an aspect of its own: J.SW / J.SH is narrower than what aim() reckons with)
    try { fn() } finally { inKey = false; camera.clearViewOffset(); camera.fov = fov; camera.aspect = aspect; camera.near = close; camera.far = wide; camera.updateProjectionMatrix(); camera.position.copy(livePos); camera.quaternion.copy(liveQuat); camera.updateMatrixWorld(true) }
  }
  // what the next thing costs on the card (a guess from its triangles and its size on the screen, made better by what the parts really took)
  function cost(n) { let px = J.W * J.H * .5; if (n.i >= 0 && !n.all) { const r = F().girth(n.i), a = r / Math.max(n.far, r) * (J.SH / 2) / tan; px = Math.min(px, Math.PI * a * a * FLOW.COVER) } else if (n.i < 0) px = 0; if (n.x === null) return 0; return ((n.i < 0 ? FLOW.GROUP_MS : .004) + n.tris * FLOW.TRI_MS + px * FLOW.PX_MS) * (T === null ? unit : n.x.lc || 1) }
  let tan = 1, unit = 1, guessed = 0, budget = 8, frameMs = 16.7, calm = 500, hasteSum = 0, hasteN = 0, boost = 0, boostTop = 1, crisp = false, crispN = 0, crispEnds = 0
  // A picture that is moved too far tears at the edges of near towers. So a fast camera gets its next picture sooner, up to all of it in one go: `calm` = the time that one takes without haste
  function hurry() { if (!mo.have || !(mo.dt > 0)) return 1; const px = mo.vel.length() * (S.SH / 2) / tan / Math.max(40, camera.position.y * .7); return Math.min(FLOW.RUSH, px * calm / (2 * FLOW.TEAR_PX)) }
  const T = gl.getExtension('EXT_disjoint_timer_query_webgl2'), asked = []
  const timed = (guess, things, fn) => { if (T === null || asked.length > 12) return fn(guess, things); const q = gl.createQuery(); gl.beginQuery(T.TIME_ELAPSED_EXT, q); try { fn(guess, things) } finally { gl.endQuery(T.TIME_ELAPSED_EXT) } asked.push({ q, guess, things, stage: now1 }) }
  let now1 = ''
  function answers() { while (asked.length > 0 && gl.getQueryParameter(asked[0].q, gl.QUERY_RESULT_AVAILABLE)) { const a = asked.shift(), ms = gl.getQueryParameter(a.q, gl.QUERY_RESULT) / 1e6; gl.deleteQuery(a.q); if (gl.getParameter(T.GPU_DISJOINT_EXT)) continue
      const s = stats.steps[a.stage] ||= [0, 0, 0]; s[0]++; s[1] += ms; s[2] = Math.max(s[2], ms); if (a.guess.ms > .5 && a.things.length > 0) { const k = Math.pow(Math.min(3, Math.max(.33, ms / a.guess.ms)), .4); for (const x of a.things) x.lc = Math.min(most, Math.max(.05, (x.lc || 1) * k)) } } }   // (the clock of the card counts what other programs do in that time too: never more than three times what was measured behind the loading screen)
  // How long does a picture take here? `full`: with all its dots. Most of that goes with the number of dots (AMD Radeon in a laptop: 460 ms with 2.2 million, 120 with .6), some of it does not.
  let full = 0, still = 0; const times = [], takes = (q = J.q) => full > 0 ? still + (full - still) * q * q : 300, STEPS = [1, .84, .71, .59, .5, .42, .35, .3]
  function took(q, ms) { if (times.length > 1) ms = Math.min(ms, 3 * takes(q)); times.push([q * q, ms]); if (times.length > 8) times.shift(); const n = times.length; let x = 0, y = 0, xx = 0, xy = 0; for (const [a, b] of times) { x += a / n; y += b / n } for (const [a, b] of times) { xx += (a - x) * (a - x); xy += (a - x) * (b - y) }
    const k = xx > .04 ? Math.max(.1 * y, Math.min(y / x * .9, xy / xx)) : .6 * y / Math.max(.2, x); still = Math.max(20, y - k * x); full = still + k; stats.full = full; stats.still = still }
  // So a picture for a fast move gets as many dots as this card can draw in KEY_MS; one for a slow move, or for a camera at rest, all of them. (.45 for each point of the page, one way, is the least)
  // Dec 25: on a strong card a complete picture came only 3 to 7 times a second while something moved, though it can be drawn 20 times: every part was as small as a weak card needs it, and until the picture on the
  // screen was 140 ms old nothing hurried. What slides in between is what one sees: light on glass that lags, slices behind a near house, cars in jumps. Now the share grows while the screen's own pictures come in
  // time (all of it after 1.5 s) and falls at once when one is late; a level that was too much is tried again only slowly. A weak card stays where it was
  const workMs = () => FLOW.WORK_MS + (FLOW.MORE_WORK - FLOW.WORK_MS) * boost, oldMs = () => FLOW.OLD_MS + (FLOW.MORE_OLD - FLOW.OLD_MS) * boost, cardOf = () => FLOW.CARD + (FLOW.MORE_CARD - FLOW.CARD) * boost
  function boosted(dt) { if (!(FLOW.MORE > 0)) { boost = 0; return } if (dt >= 200) return; if (dt > frameMs * 1.5) { boostTop = Math.max(0, Math.min(boostTop, boost - .03)); boost = Math.max(0, boost - FLOW.MORE_DROP) } else { boostTop = Math.min(FLOW.MORE, boostTop + .003); boost = Math.min(boostTop, boost + .016) } stats.more = boost
    // with all of the share for 3 s the moving picture gets all its dots too (fine lines are calmer); it goes back when the share stays low, and after two times back it stays so
    crispN = crisp ? (boost < .3 ? crispN + 1 : 0) : (boost > .95 && crispEnds < 2 && FLOW.CRISP ? crispN + 1 : 0); if (crispN > (crisp ? 60 : 180)) { if (crisp) crispEnds++; crisp = !crisp; crispN = 0 } stats.crisp = crisp }
  const heavyCard = () => !quick() && full > 250   // here one part a picture of the screen would take too many of them: the page may work longer for it when the picture gets old
  let busy = false   // (other programs use this card too, or the processors: for that time it is no quick one)
  const quick = () => !busy && !!stats.first && stats.first[stats.first.length - 1] < FLOW.QUICK_MS
  // The latest end. Each stage has its place in the time of a picture; when it is behind that, the next ones come in the same picture of the screen, and a part holds as many things as it takes to be ready in time
  const PLAN = { world: .1, mirror: .3, hooks: .34, open: .42, shadow: .5, draw: .92, post: 1 }, count = { mirror: 0, draw: 0 }, were = { mirror: 0, draw: 0 }; let gap = 16.7, given = 0
  // the wheel (or a pinch): how fast does the wanted camera go up now? (parts of its height in a ms; 0 = it does not, or a flight of the page does it)
  const ys = [], rolls = () => { if (flies || ys.length < 2) return 0; const a = ys[0], b = ys.find((x) => a.t - x.t >= 80) || ys[ys.length - 1], d = Math.log((a.y + FOLLOW.SKY) / (b.y + FOLLOW.SKY)); const v = d / Math.max(16, a.t - b.t); return Math.abs(d) < .05 || Math.abs(v) < FLOW.CLIMB_FROM ? 0 : v }
  const climbs = () => !flies && key.have && (rolls() !== 0 || view.climbs(key.pic))   // (the wheel turns, or it has gone further up or down than the picture on the screen can show)
  const endMs = () => climbs() ? FLOW.CLIMB_MS : flies ? Math.max(500, Math.min(FLOW.FLY_END_MS, FLOW.OLDEST_MS - t0 + key.t0)) : FLOW.END_MS   // (a flight of the page has time: its way is known, so its picture is taken far ahead, and what the eye sees there is a stop. A hand waits for its picture)
  const late = () => J.face < 0 && (performance.now() - t0 > endMs() || view.stand > FOLLOW.STAND_MS), behind = () => J.face < 0 && (late() || !flies && performance.now() - t0 > PLAN[stage] * Math.min(endMs(), FLOW.END_MS))
  // ... but no such part may stop the page: perThing = ms that one thing took lately, all in all, in the big parts
  const gaps = []; let perThing = 0, sumMs = 0, sumOf = 0, lastN = 0, walls = 0
  const cap = () => perThing > 0 ? Math.max(flies ? 100 : 300, (flies ? FLOW.FLY_STOP_ALL_MS : FLOW.STOP_ALL_MS) / perThing) : 1e9
  const urgent = () => J.face >= 0 && (view.stand > 0 || view.behind && Math.abs(view.turning(performance.now())) > .3)   // (a side of the room that a turn is waiting for is drawn in as few goes as the page can bear)
  const due = () => J.face >= 0 ? (urgent() ? cap() : 0) : count[stage] === undefined ? 0 : Math.min(cap(), late() ? Math.ceil(Math.max(were[stage], 300) / FLOW.GOES) : (were[stage] - count[stage]) / Math.max(1, (PLAN[stage] * endMs() - performance.now() + t0) / gap))
  function dots(k) { const up = climbs(); if (quick() && !(up && full > 220)) return 1; const ms = up ? FLOW.CLIMB_MS * .5 : Math.max(flies ? FLOW.FLY_MS : FLOW.KEY_MS, view.behind ? 0 : FLOW.BLUR_PX / Math.max(1e-6, rush())), least = (up ? FLOW.CLIMB_LEAST : flies && stats.pace > .97 ? .6 : FLOW.LEAST) / (k * dpr()); if (!(full > ms * 1.25)) return full > ms && J.q < 1 ? J.q : 1
    if (takes(least) > .75 * full) return 1; const q = Math.sqrt(Math.max(.01, (ms - still) / (full - still)));   // (fewer dots would not make it faster here)
    let r = STEPS.find((s) => s <= q * 1.08) || STEPS[STEPS.length - 1]; if (Math.abs(STEPS.indexOf(r) - STEPS.indexOf(J.q)) === 1 && Math.abs(q / J.q - 1) < .2) r = J.q; return Math.min(1, Math.max(least, r)) }
  // points of the page in a ms that things move on the screen now: by the turn and by the way of the last tenth of a second
  function rush() { if (flies) return flight; if (hand.length > 1) { const a = hand[0], b = hand.find((x) => a.t - x.t >= 80) || hand[hand.length - 1], d = a.t - b.t; if (d > 0 && !same(a.p, b.p)) return (apart(a.p, b.p) + off(a.p, b.p) / Math.max(40, a.p.y * .7)) * view.half / view.sy / d } return 0 }
  function start(now, update, at = null) {
    sizes(); camera.updateMatrixWorld(); kp.copy(camera.position); kq.copy(camera.quaternion); tan = Math.tan(camera.fov * Math.PI / 360)
    const q = at === null ? dots(S.SW / size.x) : at.dots || 1, ms = flies && view.route > 1
      ? Math.max(takes(q), Math.min(340,.93*between))
      : takes(q), mid = Math.min(FLOW.LEAD_MS, 1.5 * ms); let wide = FOLLOW.NORMAL, low = FLOW.LOW   // (it is shown from its end until the next one's end)
    // where will the camera be then? A flight of the page knows it exactly (api.ahead); a hand on the mouse goes on as it goes now, a little and only while it is even
    if (at !== null) { leadOf = at.lead; kp.copy(at.p); kq.copy(at.q); wide = at.wide || wide }
    else { const all = fill.can() ? fill : null; let r = null
      if (api.ahead !== null && !view.behind && api.ahead(now, kp, kq)) {   // its place when this picture is ready (or as far as it gets with the one on the screen), and from there until the next one is
        // A rising viewpoint needs room at both edges of the image. Keep
        // the same render size and vignetting used by the hand controls.
        if (view.route > 1 && !Q.has('flowlow')) low = .68
        const on = (t) => { api.ahead(now + t, aP, aQ); return poseOf(aP, aQ, pose()) }, end = key.have ? gets((t) => view.may(key.pic, on(t), all, view.V), ms) : 0
        r = aimWay(view, key.pic, all, [-.2 * end, 0, .25 * ms, .5 * ms, .75 * ms, ms].map((k) => on(end + k)), misses > 0,
          view.route > 1 && flight > .75 ? [1.31, 1.45, FOLLOW.WIDE] : undefined, low); leadOf = end + Math.max(0, r.n - 1) * .25 * ms }
      else { leadOf = key.have && mo.have && !view.behind && hand.length > 1 ? mid : 0; copy(P1, view.W); if (leadOf > 0) handAhead(P1, hand, now, mid, view.sy)
        const up = rolls(); if (up !== 0) P1.y = Math.max(P1.y * Math.min(FOLLOW.LEAD_HIGH, Math.max(1 / FOLLOW.LEAD_HIGH, Math.exp(up * ms))), Math.min(P1.y, floor))   // (it will go on: a step further, but never under a roof)
        r = aim(view, key.pic, all, P1, undefined, low)
        if (given > 0 && key.have && !whole(all, view.V)) { planned(next, r, low); if (!view.fits(next, key.pic, view.V) || none(view.V)) { leadOf = 0; r = { at: copy(P1, view.V), wide: FOLLOW.NORMAL } } }   // (the last one was given up: this one has to be good. It shows the place of the screen too, and the shown camera does not leave it)
        // the hand is quick: a wider picture, so that its next part of the way is in it (as many dots, so it costs little more)
        if (all !== null && hand.length > 2) { const h = hand.find((x) => now - x.t > 90) || hand[hand.length - 1], v = apart(h.p, hand[0].p) / Math.max(30, hand[0].t - h.t); r.wide = Math.max(r.wide, Math.min(1.5, FOLLOW.NORMAL + v * ms / Math.atan(view.sx))) } }
      wide = r.wide; toCamera(r.at, kp, kq) }
    J.face = -1; J.land = at !== null && at.land === true; J.q = q; J.W = Math.round(S.W * J.q); J.H = Math.round(S.H * J.q); if (J.land && J.W === key.W && J.H === key.H) J.W -= 2; J.lens = room(J.W, J.H); J.SW = Math.round(wide === FOLLOW.NORMAL ? S.SW * J.q : J.W / wide); J.SH = Math.round(wide === FOLLOW.NORMAL ? S.SH * J.q : J.H / (1 + (wide - 1) * .85)); J.x = -(J.W - J.SW) / 2; J.y = -Math.round((J.H - J.SH) * (1 - low)); J.fov = camera.fov; J.aspect = camera.aspect; J.near = camera.near; J.far = camera.far; J.wide = wide; waits = 0
    atKey(() => picOf(next, camera.matrixWorld, camera.projectionMatrix, J.W, J.H)); next.near = nearOf(key.pic); count.mirror = count.draw = 0
    t0 = performance.now(); parts = 0; stage = 'world'; hold = null; gate.open = true; stats.started++; const p = camera.position.clone(), t = camera.quaternion.clone(); camera.position.copy(kp); if (J.land) { camera.quaternion.copy(kq); camera.updateMatrixWorld() } try { update() } finally { camera.position.copy(p); if (J.land) { camera.quaternion.copy(t); camera.updateMatrixWorld() } }
    if (at === null && walls === 0 && t0 - doneAt < 2000) piecesMs += (t0 - doneAt - piecesMs) * .3
  }
  const planned = (N, r, low) => { setPicture(N, r.at, view.sx * r.wide, view.sy * (1 + (r.wide - 1) * .85), 0, -(low - .5) * 2 * view.sy * (r.wide - 1) * .85, 1, 1); N.near = nearOf(key.pic) }
  // things of a list drawn while time is left; true = the list is at its end
  function some(cam, all, more) { const g = { ms: 0 }, L = [], c0 = performance.now(), least = all ? 0 : due(), atMost = all ? 1e9 : cap(), admit = all ? 0 : flies ? 2 * FLOW.ADMIT_MS : late() ? 80 : behind() ? 30 : FLOW.ADMIT_MS; let end = false, n = 0
    if (gen !== null) gen.again()
    timed(g, L, () => { for (;;) { if (gen === null) { if (lists.length === 0) { end = true; return } gen = F().parts(lists.shift(), scene, cam) }
      const q0 = LOG ? performance.now() : 0, r = gen.next(); if (LOG && before !== null) { const d = performance.now() - q0; if (d > 12) stats.long.push([now1, d | 0, before.i, before.tris | 0, before.x && before.x.o ? before.x.o.name || before.x.o.parent?.name || '?' : 'joined']) } if (LOG) before = r.done ? null : { i: r.value.i, tris: r.value.tris, x: r.value.x }; if (r.done) { gen = null; continue }
      const c = cost(r.value); if (!all && FLOW.ADMIT_MS > 0 && r.value.x === null && performance.now() - c0 > admit) return
      if ((sent += c) > 60) { sent = 0; gl.flush() }   // (a whole picture in one go: some smaller jobs for the card, so that the computer can do something between them)
      if (n >= atMost) return
      if (!all && (n >= least || n > 60 && performance.now() - c0 > (flies ? FLOW.FLY_STOP_MS : FLOW.STOP_MS) && performance.now() - t0 < 3 * endMs()) && g.ms > 0 && (g.ms + c > budget * haste || performance.now() - c0 > workMs() * (haste > FLOW.HASTE || heavyCard() ? haste : Math.min(haste, 2)))) return
      n++; if (count[stage] !== undefined) count[stage]++; g.ms += c; if (r.value.x) L.push(r.value.x) } })
    lastN += all ? 0 : n; if (all) guessed += g.ms; else part += g.ms; return end }
  let part = 0, sent = 0, most = 12, sumG = 0, sumT = 0, sumN = 0, learned = 0
  const LOG = Q.has('flowlog'); let before = null; stats.long = []; stats.ages = []
  // Did something else draw the city between two parts of a picture? Then three.js has filled the list of its things anew, for another camera: the rest of the picture would come from a foreign list
  const taken = () => hold !== null && hold.ready && hold.turn !== hold.list.turn && (stats.taken = (stats.taken || 0) + 1) > 0
  const listsOf = (l) => [l.opaque, l.transmissive, l.transparent].filter((x) => x.length > 0)
  const STEP = {
    world() { const now = performance.now(); if (J.face < 0 || graph !== sp().graph || now - worldAt > 1500) { F().world(); worldAt = now } graph = sp().graph; const w = waterOf(); river = []; if (w && w.look) { w.look(camera, river); w.looked = true } wet = river.length > 0; stage = river.length > 0 ? 'mirror' : 'hooks'; hold = null },
    mirror(all) { const P = river[0], w = waterOf(), mc = P.mirrorCam; let end = false; w.enter(P); try {
        if (hold === null) { hold = { camera: mc, ready: false }; renderer.hold = hold; try { renderer.setRenderTarget(P.rt); renderer.render(scene, mc) } finally { renderer.hold = null } hold.turn = hold.ready ? hold.list.turn : 0; lists = hold.ready ? listsOf(hold.list) : []; gen = null; more = false; if (!hold.ready) end = true; else if (!all) return true }
        if (!end) renderer.goOn(hold, (p) => { if (!more) { p.shadow(); p.open(); more = true } end = some(mc, all, true); if (end) p.shut() })
      } finally { w.leave(P) }
      if (end) { river.shift(); hold = null; if (river.length === 0) stage = 'hooks' } return true },
    hooks() { scene.onBeforeRender(renderer, scene, camera, null); hold = { camera, ready: false }; stage = 'open' },
    open() { const fresh = sp().graph === graph, h = scene.onBeforeRender, m = scene.matrixWorldAutoUpdate; renderer.hold = hold; scene.onBeforeRender = NOP; if (fresh) scene.matrixWorldAutoUpdate = false; try { J.lens.render() } finally { renderer.hold = null; scene.onBeforeRender = h; scene.matrixWorldAutoUpdate = m } if (!hold.ready) { away1('not ready'); return } hold.turn = hold.list.turn; keyProj.copy(camera.projectionMatrix); lists = listsOf(hold.list); stage = 'shadow' },
    shadow() { renderer.goOn(hold, (p) => p.shadow()); stage = 'draw'; gen = null; more = false },
    draw(all) { const pass = hold.list && hold.list.opaque.__pass; if (pass) pass.hurry = !all && !flies && late(); renderer.goOn(hold, (p) => { if (!more) { p.open(); more = true } if (some(camera, all)) stage = 'post' }); return true },
    post(all) { if (J.face < 0 && !all && !fits()) return true; renderer.goOn(hold, (p) => p.shut()); timed({ ms: 0 }, [], () => J.lens.post()); if (J.face < 0) { finish(); if (!all) coverClimb() } else finishFace() } }
  // The next picture is ready to take the place of the one on the screen. Does it show what the screen shows now? If not, the camera is still on its way there (then it waits for some pictures
  // of the screen), or the hand turned back: then the old one is the better one, and a new one is begun.
  let waits = 0, misses = 0, leap = null, piecesMs = 0, between = 0; const P4w = pose()
  function fits() {
    if (!key.have || J.land) return true; const V = view.V, half = view.half, all = fill.can() && fill.ok(V) ? fill : null
    // A partial panorama can only fill directions it actually contains.
    // A matching percentage of screen overlap may mean different edges.
    if (!flies && !whole(all, V) && past(next, V, view.sx, view.sy, half, all?.sees || null, 1e8) > FOLLOW.EDGE_PX + 1) {
      // Wait for a frame drawn around the current pose instead of replacing a safe view.
      if (!given && past(key.pic, V, view.sx, view.sy, half, all?.sees || null, 1e8) <= FOLLOW.EDGE_PX + 1) {
        away1('missing side')
        return false
      }
    }
    const reaches = flies || view.may(next, V, all) || off(next.at, V) <= off(key.pic.at, V)
    // Up or down (the wheel): one that lies further on the way is always the better one. Where the shown camera is not yet so far that it can be moved there, it makes the small rest of the step at once
    if (climbs() && (next.at.y - V.y) * (view.W.y - V.y) >= 0 && Math.abs(next.at.y - view.W.y) < Math.abs(key.pic.at.y - view.W.y) && share(next, V) > .7) { if (reaches && view.may(next, V, all)) return true
      for (let i = 1; i <= 8; i++) if (view.may(next, mix(P2, V, next.at, i / 8), all)) { leap = copy(P4w, P2); stats.leaps = (stats.leaps || 0) + 1; return true } }
    if (reaches && (all !== null ? share(next, V) >= share(key.pic, V) - .1 : past(next, V, view.sx, view.sy, half, null, 1e8) <= FOLLOW.EDGE_PX + 1 || past(key.pic, V, view.sx, view.sy, half, null, 1e8) > FOLLOW.EDGE_PX + 1)) return true
    // The new one is not measured yet, so its edge is only guessed. Where the old one, guessed in the same way, shows no more, and its eye is further away, the new one is better (24 Dec: the first picture of the flight was ready, and lay a second behind the door)
    if (off(next.at, V) <= off(key.pic.at, V) && past(next, V, view.sx, view.sy, half, null, 1e8) <= edgeOf(key.pic, V) + 1) return true
    // The shown camera stands at the edge of the old picture, and the new one shows the place where the hand wants to go: it is the better one. What it does not show of the way there, the picture of all around shows; and where there is
    // none, the shown camera makes one step into the new picture (24 Dec: such pictures were thrown away as "shows less", and a turn stood still for .9 s while a good picture of its end was there)
    if (view.behind && !flies && share(next, view.W) > share(key.pic, view.W) + .1) { if (all !== null && view.may(next, V, all)) return true
      if (view.stand > FLOW.LEAP_MS) for (let i = 1; i <= 8; i++) if (view.may(next, mix(P2, V, view.W, i / 8), all)) { leap = copy(P4w, P2); stats.leaps = (stats.leaps || 0) + 1; return true } }
    // the way of the shown camera is at its end with the old picture, and the new one was taken nearer to it: it goes on. What it does not show at the side, the whole room shows (thrown away, it stood for .8 s until the next one)
    if (!flies && view.behind && whole(all, V) && (view.stand > 0 || off(V, view.W) > V.y * .08) && share(next, V) > .35 && off(next.at, V) < off(key.pic.at, V)) return true
    const now = performance.now(); if (waits === 0) waits = now; stats.waited++   // (a flight comes there for certain: it goes at full speed now)
    // (the second one in a row is taken; is its place too far off, the shown camera goes there, so that it stands where its picture was made)
    if ((all !== null || !reaches) && !flies) { if (given > 0) { const plain = FLOW.NOBACK && apart(V, view.W) < .06; if (!reaches && !(plain && off(next.at, V) <= off(key.pic.at, V) * 1.05 + .5)) {
      // (25 Dec: made at nearly the same place as the old one, it was "too far off" by a hair, and the shown camera went back 39 m for one picture, at the beginning of a climb with the wheel. Such a one is taken where the camera stands.
      // One that lies behind the camera, seen from where the hand goes, or past the place where the hand wants to be (a climb to 900 m stood at 1125 m for a moment), is thrown away up to three times: the next one is made on the way. Only while the view does not turn: a turn needs each picture, on a slow card the whole screen was soft without it)
      if (plain && given < 4 && now - key.t0 < 1500) { const W = view.W, wx = W.x - V.x, wy = W.y - V.y, wz = W.z - V.z, w2 = wx * wx + wy * wy + wz * wz, k = w2 > .01 ? ((next.at.x - V.x) * wx + (next.at.y - V.y) * wy + (next.at.z - V.z) * wz) / w2 : 0
        if (k <= 0 || k > 1.05) { stats.noback = (stats.noback || 0) + 1; away1(k <= 0 ? 'behind' : 'past'); return false } }
      leap = copy(P4w, next.at); stats.leaps = (stats.leaps || 0) + 1 } return true } away1(reaches ? 'shows less' : 'elsewhere') } else if (now - waits > (!flies ? 60 : stood > 150 ? 0 : 400)) { misses++; away1('not there') } return false }
  const edgeOf = (K, V) => { const g = K.grid, n = K.near; K.near = nearOf(K); K.grid = null; const r = past(K, V, view.sx, view.sy, view.half, null, 1e8); K.grid = g; K.near = n; return r }
  const away1 = (why) => { given++; stats.inRow = Math.max(stats.inRow || 0, given);   // (how many one after the other: a picture that is thrown away must be followed by one that is shown. 24 Dec: two rules threw away every new picture for ever, and the city stood still)
    stats.dropped++; stats.why[why] = (stats.why[why] || 0) + 1; drop() }
  // which share of the screen does a picture show?
  function share(K, p) { const a = axesOf(p), k = K.ax; let n = 0; for (let i = 0; i < 9; i++) for (let j = 0; j < 7; j++) { const u = (i / 4 - 1) * view.sx, v = (j / 3 - 1) * view.sy, x = a[6] + a[0] * u + a[3] * v, y = a[7] + a[1] * u + a[4] * v, z = a[8] + a[2] * u + a[5] * v, w = k[6] * x + k[7] * y + k[8] * z
      if (w > 1e-3 && Math.abs((k[0] * x + k[1] * y + k[2] * z) / w - K.cx) < K.tx && Math.abs((k[3] * x + k[4] * y + k[5] * z) / w - K.cy) < K.ty) n++ } return n / 63 }
  // fits() estimates depth before postprocessing. The composite reuses
  // the previous depth grid until the new asynchronous readback arrives.
  // Check that same grid on the handoff frame. Advance only as far as
  // needed along the ongoing climb and never go beyond the requested pose.
  function coverClimb() {
    const K = key.pic, V = view.V, W = view.W
    if (flies || !view.behind || !K.grid || W.y <= V.y || K.at.y <= V.y) return
    const from = leap || V
    if (from.y >= W.y) return
    const covered = p => {
      const sides = fill.can() && fill.ok(p) ? fill.sees : null
      return past(K, p, view.sx, view.sy, view.half, sides, FOLLOW.EDGE_PX) <= FOLLOW.EDGE_PX
    }
    if (covered(from)) return
    const limit = Math.min(1, (K.at.y - from.y) / (W.y - from.y), (from.y + FOLLOW.SKY) * .15 / (W.y - from.y))
    if (limit <= 0) return
    const at = k => mix(P2, from, W, k, 0)
    if (!covered(at(limit))) return
    let lo = 0, hi = limit
    for (let i = 0; i < 8; i++) {
      const mid = (lo + hi) / 2
      if (covered(at(mid))) hi = mid
      else lo = mid
    }
    leap = copy(P4w, at(hi))
    stats.climbCorrections = (stats.climbCorrections || 0) + 1
  }
  function finish() { const was = J.land && land !== null ? stays() : null, since = performance.now() - doneAt; if (since < 4000) between += (Math.min(since, 3 * takes()) - between) * (between > 0 ? .3 : 1); misses = given = 0; were.draw = count.draw; if (count.mirror > 0) were.mirror = count.mirror; stage = ''; hold = null; gate.end(); stats.keys++; stats.wide = J.wide; stats.dots = J.q; took(J.q, performance.now() - t0); stats.partsOf = parts; doneAt = performance.now(); const ms = lastMs = doneAt - t0; if (hasteN > 0) calm += (Math.min(1200, ms * hasteSum / hasteN) - calm) * .4; hasteSum = hasteN = 0; stats.calm = calm; key.t0 = t0; key.lead = leadOf; if (LOG) stats.ages.push([ms | 0, leadOf | 0, wet ? 1 : 0, 0, 0]); stats.keyMs = stats.keyMs ? stats.keyMs + (ms - stats.keyMs) * .3 : ms; busy = stats.keyMs > (busy ? 180 : 270) || ms > 400
    seen(key, camera.matrixWorld, keyProj); key.W = J.W; key.H = J.H; if (lens !== J.lens) { const old = lens; lens = J.lens; if (was !== null) was.lens = old; else if (old !== null) old.free() } key.tex = lens.done.texture; key.depth = lens.full.depthTexture; const g = key.pic.grid; picOf(key.pic, camera.matrixWorld, keyProj, J.W, J.H); key.pic.grid = was === null ? g : null; measure(); if (was !== null) landed(was) }   // (until it is measured, the last one's distances count)
  // the page's own last picture, drawn whole for the screen: a flight begins with it
  const shows = (at) => (eye, proj) => { view.sy = Math.tan(camera.fov * Math.PI / 360); view.sx = view.sy * camera.aspect; view.half = innerHeight / 2; picOf(P0, eye, proj, 1, 1); return past(P0, at, view.sx, view.sy, view.half, null, 1e8) <= FOLLOW.EDGE_PX && off(P0.at, at) < Math.max(1, at.y * .02) }, P0 = picture()
  function begin(at = null) { const k = main ? main.keep(shows(at || poseOf(camera.position, camera.quaternion, P3))) : null; if (k === null) return false; seen(key, k.eye, k.proj); key.W = k.W; key.H = k.H; key.tex = k.texture; key.depth = k.depth; key.t0 = performance.now(); key.lead = 0; picOf(key.pic, k.eye, k.proj, k.W, k.H); measure(); stats.begun = (stats.begun || 0) + 1; return true }
  function seen(key, eye, proj) { const inverse = tr.copy(eye).invert(), e = inv.copy(vp.multiplyMatrices(proj, inverse)).invert().elements, m = eye.elements, pm = proj.elements, cy = m[13]
    key.row.set(e[3], e[7], e[11], e[15]); key.far = camera.far; key.M.copy(proj).multiply(tr.copy(eye).setPosition(0, 0, 0).invert()); key.eye.set(m[12], m[13], m[14]); key.R.set(m[0], m[1], m[2]).multiplyScalar(1 / pm[0]); key.U.set(m[4], m[5], m[6]).multiplyScalar(1 / pm[5])
    key.F.set(-m[8], -m[9], -m[10]).addScaledVector(key.R, pm[8]).addScaledVector(key.U, pm[9]); if (cy > 1e-3) key.ground.set(-key.R.y / cy, -key.U.y / cy, -key.F.y / cy); else key.ground.set(0, 0, 0)
    key.have = true }
  // ── the camera of the screen (opus/follow.js)
  const view = follower(), P1 = pose(), P2 = pose(), P3 = pose(), P4 = pose(), E1 = new THREE.Euler(), Q1 = new THREE.Quaternion(), M1 = new THREE.Matrix4(), hand = [], wantP = new THREE.Vector3(), wantQ = new THREE.Quaternion(), leftP = new THREE.Vector3(), leftQ = new THREE.Quaternion(), aP = new THREE.Vector3(), aQ = new THREE.Quaternion(), P0w = pose()
  const poseOf = (p, q, o) => { E1.setFromQuaternion(q, 'YXZ'); o.x = p.x; o.y = p.y; o.z = p.z; o.yaw = E1.y; o.pitch = E1.x; o.roll = E1.z; return o }, toCamera = (o, p, q) => { p.set(o.x, o.y, o.z); q.setFromEuler(E1.set(o.pitch, o.yaw, o.roll, 'YXZ')) }
  const axesOf = (p) => { M1.makeRotationFromEuler(E1.set(p.pitch, p.yaw, p.roll, 'YXZ')); const e = M1.elements; return [e[0], e[1], e[2], e[4], e[5], e[6], -e[8], -e[9], -e[10]] }
  function picOf(o, eye, proj, w, h) { const e = proj.elements; Q1.setFromRotationMatrix(eye); setPicture(o, poseOf(aP.setFromMatrixPosition(eye), Q1, P4), 1 / e[0], 1 / e[5], e[8] / e[0], e[9] / e[5], w, h) }
  let floor = 0, left = false, jumped = false, seenAt = 0, wholes = -1, flies = false, opening = false, flight = 0, stood = 0
  // at the top of each picture of the screen: the page's camera is the wanted one again. (Somebody put it elsewhere in the meantime: that is a jump, not a way to go)
  // A new key frame can suddenly unlock the entire path after the last one
  // only covered a few metres. Accelerate back to normal instead of jumping
  // from a standstill to full speed in a single frame.
  let flightEase = null, flightRate = 1
  function regain(now = performance.now(), map = null) {
    // the usual time from one picture of the screen to the next, learned while the city stands still or the loading screen is up (a Mac on battery has 33 ms)
    const d = now - tick; tick = now; if (!active && d > 5 && d < 100) { ticks.push(d); if (ticks.length >= 40) { frameMs = Math.max(16.7, Math.min(34, ticks.sort((a, b) => a - b)[4])); ticks = [] } }
    // the computer stood still, or the page was hidden: a flight of the page does not go on in that time (before the page moves it: it would be at its end). Its clock never goes past now
    const E = map !== null && slow && !opening ? map.ease : null; if (E) { const lost = now - Math.max(seenAt, Math.min(E.t0, now)) - (E.data?.introLeg ? 75 : FLOW.HOP_MS); if (lost > 0) { E.t0 = Math.min(now, E.t0 + lost); stats.slipped += lost } }
    if (!left) return; left = false; if (camera.position.equals(leftP) && camera.quaternion.equals(leftQ)) { if (view.behind) { camera.position.copy(wantP); camera.quaternion.copy(wantQ); camera.updateMatrixWorld() } } else jumped = true }
  // after hand, keys and flights have moved the camera: the camera of the screen. true = it is still on its way
  function follow(now, moved, map, hands = globalThis.__v2?.controls) {
    const real = opening || seenAt === 0 ? 16 : now - seenAt, dt = Math.min(250, real); seenAt = now; wantP.copy(camera.position); wantQ.copy(camera.quaternion); const w = poseOf(wantP, wantQ, P0w);
    view.sy = Math.tan(camera.fov * Math.PI / 360); view.sx = view.sy * camera.aspect; view.half = innerHeight / 2
    if (moved || view.behind) { hand.unshift({ t: now, p: copy(pose(), w) }); while (hand.length > 2 && now - hand[hand.length - 1].t > 250) hand.pop() } else hand.length = 0
    if (jumped) ys.length = 0; ys.unshift({ t: now, y: w.y }); while (ys.length > 2 && now - ys[ys.length - 1].t > 160) ys.pop(); floor = hands && hands.altFloor > 0 ? hands.altFloor : 0
    const V = view.V, all = fill.can() ? fill : null, E = map && api.ahead !== null ? map.ease : null; flies = false
    if (E === null) { stood = 0; stats.pace = 1 }
    if (land !== null && (E !== land.E || !slow || jumped)) unland()
    if (opening) { opening = false; if (E && slow && key.have) { jumped = false; E.t0 = now; map.step(now); wantP.copy(camera.position); wantQ.copy(camera.quaternion); poseOf(wantP, wantQ, w); view.jump(w) } }   // (the opening flight starts with its first picture on the screen, not while the loading screen still goes)
    if (E || !slow || jumped) untie()
    if (!slow || jumped) { view.jump(w); if (jumped && key.have && past(key.pic, w, view.sx, view.sy, view.half, null, 1e8) > FOLLOW.EDGE_PX) key.have = false; keepLeft(); return false }
    if (!active && (moved || view.behind)) {   // the first moment of a move: it starts with the picture that is on the screen (sharp, no wider than the screen: good when there is one of all around too), or with the last one of the last move
      const own = key.have && view.may(key.pic, V, null); if (!own || all !== null && all.ok(V) && main !== null && main.lastAt() > key.t0) { if (!begin(V) && !own) key.have = false } }
    if (E && key.have && land === null && tooLong(E, now)) toLand(E, now)
    // The opening route is known. Take advantage of the extra image
    // coverage at altitude while retaining the shader limit and all edge tests.
    view.route = E?.data?.introLeg && key.have && V.y > 160
      ? 1.85 + .4 * Math.max(0, Math.min(1,(V.y - 255)/130)) : 1
    view.high = E && key.have ? 1e9 : FOLLOW.HIGH   // (a flight of the page keeps to what its things allow)
    const T = Math.min(takes(), (E && key.have ? FLOW.FLY_END_MS : climbs() ? FLOW.CLIMB_MS : FLOW.END_MS) + 200), rest = land !== null ? Math.max(200, land.end - now) : stage !== '' && J.face < 0 ? Math.max(16, T - (now - t0)) : T; let slipped = false
    if (E && key.have) { flies = true; api.ahead(now, aP, aQ); poseOf(aP, aQ, P2); api.ahead(now + 100, aP, aQ); poseOf(aP, aQ, P4); flight = (apart(P2, P4) + off(P2, P4) / Math.max(40, P2.y * .7)) * view.half / view.sy / 100   // A flight of the page stays on its way; where pictures come too slowly its clock goes slower
      if (!view.behind) { const was = Math.max(now - Math.min(real, FLOW.HOP_MS), Math.min(E.t0, now)), go = now - was, allowed = paced((t) => { api.ahead(was + t, aP, aQ); return view.may(key.pic, poseOf(aP, aQ, P2), all, V) }, go, E.data?.introLeg && land === null
          ? Math.max(rest, Math.min(120, .38 * between))
          : rest)
        if (flightEase !== E) { flightEase = E; flightRate = 1 }
        if (go > 0) {
          const target = allowed / go
          if (E.data?.introLeg) {
            // The forecast is a speed target, not a command to change
            // speed instantly. Only the next pose is a hard constraint.
            const dt = Math.min(50, go)
            const blend = 1 - Math.exp(-dt / (target < flightRate ? 60 : 155))
            flightRate += (target - flightRate) * blend
            if (flightRate > target) {
              const safe = gets(t => {
                api.ahead(was + t, aP, aQ)
                return view.may(key.pic, poseOf(aP, aQ, P2), all, V)
              }, go * flightRate)
              flightRate = safe / go
            }
          } else flightRate = Math.min(target, flightRate + go / 110)
        }
        const on = go * flightRate
        stood = on < 1 && go > 1 ? stood + go : 0; if (go > 1) stats.pace += (on / go - stats.pace) * .3; if (on < go) { const back = Math.min(go - on, now - E.t0); E.t0 += back; stats.slipped += back; map.step(now); wantP.copy(camera.position); wantQ.copy(camera.quaternion); poseOf(wantP, wantQ, w) }
        view.jump(w); keepLeft(); return true }
      E.t0 += Math.min(dt, Math.max(0, now - E.t0)) }
    view.hand(w, now, rate); view.step(w, key.pic, all, dt, rest, stage !== '' && J.face < 0 && next.have && (given > 0 || now - t0 > FOLLOW.DROP_PART * T) ? next : null); stats.held = view.held; stats.stood = Math.max(stats.stood || 0, view.stand)
    if (E === null && view.behind && view.rein(now)) held1(hands, w)
    if (hands && hands.wall && !E && active && view.behind) leash(hands, view.leash(key.pic, w, view.trail('m', now))); else untie()
    if (view.behind) { toCamera(V, camera.position, camera.quaternion); camera.updateMatrixWorld() } keepLeft(); return view.behind }
  // ── A long flight of the page that the drawn pictures cannot show in time (24 Dec: Explore flies 5 km at 300 m height, one picture allows 60 m of that, so it crept at 40 to 90 m/s and nobody arrived). The camera starts on its way with the
  // picture that is there; meanwhile the page asks for the blocks around the goal first, and the next picture is drawn close before the goal; the two fade into each other (each one shows only its own place), and the camera flies the last metres
  let land = null, fade = null, flightOf = null, flightAt = 0, lookedLong = 0, dropsTo = 0; const was1 = record(), goal1 = pose(), P5 = pose(), P6 = pose(), guess = picture(), landN = picture()
  const along = (E, e, o) => { const f = E.easing; E.easing = () => e; try { api.ahead(E.t0, aP, aQ) } finally { E.easing = f } return poseOf(aP, aQ, o) }, share1 = (E, t) => E.easing(Math.max(0, Math.min(1, (t - E.t0) / E.ms)))
  // so far may a camera at that height go from the eye of a picture that is not measured (follow.js pulled)
  const allows = (y) => Math.max(10, y * .6) * view.sy / view.half * FOLLOW.PULL_PX
  // how many ms does the rest of the flight take with the pictures as they come here?
  function lasting(E, now) { const each = Math.max(1.1 * takes(1), Math.min(between || 1.4 * takes(1), 2.5 * takes(1))), left = Math.max(1, E.t0 + E.ms - now); let ms = 0; along(E, share1(E, now), P5)
    for (let i = 1; i <= 24; i++) { along(E, share1(E, now + left * i / 24), P6); ms += Math.max(left / 24, each * Math.max(off(P5, P6) / (1.6 * allows(Math.min(P5.y, P6.y))), apart(P5, P6) / .5)); copy(P5, P6) } return ms }
  function tooLong(E, now) { if (E !== flightOf) { flightOf = E; flightAt = now; lookedLong = -1e9 } if (!(FLOW.LAND_MS > 0) || E.cut || E.data && E.data.introLeg || !E.from || !E.to || now - lookedLong < 500) return false; const first = lookedLong < 0; lookedLong = now
    const ms = lasting(E, now); stats.lasts = Math.round(ms); return first ? ms > FLOW.LAND_MS : ms > 3000 && now - flightAt + ms > 1.25 * FLOW.LAND_MS }
  function toLand(E, now) { const G = pose(), M = pose(), e1 = share1(E, now), dots = [1, .84, .71].find((q) => takes(q) < 450) || .59; along(E, 1, goal1); let D = 1.4 * allows(goal1.y), wide = 0, e = 1, mid = 1
    setPicture(guess, goal1, view.sx, view.sy, 0, 0, 1, 1)
    for (let n = 0; n < 8 && wide === 0; n++, D *= .7) { let lo = e1, hi = 1; for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2; along(E, m, G); if (off(G, goal1) > D || apart(G, goal1) > .4) lo = m; else hi = m } e = hi; along(E, e, G); mid = (1 + e) / 2; along(E, mid, M)
      for (const w of [FOLLOW.NORMAL, 1.35, FOLLOW.WIDE]) { planned(landN, { at: M, wide: w }, FLOW.LOW); landN.near = 0; if (view.fits(landN, guess, G) && view.fits(landN, guess, goal1)) { wide = w; break } } }
    if (wide === 0) { e = mid = 1; copy(G, goal1); copy(M, goal1); wide = FOLLOW.NORMAL }
    const F = E.from, T = E.to, mix1 = (a, b) => a + (b - a) * e, p = new THREE.Vector3(), q = new THREE.Quaternion(); toCamera(M, p, q)
    if (stage !== '') drop(); const ms = takes(dots), wait = Math.max(150, Math.min(FLOW.LAND_WAIT_MS, FLOW.OLDEST_MS - (key.t0 ? now - key.t0 : 0) - 1.2 * ms))
    land = { E, G, t: now, from1: now + Math.min(wait, FLOW.LAND_LEAST_MS - ms), until: now + wait, end: now + wait + ms, at: { p, q, lead: 0, wide, dots, land: true }, from: { center: { lng: mix1(F.center.lng, T.center.lng), lat: mix1(F.center.lat, T.center.lat) }, zoom: mix1(F.zoom, T.zoom), pitch: mix1(F.pitch, T.pitch), bearing: mix1(F.bearing, T.bearing) }, high: goal1.y }; stats.lands = (stats.lands || 0) + 1; stats.land = [Math.round(stats.lasts), Math.round(off(G, goal1))] }
  // a hand took the camera, or another flight began: the picture for the old goal is no use
  function unland() { if (J.land && stage !== '') drop(); J.land = false; land = null; stats.unlands = (stats.unlands || 0) + 1 }
  const streamer = () => { const T = globalThis.__v2?.tileStreamer?.(); return T && T.tiles && T.plan ? T : null }
  // are the blocks there that are seen first from the goal? (planned for it since the click; in view, up to three times the height of the eye)
  function stands(now) { if (now < land.from1) return false; if (now >= land.until) return true; const T = streamer(); if (T === null) return true; if (!(T.last >= land.t)) return false
    for (const s of T.tiles.values()) if (s.want && s.inView && s.d < Math.max(500, 3 * land.high) && !(s.full || s.far) && ((s.failed || {}).lod0 || 0) < 3) return false; return true }
  // the picture on the screen as it is now: it stays until it has faded out
  function stays() { for (const n of ['eye', 'M', 'row', 'ground', 'R', 'U', 'F']) was1[n].copy(key[n]); for (const n of ['have', 'far', 'tex', 'depth', 'W', 'H', 't0', 'lead']) was1[n] = key[n]; const K = key.pic; Object.assign(was1.pic, K, { at: copy(pose(), K.at), ax: Float64Array.from(K.ax) }); return { V: copy(pose(), view.V), lens: null } }
  // the picture close before the goal is there: the page's flight goes on from its place (all in one go, or the page would show a wrong place for a moment)
  function landed(was) { const L = land, E = L.E, now = performance.now(); land = null; J.land = false; stats.land.push(Math.round(t0 - L.t), Math.round(now - L.t)); E.from = L.from; E.ms = FLOW.LAND_GLIDE_MS; E.easing = (t) => 1 - (1 - t) ** 3; E.t0 = now; E.cut = true
    fade = { t: now, ms: Math.max(100, Math.min(FLOW.LAND_FADE_MS, FLOW.OLDEST_MS - (now - key.t0) - 1.3 * takes())), V: was.V, lens: was.lens }; view.jump(L.G); leap = copy(P4w, L.G); hand.length = 0; toCamera(L.G, last.p, last.q); last.run = 0; stood = 0; dropsTo = now + 1e4 }
  function endFade() { if (fade === null) return; const L = fade.lens; fade = null; if (L !== null && L !== lens) L.free() }
  // The wanted camera on a leash: with W held and pictures that come slowly it flew away from the shown one, and each new picture was made for a place still further off. The hand controls keep their own
  // clock (flycam.js clock); it goes slower while the way ahead is longer than the next picture reaches, or longer than half a second of flight. So the way stays the one that the hand flies, around the houses too
  let rate = 1, clock0 = 0, clockAt = 0, tied = null
  const untie = () => { if (rate === 1) return; const c = tied, now = performance.now(), lost = now - c.clock(); rate = 1; c.clock = c.wall; if (c.lastTs !== null) c.lastTs += lost; for (const k in c.downAt) c.downAt[k] += lost }
  // the hand turned further than the shown camera may trail it: the rest of that turn is dropped, in the hand controls too (they keep the eye's bearing and pitch for themselves)
  function held1(c, w) { const y = turnTo(w.yaw, view.W.yaw) * 180 / Math.PI, p = (view.W.pitch - w.pitch) * 180 / Math.PI; w.yaw = view.W.yaw; w.pitch = view.W.pitch; w.roll = view.W.roll; toCamera(w, wantP, wantQ); if (hand.length > 0) copy(hand[0].p, w)
    if (c && c.wasDriving) { c.bearing = (c.bearing - y + 360) % 360; c.pitch += p } }
  function leash(c, k) {
    if (k >= 1) return untie(); tied = c; clock0 = c.clock(); clockAt = performance.now(); if (rate === 1) c.clock = () => clock0 + (performance.now() - clockAt) * rate; rate = Math.max(.02, k) }
  const turnTo = (a, b) => { const d = (b - a) % (2 * Math.PI); return d > Math.PI ? d - 2 * Math.PI : d < -Math.PI ? d + 2 * Math.PI : d }
  const keepLeft = () => { leftP.copy(camera.position); leftQ.copy(camera.quaternion); left = true }
  // how far away the things in the drawn picture are: the nearest in each of 24 x 14 fields, read from the card without waiting for it
  const FAR = (reverse) => `uniform sampler2D tKeyDepth; uniform vec4 uRow; uniform vec3 uGround; uniform vec2 uFull; uniform float uFar;
    float far1(vec2 k) {   // metres in front of the drawn picture's lens at k (-1 .. 1)
      float d = texelFetch(tKeyDepth, ivec2(clamp((k * 0.5 + 0.5) * uFull, vec2(0.0), uFull - 1.0)), 0).r;
      if (d == ${reverse ? '0.0' : '1.0'}) { float g = dot(uGround, vec3(k, 1.0)); return g * uFar > 1.0 ? 1.0 / g : uFar; }   // the sky, or the ground (it has no depth of its own)
      return 1.0 / max(dot(uRow.zw, vec2(${reverse ? 'd' : 'd * 2.0 - 1.0'}, 1.0)), 1e-9); }`
  const VERT = 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }', depths = () => ({ tKeyDepth: { value: null }, uRow: { value: new THREE.Vector4() }, uGround: { value: new THREE.Vector3() }, uFull: { value: new THREE.Vector2() }, uFar: { value: 1 } })
  const put = (u, k) => { u.tKeyDepth.value = k.depth; u.uRow.value.copy(k.row); u.uGround.value.copy(k.ground); u.uFull.value.set(k.W, k.H); u.uFar.value = k.far }
  const small = new THREE.WebGLRenderTarget(FOLLOW.COLS, FOLLOW.ROWS, { depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), nearest = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, vertexShader: VERT, uniforms: depths(),
    fragmentShader: `precision highp float; varying vec2 vUv; ${FAR(reversed)}
    void main() { vec2 n = vec2(${FOLLOW.COLS}.0, ${FOLLOW.ROWS}.0), c = floor(gl_FragCoord.xy); float d = 1e6; for (int i = 0; i < 36; i++) d = min(d, far1((c + (vec2(float(i % 6), float(i / 6)) + 0.5) / 6.0) / n * 2.0 - 1.0));
      float v = clamp(log2(d + 1.0) / 20.0, 0.0, 1.0) * 255.0; gl_FragColor = vec4(floor(v) / 255.0, fract(v), 0.0, 1.0); }` })
  let asks = 0
  function measure() { if (asks > 1) return; put(nearest.uniforms, key); nearest.uniformsNeedUpdate = true; mesh.material = nearest; try { renderer.setRenderTarget(small); renderer.render(flat, eyeCam) } finally { mesh.material = mat; renderer.setRenderTarget(null) }
    const K = key.pic, at = copy(pose(), K.at), b = new Uint8Array(FOLLOW.COLS * FOLLOW.ROWS * 4); asks++
    renderer.readRenderTargetPixelsAsync(small, 0, 0, FOLLOW.COLS, FOLLOW.ROWS, b).then(() => { asks--; if (!same(at, K.at)) return; const g = new Float32Array(b.length / 4); for (let i = 0; i < g.length; i++) g[i] = 2 ** ((b[i * 4] + b[i * 4 + 1] / 255) / 255 * 20) - 1; K.grid = g }, () => { asks-- }) }
  // ── the picture of all around: four walls and the floor of a room around the eye, made while the camera rests. A turn from there finds something in every direction.
  // There are three such rooms: a sharp one (rest), and two small ones that are made in turns on the way (every second picture one side, ahead of the camera): while one is made the other one is used. A small one is
  // only seen for a moment at the side of a turn, and softly, so few dots are enough
  const N = FLOW.FACE, M = FLOW.WAY_FACE, newRoom = (n) => ({ n, at: pose(), ready: 0, rt: null, r: 0, content: 0 }), rest1 = newRoom(N), way1 = [newRoom(M || 512), newRoom(M || 512)], lensFor = new Map(); let use = rest1, mk = rest1
  // How many dots has a side? (24 Dec: 384 on every card is 4 dots for a degree, the screen has 20: half of the view was a smear in a fast turn.) The page's work for a side is the same for any number of dots, the card's is not. So it goes
  // by the time that whole pictures of the city took behind the loading screen, the slowest of them (RTX 3050 in a laptop: 170 to 235 ms; the Radeon in the same laptop: 280 to 610), and by the sides themselves: when they take too long, the next room has fewer dots
  const facesFor = (ms) => M || (ms < 250 ? 1024 : ms < 450 ? 640 : ms < 1500 ? 512 : 384)
  function resize(R, n) { if (R.n === n) return; R.n = n; R.ready = 0; if (R.rt !== null) { R.rt.dispose(); R.rt = null } if (R === rest1) fill.all = 31 }
  function sizeRooms(ms) { stats.face = facesFor(ms); for (const R of way1) resize(R, stats.face); resize(rest1, Math.max(N, stats.face)) }
  const fill = { on: N > 0 && renderer.extensions.has('EXT_color_buffer_float'), get at() { return use.at }, get ready() { return use.ready }, set ready(v) { use.ready = v }, get rt() { return use.rt }, set rt(v) { use.rt = v }, get r() { return use.r }, set r(v) { use.r = v }, get n() { return use.n }, made: 0, all: 31, can: () => use.ready !== 0,
    // Where new pictures take long, or the shown camera would stand, it is used from further away too: up to 2.2 times the height of the eye. What it shows there is not quite the place any more, so near things get soft in it (around, wash): a soft
    // picture at the side for a moment, not a dead mouse and not a wrong place
    // inner = well inside of it: near its end the next picture has to show the shown camera's place all alone again, or the camera stands at the end as at a wall
    reach: () => fill.r * (!flies && (use.ready === 31 || long1() >= FLOW.ROOM_MS) ? FLOW.ROOM_FAR : Math.min(11, 1 + 2 * (view.ease - 1))), ok: (p) => !none(p) && off(p, fill.at) <= fill.reach(), inner: (p) => off(p, fill.at) <= .7 * fill.reach(), side: (x, y, z) => { const c = Math.cos(fill.at.yaw), s = Math.sin(fill.at.yaw), X = c * x - s * z, Z = s * x + c * z, ax = Math.abs(X), az = Math.abs(Z); return -y >= Math.max(ax, az) ? 4 : ax > az ? (X > 0 ? 1 : 3) : Z < 0 ? 0 : 2 }, sees: (x, y, z) => (fill.ready & 1 << fill.side(x, y, z)) !== 0 }
  const anchor = (R, at, yaw, n) => { if (R !== rest1 && R !== use && sideMs > 600 && !M) resize(R, Math.min(R.n, 512)); copy(R.at, at); R.at.yaw = yaw; R.at.roll = R.at.pitch = 0; R.ready = 0; R.r = Math.max(1, at.y * .2); R.content = n; if (R === rest1) fill.all = 31 }
  const ORDER = [1, 0, 4, 2, 3], copyMat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, vertexShader: VERT, uniforms: { tKey: { value: null }, ...depths() },
    fragmentShader: `precision highp float; varying vec2 vUv; uniform sampler2D tKey; ${FAR(reversed)}
    void main() { vec2 k = vUv * 2.0 - 1.0; gl_FragColor = vec4(texture2D(tKey, vUv).rgb, 1.0 / (far1(k) * length(vec3(k, 1.0)))); }` })
  let turnOf = 0, faceOf = 0
  // (28 Dec) Two pictures on the card are enough for the three rooms: that of the room in use, and that of the one that is made now. The third room gives its own away (67 MB). Only where the size is the same: slower cards have a sharp room of another size, and there a new picture would be made after every flight, so they keep three.
  function takeOne(R) { const o = [rest1, ...way1].filter((Z) => Z !== R && Z !== use && Z.rt !== null), Z = o.find((Z) => Z.n === R.n); if (Z === undefined) return
    R.rt = Z.rt; stats.roomGiven = (stats.roomGiven || 0) + 1; Z.rt = null; Z.ready = 0; if (Z === rest1) fill.all = 31 }
  // made from much lower than the shown camera: it saw walls and no roofs or streets behind them, and half of a turn is a smear. 24 Dec: one that the wheel had begun at 99 m was finished on the next flight, at 318 m, and took the place of a good one
  const under = (R) => R.at.y < FLOW.ROOM_LOW * view.V.y, none = (p) => !flies && use.ready !== 0 && use.at.y + FOLLOW.SKY < FLOW.ROOM_NONE * (p.y + FOLLOW.SKY)
  function startFace(f, R) { mk = R; const N = R.n; if (!lensFor.has(N)) lensFor.set(N, lensOf({ size: () => [N, N] }))
    if (R.rt === null) takeOne(R); if (R.rt === null) { R.rt = new THREE.WebGLRenderTarget(N * 3, N * 2, { depthBuffer: false, type: THREE.HalfFloatType, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, magFilter: THREE.LinearFilter }) }
    const a = R.at; copy(P2, a); P2.roll = 0; P2.yaw = a.yaw - (f < 4 ? f * Math.PI / 2 : 0); P2.pitch = f === 4 ? -Math.PI / 2 : 0; toCamera(P2, kp, kq); tan = 1
    Object.assign(J, { face: f, lens: lensFor.get(N), W: N, H: N, SW: N, SH: N, x: 0, y: 0, fov: 90, aspect: 1, near: camera.near, far: camera.far }); lostAt = gone1(); t0 = performance.now(); parts = 0; stage = 'world'; hold = null; gate.open = true }
  function finishFace() { stage = ''; hold = null; gate.end(); const f = J.face, N = mk.n, L = J.lens; seen(side, camera.matrixWorld, keyProj); side.W = side.H = N; side.depth = L.full.depthTexture; put(copyMat.uniforms, side); copyMat.uniforms.tKey.value = L.done.texture; copyMat.uniformsNeedUpdate = true
    const rt = mk.rt, x = f % 3 * N, y = (f / 3 | 0) * N; rt.viewport.set(x, y, N, N); rt.scissor.set(x, y, N, N); rt.scissorTest = true; mesh.material = copyMat; try { renderer.setRenderTarget(rt); renderer.render(flat, eyeCam) } finally { mesh.material = mat; renderer.setRenderTarget(null) }
    mk.ready |= 1 << f; if (mk !== use && (mk.ready === 31 && (flies || use.ready !== 31 || !under(mk) || under(use)) || use.ready !== 31 && (use.ready === 0 || !fill.ok(view.V)))) use = mk; stats.faces++; stats.faceMs = performance.now() - t0; if (active) sideMs += (Math.min(stats.faceMs, 3 * (sideMs || 1e9)) - sideMs) * (sideMs > 0 ? .4 : 1); turnOf = performance.now() }
  // a whole room at once, for the eye at p: behind the loading screen, so that there is always one
  function around(p, update) { const R = use === way1[0] ? way1[1] : way1[0], c0 = performance.now(), had = camera.position.clone(), turned = camera.quaternion.clone(); drop(); anchor(R, p, p.yaw, content()); toCamera(p, camera.position, camera.quaternion); camera.updateMatrixWorld(); if (update) update()
    try { for (let f = 0; f < 5; f++) { startFace(f, R); atKey(() => { while (stage !== '') { now1 = 'room ' + stage; STEP[stage](true); parts++ } }) } } finally { camera.position.copy(had); camera.quaternion.copy(turned); camera.updateMatrixWorld() } if (R.ready === 31) use = R; return performance.now() - c0 }
  // A turn does not wait for a picture of the city (24 Dec: with W held on a busy card the last picture was past its edge, there was none of all around, and the view stood too). When the hand turns further than
  // the picture on the screen reaches and the next one takes long, one side of the room is drawn first: it costs a fifth. The turn goes on in it, softly. -> which side, -1 = none is needed
  const AT = [[0, 0], [-1, 0], [1, 0], [0, -1], [-1, -1], [1, -1]]
  // may the shown camera go on like the hand does now for so many ms, with the picture that is there?
  const lasts = (ms) => { const a = hand[0], b = hand[hand.length - 1]; if (hand.length < 2 || a.t - b.t < 30) return true; const k = ms / (a.t - b.t), V = view.V; copy(P2, V); P2.x += (a.p.x - b.p.x) * k; P2.y += (a.p.y - b.p.y) * k; P2.z += (a.p.z - b.p.z) * k; return view.may(key.pic, P2, fill.can() ? fill : null) }
  const wantTurn = () => fill.on && walls === 0 && (use.ready !== 31 || none(view.V)) && key.have && long1() >= FLOW.ROOM_MS && Math.abs(view.turning(performance.now())) > .3 && turnSide() >= 0
  // A picture of all around that is whole is there always: the first one is made behind the loading screen (first), and it stays until a newer one has all of its five sides. The newer one is made side by side, one after every second or third
  // picture of the city, for a place ahead: on a flight of the page where that flight will be when it is whole (at its end: the landing place), with a hand where the way goes on, as far as the drawn picture sees it free
  const span = () => { const each = every(); return 5 * (each * takes() + Math.max(sideMs, .4 * takes())) }, every = () => flies ? 3 : Math.max(2, Math.min(4, Math.ceil(sideMs / Math.max(60, .5 * takes()))))
  function wantSide() { spare = false; if (land !== null || fade !== null) return -1
    if (!fill.on || walls > (view.stand > 0 && use.ready !== 31 ? 1 : 0) || !key.have || long1() < FLOW.ROOM_MS && (flies || use.ready === 31 && !none(view.V) && off(view.V, use.at) < view.V.y * 1.5)) return -1   // (where pictures come quickly a new room is needed only now and then)
    const next = turnSide(); if (next >= 0 || stats.keys < sideAt + (use.ready === 31 ? every() : 1) || takes() > 2000 || climbs()) return next
    if (use.ready === 31 && view.stand > 0) return -1
    // A spare side is drawn only where the next picture of the city is still there in time (24 Dec: a side took up to 1.5 s on a full laptop, and the city picture was 3.3 s old)
    if (performance.now() - key.t0 + aSide() + piecesMs + 1.1 * takes() > FLOW.OLDEST_MS) return -1; spare = true
    // A speculative panorama occupies the same renderer as the next key.
    // Start it only when the current key covers the extra time it costs.
    if (flies && view.route > 1 && api.ahead !== null) {
      const horizon = Math.max(takes(),between) + aSide() + piecesMs
      const now = performance.now()
      for (const fraction of [.5,1]) {
        if (!api.ahead(now + horizon*fraction, aP, aQ)
          || !view.may(key.pic, poseOf(aP,aQ,P2), fill.can()?fill:null, view.V)) {
          spare = false
          return -1
        }
      }
    }
    const V = view.V, free = way1[use === way1[0] ? 1 : 0]; let R = mk !== use && mk !== rest1 && mk.ready !== 31 ? mk : null
    if (flies) { if (R === null) { if (api.ahead === null || !api.ahead(performance.now() + span(), aP, aQ)) return -1; poseOf(aP, aQ, P2); if (use.ready === 31 && off(P2, use.at) < P2.y * .15) return -1; R = free; anchor(R, P2, P2.yaw + Math.PI / 4, content()) } }
    else { if (R !== null && (under(R) || off(V, R.at) >= V.y * FLOW.ROOM_LEFT && off(V, R.at) > off(P1w, R.at))) R = null; copy(P1w, V)   // (the one that is being made lies behind: a new one)
      if (R === null) { if (use.ready === 31 && off(V, use.at) < V.y * .5) return -1; R = free; anchor(R, onWay(V), V.yaw, content()) } }
    sideOf = R; for (const f of [1, 3, 0, 2, 4]) if (!(R.ready & 1 << f)) return f; return -1 }   // (right and left first: ahead the drawn picture shows enough)
  let spare = false; const aSide = () => Math.max(sideMs, stats.faceMs, (stats.roomMs || 0) / 5, .4 * takes())
  const P1w = pose()
  // where the way of the hand goes on: the place at which the shown camera is when the new room is whole, or a nearer one, if the drawn picture does not see that way free
  function onWay(V) { copy(P2, V); const a = hand[0], b = hand[hand.length - 1], d = hand.length > 1 ? a.t - b.t : 0; if (d > 60) for (const k of [1, .5, .25]) { const m = k * Math.min(span(), 3 * V.y * d / Math.max(.01, off(a.p, b.p))) / d; P2.x = V.x + (a.p.x - b.p.x) * m; P2.y = Math.max(2, V.y + (a.p.y - b.p.y) * m * .5); P2.z = V.z + (a.p.z - b.p.z) * m; if (clear(key.pic, P2)) return P2 } return copy(P2, V) }
  let sideAt = 0, sideMs = 0, sideOf = rest1, lastMs = 0; const long1 = () => Math.max(takes(), lastMs)   // (the mean of some pictures knows of a card that got busy only a second later: the last one counts too)
  function turnSide() { const V = view.V, W = view.W, gone = none(V) || use.ready === 31 && !flies && off(V, use.at) > use.r * (FLOW.ROOM_FAR + 1); if (use.ready === 31 && !gone) return -1; const on = fill.ready === 31 && fill.ok(V) ? 0 : view.turning(performance.now())   // (without a whole room: where the hand will be when the side is there, if it turns on like this)
    if (!view.behind && Math.abs(on) < .3 || apart(V, W) < .05 && Math.abs(on) < .3) return -1; copy(P2, V); P2.yaw = W.yaw + on; P2.pitch = W.pitch; P2.roll = W.roll; if (past(key.pic, P2, view.sx, view.sy, view.half, null, 1e8) <= FOLLOW.EDGE_PX) return -1
    // A turn may be much wider than a face. Start the new panorama
    // just ahead of the visible camera so it can reach the destination.
    const delta = turnTo(V.yaw, W.yaw)
    const rising = climbs() && Math.abs(delta) > .35
    const heading = rising ? V.yaw + Math.sign(delta) * Math.min(Math.abs(delta), 1.0) : W.yaw + on * .25
    if (rising) P2.yaw = V.yaw + Math.sign(delta) * Math.min(Math.abs(delta), .4)
    if (gone) { use = use === rest1 ? way1[0] : use; sideOf = use; anchor(use, V, heading, content()); return 0 }   // (the whole room is too far behind, or from far too low down, to show anything: a new one, for this turn)
    // Fill an intermediate seam before drawing a face visible only
    // at the far end of the turn.
    if (!flies && fill.can() && fill.ok(V) && fill.ready !== 31) {
      const along = mix(P4w,V,W,0,Math.min(1,.24/Math.max(.001,Math.abs(delta))))
      const gap = missingFace(key.pic,along,view.sx,view.sy,fill,.5*view.sy/view.half)
      if (gap >= 0) { sideOf = use; return gap }
    }
    const a = axesOf(P2); let need = -1; if (!fill.can()) anchor(use, V, heading, content()); sideOf = use
    for (const [u, v] of AT) { const f = fill.side(a[6] + a[0] * view.sx * u + a[3] * view.sy * v, a[7] + a[1] * view.sx * u + a[4] * view.sy * v, a[8] + a[2] * view.sx * u + a[5] * view.sy * v); if (!(fill.ready & 1 << f)) { need = f; break } }
    if (need >= 0 && off(V, fill.at) > fill.r * 9) { use = use === rest1 ? way1[0] : use; sideOf = use; anchor(use, V, heading, content()); need = 0 } return need }
  const gone1 = () => streamer()?.stats.disposed ?? content(), here1 = () => use.ready === 31 && off(view.V, use.at) <= Math.max(.5, view.V.y * .05); let lostAt = 0   // (a block that went away may be in the list of the side that is being drawn; one that came is not in it, and does no harm. 24 Dec: blocks came all the time, no side was ever finished, and a hard turn showed the towers from 1 km away, pulled like rubber)
  const bare = () => !here1()   // no whole room for a turn from here (after a flight of the page): then the sides are made one after the other at once, a second later the hand may turn
  // while the camera rests; true = a part of it was drawn, so no other picture now
  function idle(now) {
    if (!fill.on || !slow || !built() || active || view.behind || !F() || !F().ready(scene) || now - last.move < (bare() ? 100 : FLOW.FACE_REST_MS)) { if (stage !== '' && J.face >= 0) drop(); return false }   // (a side that cannot go on is given up: the rest of the page waits for its end)
    if (T !== null) answers()
    if (stage === '') {
      if (main !== null && main.stats().frames === wholes) return false   // (first the sharp picture of the place)
      const V = view.V, here = off(V, rest1.at) <= Math.max(.05, V.y * .003), n = content(), old = n !== rest1.content && now - fill.made > FLOW.FACE_AGE_MS
      if (here && fill.all === 0 && !old || now - turnOf < (bare() || !here && use === rest1 && !quick() ? 60 : quick() ? 300 : Math.max(500, stats.faceMs))) return false
      if (!here && use === rest1 && rest1.ready === 31) { const R = way1[0]; if (mk !== R || R.ready === 31 || off(V, R.at) > Math.max(.05, V.y * .003)) anchor(R, V, V.yaw + Math.PI / 4, n)   // (the sharp room is in use: first a small one takes its place, so that there is a whole one all the time)
        const f = ORDER.find((x) => !(R.ready & 1 << x)); startFace(f, R); faceOf = n; return true }
      if (!here) anchor(rest1, V, V.yaw + Math.PI / 4, n); else if (fill.all === 0) { fill.all = 31; rest1.content = n }
      const f = ORDER.find((x) => fill.all & 1 << x); startFace(f, rest1); faceOf = n; if (!quick()) return true }
    else if (gone1() !== lostAt || taken()) { drop(); return false }   // (a block went away in the middle of a side: again)
    const c0 = performance.now(), rush = !here1(); haste = rush ? FLOW.HASTE : 1; if (quick()) atKey(() => { while (stage !== '') { now1 = 'face ' + stage; STEP[stage](true); parts++ } }); else atKey(() => { do { now1 = 'face ' + stage; if (STEP[stage](false)) break } while (stage !== '' && performance.now() - c0 < FLOW.WORK_MS * (rush ? 3 : 1)); parts++ })
    if (stage === '') { if (mk === rest1) fill.all &= ~(1 << J.face); fill.made = now } return true }
  // ── the picture for the screen: the last complete one, moved to the camera of now
  const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))
  const eyeCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), flat = new THREE.Scene()
  const mat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, vertexShader: VERT,
    uniforms: { tKeyDepth: { value: null }, tFill: { value: null }, uFillAt: { value: new THREE.Vector4() }, uFillYaw: { value: new THREE.Vector2(1, 0) }, uSides: { value: [0, 0, 0, 0, 0, 0] }, uEdges: { value: new THREE.Vector4(24, 24, 24, 24) }, uFace: { value: FLOW.FACE }, uHigh: { value: 1 }, uNear: { value: .25 }, tKey: { value: null }, uRow: { value: new THREE.Vector4() }, uGround: { value: new THREE.Vector3() }, uA: { value: new THREE.Matrix4() }, uB: { value: new THREE.Vector4() }, uNR: { value: new THREE.Vector3() }, uNU: { value: new THREE.Vector3() }, uNF: { value: new THREE.Vector3() }, uSteps: { value: num('flowsteps', 24) }, uTurns: { value: num('flowturns', 48) }, uFull: { value: new THREE.Vector2() }, uFar: { value: 1 }, uShow: { value: num('flowshow', 0) } },
    fragmentShader: `precision highp float; varying vec2 vUv;
    uniform sampler2D tKey, tFill; uniform mat4 uA; uniform vec4 uB, uFillAt, uEdges; uniform vec3 uNR, uNU, uNF; uniform float uSteps, uTurns, uShow, uHigh, uNear, uFace, uSides[6]; uniform vec2 uFillYaw;
    ${FAR(reversed)}
    // the picture of all around: what its eye sees in the direction d (rgb; a = 1 / metres), y < 0: that side is not made
    vec4 around2(vec3 d, float lod) { vec3 q = vec3(uFillYaw.x * d.x - uFillYaw.y * d.z, d.y, uFillYaw.y * d.x + uFillYaw.x * d.z), a = abs(q); int f; vec2 k;
      if (-q.y >= max(a.x, a.z)) { f = 4; k = vec2(q.x, -q.z) / a.y; } else if (a.x > a.z) { f = q.x > 0.0 ? 1 : 3; k = vec2(q.x > 0.0 ? q.z : -q.z, q.y) / a.x; } else { f = q.z < 0.0 ? 0 : 2; k = vec2(q.z < 0.0 ? q.x : -q.x, q.y) / a.z; }
      if (uSides[f] < 0.5) return vec4(-1.0);
      return textureLod(tFill, (vec2(float(f % 3), float(f / 3)) + clamp(k * 0.5 + 0.5, 0.5 * exp2(lod) / uFace, 1.0 - 0.5 * exp2(lod) / uFace)) / vec2(3.0, 2.0), lod); }
    vec4 around1(vec3 d) { return around2(d, 0.0); } vec4 veil = vec4(0.0);
    // ... seen from the eye of now. The line from the eye goes over the picture of all around from the place of that eye (0) to the direction d (P, infinitely far); the first thing that it meets is what is seen. It ends on the ground, so
    // there is no sky under the horizon. Where it is hidden behind a tower to its end, what stands beside that tower is shown. v = the direction in the room; -> how softly it has to be shown (an angle). -1: that side is not made
    float off1(vec3 d) { return 1.0 / max(around1(d).a, 2.5e-5); }
    // Two neighbouring dots of the room (angles a and b in the plane of the search, A and B metres away): how many times wider is the piece between them for the eye of now (E metres along the axis) than for the room's eye, against its height?
    float wider(float a, float A, float b, float B, vec2 E) { vec2 x = A * vec2(cos(a), sin(a)) - E, y = B * vec2(cos(b), sin(b)) - E; return abs(atan(x.x * y.y - x.y * y.x, dot(x, y))) / max(abs(b - a), 1e-5) / max(1.0, B / max(1.0, length(y))); }
    // is that piece the side of a thing (not the ground), and more than three times wider than it was seen? Then it is cut, and what stands behind it goes on to its edge
    bool torn(vec3 e, vec3 n, float a, float A, float b, float B, vec2 E) { return uHigh - uFillAt.y + A * (cos(a) * e.y + sin(a) * n.y) > 3.0 && wider(a, A, b, B, E) > 3.0; }
    float rise(float q) { return q < 0.03 ? max(1e-7, q - q * q * q / 6.0) : sin(q); }   // (sin of a small angle by hand: some cards know the small ones only to 1e-4)
    float around(vec3 d, out vec3 v) { d = normalize(d); v = d; if (around1(d).r < 0.0) return -1.0; float E = length(uFillAt.xyz); if (E < 0.2) return 0.0;
      vec3 e = uFillAt.xyz / E; float c = dot(e, d), h = length(cross(e, d)), most = d.y < -1e-4 ? min(4e4, uHigh / -d.y) : 4e4, dot1 = 1.571 / uFace; if (h < 0.004) return 0.004;
      float t0 = min(max(3.0, 0.1 * E), 0.5 * most), Eh = E * h; vec3 n = (c * d - e) / h; vec2 eye = E * vec2(c, -h); float p0 = -atan(Eh, t0 + E * c), p1 = -atan(Eh, most + E * c), N = clamp(ceil((p1 - p0) / (3.0 * dot1)), 2.0, uTurns), lo = p0, back = p0, D1 = 1e5, old = 1e6; bool behind = false, hid = false, found = false;
      for (float i = 1.0; i <= N; i++) { float p = mix(p0, p1, i / N), D = off1(cos(p) * d + sin(p) * n), l = Eh / rise(-p);
        if (l < D) {   // still in front. But did something end between the two places, and was the line behind the end of it already? (else the sides of towers get teeth)
          if (!behind && D > 1.1 * old + 1.0) { float a = lo, b = p, m1 = old; for (int k = 0; k < 5; k++) { float m = 0.5 * (a + b), M = off1(cos(m) * d + sin(m) * n); if (M < 1.1 * old + 1.0) a = m; else b = m; }
            float g = max(p0, a - 1.5 * dot1); m1 = off1(cos(g) * d + sin(g) * n); if (Eh / rise(-a) > m1) { a = g; float q = min(lo, g); for (int k = 0; k < 3; k++) { float m = 0.5 * (q + a), M = off1(cos(m) * d + sin(m) * n); if (Eh / rise(-m) < M) q = m; else { a = m; m1 = M; } }
              float z = a - dot1; if (!torn(d, n, a, m1, z, off1(cos(z) * d + sin(z) * n), eye)) { found = true; v = cos(a) * d + sin(a) * n; D1 = m1; break; } } }
          old = behind ? 1e6 : D; behind = false; lo = p; continue; }   // (just out from behind something: its last dot tells nothing)
        if (behind) continue;
        float a = lo, b = p, m1 = D, l1 = l, la = Eh / rise(-lo); for (int k = 0; k < 6; k++) { float m = 0.5 * (a + b), M = off1(cos(m) * d + sin(m) * n), L = Eh / rise(-m); if (L < M) { a = m; la = L; } else { b = m; m1 = M; l1 = L; } if (b - a < 0.3 * dot1) break; }
        // a place on something, or the edge of a tower with the line far behind it? One dot before it the depth of the picture tells
        float g = b - 1.5 * dot1, G = off1(cos(g) * d + sin(g) * n), m2 = off1(cos(b + dot1) * d + sin(b + dot1) * n);
        float run = dot1 * m2 / max(1.0, uHigh - uFillAt.y);   // (far off one dot of the ground is many metres long. 24 Dec: the end of the line counted as met in any case, so the top row of a tower stood as grey stripes in the sky above it)
        if (la - m2 < (0.06 + 2.0 * run) * m2 + 2.0 && (G < 1.3 * m2 / max(0.05, 1.0 - 2.0 * run) + 3.0 || la - m2 < 0.01 * m2 + 0.5) && !torn(d, n, b, m1, b + dot1, m2, eye)) { found = true; v = cos(b) * d + sin(b) * n; D1 = min(m1, l1); break; }
        behind = true; if (!hid) { hid = true; back = max(p0, a - 0.05); } }
      float soft = 0.0; if (!found) { if (behind) {   // hidden: the line ends at G on the ground (or in the sky). What stands left and right of the tower at the height of G and as far away as G gives the colour, the nearer places more: no sky or haze pulled down between the houses
          vec3 G = uFillAt.xyz + d * most; float g = max(length(G), 1.0), least = min(g, 4e3); G /= g; vec3 side = vec3(-G.z, 0.0, G.x), c3 = vec3(0.0); float sum = 0.0, flat1 = sqrt(1.0 - G.y * G.y); v = cos(back) * d + sin(back) * n; D1 = min(g, 4e4); soft = 0.03;
          for (float j = -11.5; j < 12.0; j++) { float t = 0.02 * j + 0.0025 * j * abs(j); vec3 L = normalize(G + t * side); L.xz *= flat1 / length(L.xz); L.y = G.y; vec4 k = around2(L, 2.0); float w = smoothstep(0.5, 0.9, 1.0 / max(k.a, 2.5e-5) / least) / (0.004 + t * t); if (k.r < 0.0 || w <= 0.0) continue; c3 += w * k.rgb; sum += w; }
          if (sum > 0.0) veil = vec4(c3 / sum, 1.0); } else { v = cos(p1) * d + sin(p1) * n; D1 = max(1.0, length(uFillAt.xyz + d * most)); } }
      return min(0.1, soft + 0.008 * max(0.0, E / D1 - 1.0)); }   // (24 Dec: .04 from E = a quarter of D1 on made up to 40 dots of the screen soft on purpose, from the time when things stood in the wrong place)
    // the mean of 16 places around it, each from a smaller copy of the sides
    vec4 wash(vec3 d, float wide) { d = normalize(d); vec3 r = normalize(uNR), u = normalize(cross(r, d)), s = vec3(0.0); float n = 0.0, turn = fract(sin(dot(gl_FragCoord.xy, vec2(12.99, 78.23))) * 43758.5) * 6.283, lod = clamp(log2(wide * uFace / 5.0), 0.0, 5.0), rim = exp2(lod) * 0.6 / uFace;
      for (float i = 0.5; i < 16.0; i++) { float a = turn * 0.12 + i * 2.39996, q = sqrt(i / 16.0) * wide; vec3 e = d + q * (cos(a) * r + sin(a) * u), v = vec3(uFillYaw.x * e.x - uFillYaw.y * e.z, e.y, uFillYaw.y * e.x + uFillYaw.x * e.z), b = abs(v); int f; vec2 k;
        if (-v.y >= max(b.x, b.z)) { f = 4; k = vec2(v.x, -v.z) / b.y; } else if (b.x > b.z) { f = v.x > 0.0 ? 1 : 3; k = vec2(v.x > 0.0 ? v.z : -v.z, v.y) / b.x; } else { f = v.z < 0.0 ? 0 : 2; k = vec2(v.z < 0.0 ? v.x : -v.x, v.y) / b.z; }
        if (uSides[f] < 0.5) continue;
        s += textureLod(tFill, (vec2(float(f % 3), float(f / 3)) + clamp(k * 0.5 + 0.5, rim, 1.0 - rim)) / vec2(3.0, 2.0), lod).rgb; n += 1.0; }
      return n > 0.0 ? vec4(s / n, 1.0) : vec4(-1.0); }
    // the very last way out, where there is no picture of all around: the drawn picture's own colours at the same height over the horizon
    vec3 haze(vec3 d) { d = normalize(d); float l = length(d.xz); vec2 F = normalize(vec2(uA[0][3], uA[2][3]) + 1e-6); vec3 s = vec3(0.0); float n = 1e-4, turn = fract(sin(dot(gl_FragCoord.xy, vec2(12.99, 78.23))) * 43758.5);
      for (float i = -7.0; i < 8.0; i++) { float a = (i + turn - 0.5) * 0.075; vec3 e = vec3((F.x * cos(a) - F.y * sin(a)) * l, d.y, (F.y * cos(a) + F.x * sin(a)) * l); vec4 c = uA * vec4(e, 0.0); if (c.w < 1e-3) continue; vec2 k = clamp(c.xy / c.w, -0.99, 0.99); s += textureLod(tKey, k * 0.5 + 0.5, 0.0).rgb; n += 1.0; }
      return s / n; }
    vec3 sharp(vec2 uv) {   // Catmull-Rom, held to the range of the four dots around the point
      vec2 p = uv * uFull, tc = floor(p - 0.5) + 0.5, f = p - tc, w0 = f * (-0.5 + f * (1.0 - 0.5 * f)), w1 = 1.0 + f * f * (-2.5 + 1.5 * f), w2 = f * (0.5 + f * (2.0 - 1.5 * f)), w3 = f * f * (-0.5 + 0.5 * f);
      vec2 w12 = w1 + w2, t0 = (tc - 1.0) / uFull, t3 = (tc + 2.0) / uFull, t12 = (tc + w2 / w12) / uFull;
      vec3 c = texture2D(tKey, vec2(t12.x, t0.y)).rgb * w12.x * w0.y + texture2D(tKey, vec2(t0.x, t12.y)).rgb * w0.x * w12.y + texture2D(tKey, t12).rgb * w12.x * w12.y + texture2D(tKey, vec2(t3.x, t12.y)).rgb * w3.x * w12.y + texture2D(tKey, vec2(t12.x, t3.y)).rgb * w12.x * w3.y;
      c /= w12.x * w0.y + w0.x * w12.y + w12.x * w12.y + w3.x * w12.y + w12.x * w3.y;
      vec3 a = texture2D(tKey, tc / uFull).rgb, b = texture2D(tKey, (tc + vec2(1.0, 0.0)) / uFull).rgb, d = texture2D(tKey, (tc + vec2(0.0, 1.0)) / uFull).rgb, e = texture2D(tKey, (tc + 1.0) / uFull).rgb;
      return clamp(c, min(min(a, b), min(d, e)), max(max(a, b), max(d, e))); }
    // The eye of now looks through this dot along a line; the drawn picture sees that line as a line too: at(s) = its place there (-1 .. 1) and how far
    // in front of the drawn picture's lens, for s = 1 / (metres in front of the eye). From near to far, the first thing that the line meets is what is seen.
    vec4 A;
    vec3 at(float s) { vec4 c = s * uB + A; return vec3(c.xy / c.w, c.w / s); }
    // (only from places that are not much nearer than this one: 24 Dec, the top of a tower was spread as a grey piece into the sky above it)
    vec3 blur(vec2 k, float r) { vec2 uv = clamp(k * 0.5 + 0.5, vec2(0.0), vec2(1.0)); vec3 s = vec3(0.0); float least = 0.7 * far1(uv * 2.0 - 1.0), n = 0.0, turn = fract(sin(dot(gl_FragCoord.xy, vec2(12.99, 78.23))) * 43758.5) * 6.283;
      for (float i = 0.5; i < 14.0; i++) { float a = turn * 0.12 + i * 2.39996; vec2 q = uv + sqrt(i / 14.0) * r * vec2(cos(a), sin(a)) / uFull; q = abs(q); q = 1.0 - abs(1.0 - q); if (far1(q * 2.0 - 1.0) < least) continue; s += textureLod(tKey, q, 0.0).rgb; n += 1.0; } return n > 0.0 ? s / n : textureLod(tKey, uv, 0.0).rgb; }
    // how much of the drawn picture counts at its place k (0 .. 1): near an edge that the screen has passed it goes over into the picture of all around, the wider the further it has passed it (uEdges: dots, left right down up)
    float keeps(vec2 k, vec4 wide) { vec4 m = smoothstep(vec4(0.0), wide, vec4(1.0 + k.x, 1.0 - k.x, 1.0 + k.y, 1.0 - k.y) * uFull.xxyy * 0.5); return m.x * m.y * m.z * m.w; }
    void main() {
      vec2 want = vUv * 2.0 - 1.0; A = uA * vec4(uNF + want.x * uNR + want.y * uNU, 0.0);
      vec2 px = uFull * 0.5; float s0 = uNear;   // (nothing is nearer to the eye than 1 / uNear: so the search is short, and reaches everything that is there. 24 Dec: it began at 4 m and ended after 420 dots, and from 1.3 times higher up the nearest towers lost their roofs)
      if (uB.w < 0.0) s0 = min(s0, 0.8 * A.w / -uB.w);
      const float S1 = 1e-6; vec2 k1 = A.xy / A.w; float len = length((at(s0).xy - k1) * px); if (len > 900.0) { s0 *= 900.0 / len; len = length((at(s0).xy - k1) * px); }
      float n = clamp(ceil(len / 5.0), 1.0, floor(uSteps * clamp(len / 300.0, 1.0, 2.0))), fine = clamp(ceil(log2(len / n * 3.0)) + 1.0, 2.0, 9.0), lo = s0, miss = 0.0; vec2 best = k1, back = k1; bool behind = false, found = false, hid = false; float deep = 0.0, front = 0.0;
      for (float i = 1.0; i <= n; i++) { float s = max(S1, s0 * (1.0 - i / n)); vec3 p = at(s); float d = far1(p.xy);
        if (d <= p.z) { if (behind && p.z - d > 0.012 * d + 0.5 && i < n) { lo = s; continue; }
          float a = lo, b = s; vec3 q = p; float e = d; for (float j = 0.0; j < fine; j++) { float m = 0.5 * (a + b); q = at(m); e = far1(q.xy); if (e <= q.z) b = m; else a = m; }
          q = at(b); e = far1(q.xy);
          if (q.z - e < 0.012 * e + 0.5 + min(q.z * abs(a - b) * q.z, 0.1 * e)) { found = true; best = q.xy; float w = A.w / max(e - uB.w, 1e-3); vec2 r = (w * uB.xy + A.xy) / (w * uB.w + A.w); if (length((r - best) * px) < 1.5) best = r; break; }
          if (!behind) { back = at(a).xy; deep = far1(back); front = e; hid = true; } behind = true; lo = s; continue; }
        behind = false; lo = s; }
      vec3 d = uNF + want.x * uNR + want.y * uNU; float keep = A.w > 1e-3 ? 1.0 : 0.0;
      if (!found) { best = k1; vec4 G4 = max(S1, -d.y / uHigh) * uB + A; vec3 g = vec3(G4.xy / G4.w, G4.w * min(uHigh / max(-d.y, 1e-9), 1e6));
        keep = G4.w > 1e-3 ? keeps(g.xy, vec4(24.0)) : 0.0;   // (what stands there is not in the drawn picture: then nothing of it is guessed from what is beside a tower. 24 Dec: white stripes on the horizon)
        if (hid && keep > 0.0) { float w = A.w / max(deep - uB.w, 1e-3); vec2 r = (w * uB.xy + A.xy) / (w * uB.w + A.w); vec2 o = 2.0 * back - r; best = far1(o) > deep * 0.7 ? o : back; miss = length((r - back) * px);
          // The line goes to the ground, but beside the tower is the sky or the haze far behind that ground: then what stands left or right of the tower at the height of that ground
          float G = min(g.z, uFar * 0.75); if (d.y < 0.0 && far1(best) > 1.3 * G) { float p1 = 1.0 / px.x, least = max(front * 1.1, 0.7 * G);
            for (float j = 1.0; j <= 14.0; j++) { float w1 = p1 * 2.6 * j * j; vec2 l = g.xy - vec2(w1, 0.0), m = g.xy + vec2(w1, 0.0); bool L = l.x > -1.0 && far1(l) > least, M = m.x < 1.0 && far1(m) > least;
              if (L || M) { vec2 e = L ? l : m, f = 2.0 * e - g.xy; best = abs(f.x) < 1.0 && far1(f) > least ? f : e; break; } } } } }   // hidden before: the mirror image of what is beside it
      float away = smoothstep(2.0, 6.0, len); if (away > 0.0) {   // a dot right beside a tower holds some of the tower's colour: when the tower has moved off, a thin line of it would stay in the air. So one from a little further off
        vec2 h = 1.6 / px; float c = far1(best) * 0.87; vec2 u = vec2(0.0); if (far1(best + vec2(h.x, 0.0)) < c) u.x -= h.x; if (far1(best - vec2(h.x, 0.0)) < c) u.x += h.x; if (far1(best + vec2(0.0, h.y)) < c) u.y -= h.y; if (far1(best - vec2(0.0, h.y)) < c) u.y += h.y; best += u * away; }
      keep *= keeps(best, uEdges); vec3 col;
      if (keep > 0.999) col = sharp(best * 0.5 + 0.5);
      else { vec3 v; float wide = uFillAt.w > 0.5 ? around(d, v) : -1.0; vec4 all = vec4(-1.0); float dot1 = 1.5 / uFace; if (wide >= 0.0) { wide += dot1; all = veil.a > 0.5 ? veil : wash(v, wide); } if (all.r < 0.0) { all = vec4(haze(d), 1.0); wide = 0.03; }
        float r = min(28.0, wide * uFull.y * 0.5 * length(vec3(uA[0][1], uA[1][1], uA[2][1]))) * (1.0 - keep);
        col = keep <= 0.0 ? all.rgb : mix(all.rgb, r < 0.4 ? sharp(best * 0.5 + 0.5) : mix(sharp(best * 0.5 + 0.5), blur(best, r), smoothstep(0.4, 1.5, r)), smoothstep(0.0, 0.75, keep));
        if (uShow > 1.5) col = mix(col, wide == 0.03 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0), 0.5 * (1.0 - keep)); }
      if (uShow > 0.5) col = mix(col, vec3(1.0, 0.0, 1.0), clamp(miss * 0.5, 0.0, 1.0));
      gl_FragColor = vec4(col, 1.0); }` })
  const mesh = new THREE.Mesh(tri, mat); mesh.frustumCulled = false; flat.add(mesh)
  // how wide the soft border is at each edge of the drawn picture: 24 dots where the screen stays inside of it, the more the further it reaches past that edge
  function edgesOf(o, key, V) { const e = beyond(key.pic, V, view.sx, view.sy), w = key.W / 2, h = key.H / 2, f = (v, s, most) => Math.max(24, Math.min(most, 24 + 1.3 * v * s)); o.set(f(e[0], w, FLOW.BORDER * w), f(e[1], w, FLOW.BORDER * w), f(e[2], h, FLOW.BORDER * h), f(e[3], h, FLOW.BORDER * h)) }
  // how near (in front of the lens) is the nearest thing of a measured picture for a camera at V? 0 = not measured
  function closest(K, V) { if (K.grid === null) return 0; const a = axesOf(V), k = K.ax, C = FOLLOW.COLS, R = FOLLOW.ROWS, ex = K.at.x - V.x, ey = K.at.y - V.y, ez = K.at.z - V.z, e = ex * a[6] + ey * a[7] + ez * a[8]; let least = 1e9
    for (let j = 0; j < R; j++) for (let i = 0; i < C; i++) { const u = K.cx + ((i + .5) / C * 2 - 1) * K.tx, v = K.cy + ((j + .5) / R * 2 - 1) * K.ty, z = e + K.grid[j * C + i] * ((k[6] + k[0] * u + k[3] * v) * a[6] + (k[7] + k[1] * u + k[4] * v) * a[7] + (k[8] + k[2] * u + k[5] * v) * a[8]); if (z > 0 && z < least) least = z }
    return least < 1e9 ? least : 0 }
  function show() { if (fade !== null && performance.now() - fade.t >= fade.ms) endFade()
    if (fade !== null) { const p = camera.position.clone(), q = camera.quaternion.clone(), k = (performance.now() - fade.t) / fade.ms; toCamera(fade.V, camera.position, camera.quaternion); paint(was1, fade.V); camera.position.copy(p); camera.quaternion.copy(q); paint(key, view.V, Math.max(0, k * k * (3 - 2 * k))) } else paint(key, view.V)
    stats.shows++; if (LOG && stats.ages.length > 0 && key.t0) { const a = stats.ages[stats.ages.length - 1]; a[3] = (performance.now() - key.t0 - key.lead) | 0; a[4] = Math.round(camera.position.distanceTo(key.eye)) } if (api.after !== null) api.after() }
  // a = 1: the picture alone; less: so much of it over what is there already (the program is the same, only the card's blending is another)
  function paint(key, V, a = 1) { camera.updateMatrixWorld(); const u = mat.uniforms; const m = camera.matrixWorld.elements, pm = camera.projectionMatrix.elements; u.uNR.value.set(m[0], m[1], m[2]).multiplyScalar(1 / pm[0]); u.uNU.value.set(m[4], m[5], m[6]).multiplyScalar(1 / pm[5]); u.uNF.value.set(-m[8], -m[9], -m[10]).addScaledVector(u.uNR.value, pm[8]).addScaledVector(u.uNU.value, pm[9])
    u.uA.value.copy(key.M); u.uB.value.set(camera.position.x - key.eye.x, camera.position.y - key.eye.y, camera.position.z - key.eye.z, 0).applyMatrix4(key.M)
    u.tKey.value = key.tex; put(u, key); const r = fill.at, on = fill.can() && !none(V) && (fill.ok(V) || off(V, r) <= fill.r * (FLOW.ROOM_FAR + 1)); edgesOf(u.uEdges.value, key, V); u.uFace.value = fill.n; u.tFill.value = on ? fill.rt.texture : null; u.uFillAt.value.set(camera.position.x - r.x, camera.position.y - r.y, camera.position.z - r.z, on ? 1 : 0); u.uHigh.value = Math.max(.5, camera.position.y); u.uNear.value = 1 / Math.max(4, .6 * closest(key.pic, V)); u.uFillYaw.value.set(Math.cos(r.yaw), Math.sin(r.yaw)); for (let i = 0; i < 5; i++) u.uSides.value[i] = fill.ready >> i & 1
    mat.uniformsNeedUpdate = true; renderer.setRenderTarget(null); if (a >= 1) { renderer.render(flat, eyeCam); return }
    const clear = renderer.autoClear; renderer.autoClear = false; mat.blending = THREE.CustomBlending; mat.blendSrc = THREE.ConstantAlphaFactor; mat.blendDst = THREE.OneMinusConstantAlphaFactor; mat.blendAlpha = a; try { renderer.render(flat, eyeCam) } finally { renderer.autoClear = clear; mat.blending = THREE.NormalBlending } }
  let shownAt = 0, warmed = false
  // behind the loading screen: the mover's own program is built and used once
  // These programs are long, and a card that has never seen one builds it for seconds (24 Dec, a first visit: 5.2 to 5.7 s in ONE stop of the page, at second 10 of the loading). So they are asked for and nobody waits: until the last one
  // is ready the city is drawn the plain way, which behind the loading screen nobody sees. (Each one is asked for with the target that it will draw into: three.js makes another program for another one)
  let own3 = null, allBuilt = false
  function built() { if (allBuilt || !renderer.compile) return true; if (own3 === null) { own3 = [mat, nearest, copyMat]; const was = renderer.getRenderTarget(); try { for (const m of own3) { mesh.material = m; renderer.setRenderTarget(m === mat ? null : small); renderer.compile(flat, eyeCam) } } finally { mesh.material = mat; renderer.setRenderTarget(was) } }
    return allBuilt = own3.every((m) => { const p = renderer.properties.get(m).currentProgram; return p !== undefined && p.isReady() }) }
  function warm() { if (warmed || !main || !built()) return; const had = key.have; if (begin()) { warmed = true; show()
      put(copyMat.uniforms, key); copyMat.uniforms.tKey.value = key.tex; copyMat.uniformsNeedUpdate = true; mesh.material = copyMat; try { renderer.setRenderTarget(small); renderer.render(flat, eyeCam) } finally { mesh.material = mat; renderer.setRenderTarget(null) } } key.have = had }
  // once for each picture of the screen, while the camera moves. update() = the city's own changes (cars, new blocks): once for each new drawn picture
  // A picture that was begun is given up only early, and never two in a row (follow.js spoiled)
  let lookedAt = 0
  function giveUp(now) { if (J.face >= 0) { if (walls > 0 && !(spare && (climbs() || now - key.t0 + piecesMs + 1.1 * takes() > FLOW.OLDEST_MS))) return ''; if (walls > 0) sideMs = Math.max(sideMs, now - t0); return 'a side' } if (flies || given > 0 || stage === 'post' || now - lookedAt < 60) return ''; lookedAt = now
    if (!flies && now - t0 < .4 * takes() && wantTurn()) return 'a turn'   // (there is no room yet, and the hand turns to where nothing is: its side comes first, it costs a fifth)
    const up = rolls(); if (up !== 0 && now - t0 < .75 * Math.min(takes(), FLOW.END_MS)) { copy(P2, view.W); P2.y *= up > 0 ? FOLLOW.LEAD_HIGH : 1 / FOLLOW.LEAD_HIGH; if (tall(next.at, P2) > .95 * tall(key.pic.at, P2)) return 'the wheel' }   // (it shows no more of where the wheel goes than the picture on the screen)
    return view.spoiled(key.pic, next, fill.can() ? fill : null, (now - t0) / Math.min(takes(), FLOW.END_MS), FLOW.LOW) || (sooner(now) ? 'fewer dots' : '') }
  const sooner = (now) => { if (J.face >= 0 || stage === 'post' || stage === '') return false; const q = dots(S.SW / size.x); return q < J.q * .75 && takes(J.q) - (now - t0) > 1.4 * takes(q) }
  // No clock of the card (Safari has none): how long the parts really took shows in the time between the pictures of the screen. Four at a time, softly, and never far from what was measured behind the loading screen
  function learn(dt) { const g = part; part = 0; if (!(g > 0) || dt > 1000 || stats.work > dt * .6) { sumG = sumT = sumN = 0; return } sumG += g; sumT += dt; if (++sumN < 4) return
    const mean = sumT / 4, k = Math.max(.5, Math.min(2, (sumT - 12) / sumG)), was = learned || 1; let u = unit; if (mean > frameMs * 1.4) u *= Math.sqrt(k); else if (mean < frameMs * 1.2 && sumG / 4 > budget * .6) u *= Math.min(.97, Math.sqrt(k))
    unit = Math.max(.2, learned ? was / 4 : 0, Math.min(20, learned ? was * 4 : 20, u)); sumG = sumT = sumN = 0 }
  // update.pieces = what comes before it, piece by piece (cars, new blocks, water): between two drawn pictures nothing of the city is drawn, so each piece may have a picture of the screen of its own. A quick
  // computer does all of them at once, as before
  let jobAt = 0, jobsAt = -1e9
  function pieces(jobs, c0) { const p = kp.copy(camera.position), q = kq.copy(camera.quaternion), L = land, T = L !== null || c0 < dropsTo ? streamer() : null; let n = 0
    if (L !== null) { camera.position.copy(L.at.p); camera.quaternion.copy(L.at.q); camera.updateMatrixWorld() } else if (view.behind) camera.position.set(view.W.x, view.W.y, view.W.z)
    if (T !== null) { T.drop = function (s) { if (L === null && n++ < FLOW.LAND_DROPS) Object.getPrototypeOf(this).drop.call(this, s) }; if (L !== null) { T.dropFull = NOP; T.quick = true } }
    try { while (jobAt < jobs.length) { jobs[jobAt++](); if (performance.now() - c0 > FLOW.WORK_MS) break } } finally { camera.position.copy(p); if (T !== null) { delete T.drop; delete T.dropFull } if (L !== null) { camera.quaternion.copy(q); camera.updateMatrixWorld() } } return jobAt >= jobs.length && performance.now() - c0 <= FLOW.WORK_MS }
  function frame(now, update) { const jobs = update.pieces || null
    wholes = main !== null ? main.stats().frames : -2
    if (T !== null) answers()
    const dt = now - shownAt; shownAt = now; if (dt < 200 && dt > frameMs * 1.5) stats.late++; boosted(dt); budget = Math.min(frameMs * cardOf(), budget * 1.015)
    if (dt > 1000 && stage !== '') { t0 += dt - 250; key.t0 += dt - 250 }   // (the page was hidden, or stood still: not the card's time)
    if (T === null) learn(dt)
    if (!key.have && !begin()) { stats.whole++; drop(); if (jobs !== null) for (const j of jobs) j(); jobAt = 0; start(now, update); atKey(() => { while (stage !== '') { now1 = 'whole ' + stage; STEP[stage](true); parts++ } }); show(); return }
    const c0 = performance.now(), made1 = stats.keys
    // the picture on the screen gets too old to be moved well (new blocks came in, a slow card): the next one gets a larger share of the time
    haste = stage !== '' && key.t0 ? Math.max(1, Math.min(FLOW.HASTE, 1 + (c0 - key.t0 - Math.min(key.lead, FLOW.LEAD_MOST_MS) - oldMs()) / 80), hurry(), climbs() ? Math.min(FLOW.RUSH, calm / FLOW.CLIMB_MS * 1.4) : 1, flies && stats.pace < .97 ? FLOW.RUSH : 1) : 1; hasteSum += haste; hasteN++; if (haste > 1) stats.rushed = (stats.rushed || 0) + 1
    gaps.push(dt); if (gaps.length > 16) gaps.shift(); sumMs = sumMs * .8 + Math.max(0, Math.min(3000, dt) - Math.max(20, ...gaps.slice().sort((a, b) => a - b).slice(0, 2))); sumOf = sumOf * .8 + lastN; lastN = 0; perThing = sumOf > 60 ? sumMs / sumOf : perThing   // (over some pictures of the screen: the card has two or three of them waiting, so what a part costs shows later. The shortest gap of the last 16 is what the rest of the page takes)
    if (dt < 2000) gap += (Math.max(8, dt) - gap) * .3; const why = stage === '' ? '' : giveUp(now)
    const f = stage === '' ? wantSide() : -1
    if (f >= 0) { walls++; sideAt = stats.keys; stats.sides = (stats.sides || 0) + 1; faceOf = content(); startFace(f, sideOf) }
    if (stage === '' && jobs !== null && !(climbs() && now - jobsAt < FLOW.OLDEST_MS) && !pieces(jobs, c0)) now1 = 'jobs'   // (while the wheel runs the next picture comes first: cars and new blocks wait for it, 1.5 s at most)
    else if (stage === '' && fade !== null) { jobAt = 0; now1 = 'fade' }   // (both of its pictures are needed)
    else if (stage === '' && land !== null && !stands(now)) { jobAt = 0; now1 = 'wait' }
    else if (stage === '') { walls = 0; if (jobs !== null && jobAt >= jobs.length) jobsAt = now; jobAt = 0; start(now, update, land !== null ? land.at : null); parts++; now1 = 'update' }
    else if (why !== '' || taken()) away1(why || 'list taken')
    else atKey(() => { const made = J.face; do { now1 = stage; if (STEP[stage](false)) break } while (stage !== '' && (performance.now() - c0 < workMs() * (haste > 3 && heavyCard() ? 2 * haste : haste > 1 ? haste : .5) || urgent() && performance.now() - c0 < FLOW.STOP_MS || !flies && behind())); parts++; stats.parts++; if (stage === '' && made >= 0 && mk === rest1 && rest1.ready >> made & 1) fill.all &= ~(1 << made) })
    stats.card = budget; stats.unit = unit; if (leap !== null) { copy(view.V, leap); leap = null; toCamera(view.V, camera.position, camera.quaternion); camera.updateMatrixWorld(); keepLeft() }
    if (made1 !== stats.keys && stage === '' && boost > .5 && !climbs() && fade === null && land === null && performance.now() - c0 < FLOW.WORK_MS + 2 && (jobs === null || pieces(jobs, performance.now()))) { walls = 0; jobsAt = now; jobAt = 0; start(now, update); parts++ }   // (time is left: the next one is begun at once, a picture of the screen earlier)
    else if (made1 !== stats.keys && stage === '' && climbs() && fade === null && land === null && performance.now() - c0 < 4 * FLOW.WORK_MS && now - jobsAt < FLOW.OLDEST_MS) { start(now, update); parts++ }   // (while the wheel turns the next one is begun in the same picture of the screen)
    stats.work = performance.now() - c0; const w = stats.steps['page ' + now1] ||= [0, 0, 0]; w[0]++; w[1] += stats.work; w[2] = Math.max(w[2], stats.work); now1 = 'show'; timed({ ms: 0 }, [], show)
  }
  // The opening flight starts with a drawn picture of its first moments, made behind the loading screen (once to get everything ready, once more to see what one costs here)
  function first(p, q, lead, update) {
    if (!F() || !F().ready(scene) || !built()) return null; const one = () => { const c = performance.now(); let own = 0; guessed = 0; drop(); start(c, update, { p, q, lead }); atKey(() => { while (stage !== '') { now1 = 'first ' + stage; STEP[stage](true); parts++ } }); own = performance.now() - c; try { if (lens !== null && lens.done) renderer.readRenderTargetPixels(lens.done, 0, 0, 1, 1, dot) } catch {} const ms = performance.now() - c; if (T === null && guessed > 1) unit = Math.max(.2, Math.min(20, (ms - own * .5) / guessed * unit)); learned = T === null ? unit : 0; return ms }, dot = new Uint8Array(4)
    const ms = [one()]; if (ms[0] > 60) ms.push(one()); times.length = 0; full = 0; if (key.have && ms[ms.length - 1] > 45) { took(1, ms[ms.length - 1] * 2); isSlow() }   // (in parts it takes about twice as long)
    stats.first = ms; busy = false; if (fill.on) sizeRooms(Math.max(...ms))
    if (key.have && fill.on && slow && use.ready !== 31) { were.draw = count.draw; were.mirror = count.mirror; stats.roomMs = around(poseOf(p, q, pose()), update) } else were.draw = count.draw, were.mirror = count.mirror
    // Draw the actual opening composite once while the loader still covers it.
    if (slow && key.have && fill.on) paint(key, poseOf(camera.position, camera.quaternion, P3))
    opening = key.have; key.t0 = performance.now(); key.lead = lead; hasteSum = hasteN = 0; most = Math.max(3, Math.min(30, ms[ms.length - 1] / 20)); return ms }
  // How much slower than a good card is this one? 1 = the page's flights go as they were planned; 2 = the opening flight should go half as far in the same time (main.js), or it would creep
  const way = () => quick() || !slow ? 1 : Math.max(1, Math.min(6, (stats.keys > 3 ? stats.keyMs : full) / 250))
  const api = { built, see: () => [count.draw, were.draw, +perThing.toFixed(2), J.face, +view.stand.toFixed(0), +view.ease.toFixed(1), fill.ready, J.q, sideMs | 0], way, programs: { mover: mat, nearest, copy: copyMat }, keyNow: () => key, putKey: put, seenAs: seen, farText: FAR(reversed), after: null, ahead: null, regain, follow, around: (p, q, update) => around(poseOf(p, q, pose()), update), away() { untie(); endFade(); if (land !== null) unland(); left = false; jumped = !opening; seenAt = performance.now() }, idle, view, fill, first, get last() { return now1 + ' ' + (stats.work | 0) }, get stage() { return stage }, get age() { return (performance.now() - doneAt) / Math.max(1, stats.keyMs) }, wants, frame, warm, show, stats, get active() { return active }, get lastMove() { return last.move }, free: () => stage === '', key, drop: () => { drop(); endFade(); key.have = false }, get lens() { return lens }, ready() { sizes(); room(S.W, S.H) } }
  return api
}
