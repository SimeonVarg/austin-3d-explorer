// Towers, glass and tall walls (Claude Opus 5.6, 2026-12-21). ?opus=1 (off again with &towers=0)
//
// GLASS. A window seen from the air mostly mirrors the city below it, not the sky: the camera looks down, so the mirrored ray goes
// down too. The old glass mirrored one even blue there, so every tower was a flat blue box. Here each pane mirrors the real city:
// a map of the whole town from straight above (towers-city.webp: colour of every roof, street and crown, 6 m cells;
// towers-high.webp: height) is walked by the mirrored ray, lit by the same sun, hazier with distance; rays that go up mirror the
// real sky. Panes sit a fraction of a degree off each other, so the picture breaks at every mullion. Behind the glass: a dark room,
// here and there a blind. Walls that came as ONE sheet of glass (1.3 of 4.5 million m2, the whole Domain) get their floors, spandrels
// and mullions from the building's own measured storey and bay (towers.json).
// WALLS of tall buildings: panel joints, floor lines and a little unevenness on big blank faces; white paint is white paint
// (albedo about .5), not a lamp. Everything is filtered by its own size on screen and ends at its own average: nothing can shimmer.
import * as THREE from 'three';
import { ONE_TILE } from './onetile.js';
import { ahead, took, placesOf, numbersOf } from './parts.js';
import { GLASS_REAL } from '../glass.js';
import { numbers } from './letgo.js';
const Q = new URLSearchParams(typeof location !== 'undefined' ? location.search : '');
const OLD_WALK = Q.get('mirror') === 'old', WALK = (Q.get('mirrorsteps') || '12,3').split(',').map((v) => Math.min(24, Math.max(1, v | 0))), SOFT = (Q.get('mirrorsoft') || '.09,.05').split(',').map((v) => Math.max(.001, +v || .03).toFixed(4)), ROOF = Q.get('mirrorroof') === '0' ? '0.' : '1.';      // ?mirrorroof=0: roofs as walls. The mirrored ray: ?mirror=old the nine fixed stops of before, ?mirrorsteps=9,4 fewer stops, ?mirrorsoft=.012,.02 sharp edges
export const OPUS = Q.get('opus') === '1' && Q.get('towers') !== '0';
const DIR = new URL('./', import.meta.url).href;
const X0 = -4224, Z0 = -14400, SX = 8448, SZ = 19968;                    // the map's place, metres
const U = { twCity: { value: null }, twOn: { value: 0 }, twTune: { value: new THREE.Vector4(1, 1, 1, 1) } };   // tune: mirror, room, city light, sky
export const TOWERS = U;
let DATA = null, asked = null;
export function towersData() {
  if (!OPUS) return null;
  if (asked) return asked;
  const none = new THREE.DataTexture(new Uint8Array([90, 92, 82, 0]), 1, 1); none.needsUpdate = true; U.twCity.value = none;
  const pixels = async (name) => {
    const b = await createImageBitmap(await (await fetch(DIR + name)).blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
    const c = new OffscreenCanvas(b.width, b.height), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(b, 0, 0);
    return x.getImageData(0, 0, b.width, b.height);
  };
  Promise.all([pixels('towers-city.webp'), pixels('towers-high.webp')]).then(([a, h]) => {
    const d = new Uint8Array(a.data.buffer); for (let i = 0; i < d.length; i += 4) d[i + 3] = h.data[i];
    const t = new THREE.DataTexture(d, a.width, a.height); t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
    t.generateMipmaps = true; t.needsUpdate = true; U.twCity.value = numbers(t); U.twOn.value = 1; window.__v2?.redraw?.();
  }).catch((e) => console.warn('[towers] city map', e.message));
  return asked = (globalThis.__soon || fetch)(DIR + 'towers.json').then((r) => r.json()).then((j) => (DATA = j)).catch((e) => { console.warn('[towers]', e.message); return DATA = { g: {} }; });
}

// ---- shared GLSL ------------------------------------------------------------------------------------------------------------
export const TW_GLSL = `
uniform sampler2D twCity; uniform float twOn; uniform vec4 twTune; float twPx = .05, twDd = 0.;      // twPx: metres of wall per dot of the screen at this pane; twDd: how far the mirrored ray turns from dot to dot (a bent pane squeezes the picture)
float twH1(vec2 p) { p = fract(p * vec2(.1031, .1130)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
vec3 twH3(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yzz) * q.zyx); }
float twN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(twH1(i), twH1(i + vec2(1, 0)), f.x), mix(twH1(i + vec2(0, 1)), twH1(i + vec2(1, 1)), f.x), f.y); }
// the share of the pixel [x - w/2, x + w/2] inside the band [a, b] of a pattern with period 1; its plain average once a period nears a pixel
float twBand(float x, float w, float a, float b) {
  w = max(w, 1e-4); float p = fract(x) + 4., l = p - .5 * w, r = p + .5 * w;
  float k = (floor(r) * (b - a) + clamp(fract(r), a, b) - floor(l) * (b - a) - clamp(fract(l), a, b)) / w;
  float lo = mix(.26, .52, smoothstep(.05, .3, b - a)); return mix(k, b - a, smoothstep(lo, lo + .42, w)); }        // thin bars go first: near 2 pixels a period they beat with the screen
vec4 twField(vec2 p, float lod) {
  vec2 u = (p - vec2(${X0}., ${Z0}.)) / vec2(${SX}., ${SZ}.); vec4 t = textureLod(twCity, u, lod);
  vec2 e = min(u, 1. - u); float inside = smoothstep(0., .01, min(e.x, e.y)) * twOn;
  float k = twN(p / 38.); vec3 far = mix(vec3(.035, .045, .022), vec3(.135, .125, .11), smoothstep(.35, .75, k));   // off the map: yards and roofs
  return vec4(mix(far, t.rgb * t.rgb, inside), 400. * t.a * t.a * inside); }
#if defined(USE_ENVMAP) && defined(ENVMAP_TYPE_CUBE_UV) && NUM_DIR_LIGHTS > 0
#ifdef TW_HALVE
// how much of the mirrored ray's end at t metres is a wall: a roof line is as soft as the panes are uneven: each one leans a little, which moves the line by some metres from pane to pane (sharper than that the glass gets spotty)
float twWall(vec3 p, float t, float spread, out vec4 f) { f = twField(p.xz, log2(max(t * spread / 6., 1.))); float soft = .8 + TW_SOFT * t; return smoothstep(-soft, soft, f.a - max(p.y, 0.) - 1.) * smoothstep(1., 4., f.a); }
#endif
// what a pane at P mirrors along d (world): city or sky, in light units; amb = the sky's light on the ground (irradiance)
vec3 twMirror(vec3 P, vec3 d, vec3 N, vec3 amb, float spread) {
  vec3 sunC = directionalLights[0].color, sunD = (vec4(directionalLights[0].direction, 0.) * viewMatrix).xyz;
  vec3 up = normalize(vec3(d.x, max(d.y, .025), d.z));
  vec3 sky = textureCubeUV(envMap, envMapRotation * up, .07).rgb * envMapIntensity * twTune.w;
  sky = mix(vec3(dot(sky, vec3(.2126, .7152, .0722))), sky, .62);
  if (d.y > .55) return sky;
#ifdef TW_HALVE
  float ground = d.y < -1e-3 ? P.y / -d.y : 1e5, wallK = 0., wallAt = 0.; vec3 S = P + N * 7.; vec4 f = vec4(0.), hit = vec4(0.);
  // the stops run from the pane to the place where the ray meets the ground and the last one lies on it (fixed distances jumped over whole buildings, and each number that switched on or off left a hard line in the glass);
  // the first stop inside a wall is then halved back to the wall itself, so its storeys stand where they are
  float near = 4., end = max(5., d.y < -.02 ? min(ground, 1400.) : d.y > .02 ? min(1400., (330. - S.y) / d.y) : 1400.), bow = d.y < -.15 ? 1.25 : 2.2, lo = near, hi = end, kl = 0., kh = 1.;
  for (int i = 1; i <= TW_STEPS; i++) {
    float t = mix(near, end, pow(float(i) / float(TW_STEPS), bow)), k = twWall(S + d * t, t, spread, f);
    if (k > wallK) { wallK = k; hit = f; wallAt = t; }
    if (k > .5) { hi = t; kh = k; break; }
    lo = t; kl = k; }
  if (wallK > .5) {
    for (int j = 0; j < TW_HALVE; j++) { float t = .5 * (lo + hi), k = twWall(S + d * t, t, spread, f); if (k > .5) { hi = t; kh = k; } else { lo = t; kl = k; } }
    wallAt = mix(lo, hi, clamp((.5 - kl) / max(kh - kl, .001), 0., 1.));                              // without this last step the place jumps, which drew fine lines in bent panes
    float lod = log2(max(wallAt * spread / 6., 1.)); vec2 at = S.xz + d.xz * wallAt; hit = twField(at, lod);
    f = twField(at + d.xz / max(length(d.xz), .01) * 9., lod); hit = mix(hit, f, smoothstep(-2., 2., f.a - hit.a)); }      // colour and height of the house from 9 m inside it, not from its soft edge
  wallK = clamp(wallK * 2., 0., 1.);
  // looking down one sees the roof and the side of a house: their shares follow from its height and the angle (the map, 6 m a dot, does not know the edge). The roof lies in the sun.
  // Low houses are in the air photo of the ground already. (All painted as shaded walls, whole houses stood as dark round islands in the glass, with their floors as rings)
  float down = max(-d.y, 0.) / max(length(d.xz), .1), roofK = 18. * down / (18. * down + max(hit.a, 1.)) * TW_ROOF;
  wallK *= mix(1., smoothstep(3., 14., hit.a), TW_ROOF * smoothstep(.02, .10, down));
#else
  float ground = d.y < -1e-3 ? P.y / -d.y : 1e5, t = 11., last = 5., wallK = 0., wallAt = 0.; vec3 S = P + N * 7.; vec4 f = vec4(0.), hit = vec4(0.);
  for (int i = 0; i < TW_STEPS; i++) {
    if (t > ground) break;
    vec3 p = S + d * t; if (p.y > 330.) break;
    f = twField(p.xz, log2(max(t * spread / 6., 1.)));
    float soft = 1.5 + .045 * t, k = smoothstep(-soft, soft, f.a - p.y - 1.) * smoothstep(1., 4., f.a);   // a roof line is as soft as the map is coarse there (a yes or no gave torn, jagged pieces)
    if (k > wallK) { wallK = k; hit = f; wallAt = .5 * (last + t); }
    if (wallK > .97) break;
    last = t; t *= TW_STRIDE; }
#endif
  vec3 rad = vec3(0.), hz = mix(sky, vec3(dot(sky, vec3(.33))), .35), seen = sky;
  if (wallK > .02) { float dist = wallAt; f = hit;                                                    // a neighbour's side: its own colour, sun on it or shade, its floors as a dark rhythm
    vec3 h = P + d * dist; vec2 toP = -normalize(d.xz + vec2(1e-5));
    float lit = max(dot(toP, sunD.xz), 0.);
#ifdef TW_HALVE
    float wd = max(.05, (twPx + dist * max(.0025, min(twDd, .03))) * 2.), up1 = sqrt(max(1. - d.y * d.y, .05));             // storeys and bays, which melt into their average before they are as thin as a dot
    float fl = twBand(h.y / 3.7, wd / up1 / 3.7, .28, .78) * mix(1., twBand(dot(h.xz, vec2(.8, .6)) / 3.3, wd * 1.8 / 3.3, .16, .84), .55);
    fl = mix(.40, fl, (1. - roofK) * smoothstep(7., 16., f.a) * smoothstep(10., 38., dist));                              // a low house has no rows of floors
    vec3 a = mix(f.rgb, vec3(.17, .155, .135), .45) * (.88 - .37 * fl) * (.74 + .26 * smoothstep(0., 30., h.y));
#else
    float fl = twBand(h.y / 3.7, max(.12, dist * spread * .34), .28, .78);
    vec3 a = mix(f.rgb, vec3(.17, .155, .135), .45) * (1. - .62 * fl);
#endif
#ifdef TW_HALVE
    vec3 way = mix(a * (sunC * (lit + .07 * max(sunD.y, 0.)) + amb * .55), f.rgb * (sunC * max(sunD.y, 0.) * .85 + amb), roofK);      // a side also gets the light of the bright ground
#else
    vec3 way = a * (sunC * lit + amb * .55);
#endif
#ifdef TW_HALVE
    { float Lw = dot(way, vec3(.2126, .7152, .0722)) * .3183 * twTune.z, Lh = dot(hz, vec3(.2126, .7152, .0722)) * 1.5; way *= mix(Lh / (Lh + max(Lw - .92 * Lh, 0.) + 1e-5), 1., roofK); }      // a white wall in the sun stays under the sky's brightness: else windows across the street turned cream and stood out in pieces
#endif
    rad = mix(way * .3183 * twTune.z, hz, (1. - exp(-dist / 2600.)) * .85);
  }
  if (wallK < .97 && ground < 4000.) {
    f = twField((P + d * ground).xz, log2(max(ground * spread / 6., 1.)));
    float shade = .80 - .28 * twN((P + d * ground).xz / 21.);     // streets lie partly in shade
    seen = mix(f.rgb * (sunC * max(sunD.y, 0.) * shade + amb) * .3183 * twTune.z, hz, (1. - exp(-ground / 2600.)) * .85);
    seen = mix(seen, sky, smoothstep(2000., 4000., ground));
  }
#ifdef TW_HALVE
  return mix(seen, rad, wallK); }
#else
  return mix(seen, rad, smoothstep(.02, .97, wallK)); }
#endif
#endif
`;

// ---- glass ------------------------------------------------------------------------------------------------------------------
// coat: what the glass does to what it mirrors (r g b) and how much it mirrors straight on. From photographs of the real towers.
const COAT = {
  'indeed-tower': [.80, .91, 1, .25], 'frost-bank-tower': [.76, .92, .97, .25], 'the-independent': [.80, .91, 1, .24],
  'the-austonian': [.84, .96, .98, .23], 'block-185': [.93, .97, 1, .29], 'w-austin': [.72, .87, 1, .24], 'new-w972654803': [.80, .91, .98, .25], 'sixth-and-guadalupe': [.80, .91, .98, .25],
  '1005-congress': [.55, .64, .78, .13], 'central-library': [.5, .62, .62, .14], '1108-lavaca': [.50, .58, .67, .13], 'gsdm': [.56, .72, .68, .13], 'capitol-center': [.60, .68, .80, .135], 'cambria-hotel': [.62, .72, .74, .12], 'fairfield-inn-downtown': [.70, .78, .84, .12], 'southwest-tower': [.62, .52, .42, .115], '501-congress': [.60, .80, .76, .14], 'rusk-building': [.80, .91, .97, .27, .60, .56, .54, .085], 'whole-foods-east-block': [.07, .08, .085, .12], '800-west-6th': [.56, .68, .80, .135],   // from the helpers' photos, Dec 26
  'raku-sushi-building': [.82, .90, .93, .20], 'pi-kappa-alpha': [.62, .74, .68, .17], 'point-north-apartments': [.80, .92, .93, .17, .78, .92, .87, .085], 'inspire-on-22nd': [.70, .80, .84, .20, .80, .85, .90, .085],   // second builds, Dec 27
  'park-terrace': [.58, .80, .80, .17],   // green mirror glass: trees, houses and sky stand in it (photo; Dec 27: .07 looked flat, the owner missed the mirror)
  'fairmont-austin': [.80, .93, 1, .27], 'colorado-tower': [.92, .96, 1, .28], 'waterline': [.86, .94, 1, .085],   // dark glass (photo March 2026: a pane has 5 to 11 % of the light of the white frames; at .21 it had 40 % on the sunny side and read as white brick). Under .10 = dark glass of a tower, see twClad
};
const STYLES = [[.86, .94, 1, .20], [.80, .91, 1, .24], [.90, .96, 1, .27], [.84, .95, .95, .20], [.93, .95, .95, .18], [.78, .93, .93, .22], [.97, .93, .86, .17], [.88, .95, 1, .22]];
const hash = (s) => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); return (h ^ (h >>> 15)) >>> 0; };
const isGlass = (m) => !!m && (/^(glass|darkpane|stained)$/.test(m.userData.v2_kind || '') || /glass/i.test(m.name || '')) && !/rail|balustr|parked|automotive|rapid|vehicle/i.test(m.name || '');

