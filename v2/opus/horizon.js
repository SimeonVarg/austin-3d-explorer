// The land round the city, out to the end of the view (?opus=1; ?horizonland=0 switches it off).
//
// Why: the city's own trees end 5 to 9 km from the middle, and past them the ground showed the January air photo bare: leafless trees,
// dry grass, pale roofs. Seen at one degree over the land that is wrong twice: it is summer in this city, and at such an angle a real
// eye sees tree crowns and hardly any ground between them. So past the last tree the land is painted as an eye would meet it: the
// share of crowns in the way comes from the real tree cover there and the angle of the look, the rest is the open ground's own colour.
//
//   hzPaint   that rule, as GLSL. ground.js uses it where the ground runs out of trees, and the ring uses it, so they meet unseen.
//   the ring  one mesh from the rim of the city's trees to 42 km: true heights, so the Hill Country stands in the west. The city stays
//             flat: heights grow from the rim outward and sink away round a camera that flies over them.
//   the lights  after sunset, a few thousand far lamps where the land is built up.
//
// Files: horizon-land.webp, horizon-form.webp, horizon-ring.bin.gz (tools/bake_horizon.py; sources in SOURCES.md).
// Cost: 57,564 triangles in one draw, one more draw of points at night, nothing per frame.
import { HOUR, HOURS, hour } from './hours.js';
import { numbers } from './letgo.js';
const q = new URLSearchParams(location.search), num = (k, d) => (q.has(k) && Number.isFinite(+q.get(k)) ? +q.get(k) : d);
export const HZ_ON = (q.get('opus') === '1' || q.get('lite') === '1' && q.get('ownground') !== '0') && q.get('horizonland') !== '0';   // (lite: the phone's city, on the painted ground)
const f = (v) => { const s = (+v).toFixed(6); return s; }, v3 = (a) => `vec3(${a.map(f)})`;

export const LAND = {
  C: [-400, 1500], HALF: 43000, IN: 16000, IP: 381, N: 1024,          // the pictures: 42 m a pixel within 16 km of C, 206 m farther out (as baked)
  AX: [4500, 4400], AZ: [6500, 4650],                                  // the rim of the city's trees, from C: west, east; north, south
  TREE: [.0150, .0200, .0050],                                         // crowns in the light, their own shade included: measured Dec 23 next to the last city trees (was .037,.050,.0185: a lime green band)
  TREE_M: 9, SHADE_K: 1.0,                                             // height of the crowns; how much of the ground behind a crown it hides
  ROOF: [.088, .088, .086], ROOF_K: .30,                               // walls and roofs that stand out of the trees
  LEAN: .7,                                                            // crowns turn their lit fronts to the eye: how far the light's normal leans to it
  GRAIN: .50,
  RIM: [.86, .985], NEAR: [2600, 3800], FAR: [3500, 7000], STEEP: [.06, .14],   // where ground.js changes over (m from the eye; sine of the angle)
  RISE: [3500, 4100], RELIEF: [3800, 6500],                            // the ring comes up out of the ground; its hills come up
  EDGE: [31000, 41500], CITY_EDGE: [12500, 15800],                     // the end of the view: of the ring, and of everything else (was 7000, 14500)
};
if (HZ_ON) HOUR.HAZE.EDGE_M = LAND.CITY_EDGE;      // (hourHaze reads it later: near things and the ring keep the same air)

