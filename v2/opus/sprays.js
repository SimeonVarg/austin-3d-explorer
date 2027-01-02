// Leaves close by (Claude Opus 5.6, 28 Dec). ?tufts=0: the flat leaf cards of before. Read by the page (trees-real.js) and by its worker (bake-trees.js).
// Every large flat card of a near crown becomes two small sprays of leaves on a twig. The twig starts at the nearest wood. A spray keeps its own shape in every tree (a crown
// may be stretched, a leaf may not), turns when it would be seen from its edge, and shrinks away right in front of the eye.
// NO JUMP: with the distance fewer and larger sprays carry the crown (KEEP of them at the end); the middle copy of a tree draws exactly those, at the same places.
// LIGHT: the worker measures how much of the crown's own leaves lies between a spray and each side of the sky. So whole groups of leaves stand in the sun before dark depth, one leaf
// is lit beside a dark one, and light comes through from behind. From 36 to 80 m away (FAR; small trees earlier: a share of the distance where their picture takes over) this goes over into the soft round light and the closed crowns of the trees far off.
export const SPRAY = { MID: 1.3, OFF: .25, TAU: 4, KEEP: .36, SIZE: .44, METRES: .42, FAR: [.42, 36, .95, 80], GAIN: .06 };
// picture, shape (width / height) of its four sprays: opus-proof/next/trees/tools/leafpics.py
const BROAD = ['tuft-broad.webp', [.892, .879, .841, .829]], PECAN = ['tuft-pecan.webp', [1.042, 1.112, 1.164, 1.164]], NEEDLE = ['tuft-needle.webp', [1.266, 1.248, 1.183, 1.151]];
export const spraysOf = (species, card) => (species === 'pecan' ? PECAN : card === 'spray.png' ? NEEDLE : BROAD);