const punched = (c, share) => { const k = Math.min(1, Math.max(0, (share - .3) / .4)); return [...c.slice(0, 3).map((v) => .95 + (v - .95) * (.75 + .25 * k)), .118 + (c[3] - .118) * k]; };   // share: how much of the building's side is glass
// (23 Dec) plain lists in place of an object and three calls for each corner: the same sums in the same order (veil/tools/same.mjs compares them)
// lists that are used only inside one call are kept for the next one: new memory for each costs more than the sums (Float64 for all but the ones that must round)
const KEEP = {}, tmp = (k, T, n) => { let a = KEEP[k]; if (!a || a.length < n) a = KEEP[k] = new T(Math.ceil(n * 1.3)); return a; };
// every corner in the city's metres = Vector3.fromBufferAttribute(pos, i).applyMatrix4(M)
function cornersIn(pos, M, P) {
  const il = pos.isInterleavedBufferAttribute, S = il ? pos.data.array : pos.array, w = il ? pos.data.stride : pos.itemSize, o = il ? pos.offset : 0, n = pos.count, e = M.elements;
  const k = !pos.normalized ? 1 : S instanceof Int16Array ? 32767 : 0; if (!k) { const v = new THREE.Vector3(); for (let i = 0; i < n; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(M); P[i * 3] = v.x; P[i * 3 + 1] = v.y; P[i * 3 + 2] = v.z; } return P; }
  const [e0, e1, e2, e3, e4, e5, e6, e7, e8, e9, e10, e11, e12, e13, e14, e15] = e, low = pos.normalized ? -1 : -Infinity;
  for (let i = 0, f = o, t = 0; i < n; i++, f += w, t += 3) { const x = Math.max(S[f] / k, low), y = Math.max(S[f + 1] / k, low), z = Math.max(S[f + 2] / k, low), d = 1 / (e3 * x + e7 * y + e11 * z + e15);
    P[t] = (e0 * x + e4 * y + e8 * z + e12) * d; P[t + 1] = (e1 * x + e5 * y + e9 * z + e13) * d; P[t + 2] = (e2 * x + e6 * y + e10 * z + e14) * d; }
  return P;
}
const firsts = (a, k) => { const n = a.count, out = tmp(k, Float64Array, n), il = a.isInterleavedBufferAttribute, S = il ? a.data.array : a.array, w = il ? a.data.stride : a.itemSize, o = il ? a.offset : 0;   // = a.getX(i) for all i
  if (a.normalized) for (let i = 0; i < n; i++) out[i] = a.getX(i); else for (let i = 0, f = o; i < n; i++, f += w) out[i] = S[f]; return out; };