const L = LAND;
export const HZ_DECL = HZ_ON ? `
  vec2 hzUv(vec2 p) { vec2 d = p - vec2(${L.C.map(f)}), a = abs(d); return .5 + sign(d) * (min(a, ${f(L.IN)}) * ${(L.IP / L.IN / L.N).toExponential(8)} + max(a - ${f(L.IN)}, 0.) * ${((L.N / 2 - L.IP) / (L.HALF - L.IN) / L.N).toExponential(8)}); }
  float hzRim(vec2 p) { vec2 d = p - vec2(${L.C.map(f)}), a = abs(d) / vec2(d.x < 0. ? ${f(L.AX[0])} : ${f(L.AX[1])}, d.y < 0. ? ${f(L.AZ[0])} : ${f(L.AZ[1])}); a = min(a, 9.); a *= a; a *= a; a *= a; return pow(a.x + a.y, .125); }
  float hzHash(vec2 p) { vec3 a = fract(vec3(p.xyx) * .1031); a += dot(a, a.yzx + 33.33); return fract((a.x + a.y) * a.z); }
  float hzNoise(vec2 p) { vec2 i = floor(p), u = fract(p); u = u * u * (3. - 2. * u); return mix(mix(hzHash(i), hzHash(i + vec2(1, 0)), u.x), mix(hzHash(i + vec2(0, 1)), hzHash(i + 1.), u.x), u.y) * 2. - 1.; }
  // light and dark crowns, about -1..1. From above: clumps on the land, each size gone before it is smaller than a pixel. Along the land one
  // pixel is hundreds of metres long but shows one or two crowns; there the grain is thrown onto the land from fixed points near the eye
  // (a net of 400 m, heights 50, 100, 200 ... m), so it is as fine across as along, lies still on the land, and changes softly as the eye moves on.
  float hzGrain(vec3 P, float s, float on1) {
    vec2 p = P.xz, px = dFdx(p), py = dFdy(p); float w = max(length(px), length(py)), n = 0., d = distance(p, cameraPosition.xz);
    vec4 on = (1. - smoothstep(vec4(.35), vec4(.9), w / vec4(9., 27., 90., 300.))) * vec4(.75, .6, .42, .36) * step(.003, on1);
    if (on.x > 0.) n += on.x * hzNoise(p / 9.); if (on.y > 0.) n += on.y * hzNoise(p / 27. + 7.); if (on.z > 0.) n += on.z * hzNoise(p / 90. + 3.); if (on.w > 0.) n += on.w * hzNoise(p / 300. + 5.);
    float along = (1. - smoothstep(.15, .40, s)) * (1. - .75 * smoothstep(6000., 20000., d)) * step(.003, on1);
    if (along > .01) {
      vec3 g = vec3(cameraPosition.xz / 400., log2(max(cameraPosition.y, 13.) / 100.)), g0 = floor(g), k = g - g0; float sum = 0., sq = 0.;
      for (int i = 0; i < 8; i++) { vec3 o = vec3(i & 1, (i >> 1) & 1, i >> 2), a = mix(1. - k, k, o), q = g0 + o; float e = a.x * a.y * a.z; if (e < .02) continue;
        vec3 v = P - vec3(q.x * 400., 100. * exp2(q.z), q.y * 400.); vec2 c = vec2(atan(v.x, v.z), v.y / length(v.xz)) * 620.;
        sum += e * (.8 * hzNoise(c) + .5 * hzNoise(c * .31 + 11.)); sq += e * e; }
      n += along * sum / sqrt(sq);
    }
    return clamp(n, -1.3, 1.3);
  }
  // hzTap (declared by whoever uses this) reads the land picture: open ground's colour, tree cover in alpha. D: the steps of its place from pixel to pixel. v: eye to point, n: the land's normal. Out: paint; lean: the normal the light should use.
  vec3 hzPaint(vec2 p, vec4 D, vec3 v, vec3 n, float roof, float grain, out vec3 lean) {
    vec2 dx = D.xy, dy = D.zw, flatV = v.xz / max(length(v.xz), 1e-4);
    float s = clamp(-dot(v, n), .012, .999), t = s / sqrt(1. - s * s), way = min(${f(L.TREE_M)} / t, 640.);
    vec2 a = hzUv(p), b = hzUv(p - flatV * way); vec3 open = hzTap(a, dx, dy).rgb;
    float cover = hzTap((a + b) * .5, dx, abs(a.x - b.x) + abs(a.y - b.y) > length(dy) ? a - b : dy).a;      // the trees on the way to the eye
    float lam = -log(1. - min(cover, .98)), hid = 1. - exp(-lam * (1. + ${f(L.SHADE_K)} / t) * exp2(grain * 1.1));
    vec3 tree = ${v3(L.TREE.map((c) => c * num('hztree', 1)))} * mix(vec3(1.06, 1.04, 1.06), vec3(.72, .75, .92), smoothstep(.25, .85, cover)) * max(.25, 1. + ${f(L.GRAIN)} * grain);
    float out1 = roof * ${f(L.ROOF_K)} * smoothstep(-.35, .55, grain) * 1.4;
    lean = normalize(n - vec3(flatV.x, 0., flatV.y) * ${f(L.LEAN)} * hid * (1. - .5 * s));
    return mix(mix(open, tree, hid), ${v3(L.ROOF)}, min(out1, .6));
  }` : '';

