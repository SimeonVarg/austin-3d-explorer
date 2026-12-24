// Smooth flight (Claude Opus 5.6, 23 Dec). Only with ?opus=1 and the lens (optics=1); ?flow=0 = every picture of the screen is a whole new city, as before.
// To draw the whole city takes 40 to 80 ms on the laptop. The screen wants a picture every 16.7 ms. So, as games do now ("frame generation"):
//  1. While the camera moves, the city is drawn into a picture of its own, in PARTS, some ms of work after each picture of the screen.
//  2. The screen shows the last complete picture, MOVED to where the camera is now: the depth of each dot says where it is in the city, so near
//     things move more than far ones. A turn is exact. What the old picture could not see (behind a corner) is filled from beside it for some
//     hundredths of a second, until the next complete picture.
// When the camera rests, the picture is a plain, whole one, as before. The moving part follows the city's own glide.js (Astra, 12 Nov).
import { parts as gate } from './pace.js'
const Q = new URLSearchParams(location.search), num = (k, d) => (Q.has(k) && isFinite(+Q.get(k)) ? +Q.get(k) : d)
export const FLOW = { ON: Q.get('opus') === '1' && Q.get('flow') !== '0' && Q.get('optics') === '1', FORCE: Q.get('flow') === '1',
  CARD: num('flowcard', .6),     // the share of a picture's time that a part may use on the card
  WORK_MS: num('flowwork', 6), OLD_MS: num('flowold', 140), HASTE: num('flowhaste', 3.5), RUSH: num('flowrush', 4), TEAR_PX: num('flowtear', 60),   // ...and the page's own work for it
  OVER_X: num('flowx', .06), OVER_Y: num('flowy', .05), LOW: num('flowlow', .8),   // the drawn picture is wider and higher than the screen: what a turn brings in is there already
  SCALE: num('flowscale', .8), LEAD_MS: num('flowlead', 700), PATH_MS: num('flowpath', 90),   // the dots of the drawn picture for each dot of the screen, one way, in flight (never under one for each point of the page)
  HOLD_MS: num('flowhold', 250), SLOW_MS: 21,                   // a card that draws the whole city faster than this needs none of it
  TRI_MS: 3e-6, PX_MS: 4e-6, COVER: .3, GROUP_MS: .35 }
