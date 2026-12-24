// Real curtain-wall glass for every Blender-built building (2026-10-25).
//
// a flat reflection gradient". In the photograph each pane mirrors a slightly different piece of sky and cloud: panes on one storey
// differ in brightness, the reflection breaks at every mullion, clouds come back bent, and some panes read dark because the room
// behind shows. Real glazing does this because no two panes are flat in the same way: heat-strengthened glass has a slight bow and
// roller wave, and a sealed double pane pillows in or out with the air inside it. So, per pane:
//
//  1. TILT: the pane's reflection normal is turned by a fraction of a degree in a random direction (the pane sits a little off the
//     plane of its neighbours). A mirror turned by a degrees turns its reflection by 2a, so neighbours mirror different sky.
//  2. BOW: the normal also turns across the pane, out from its middle (a pillowed pane, convex or concave by its own sign), so a
//     cloud or a tower in the pane is bent and the reflection jumps at the mullion where the next pane starts.
//  3. COATING: the reflection strength and roughness vary a little from pane to pane.
//  4. ROOM: what the glass shows of the room behind it (its diffuse colour) is darker or lighter per pane, and some panes have their
//     blinds part down (a lighter band from the top). Looking straight at the glass the reflection is weakest (Fresnel), so the room
//     shows most there, as in the photo.
//
// The pane is found, not guessed: every pane in a Blender master is its own object (named by storey and column), and stays its own
// island of vertices in the app's glb and in the tiles (measured: The Independent 5,868 islands of 4 vertices; tile t_1_1 8,381
// islands, median 4). paneIds() finds the islands once per mesh at load (union-find over the index) and writes, per vertex, the
// offset from its pane's middle and a seed made from that middle's position (so the same pane gets the same look on every load, in
// every tile, at every LOD: nothing changes from frame to frame).
//
// Rule 15 (no shimmer, blur is not a fix): every per-pane term fades out by the pane's size on screen, BEFORE a pane is small enough
// to switch pixels as the camera moves: the bow (which varies inside a pane) is gone below BOW_PX, the rest below VAR_PX. What is
// left far away is exactly the glass as it was (each term is centred on it), so the far city does not change and cannot sparkle.
// Every value below is a taste value (rule 11): one line to change it. ?glassreal=0 turns it all off.
import * as THREE from 'three';
import { took } from './opus/parts.js';
import { ROOM, joinRooms } from './opus/rooms.js';

export const GLASS_REAL = {
  ON: typeof location === 'undefined' || new URLSearchParams(location.search).get('glassreal') !== '0',
  TILT_DEG: 0.45,          // per-pane tilt of the reflection normal, the spread (each of two axes, a uniform -1..1 times this)
  BOW_DEG: 0.9,            // per-pane bow: how far the normal turns at the pane's edge vs its middle (sign random per pane)
  ROUGH_VAR: 0.35,         // per-pane roughness, x (1 +- this)
  SPEC_VAR: 0.12,          // per-pane reflection strength (coating), x (1 +- this)
  ROOM_VAR: 0.4,           // per-pane room brightness, x (1 +- this)
  BLINDS_SHARE: 0.15,      // share of panes with blinds part down
  BLINDS_COLOR: [0.12, 0.12, 0.115], // blinds, linear albedo (neutral: a tinted glass colour must not tint them pink or green)
  BLINDS_DOWN: [0.15, 0.85],        // how far down the blinds come, share of the pane height (uniform in this range)
  // fades by the pane's size on screen (its smaller side, in pixels): [gone below, full above]
  VAR_PX: [3, 7],          // tilt, coating, room
  BOW_PX: [10, 24],        // the bow varies inside a pane, so it goes first
  rooms: () => ROOM.on(),  // after sunset the panes of one window share one room (opus/rooms.js); by day: false
  MAX_PANE_M: 12,          // islands bigger than this (a whole glazed wall in one piece) get no per-pane look
};

// the pane look of a pane middle: one seed in [0, 1) from its position (rounded to 5 cm, so tiny export differences cannot move it)
function seedOf(x, y, z) {
  let h = 2166136261 >>> 0;
  for (const v of [Math.round(x * 20), Math.round(y * 20), Math.round(z * 20)]) { h ^= v & 0xffff; h = Math.imul(h, 16777619); h ^= v >>> 16; h = Math.imul(h, 16777619); }
  h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15;
  return (h >>> 8) / 16777216;
}