// for ground.js, in the aerial's own shader. That shader has no texture unit left, so the land picture lies in the spare last layer of the
// survey's tile cache (surface.js: LAYERS + 1 layers of 1024 x 1024, sRGB with alpha; opLand = its number, -1 until it is filled).
const T = { land: { value: null }, form: { value: null } };
export function hzGround(U, THREE) {
  if (!HZ_ON) return null;
  if (!U.opLand) { console.warn('[horizon] surface.js has no layer for the land picture: the ground past the trees stays as it was'); return null; }
  T.fill = (d, renderer) => U.opLand.fill((tex, layer) => putLayer(renderer, tex, layer, d), () => { U.opLand.value = U.opLand.layer; });
  return {
    decl: '\n uniform float opLand; vec4 hzTap(vec2 a, vec2 x, vec2 y) { return textureGrad(opCache, vec3(a, opLand), x, y); }' + HZ_DECL + '\n float hzW = 0.; vec3 hzLean = vec3(0., 1., 0.);',
    mix: `
      { vec3 hzE = vec3(vGroundXZ.x, 0., vGroundXZ.y) - cameraPosition; float hzD = length(hzE), hzS = abs(hzE.y) / hzD; vec2 hzAt = hzUv(vGroundXZ); vec4 hzStep = vec4(dFdx(hzAt), dFdy(hzAt));
        hzW = opLand < 0. ? 0. : max(smoothstep(${f(L.RIM[0])}, ${f(L.RIM[1])}, hzRim(vGroundXZ)) * smoothstep(${f(L.NEAR[0])}, ${f(L.NEAR[1])}, hzD), .85 * smoothstep(${f(L.FAR[0])}, ${f(L.FAR[1])}, hzD) * (1. - smoothstep(${f(L.STEEP[0])}, ${f(L.STEEP[1])}, hzS)));
        float hzG = hzGrain(vec3(vGroundXZ.x, 0., vGroundXZ.y), hzS, hzW);
        if (hzW > .003) aer = mix(aer, hzPaint(vGroundXZ, hzStep, hzE / hzD, vec3(0., 1., 0.), 0., hzG, hzLean), hzW); }`,
    light: (fs) => LIGHT(fs, 'hzW'),
  };
}
// the light on it: the leaning normal, and hardly any gloss (leaves, not paving)
const LIGHT = (fs, w) => fs
  .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n normal = normalize(mix(normal, normalize((viewMatrix * vec4(hzLean, 0.)).xyz), ${w}));`)
  .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
    { float hzM = mix(1., .25, ${w}); material.specularColor *= hzM; material.specularF90 *= hzM; material.specularColorBlended *= hzM; }`);

// one picture with all its smaller sizes into one layer; layer null: into a picture of its own (means of the light, not of the numbers; cover as it is)
export function putLayer(renderer, tex, layer, d) {
  const gl = renderer.getContext(), own = layer === null, A = own ? gl.TEXTURE_2D : gl.TEXTURE_2D_ARRAY, set = renderer.state.pixelStorei || ((a, b) => gl.pixelStorei(a, b)), LIN = new Float32Array(256), ENC = new Uint8Array(4097);
  for (let i = 0; i < 256; i++) { const c = i / 255; LIN[i] = c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; } for (let i = 0; i <= 4096; i++) { const c = i / 4096; ENC[i] = Math.round(255 * (c <= .0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - .055)); }
  renderer.state.bindTexture(A, tex); set(gl.UNPACK_FLIP_Y_WEBGL, false); set(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); set(gl.UNPACK_ALIGNMENT, 4); for (const k of ['ROW_LENGTH', 'IMAGE_HEIGHT', 'SKIP_PIXELS', 'SKIP_ROWS', 'SKIP_IMAGES']) set(gl['UNPACK_' + k], 0);
  for (let w = L.N, lv = 0, s = d; ; lv++) {
    if (own) gl.texSubImage2D(A, lv, 0, 0, w, w, gl.RGBA, gl.UNSIGNED_BYTE, s); else gl.texSubImage3D(A, lv, 0, 0, layer, w, w, 1, gl.RGBA, gl.UNSIGNED_BYTE, s); if (w === 1) break;
    const h = w >> 1, o = new Uint8Array(h * h * 4);
    for (let y = 0, k = 0; y < h; y++) for (let x = 0; x < h; x++, k += 4) { const a = (y * 2 * w + x * 2) * 4, c = a + w * 4;
      for (let j = 0; j < 3; j++) o[k + j] = ENC[((LIN[s[a + j]] + LIN[s[a + 4 + j]] + LIN[s[c + j]] + LIN[s[c + 4 + j]]) * 1024 + .5) | 0]; o[k + 3] = (s[a + 3] + s[a + 7] + s[c + 3] + s[c + 7] + 2) >> 2; }
    s = o; w = h;
  }
}