const dice = (s) => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const unit = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], across = (v, n) => { const d = dot(v, n); return unit([v[0] - n[0] * d, v[1] - n[1] * d, v[2] - n[2] * d]); };
// leaf, wood: geometries of one near crown (height 1). c: its middle, r: its radius, field: boughs.js crownField of it
export function sprays(THREE, { leaf, wood, c, r, shape, seed, field }, go = []) {
  const pos = leaf.attributes.position, uv = leaf.attributes.uv, col = leaf.attributes.color, ix = leaf.index.array, n = ix.length / 6, rnd = dice(seed + 1), P = [];
  // the wood in cubes of G metres (of a tree one metre high): its corners and the middles of its faces
  const G = .045, at = new Map(), key = (i, j, k) => (i + 64) * 16384 + (j + 64) * 128 + k + 64, wp = wood.attributes.position, wi = wood.index.array;
  const put = (x, y, z) => { const k = key(Math.floor(x / G), Math.floor(y / G), Math.floor(z / G)); let l = at.get(k); if (!l) at.set(k, l = []); l.push(x, y, z); };
  for (let i = 0; i < wp.count; i++) put(wp.getX(i), wp.getY(i), wp.getZ(i));
  for (let i = 0; i < wi.length; i += 3) put((wp.getX(wi[i]) + wp.getX(wi[i + 1]) + wp.getX(wi[i + 2])) / 3, (wp.getY(wi[i]) + wp.getY(wi[i + 1]) + wp.getY(wi[i + 2])) / 3, (wp.getZ(wi[i]) + wp.getZ(wi[i + 1]) + wp.getZ(wi[i + 2])) / 3);
  const nearest = (p) => { let best = 1e9, w = null; const a = Math.floor(p[0] / G), b = Math.floor(p[1] / G), d = Math.floor(p[2] / G);
    for (let R = 1; R <= 4 && !(best <= ((R - 1) * G) ** 2); R++) for (let i = a - R; i <= a + R; i++) for (let j = b - R; j <= b + R; j++) for (let k = d - R; k <= d + R; k++) { if (R > 1 && Math.max(Math.abs(i - a), Math.abs(j - b), Math.abs(k - d)) < R) continue;
      const l = at.get(key(i, j, k)); if (l) for (let q = 0; q < l.length; q += 3) { const e = (l[q] - p[0]) ** 2 + (l[q + 1] - p[1]) ** 2 + (l[q + 2] - p[2]) ** 2; if (e < best) { best = e; w = [l[q], l[q + 1], l[q + 2]]; } } }
    return w; };
  for (let q = 0; q < n; q++) {
    const v = [0, 1, 2, 5].map((k) => ix[q * 6 + k]), O = {}; for (const i of v) O[Math.round(uv.getX(i)) + '' + Math.round(uv.getY(i))] = [pos.getX(i), pos.getY(i), pos.getZ(i)];
    const o = O['00'], x = O['10'], y = O['01'], z = O['11'], e1 = [x[0] - o[0], x[1] - o[1], x[2] - o[2]], w = Math.hypot(...e1), a1 = unit(e1), a2 = unit([y[0] - o[0], y[1] - o[1], y[2] - o[2]]), nn = unit(cross(a1, a2)), mid = [0, 1, 2].map((k) => (o[k] + x[k] + y[k] + z[k]) / 4);
    let C = [0, 0, 0]; for (const i of v) for (let k = 0; k < 3; k++) C[k] += col.getComponent(i, k) / 4;
    const turn = rnd() * 6.2832, first = rnd();
    for (let s = 0; s < 2; s++) {
      const a = turn + s * Math.PI, ca = Math.cos(a) * .27 * w, sa = Math.sin(a) * .27 * w, off = (rnd() - .5) * .32 * w, cell = Math.floor(rnd() * 4) & 3, h = SPRAY.SIZE * w * (.82 + .33 * rnd());
      let p = [0, 1, 2].map((k) => mid[k] + a1[k] * ca + a2[k] * sa + nn[k] * off); const out = unit([p[0] - c[0], p[1] - c[1], p[2] - c[2]]), b = nearest(p) || c, away = [p[0] - b[0], p[1] - b[1], p[2] - b[2]], d = Math.hypot(...away), stem = unit(away);
      if (d > .8 * h) p = p.map((v, k) => b[k] + stem[k] * (.55 + .25 * rnd()) * h);   // no leaves without a branch
      const g = () => rnd() + rnd() + rnd() - 1.5, face = unit([out[0] * .35 + g(), out[1] * .35 + .35 + g(), out[2] * .35 + g()]), up = across([out[0] * .5 + stem[0] * .9 + g() * .7, out[1] * .5 + stem[1] * .9 + g() * .7 - .10, out[2] * .5 + stem[2] * .9 + g() * .7], face);
      P.push({ p, face, up, h, w: h * shape[cell], cell, C, out, t: s === 0 ? first * .5 : .5 + first * .5 });   // t: the order in which sprays go with the distance; the two of a card far apart in it
    }
  }
  P.sort((a, b) => a.t - b.t); const N = P.length; P.forEach((s, i) => { s.t = (i + .5) / N; }); const keep = P.findIndex((s) => s.t >= SPRAY.KEEP);
  // light and round normals of the crown, with the page's own rule, one answer a spray
  const one = new THREE.BufferGeometry(), f3 = (get) => { const a = new Float32Array(N * 3); P.forEach((s, i) => a.set(get(s), i * 3)); return new THREE.BufferAttribute(a, 3); };
  one.setAttribute('position', f3((s) => s.p)); one.setAttribute('normal', f3((s) => unit([s.out[0], s.out[1] + .28, s.out[2]]))); one.setAttribute('color', f3((s) => s.C)); field(THREE, one)(true);
  // leaves in the way: the crown's leaf area in small cubes, added up along 14 directions, kept as a middle value and a lean (4 numbers)
  const g = .055, W = 40, H = 26, D = new Float32Array(W * W * H), cube = (x, y, z) => { const i = Math.floor(x / g + W / 2), j = Math.floor(y / g + 1), k = Math.floor(z / g + W / 2); return i < 0 || j < 0 || k < 0 || i >= W || j >= H || k >= W ? -1 : (k * W + i) * H + j; };
  for (const s of P) for (let e = 0; e < 8; e++) { const q = cube(s.p[0] + (e & 1 ? .25 : -.25) * g, s.p[1] + (e & 2 ? .25 : -.25) * g, s.p[2] + (e & 4 ? .25 : -.25) * g); if (q >= 0) D[q] += s.h * s.w * .4 * .5 / 8 / g ** 3; }
  const DIR = []; for (let i = 0; i < 3; i++) for (const v of [1, -1]) { const d = [0, 0, 0]; d[i] = v; DIR.push(d); } for (let e = 0; e < 8; e++) DIR.push(unit([e & 1 ? 1 : -1, e & 2 ? 1 : -1, e & 4 ? 1 : -1]));
  const A = { position: new Int16Array(N * 16), uv: new Uint16Array(N * 8), color: new Uint8Array(N * 16), normal: new Int8Array(N * 16), aMid: new Int16Array(N * 16), aFace: new Int8Array(N * 16), aTau: new Int8Array(N * 16) }, I = N * 4 > 65535 ? new Uint32Array(N * 6) : new Uint16Array(N * 6);
  const s16 = (v) => Math.round(Math.max(-1, Math.min(1, v)) * 32767), s8 = (v) => Math.round(Math.max(-1, Math.min(1, v)) * 127), u8 = (v) => Math.round(Math.max(0, Math.min(1, v)) * 255), nor = one.attributes.normal, co = one.attributes.color;
  P.forEach((s, i) => {
    let t0 = 0; const lean = [0, 0, 0]; for (const d of DIR) { let t = 0, x = (s.p[0] + d[0] * .045) / g + W / 2, y = (s.p[1] + d[1] * .045) / g + 1, z = (s.p[2] + d[2] * .045) / g + W / 2;
      for (let l = 0; l < 29 && x >= 0 && y >= 0 && z >= 0 && x < W && y < H && z < W; l++, x += d[0], y += d[1], z += d[2]) t += D[((z | 0) * W + (x | 0)) * H + (y | 0)];
      t *= g; t0 += t / 14; for (let k = 0; k < 3; k++) lean[k] += 3 * t * d[k] / 14; }
    const side = cross(s.up, s.face), warm = rnd() - .5, light = 1 + .16 * (rnd() - .5), chance = rnd(), cx = s.cell & 1, cy = 1 - (s.cell >> 1), own = [light * (1 + .16 * warm), light * (1 + .04 * warm), light * (1 - .20 * warm)];
    for (let k = 0; k < 4; k++) { const o = (i * 4 + k) * 4, x = k === 1 || k === 2 ? 1 : 0, y = k > 1 ? 1 : 0;
      for (let e = 0; e < 3; e++) { A.position[o + e] = s16((side[e] * (x - .5) * s.w + s.up[e] * (y - .5) * s.h) / SPRAY.OFF); A.aMid[o + e] = s16(s.p[e] / SPRAY.MID); A.aFace[o + e] = s8(s.face[e]); A.aTau[o + e] = s8(lean[e] / SPRAY.TAU); A.normal[o + e] = s8(nor.getComponent(i, e)); A.color[o + e] = u8(co.getComponent(i, e) * own[e]); }
      A.aMid[o + 3] = s16(s.t); A.aFace[o + 3] = s8(chance); A.aTau[o + 3] = s8(t0 / SPRAY.TAU); A.color[o + 3] = 255; A.uv[(i * 4 + k) * 2] = 65535 * (cx + .008 + x * .984) / 2; A.uv[(i * 4 + k) * 2 + 1] = 65535 * (cy + .008 + y * .984) / 2; }
    I.set([0, 1, 2, 0, 2, 3].map((k) => i * 4 + k), i * 6);
  });
  let size = 0; for (const s of P) size += s.h / N;
  const out = { index: I, keep: keep * 6, grain: (size / SPRAY.METRES) ** 2 }; for (const k in A) { out[k] = { array: A[k], size: k === 'uv' ? 2 : 4, norm: true }; go.push(A[k].buffer); } go.push(I.buffer); return out;
}

