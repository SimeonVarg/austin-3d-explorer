// The driving cars and the walking people on top of the slid picture (Claude Opus 5.6). ?opus=1, off with ?carsover=0
// opus/flow.js draws the city some 10 to 30 times a second and slides that picture in between. Cars that are part of it stand on the
// road between two of them and then jump. So while flow is at work they are left out of it, and drawn here in every picture of the
// screen: the same shapes, paint, sun and shadows. What stands in front of them is asked from the depth of the city's picture.
// At rest it is the same: the city was drawn whole 15 to 30 times a second only because the cars in it moved. Now it is drawn once, kept,
// and shown again with the cars of now on it: smoother, and much less work for the card.
import * as THREE from 'three';
import { GRADE_GLSL, GRADE_UNIFORMS } from './grade.js';
const Q = new URLSearchParams(location.search);
export function installOver({ renderer, scene, camera, flow, cars, lens = null, street = null, people = null, slow = () => false }) {
  if (Q.get('carsover') === '0' || !cars?.over || !flow?.keyNow || !flow.farText) return null;
  const state = { on: false, draws: 0, ms: 0, list: '' }, over = new THREE.Scene(), all = [      // each kind joins when its programs are there; until then it stays in the city's picture
    { name: 'cars', root: () => cars.over.group, up: () => cars.state.ready && cars.over.group.children.length > 0, tick: (now) => cars.over.tick(now) },
    { name: 'street', root: () => street.root, up: () => !!street?.root && street.state().ready, tick: (now) => street.update(now) },
    { name: 'people', root: () => people().root, up: () => !!people?.(), tick: (now) => people().update(now, true) },
    { name: 'mine', root: () => globalThis.__drive.root, up: () => !!globalThis.__drive?.up(), tick: (now) => globalThis.__drive.place(now) }]; over.matrixWorldAutoUpdate = false;
  const U = { tKeyDepth: { value: null }, uRow: { value: new THREE.Vector4() }, uGround: { value: new THREE.Vector3() }, uFull: { value: new THREE.Vector2() }, uFar: { value: 1 }, ovA: { value: new THREE.Matrix4() }, ovB: { value: new THREE.Vector4() } };
  const VS = 'uniform mat4 ovA; uniform vec4 ovB; varying vec3 vOver;\n', FS = `varying vec3 vOver; ${flow.farText}
    void overHide() { if (vOver.z <= 0.) discard; vec2 k = vOver.xy / vOver.z; if (abs(k.x) > 1. || abs(k.y) > 1.) discard; if (vOver.z > far1(k) * 1.015 + .3) discard; }\n`;
  const PLACE = '\n vOver = (ovA * vec4(transpose(mat3(viewMatrix)) * OVMV, 0.)).xyw + ovB.xyw;\n';
  const last = (s, add) => { const i = s.lastIndexOf('}'); return s.slice(0, i) + add + s.slice(i); };
  const main = (s) => s.replace(/void\s+main\s*\(\s*(void)?\s*\)\s*\{/, '$& overHide();');
  // the shade of a walker in the city's own picture at 10:10: concrete 225 211 188 -> 123 125 128. day = the sun's light on level ground then, sky = what the sky gives beside it
  const SMOOTH = { quick: +(Q.get('oversmooth') ?? 4), slow: +(Q.get('oversmooth') ?? 2) };
  const SHADE = { tint: [.03, .07, .13], dark: .47, day: 1, sky: .3 };
  const made = new Map();
  function twin(m) {
    if (Array.isArray(m)) return m.map(twin); if (made.has(m)) return made.get(m); let c;
    if (m.isShaderMaterial) {      // spots of shade, lamps: they lie on the finished picture as they are
      c = m.clone(); c.uniforms = { ...m.uniforms, ...U }; c.vertexShader = VS + last(m.vertexShader, PLACE.replace('OVMV', '(inverse(projectionMatrix) * gl_Position).xyz')); c.fragmentShader = FS + main(m.fragmentShader);
    } else {
      c = m.clone(); const own = m.customProgramCacheKey.bind(m);
      c.onBeforeCompile = (s, r) => { m.onBeforeCompile.call(m, s, r); Object.assign(s.uniforms, U, GRADE_UNIFORMS);
        s.vertexShader = VS + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>' + PLACE.replace('OVMV', 'mvPosition.xyz'));
        s.fragmentShader = FS + GRADE_GLSL + '\n' + last(main(s.fragmentShader), '\n gl_FragColor.rgb = opusGrade(clamp(gl_FragColor.rgb, 0., 1.));\n'); };
      c.customProgramCacheKey = () => own() + '|over';
    }
    if (m.blending === THREE.AdditiveBlending) { c.blending = THREE.CustomBlending; c.blendSrc = m.premultipliedAlpha ? THREE.OneFactor : THREE.SrcAlphaFactor; c.blendDst = THREE.OneFactor; c.blendSrcAlpha = THREE.ZeroFactor; c.blendDstAlpha = THREE.OneFactor; }
    c.defines = m.defines; c.userData = m.userData; made.set(m, c); return c;
  }
  // Their shade in the sun: the city's picture has none of them, so it has not their shade either. The shape is laid flat on the ground along the
  // sun's rays and darkens what is there, where the ground stands in the sun (the city's own shadow picture says so) and only once: every dot of
  // shade has the same depth, so a second one at the same place is refused.
  const SUN = { ovSun: { value: new THREE.Vector3(0, 1, 0) }, ovTint: { value: new THREE.Vector3(...SHADE.tint) }, ovDark: { value: 0 } }, reversed = !!renderer.capabilities.reversedDepthBuffer, sun = () => scene.children.find((o) => o.isDirectionalLight && o.intensity > 1e-6 && o.castShadow);
  const FLAT = `vec4 shAt = vec4(transformed, 1.); float shY = 0.;
    #ifdef USE_INSTANCING
      shAt = instanceMatrix * shAt; shY = instanceMatrix[3].y;
    #endif
    shAt = modelMatrix * shAt; shY = (modelMatrix * vec4(0., shY, 0., 1.)).y + .02; shAt.xyz -= ovSun * max(0., shAt.y - shY) / ovSun.y; shAt.y = shY; shAt.w = 1.;
    vec4 mvPosition = viewMatrix * shAt; gl_Position = projectionMatrix * mvPosition;` + PLACE.replace('OVMV', 'mvPosition.xyz');
  const shadeOf = new Map(), shades = new THREE.Group();
  function shade(o) {
    const from = o.customDepthMaterial || null; let m = shadeOf.get(from);
    if (!m) {
      m = new THREE.ShadowMaterial({ transparent: false, side: THREE.DoubleSide, depthFunc: THREE.LessDepth, toneMapped: false, fog: false });
      m.onBeforeCompile = (s, r) => { from?.onBeforeCompile.call(from, s, r); Object.assign(s.uniforms, U, SUN);
        s.vertexShader = VS + 'uniform vec3 ovSun;\n' + s.vertexShader.replace('#include <defaultnormal_vertex>', 'vec3 transformedNormal = normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz);').replace('#include <project_vertex>', FLAT).replace('#include <worldpos_vertex>', 'vec4 worldPosition = shAt;');
        s.fragmentShader = FS + 'uniform vec3 ovTint; uniform float ovDark;\n' + last(main(s.fragmentShader), `\n float shLit = getShadowMask(); if (shLit < .02) discard; gl_FragColor = vec4(ovTint, 1.) * (shLit * ovDark); gl_FragDepth = ${reversed ? '.000001' : '.999999'};\n`); };
      const key = from ? from.customProgramCacheKey() : ''; m.customProgramCacheKey = () => key + '|over shade'; shadeOf.set(from, m);
    }
    const q = new THREE.InstancedMesh(o.geometry, m, 0); q.instanceMatrix = o.instanceMatrix; q.receiveShadow = true; q.castShadow = false; q.frustumCulled = false; q.renderOrder = -10; q.raycast = () => {}; return q;
  }
  function shine(list) {      // which of them have a shade now
    const L = sun(); shades.children = []; if (!L || Q.get('oversun') === '0') return; SUN.ovSun.value.copy(L.position).sub(L.target.position).normalize(); const up = SUN.ovSun.value.y; if (up < .03) return;
    const e = L.intensity * up; state.sunE = e; SUN.ovDark.value = SHADE.dark * Math.min(1, e / (e + SHADE.sky) * (SHADE.day + SHADE.sky) / SHADE.day);
    for (const m of list) for (const [o, q] of m.shades) if (o.visible && o.count > 0 && o.castShadow) { q.count = o.count; shades.children.push(q); }
  }
  const lights = () => scene.children.filter((o) => o.isLight);
  const has = (name) => all.some((m) => m.over && m.name === name);
  function dress(list) { over.children = [...lights(), shades, ...list.map((m) => m.root())]; over.environment = scene.environment; over.environmentIntensity = scene.environmentIntensity; over.environmentRotation.copy(scene.environmentRotation); over.fog = scene.fog; }
  function swap(list, on) { for (const m of list) { if (!m.pairs || m.kids !== m.root().children.length) { m.kids = m.root().children.length; m.pairs = []; m.root().traverse((o) => { if (o.material) m.pairs.push([o, o.material, twin(o.material)]); }); m.shades = []; m.root().traverse((o) => { if (o.isInstancedMesh && o.castShadow) m.shades.push([o, shade(o)]); }); } for (const [o, a, b] of m.pairs) o.material = on ? b : a; } }
  const B = new THREE.Vector4(), wide = new THREE.Vector2(), clearWas = new THREE.Color(); let layer = null;
  const glue = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, uniforms: { t: { value: null } }, vertexShader: 'void main() { gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'uniform sampler2D t; void main() { gl_FragColor = texelFetch(t, ivec2(gl_FragCoord.xy), 0); if (gl_FragColor.a + gl_FragColor.r + gl_FragColor.b <= 0.) discard; }' }), gluing = new THREE.Scene(), glueEye = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const gluer = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), glue); gluer.frustumCulled = false; gluing.add(gluer);      // after dark night2.js lays them on: lit by the street lamps, with their own lamps
  let dotsFrom = null; const dotsOf = (n) => { const F = lens?.full; if (!F || F.width !== wide.x || F.height !== wide.y || F.samples !== n || F.texture.type !== THREE.UnsignedByteType) return null; const a = renderer.properties.get(F); return a.__webglColorRenderbuffer?.[0] && a.__webglDepthRenderbuffer ? a : null; };   // the dots of the city's own smoothed picture, if they fit (what three.js holds for it on the card: made new, it is another one)
  function sheetOf() { renderer.getDrawingBufferSize(wide); const n = slow() ? SMOOTH.slow : SMOOTH.quick; if (layer && layer.width === wide.x && layer.height === wide.y && layer.samples === n && dotsFrom === dotsOf(n)) return layer; layer?.dispose();
    // (28 Dec) The many dots of a smoothed picture are only needed while it is drawn; what is read later is the plain copy. The whole picture of the city (street-lens.js) is drawn in one go, never between clear() and the copy of this layer: so both use the same dots (56 MB).
    // And nobody reads the depth of this layer: no plain copy of it (7 MB)
    dotsFrom = dotsOf(n); layer = new THREE.WebGLRenderTarget(wide.x, wide.y, { samples: dotsFrom ? 0 : n, depthBuffer: !dotsFrom, resolveDepthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false }); renderer.initRenderTarget(layer);
    if (dotsFrom) { const gl = renderer.getContext(), S = renderer.state, a = dotsFrom, b = renderer.properties.get(layer), fb = gl.FRAMEBUFFER, rb = gl.RENDERBUFFER; S.bindFramebuffer(fb, b.__webglMultisampledFramebuffer = gl.createFramebuffer()); gl.framebufferRenderbuffer(fb, gl.COLOR_ATTACHMENT0, rb, a.__webglColorRenderbuffer[0]); gl.framebufferRenderbuffer(fb, gl.DEPTH_ATTACHMENT, rb, a.__webglDepthRenderbuffer); layer.samples = n; layer.depthBuffer = true; b.__boundDepthTexture = null; S.bindFramebuffer(fb, null); }
    layer.isXRRenderTarget = true; layer.texture.colorSpace = renderer.outputColorSpace; state.samples = n; return layer; }
  const time = () => document.timeline?.currentTime ?? performance.now();      // the clock of the screen: even steps from picture to picture
  function draw(key = flow.keyNow()) {
    if (!state.on || !key?.have || !key.depth) return; const t0 = performance.now(), now = time(), list = all.filter((m) => m.over);
    for (const m of list) { m.root().visible = true; m.tick(now); } flow.putKey(U, key); U.ovA.value.copy(key.M);
    B.set(camera.position.x - key.eye.x, camera.position.y - key.eye.y, camera.position.z - key.eye.z, 0).applyMatrix4(U.ovA.value); U.ovB.value.copy(B);
    const S = renderer.shadowMap, a = S.autoUpdate, n = S.needsUpdate, c = renderer.autoClear; dress(list); swap(list, true); shine(list); S.autoUpdate = S.needsUpdate = false; renderer.autoClear = false;
    const sheet = sheetOf(), al = renderer.getClearAlpha(); renderer.getClearColor(clearWas);
    try { renderer.setRenderTarget(sheet); renderer.setClearColor(0, 0); renderer.clear(true, true, false); renderer.render(over, camera); renderer.setRenderTarget(null); glue.uniforms.t.value = sheet.texture; gluer.material = renderer.night2?.on ? renderer.night2.glue(sheet, camera) : glue; renderer.render(gluing, glueEye); } finally { renderer.setClearColor(clearWas, al); S.autoUpdate = a; S.needsUpdate = n; renderer.autoClear = c; for (const m of list) m.root().visible = false; swap(list, false); }
    state.draws++; state.ms += (performance.now() - t0 - state.ms) * .05;
  }
  // ── at rest
  const K = { have: false, eye: new THREE.Vector3(), M: new THREE.Matrix4(), row: new THREE.Vector4(), ground: new THREE.Vector3(), R: new THREE.Vector3(), U: new THREE.Vector3(), F: new THREE.Vector3(), far: 1 }, at = new THREE.Matrix4(), by = new THREE.Matrix4(), dots = new THREE.Vector2();
  const flat = new THREE.Scene(), flatEye = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), sheet = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: { t: { value: null } }, vertexShader: 'varying vec2 vUv; void main() { vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'uniform sampler2D t; varying vec2 vUv; void main() { gl_FragColor = vec4(texture2D(t, vUv).rgb, 1.); }' });
  { const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), sheet); q.frustumCulled = false; flat.add(q); }
  // the whole picture that was drawn just now is kept, and gets its cars
  function took() { K.have = false; camera.updateMatrixWorld(); const k = lens.keep((e, p) => e.equals(camera.matrixWorld) && p.equals(camera.projectionMatrix)); if (k === null) { lens.post(); return; } flow.seenAs(K, k.eye, k.proj); K.W = k.W; K.H = k.H; K.depth = k.depth; K.tex = k.texture; at.copy(k.eye); by.copy(k.proj); show(); }
  function show() { sheet.uniforms.t.value = K.tex; renderer.setRenderTarget(null); renderer.render(flat, flatEye); draw(K); }
  let odd = false;
  function still() {
    if (!state.on || !K.have) return false; camera.updateMatrixWorld(); renderer.getDrawingBufferSize(dots); if (!at.equals(camera.matrixWorld) || !by.equals(camera.projectionMatrix) || dots.x !== K.W || dots.y !== K.H) { K.have = false; return false; }
    if (camera.position.y > 900) return false; if (camera.position.y > 250 && (odd = !odd)) return true;      // (from high up a car moves less than a dot in a picture: every second one is enough)
    show(); state.stills = (state.stills || 0) + 1; return true;
  }
  // the programs are asked for once, and nobody waits for them: until they are there the cars stay in the city's picture
  // One object after the other, a few ms in each picture: all of them in one go stopped the page for .3 s
  function warm(m) { m.asked = true; dress([m]); swap([m], true); swap([m], false); m.todo = []; m.waits = []; m.root().traverse((o) => { if (o.material) m.todo.push(o); }); m.todo.push(...m.shades.map((a) => a[1])); }
  function warmStep(m) {
    const t0 = performance.now(); dress([m]); swap([m], true); shades.children = [];
    try { while (m.todo.length && performance.now() - t0 < 4) { const o = m.todo.pop(), kids = o.children, x = o.visible; o.visible = true; o.children = []; try { m.waits.push(renderer.compileAsync(o, camera, over)); } finally { o.children = kids; o.visible = x; } } } finally { swap([m], false); }
    if (!m.todo.length) { m.todo = null; Promise.all(m.waits).then(() => { m.ready = true; }).catch((e) => console.warn('[cars over]', m.name, e.message)); }
  }
  // on: the city is drawn without them, and draw() puts them on it. True: the city has to be drawn again
  function use(on) { let changed = false; for (const m of all) { if (on && !m.asked && m.up() && !all.some((x) => x.todo)) warm(m); if (on && m.todo) warmStep(m); const to = on && !!m.ready; if (to === !!m.over) continue; m.over = to; m.root().visible = !to; if (m.name === 'cars') cars.over.on = to; changed = true; }
    if (changed) { state.on = all.some((m) => m.over); state.list = all.filter((m) => m.over).map((m) => m.name).join(' '); K.have = false; } return changed; }
  flow.after = () => draw(); window.__over = state; return { use, still, took, has, state };
}