// a model that has mirror walls AND dark glass (mesh "glass_mirror" + mesh "glass"): eight numbers in COAT, the first four for the mirror, the last four for the other glass
const coatOf = (s, name, own) => { const c = COAT[s] || own;   // own = numbers that came with the model itself (kit part mirrorWall)
  return c && c.length > 4 ? (/mirror/.test(name || '') ? c.slice(0, 4) : c.slice(4)) : c; };
// b: new models that draw their own bars on wide sheets [storey, pane width]. Until Dec 27 the city painted a second set of bars every 1.5 m over them. ?ownbars=0: the old way
const OWN_BARS = typeof location === 'undefined' || !/[?&]ownbars=0/.test(location.search);
const looksOf = (def, name) => ({
  look: (def.buildings || []).map((s) => { s = s.replace(/^shape-/, ''); const d = DATA?.g?.[s] || null, h = hash(s), b = (OWN_BARS && DATA?.b?.[s]) || null; return { st: b ? b[0] : d ? d[0] : 3.75, bay: b ? b[1] : d ? d[1] : 1.5, real: b ? 3 : d && d[2] ? 2 : 0, home: DATA?.h?.[s] || 0, coat: coatOf(s, name, def.coat) || punched(STYLES[h % STYLES.length], d ? d[3] : def.shape ? .6 : .3), h: (h >>> 8) % 977 }; }),
  any: { st: 3.75, bay: 1.5, real: 0, coat: punched(STYLES[hash(def.id) % STYLES.length], .3), h: hash(def.id) % 977 } });
