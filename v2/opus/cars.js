// Parked cars for the whole city, moving traffic on the big roads, boats on the lake (Claude Opus 5.6). Only with ?opus=1.
// Where they stand: opus/cars.bin.gz, made by lanes/cars/build/place.py from the City's 2025 photograph, the paving survey and the
// road lines (see the notes there). About 6 bytes a car. Nothing here is random at run time: the same car stands in the same stall.
//
// Five copies of every car, so a full lot costs little:
//   near   (to ~62 m, at most 26)  the library's street model (10,400 triangles), the same one the old kerb cars use
//   good   (to ~130 m, at most 90) the same car with 1,600 triangles, only in view (cars-mid.js; ?carmidgood=0: without it, as before 29 Dec)
//   mid    (to ~210 m in view, to 150 m all round)  480 triangles (cars-mid.js); without that file the library's distant model (310), to 150 m all round
//   far    (to ~700 m)             a 34-triangle car made here from the same outline: glass band, sills, bed of a pickup
//   tiny   (to ~2.6 km)            10 triangles, sinks to nothing over the last fifth
// They share one paint material and one colour per car, so a change of copy keeps the shape and the colour.
import * as THREE from 'three';
import { OPUS } from './grade.js';
import { readFleet, bodyMaterial, packed, middleCars } from '../vehicles.js';
import { readLanes, makeTraffic, mine } from './cars-traffic.js';
import { makeSignals, SIGNALS } from './signals.js';
import { busShape, BUS } from './cars-bus.js';
import { TRAIN } from './train-way.js';
import { boatMesh } from './cars-boats.js';
import { cartShape, cartCell } from './cars-carts.js';
import { dropBoxes } from './cars-old.js';
import { pavementSky } from '../open-sky.js';

const q = new URLSearchParams(location.search), num = (k, d) => (q.has(k) ? +q.get(k) : d);
export const CARS = {
  ON: OPUS && q.get('opuscars') !== '0',
  NEAR_M: num('carnear', 62), NEAR_MAX: 26, VIEW: q.get('carview') !== '0',      // the good model only for cars in view (the others: mid). ?carview=0&carnear=42: as before Dec 28
  GOOD: q.get('carmidgood') !== '0', GOOD_M: num('cargood', 130), GOOD_MAX: num('cargoodmax', 90), GOOD_LIVE: 60,      // LIVE: the most of the driving ones. With the good copies the mid ones reach to LOW_M in view, and as before to MID_M all round: a quick turn shows the pictures of the sides
  MID_M: num('carmid', 150), LOW_M: num('carlow', 210), FAR_M: num('carfar', 700), TINY_M: num('cartiny', 2600),
  CELL: 128, TURN: 5, STEP_M: 2.5,           // a new list when the view moved 2.5 m (more when high up) or turned 5 degrees
  SHADOW_M: 420, SHADOW_STEP: 24,
  MOVE: q.get('opustraffic') !== '0', LIVE_M: 190, LIVE_Y: 130,        // with the lens at rest the cars go on driving only this near; further off the clean still wins
  PAINT: num('carpaint', .30),               // x the paint's measured albedo: car paint in the sun reads as a mirror of a darker sky side
};
// measured paint, sRGB. The bake writes the index (0-15).
export const INK = ['f2f2ee', 'e6e4dc', 'c4c7c9', 'a9adb0', '7d8287', '5d6266', '3d4043', '1c1d20', '121316', '2a3546', '445463', '641f21', '7d3029', '3b4a41', '8d8168', '5f4636'];

// how many of a hundred are painted so (the bake uses the same list)
const SHARE = [17, 8, 11, 8, 10, 9, 9, 11, 5, 3.5, 3.5, 2, 3, 1, 1.5, 1], KIND = [.27, .61, .72, .89, 1];
// a driving car's number (0-1) gives its model, its paint, and how that paint reads in the sun (white, cream and pale silver are one)
const modelOf = (h) => (h < KIND[0] ? 0 : h < KIND[1] ? 1 : h < KIND[2] ? 2 : h < KIND[3] ? 3 : 4), inkOf = (h) => { let s = (h * 7919 % 1) * 103.5, k = 0; while (k < 15 && s > SHARE[k]) s -= SHARE[k++]; return k; };
const READS = [0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 7, 7], looksOf = (h) => [READS[inkOf(h)], modelOf(h)];
const MIX = q.get('carmix') !== '0';      // the list is made so that cars beside each other differ in paint and model (lanes/cars/build/mixcars.mjs, Dec 23). ?carmix=0: both by chance alone, by the same shares as before (another draw than the old list, which is in opus-proof/backup-small/faults1-street)
const HALF = [[4.68, 1.79], [4.47, 1.826], [4.118, 1.752], [5.15, 1.937], [4.836, 1.859], BUS];
// the far copy's outline, metres along the car (+x = front): [rear, tail top, rear glass foot, roof rear, roof front, windscreen foot, bonnet front, front], heights
const SHAPE = [
  { x: [-2.34, -1.66, -.98, .42, 1.18, 2.34], belt: .90, hood: .86, tail: .88, roof: 1.405 },
  { x: [-2.235, -2.10, -1.62, .52, 1.20, 2.235], belt: .98, hood: .96, tail: .99, roof: 1.645 },
  { x: [-2.06, -1.98, -1.42, .40, 1.06, 2.06], belt: .90, hood: .88, tail: .92, roof: 1.485 },
  { x: [-2.575, -1.20, -1.00, .62, 1.30, 2.575], belt: 1.14, hood: 1.10, tail: 1.18, roof: 1.845, bed: true },
  { x: [-2.418, -2.34, -1.98, .80, 1.52, 2.418], belt: .98, hood: .96, tail: 1.0, roof: 1.77 },
];
const DARK = [.013, .017, .022], TYRE = [.012, .012, .013], SILL = [.030, .031, .033], WORK = [.035, .037, .042];