const f = (v) => { const s = String(+(+v).toFixed(6)); return /[.e]/.test(s) ? s : s + '.'; };
export const U = { uSprayCover: { value: { x: .14, y: .62, z: .15, w: .45 } },   // close by: alpha where a dot begins and is full, how much the leaves are thickened (far: LEAF.COVER and 1, as ever), how much larger the sprays are from FAR on: a full, closed crown there
  uSprayLight: { value: { x: 1.15, y: .62, z: .45, w: .9 } } };   // gain of the sun, light of the sky (also in the shade of other trees), how fast leaves take the light away, share of the light that comes through a leaf
// lift: GLSL of the tree's lifted low leaves (0-1). own: { uCrown: (size of a spray in a tree of 1 m / METRES) squared, radius of the crown; uNear: 1 near copy, 0 middle copy }
export function sprayShader(sh, lift, own, cover) {
  Object.assign(sh.uniforms, U, own); const S = SPRAY;
  sh.vertexShader = `attribute vec4 aMid, aFace, aTau; uniform vec4 uSprayLight, uSprayCover; uniform vec2 uCrown; uniform float uNear; varying vec4 vLit; varying vec3 vLate;
    #if NUM_DIR_LIGHTS > 0
      struct DirectionalLight { vec3 direction; vec3 color; }; uniform DirectionalLight directionalLights[ NUM_DIR_LIGHTS ];
    #endif
    ` + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
    vec3 sprayShade;
    { vec3 cen = aMid.xyz * ${f(S.MID)}, off = position * ${f(S.OFF)}; float hy = length(cen.xz);
      mat3 I = mat3(instanceMatrix); float a = length(I[0]), b = length(I[1]), s = sqrt(a * b), T = length(cameraPosition - instanceMatrix[3].xyz - vec3(0., .5 * b, 0.));
      float end = 150. * clamp(.30 + .14 * a * uCrown.y, .34, 1.4) - 22., late = smoothstep(min(${f(S.FAR[0])} * end, ${f(S.FAR[1])}), min(${f(S.FAR[2])} * end, ${f(S.FAR[3])}), T), up = ${lift};   // (.28: the lift in the pictures of the far trees)
      cen.y += max(step(0., cen.y), smoothstep(.064, .124, hy)) * smoothstep(.016, .129, max(hy, cen.y)) * mix(up, min(up, .28), late) * max(0., 1. - cen.y);
      mat3 Q = mat3(I[0] / a, I[1] / b, I[2] / a); vec3 aa = vec3(a * a, b * b, a * a);
      vec3 C = I * cen, eye = cameraPosition - instanceMatrix[3].xyz, E = eye - C; float D = length(E); vec3 v = E / D;
      // how many sprays, how large: small trees and trees farther off have fewer and larger ones
      float kn = 52. * clamp(.22 + .17 * a * uCrown.y, .3, 1.), away = smoothstep(.40 * kn, .72 * kn, T), more = clamp((s * s * uCrown.x - ${f(S.KEEP)}) / ${f(1 - S.KEEP)}, 0., 1.), x = uNear * more * (1. - away);
      vec3 o = Q * off * ((1. + uSprayCover.w * mix(.5 * away * more, 1., late)) * s * inversesqrt(${f(S.KEEP)} + ${f(1 - S.KEEP)} * x) * (aMid.w < ${f(S.KEEP)} ? 1. : smoothstep(aMid.w, aMid.w + .08, ${f(S.KEEP)} + ${f(1.08 - S.KEEP)} * x)));
      // never seen from its edge: turned by just so much that it stands 60 degrees to the eye; without size in the moment it changes sides
      vec3 m = normalize(Q * aFace.xyz); float c = dot(m, v), g = abs(c); m *= c < 0. ? -1. : 1.;
      if (g < .5) { vec3 k = normalize(cross(m, v)); float t = acos(g) - 1.047198; o = o * cos(t) + cross(k, o) * sin(t) + k * dot(k, o) * (1. - cos(t)); }
      o *= smoothstep(1.2, 3.2, D) * smoothstep(0., .08, g);
      transformed = cen + vec3(dot(I[0], o), dot(I[1], o), dot(I[2], o)) / aa; sprayShade = C + o; vLit = vec4(0.); vLate = vec3(0.);
      #if NUM_DIR_LIGHTS > 0
        vec3 sun = directionalLights[0].direction, W = (vec4(sun, 0.) * viewMatrix).xyz, L = normalize(vec3(dot(I[0], W), dot(I[1], W), dot(I[2], W)) / aa);
        float nl = dot(normalize(transformedNormal), sun), ms = dot(m, W), gain = uSprayLight.x * (1. - .3 * away), front = .30 + .40 * max(0., ms) + .30 * max(0., nl), back = uSprayLight.w * (.12 + .55 * max(0., -ms));
        vLit = vec4(gain * front * (1. - late), gain * back * (1. - late), exp(-uSprayLight.z * ${f(S.TAU)} * max(0., aTau.w + dot(aTau.xyz, L))), aFace.w);
        vLate = vec3(late, mix(uSprayLight.y * (.35 + 1.65 * exp(-uSprayLight.z * ${f(S.TAU)} * max(0., aTau.w + aTau.y))), .24 * (.35 + .65 * smoothstep(-1., .6, nl)), late), late * max(0., nl));
        // the crown's own shade is in the numbers above, so the shadow map is asked in front of the tree's own shadow card
        sprayShade = mix(C + W * max(0., dot(vec3(0., .5 * b, 0.) - C, W) + .12 * uCrown.y * a + .4), sprayShade, late);
      #endif
      sprayShade += instanceMatrix[3].xyz; }`)
    .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
    #ifdef USE_SHADOWMAP
      worldPosition.xyz = sprayShade;
    #endif`);
  sh.fragmentShader = 'varying vec4 vLit; varying vec3 vLate; uniform vec4 uSprayCover; float sprayRank, spraySoft;\n' + sh.fragmentShader
    .replace('#include <map_fragment>', `#ifdef USE_MAP
      { vec4 t = texture2D(map, vMapUv, v2LodBias); float w = t.b * 2. - 1.; sprayRank = t.r; diffuseColor *= vec4((1. + ${f(S.GAIN)} * vLate.x) * t.g * t.g * vec3(1. + .16 * w, 1. + .03 * w, 1. - .22 * w), t.a); }
    #endif`)
    // cover: close by the holes between the leaves stay holes, far off the leaves close up as before (trees-real.js alphaChunk)
    .replace('#include <alphatest_fragment>', `
      { float a = diffuseColor.a, k = mix(uSprayCover.z, 1., vLate.x); vec2 d = vMapUv * 512.; spraySoft = smoothstep(1., 3., log2(max(max(length(dFdx(d)), length(dFdy(d))), 1.)));
        a *= 1. + .74 * k * (1. - a); a += k * spraySoft * a * (1. - a) * (1.18 - .23 * a); a = mix(smoothstep(alphaTest, alphaTest + max(fwidth(a), 1e-4), a), a, spraySoft);
        a = smoothstep(mix(uSprayCover.x, ${f(cover[0])}, vLate.x), mix(uSprayCover.y, ${f(cover[1])}, vLate.x), a - .9 * (1. - min(1., 2. * vFadeV)));
        #ifdef ALPHA_TO_COVERAGE
          if (a <= 0.) discard;
        #else
          { vec2 q = floor(gl_FragCoord.xy); if (a <= fract(52.9829189 * fract(dot(q, vec2(.06711056, .00583715))))) discard; }
        #endif
        diffuseColor.a = a; }`)
    .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>
    #undef RE_Direct
    #define RE_Direct sprayDirect
    void sprayDirect(const in IncidentLight sun, const in vec3 p, const in vec3 n, const in vec3 v, const in vec3 c, const in PhysicalMaterial material, inout ReflectedLight r) {
      float s = mix(.10, .34, spraySoft), lit = smoothstep(-s, s, vLit.z - .5 * (vLit.w + 1. - sprayRank));
      r.directDiffuse += BRDF_Lambert(material.diffuseContribution) * (sun.color * (lit * (vLit.x + vLit.y * vec3(1.14, 1.08, .54)) + vLate.z) + directionalLights[0].color * vLate.y * mix(vec3(.92, 1.03, .76), vec3(1.12, 1.06, .62), vLate.x)); }`);
}