// The lists of this block in the worker (parts.js), before tiles.js dresses its pieces: the same questions as in towerGlass, towerWall and glass.js glassPrepare
export async function towerAhead(obj, def, buildings) {
  if (!OPUS || def.landscape || def.swim) return;
  await towersData(); obj.updateMatrixWorld(true); const list = [], back = new THREE.Matrix4().copy(obj.matrixWorld).invert(), tops = (def.buildings || []).map((s) => +buildings?.[s]?.top || 0), named = (s) => /glass/i.test(s || '');
  obj.traverse((o) => {
    const m = o.material, g = o.geometry; if (!o.isMesh || Array.isArray(m) || !g.attributes.position) return;
    const pos = placesOf(g.attributes.position), ix = g.index ? g.index.array : null, id = g.attributes._building, e = [...o.matrixWorld.elements]; if (!pos) return;
    if (isGlass(m)) { if (m.isMeshStandardMaterial && !g.attributes.twA && (!id || numbersOf(id))) list.push({ g, job: { kind: 'glass', pos, ix, id: numbersOf(id), e, ...looksOf(def, m.name) } }); }
    else if (!def.horizon && m.isMeshStandardMaterial && !m.transparent && numbersOf(id) && (!g.attributes._skin || numbersOf(g.attributes._skin))) { const N = wallNumbers(def, tops); if (N) list.push({ g, job: { kind: 'wall', pos, ix, id: numbersOf(id), skin: numbersOf(g.attributes._skin), e, high: N.high, seed: N.seed, st: N.st } }); }
    if (GLASS_REAL.ON && (named(o.name) || named(m.name)) && g.groups.length <= 1 && !g.attributes.v2pane) { const at = new THREE.Matrix4().multiplyMatrices(back, o.matrixWorld); list.push({ g, job: { kind: 'pane', pos, ix, e: [...at.elements], back: [...at.clone().invert().elements], most: GLASS_REAL.MAX_PANE_M, rooms: GLASS_REAL.rooms() } }); }
  });
  await ahead(list, obj);
}
function glassParts(o, def) {
  o.updateWorldMatrix(true, false);
  const had = took(o.geometry, 'glass', o.matrixWorld.elements);
  if (had) { const g = o.geometry; g.setAttribute('twA', new THREE.BufferAttribute(had.A, 2)); g.setAttribute('twB', new THREE.BufferAttribute(had.B, 4)); g.setAttribute('twC', new THREE.BufferAttribute(had.C, 4, true)); return; }
  const g = o.geometry, pos = g.attributes.position, n = pos.count, ix = g.index ? g.index.array : null, m = ix ? ix.length : n;
  const id = g.attributes._building ? firsts(g.attributes._building, 'id') : null, P = cornersIn(pos, o.matrixWorld, tmp('P', Float32Array, n * 3));
  const par = tmp('par', Int32Array, n); for (let i = 0; i < n; i++) par[i] = i;
  const find = (a) => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
  const at = ix ? (i) => ix[i] : (i) => i;
  for (let i = 0; i < m; i += 3) { const a = find(at(i)); par[find(at(i + 1))] = a; par[find(at(i + 2))] = a; }
  const root = tmp('root', Int32Array, n); for (let i = 0; i < n; i++) root[i] = find(i);
  const N = tmp('N', Float32Array, n * 3).fill(0, 0, n * 3);                                        // per island (at its root): area vector
  for (let i = 0; i < m; i += 3) {
    const a = at(i) * 3, b = at(i + 1) * 3, c = at(i + 2) * 3, r = root[at(i)] * 3;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], wx = P[c] - P[a], wy = P[c + 1] - P[a + 1], wz = P[c + 2] - P[a + 2];
    N[r] += uy * wz - uz * wy; N[r + 1] += uz * wx - ux * wz; N[r + 2] += ux * wy - uy * wx; }
  const box = tmp('box', Float32Array, n * 4).fill(1e9, 0, n * 4);                            // per island: u min, -u max, y min, -y max (u along the wall)
  const TX = tmp('TX', Float64Array, n), TZ = tmp('TZ', Float64Array, n), FLAT = tmp('FLAT', Uint8Array, n);   // (for each island once, at its root)
  for (let r = 0; r < n; r++) if (root[r] === r) { const x = N[r * 3], z = N[r * 3 + 2], l = Math.hypot(x, z) || 1; TX[r] = -z / l; TZ[r] = x / l; FLAT[r] = Math.abs(N[r * 3 + 1]) > .7 * Math.hypot(N[r * 3], N[r * 3 + 1], N[r * 3 + 2]) ? 1 : 0; }
  const u = tmp('u', Float32Array, n);
  for (let i = 0; i < n; i++) { const r = root[i], tx = TX[r], tz = TZ[r], k = r * 4; const s = u[i] = P[i * 3] * tx + P[i * 3 + 2] * tz, y = P[i * 3 + 1];
    if (s < box[k]) box[k] = s; if (-s < box[k + 1]) box[k + 1] = -s; if (y < box[k + 2]) box[k + 2] = y; if (-y < box[k + 3]) box[k + 3] = -y; }
  const A = new Float32Array(n * 2), B = new Float32Array(n * 4), C = new Uint8Array(n * 4), { look, any } = looksOf(def, o.material?.name);
  for (let i = 0; i < n; i++) {
    const r = root[i], k = r * 4, L = look[id ? id[i] : 0] || any, w = -box[k + 1] - box[k], h = -box[k + 3] - box[k + 2];
    const flat = FLAT[r] === 1;
    const sheet = !flat && (w > 4.4 || h > 4.8);
    const nu = sheet ? Math.max(1, Math.round(w / L.bay)) : 1, nv = sheet ? Math.max(1, Math.round(h / L.st)) : 1;
    A[i * 2] = (u[i] - box[k]) / Math.max(w, .05) * nu; A[i * 2 + 1] = (P[i * 3 + 1] - box[k + 2]) / Math.max(h, .05) * nv;
    B[i * 4] = (Math.abs(Math.round(box[k] * 7) * 31 + Math.round(box[k + 2] * 9) * 17 + L.h) % 1009);           // the island's own number
    B[i * 4 + 1] = flat ? -1 : sheet ? (L.real || 1) : L.home && h > .5 && h < 2.7 && (h > 1.2 || w < 1.25 * h) && (L.home < 2 || box[k + 2] > 3.2) ? .25 : 0; B[i * 4 + 2] = Math.max(w / nu, .1); B[i * 4 + 3] = Math.max(h / nv, .1);
    C[i * 4] = L.coat[0] * 255; C[i * 4 + 1] = L.coat[1] * 255; C[i * 4 + 2] = L.coat[2] * 255; C[i * 4 + 3] = L.coat[3] * 500;
  }
  g.setAttribute('twA', new THREE.BufferAttribute(A, 2)); g.setAttribute('twB', new THREE.BufferAttribute(B, 4)); g.setAttribute('twC', new THREE.BufferAttribute(C, 4, true));
}