const PANE = [.016, .037, .057];      // the glass of the middle copies, with their mark of .75 (191 of 255): as glossy as theirs, so it does not turn pale grey in the sun where they end
function farShape(m, tiny, glossy) {
  const s = SHAPE[m], w = HALF[m][1] / 2, P = [], C = [], B = [], N = [];
  // a flat face, corners counter-clockwise from outside; ink null = the car's paint
  const face = (pts, ink, k = 1) => {
    const [a, b, c] = pts, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1;
    const put = (p) => { P.push(...p); N.push(n[0] / l, n[1] / l, n[2] / l); const pane = glossy && ink === DARK; C.push(...(pane ? PANE : ink || [k, k, k])); B.push(pane ? 191 : ink ? 0 : glossy ? 255 : 1); };
    for (let i = 1; i + 1 < pts.length; i++) { put(pts[0]); put(pts[i]); put(pts[i + 1]); }
  };
  const [x0, x1, x2, x3, x4, x5] = s.x, r = w * .84, belt = s.belt, bottom = .20;
  if (tiny) {   // a body with a dark-sided cab on it: the band of glass is what makes a dot read as a car
    const y = belt * .94;
    face([[x0, y, w], [x5, y, w], [x5, y, -w], [x0, y, -w]], null);
    face([[x0, 0, w], [x5, 0, w], [x5, y, w], [x0, y, w]], null, .8); face([[x5, 0, -w], [x0, 0, -w], [x0, y, -w], [x5, y, -w]], null, .8);
    face([[x1, y, w * .97], [x4, y, w * .97], [x3, s.roof, r], [x2, s.roof, r]], DARK); face([[x4, y, -w * .97], [x1, y, -w * .97], [x2, s.roof, -r], [x3, s.roof, -r]], DARK);
    face([[x2, s.roof, r], [x3, s.roof, r], [x3, s.roof, -r], [x2, s.roof, -r]], null);
    face([[x4, y, w * .97], [x4, y, -w * .97], [x3, s.roof, -r], [x3, s.roof, r]], DARK); face([[x1, y, -w * .97], [x1, y, w * .97], [x2, s.roof, r], [x2, s.roof, -r]], DARK);
  } else {
    const f = x5, e = x0, hf = s.hood * .93;
    // tops: bonnet, tail or bed
    face([[x4, belt, w * .96], [f - .12, hf, w * .92], [f - .12, hf, -w * .92], [x4, belt, -w * .96]], null, 1.02);
    if (s.bed) { face([[e + .1, .72, w * .86], [x1, .72, w * .86], [x1, .72, -w * .86], [e + .1, .72, -w * .86]], WORK);
      for (const d of [1, -1]) { const a = [e, s.tail, d * w * .97], b = [x1, s.tail, d * w * .97], c = [x1, s.tail, d * w * .84], g = [e, s.tail, d * w * .84]; face(d > 0 ? [a, b, c, g] : [b, a, g, c], null);
        const i = [e, s.tail, d * w * .84], j = [x1, s.tail, d * w * .84], k = [x1, .72, d * w * .84], l = [e, .72, d * w * .84]; face(d > 0 ? [j, i, l, k] : [i, j, k, l], WORK); }
    } else if (x1 - e > .3) face([[e, s.tail * .98, w * .92], [x1, belt, w * .96], [x1, belt, -w * .96], [e, s.tail * .98, -w * .92]], null);
    // sides: paint above, a dark sill below with the wheels in it
    for (const d of [1, -1]) {
      const z = d * w, side = (a, b, c, g, ink, k) => face(d > 0 ? [a, b, c, g] : [b, a, g, c], ink, k);
      const panel = [[e, .36, z], [f, .36, z], [f, hf, z * .96], [x4, belt, z * .96], [x1, belt, z * .96], [e, s.tail, z * .96]]; face(d > 0 ? panel : panel.reverse(), null, .93);
      side([e + .1, .10, z * .97], [f - .1, .10, z * .97], [f, .36, z], [e, .36, z], SILL);
      for (const [a] of [[x0 + HALF[m][0] * .215], [x5 - HALF[m][0] * .215]]) side([a - .33, .0, z * 1.005], [a + .33, .0, z * 1.005], [a + .30, .62, z * 1.005], [a - .30, .62, z * 1.005], TYRE);
      side([x1 + .06, belt, z * .955], [x4 - .06, belt, z * .955], [x3, s.roof - .05, d * r], [x2, s.roof - .05, d * r], DARK);
    }
    // ends
    face([[f, .30, w * .98], [f, .30, -w * .98], [f - .12, hf, -w * .92], [f - .12, hf, w * .92]], null, .9);
    face([[e, .30, -w * .98], [e, .30, w * .98], [e, s.tail, w * .94], [e, s.tail, -w * .94]], null, .88);
    // cab: windscreen, rear glass, roof
    face([[x4, belt, w * .93], [x4, belt, -w * .93], [x3, s.roof, -r], [x3, s.roof, r]], DARK);
    face([[x1, belt, -w * .93], [x1, belt, w * .93], [x2, s.roof, r], [x2, s.roof, -r]], DARK);
    face([[x2, s.roof, r], [x3, s.roof, r], [x3, s.roof, -r], [x2, s.roof, -r]], null, 1.02);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('bodyPanel', new THREE.Uint8BufferAttribute(B, 1, !!glossy));
  return g;
}

// ── one car per instance: place = x, z, height, angle; ink = colour and a chance number ──
const HEAD = `attribute vec4 carAt; attribute vec4 carInk; uniform vec4 carFade;
vec3 carTurn(vec3 v, float a) { float c = cos(a), s = sin(a); return vec3(v.x * c - v.z * s, v.y, v.x * s + v.z * c); }
`;
const NORMAL = `#include <beginnormal_vertex>
 objectNormal = carTurn(objectNormal, carAt.w);`;
const KINDS = q.get('carkinds') !== '0';      // each car has its own length and height, and 6 of 10 carry no roof rails (in the near model their upper corners lie 8 m too high and their lower ones 16 m, as a mark: the program takes that off and lays them flat below the roof). ?carkinds=0: one size number, rails on all
const PLACE = `
 { ${KINDS ? 'vec3 own = fract(carInk.a * vec3(17., 61., 113.)); vec2 size = vec2(.97 + .07 * own.x, .96 + .09 * own.y); if (transformed.y > 4.) { float k = floor(transformed.y / 8.); transformed.y -= 8. * k + (own.z < .6 ? .30 - .12 * k : 0.); }' : 'vec2 size = vec2(.965 + .07 * carInk.a);'} vec3 at = vec3(carAt.x, carAt.z, carAt.y);
   float far = length((modelMatrix * vec4(at, 1.)).xyz - cameraPosition), keep = 1. - smoothstep(carFade.x, carFade.y, far);
   transformed = carTurn(transformed * vec3(size.x, size.y * keep, 1.), carAt.w) + at; }`;
function carry(mat, key) {
  const before = mat.onBeforeCompile;
  mat.onBeforeCompile = (s, r) => {
    before?.call(mat, s, r);
    s.uniforms.carFade = mat.userData.carFade;
    s.vertexShader = HEAD + s.vertexShader.replace('attribute vec3 pigment;', '').replace(/\bpigment\b/g, 'carInk.rgb')
      .replace('#include <beginnormal_vertex>', NORMAL).replace('#include <begin_vertex>', '#include <begin_vertex>' + PLACE);
  };
  mat.userData.carFade ||= { value: new THREE.Vector4(1e7, 2e7, 0, 0) };
  mat.customProgramCacheKey = () => 'opus cars ' + key + KINDS;
  return mat;
}

// a cell's places in the group's frame (which follows the camera in steps of 64 m, so 32-bit places stay exact 13 km out); kept until that frame moves
function inFrame(c, ox, oz) {
  if (c.ox === ox && c.oz === oz) return; const at = c.at, r = c.rel ||= new Float32Array(at), dx = c.x - ox, dz = c.z - oz; c.ox = ox; c.oz = oz;
  for (let i = 0; i < at.length; i += 4) { r[i] = at[i] + dx; r[i + 1] = at[i + 1] + dz; }
}

class Batch {   // one draw: a car shape and the list of cars that use it now
  constructor(root, geometry, material, name, room) {
    this.g = new THREE.InstancedBufferGeometry(); this.g.setIndex(geometry.index);
    for (const [k, a] of Object.entries(geometry.attributes)) this.g.setAttribute(k, a);
    for (const p of geometry.groups) this.g.addGroup(p.start, p.count, p.materialIndex);
    this.mesh = new THREE.Mesh(this.g, material); this.mesh.name = name; this.mesh.frustumCulled = false; this.mesh.raycast = () => {}; this.mesh.renderOrder = 1.1;
    this.mesh.receiveShadow = true; this.mesh.castShadow = false; this.mesh.visible = false; root.add(this.mesh); this.n = 0; this.room = 0; this.grow(room);
  }
  grow(n) {
    if (n <= this.room) return;
    const at = this.at, ink = this.ink, room = Math.max(n, Math.ceil(this.room * 1.5));
    this.at = new Float32Array(room * 4); this.ink = new Uint8Array(room * 4); this.ink32 = new Uint32Array(this.ink.buffer); if (at) { this.at.set(at); this.ink.set(ink); }
    this.g.dispose(); this.room = room;
    this.g.setAttribute('carAt', new THREE.InstancedBufferAttribute(this.at, 4).setUsage(THREE.DynamicDrawUsage));
    this.g.setAttribute('carInk', new THREE.InstancedBufferAttribute(this.ink, 4, true).setUsage(THREE.DynamicDrawUsage));
  }
  // cars a..b of a cell (its places are already in the group's frame: `inFrame`): two straight copies. Until 22 Dec every car was moved and copied
  // on its own, with a new small array each: 107 ms for one list, and a flight makes a new list in every picture.
  add(c, a, b, ink = c.ink32) { const n = b - a; if (n <= 0) return; this.grow(this.n + n); this.at.set(c.rel.subarray(a * 4, b * 4), this.n * 4); this.ink32.set(ink.subarray(a, b), this.n); this.n += n; }
  car(c, i) { if (this.n >= this.room) this.grow(this.n + 1); const out = this.at, t = this.n * 4, s = i * 4, r = c.rel; out[t] = r[s]; out[t + 1] = r[s + 1]; out[t + 2] = r[s + 2]; out[t + 3] = r[s + 3]; this.ink32[this.n++] = c.ink32[i]; }
  // one driving car, its place in the city's frame
  one(src, i, ox, oz) { if (this.n >= this.room) this.grow(this.n + 1); const out = this.at, t = this.n * 4, s = i * 4, at = src.at; out[t] = src.x + at[s] - ox; out[t + 1] = src.z + at[s + 1] - oz; out[t + 2] = at[s + 2]; out[t + 3] = at[s + 3]; const k = src.ink, o = t; this.ink[o] = k[s]; this.ink[o + 1] = k[s + 1]; this.ink[o + 2] = k[s + 2]; this.ink[o + 3] = k[s + 3]; this.n++; }
  put() {
    this.g.instanceCount = this.n; this.mesh.visible = this.n > 0; if (!this.n) return;
    for (const k of ['carAt', 'carInk']) { const a = this.g.attributes[k]; a.clearUpdateRanges(); a.addUpdateRange(0, this.n * 4); a.needsUpdate = true; }
  }
}

// what the headlights throw on the road: one soft patch a car from its bumper to 15 m ahead, added to the road (one draw, only after dark)
function beamMaterial() {
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, uniforms: { carFade: { value: new THREE.Vector4(240, 420, 0, 0) }, power: { value: 0 } },
    vertexShader: HEAD + `varying vec2 v; varying float k;
      void main() { v = vec2(uv.x, uv.y * 2. - 1.); vec3 at = vec3(carAt.x, carAt.z + .05, carAt.y); vec3 p = carTurn(vec3(carInk.x * 4. + uv.x * 15., 0., v.y * mix(1.5, 4.2, uv.x)), carAt.w) + at;
        k = 1. - smoothstep(carFade.x, carFade.y, length((modelMatrix * vec4(at, 1.)).xyz - cameraPosition)); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }`,
    fragmentShader: `uniform float power; varying vec2 v; varying float k;
      void main() { float w = mix(1.5, 4.2, v.x), z = v.y * w, s = .55 + 1.5 * v.x, a = exp(-pow((z - .62) / s, 2.)) + exp(-pow((z + .62) / s, 2.)); a *= smoothstep(0., .16, v.x) * pow(1. - v.x, 1.6) * (1. - v.y * v.y) * k;
        gl_FragColor = vec4(vec3(1., .90, .72) * (.16 * power * a), 1.); }` }); m.toneMapped = false; return m;
}

