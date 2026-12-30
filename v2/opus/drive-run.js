// The drive itself: from the press of the button to the moment the visitor gets out. Keys, the camera behind the car, the small display, and what the rest of the city is told.
import * as THREE from 'three';
import { makeWorld } from './drive-world.js';
import { makeCar, H, CAR } from './drive-car.js';
import { makeCar as makeLook } from './drive-look.js';
import { makeVeil } from './drive-veil.js';
import { makePeople } from './drive-people.js';
import { mine } from './cars-traffic.js';
import { FOLLOW } from './follow.js';
import { FLOW } from './flow.js';
import { toLonLat } from '../geo.js';
// follow.js slows the hand's clock down where the drawn pictures come slowly. That is right for flying; a car that crawls is no car. So while one drives, things may be moved further between two pictures of the city, and no
// side pictures are made for a turn on the spot (?driveflow=0 = as in flight)
const LOOSE = [[FOLLOW, { PULL_PX: 340, PULL_SHARE: .25, LEASH: 4, TRAIL_MS: 900, TRAIL_END: 1500 }], [FLOW, { OLD_MS: 0, WORK_MS: 12, OLDEST_MS: 0 }]], loosen = new URLSearchParams(location.search).get('driveflow') !== '0';
let tight = null; const loose1 = (on) => { if (!loosen || on === (tight !== null)) return; if (on) tight = LOOSE.map(([o, v]) => { const was = {}; for (const k in v) { was[k] = o[k]; o[k] = v[k]; } return was; }); else { LOOSE.forEach(([o], i) => Object.assign(o, tight[i])); tight = null; } };
export const PACE = { SLOWEST: 8, LOW: .9, HIGH: .95 };      // slower than 8 m/s (18 mph) the foot is not taken off; it is taken off where the page runs slower than .9, and put down again above .95. Bridge at 22:00, full gas, 9 s, three times each: 93 m on without this rule at .53 of the time (top speed 31), 96 m with it at .90
const CAM = { BACK: 6.8, FAST: .7, UP: 2.25, AHEAD: 4.2, EYE: 1.14, FOV: 47, FOV_FAST: 8, LEAD: .19 }, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), wrap = (a) => (a > Math.PI ? a - 2 * Math.PI : a < -Math.PI ? a + 2 * Math.PI : a), ease = (t) => t * t * t * (t * (t * 6 - 15) + 10), toward = (dt, tau) => 1 - Math.exp(-dt / tau);
const PLAY = { KeyW: 0, ArrowUp: 0, KeyS: 1, ArrowDown: 1, KeyA: 2, ArrowLeft: 2, KeyD: 3, ArrowRight: 3, Space: 4 };