const GLASS_PRE = `
float twDay = 0., twMetal = 0., twKeep = 1., twClad = 0.; vec3 twP, twV, twWN, twCoat; float twF0;
`;
const GLASS_BODY = `
{
  twV = (vec4(vViewPosition, 0.) * viewMatrix).xyz; twP = cameraPosition - twV; twWN = normalize((vec4(normal, 0.) * viewMatrix).xyz);
  #if NUM_DIR_LIGHTS > 0
    twDay = smoothstep(.2, 6., length(directionalLights[0].color));
  #endif
  vec3 paint = max(diffuseColor.rgb, vec3(.004)); float top = max(paint.r, max(paint.g, paint.b));
  twCoat = vTwC.rgb * vTwC.rgb * mix(vec3(1.), paint / top, .35); twCoat /= max(twCoat.r, max(twCoat.g, twCoat.b));
  twF0 = vTwC.a * .51; twClad = max(smoothstep(.13, .22, twF0), step(twF0, .10));   // windows in a wall have .118 or more, so less than .10 is free for towers with dark glass
  vec2 w = fwidth(vTwA); float kind = vTwB.y, big = max(w.x, w.y);
  vec2 cell = floor(vTwA) + vTwB.x * vec2(7., 13.); vec3 r = twH3(cell);
  float see = 1. - smoothstep(.24, .66, big);                                   // a pane is still more than a pixel or so
  vec3 flatN = normalize((vec4(vNormal, 0.) * viewMatrix).xyz), tang = normalize(vec3(-flatN.z, 0., flatN.x) + vec3(1e-6, 0., 0.)); vec2 at = vec2(dot(twP, tang), twP.y);
  float mpp = max(length(dFdx(twP)), length(dFdy(twP))); twPx = mpp;
  // rooms: some lit deep, some dark; whole suites and floors alike
  float suite = mix(.5, twN(at / vec2(8.5, 3.75) + vTwB.x), 1. - smoothstep(1.2, 4., mpp)), floorK = mix(.5, twH1(vec2(cell.y, vTwB.x)), 1. - smoothstep(.3, .8, w.y));
  float room = (.45 + .55 * suite + .35 * floorK) * mix(1., .55 + .9 * r.x, see);
  vec3 body = vec3(.0118, .0142, .0170) * mix(vec3(1.), twCoat, .7) * room * twTune.y;
  float clad = twClad;                                        // a glass tower: coated panes, few pale blinds; a window in a wall: more of them
  // homes (kind .25, list "h" in towers.json, made by opus-proof/homes.py): in photos about half of the windows of flats, houses and hotels have a pale blind, most of them all the way down.
  // With .05 to .17 dark ones every home looked empty and black (128 photo pairs, Dec 27). Only for models without blinds of their own
  float home = step(.1, kind) * step(kind, .4) * (1. - clad);
  float blindK = step(r.y, mix((.05 + .12 * suite) * (1. - .6 * clad), .40 + .20 * suite, home)), low = mix(mix(.12, .8, r.z), max(r.z - .55, 0.) * 1.7 - .05, home), f = fract(vTwA.y);
  float blind = mix(mix(.05 * (1. - .6 * clad), .42, home), blindK * smoothstep(low - max(w.y, .01), low + max(w.y, .01), f), see);
  #ifdef SH_MIRROR
    blind *= 1. - .95 * shCoat * shCalm;                       // a mirror wall of a new model hides the blinds behind it (shapes-dress.js)
  #endif
  vec3 cloth = mix(vec3(.078, .074, .066), vec3(.205, .197, .180) * (1. - .16 * smoothstep(.2, .9, sin(twP.y * 118.)) * (1. - smoothstep(.004, .011, mpp))), home);   // near by a home's blind has slats
  body = mix(body, cloth * (.7 + .6 * r.x) * (1. - .45 * clad), kind < -.5 ? 0. : blind * mix(.8, .92, home));
  twKeep = 1. - .45 * blind;
  #ifdef SH_MIRROR                                              // a new model paints its own blinds, curtains and lit rooms as pale, warm or grey glass (tinted glass is blue or green). Until Dec 27 they were drawn as dark as the empty panes
    float own = kind < -.5 ? 0. : smoothstep(.085, .15, shTint.r) * (1. - smoothstep(1.03, 1.12, shTint.b / max(shTint.r, .001))) * mix(.22, 1., smoothstep(.45, .80, shTint.b / max(shTint.r, .001))) * (1. - shCoat);   // yellow paint = a lit room: by day hardly seen
    body = mix(body, shTint * .66 * min(1., .30 / max(shTint.r, .001)) * (1. - .14 * smoothstep(.2, .9, sin(twP.y * 118.)) * (1. - smoothstep(.004, .011, mpp))), own); twKeep = min(twKeep, 1. - .45 * own);
  #endif
  if (kind > .5) {                                                              // one sheet of glass: its floors and bars
    float own = kind > 2.5 ? 0. : kind > 1.5 ? .35 : 1.;                        // 2: the model has its own slabs, only a trace. 3: the model has its own bars and rails (list "b" in towers.json, made by opus-proof/ownbars.mjs), nothing on top of them
    float slab = twBand(vTwA.y, w.y, 0., .235) * own, bar = twBand(vTwA.x + .5, w.x, .5 - .035 / vTwB.z, .5 + .035 / vTwB.z) * own;
    float rail = (twBand(vTwA.y + .5, w.y, .5 - .035 / vTwB.w, .5 + .035 / vTwB.w) + twBand(vTwA.y, w.y, .235, .235 + .06 / vTwB.w)) * own;
    float tone = fract(vTwB.x * .0173 + vTwC.r * 3.1);
    vec3 metal = tone < .45 ? vec3(.13, .134, .137) : tone < .75 ? vec3(.055, .058, .062) : vec3(.19, .19, .187);
    body = mix(body, mix(vec3(.026, .030, .033), paint * .14, .35), slab);
    twKeep *= 1. - .42 * slab; twMetal = clamp(bar + rail, 0., 1.);
    body = mix(body, metal, twMetal);
  }
${ONE_TILE ? `  if (twStain > .5) { body = paint * .42; twKeep = .8; }` : `  #ifdef TW_STAINED
    body = paint * .42; twKeep = .8;
  #endif`}
  // each pane sits a little off its neighbours
  if (abs(twWN.y) < .6) { vec2 tilt = (r.xy - .5) * (kind > .5 ? .022 : .010) * see + (vec2(suite, floorK) - .5) * .012;
    vec2 q = fract(vTwA) - .5; tilt += q * (r.z < .5 ? -TW_BOW : TW_BOW) * (1. - smoothstep(.05, .16, big)) * (kind > .5 ? 1. : .5);
    twWN = normalize(twWN + tang * tilt.x + vec3(0., tilt.y, 0.)); }
  diffuseColor.rgb = mix(diffuseColor.rgb * mix(.5, .16, twDay) + body * .5, body, twDay);
  roughnessFactor = mix(roughnessFactor, .10 + .5 * twMetal, twDay); metalnessFactor = mix(metalnessFactor, 0., twDay);
}
`;
const GLASS_LIGHT = `
#if defined(USE_ENVMAP) && defined(ENVMAP_TYPE_CUBE_UV) && NUM_DIR_LIGHTS > 0
if (twDay > .001) {
  vec3 e = normalize(twV); float c = clamp(dot(e, twWN), 0., 1.); vec3 d = reflect(-e, twWN);
  if (dot(d, twWN) < .02) d = normalize(d + twWN * .05);
  float F = twF0 + (1. - twF0) * pow(1. - c, 5.);
  vec3 amb = (irradiance + iblIrradiance) * 1.35;
  twDd = length(fwidth(d));
  vec3 m = twMirror(twP, d, twWN, amb, TW_SPREAD) * twCoat * 1.12 * F * twKeep * (1. - twMetal) * twTune.x;
  reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular, m, twDay * TW_GROUND);
  reflectedLight.directSpecular *= mix(1., (1. - twMetal) * 1.4, twDay);
  reflectedLight.directDiffuse *= 1. - .75 * twDay * (1. - twMetal) * twClad * clamp((twKeep - .55) / .45, 0., 1.);   // the sun does not light the dark room behind a coated pane like a painted wall (blinds and bars keep it)
}
#endif
`;
export function towerGlass(o, def) {
  if (!OPUS || !o.isMesh || !o.geometry.attributes.position || def.landscape || def.swim) return false;
  const mats = Array.isArray(o.material) ? o.material : [o.material];
  if (mats.length > 1 || !isGlass(mats[0]) || !mats[0].isMeshStandardMaterial) return false;
  towersData();
  if (!o.geometry.attributes.twA) glassParts(o, def);
  const m = mats[0]; if (m.userData.twGlass) return true; m.userData.twGlass = true;
  const isStained = m.userData.v2_kind === 'stained', isShop = !!m.userData.windowDisplay, stained = isStained && !ONE_TILE, shop = isShop && !ONE_TILE;   // (opus/onetile.js: two numbers in place of four texts)
  const prev = m.onBeforeCompile, key = m.customProgramCacheKey ? m.customProgramCacheKey.bind(m) : () => '';
  m.onBeforeCompile = (s, r) => {
    prev && prev.call(m, s, r); Object.assign(s.uniforms, U); if (ONE_TILE) { s.uniforms.twStain = { value: +isStained }; s.uniforms.twShop = { value: +isShop }; }
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 twA; attribute vec4 twB; attribute vec4 twC;\nvarying vec2 vTwA; flat varying vec4 vTwB; flat varying vec4 vTwC;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTwA = twA; vTwB = twB; vTwC = twC;');
    s.fragmentShader = (OLD_WALK ? '#define TW_BOW .016\n#define TW_STEPS 9\n#define TW_STRIDE 1.62\n#define TW_SPREAD .055\n' : `#define TW_BOW .010\n#define TW_STEPS ${WALK[0]}\n#define TW_HALVE ${WALK[1]}\n#define TW_SPREAD ${SOFT[1]}\n#define TW_SOFT ${SOFT[0]}\n#define TW_ROOF ${ROOF}\n`) + '#define TW_GROUND ' + (ONE_TILE ? 'mix(1., smoothstep(4.2, 5.6, twP.y), twShop)' : shop ? 'smoothstep(4.2, 5.6, twP.y)' : '1.') + '\n' + (ONE_TILE ? 'uniform float twStain, twShop;\n' : stained ? '#define TW_STAINED\n' : '') + s.fragmentShader
      .replace('fgFar*=1.-smoothstep(', 'fgFar*=1.-twDay; fgFar*=1.-smoothstep(')              // (nor the far glass of opus/shapes-dress.js)
      .replace('if(fmK>.001){', 'fmK *= 1. - twDay; if (fmK > .001) {')                        // by day this mirror takes the place of street-mirror.js
      .replace('#include <lights_physical_fragment>', GLASS_BODY + '\n#include <lights_physical_fragment>')
      .replace('#include <aomap_fragment>', GLASS_LIGHT + '\n#include <aomap_fragment>');
    s.fragmentShader = s.fragmentShader.replace('void main() {', 'varying vec2 vTwA; flat varying vec4 vTwB; flat varying vec4 vTwC;\n' + TW_GLSL + GLASS_PRE + '\nvoid main() {');
  };
  m.customProgramCacheKey = () => key() + (OLD_WALK ? '|tw-glass8' : '|tw-glass9') + (stained ? 's' : '') + (shop ? 'd' : '');
  m.needsUpdate = true;
  return true;
}