function contactMaterial() {
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { carFade: { value: new THREE.Vector4(CARS.FAR_M * .75, CARS.FAR_M, 0, 0) } },
    vertexShader: HEAD + `varying vec2 v; varying float k;
      void main() { v = uv * 2. - 1.; vec3 at = vec3(carAt.x, carAt.z + .034, carAt.y); vec3 p = carTurn(position * vec3(carInk.x * 8. * 1.24, 1., carInk.y * 8. * 1.56), carAt.w) + at;
        k = 1. - smoothstep(carFade.x, carFade.y, length((modelMatrix * vec4(at, 1.)).xyz - cameraPosition));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }`,
    fragmentShader: `varying vec2 v; varying float k;
      void main() { vec2 d = abs(v); float f = length(max(d - vec2(.569, .34), 0.)); gl_FragColor = vec4(.024, .019, .017, .52 * k * (1. - smoothstep(.04, .432, f))); }` });
  m.name = 'Car contact'; return m;
}

// ── the list of places ──
const dot = (v) => Math.max(1, Math.min(255, v * 255 + .5));      // a paint as one byte; never 0, or black loses a channel and turns blue
async function readPlaces(buf) {
  const { rest } = await import('./pace.js');
  const d = new DataView(buf), n = d.getUint32(4, true), linear = INK.map((h) => new THREE.Color('#' + h).multiplyScalar(CARS.PAINT)), cells = [];
  if (d.getUint32(0) !== 0x43415253) throw Error('cars header');
  let o = 8, cars = 0;
  for (let c = 0; c < n; c++) {
    { const w = rest(); if (w) await w; }
    const i = d.getInt16(o, true), j = d.getInt16(o + 2, true), m = d.getUint16(o + 4, true), kind = d.getUint16(o + 6, true), y = d.getFloat32(o + 8, true); o += 12;
    const X = new Uint16Array(buf.slice(o, o + 2 * m)), Z = new Uint16Array(buf.slice(o + 2 * m, o + 4 * m)), A = new Uint8Array(buf, o + 4 * m, m), K = new Uint8Array(buf, o + 5 * m, m); o += 6 * m;
    if (!MIX) for (let k = 0; k < m; k++) { const h = Math.imul(X[k] * 31 + Z[k], 2654435761) >>> 0, u = (h & 4095) / 4096; let s = (h >>> 12 & 4095) / 4096 * 103.5, e = 0; while (e < 15 && s > SHARE[e]) s -= SHARE[e++]; K[k] = KIND.findIndex((v) => u < v) << 4 | e; }
    // sorted by model, so a whole far cell is copied in five pieces
    const order = Array.from({ length: m }, (_, k) => k).sort((a, b) => (K[a] >> 4) - (K[b] >> 4)), from = new Uint16Array(6);
    const at = new Float32Array(m * 4), ink = new Uint8Array(m * 4), size = new Uint8Array(m * 4);
    order.forEach((k, t) => {
      const model = Math.min(4, K[k] >> 4), h = Math.imul(X[k] * 31 + Z[k], 2654435761) >>> 0, col = linear[K[k] & 15], u = .93 + .14 * ((h >>> 8 & 255) / 255);
      at.set([X[k] / 65536 * CARS.CELL, Z[k] / 65536 * CARS.CELL, y + .004, A[k] / 256 * Math.PI * 2], t * 4);
      ink.set([dot(col.r * u), dot(col.g * u), dot(col.b * u), h >>> 24], t * 4);
      size.set([HALF[model][0] / 8 * 255, HALF[model][1] / 8 * 255, 0, h >>> 24], t * 4);
      from[model + 1]++;
    });
    for (let k = 1; k < 6; k++) from[k] += from[k - 1];
    cells.push({ x: i * CARS.CELL, z: j * CARS.CELL, cx: (i + .5) * CARS.CELL, cz: (j + .5) * CARS.CELL, y, kind, n: m, at, ink32: new Uint32Array(ink.buffer), size32: new Uint32Array(size.buffer), from }); cars += m;
  }
  return { cells, cars };
}