const picture = async (name) => { const r = await fetch(new URL('./' + name, import.meta.url)); if (!r.ok) throw Error(name); const b = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const c = document.createElement('canvas'); c.width = b.width; c.height = b.height; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(b, 0, 0); b.close(); const d = x.getImageData(0, 0, c.width, c.height).data; c.width = c.height = 0; return d; };

export async function installHorizon({ THREE, scene, camera, renderer, redraw }) {
  if (!HZ_ON) return null;
  const [land, form, bin] = await Promise.all([picture('horizon-land.webp'), picture('horizon-form.webp'), fetch(new URL('./horizon-ring.bin.gz', import.meta.url)).then((r) => { if (!r.ok) throw Error('horizon-ring'); return r.arrayBuffer(); })]);
  let b = new Uint8Array(bin); if (b[0] === 31 && b[1] === 139) b = new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  // ── two textures ──
  const n = L.N * L.N, A = new Uint8Array(n * 4), F = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) { const o = i * 4; A[o] = land[o]; A[o + 1] = land[o + 1]; A[o + 2] = land[o + 2]; A[o + 3] = form[o]; F[o] = form[o + n * 4]; F[o + 1] = form[o + n * 8]; F[o + 2] = form[o + n * 12]; F[o + 3] = 255; }
  const tex = (d, space) => { const t = new THREE.DataTexture(d, L.N, L.N, THREE.RGBAFormat); t.colorSpace = space; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = Math.min(16, renderer.capabilities.getMaxAnisotropy()); t.needsUpdate = true; return t; };
  T.land.value = numbers(tex(A, THREE.SRGBColorSpace)); T.form.value = numbers(tex(F, THREE.NoColorSpace)); T.fill?.(A, renderer);
  // ── the ring ──
  const head = new Uint32Array(b.buffer, b.byteOffset, 4), [nT, nR, nL] = head, I = new Int16Array(b.buffer, b.byteOffset + 16), m = nT * nR, P = new Float32Array(m * 3);
  for (let i = 0; i < m; i++) { P[i * 3] = I[i] * 2; P[i * 3 + 1] = I[m * 2 + i] * .1; P[i * 3 + 2] = I[m + i] * 2; }
  const ix = new Uint16Array((nT - 1) * (nR - 1) * 6); let k = 0;
  for (let r = 0; r < nR - 1; r++) for (let t = 0; t < nT - 1; t++) { const a = r * nT + t, c = a + nT; ix[k++] = a; ix[k++] = a + 1; ix[k++] = c; ix[k++] = a + 1; ix[k++] = c + 1; ix[k++] = c; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setIndex(new THREE.BufferAttribute(ix, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(L.C[0], 0, L.C[1]), L.HALF * 1.5);
  // the land as this eye sees it: hills up only where they are far, the earth's curve (with the air's bending) measured from the eye; within
  // the flat ground's reach never under it. And depth: past 11 km it is pressed together, so 42 km fit before the far plane at 16.
  const far = camera.far, D0 = far * .69, D1 = far * .29;
  const PLACE = `
    float hzRise(vec3 p, out float up) { float d = distance(cameraPosition.xz, p.xz); up = smoothstep(${f(L.RELIEF[0])}, ${f(L.RELIEF[1])}, d);
      float y = max(p.y * up - d * d * 6.7268e-8, -500. * smoothstep(12500., 19000., d)) + 1., bare = step(0., max(abs(p.x - 475.) - 12500., abs(p.z - 895.) - 14600.));
      return mix(-5., y, max(bare, smoothstep(${f(L.RISE[0])}, ${f(L.RISE[1])}, d))); }
    vec4 hzClip(vec4 c) { float d = c.w; if (d > ${f(D0)}) { float s = ${f(D0)} + ${f(D1)} * (1. - exp(-(d - ${f(D0)}) / ${f(D1)})); c.z = (projectionMatrix[3][2] - projectionMatrix[2][2] * s) * d / s; } return c; }`;
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 }); mat.name = 'horizon land';
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.hzLand = T.land; sh.uniforms.hzForm = T.form;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n varying vec3 vHzP; varying float vHzUp; ${PLACE}`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0., 1., 0.);')
      .replace('#include <begin_vertex>', 'vec3 transformed = position; transformed.y = hzRise(position, vHzUp); vHzP = transformed;')
      .replace('#include <project_vertex>', '#include <project_vertex>\n gl_Position = hzClip(gl_Position);');
    let fs = sh.fragmentShader.replace('#include <common>', `#include <common>\n varying vec3 vHzP; varying float vHzUp; uniform sampler2D hzLand, hzForm; vec3 hzLean; vec4 hzTap(vec2 a, vec2 x, vec2 y) { return textureGrad(hzLand, a, x, y); } ${HZ_DECL}`)
      .replace('#include <map_fragment>', `{
        if (max(abs(vHzP.x - 475.) - 12500., abs(vHzP.z - 895.) - 14600.) < 0. && distance(vHzP, cameraPosition) < ${f(L.NEAR[1])}) discard;   // near the eye the sheets of ground.js lie here with their streets; they write no depth, so this ring, hidden 5 m under them, was painted over them (Dec 25)
        vec2 hzAt = hzUv(vHzP.xz); vec3 hzV = normalize(vHzP - cameraPosition), hzF = texture2D(hzForm, hzAt).rgb, hzN = normalize(vec3((.50196 - hzF.r) * vHzUp, 1., (.50196 - hzF.g) * vHzUp));
        float hzS = max(-dot(hzV, hzN), .001); diffuseColor.rgb = hzPaint(vHzP.xz, vec4(dFdx(hzAt), dFdy(hzAt)), hzV, hzN, hzF.b, hzGrain(vHzP, hzS, 1.), hzLean); }`);
    fs = LIGHT(fs, '1.');
    // the hour's own air, but this land ends later than the city's things do
    const fog = THREE.ShaderChunk.fog_fragment, own = fog.replace(/hazeKeep \*= 1\. - smoothstep\([^;]*;/, `hazeKeep *= 1. - smoothstep(${f(L.EDGE[0])}, ${f(L.EDGE[1])}, hazeLen);`);
    if (own === fog && HOURS) console.warn('[horizon] haze line not found');
    sh.fragmentShader = fs.replace('#include <fog_fragment>', own);
  };
  mat.customProgramCacheKey = () => 'horizon-land-3';
  const ring = new THREE.Mesh(g, mat); ring.name = 'horizon land'; ring.renderOrder = .6; ring.frustumCulled = false; ring.castShadow = ring.receiveShadow = false; ring.raycast = () => {}; ring.userData.noReflect = true;
  ring.matrixAutoUpdate = false; ring.updateMatrix(); scene.add(ring);
  // ── the far lights ──
  let lights = null;
  if (HOURS && hour.night > .01 && nL && q.get('horizonlights') !== '0') {
    const o = m * 3, p = new Float32Array(nL * 3), h = new Float32Array(nL); for (let i = 0; i < nL; i++) { p[i * 3] = I[o + i] * 2; p[i * 3 + 1] = I[o + nL * 2 + i] * .1; p[i * 3 + 2] = I[o + nL + i] * 2; h[i] = I[o + nL * 3 + i] / 255; }
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(p, 3)); lg.setAttribute('hue', new THREE.BufferAttribute(h, 1)); const beta = hour.beta || [.8e-4, .92e-4, 1.1e-4];
    lights = new THREE.Points(lg, new THREE.ShaderMaterial({ name: 'horizon lights', transparent: true, depthWrite: false, toneMapped: false, fog: false,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      vertexShader: `attribute float hue; varying vec3 vC; ${PLACE}
        void main() { float up; vec3 w = vec3(position.x, hzRise(position, up) + 11., position.z); vec4 v = viewMatrix * vec4(w, 1.); float d = length(v.xyz), j = fract(hue * 7.31);
          gl_PointSize = 2. + step(.9, j); vC = (hue < .3 ? vec3(1., .50, .16) : hue < .8 ? vec3(1., .70, .38) : vec3(.95, .86, .70)) * (.10 + .30 * j * j) * ${f(hour.night * num('hzlight', 1))} * exp(-d * ${v3(beta.map((x) => x * 1000))} * .001) * smoothstep(3800., 6000., d) * 1.7;
          gl_Position = hzClip(projectionMatrix * v); }`,
      fragmentShader: 'varying vec3 vC; void main() { vec2 p = gl_PointCoord * 2. - 1.; float r = dot(p, p); if (r > 1.) discard; gl_FragColor = vec4(vC * (1. - .7 * r), 1.); }' }));
    lights.name = 'horizon lights'; lights.renderOrder = 5.9; lights.frustumCulled = false; lights.raycast = () => {}; scene.add(lights);
  }
  redraw(); window.__horizon = { ring, lights, LAND, T };
  return { ring, lights };
}