// ---- tall walls -------------------------------------------------------------------------------------------------------------
const TALL = 27, ONE = new URLSearchParams(globalThis.location?.search ?? '').get('oneform') !== '0' && new URLSearchParams(globalThis.location?.search ?? '').get('opus') === '1';
const s2l = (v) => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; };
// paint that was measured wrong (in shade, under blue sky): [from sRGB, to sRGB]. Sources: the reference photographs' own notes.
const PAINT = {
  'rise-at-west-campus': [[231, 231, 231, 198, 192, 181], [153, 160, 178, 152, 153, 155], [63, 73, 92, 72, 73, 76], [173, 173, 173, 165, 163, 158]],
  '2819-rio-grande': [[140, 170, 200, 143, 153, 163], [171, 184, 207, 172, 176, 182], [216, 235, 239, 205, 206, 202], [211, 225, 234, 200, 202, 202], [126, 160, 198, 132, 146, 160], [174, 204, 227, 180, 190, 197]],
};
// a podium that is a plain box in the model but not in its photographs: five decks of dark openings in groups between stone piers
const DECKS = new Set(['the-austonian']);
function wallNumbers(def, tops) {
  const names = def.buildings || [], tall = names.map((s, i) => tops[i] > TALL), fix = names.map((s) => PAINT[s]);
  if (!tall.some(Boolean) && !fix.some(Boolean)) return null;
  return { fix, seed: names.map((s) => hash(s) & 255), st: names.map((s) => Math.round((DATA?.g?.[s]?.[0] || 3.6) * 40)), high: names.map((s, k) => tall[k] ? (DECKS.has(s) ? 204 : def.shape ? 230 : 255) : 0) };
}
function wallParts(o, def, tops) {
  const g = o.geometry, id = g.attributes._building; if (!id) return false;
  const NB = wallNumbers(def, tops); if (!NB) return false; const { fix, seed, st, high } = NB;
  o.updateWorldMatrix(true, false); const had = took(g, 'wall', o.matrixWorld.elements);
  const pos = g.attributes.position, n = pos.count, ix = g.index ? g.index.array : null, m = ix ? ix.length : n, at = ix ? (i) => ix[i] : (i) => i;
  const skin = !had && g.attributes._skin ? firsts(g.attributes._skin, 'skin') : null, W = had ? had.W : new Uint8Array(n * 4), own = had && !fix.some(Boolean) ? null : firsts(id, 'id'); let some = false;
  if (!had) for (let i = 0; i < n; i++) { const k = own[i], t = high[k] || 0; if (t) some = true; W[i * 4] = t; W[i * 4 + 1] = seed[k] || 0; W[i * 4 + 3] = st[k] || 144; }
  const X = some ? cornersIn(pos, o.matrixWorld, tmp('X', Float64Array, n * 3)) : null;
  if (some) for (let i = 0; i < m; i += 3) { const p = at(i); if (!W[p * 4] || skin && skin[p] > .5) continue; const q = at(i + 1), r = at(i + 2), p3 = p * 3, q3 = q * 3, r3 = r * 3;
    const ax = X[p3], ay = X[p3 + 1], az = X[p3 + 2], bx = X[q3] - ax, by = X[q3 + 1] - ay, bz = X[q3 + 2] - az, cx = X[r3] - ax, cy = X[r3 + 1] - ay, cz = X[r3 + 2] - az;
    const kx = by * cz - bz * cy, ky = bz * cx - bx * cz, kz = bx * cy - by * cx, area = Math.sqrt(kx * kx + ky * ky + kz * kz) / 2; if (!(area > 5)) continue;
    const hi = Math.max(0, by, cy) - Math.min(0, by, cy); if (!(hi > 2.6) || !(Math.max(Math.hypot(bx, bz), Math.hypot(cx, cz), Math.hypot(bx - cx, bz - cz)) > 2.6)) continue;
    const f = Math.min(255, Math.round(area * 8)); if (W[p * 4 + 2] < f) W[p * 4 + 2] = f; if (W[q * 4 + 2] < f) W[q * 4 + 2] = f; if (W[r * 4 + 2] < f) W[r * 4 + 2] = f; }
  g.setAttribute('twW', new THREE.BufferAttribute(W, 4, true));
  if (fix.some(Boolean)) {                                                     // new paint, by palette square
    const mat = Array.isArray(o.material) ? o.material[0] : o.material, uv = g.attributes.uv, img = mat.map?.image, K = new Uint8Array(n * 3).fill(128); let px = null;
    if (img && uv && img.width * img.height < 9000) { const cv = new OffscreenCanvas(img.width, img.height), x = cv.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0); px = x.getImageData(0, 0, img.width, img.height).data;
      for (let i = 0; i < n; i++) { const F = fix[own[i]]; if (!F) continue; const X = Math.min(img.width - 1, Math.floor(uv.getX(i) * img.width)), Y = Math.min(img.height - 1, Math.floor(uv.getY(i) * img.height)), j = (Y * img.width + X) * 4;
        const e = F.find((e) => Math.abs(e[0] - px[j]) + Math.abs(e[1] - px[j + 1]) + Math.abs(e[2] - px[j + 2]) < 12); if (e) for (let k = 0; k < 3; k++) K[i * 3 + k] = Math.min(255, 128 * s2l(e[3 + k]) / s2l(e[k])); } }
    g.setAttribute('twK', new THREE.BufferAttribute(K, 3, true));
  }
  return true;
}
const WALL = `
{
  #ifdef TW_PAINT
    if (twPaint > .5) diffuseColor.rgb *= vTwK * 1.992;
  #endif
  if (vTwW.x > .5) {
    vec3 wv = (vec4(vViewPosition, 0.) * viewMatrix).xyz, wp = cameraPosition - wv, wn = normalize((vec4(vNormal, 0.) * viewMatrix).xyz);
    float L = dot(diffuseColor.rgb, vec3(.2126, .7152, .0722)), cool = 1. - diffuseColor.r / max(diffuseColor.b, 1e-4);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(L), .62 * smoothstep(.02, .14, cool) * (1. - smoothstep(.52, .66, cool)));   // colours were read off sides in the shade: that blue is the sky's, not the paint's
    if (abs(vTwW.x - .902) > .02) diffuseColor.rgb *= (L < .30 ? L : .30 + (L - .30) * .42 ) / max(L, 1e-4);     // fresh white paint is about .5
    if (abs(wn.y) < .35 && vTwW.z > .02) {
      vec2 tg = normalize(vec2(-wn.z, wn.x)); tg *= tg.x < 0. ? -1. : 1.;             // (one direction for both sides of a wall)
      vec2 at = vec2(dot(wp.xz, tg), wp.y); vec2 fw = fwidth(at); float mpp = max(fw.x, fw.y), s = vTwW.y;
      float st = max(vTwW.w * 6.375, 2.8), pw = s < .3 ? 1.5 : s < .65 ? 3.0 : 6.1, rows = s < .3 ? 1. : s < .8 ? 2. : 1.;
      vec2 c = at / vec2(pw, st / rows), cw = fw / vec2(pw, st / rows);
      float big = smoothstep(.02, .3, vTwW.z);
      float joint = max(twBandW(c.x, cw.x, .022 / pw), twBandW(c.y, cw.y, .022 * rows / st)), reveal = twBandW(at.y / st, fw.y / st, .055 / st);
      float near = 1. - smoothstep(.35, .95, max(cw.x, cw.y));
      float panel = (twH1w(floor(c) + s * 91.) - .5) * near, cloud = twNw(at / vec2(17., 11.) + s * 37.) - .5, streak = (twNw(vec2(at.x / 1.3, at.y / 19.) + s * 11.) - .5) * (1. - smoothstep(.4, 1.3, mpp));
      float t = 1. + big * (.105 * panel + .13 * cloud + .07 * streak) - big * (.38 * joint + .30 * reveal);
      diffuseColor.rgb *= t * mix(1., .94 + .06 * smoothstep(0., 12., wp.y), big);
      if (vTwW.x < .85 && vTwW.z > .9 && wp.y < 29.) {                                // (see DECKS)
        float col = twBandW(at.x / 13.2 + .5, fw.x / 13.2, .40), post = twBandW(at.x / 2.64 + .5, fw.x / 2.64, .04), pier = twBandW(at.x / 13.2, fw.x / 13.2, .05);
        float deck = twBandW((wp.y - 9.2) / 3.5 + .0, fw.y / 3.5, .30) * smoothstep(7.4 - fw.y, 7.4 + fw.y, wp.y) * (1. - smoothstep(24.9 - fw.y, 24.9 + fw.y, wp.y)), shop = (1. - smoothstep(4.8 - fw.y, 4.8 + fw.y, wp.y)) * .9;
        float hole = col * (1. - post) * max(deck, shop); diffuseColor.rgb = mix(diffuseColor.rgb * vec3(1.12, 1.06, .95), vec3(.017, .019, .021), hole); }
    }
  }
}
`;
const WALL_PRE = `
float twH1w(vec2 p) { p = fract(p * vec2(.1031, .1130)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float twNw(vec2 v) { vec2 i = floor(v), f = fract(v); f = f * f * (3. - 2. * f); vec4 x = fract((i.xxxx + vec4(0., 1., 0., 1.)) * .1031), y = fract((i.yyyy + vec4(0., 0., 1., 1.)) * .1130), d = x * (y + 33.33) + y * (x + 33.33), h = fract((x + d + (y + d)) * (x + d)); return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y); }
float twBandW(float x, float w, float h) { w = max(w, 1e-4); float p = fract(x + .5) + 4., l = p - .5 * w, r = p + .5 * w, a = .5 - h, b = .5 + h;
  float k = (floor(r) * (b - a) + clamp(fract(r), a, b) - floor(l) * (b - a) - clamp(fract(l), a, b)) / w; return mix(k, b - a, smoothstep(.45, .95, w)); }
`;
export function towerWall(o, def, buildings, kind = '') {   // kind: opus/onetile.js
  if (!OPUS || !o.isMesh || def.landscape || def.swim || def.horizon) return;
  const m = Array.isArray(o.material) ? null : o.material;
  if (!m?.isMeshStandardMaterial || isGlass(m) || /glass|darkpane|stained/.test((m.userData.v2_kind || '') + (m.name || '')) || m.transparent || /^(glow|pane)$|water|leaf|pool|vehicle/i.test(m.name || '') || m.userData.twWall) return;
  const tops = (def.buildings || []).map((s) => +buildings?.[s]?.top || 0);
  if (!wallParts(o, def, tops) && !(ONE && def.shape && m.name === 'opaque') && !kind) return;   // (a new building without a tall wall has the same program: its numbers say so, see light.js)
  m.userData.twWall = true; const own = !!o.geometry.attributes.twK, paint = own || kind === 'hand';
  const prev = m.onBeforeCompile, key = m.customProgramCacheKey ? m.customProgramCacheKey.bind(m) : () => '';
  m.onBeforeCompile = (s, r) => {
    prev && prev.call(m, s, r);
    if (paint) s.uniforms.twPaint = { value: +own };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 twW; varying vec4 vTwW;' + (paint ? '\nattribute vec3 twK; varying vec3 vTwK;' : ''))
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTwW = twW;' + (paint ? ' vTwK = twK;' : ''));
    s.fragmentShader = (paint ? '#define TW_PAINT\nuniform float twPaint; varying vec3 vTwK;\n' : '') + 'varying vec4 vTwW;\n' + s.fragmentShader.replace('void main() {', WALL_PRE + 'void main() {')
      .replace('#include <roughnessmap_fragment>', WALL + '\n#include <roughnessmap_fragment>');
  };
  m.customProgramCacheKey = () => key() + '|tw-wall5' + (paint ? 'p' : '');
  m.needsUpdate = true;
}

