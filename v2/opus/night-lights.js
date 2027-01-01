// night-lights.js: the famous lights of downtown after sunset (the blue lines of One Congress Plaza, the violet crown of The Independent, the Austonian's blue curve …) and the deep blue
// of the evening sky. Lines and glowing surfaces lie on the edges of the city's own models (opus/night-lights.json); one mesh, one program, one draw. ?nightlights=0 = off
import { deckSheet } from './hours.js';
const q = new URLSearchParams(location.search), num = (k, d) => (q.has(k) && isFinite(+q.get(k)) ? +q.get(k) : d);
const ON = q.get('nightlights') !== '0', LINE = num('nline', 1), SKIN = num('nskin', 1), SKY = num('nsky', 1), MIR = num('nmir', 1), STAR = num('nstar', 3.5);
const lin = (v) => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; };

function build(THREE, d) {
  const streets = [...(d.roads || []).map((r) => { const o = [r[0], r[1]]; for (let p = 2; p < r.length; p += 2) o.push(r[p], .05, r[p + 1]); return o; }), ...(d.decks || [])];      // (decks: the same with the height of a raised road in it)
  let nv = 0, ni = 0; for (const l of d.lines) { const n = (l.length - 5) / 3 - 1; nv += n * 4; ni += n * 6; } for (const s of d.skins) { const n = (s.length - 7) / 3; nv += n; ni += n; } for (const r of streets) { const n = (r.length - 2) / 3 - 1; nv += n * 4; ni += n * 6; }
  const pos = new Float32Array(nv * 3), to = new Float32Array(nv * 3), rgb = new Float32Array(nv * 3), way = new Float32Array(nv * 2), ix = new Uint32Array(ni); let v = 0, i = 0;
  for (const l of d.lines) { const w = l[3] / 100, k = l[4] / 100 * LINE, c = [0, 1, 2].map((j) => l[j] / 255 * k);
    for (let p = 5; p + 5 < l.length; p += 3) { const a = [l[p] / 10, l[p + 1] / 10, l[p + 2] / 10], b = [l[p + 3] / 10, l[p + 4] / 10, l[p + 5] / 10];
      for (let e = 0; e < 4; e++) { const f = e < 2; pos.set(f ? a : b, (v + e) * 3); to.set(f ? b : a, (v + e) * 3); rgb.set(c, (v + e) * 3); way.set([(e & 1 ? 1 : -1) * (f ? 1 : -1), w], (v + e) * 2); }
      ix.set([v, v + 1, v + 2, v + 2, v + 1, v + 3], i); v += 4; i += 6; } }
  for (const s of d.skins) { const y0 = s[3] / 10, y1 = s[4] / 10, k0 = s[5] / 100, k1 = s[6] / 100;
    for (let p = 7; p + 8 < s.length; p += 9) { const t = [0, 1, 2].map((j) => [s[p + j * 3] / 10, s[p + j * 3 + 1] / 10, s[p + j * 3 + 2] / 10]), A = t[1].map((x, j) => x - t[0][j]), B = t[2].map((x, j) => x - t[0][j]), n = [A[1] * B[2] - A[2] * B[1], A[2] * B[0] - A[0] * B[2], A[0] * B[1] - A[1] * B[0]], L = Math.hypot(...n) || 1, side = .62 + .30 * n[0] / L + .16 * n[2] / L, flat = Math.abs(n[1]) / L;
      for (const P of t) { const h = Math.min(1, Math.max(0, (P[1] - y0) / (y1 - y0))), k = (k0 + (k1 - k0) * h) * SKIN * side * (1 - .55 * flat); pos.set(P, v * 3); to.set(P, v * 3); rgb.set([0, 1, 2].map((j) => s[j] / 255 * k), v * 3); way.set([0, 0], v * 2); ix[i++] = v++; } } }
  const upTo = i;      // (the lake's mirror draws only as far as here: the streets lie too low to be seen in it)
  // the streets: from far away their lamps run together into a ribbon of light (near by only the lamps' own circles are there)
  let deckFrom = 0; for (const [ri, r] of streets.entries()) for (let p = 2; p + 5 < r.length; p += 3) { if (ri < (d.roads || []).length) deckFrom = v + 4; const lit = r[1] / 100, a = [r[p], r[p + 1], r[p + 2]], b = [r[p + 3], r[p + 4], r[p + 5]];
   
    for (let e = 0; e < 4; e++) { const f = e < 2; pos.set(f ? a : b, (v + e) * 3); to.set(f ? b : [2 * b[0] - a[0], b[1], 2 * b[2] - a[2]], (v + e) * 3); rgb.set([.60 * lit, .45 * lit, .25 * lit], (v + e) * 3); way.set([e & 1 ? 1 : -1, -r[0] / 10], (v + e) * 2); } ix.set([v, v + 1, v + 2, v + 2, v + 1, v + 3], i); v += 4; i += 6; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('to', new THREE.BufferAttribute(to, 3)); g.setAttribute('rgb', new THREE.BufferAttribute(rgb, 3)); g.setAttribute('way', new THREE.BufferAttribute(way, 2)); g.setIndex(new THREE.BufferAttribute(ix, 1)); g.computeBoundingSphere(); g.userData.upTo = upTo; g.userData.deckFrom = deckFrom; return g;
}
// a line is a strip that always turns to the camera and never gets thinner than about a pixel (a thinner one is paler instead): no flicker from far away
const VERT = `attribute vec3 to, rgb; attribute vec2 way; varying vec3 vC; varying vec2 vS; uniform float on, px;
  void main() { vec3 q = position; if (way.y < 0.) { vec2 t = to.xz - position.xz; t /= max(length(t), 1e-3); q.xz += vec2(-t.y, t.x) * way.y * -.5 * way.x; } vec4 a = modelViewMatrix * vec4(q, 1.), b = modelViewMatrix * vec4(to, 1.); float d = max(length(a.xyz), 1.), w = way.y, k = 1.; vS = vec2(way.x, way.y < 0. ? 1. : 0.); if (way.y < 0.) k = smoothstep(110., 520., d);
    if (w > 0.) { float p = w * px / d; k = clamp(p / 2., .45, 1.); w *= max(1., 2. / p); vec3 t = b.xyz - a.xyz, s = cross(t, a.xyz); s /= max(length(s), 1e-5); a.xyz += s * w * .5 * way.x - normalize(t) * w * .35; a.xyz *= 1. - min(.5, .9 + d * .0006) / d; } else a.xyz *= 1. - min(.5, way.y < 0. ? .3 + d * .003 : .12 + d * .0005) / d;
    vC = rgb * k * on; gl_Position = projectionMatrix * a; }`;
const FRAG = (k) => `uniform float gain; varying vec3 vC; varying vec2 vS; void main() { float e = 1. - abs(vS.x); vec3 c = vC; float m = max(c.r, max(c.g, c.b)); if (vS.y > .5) c *= .45 + .55 * (1. - vS.x * vS.x); else c += e * e * .16 * m * step(.0001, abs(vS.x)); gl_FragColor = vec4(${k ? 'c * c * gain' : 'c'}, 1.); }`;

export async function installNightLights({ THREE, scene, camera, renderer, night, exposure, redraw, ready }) {
  if (!ON) return null; const k = Math.min(1, Math.max(0, night())); if (!(k > .02)) return null;
  const mine = []; let shown = !ready; const add = (o) => { mine.push(o); o.visible = shown; scene.add(o); return o; }; ready?.then(() => { shown = true; for (const o of mine) o.visible = true; redraw(); });
  const E = Math.max(1, exposure()), api = (window.__nightlights = { mesh: null, sky: null });
  // the sky: blue that is deepest high up and lighter near the ground, added on top of the night that is there. Drawn with the sky, before the city
  if (SKY > 0) { const sky = (m) => new THREE.ShaderMaterial({ side: THREE.BackSide, blending: THREE.AdditiveBlending, transparent: false, depthTest: false, depthWrite: m, fog: false, toneMapped: false,
      vertexShader: 'varying vec3 vD; void main() { vD = position; vec4 p = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * p; }',
      uniforms: { gain: { value: new THREE.Vector2(SKY * k, 26 * MIR / E) } }, fragmentShader: `varying vec3 vD; uniform vec2 gain; void main() { float y = normalize(vD).y, h = exp(-max(y, 0.) * 5.5), g = smoothstep(-.014, .004, y); vec3 c = (mix(vec3(.010, .044, .165), vec3(.040, .105, .300), h) + vec3(.045, .022, .0) * exp(-max(y, 0.) * 26.)) * g * gain.x; gl_FragColor = vec4(${m ? 'c * c * gain.y' : `c + (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 255.`}, 1.); }` });
    const g = new THREE.SphereGeometry(camera.far * .78, 32, 24), s = new THREE.Mesh(g, sky(false)), m = new THREE.Mesh(g, sky(true)); s.name = 'night blue'; m.name = 'night blue, mirrored'; s.renderOrder = -9.9; m.renderOrder = -9.9; s.frustumCulled = m.frustumCulled = false; m.userData.reflect = true; m.layers.set(7);
    for (const o of [s, m]) { o.onBeforeRender = function (r, sc, cam) { this.matrixWorld.makeTranslation(cam.matrixWorld.elements[12], cam.matrixWorld.elements[13], cam.matrixWorld.elements[14]); this.modelViewMatrix.multiplyMatrices(cam.matrixWorldInverse, this.matrixWorld); }; o.matrixAutoUpdate = o.matrixWorldAutoUpdate = false; add(o); } api.sky = s; redraw(); }
  // the lake at night: still water draws long streaks of every light on the shore (the same water program, other numbers)
  const lake = num('nlake', 1); if (lake > 0) { let left = 40; const seek = () => { let n = 0; scene.traverse((o) => { const u = o.material?.uniforms; if (u?.distort && u.reflGain && !o.material.userData.night) { o.material.userData.night = n = 1; u.distort.value.y *= 1 + 1.6 * lake * k; u.distort.value.x *= 1 - .35 * k; u.spread.value *= 1 + .8 * lake * k; u.reflGain.value *= 1 + .6 * lake * k; api.lake = true; } else if (u?.distort && u.reflGain) n = 1; }); if (n) redraw(); else if (left-- > 0) setTimeout(seek, 1000); }; seek(); }
  const r = await fetch(new URL('./night-lights.json', import.meta.url)); if (!r.ok) throw Error('night-lights.json ' + r.status); const d = await r.json(); for (const s of d.dots || []) for (let p = 5; p + 2 < s.length; p += 3) d.lines.push([...s.slice(0, 5), s[p], s[p + 1] + .3, s[p + 2], s[p], s[p + 1] - .3, s[p + 2]]);      // (dots: single small lamps, like those wound round the trees of Congress Avenue: color, width, strength, then x, y, z of each)
  const g = build(THREE, d), size = new THREE.Vector2();
  const shore = new THREE.BufferGeometry(); for (const n in g.attributes) shore.setAttribute(n, g.attributes[n]); shore.setIndex(g.index); shore.setDrawRange(0, g.userData.upTo); shore.boundingSphere = g.boundingSphere;
  const make = (mirror, own) => { const o = new THREE.Mesh(own || (mirror ? shore : g), new THREE.ShaderMaterial({ name: mirror ? 'famous lights, mirrored' : 'famous lights', vertexShader: VERT, fragmentShader: FRAG(mirror), uniforms: { gain: { value: 15 * MIR / E }, on: { value: k }, px: { value: 800 } }, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: !mirror, depthWrite: mirror, fog: false, toneMapped: false }));
    o.name = o.material.name; o.renderOrder = mirror ? 6 : 7; if (mirror) { o.userData.reflect = true; o.layers.set(7); } o.frustumCulled = false;
    o.onBeforeRender = (rr, sc, cam) => { const t = rr.getRenderTarget(), h = t ? t.height : rr.getDrawingBufferSize(size).y, p = h * .5 * cam.projectionMatrix.elements[5], u = o.material.uniforms.px; if (u.value !== p) { u.value = p; o.material.uniformsNeedUpdate = true; } }; return add(o); };
  api.mesh = make(false); api.mirror = make(true);
  // the floodlights of a crown: what is there gets brighter and keeps its own detail (the same program; only the card's blending is another)
  if (d.floods?.length) { const f = make(false, build(THREE, { lines: [], skins: d.floods })); f.name = 'flood lights'; f.material.blendEquation = THREE.AddEquation; f.material.blendSrc = THREE.DstColorFactor; f.renderOrder = 6.9; api.flood = f; }
  // stars: lamps so strong that one sees them as a star from every distance (the moonlight towers). The same program; it only thinks the picture is smaller, so its least width of 2 points becomes STAR points
  if (d.stars?.length) { const f = make(false, build(THREE, { lines: d.stars, skins: [] })), full = f.onBeforeRender, own = f.material.uniforms.px; f.name = 'star lamps'; f.renderOrder = 7.1; f.onBeforeRender = (...a) => { const was = own.value; full(...a); const t = a[0].getRenderTarget(), h = t ? t.height : a[0].getDrawingBufferSize(size).y; own.value *= Math.min(1, 2 / (STAR * h / 720)); if (own.value !== was) f.material.uniformsNeedUpdate = true; }; api.stars = f; }
  // the bridges: their light lies on the deck that is really drawn (hours.js reads the height from the deck itself)
  deckSheet(scene).then((S) => { if (!S) return; const P = g.attributes.position, T = g.attributes.to; let n = 0; for (let i = g.userData.deckFrom; i < P.count; i++) for (const A of [P, T]) { const h = S.at(A.getX(i), A.getZ(i), 3); if (h && h[2] > .2) { A.setY(i, h[2] + .3); n++; } } P.needsUpdate = T.needsUpdate = true; api.decks = n; redraw(); }).catch((e) => console.warn('[night lights] bridges', e.message));
  redraw(); return api;
}