const KEY = 'v2-flow-slow'
export function installFlow({ THREE, renderer, scene, camera, lensOf, dpr, waterOf = () => null, main = null }) {
  const gl = renderer.getContext(), reversed = !!renderer.capabilities.reversedDepthBuffer, F = () => renderer.__fast, size = new THREE.Vector2(), real = renderer.getDrawingBufferSize
  const stats = { keys: 0, shows: 0, parts: 0, late: 0, keyMs: 0, partsOf: 0, card: 0, work: 0, slow: null, whole: 0, steps: {}, size: [0, 0] }
  let slow = FLOW.FORCE; try { slow = slow || localStorage.getItem(KEY) === '1' } catch {}
  // ── is the camera on its way? (one jump is not a flight)
  const last = { p: new THREE.Vector3(), q: new THREE.Quaternion(), t: 0, move: -1e9, run: 0, dts: [] }, mo = { dt: 0, vel: new THREE.Vector3(), quat: new THREE.Quaternion(), have: false }, path = Array.from({ length: 24 }, () => ({ t: -1e9, p: new THREE.Vector3(), q: new THREE.Quaternion() })); let pathN = 0
  // A hand stops for a moment in the middle of a turn: the mode stays on for that time (a whole picture there, .1 s, made the next move late, and so on: 34 stops in one turn).
  let held = 0, touched = -1e9; for (const [k, f] of [['pointerdown', () => { held = performance.now() }], ['pointerup', () => { held = 0; touched = performance.now() }], ['pointercancel', () => { held = 0 }], ['blur', () => { held = 0 }], ['wheel', () => { touched = performance.now() }], ['keydown', () => { touched = performance.now() }]]) addEventListener(k, f, { capture: true, passive: true })
  const hold1 = (now) => held > 0 ? 5000 : now - touched < 1000 ? 450 : FLOW.HOLD_MS
  let active = false; if (globalThis.__warm) globalThis.__warm.calm = () => performance.now() - last.move > 900
  function wants(now) {
    const dt = now - last.t, d = last.p.distanceTo(camera.position), turn = 1 - Math.abs(last.q.dot(camera.quaternion)), moved = d > 1e-4 || turn > 1e-10
    if (moved) { const far = d > 400 || turn > .02; last.run = far ? 0 : now - last.move < 250 ? last.run + 1 : 1; last.move = now; if (far) key.have = false }
    // its speed: over the last tenth of a second (from one picture to the next the clock is not exact enough)
    if (last.run <= 1) { pathN = 0; mo.have = false } const h = path[pathN++ % 24]; h.t = now; h.p.copy(camera.position); h.q.copy(camera.quaternion)
    if (pathN > 1) { let a = null; for (let i = 2; i <= Math.min(24, pathN); i++) { a = path[(pathN - i) % 24]; if (now - a.t >= FLOW.PATH_MS) break } mo.dt = now - a.t; if (mo.dt > 0) { mo.vel.copy(camera.position).sub(a.p).multiplyScalar(1 / mo.dt); mo.quat.copy(a.q); mo.have = true } }
    last.p.copy(camera.position); last.q.copy(camera.quaternion); last.t = now
    if (!slow && last.run > 2 && dt < 250) { last.dts.push(dt); if (last.dts.length >= 4) { const s = last.dts.sort((a, b) => a - b); if (s[1] > FLOW.SLOW_MS) { slow = true; try { localStorage.setItem(KEY, '1') } catch {} } last.dts = [] } }
    stats.slow = slow; const was = active; active = slow && last.run >= 1 && now - last.move < hold1(now) && F() && F().ready(scene)
    if (was && !active) drop()
    return active
  }
  // ── the size of the drawn picture
  const S = { W: 0, H: 0, SW: 0, SH: 0 }
  function sizes() { real.call(renderer, size); const k = Math.min(1, Math.max(FLOW.SCALE, 1 / dpr())), SW = Math.round(size.x * k), SH = Math.round(size.y * k); if (S.SW !== SW || S.SH !== SH) { S.SW = SW; S.SH = SH; S.W = Math.round(SW * (1 + 2 * FLOW.OVER_X)); S.H = Math.round(SH * (1 + 2 * FLOW.OVER_Y)); key.have = false; drop() } stats.size = [S.W, S.H] }
  let lens = null, inKey = false; renderer.getDrawingBufferSize = function (t) { return inKey ? t.set(S.W, S.H) : real.call(this, t) }
  // ── one picture of the city, in parts
  const key = { have: false, eye: new THREE.Vector3(), M: new THREE.Matrix4(), row: new THREE.Vector4(), ground: new THREE.Vector3(), R: new THREE.Vector3(), U: new THREE.Vector3(), F: new THREE.Vector3(), far: 1 }
  const kp = new THREE.Vector3(), kq = new THREE.Quaternion(), livePos = new THREE.Vector3(), liveQuat = new THREE.Quaternion(), keyProj = new THREE.Matrix4(), vp = new THREE.Matrix4(), inv = new THREE.Matrix4(), tr = new THREE.Matrix4()
  let stage = '', hold = null, gen = null, lists = [], t0 = 0, parts = 0, more = false, doneAt = 0, haste = 1, leadOf = 0, wet = false; const took = []; let nothing = 0
  let river = [], graph = -1; const drop = () => { if (river.length > 0) for (const P of river) P.wasOn = false; river = []; stage = ''; hold = null; gen = null; gate.end() }, sp = () => globalThis.__v2speed, NOP = () => {}
  function atKey(fn) {   // the page's own camera stands at the drawn picture's place for the length of a part
    livePos.copy(camera.position); liveQuat.copy(camera.quaternion); camera.position.copy(kp); camera.quaternion.copy(kq); camera.updateMatrixWorld(true); inKey = true
    camera.setViewOffset(S.SW, S.SH, -(S.W - S.SW) / 2, -Math.round((S.H - S.SH) * (1 - FLOW.LOW)), S.W, S.H); camera.updateProjectionMatrix()
    try { fn() } finally { inKey = false; camera.clearViewOffset(); camera.updateProjectionMatrix(); camera.position.copy(livePos); camera.quaternion.copy(liveQuat); camera.updateMatrixWorld(true) }
  }
  // what the next thing costs on the card (a guess from its triangles and its size on the screen, made better by what the parts really took)
  function cost(n) { let px = S.W * S.H * .5; if (n.i >= 0 && !n.all) { const r = F().girth(n.i), a = r / Math.max(n.far, r) * (S.SH / 2) / tan; px = Math.min(px, Math.PI * a * a * FLOW.COVER) } else if (n.i < 0) px = 0; if (n.x === null) return 0; return ((n.i < 0 ? FLOW.GROUP_MS : .004) + n.tris * FLOW.TRI_MS + px * FLOW.PX_MS) * (n.x.lc || 1) }
  let tan = 1, budget = 8, frameMs = 16.7, calm = 500, hasteSum = 0, hasteN = 0
  // A picture that is moved too far tears at the edges of near towers. So a fast camera gets its next picture sooner, up to all of it in one go: `calm` = the time that one takes without haste
  function hurry() { if (!mo.have || !(mo.dt > 0)) return 1; const px = mo.vel.length() * (S.SH / 2) / tan / Math.max(40, camera.position.y * .7); return Math.min(FLOW.RUSH, px * calm / (2 * FLOW.TEAR_PX)) }
  const T = gl.getExtension('EXT_disjoint_timer_query_webgl2'), asked = []
  const timed = (guess, things, fn) => { if (T === null || asked.length > 12) return fn(guess, things); const q = gl.createQuery(); gl.beginQuery(T.TIME_ELAPSED_EXT, q); try { fn(guess, things) } finally { gl.endQuery(T.TIME_ELAPSED_EXT) } asked.push({ q, guess, things, stage: now1 }) }
  let now1 = ''
  function answers() { while (asked.length > 0 && gl.getQueryParameter(asked[0].q, gl.QUERY_RESULT_AVAILABLE)) { const a = asked.shift(), ms = gl.getQueryParameter(a.q, gl.QUERY_RESULT) / 1e6; gl.deleteQuery(a.q); if (gl.getParameter(T.GPU_DISJOINT_EXT)) continue
      const s = stats.steps[a.stage] ||= [0, 0, 0]; s[0]++; s[1] += ms; s[2] = Math.max(s[2], ms); if (a.guess.ms > .5 && a.things.length > 0) { const k = Math.pow(Math.min(3, Math.max(.33, ms / a.guess.ms)), .4); for (const x of a.things) x.lc = Math.min(30, Math.max(.05, (x.lc || 1) * k)) } } }
  function start(now, update, at = null) {
    sizes(); if (lens === null) lens = lensOf({ size: () => [S.W, S.H] })
    camera.updateMatrixWorld(); kp.copy(camera.position); kq.copy(camera.quaternion); tan = Math.tan(camera.fov * Math.PI / 360)
    const mid = Math.min(FLOW.LEAD_MS, took[0] ? 1.5 * [...took].sort((a, b) => a - b)[took.length >> 1] : 300)   // (it is shown from its end until the next one's end)
    // where will the camera be then? A flight of the page knows it exactly (api.ahead); a hand on the mouse goes on as it goes now
    if (at !== null) { leadOf = at.lead; kp.copy(at.p); kq.copy(at.q) }
    else if (api.ahead !== null && api.ahead(now + mid, kp, kq)) leadOf = mid
    else { leadOf = key.have && mo.have && mo.dt > 0 ? mid : 0; if (leadOf > 0) { kp.addScaledVector(mo.vel, leadOf); kq.slerpQuaternions(mo.quat, camera.quaternion, 1 + leadOf / mo.dt).normalize() } }
    t0 = now; parts = 0; stage = 'world'; hold = null; gate.open = true; const p = camera.position.clone(); camera.position.copy(kp); try { update() } finally { camera.position.copy(p) }
  }
  // things of a list drawn while time is left; true = the list is at its end
  function some(cam, all, more) { const g = { ms: 0 }, L = [], c0 = performance.now(); let end = false
    if (gen !== null) gen.again()
    timed(g, L, () => { for (;;) { if (gen === null) { if (lists.length === 0) { end = true; return } gen = F().parts(lists.shift(), scene, cam) }
      const q0 = LOG ? performance.now() : 0, r = gen.next(); if (LOG && before !== null) { const d = performance.now() - q0; if (d > 12) stats.long.push([now1, d | 0, before.i, before.tris | 0, before.x && before.x.o ? before.x.o.name || before.x.o.parent?.name || '?' : 'joined']) } if (LOG) before = r.done ? null : { i: r.value.i, tris: r.value.tris, x: r.value.x }; if (r.done) { gen = null; continue }
      const c = cost(r.value); if (!all && g.ms > 0 && (g.ms + c > budget * haste || performance.now() - c0 > FLOW.WORK_MS * (haste > FLOW.HASTE ? haste : Math.min(haste, 2)))) return
      g.ms += c; if (r.value.x) L.push(r.value.x) } })
    return end }
  const LOG = Q.has('flowlog'); let before = null; stats.long = []; stats.ages = []
  const listsOf = (l) => [l.opaque, l.transmissive, l.transparent].filter((x) => x.length > 0)
  const STEP = {
    world() { F().world(); graph = sp().graph; const w = waterOf(); river = []; if (w && w.look) { w.look(camera, river); w.looked = true } wet = river.length > 0; stage = river.length > 0 ? 'mirror' : 'hooks'; hold = null },
    mirror(all) { const P = river[0], w = waterOf(), mc = P.mirrorCam; let end = false; w.enter(P); try {
        if (hold === null) { hold = { camera: mc, ready: false }; renderer.hold = hold; try { renderer.setRenderTarget(P.rt); renderer.render(scene, mc) } finally { renderer.hold = null } lists = hold.ready ? listsOf(hold.list) : []; gen = null; more = false; if (!hold.ready) end = true; else if (!all) return true }
        if (!end) renderer.goOn(hold, (p) => { if (!more) { p.shadow(); p.open(); more = true } end = some(mc, all, true); if (end) p.shut() })
      } finally { w.leave(P) }
      if (end) { river.shift(); hold = null; if (river.length === 0) stage = 'hooks' } return true },
    hooks() { scene.onBeforeRender(renderer, scene, camera, null); hold = { camera, ready: false }; stage = 'open' },
    open() { const fresh = sp().graph === graph, h = scene.onBeforeRender, m = scene.matrixWorldAutoUpdate; renderer.hold = hold; scene.onBeforeRender = NOP; if (fresh) scene.matrixWorldAutoUpdate = false; try { lens.render() } finally { renderer.hold = null; scene.onBeforeRender = h; scene.matrixWorldAutoUpdate = m } if (!hold.ready) { drop(); return } keyProj.copy(camera.projectionMatrix); lists = listsOf(hold.list); stage = 'shadow' },
    shadow() { renderer.goOn(hold, (p) => p.shadow()); stage = 'draw'; gen = null; more = false },
    draw(all) { renderer.goOn(hold, (p) => { if (!more) { p.open(); more = true } if (some(camera, all)) stage = 'post' }); return true },
    post() { renderer.goOn(hold, (p) => p.shut()); timed({ ms: 0 }, [], () => lens.post()); finish() } }
  function finish() { stage = ''; hold = null; gate.end(); stats.keys++; took.push(performance.now() - t0); if (took.length > 5) took.shift(); stats.partsOf = parts; doneAt = performance.now(); const ms = doneAt - t0; if (hasteN > 0) calm += (Math.min(1200, ms * hasteSum / hasteN) - calm) * .4; hasteSum = hasteN = 0; stats.calm = calm; key.t0 = t0; key.lead = leadOf; if (LOG) stats.ages.push([ms | 0, leadOf | 0, wet ? 1 : 0, 0, 0]); stats.keyMs = stats.keyMs ? stats.keyMs + (ms - stats.keyMs) * .3 : ms
    seen(camera.matrixWorld, keyProj); key.W = S.W; key.H = S.H; key.ox = S.W / S.SW; key.oy = S.H / S.SH; key.down = 2 * (S.H - S.SH - Math.round((S.H - S.SH) * (1 - FLOW.LOW)) - (S.H - S.SH) / 2) / S.H; key.tex = lens.done.texture; key.depth = lens.full.depthTexture }
  // the page's own last picture, drawn whole for the screen: a flight begins with it
  function begin() { const k = main ? main.keep() : null; if (k === null) return false; seen(k.eye, k.proj); key.W = k.W; key.H = k.H; key.ox = key.oy = 1; key.down = 0; key.tex = k.texture; key.depth = k.depth; key.t0 = performance.now(); key.lead = 0; stats.begun = (stats.begun || 0) + 1; return true }
  function seen(eye, proj) { const inverse = tr.copy(eye).invert(), e = inv.copy(vp.multiplyMatrices(proj, inverse)).invert().elements, m = eye.elements, pm = proj.elements, cy = m[13]
    key.row.set(e[3], e[7], e[11], e[15]); key.far = camera.far; key.M.copy(proj).multiply(tr.copy(eye).setPosition(0, 0, 0).invert()); key.eye.set(m[12], m[13], m[14]); key.R.set(m[0], m[1], m[2]).multiplyScalar(1 / pm[0]); key.U.set(m[4], m[5], m[6]).multiplyScalar(1 / pm[5])
    key.F.set(-m[8], -m[9], -m[10]).addScaledVector(key.R, pm[8]).addScaledVector(key.U, pm[9]); if (cy > 1e-3) key.ground.set(-key.R.y / cy, -key.U.y / cy, -key.F.y / cy); else key.ground.set(0, 0, 0)
    key.have = true }
  // ── the picture for the screen: the last complete one, moved to the camera of now
  const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))
  const eyeCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), flat = new THREE.Scene()
  const mat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, vertexShader: 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    uniforms: { tKey: { value: null }, tKeyDepth: { value: null }, uRow: { value: new THREE.Vector4() }, uGround: { value: new THREE.Vector3() }, uKR: { value: new THREE.Vector3() }, uKU: { value: new THREE.Vector3() }, uKF: { value: new THREE.Vector3() }, uA: { value: new THREE.Matrix4() }, uB: { value: new THREE.Vector4() }, uNR: { value: new THREE.Vector3() }, uNU: { value: new THREE.Vector3() }, uNF: { value: new THREE.Vector3() }, uSteps: { value: num('flowsteps', 24) }, uFull: { value: new THREE.Vector2() }, uOver: { value: new THREE.Vector2(1, 1) }, uDown: { value: 0 }, uFar: { value: 1 }, uShow: { value: num('flowshow', 0) } },
    fragmentShader: `precision highp float; varying vec2 vUv;
    uniform sampler2D tKey, tKeyDepth; uniform vec4 uRow; uniform vec3 uGround, uKR, uKU, uKF; uniform mat4 uA; uniform vec4 uB; uniform vec3 uNR, uNU, uNF; uniform float uSteps; uniform vec2 uFull, uOver; uniform float uFar, uShow, uDown;
    float far1(vec2 k) {   // metres in front of the drawn picture's lens at k (-1 .. 1)
      float d = texelFetch(tKeyDepth, ivec2(clamp((k * 0.5 + 0.5) * uFull, vec2(0.0), uFull - 1.0)), 0).r;
      if (d == ${reversed ? '0.0' : '1.0'}) { float g = dot(uGround, vec3(k, 1.0)); return g * uFar > 1.0 ? 1.0 / g : uFar; }   // the sky, or the ground (it has no depth of its own)
      return 1.0 / max(dot(uRow.zw, vec2(${reversed ? 'd' : 'd * 2.0 - 1.0'}, 1.0)), 1e-9); }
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
    vec3 edge(vec2 k) { vec2 uv = k * 0.5 + 0.5, m = clamp(uv, vec2(0.0), vec2(1.0)); return sharp(clamp(2.0 * m - uv, vec2(0.0), vec2(1.0))); }   // (past the edge: its mirror image)
    void main() {
      vec2 want = vUv * 2.0 - 1.0; A = uA * vec4(uNF + want.x * uNR + want.y * uNU, 0.0);
      vec2 px = uFull * 0.5; float s0 = 1.0 / 4.0; if (uB.w < 0.0) s0 = min(s0, 0.8 * A.w / -uB.w);
      const float S1 = 1e-6; vec2 k1 = A.xy / A.w; float len = length((at(s0).xy - k1) * px); if (len > 420.0) { s0 *= 420.0 / len; len = length((at(s0).xy - k1) * px); }
      float n = clamp(ceil(len / 5.0), 1.0, uSteps), lo = s0, miss = 0.0; vec2 best = k1, back = k1; bool behind = false, found = false, hid = false; float deep = 0.0;
      for (float i = 1.0; i <= n; i++) { float s = max(S1, s0 * (1.0 - i / n)); vec3 p = at(s); float d = far1(p.xy);
        if (d <= p.z) { if (behind && p.z - d > 0.012 * d + 0.5 && i < n) { lo = s; continue; }
          float a = lo, b = s; vec3 q = p; float e = d; for (int j = 0; j < 5; j++) { float m = 0.5 * (a + b); q = at(m); e = far1(q.xy); if (e <= q.z) b = m; else a = m; }
          q = at(b); e = far1(q.xy);
          if (q.z - e < 0.012 * e + 0.5 + q.z * abs(a - b) * q.z) { found = true; best = q.xy; float w = A.w / max(e - uB.w, 1e-3); vec2 r = (w * uB.xy + A.xy) / (w * uB.w + A.w); if (length((r - best) * px) < 1.5) best = r; break; }
          if (!behind) { back = at(a).xy; deep = far1(back); hid = true; } behind = true; lo = s; continue; }
        behind = false; lo = s; }
      if (!found) { best = k1;
        if (hid) { float w = A.w / max(deep - uB.w, 1e-3); vec2 r = (w * uB.xy + A.xy) / (w * uB.w + A.w); vec2 o = 2.0 * back - r; best = far1(o) > deep * 0.7 ? o : back; miss = length((r - back) * px); } }   // hidden before: the mirror image of what is beside it
      vec3 col = edge(best); if (uShow > 0.5) col = mix(col, vec3(1.0, 0.0, 1.0), clamp(miss * 0.5, 0.0, 1.0));
      gl_FragColor = vec4(col, 1.0); }` })
  const mesh = new THREE.Mesh(tri, mat); mesh.frustumCulled = false; flat.add(mesh)
  function show() { camera.updateMatrixWorld(); const u = mat.uniforms; const m = camera.matrixWorld.elements, pm = camera.projectionMatrix.elements; u.uNR.value.set(m[0], m[1], m[2]).multiplyScalar(1 / pm[0]); u.uNU.value.set(m[4], m[5], m[6]).multiplyScalar(1 / pm[5]); u.uNF.value.set(-m[8], -m[9], -m[10]).addScaledVector(u.uNR.value, pm[8]).addScaledVector(u.uNU.value, pm[9])
    u.uA.value.copy(key.M); u.uB.value.set(camera.position.x - key.eye.x, camera.position.y - key.eye.y, camera.position.z - key.eye.z, 0).applyMatrix4(key.M)
    u.tKey.value = key.tex; u.tKeyDepth.value = key.depth; u.uRow.value.copy(key.row); u.uGround.value.copy(key.ground); u.uKR.value.copy(key.R); u.uKU.value.copy(key.U); u.uKF.value.copy(key.F); u.uFar.value = key.far; u.uFull.value.set(key.W, key.H); u.uOver.value.set(key.ox, key.oy); u.uDown.value = key.down
    mat.uniformsNeedUpdate = true; renderer.setRenderTarget(null); renderer.render(flat, eyeCam); stats.shows++; if (LOG && stats.ages.length > 0 && key.t0) { const a = stats.ages[stats.ages.length - 1]; a[3] = (performance.now() - key.t0 - key.lead) | 0; a[4] = Math.round(camera.position.distanceTo(key.eye)) } if (api.after !== null) api.after() }
  let shownAt = 0, warmed = false
  // behind the loading screen: the mover's own program is built and used once
  function warm() { if (warmed || !main) return; const had = key.have; if (begin()) { warmed = true; show() } key.have = had }
  // once for each picture of the screen, while the camera moves. update() = the city's own changes (cars, new blocks): once for each new drawn picture
  function frame(now, update) {
    if (T !== null) answers()
    const dt = now - shownAt; shownAt = now; if (dt < 200) { if (dt > frameMs * 1.5) { stats.late++; if (T === null) budget = Math.max(3, budget * .94) } else budget = Math.min(frameMs * FLOW.CARD, budget * 1.015) }
    if (!key.have && !begin()) { stats.whole++; drop(); start(now, update); atKey(() => { while (stage !== '') { now1 = 'whole ' + stage; STEP[stage](true); parts++ } }); show(); return }
    const c0 = performance.now()
    // the picture on the screen gets too old to be moved well (new blocks came in, a slow card): the next one gets a larger share of the time
    haste = stage !== '' && key.t0 ? Math.max(1, Math.min(FLOW.HASTE, 1 + (c0 - key.t0 - key.lead - FLOW.OLD_MS) / 80), hurry()) : 1; hasteSum += haste; hasteN++; if (haste > 1) stats.rushed = (stats.rushed || 0) + 1
    if (stage === '') { start(now, update); parts++; now1 = 'update' }
    else atKey(() => { do { now1 = stage; if (STEP[stage](false)) break } while (stage !== '' && performance.now() - c0 < FLOW.WORK_MS * (haste > 1 ? haste : .5)); parts++; stats.parts++ })
    stats.card = budget; stats.work = performance.now() - c0; const w = stats.steps['page ' + now1] ||= [0, 0, 0]; w[0]++; w[1] += stats.work; w[2] = Math.max(w[2], stats.work); show()
  }
  // The opening flight starts with a drawn picture of its first moments, made behind the loading screen (once to get everything ready, once more to see what one costs here)
  function first(p, q, lead, update) {
    if (!F() || !F().ready(scene)) return null; const one = () => { const c = performance.now(); drop(); start(c, update, { p, q, lead }); atKey(() => { while (stage !== '') { now1 = 'first ' + stage; STEP[stage](true); parts++ } }); return performance.now() - c }
    const ms = [one()]; if (ms[0] > 60) ms.push(one()); took.length = 0; if (key.have && ms[ms.length - 1] > 45) slow = true; key.t0 = performance.now(); key.lead = lead; stats.first = ms; hasteSum = hasteN = 0; return ms }
  const api = { after: null, ahead: null, first, get last() { return now1 + ' ' + (stats.work | 0) }, get stage() { return stage }, get age() { return (performance.now() - doneAt) / Math.max(1, stats.keyMs) }, wants, frame, warm, stats, get active() { return active }, get lastMove() { return last.move }, free: () => stage === '', key, drop: () => { drop(); key.have = false }, get lens() { return lens }, ready() { sizes(); if (lens === null) lens = lensOf({ size: () => [S.W, S.H] }) } }
  return api
}