// ---- the skyline keeps its real towers: a survey tile with a tall building stays in to a longer range --------------------------
export function towerRange(def, top) {
  if (!OPUS || !def.localRange || def.horizon || def.landscape || def.attachment) return def.localRange;
  return Math.max(def.localRange, top >= 70 ? 3400 : top >= 45 ? 2400 : top >= 28 ? 1500 : 0);
}

// ---- the plain far buildings (main.js addBuildings) ------------------------------------------------------------------------------
// Beyond its own range a building is a plain box; all of them were one cream with one window grid. Each now wears what its own
// detailed model shows from its four sides (tools/bakeskin.mjs -> towers-far.bin, 16 bytes a building: wall colour, glass colour,
// window width, height, sill, storey, bay), so the skyline keeps its real mix and nothing changes colour when the model arrives.
let SKIN = null, skinAsked = false, waiting = [];   // (blocks with measured colours, box-paint.bin, come from city-worker.js with 16-bit numbers and keep them, the tall ones too; 8 bits = the list is off, ?boxpaint=0, or did not arrive)
const fnv = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
export function towerSkins(city) {
  if (!OPUS) return;
  waiting = city.buildings.slice(); if (SKIN) return dress(); hold(true);
  if (skinAsked) return; skinAsked = true;
  fetch(DIR + 'towers-far.bin').then((r) => r.arrayBuffer()).then((b) => {
    const d = new DataView(b), n = b.byteLength >> 4, at = new Map(), like = [[], [], [], []];
    for (let i = 0; i < n; i++) { at.set(d.getUint32(i * 16, true), i); like[d.getUint8(i * 16 + 15)].push(i); }
    SKIN = { b: new Uint8Array(b), at, like }; dress(); window.__v2?.redraw?.();
  }).catch((e) => { hold(false); console.warn('[towers] far skins', e.message); });
}
// (opus/lean.js: the lists that dress reads stay in the page until the skins are here, or do not come)
const hold = (on) => { for (const rec of waiting) for (const k of ['fac', 'color', 'normal']) { const a = rec.mesh.geometry.attributes[k]; if (a) a.awaited = on; } };
function dress() {
  const done = new Set(), D = SKIN.b;
  for (const rec of waiting) {
    const g = rec.mesh.geometry, nv = g.attributes.position.count, fac = g.attributes.fac, col = g.attributes.color, nrm = g.attributes.normal;
    if (!fac) continue;
    if (!g.attributes.twS) { g.setAttribute('twS', new THREE.BufferAttribute(new Uint8Array(nv * 4), 4, true)); g.setAttribute('twG', new THREE.BufferAttribute(new Uint8Array(nv * 4), 4, true)); }
    const S = g.attributes.twS.array, G = g.attributes.twG.array, P = rec.orig, F = fac.array, C = col.array;
    rec.ids.forEach((raw, k) => {
      const id = String(raw), h = fnv(id.length > 8 && /^[0-9a-f]{8}-/.test(id) ? id.slice(0, 8) : id), s = rec.starts[k], e = s + rec.counts[k];
      if (S[s * 4 + 3]) return;                                                                      // (dressed already; the byte is its number of storeys)
      let top = 0; for (let i = s; i < e; i++) if (P[i * 3 + 1] > top) top = P[i * 3 + 1];
      let row = SKIN.at.get(h), own = row != null, cls = 0;
      for (let i = s; i < e; i++) if (F[i * 2] >= 0) { cls = Math.floor(F[i * 2] / 1000); break; }
      if (!own) { const L = SKIN.like[top < 9 ? 0 : top < 20 ? 1 : top < 55 ? 2 : 3]; row = L[h % L.length]; }    // no model of it: a neighbour's kind of wall
      const o = row * 16, ww = D[o + 10], wh = D[o + 11], sill = D[o + 12], bay = D[o + 14] / 25; let st = D[o + 13] / 40; st = top / Math.max(1, Math.round(top / st));
      const keep = !own && cls > 2;                                                                    // a garage, shop, church: its own openings
      const lin = (v) => Math.round(255 * (v / 255) ** 2), w = [lin(D[o + 4]), lin(D[o + 5]), lin(D[o + 6])], roofy = C.length ? 1 : 0;
      for (let i = s; i < e; i++) {
        S[i * 4 + 3] = top > 20 ? Math.min(255, Math.max(1, Math.round(top / st))) : 1; if (Math.abs(nrm.getY(i)) > .5) continue;
        if (top > TALL && C.BYTES_PER_ELEMENT === 1) { if (top > TALL) { C[i * 3] = w[0]; C[i * 3 + 1] = w[1]; C[i * 3 + 2] = w[2]; } }             // (lower walls get their colour from opus/walls-far.js)
        if (F[i * 2] < 0) continue;
        G[i * 4] = D[o + 7]; G[i * 4 + 1] = D[o + 8]; G[i * 4 + 2] = D[o + 9]; G[i * 4 + 3] = h & 255;
        if (keep) continue;
        S[i * 4] = ww; S[i * 4 + 1] = wh; S[i * 4 + 2] = sill;
      }
      if (!keep) for (let i = s; i + 3 < e; ) {                                                       // walls are quads: (0 low, 1 low, 2 high, 3 high)
        if (Math.abs(nrm.getY(i)) > .5) break;
        const L = Math.hypot(P[i * 3 + 3] - P[i * 3], P[i * 3 + 5] - P[i * 3 + 2]);
        if (F[i * 2] >= 0) { const n = Math.max(1, Math.round(L / bay)), y0 = P[i * 3 + 1] / st, y1 = P[i * 3 + 7] / st;
          F[i * 2] = 0; F[i * 2 + 1] = y0; F[i * 2 + 2] = n; F[i * 2 + 3] = y0; F[i * 2 + 4] = n; F[i * 2 + 5] = y1; F[i * 2 + 6] = 0; F[i * 2 + 7] = y1; }
        i += 4;
      }
    });
    done.add(g);
  }
  for (const g of done) for (const a of ['twS', 'twG', 'fac', 'color']) g.attributes[a].needsUpdate = true;
  hold(false); waiting = [];
}
// after main.js facadeShader(sh): the building's own windows and glass in the same filtered pattern
export function towerFar(sh) {
  if (!OPUS) return;
  towersData(); Object.assign(sh.uniforms, U);
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 twS; attribute vec4 twG; flat varying vec4 vTwS; flat varying vec4 vTwG;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTwS = twS; vTwG = twG;');
  const was = sh.fragmentShader;
  sh.fragmentShader = (OLD_WALK ? '#define TW_BOW .016\n#define TW_STEPS 3\n#define TW_STRIDE 3.2\n' : `#define TW_BOW .010\n#define TW_STEPS 4\n#define TW_HALVE 3\n#define TW_SOFT ${SOFT[0]}\n#define TW_ROOF ${ROOF}\n`) + was
    .replace(/(vec3 win3 = [^;]+;)/, '$1\n  if (vTwS.x > .01) win3 = vTwS.xyz;')
    .replace(/diffuseColor\.rgb = mix\(diffuseColor\.rgb, (vec3\([^)]*\)), win\);/, `
  { vec2 at = fc; float near = 1. - smoothstep(.3, .8, max(w.x, w.y)); vec3 r = twH3(floor(at) + vTwG.w * 255.);
    float tone = twN(at / vec2(5., 3.) + vTwG.w * 91.) - .5;
    vec3 glass = vTwG.a + vTwG.r > 0. ? mix(vec3(dot(vTwG.rgb * vTwG.rgb, vec3(.333))), vTwG.rgb * vTwG.rgb, .45) : $1; glass = glass * min(.6, .042 / max(dot(glass, vec3(.333)), .001)) + .008;
    glass *= .62 * mix(1., .72 + .56 * r.x, near) * (1. + .5 * tone); glass = mix(glass, vec3(.075, .072, .065), step(.93, r.y) * near * .7);
    diffuseColor.rgb *= 1. + .10 * tone; float n = floor(vTwS.w * 255. + .5), crown = n > 4. ? smoothstep(n - .92 - w.y * .5, n - .92 + w.y * .5, fc.y) : 0.;   // the parapet and the screen round the machines
    win *= 1. - crown; diffuseColor.rgb *= 1. - .10 * crown;
    diffuseColor.rgb = mix(diffuseColor.rgb, glass, win); twWin = win; }`)
    .replace('#include <aomap_fragment>', `
#if defined(USE_ENVMAP) && defined(ENVMAP_TYPE_CUBE_UV) && NUM_DIR_LIGHTS > 0
twPx = max(length(dFdx(vViewPosition)), length(dFdy(vViewPosition)));
if (twWin > .02) { float day = smoothstep(.2, 6., length(directionalLights[0].color));
  if (day > .001) { vec3 v = (vec4(vViewPosition, 0.) * viewMatrix).xyz, P = cameraPosition - v, N = normalize((vec4(geometryNormal, 0.) * viewMatrix).xyz); v = normalize(v);
    float c = clamp(dot(v, N), 0., 1.), F0 = .10 + .10 * vTwS.x * vTwS.y * (.6 + .8 * fract(vTwG.w * 17.3)); vec3 d = reflect(-v, N);
    vec3 m = twMirror(P, d, N, (irradiance + iblIrradiance) * 1.35, .10) * (F0 + (1. - F0) * pow(1. - c, 5.)) * vec3(.72, .87, 1.) * .9;
    reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular, m, twWin * day); } }
#endif
#include <aomap_fragment>`);
  sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'flat varying vec4 vTwS; flat varying vec4 vTwG; float twWin = 0.;\n' + TW_GLSL + '\nvoid main() {');
  if (!/vTwS\.x > \.01/.test(sh.fragmentShader) || !/twWin = win/.test(sh.fragmentShader)) console.warn('[towers] far skin did not join main.js facadeShader');
}