// per-vertex pane attributes: v2pane = (offset from the pane's middle, object units; seed), v2paneS = (half width m, half height m)
// mat: the mesh's matrix relative to its tile (quantized positions are scaled by it), so sizes and seeds are in metres
const KEEP = {}, tmp = (k, T, n) => { let a = KEEP[k]; if (!a || a.length < n) a = KEEP[k] = new T(Math.ceil(n * 1.3)); return a; };   // (lists for one call only are kept for the next one: new memory costs more than the sums)
export function paneIds(geo, mat) {
  if (geo.attributes.v2pane) return 0;
  const night = ROOM.on(), made = took(geo, 'pane', mat.elements); if (made && (!night || made.rooms)) { geo.setAttribute('v2pane', new THREE.BufferAttribute(made.a, 4)); geo.setAttribute('v2paneS', new THREE.BufferAttribute(made.s, 2)); return made.panes; }   // (opus/parts.js: made in a worker)
  const pos = geo.attributes.position, n = pos.count, idx = geo.index ? geo.index.array : null;
  const par = tmp('par', Int32Array, n); for (let i = 0; i < n; i++) par[i] = i;
  const find = (a) => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
  const tri = idx ? idx.length : n;
  for (let i = 0; i < tri; i += 3) {
    const a = find(idx ? idx[i] : i), b = find(idx ? idx[i + 1] : i + 1), c = find(idx ? idx[i + 2] : i + 2);
    par[b] = a; par[c] = a;
  }
  // (opus, 23 Dec: plain lists of numbers in place of 100,000 small objects; the same sums in the same order. 89 ms -> 12)
  const v = new THREE.Vector3(), m = mat.elements, inv = new THREE.Matrix4().copy(mat).invert(), e = inv.elements;
  const lo = tmp('lo', Float64Array, n * 3), hi = tmp('hi', Float64Array, n * 3), had = tmp('had', Uint8Array, n).fill(0, 0, n), root = tmp('root', Int32Array, n), world = tmp('world', Float32Array, n * 3);
  const il = pos.isInterleavedBufferAttribute, S = il ? pos.data.array : pos.array, sw = il ? pos.data.stride : pos.itemSize, so = il ? pos.offset : 0, sk = pos.normalized && S instanceof Int16Array ? 32767 : 0;   // (= v.fromBufferAttribute)
  for (let i = 0; i < n; i++) {
    let x, y, z; if (sk) { const f = so + i * sw; x = Math.max(S[f] / sk, -1); y = Math.max(S[f + 1] / sk, -1); z = Math.max(S[f + 2] / sk, -1); } else { v.fromBufferAttribute(pos, i); x = v.x; y = v.y; z = v.z; }
    const w = 1 / (m[3] * x + m[7] * y + m[11] * z + m[15]);
    const X = (m[0] * x + m[4] * y + m[8] * z + m[12]) * w, Y = (m[1] * x + m[5] * y + m[9] * z + m[13]) * w, Z = (m[2] * x + m[6] * y + m[10] * z + m[14]) * w;
    world[i * 3] = X; world[i * 3 + 1] = Y; world[i * 3 + 2] = Z;
    const r = root[i] = find(i), q = r * 3;
    if (!had[r]) { had[r] = 1; lo[q] = hi[q] = X; lo[q + 1] = hi[q + 1] = Y; lo[q + 2] = hi[q + 2] = Z; }
    else { if (X < lo[q]) lo[q] = X; if (Y < lo[q + 1]) lo[q + 1] = Y; if (Z < lo[q + 2]) lo[q + 2] = Z; if (X > hi[q]) hi[q] = X; if (Y > hi[q + 1]) hi[q + 1] = Y; if (Z > hi[q + 2]) hi[q + 2] = Z; }
  }
  const a = new Float32Array(n * 4), s = new Float32Array(n * 2), mid = tmp('mid', Float64Array, n * 3), hw = tmp('hw', Float64Array, n), hh = tmp('hh', Float64Array, n), seed = tmp('seed', Float64Array, n); let panes = 0;
  for (let r = 0; r < n; r++) { if (!had[r]) continue; panes++; const q = r * 3, sx = hi[q] - lo[q], sy = hi[q + 1] - lo[q + 1], sz = hi[q + 2] - lo[q + 2], horiz = Math.hypot(sx, sz);
    mid[q] = (lo[q] + hi[q]) * 0.5; mid[q + 1] = (lo[q + 1] + hi[q + 1]) * 0.5; mid[q + 2] = (lo[q + 2] + hi[q + 2]) * 0.5; hw[r] = horiz / 2; hh[r] = sy / 2;
    seed[r] = Math.max(horiz, sy) > GLASS_REAL.MAX_PANE_M ? -1 : seedOf(mid[q], mid[q + 1], mid[q + 2]); }
  if (night) joinRooms({ n, world, root, had, lo, hi, seed, ix: idx, tri });
  for (let i = 0; i < n; i++) {
    // the offset from the pane's middle, back in the mesh's own units (the shader turns it to metres with modelViewMatrix);
    // exact inverse of the linear part (transformDirection normalises, so use the 3x3 directly)
    const r = root[i], q = r * 3, x = world[i * 3] - mid[q], y = world[i * 3 + 1] - mid[q + 1], z = world[i * 3 + 2] - mid[q + 2];
    a[i * 4] = e[0] * x + e[4] * y + e[8] * z; a[i * 4 + 1] = e[1] * x + e[5] * y + e[9] * z; a[i * 4 + 2] = e[2] * x + e[6] * y + e[10] * z; a[i * 4 + 3] = seed[r];
    s[i * 2] = Math.max(hw[r], 0.05); s[i * 2 + 1] = Math.max(hh[r], 0.05);
  }
  geo.setAttribute('v2pane', new THREE.BufferAttribute(a, 4));
  geo.setAttribute('v2paneS', new THREE.BufferAttribute(s, 2));
  return panes;
}