const NET = q.get('carnet') !== '0';      // the street net with turns, painted stop lines, drivers and buses (cars-net.js); the recorded cars of flow.js then stay away. ?carnet=0: as before Dec 30
const TAIL_Y = [.75, .85, .77, .92, .85, .95];      // middle of the red lamp faces at the back of each model, m above the road (measured in vehicles.bin.gz)
// after dark: head and tail lamps of the driving cars, two points at each end, seen only from in front or from behind. `position` must be as long
// as the list: three draws no more points than it holds (until Dec 22 it held one, so the whole city had one lamp)
class Lamps {
  constructor(root, room = 4000) {
    this.g = new THREE.BufferGeometry(); this.at = new Float32Array(room * 4); this.side = new Float32Array(room); this.room = room; this.n = 0;
    this.g.setAttribute('lampAt', new THREE.BufferAttribute(this.at, 4).setUsage(THREE.DynamicDrawUsage)); this.g.setAttribute('position', this.g.attributes.lampAt); this.g.setAttribute('lampSide', new THREE.BufferAttribute(this.side, 1).setUsage(THREE.DynamicDrawUsage));
    this.m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { power: { value: 0 }, tall: { value: 800 } },
      vertexShader: `attribute vec4 lampAt; attribute float lampSide; uniform float tall; varying vec4 ink;
        void main() { vec4 w = modelMatrix * vec4(lampAt.xyz, 1.); vec3 d = cameraPosition - w.xyz; float l = length(d), f = dot(d / l, vec3(cos(lampAt.w), 0., sin(lampAt.w))) * sign(lampSide);
          gl_Position = projectionMatrix * viewMatrix * w; float px = (lampSide > 2.5 ? 1.3 : .62) * projectionMatrix[1][1] * tall * .5 / l; gl_PointSize = clamp(px, 2.2, 90.); vec4 q = projectionMatrix * viewMatrix * vec4(w.xyz + d / l * min(.5, l * .3), 1.); gl_Position.z = q.z / q.w * gl_Position.w;      // the lamp lies in front of the bodywork round it
          float see = smoothstep(-.02, .5, f), wide = min(1., px / 2.2); ink = lampSide > 2.5 ? vec4((lampSide > 4.5 ? vec3(1., .03, .015) : lampSide > 3.5 ? vec3(1., .36, .015) : vec3(.02, .82, .34)) * smoothstep(.0, .3, f) * mix(wide, 1., .35), 1.) : vec4((lampSide > 0. ? vec3(1., .88, .70) * (.5 + 2. * pow(max(f, 0.), 6.)) : vec3(1., .028, .012) * (lampSide < -1.5 ? 1.5 : .62)) * see * mix(wide, 1., .25), 0.); }`,
      fragmentShader: `uniform float power; varying vec4 ink; void main() { float r = length(gl_PointCoord - .5) * 2., g = (ink.w > .5 ? 1. - smoothstep(.2, .26, r) + (power - .9) * .6 * exp(-r * r * 5.) * (1. - r) : exp(-r * r * 34.) * 1.5 + exp(-r * r * 5.) * .42 * (1. - r)) * step(r, 1.); gl_FragColor = vec4(pow(min(ink.rgb * power * g, vec3(1.)), vec3(.62)), 1.); }` }); this.m.toneMapped = false;      // added to the finished picture: the picture's own curve lifts black, which showed as a square
    this.mesh = new THREE.Points(this.g, this.m); this.mesh.name = 'Driving lamps'; this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 6; this.mesh.raycast = () => {}; root.add(this.mesh);
  }
  car(x, y, z, a, m, v = 9) {      // v: a car that waits or crawls stands on its brake
    if (this.n + 4 > this.room) return; const c = Math.cos(a), s = Math.sin(a), l = HALF[m][0] / 2 + .04, w = HALF[m][1] * .36, h = m === 3 || m === 4 ? .86 : .68;
    for (const e of [1, -1]) for (const d of [1, -1]) { const k = this.n++; this.at[k * 4] = x + c * l * e - s * w * d; this.at[k * 4 + 1] = y + (e < 0 ? TAIL_Y[m] : h); this.at[k * 4 + 2] = z + s * l * e + c * w * d; this.at[k * 4 + 3] = a; this.side[k] = e < 0 && v < 1.5 ? -2 : e; }
  }
  put(power, tall) { this.m.uniforms.power.value = power; this.m.uniforms.tall.value = tall; this.mesh.visible = this.n > 0; this.g.setDrawRange(0, this.n); for (const k of ['lampAt', 'lampSide']) { const a = this.g.attributes[k]; a.clearUpdateRanges(); a.addUpdateRange(0, this.n * a.itemSize); a.needsUpdate = true; } }
}