export async function makeDrive(page, D) {
  const { scene, camera, controls, field, canvas, sun } = page, cars = page.cars(), street = page.street(), night = () => 1 - THREE.MathUtils.smoothstep(page.moment()?.el ?? 60, -3, 8);
  const [world, look] = await Promise.all([makeWorld({ scene, field, cars, vehicles: page.vehicles(), traffic: () => cars?.traffic }), makeLook({ night0: (globalThis.__hours?.hour?.night ?? 0) > .01 })]);
  const people = makePeople({ campus: page.campus, world, redraw: page.redraw });
  const c = makeCar(world, mine), down = new Uint8Array(5), stats = { resets: 0, why: '', steps: 0, ms: 0, slowed: 1 }, hidden = makeVeil(field), veiled = new URLSearchParams(location.search).get('driveveil') !== '0'; let went = .5, took = .5, ran = 0;
  const veil = (on) => { const S = globalThis.__v2speed; if (S) S.veil = on && veiled ? hidden.veil : null; };
  look.root.visible = true; scene.add(look.root); D.root = look.root; D.ready = true;
  D.up = () => { look.shell.castShadow = look.tyres.castShadow = true; return true; };      // (cars-over.js asks once, just before it makes the shade of the kinds it has)

  // ── a place to stand
  const traffic = () => cars?.traffic;
  function floor(x, z, near) { const d = traffic()?.deck, h = d ? d(x, z, near) : null, ok = h !== null && !d.rim, wet = world.water(x, z); if (ok && (Math.abs(h - near) < 2.5 || wet || h < 3.3 && h > .03)) return h; return wet || h !== null && h > .42 && h < 3.4 ? null : world.street(x, z); }
  let nearY = 0;
  function free(x, z, cs, sn) {
    const y = floor(x, z, nearY); if (y === null) return false; for (let f = -2.4; f < 3; f += 2.4) if (world.inside(x + cs * f, z + sn * f)) return false; const N = world.collect(x, z, Math.max(0, y), true);
    for (let i = 0; i < N.m; i++) { const dx = N.rounds[i * 3] - x, dz = N.rounds[i * 3 + 1] - z; if (Math.abs(dx * cs + dz * sn) < 3 && Math.abs(dz * cs - dx * sn) < 1.3 + N.rounds[i * 3 + 2]) return false; }
    for (let i = 0; i < N.b; i++) { const dx = N.boxes[i * 5] - x, dz = N.boxes[i * 5 + 1] - z; if (Math.abs(dx * cs + dz * sn) < 5.2 && Math.abs(dz * cs - dx * sn) < 2) return false; }
    for (let i = 0; i < N.n; i++) { const o = i * 4; for (let t = 0; t <= 1; t += .1) { const dx = N.edges[o] + (N.edges[o + 2] - N.edges[o]) * t - x, dz = N.edges[o + 1] + (N.edges[o + 3] - N.edges[o + 1]) * t - z; if (Math.abs(dx * cs + dz * sn) < 3.2 && Math.abs(dz * cs - dx * sn) < 1.4) return false; } }
    for (let i = 0; i < N.t; i++) { const dx = N.things[i * 5] - x, dz = N.things[i * 5 + 1] - z, r = Math.max(N.things[i * 5 + 3], N.things[i * 5 + 4]); if (Math.abs(dx * cs + dz * sn) < 2.6 + r && Math.abs(dz * cs - dx * sn) < 1.2 + Math.min(r, .5)) return false; }
    return !(traffic()?.near(x, z) < 7.5);
  }
  async function find(x, z, near, cs = 0, sn = 0) { nearY = near; await world.around(x, z, 420); world.again(); const L = world.lane(x, z, free, 420, cs, sn) || world.lane(x, z, free, 2500); world.again(); if (L) L.y = floor(L.x, L.z, near); return L; }
  const seat = (L) => { c.put(L.x, L.z, L.a, L.y); said.name = L.name; tell(); };
  async function stand(x, z, near, cs, sn) { const L = await find(x, z, near, cs, sn); if (L) seat(L); return !!L; }

  // ── keys, mouse, gamepad
  let pads = false, lookX = 0, lookY = 0, idle = 9, drag = null, padR = false; const hold = { gas: 0, brake: 0, steer: 0, hand: false };
  addEventListener('gamepadconnected', () => { pads = true; });
  const typing = (e) => /^(INPUT|SELECT|TEXTAREA)$/.test(e.target?.tagName) || e.target?.isContentEditable;
  function key(e) {
    if (typing(e) || e.code === 'Space' && e.target?.closest?.('#explore')) return; if (e.type === 'keydown' && e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); leave(); return; } if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'KeyR') { if (e.type === 'keydown' && !e.repeat) back('key'); e.stopImmediatePropagation(); return; } const k = PLAY[e.code]; if (k === undefined) return; down[k] = e.type === 'keydown' ? 1 : 0; e.preventDefault(); e.stopImmediatePropagation();
  }
  const loose = () => down.fill(0), press = (e) => { if (e.button === 0 || e.button === 2) { drag = e.pointerId; } }, lift = () => { drag = null; }, move = (e) => { if (drag !== e.pointerId) return; lookX = clamp(lookX + e.movementX * .0052, -3.3, 3.3); lookY = clamp(lookY + e.movementY * .0032, -.16, .75); idle = 0; };
  function hands() {
    hold.gas = down[0]; hold.brake = down[1]; hold.steer = down[3] - down[2]; hold.hand = down[4] === 1; if (!pads) return;
    for (const p of navigator.getGamepads()) { if (!p || !p.connected || p.mapping !== 'standard') continue; const x = p.axes[0], b = p.buttons, rx = p.axes[2] || 0, ry = p.axes[3] || 0; if (Math.abs(x) > .12) hold.steer = clamp((x - Math.sign(x) * .12) / .84, -1, 1) * (.5 + .5 * Math.abs(x)); hold.gas = Math.max(hold.gas, b[7]?.value || 0); hold.brake = Math.max(hold.brake, b[6]?.value || 0); hold.hand ||= !!b[0]?.pressed;
      if (Math.abs(rx) > .15 || Math.abs(ry) > .15) { lookX = rx * 2.6; lookY = Math.max(-.16, ry * .6); idle = .6; } if (b[3]?.pressed && !padR) back('key'); padR = !!b[3]?.pressed; if (b[1]?.pressed) { leave(); return; } break; }
  }

  // ── the camera behind the car
  const eye = { yaw: 0, y: 0, d: CAM.BACK, lead: 0, fov: CAM.FOV, x: 0, z: 0, up: 0 }, from = { t: 1, ms: 1, p: new THREE.Vector3(), q: new THREE.Quaternion(), fov: 40 }, P = new THREE.Vector3(), Q = new THREE.Quaternion(), E3 = new THREE.Euler(0, 0, 0, 'YXZ'), oldP = new THREE.Vector3(), oldQ = new THREE.Quaternion();
  const swing = (ms) => { from.t = 0; from.ms = ms; from.p.copy(camera.position); from.q.copy(camera.quaternion); from.fov = camera.fov; };
  const settle = () => { eye.yaw = c.a; eye.y = c.y; eye.d = CAM.BACK; eye.lead = 0; lookX = lookY = 0; idle = 9; };
  // how far behind the car is there room for the lens: no house, no ground, no bridge in between
  function room(yaw, d, up) { const cs = Math.cos(yaw), sn = Math.sin(yaw), y0 = c.y + 1.15; for (let t = .25; t <= 1.001; t += .125) { const x = X - cs * d * t, z = Z - sn * d * t, y = y0 + (up - 1.15) * t; if (field.ready && field.heightIn(x, z, .32) > y - .15) return Math.max(1.6, d * (t - .125) - .15); } return d; }
  let X = 0, Z = 0, A = 0, last = 0, wall = 0, left = 0, aheadAt = 0;
  function chase(dt) {
    const v = Math.abs(c.u), k = Math.min(1, v / 30), slip = c.u > 4 ? clamp(Math.atan2(c.w, c.u), -.6, .6) * .55 : 0; eye.yaw += wrap(A + slip - eye.yaw) * toward(dt, .26 - .1 * k); eye.yaw = wrap(eye.yaw);
    idle += dt; if (idle > 1.1 && drag === null) { const f = toward(dt, v > 2 ? .4 : .9); lookX -= lookX * f; lookY -= lookY * f; if (Math.abs(lookX) + Math.abs(lookY) < .002) lookX = lookY = 0; }
    eye.lead += (clamp(c.r * CAM.LEAD, -.2, .2) * Math.max(0, 1 - Math.abs(lookX)) - eye.lead) * toward(dt, .32); eye.y += (c.y - eye.y) * toward(dt, .13); eye.fov += (CAM.FOV + CAM.FOV_FAST * k * k - eye.fov) * toward(dt, .5);
    const yaw = eye.yaw + lookX, up = CAM.UP + lookY * 4.2, want = CAM.BACK + CAM.FAST * k + clamp(c.ax, -8, 8) * .045, may = room(yaw, want, up); eye.d += (Math.min(want, may) - eye.d) * toward(dt, may < eye.d ? .05 : .45); if (eye.d > may) eye.d = Math.max(may, eye.d - dt * 60);
    const cs = Math.cos(yaw), sn = Math.sin(yaw), x = X - cs * eye.d, z = Z - sn * eye.d; let y = eye.y + up + Math.max(0, 3.4 - eye.d) * .35; const g = world.ground(x, z, c.y); y = Math.max(y, (g.edge ? c.y : g.y) + .65); const o = world.above(x, z, c.y); if (o !== null) y = Math.min(y, o - .35);
    P.set(x, y, z); E3.set(-Math.atan2(y - eye.y - CAM.EYE, eye.d + CAM.AHEAD), -(yaw + eye.lead) - Math.PI / 2, 0); Q.setFromEuler(E3); let fov = eye.fov;
    if (from.t < 1) { from.t = Math.min(1, from.t + dt * 1000 / from.ms); const w = ease(from.t), h = from.p.y > P.y + 6 ? w * w : w; P.set(from.p.x + (P.x - from.p.x) * w, from.p.y + (P.y - from.p.y) * h, from.p.z + (P.z - from.p.z) * w); Q.slerpQuaternions(from.q, Q, w); fov = from.fov + (fov - from.fov) * w; }
    camera.position.copy(P); camera.quaternion.copy(Q); if (Math.abs(camera.fov - fov) > (from.t < 1 ? .004 : .3)) {      // (in steps: the lake keeps its mirror picture only as long as the lens is the same, water.js)
      camera.fov = fov; camera.updateProjectionMatrix(); } controls.fitNear(from.t < 1 ? P.y : Math.min(P.y, 2.4)); camera.updateMatrixWorld();
  }

  // ── where the car was when the lens was there. On a slow computer the picture on the screen trails the camera set here (opus/follow.js); the car that is drawn into it must trail as much, or it swims
  const N = 128, W = 19, ring = new Float32Array(N * W), S = { t: 0, x: 0, y: 0, z: 0, a: 0, pitch: 0, roll: 0, steer: 0, turn: 0, slope: 0, bank: 0, lift: 0, wy: new Float32Array(4) }; let head = 0, held = 0;
  function note() { head = (head + 1) % N; held = Math.min(N, held + 1); const o = head * W; ring[o] = camera.position.x; ring[o + 1] = camera.position.y; ring[o + 2] = camera.position.z; ring[o + 3] = X; ring[o + 4] = c.y; ring[o + 5] = Z; ring[o + 6] = A; ring[o + 7] = c.pitch; ring[o + 8] = c.roll; ring[o + 9] = c.steer; ring[o + 10] = c.turn; ring[o + 11] = c.slope; ring[o + 12] = c.bank; ring[o + 13] = c.lift; for (let k = 0; k < 4; k++) ring[o + 14 + k] = c.wy[k]; ring[o + 18] = last; }
  function recall(p) {
    let best = head, least = 1e18; const far = (i) => { const o = i * W, a = ring[o] - p.x, b = ring[o + 1] - p.y, d = ring[o + 2] - p.z; return a * a + b * b + d * d; }; for (let n = 0; n < held; n++) { const i = (head - n + N) % N, d = far(i); if (d < least - 1e-9) { least = d; best = i; } else if (d > least + 400) break; }
    // between two notes: the share of the way from the one to the next
    let i = best, j = best, t = 0; const share = (a, b) => { const o = a * W, e = b * W, x = ring[e] - ring[o], y = ring[e + 1] - ring[o + 1], z = ring[e + 2] - ring[o + 2], l = x * x + y * y + z * z; return l < 1e-9 ? 0 : clamp(((p.x - ring[o]) * x + (p.y - ring[o + 1]) * y + (p.z - ring[o + 2]) * z) / l, 0, 1); };
    if (least > 1e-7) { const newer = (best + 1) % N, older = (best - 1 + N) % N; if (best !== head) { t = share(best, newer); j = newer; } if (t === 0 && held > 2 && older !== head) { i = older; j = best; t = share(older, best); } }
    const o = i * W, e = j * W, at = (k) => ring[o + k] + (ring[e + k] - ring[o + k]) * t, round = (k) => ring[o + k] + wrap((ring[e + k] - ring[o + k]) % (2 * Math.PI)) * t; S.x = at(3); S.y = at(4); S.z = at(5); S.a = round(6); S.pitch = at(7); S.roll = at(8); S.steer = at(9); S.turn = round(10); S.slope = at(11); S.bank = at(12); S.lift = at(13); for (let k = 0; k < 4; k++) S.wy[k] = at(14 + k); S.t = at(18);
  }
  // The picture on the screen follows the camera of the car through every place in between. Over a long way it must not: set between two pictures of the screen, the camera counts as a new place (flow.js)
  function jump() { c.cap = CAR.TOP; went = took = .5; ran = 0; X = c.x; Z = c.z; A = c.a; from.t = 1; settle(); held = 0; last = controls.clock(); chase(0); note(); oldP.set(1e9, 0, 0); page.redraw(); }
  let farAt = 0; const lost = () => { const d = camera.position.distanceToSquared(P); if (d < 45 * 45 || from.t < 1) { farAt = 0; return; } const t = performance.now(); if (farAt === 0) farAt = t; else if (t - farAt > 1500) { farAt = 0; setTimeout(() => { if (D.on) jump(); }); } };
  // On the first visit the card needs seconds for the programs of this car. Until then it is drawn as one more of the city's own cars, whose programs are there (cars-over.js knows both)
  const lent = () => { const L = globalThis.__over?.list || '', on = L.includes('cars') && !L.includes('mine'); look.all.visible = !on; return on; }; mine.ink = look.paint; mine.late = () => { if (held === 0) return 0; recall(camera.position); return clamp((last - S.t) / 1000, 0, 1.5); }; mine.lend = () => { if (held === 0 || !lent()) return null; recall(camera.position); return S; };
  const tellOthers = () => { mine.x = c.x; mine.z = c.z; mine.y = c.y; mine.cs = Math.cos(c.a); mine.sn = Math.sin(c.a); mine.vx = mine.vz = 0; };
  // from far away the page's own flight brings the visitor to the car (maplite.js: as from one place of the Explore menu to the next)
  function flight(way) {
    const map = globalThis.__map; if (!map) { jump(); return null; } const had = camera.position.clone(), hadQ = camera.quaternion.clone(), hadF = camera.fov; X = c.x; Z = c.z; A = c.a; from.t = 1; chase(0); const p = P.clone(), q = Q.clone(); camera.position.copy(had); camera.quaternion.copy(hadQ); camera.fov = hadF; camera.updateProjectionMatrix(); camera.updateMatrixWorld(); held = 0; note(); place();
    const f = new THREE.Vector3(0, 0, -1).applyQuaternion(q), k = p.y / Math.max(.03, -f.y), zoom = (d, lat) => map.getZoom() + Math.log2(map.distanceFor(map.getZoom(), lat) / d), [lng, lat] = toLonLat(p.x + f.x * k, p.z + f.z * k);
    return new Promise((ok) => { map.easeTo({ center: [lng, lat], zoom: zoom(k, lat), pitch: Math.acos(clamp(-f.y, 0, 1)) * 180 / Math.PI, bearing: Math.atan2(f.x, -f.z) * 180 / Math.PI, duration: clamp(900 + way * 2, 1000, 2800), essential: true }); map.once('moveend', ok);
      // A slow card cuts this flight short (flow.js: a picture close before the goal, a fade, and 1.4 s to glide the last metres): that is long enough to stand there and wait. The visitor may drive as soon as the street is there
      const E = map.ease, early = () => { if (map.ease !== E) return; if (E?.cut && performance.now() - E.t0 > 120) map.stop(); else requestAnimationFrame(early); }; if (E) requestAnimationFrame(early); });
  }
  const ray = new THREE.Vector3(); let lit = 1, litTo = 1, lookSun = 0, glow = 0;
  function place() {
    if (held === 0) return; recall(camera.position); const n = night(), over = !look.root.visible || D.drawn; glow += ((c.brake ? 1 : 0) - glow) * .5; let k = 0;
    if (!over && n < 1 && sun) { ray.copy(sun.position).sub(sun.target.position).normalize(); const t = performance.now(); if (t - lookSun > 200) { lookSun = t; litTo = ray.y > .04 ? 1 : 0; for (let d = 3; litTo && d < 90; d *= 1.5) if (field.ready && field.heightIn(S.x + ray.x * d, S.z + ray.z * d, .2) > S.y + ray.y * d / 1) litTo = 0; } lit += (litTo - lit) * .15; k = lit * .5; }
    look.put(S, n, glow, k, ray, 1 / Math.max(1, page.moment()?.exposure || 1)); look.root.updateMatrixWorld(true); if (D.on) lost();
  }
  D.place = () => { D.drawn = true; place(); D.drawn = false; };

  // ── the small display
  const say = document.createElement('div'), keys = document.createElement('div'), said = { mph: -1, name: '', at: 0, nameAt: 0, shown: null }; say.id = 'drive-say'; say.setAttribute('aria-live', 'off'); say.innerHTML = '<b>0</b><i>mph</i><span></span>'; keys.id = 'drive-keys'; keys.innerHTML = 'WASD or arrows drive &nbsp;|&nbsp; Space hand brake &nbsp;|&nbsp; drag to look &nbsp;|&nbsp; R back to the street &nbsp;|&nbsp; Esc get out';
  function tell(t = performance.now()) {
    const m = Math.round(Math.abs(c.u) * 2.23694); if (m !== said.mph && t - said.at > 90) { said.at = t; said.mph = m; say.firstChild.textContent = m; }
    if (t - said.nameAt > 300) { said.nameAt = t; const n = world.name(c.x, c.z, Math.cos(c.a), Math.sin(c.a), c.up); if (n) said.name = n; if (said.name !== said.shown) say.lastChild.textContent = said.shown = said.name; }
  }

  // ── back onto the street
  let busy = false, bad = 0, going = false;
  // Only a few metres: the lens swings over. Further: a short dark, and the car stands on the street (the lens used to fly there low over the water and through the trees, 4 to 9 seconds long)
  const dark = document.createElement('div'), wait = (ms) => new Promise((r) => setTimeout(r, ms)); dark.id = 'drive-dark';
  const dim = () => { document.body.append(dark); dark.offsetWidth; dark.style.opacity = 1; return wait(130); }, undim = () => { dark.style.opacity = 0; setTimeout(() => { if (dark.style.opacity === '0') dark.remove(); }, 200); };
  // until the lens that is shown has come to where the car wants it (follow.js), and the car is in the picture
  async function there() { const t0 = performance.now(); let n = 0; while (D.on && n < 6 && performance.now() - t0 < 1500) { await new Promise((r) => requestAnimationFrame(r)); n = camera.position.distanceToSquared(P) < 1 ? n + 1 : 0; } }
  async function back(why) {
    if (busy || !D.on) return; busy = true; stats.resets++; stats.why = why; D.log?.(why, c.x, c.z);
    try {
      const L = await find(c.x, c.z, c.y, Math.cos(c.a), Math.sin(c.a)); if (!L || !D.on) return; const far = Math.hypot(L.x - c.x, L.z - c.z); if (far < 12) { seat(L); settle(); held = 0; swing(450 + far * 6); return; }
      await dim(); if (!D.on) return; seat(L); jump(); await there();
    } finally { busy = false; bad = 0; undim(); }
  }

  // The lake's mirror costs as much as half a city picture, also where trees and banks hide the lake: from the street it is only drawn near the shore and on bridges
  let reach = null; const mirror = (on) => { const W = page.water?.()?.WATER; if (!W || on === (reach === null)) return; if (on) { W.MIRROR_FAR_M = reach; reach = null; } else { reach = W.MIRROR_FAR_M; W.MIRROR_FAR_M = 0; } };

  // ── one picture
  D.step = (now) => {
    const t = controls.clock(), t0 = performance.now(); controls.lastTs = null; controls.wasDriving = false; const dt = clamp((t - last) / 1000, 0, .1), real = clamp((now - wall) / 1000, .001, .3); last = t; wall = now; hands(); if (!D.on) return false;
    { const f = Math.exp(-real / .4); went = went * f + dt; took = took * f + real; ran = ran * f + Math.abs(c.u) * dt; stats.slowed = Math.min(1, went / took); const v = Math.abs(c.u);      // Where the pictures come too slowly for this speed the page lets everything run slower (follow.js). Then the car takes its foot off instead: it drives as fast as it really came along, and tries a little more when that goes well
      if (stats.slowed < PACE.LOW && v > PACE.SLOWEST) c.cap = Math.max(PACE.SLOWEST, Math.min(c.cap, Math.max(Math.min(c.cap, v + 1) - 8 * real, ran / took * 1.04))); else if (stats.slowed > PACE.HIGH) c.cap = Math.min(CAR.TOP, c.cap + 1.6 * real); } if (traffic()) traffic().state.speed = clamp(stats.slowed, .1, 1);      // (where the pictures come so slowly that the whole drive goes slower, the others do too)
    if (!busy) { left += dt; while (left >= H) { left -= H; c.step(hold.gas, hold.brake, hold.steer, hold.hand); stats.steps++; } }
    const B = controls.opts.bounds; if (B) { const x = clamp(c.x, B.minX + 20, B.maxX - 20), z = clamp(c.z, B.minZ + 20, B.maxZ - 20); if (x !== c.x || z !== c.z) { c.x = x; c.z = z; c.u *= .5; } }
    const cs = Math.cos(c.a), sn = Math.sin(c.a), vx = c.u * cs - c.w * sn, vz = c.u * sn + c.w * cs; X = c.x + vx * left; Z = c.z + vz * left; A = c.a + c.r * left; mine.x = c.x; mine.z = c.z; mine.y = c.y; mine.cs = cs; mine.sn = sn; mine.vx = vx; mine.vz = vz;
    if (c.wet && !busy) back('water');      // (at once: with 77 km/h the car went 9.5 m out over the lake before the slower look below saw it)
    if (reach === null) { const W = page.water?.()?.planes; if (W) for (const P of W) if (P.held === 0) P.held = -3; }   // (where it is drawn: in every sixth full picture, not in every third (water.js counts `held` up to 3 since the last one); it stays in its place on the water, and between two lies half a second)
    if (now - aheadAt > 400) { aheadAt = now; world.around(c.x + vx * 6, c.z + vz * 6, 200); world.shelters(); mirror(c.y > 1.2 || world.shore(c.x, c.z)); if (!busy) { if (c.lost > 1.2) back('air'); else if (world.inside(c.x, c.z) && !c.up) { bad += .4; if (bad > 1.1) back('inside'); } else bad = 0; } }
    people.step(c, camera.position); lent(); chase(dt); note(); const over = !look.root.visible; look.shell.castShadow = look.tyres.castShadow = over; if (!over) place(); tell(now); stats.ms += (performance.now() - t0 - stats.ms) * .05;
    const moved = oldP.distanceToSquared(camera.position) > 1e-7 || Math.abs(oldQ.dot(camera.quaternion)) < 1 - 1e-9; if (moved) { oldP.copy(camera.position); oldQ.copy(camera.quaternion); } else if (!over && (c.u !== 0 || glow > .01 && glow < .99)) page.redraw(); return moved;
  };

  // The card's programs for this car are asked for as soon as this file is there (cars-over.js, where the car stands ready but is not drawn). Nobody sets off before they are made: until then the city's own car would stand in for it, and glass and shade jump when it is changed
  async function made(most) { const t = performance.now(); for (;;) { const L = globalThis.__over?.list; if (!L || !L.includes('cars') || L.includes('mine')) return true; if (performance.now() - t > most) return false; await wait(40); } }
  // a place of the Explore menu, a home of the finder, a name that was clicked: they all send the page's camera on a flight. While somebody drives the camera is the car's, so he gets out first
  const flights = []; const menu = (e) => { if (e.target?.closest?.('#explore-places button, #explore-back')) leave(true); };
  const watch = (on) => { const map = globalThis.__map; if (!on) { for (const [k, f] of flights.splice(0)) if (f) map[k] = f; else delete map[k]; removeEventListener('click', menu, true); return; }
    addEventListener('click', menu, true); if (map) for (const k of ['easeTo', 'jumpTo']) { const own = Object.hasOwn(map, k) ? map[k] : null, f = map[k]; flights.push([k, own]); map[k] = function (...a) { leave(true); return f.apply(map, a); }; } };
  const kept = new Map(); let play = null;
  async function enter() {
    document.body.classList.add('drive-comes'); await made(5000);
    const d = camera.getWorldDirection(new THREE.Vector3()), p = camera.position, flat = Math.hypot(d.x, d.z) || 1, reach = p.y < 30 ? Math.min(30, d.y < -.03 ? p.y / -d.y * flat : 30) : d.y < -.05 ? Math.min(1200, p.y / -d.y * flat) : 500, x = p.x + d.x / flat * reach, z = p.z + d.z / flat * reach;
    mine.on = true; mine.x = x; mine.z = z; if (!await stand(x, z, p.y < 30 ? p.y - 2 : 0, d.x / flat, d.z / flat)) { mine.on = false; throw Error('no street near here'); } tellOthers();
    // the recorded cars of Guadalupe and West Campus (flow.js) cannot brake: they make room for the others, which can
    if (street) { for (const o of street.root.children) { kept.set(o, o.visible); o.visible = false; } play = street.update; street.update = () => false; }
    const way = Math.hypot(c.x - p.x, c.z - p.z, p.y - c.y), low = way > 10 && way < 250 && p.y < 30;      // (somebody who already stands in the street: a flight there would go through people, trees and shops, and took 6 s once)
    { settle(); if (low) await dim(); else if (way > 10) { await flight(way); await new Promise((r) => setTimeout(r)); } }
    controls.dispatchEvent({ type: 'start' }); controls.clearInputs?.(); controls.enabled = false; document.body.classList.add('driving'); document.body.append(say, keys); keys.style.opacity = 1; setTimeout(() => { keys.style.opacity = 0; }, 9000);
    for (const t of ['keydown', 'keyup']) addEventListener(t, key, true); addEventListener('blur', loose); canvas.addEventListener('pointerdown', press); addEventListener('pointermove', move); addEventListener('pointerup', lift); addEventListener('pointercancel', lift);
    settle(); held = 0; left = 0; last = controls.clock(); wall = performance.now(); oldP.set(1e9, 0, 0); swing(clamp(500 + Math.hypot(c.x - p.x, c.z - p.z, p.y) * 8, 500, 1400)); D.on = true; c.cap = CAR.TOP; went = took = .5; ran = 0; loose1(true); veil(true); watch(true); page.redraw(); going = true;
    if (low) { jump(); await there(); undim(); }
  }
  // flies: a flight of the page begins at once. The kick of the lens (flycam.js) would count as a hand on the camera and stop that flight, so here the lens narrows by itself
  const narrow = () => { const a = camera.fov, b = controls.fovBase, t0 = performance.now(), f = () => { if (D.on || controls.fxLive) return; const w = Math.min(1, (performance.now() - t0) / 900); camera.fov = a + (b - a) * ease(w); camera.updateProjectionMatrix(); if (w < 1) requestAnimationFrame(f); }; if (Math.abs(a - b) > .01) requestAnimationFrame(f); };
  function leave(flies) {
    if (!going) return; going = false; D.on = false; watch(false); people.stop(); dark.remove(); loose1(false); veil(false); mirror(true); mine.on = false; if (traffic()) traffic().state.speed = 1; look.all.visible = false; loose(); drag = null; for (const t of ['keydown', 'keyup']) removeEventListener(t, key, true); removeEventListener('blur', loose); canvas.removeEventListener('pointerdown', press); removeEventListener('pointermove', move); removeEventListener('pointerup', lift); removeEventListener('pointercancel', lift);
    if (street) { street.update = play; for (const [o, v] of kept) o.visible = v; kept.clear(); } say.remove(); keys.remove(); document.body.classList.remove('driving');
    // the flying camera goes on from the same view; its lens narrows back by itself (flycam.js: the kick of the lens)
    camera.position.x += 1e-4; camera.updateMatrixWorld();      // (set between two pictures: flow.js takes it for a new place and does not go on to where the car wanted the lens)
    controls.enabled = true; controls.lastTs = null; controls.syncFromCamera(); if (flies === true) { controls.fovKickNow = 0; controls.fxLive = false; narrow(); } else { controls.fovKickNow = camera.fov - controls.fovBase; controls.fxLive = true; } controls.dispatchEvent({ type: 'end' }); D.label(); page.redraw();
  }
  return { PACE, CAR, enter, leave, back, people, car: c, world, look, stats, eye, hidden, veil, to(x, z, a, y = 0) { c.put(x, z, a, y); jump(); } };
}