const f = (x) => Number(x).toFixed(5);
// strength of the whole per-pane look, at run time (1 = on; 0 = the glass as before, for A/B in one page load)
// Each triangle belongs to one connected pane. Interpolating its seed can
// move it by an ulp, enough to flicker after the shader's sine hash.
// Keep that value and the shared half-size flat. Only the position varies.
const GLASS_K = { value: 1 };
export function setGlassReal(k) { GLASS_K.value = k; }
// measuring only (v2-glass-shimmer.mjs): a supersampled TRUTH frame multiplies the pixel footprint by its supersampling factor, so
// the fades decide exactly as in the native frame and the truth is the same picture, sampled finely
const GLASS_FP = { value: 1 };
export function setGlassFootprintScale(s) { GLASS_FP.value = s; }
const K = GLASS_REAL;
const DEG = Math.PI / 180;

// patch a glass material (MeshStandardMaterial or MeshPhysicalMaterial; chains any onBeforeCompile already on it)
export function realGlass(material) {
  if (!K.ON || !material || material.userData.v2GlassReal) return;
  material.userData.v2GlassReal = true;
  const prev = material.onBeforeCompile;
  material.onBeforeCompile = (sh, r) => {
    if (prev) prev(sh, r);
    sh.uniforms.v2GlassK = GLASS_K; sh.uniforms.v2GlassFp = GLASS_FP;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 v2pane;\nattribute vec2 v2paneS;\nvarying vec3 vPaneOff;\nflat varying vec3 vPaneSeed;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPaneOff = (modelViewMatrix * vec4(v2pane.xyz, 0.0)).xyz;\nvPaneSeed = vec3(v2pane.w, v2paneS);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vPaneOff;
flat varying vec3 vPaneSeed;
uniform float v2GlassK;
uniform float v2GlassFp;
float v2SpecVar = 1.0;
// four numbers in [0, 1) from the pane's seed (per pane, constant: nothing here changes from frame to frame)
vec4 v2paneRand(float s) { return fract(sin(vec4(s * 91.317 + 0.13, s * 47.731 + 1.37, s * 13.137 + 2.71, s * 71.917 + 4.13)) * 43758.5453); }
vec4 v2paneRand2(float s) { return fract(sin(vec4(s * 29.771 + 5.31, s * 63.113 + 6.47, s * 37.519 + 7.93, s * 83.371 + 8.17)) * 24634.6345); }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  if (vPaneSeed.x >= 0.0) {
    vec4 pr = v2paneRand(vPaneSeed.x), pr2 = v2paneRand2(vPaneSeed.x);
    // the pane's size on screen: its smaller side over the pixel's footprint (metres per pixel)
    float v2fp = max(length(dFdx(vViewPosition)), length(dFdy(vViewPosition))) * v2GlassFp;
    float v2px = 2.0 * min(vPaneSeed.y, vPaneSeed.z) / max(v2fp, 1e-5);
    float vf = smoothstep(${f(K.VAR_PX[0])}, ${f(K.VAR_PX[1])}, v2px) * v2GlassK;
    float bf = smoothstep(${f(K.BOW_PX[0])}, ${f(K.BOW_PX[1])}, v2px) * v2GlassK;
    // the pane's plane: across (level) and up, in view space
    vec3 v2up = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
    vec3 t1 = cross(v2up, normal); float t1l = length(t1);
    if (t1l > 0.2) {
      t1 /= t1l; vec3 t2 = cross(normal, t1);
      float u = clamp(dot(vPaneOff, t1) / vPaneSeed.y, -1.0, 1.0), w = clamp(dot(vPaneOff, t2) / vPaneSeed.z, -1.0, 1.0);
      float bowSign = pr.z < 0.5 ? -1.0 : 1.0;
      vec2 tilt = (pr.xy * 2.0 - 1.0) * ${f(K.TILT_DEG * DEG)} * vf + vec2(u, w) * bowSign * ${f(K.BOW_DEG * DEG)} * (0.5 + pr.w) * bf;
      normal = normalize(normal + t1 * tilt.x + t2 * tilt.y);
      // the room behind: darker or lighter per pane; some panes with blinds part down (a band from the top)
      float room = 1.0 + (pr2.x * 2.0 - 1.0) * ${f(K.ROOM_VAR)};
      float down = mix(${f(K.BLINDS_DOWN[0])}, ${f(K.BLINDS_DOWN[1])}, pr2.y);
      float blinds = (pr2.z < ${f(K.BLINDS_SHARE)} && w > 1.0 - 2.0 * down) ? bf : 0.0;   // an edge inside the pane: it goes with the bow
      vec3 roomC = mix(diffuseColor.rgb * room, vec3(${f(K.BLINDS_COLOR[0])}, ${f(K.BLINDS_COLOR[1])}, ${f(K.BLINDS_COLOR[2])}), blinds);
      // far away: the expected room (blinds share x their colour + the rest x the plain room), so the wall's average stays put
      diffuseColor.rgb = mix(diffuseColor.rgb, roomC, vf);
      roughnessFactor = clamp(roughnessFactor * (1.0 + (pr2.w * 2.0 - 1.0) * ${f(K.ROUGH_VAR)} * vf), 0.0, 1.0);
      v2SpecVar = 1.0 + (fract(pr.x * 7.31 + pr.y * 3.17) * 2.0 - 1.0) * ${f(K.SPEC_VAR)} * vf;
    }
  }`)
      .replace('#include <aomap_fragment>', `reflectedLight.indirectSpecular *= v2SpecVar;\n#include <aomap_fragment>`);
  };
  const key = material.customProgramCacheKey ? material.customProgramCacheKey.bind(material) : () => '';
  material.customProgramCacheKey = () => key() + '|v2-glass-real';
  material.needsUpdate = true;
}

export const glassState = { meshes: 0, panes: 0, ms: 0 };
const isGlassName = (s) => /glass/i.test(s || '');

// every glass mesh of a loaded tile (tiles: the mesh named "glass"; single models: materials named glass_*)
export function glassPrepare(obj) {
  if (!K.ON) return;
  const t0 = performance.now();
  obj.updateMatrixWorld(true);
  const rootInv = new THREE.Matrix4().copy(obj.matrixWorld).invert();
  obj.traverse((o) => {
    if (!o.isMesh) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    if (!isGlassName(o.name) && !mats.some((m) => isGlassName(m && m.name))) return;
    if (mats.length > 1 || o.geometry.groups.length > 1) return;   // a glass material shared in one mesh with others: not touched
    const mat = new THREE.Matrix4().multiplyMatrices(rootInv, o.matrixWorld);
    glassState.panes += paneIds(o.geometry, mat);
    glassState.meshes++;
    realGlass(mats[0]);
  });
  glassState.ms += performance.now() - t0;
}