export { Batch, farShape, contactMaterial, carry, inFrame, dot, HALF };      // (opus/lite-cars.js: the parked ones on a phone)
export function installCars({ scene, camera, redraw, sun, moment }) {
  if (!CARS.ON) return null;
  const root = new THREE.Group(); root.name = 'Cars (opus)'; scene.add(root); const drv = new THREE.Group(); drv.name = 'Driving cars (opus)'; scene.add(drv);      // the driving ones by themselves: opus/cars-over.js
  const NIGHT = (globalThis.__hours?.hour.night ?? 0) > .01;      // after sunset the sky is the only light: a car gets as much of it as the road below it (open-sky.js), or white cars shine
  const state = { ready: false, cars: 0, near: 0, mid: 0, far: 0, tiny: 0, lists: 0, ms: 0, on: true };
  const last = { p: new THREE.Vector3(1e9, 0, 0), d: new THREE.Vector3(), pr: 0 }, dir = new THREE.Vector3(), cone = new THREE.Vector3();
  let cells = [], near, good = null, mid, far, tiny, parked = [], queue = null, quota = null, contact, caster, carts = null, cartsAt = null, shadowAt = null, moving = null, drive = null, then = 0, lit = 0; const seen = { p: new THREE.Vector3(), q: new THREE.Quaternion() };
  const fetchPacked = async (name) => {
    const r = await fetch(new URL('./' + name, import.meta.url)); if (!r.ok) throw Error(name + ' ' + r.status);
    let b = new Uint8Array(await r.arrayBuffer());
    if (b[0] === 31 && b[1] === 139) b = new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
    return b.buffer;
  };
  const train = TRAIN && NET ? import('./train.js').catch((e) => { console.warn('Opus train', e.message); return null; }) : null;      // the Red Line and its crossings
  Promise.all([packed('vehicles.bin.gz'), packed('vehicles.json'), fetchPacked('cars.bin.gz'), CARS.MOVE ? fetchPacked(NET ? 'cars-net.bin.gz' : 'cars-lanes.bin.gz').catch((e) => { if (!NET) throw e; console.warn('Opus traffic', e.message); return fetchPacked('cars-lanes.bin.gz'); }).catch((e) => { console.warn('Opus traffic', e.message); return null; }) : null]).then(async ([raw, meta, places, roads]) => {
    const geo = readFleet(THREE, raw, meta), paint = carry(bodyMaterial(THREE), 'paint');
    const more = CARS.GOOD ? await middleCars() : null;      // (asked for together with the 3.4 MB of places; if it is not here soon after them, this visit goes without)
    if (KINDS) for (const m of [1, 4]) for (const g of more ? [geo[2 * m + 1], more.good[m]] : [geo[2 * m + 1]]) { const p = g.attributes.position; const x = g.index.array; for (let i = 0; i < p.count; i++) if (p.getY(i) > SHAPE[m].roof + .02) p.setY(i, p.getY(i) + 8);
      for (let i = 0; i < x.length; i += 3) for (let k = 0; k < 3; k++) if (p.getY(x[i + k]) > 4 && p.getY(x[i + k]) < 12) for (let j = 0; j < 3; j++) if (p.getY(x[i + j]) < 4) p.setY(x[i + j], p.getY(x[i + j]) + 16); }
    const farPaint = carry(bodyMaterial(THREE), 'paint'); farPaint.side = THREE.FrontSide; farPaint.userData.carFade.value.set(CARS.TINY_M * .8, CARS.TINY_M, 0, 0);
    const glass = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, metalness: .198, roughness: .09, transparent: true, depthWrite: false, opacity: .688, forceSinglePass: true });
    glass.name = 'Car glass'; carry(glass, 'glass'); if (NIGHT) for (const m of [paint, farPaint]) { pavementSky(m); const f = m.onBeforeCompile, key = m.customProgramCacheKey.bind(m); m.onBeforeCompile = (s, r) => { f.call(m, s, r); s.fragmentShader = s.fragmentShader.replace('bandK*exposureMap.r,', 'bandK*exposureMap.r*(1.-smoothstep(4.,4.6,streetAt.y)),').replace('reflectedLight.directSpecular*=shine; }', 'reflectedLight.directSpecular*=shine; reflectedLight.directDiffuse+=diffuseColor.rgb*vec3(.94,.97,1.)*(v2GlowK.x*1.6)*smoothstep(4.,4.6,streetAt.y)*(.5+.5*dot(normal,viewMatrix[1].xyz)); }'); }; m.customProgramCacheKey = () => key() + '|roof'; }      // (the shade map knows only the ground: a car up on a garage stood in the dark below that garage)
    const shade = carry(new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }), 'depth');
    const each = (f) => Array.from({ length: 5 }, (_, m) => f(m)), names = meta.models.filter((x) => !x.detail).map((x) => x.name);
    near = each((m) => new Batch(root, geo[2 * m + 1], [paint, glass], names[m] + ' near', CARS.NEAR_MAX));
    if (more) { good = each((m) => new Batch(root, more.good[m], paint, names[m] + ' good', CARS.GOOD_MAX)); queue = new more.Queue(); quota = { n: 0, reach: CARS.GOOD_M, count: new Uint16Array(32) }; }
    const box = (m) => (more ? more.mid[m] : geo[2 * m]); mid = each((m) => new Batch(root, box(m), paint, names[m] + ' mid', 200));
    far = each((m) => new Batch(root, farShape(m, false, !!more), farPaint, names[m] + ' far', 1500));
    tiny = each((m) => new Batch(root, farShape(m, true, !!more), farPaint, names[m] + ' tiny', 4000));
    parked = good ? [near, good, mid, far, tiny] : [near, mid, far, tiny];
    const plane = new THREE.PlaneGeometry(1, 1); plane.rotateX(-Math.PI / 2); plane.deleteAttribute('normal');
    contact = new Batch(root, plane, contactMaterial(), 'Car contact', 4000); contact.mesh.renderOrder = 1.05; contact.mesh.receiveShadow = false;
    // the sun's shadow comes from the closed tiny copies, one list round the camera that changes only every SHADOW_STEP metres (the shadow map
    // is kept between frames; a list that followed the view would redraw it all the time). In the picture itself this list draws nothing.
    caster = each((m) => { const b = new Batch(root, farShape(m, true), farPaint, names[m] + ' shade', 500); b.mesh.castShadow = true; b.mesh.receiveShadow = false; b.mesh.customDepthMaterial = shade;
      b.mesh.onBeforeRender = () => { b.g.instanceCount = 0; }; b.mesh.onAfterRender = () => { b.g.instanceCount = b.n; }; return b; });
    if (q.get('opuscarts') !== '0') { cartsAt = cartCell(CARS.PAINT); state.carts = cartsAt.n; carts = new Batch(root, cartShape(), farPaint, 'Campus carts', cartsAt.n); carts.mesh.castShadow = true; carts.mesh.customDepthMaterial = shade; }      // on Speedway, where no car goes
    try { if (roads) roads = await readLanes(roads, (await import('./pace.js')).rest); } catch (e) { console.warn('Opus traffic', e.message); roads = null; }
    if (roads) {   // cars that drive: the same shapes and paint in lists of their own, filled anew whenever they move
      drive = makeTraffic({ scene, camera, lanes: roads, REACH: Math.min(1700, CARS.TINY_M), paints: MIX ? looksOf : null }); state.traffic = drive.state;
      const set = (name, f, room) => each((m) => new Batch(drv, f(m), name === 'near' ? [paint, glass] : name === 'mid' || name === 'good' ? paint : farPaint, names[m] + ' driving ' + name, room));
      moving = { near: set('near', (m) => geo[2 * m + 1], CARS.NEAR_MAX), mid: set('mid', box, 60), far: set('far', (m) => farShape(m, false, !!more), 200), tiny: set('tiny', (m) => farShape(m, true, !!more), 400), contact: new Batch(drv, plane, contact.mesh.material, 'Driving contact', 400) };
      if (NET) moving.bus = new Batch(drv, busShape(), farPaint, 'Driving buses', 40);
      if (good) moving.good = set('good', (m) => more.good[m], CARS.GOOD_LIVE); moving.all = good ? [moving.near, moving.good, moving.mid, moving.far, moving.tiny] : [moving.near, moving.mid, moving.far, moving.tiny];
      moving.lamps = new Lamps(drv, 16000); if (SIGNALS && drive.net) { const l = new Lamps(drv, 1500); l.mesh.name = 'Traffic lights'; moving.signals = makeSignals({ camera, lanes: roads, net: drive.net, lamps: l }); state.signals = moving.signals?.state; } if (NIGHT) { moving.beam = new Batch(drv, plane, beamMaterial(), 'Driving light', 200); moving.beam.mesh.renderOrder = 1.15; moving.beam.mesh.receiveShadow = false; } moving.contact.mesh.renderOrder = 1.05; moving.contact.mesh.receiveShadow = false; moving.ink = INK.map((h) => { const c = new THREE.Color('#' + h).multiplyScalar(CARS.PAINT); return [dot(c.r), dot(c.g), dot(c.b)]; });
      if (train && drive.net) moving.train = await train.then((m) => m?.makeTrain({ root: drv, Batch, Lamps, paint: farPaint, camera, lanes: roads, night: NIGHT })).catch((e) => { console.warn('Opus train', e.message); return null; }); state.train = moving.train?.state;
    }
    ({ cells, cars: state.cars } = await readPlaces(places)); state.ready = true; redraw();
  }).catch((e) => { state.failed = true; console.warn('Opus cars', e.message); });

  let boats = null;      // on Lady Bird Lake; drawn when the lens is within 1.6 km of one end or the other of it
  if (q.get('opusboats') !== '0') fetch(new URL('./cars-boats.json', import.meta.url)).then((r) => { if (!r.ok) throw Error('boats ' + r.status); return r.json(); }).then((l) => { boats = boatMesh(l); state.boats = l.length; scene.add(boats); redraw(); }).catch((e) => console.warn('Opus boats', e.message));
  // is a car (from the lens, e = distance squared) less than `room` metres outside the cone round `dir`. One that is not gets the mid copy and not none: opus/flow.js draws pictures of the sides too
  const inView = (x, y, z, e, cs, sn, room) => { if (!CARS.VIEW) return true; const along = x * dir.x + y * dir.y + z * dir.z; return Math.sqrt(Math.max(0, e - along * along)) * cs - along * sn < room; };
  function lists(force) {
    const t0 = performance.now(), p = camera.position; camera.getWorldDirection(dir);
    const step = Math.max(CARS.STEP_M, p.y * .06), wide = Math.atan(Math.tan(camera.fov * Math.PI / 360) * Math.hypot(1, camera.aspect)) + CARS.TURN * 1.6 * Math.PI / 180;
    if (!force && last.p.distanceTo(p) < step && last.d.dot(dir) > Math.cos(CARS.TURN * Math.PI / 180) && last.pr === wide) return false;
    last.p.copy(p); last.d.copy(dir); last.pr = wide;
    const ox = Math.round(p.x / 64) * 64, oz = Math.round(p.z / 64) * 64, half = CARS.CELL * .7072, cs = Math.cos(Math.min(1.55, wide)), sn = Math.sin(Math.min(1.55, wide)), close = [], reach = (CARS.TINY_M + half) ** 2;
    root.position.set(ox, 0, oz); root.updateMatrixWorld(true);
    for (const list of parked) for (const b of list) b.n = 0; contact.n = 0; state.near = state.mid = state.far = state.tiny = 0; const G2 = good ? CARS.GOOD_M ** 2 : 0, ends = good ? CARS.LOW_M : CARS.MID_M; if (good) queue.n = 0;
    for (const c of cells) {
      const dx = c.cx - p.x, dz = c.cz - p.z, dy = c.y - p.y, dd = dx * dx + dy * dy + dz * dz; if (dd > reach || c.n === 0) continue; const d = Math.sqrt(dd);
      if (d > half * 1.3) { const along = dx * dir.x + dy * dir.y + dz * dir.z, off = Math.sqrt(Math.max(0, d * d - along * along)); if (off * cs - along * sn > half + 14 + step) continue; }   // outside the view's cone, also when the lens has gone one step on
      const low = d - half, high = d + half; inFrame(c, ox, oz);
      if (low > CARS.FAR_M) { for (let m = 0; m < 5; m++) tiny[m].add(c, c.from[m], c.from[m + 1]); state.tiny += c.n; continue; }
      contact.add(c, 0, c.n, c.size32);
      if (low > ends && high < CARS.FAR_M) { for (let m = 0; m < 5; m++) far[m].add(c, c.from[m], c.from[m + 1]); state.far += c.n; continue; }
      const A = c.at, vx = c.x - p.x, vz = c.z - p.z, N2 = CARS.NEAR_M ** 2, M2 = ends ** 2, B2 = CARS.MID_M ** 2, F2 = CARS.FAR_M ** 2;
      for (let m = 0; m < 5; m++) for (let i = c.from[m]; i < c.from[m + 1]; i++) {
        const ex = vx + A[i * 4], ez = vz + A[i * 4 + 1], e = ex * ex + ez * ez + dy * dy;
        if (e < N2 && inView(ex, dy, ez, e, cs, sn, 4 + step)) close.push([e, c, m, i]);
        else if (e < G2 && inView(ex, dy, ez, e, cs, sn, 4 + step) && queue.put(e, c, m, i));
        else if (e < M2 && (e < B2 || inView(ex, dy, ez, e, cs, sn, 4 + step))) { mid[m].car(c, i); state.mid++; } else if (e < F2) { far[m].car(c, i); state.far++; } else { tiny[m].car(c, i); state.tiny++; }
      }
    }
    close.sort((a, b) => a[0] - b[0]).forEach(([e, c, m, i], k) => { if (k < CARS.NEAR_MAX) { near[m].car(c, i); state.near++; } else if (!good || !queue.put(e, c, m, i)) { mid[m].car(c, i); state.mid++; } });
    if (good) { state.good = queue.share(good, mid, CARS.GOOD_MAX, G2); state.goodWant = queue.n; state.mid += queue.n - state.good; }
    for (const list of parked) for (const b of list) b.put();
    if (carts) { carts.n = 0; if (Math.hypot(cartsAt.x - p.x, cartsAt.z - p.z, p.y) < 1400) { inFrame(cartsAt, ox, oz); carts.add(cartsAt, 0, cartsAt.n); contact.add(cartsAt, 0, cartsAt.n, cartsAt.size32); } carts.put(); }
    contact.put();
    if (!shadowAt || Math.hypot(shadowAt.x - p.x, shadowAt.z - p.z) > CARS.SHADOW_STEP || shadowAt.ox !== ox || shadowAt.oz !== oz || force) {
      shadowAt = { x: p.x, z: p.z, ox, oz }; for (const b of caster) b.n = 0;
      // the ground in front of the lens, not only under it: from high up the picture's middle is far ahead
      const lead = dir.y < -.05 ? Math.min(600, p.y / -dir.y * Math.hypot(dir.x, dir.z)) : 120, l = Math.hypot(dir.x, dir.z) || 1, sx = p.x + dir.x / l * lead, sz = p.z + dir.z / l * lead;
      for (const c of cells) if ((c.cx - sx) * (c.cx - sx) + (c.cz - sz) * (c.cz - sz) < CARS.SHADOW_M * CARS.SHADOW_M) { inFrame(c, ox, oz); for (let m = 0; m < 5; m++) caster[m].add(c, c.from[m], c.from[m + 1]); }
      for (const b of caster) b.put(); if (sun) sun.shadow.needsUpdate = true;
    }
    state.lists++; state.ms = performance.now() - t0; return true;
  }
  // the driving cars: they go on while the lens moves (the picture is drawn anyway) and, with the lens at rest, only when some are close
  const slow = matchMedia('(prefers-reduced-motion: reduce)'), one = { x: 0, z: 0, at: new Float32Array(4), ink: new Uint8Array(4) }, size = { x: 0, z: 0, at: one.at, ink: new Uint8Array(4) };
  function flowOn() { const p = camera.position; return p.y < 235 && !NET && p.x > -1410 && p.x < 190 && p.z > -1600 && p.z < 680; }      // flow.js drives its own there
  function road(now, did, force = false) {
    if (over.on && !force) return false;
    if (!drive) return false; const p = camera.position, still = !did && seen.p.equals(p) && seen.q.equals(camera.quaternion), gap = Math.min(.25, (now - then) / 1000);
    const live = !slow.matches && p.y < CARS.LIVE_Y && drive.state.nearest < CARS.LIVE_M;
    const M = moment?.(), night = 1 - THREE.MathUtils.smoothstep(M?.el ?? 60, -3, 8), dusk = Math.round(night * 50) !== lit;
    if (!force && still && !dusk && (!live || gap < .03)) return false; if (!force && !still && !did && p.y > 110 && gap < .06) return false;      // from high up every second or third picture is enough
    lit = Math.round(night * 50);
    if (!moving.beam && night > .5 && globalThis.__v2?.renderer.night2) { const flat = new THREE.PlaneGeometry(1, 1); flat.rotateX(-Math.PI / 2); flat.deleteAttribute('normal'); moving.beam = new Batch(drv, flat, beamMaterial(), 'Driving light', 200); moving.beam.mesh.renderOrder = 1.15; moving.beam.mesh.receiveShadow = false; }      // (the night came in the open page: night2.js)
    then = now; seen.p.copy(p); seen.q.copy(camera.quaternion); if (!slow.matches) drive.step(gap);
    const t0 = performance.now(), ox = root.position.x, oz = root.position.z; drv.position.copy(root.position); drv.updateMatrixWorld(true); for (const list of moving.all) for (const b of list) b.n = 0; moving.contact.n = moving.lamps.n = 0; if (moving.beam) moving.beam.n = 0; if (moving.bus) moving.bus.n = 0;
    camera.getWorldDirection(dir); const wide = Math.min(1.5, Math.atan(Math.tan(camera.fov * Math.PI / 360) * Math.hypot(1, camera.aspect)) + .03); cone.set(Math.cos(wide), Math.sin(wide), 0);
    if (quota) { let sum = 0, k = 0; while (k < 32 && sum + quota.count[k] <= CARS.GOOD_LIVE) sum += quota.count[k++]; quota.reach = CARS.GOOD_M * k / 32; quota.count.fill(0); quota.n = 0; }      // how far the good copies went round in the last picture
    drive.show((x, y, z, a, h, d, v, bus, slows) => {
      if (bus === 5) { const c = Math.cos(a), s = Math.sin(a); one.at[0] = x; one.at[1] = z; one.at[2] = y; one.at[3] = a; one.ink.fill(255); moving.bus.one(one, 0, ox, oz);
        if (d < CARS.FAR_M) for (const e of [3.05, -3.05]) { size.ink[0] = 194; size.ink[1] = 81; one.at[0] = x + c * e; one.at[1] = z + s * e; moving.contact.one(size, 0, ox, oz); }
        if (night > .03) { moving.lamps.car(x - ox, y, z - oz, a, 5, slows ? 0 : v); if (moving.beam && d < 420) { size.ink[0] = 255; one.at[0] = x + c * 2.1; one.at[1] = z + s * 2.1; moving.beam.one(size, 0, ox, oz); } } return; }
      const own = h < 0, m = own ? 1 : modelOf(h), c = own ? mine.ink : moving.ink[inkOf(h)];
      one.at[0] = x; one.at[1] = z; one.at[2] = y; one.at[3] = a; one.ink[0] = c[0]; one.ink[1] = c[1]; one.ink[2] = c[2]; one.ink[3] = h * 977 % 1 * 255;
      const vis = d < (quota ? CARS.LOW_M : CARS.NEAR_M) && inView(x - camera.position.x, y - camera.position.y, z - camera.position.z, d * d, cone.x, cone.y, 4);
      (vis && d < CARS.NEAR_M && moving.near[m].n < CARS.NEAR_MAX ? moving.near : vis && quota && d < CARS.GOOD_M && (quota.count[d / CARS.GOOD_M * 32 | 0]++, d < quota.reach && quota.n < CARS.GOOD_LIVE && ++quota.n) ? moving.good : vis || d < CARS.MID_M ? moving.mid : d < CARS.FAR_M ? moving.far : moving.tiny)[m].one(one, 0, ox, oz);
      if (d < CARS.FAR_M) { size.ink[0] = HALF[m][0] / 8 * 255; size.ink[1] = HALF[m][1] / 8 * 255; moving.contact.one(size, 0, ox, oz); }
      if (night > .03) { moving.lamps.car(x - ox, y, z - oz, a, m, slows ? 0 : v); if (moving.beam && d < 420) { size.ink[0] = HALF[m][0] / 8 * 255; moving.beam.one(size, 0, ox, oz); } }
    }, flowOn(), { x: dir.x, y: dir.y, z: dir.z, cs: cone.x, sn: cone.y });
    if (moving.train) { moving.train.put(drive.now, night, ox, oz, innerHeight * Math.min(1.5, devicePixelRatio || 1), moving); drive.state.nearest = Math.min(drive.state.nearest, moving.train.state.nearest * .38); }      // (a train within 500 m keeps the resting picture alive)
    for (const list of moving.all) for (const b of list) b.put(); if (quota) state.live = quota.n; moving.contact.put(); moving.bus?.put(); if (moving.beam) { moving.beam.mesh.material.uniforms.power.value = night * (NIGHT ? 1 : 1.9); moving.beam.put(); } { const tall = innerHeight * Math.min(1.5, devicePixelRatio || 1); moving.lamps.put(night * 1.6, tall); moving.signals?.put(drive.clock, night, ox, oz, tall); } drive.state.ms = performance.now() - t0; return true;
  }
  const over = { on: false, group: drv, tick: (now) => { if (state.ready && state.on && drive) road(now, false, true); } };
  const api = {
    over,
    state, root, get cells() { return cells; }, get traffic() { return drive; },      // (the last two: drive-world.js)
    update(now = performance.now()) { if (!state.ready || !state.on) return false; const boxes = dropBoxes(scene, now, state), did = lists(false), went = road(now, did); if (did && boats) { const b = boats.geometry.boundingSphere; boats.visible = state.on && camera.position.distanceTo(b.center) < b.radius + 1100; } return did || went || boxes; },
    set(v) { if (v != null) { state.on = !!v; root.visible = state.on; if (!over.on) drv.visible = state.on; if (boats) boats.visible = state.on; if (sun) sun.shadow.needsUpdate = true; redraw(); } return { ...state }; },
  };
  window.__cars = api; return api;
}
