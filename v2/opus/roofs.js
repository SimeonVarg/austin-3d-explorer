// Real roofs for the whole city (Claude Opus 5.6). Only with ?opus=1 (?roofs=0 leaves them out). One hook: tiles.js.
// Pitched: shingles, standing seam metal or clay tile, a colour per house, ridge and hip caps, valleys, drip edges, weather streaks.
// Flat: sheets with seams, ponding stains, patches, gravel, grime along the parapet; units, ducts, fans, stair houses, skylights and
// sun panels, as part of the tile's own mesh (no extra draw calls). The geometry work is in roofs-core.js (a worker); this file lays its
// result on the mesh and adds the shader. Every pattern goes over to its own average as it nears the size of a pixel.
// Live: window.__roofs.set(0 | 1)  (0 = as it was, for a before / after in one page).
import * as THREE from 'three';
import { BAKE, lend, listOf } from './bake.js';   // (?bake=1)
import { LOOK } from '../look.js';
import { UT_TILE, cityPaint } from './roofs-core.js';
import { numbers } from './letgo.js';
const q = new URLSearchParams(location.search);
export const ROOFS = q.get('opus') === '1' && q.get('roofs') !== '0';
// Old hand made buildings: true roof tones from the 2025 air photo, UT's clay tile dark red brown (not salmon), and the shine of a dull roof cut
// as on the new models (the sun's glare on it was 3 times too strong for this city's paint: red went pink, grey went white). ?roofreal=0 = as before.
const REAL = ROOFS && q.get('roofreal') !== '0';
const TONES = REAL ? fetch(new URL('./roofs-real.json', import.meta.url)).then((r) => (r.ok ? r.json() : {})).catch(() => ({})) : null;
if (REAL) { const m = cityPaint(UT_TILE), t = LOOK.CLAY.MEAN.map((v, i) => v / LOOK.CLAY.FACTOR[i]); LOOK.CLAY.FACTOR = m.map((v, i) => v / t[i]); LOOK.CLAY.MEAN = m; }      // (clay.js still draws the small and steep pieces)
const bare = (a) => { let n = 0; for (let i = 3; i < a.array.length; i += 4) if (a.array[i] > 0) n++; return n * 4 < a.array.length * .01; };   // hardly any corner of it is roof
const U = { opRoof: { value: 1 } }, live = new Set(), stats = { tiles: 0, kit: 0, tris: 0, split: 0, ms: 0, worst: 0, houses: 0, failed: 0 };
const NONE = new THREE.DataTexture(new Uint8Array([180, 255, 180, 255, 180, 255, 180, 255]), 2, 2, THREE.RGFormat); NONE.needsUpdate = true;
// (24 Dec) a function of its own: written inside roofs() the little listener kept everything that roofs() had in its hands, and with it all lists the worker had answered, as long as the block stood: 200 to 300 MB for the city
const KEPT = /[?&]keep=[^&]*(leftovers|all)/.test(location.search); function alive(g, out) { live.add(g); if (KEPT) g.addEventListener('dispose', () => { live.delete(g); out = null; }); else forget(g); }
function forget(g) { g.addEventListener('dispose', () => live.delete(g)); }
const pool = []; let next = 1; const waiting = new Map();   // two workers: the tiles of a new view come in quickly, and the page keeps its own thread
function run(msg) {
  if (!pool.length) for (let i = 0, n = (navigator.hardwareConcurrency || 4) > 5 ? 2 : 1; i < n; i++) {
    const w = new Worker(new URL('./roofs-worker.js', import.meta.url), { type: 'module' }); w.load = 0; pool.push(w);
    w.onmessage = (e) => { w.heard = true; w.load--; const j = waiting.get(e.data.id); waiting.delete(e.data.id); if (e.data.error) j.reject(new Error(e.data.error)); else j.resolve(e.data.out); };
    w.onerror = (e) => { w.load = 0; if (!w.heard && pool.includes(w)) pool.splice(pool.indexOf(w), 1); /* (it did not start: the next tile starts a new one) */ for (const [id, j] of waiting) if (j.w === w) { waiting.delete(id); j.reject(new Error(e.message || 'worker')); } };
  }
  return new Promise((resolve, reject) => { const id = next++, w = pool.reduce((a, b) => (b.load < a.load ? b : a)); w.load++; waiting.set(id, { resolve, reject, w }); w.postMessage({ id, msg }); });
}
const raw = (a) => { const d = a.isInterleavedBufferAttribute; return { array: d ? a.data.array : a.array, itemSize: a.itemSize, stride: d ? a.data.stride : a.itemSize, offset: d ? a.offset : 0, count: a.count, normalized: a.normalized }; };
const attribute = (a) => (a.stride === a.itemSize ? new THREE.BufferAttribute(a.array, a.itemSize, a.normalized) : new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(a.array, a.stride), a.itemSize, 0, a.normalized));

// the plain colour of every corner of a hand made building, from its palette picture (linear, 0..255)
const seen = new WeakMap();
function palette(o, ask) {   // (ask: only the question, for bake-lists.js paletteOf)
  const m = o.material, t = m.map, im = t.image, uv = o.geometry.attributes.uv, n = uv.count, out = new Uint8Array(n * 4); let p = seen.get(im);
  if (!p) { const cv = new OffscreenCanvas(im.width, im.height), g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0); p = { w: im.width, h: im.height, d: g.getImageData(0, 0, im.width, im.height).data }; seen.set(im, p); }
  if (t.matrixAutoUpdate) t.updateMatrix(); const e = t.matrix.elements, lin = LIN, k = [m.color.r, m.color.g, m.color.b]; if (ask) return { uv: listOf(uv), p, e: [...e], k };
  for (let i = 0; i < n; i++) { const u = uv.getX(i), v = uv.getY(i), x = e[0] * u + e[3] * v + e[6], y = e[1] * u + e[4] * v + e[7], q = (Math.min(p.h - 1, Math.max(0, Math.floor((y - Math.floor(y)) * p.h))) * p.w + Math.min(p.w - 1, Math.max(0, Math.floor((x - Math.floor(x)) * p.w)))) * 4;
    for (let c = 0; c < 3; c++) out[i * 4 + c] = Math.min(255, lin[p.d[q + c]] * k[c]); }
  return { array: out, itemSize: 4, stride: 4, offset: 0, count: n, normalized: true };
}
const LIN = Float32Array.from({ length: 256 }, (_, i) => { const s = i / 255; return 255 * (s <= .04045 ? s / 12.92 : ((s + .055) / 1.055) ** 2.4); });

// obj: a tile's scene, finished; def: its row in the manifest; mapping: north-roofs.js roofMap (or null)
export async function roofs(obj, def, mapping) {
  if (!ROOFS || def.attachment || def.civic || def.swim || (def.landscape && !def.horizon)) return;
  const exact = !def.localRange;                       // the hand made buildings (tiles/): one palette picture for all their plain colours
  obj.updateMatrixWorld(true);
  const list = [], glassMeshes = [];
  obj.traverse((o) => {
    if (!o.isMesh || !o.visible || Array.isArray(o.material) || o.isInstancedMesh) return; const g = o.geometry, a = g.attributes;
    if (/glass/i.test(o.material.name)) { if (!exact && !def.neighborhood && !def.horizon && a._building && g.index) glassMeshes.push({ position: raw(a.position), b: raw(a._building), index: g.index.array.slice(0, g.index.count), matrix: o.matrixWorld.toArray() }); return; }
    if (!(exact ? /^PaletteMaterial/.test(o.material.name) && a.uv && a._building && o.material.map?.image : a.color) || !a.normal || !g.index || !o.material.isMeshStandardMaterial || o.material.userData.opRoof) return; list.push(o);
  });
  if (!list.length) return;
  const msg = { real: exact && REAL ? (await TONES)[def.id] || [] : null, def: { id: def.id, bounds: def.bounds, horizon: !!def.horizon, neighborhood: !!def.neighborhood, homes: def.homes, exact }, glassMeshes,
    grey: mapping && def.membrane ? { array: mapping.grey, w: mapping.w, h: mapping.h, box: [def.membrane[0], def.membrane[1], def.membrane[2] * mapping.scale, def.membrane[3]] } : null,
    meshes: list.map((o) => { const attrs = {}; for (const [k, a] of Object.entries(o.geometry.attributes)) attrs[k] = raw(a); const pal = exact && BAKE.on ? palette(o, true) : null; if (exact && !pal) attrs.color = palette(o); return { attrs, pal, palette: exact, index: o.geometry.index.array, matrix: o.matrixWorld.toArray() }; }) };
  let out = null; if (BAKE.on) { out = await lend(obj, 'roofs', { msg }); if (!out) for (const [i, m] of msg.meshes.entries()) { const o = list[i]; for (const [k, a] of Object.entries(o.geometry.attributes)) m.attrs[k] = raw(a); m.index = o.geometry.index.array; if (exact) m.attrs.color = palette(o); m.pal = null; } if (!out && msg.glassMeshes.length) return; }
  if (!out) try { out = await run(msg); } catch (e) { stats.failed++; console.warn('[roofs]', def.id, e.message); return; }
  let tex = null;
  if (out.tex) { tex = new THREE.DataTexture(out.tex.array, out.tex.w, out.tex.h, THREE.RGFormat); tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter; tex.anisotropy = 4; tex.needsUpdate = true; numbers(tex); }
  list.forEach((o, i) => {
    const r = out.meshes[i], g = o.geometry; if (!r) return; if (exact && (/^glass/.test(o.name) || o.material.transparent) && bare(r.attrs.aRf)) return;   // (glass without a roof on it: its card program stays 40 % shorter to build)
    for (const [k, a] of Object.entries(r.attrs)) g.setAttribute(k, attribute(a));
    if (r.index) {
      g.setIndex(new THREE.BufferAttribute(r.index, 1));
      const s = o.matrixWorld.getMaxScaleOnAxis() || 1, top = r.top > 0 ? (r.top - o.matrixWorld.elements[13]) / s : -1e9;
      if (g.boundingBox && top > g.boundingBox.max.y) g.boundingBox.max.y = top;
      if (g.boundingSphere) g.boundingSphere.radius += 3 / s;
      g.userData.opRoof = { base: r.base, all: r.index.length }; if (r.index.length > r.base) { alive(g, out); if (!U.opRoof.value) g.setDrawRange(0, r.base); }
    }
    dress(o.material, !!def.horizon, tex, out.tex?.box, exact);
  });
  stats.tiles++; for (const k of ['kit', 'tris', 'split', 'houses']) stats[k] += out.stats[k] || 0; stats.ms += out.ms; stats.worst = Math.max(stats.worst, out.ms);
}
if (ROOFS) window.__roofs = { stats, U, set(v) { U.opRoof.value = v ? 1 : 0; for (const g of live) g.setDrawRange(0, v ? g.userData.opRoof.all : g.userData.opRoof.base); window.__v2?.redraw?.(); } };


const HEAD = `
flat varying vec4 vOpRf;
uniform float opRoof;
float opHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float opNoise(vec2 v) { vec2 p = floor(v), s = fract(v); s = s * s * (3. - 2. * s); vec4 X = p.xxxx + vec4(0., 1., 0., 1.), Y = p.yyyy + vec4(0., 0., 1., 1.), a = fract(X * .1031), b = fract(Y * .1030), c = fract(X * .0973);
  vec4 d = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33), h = fract((a + d + (b + d)) * (c + d)); return mix(mix(h.x, h.y, s.x), mix(h.z, h.w, s.x), s.y) - .5; }
float opFbm(vec2 v) { return opNoise(v) * .62 + opNoise(v * 2.13 + 7.7) * .30 + opNoise(v * 4.3 + 3.1) * .16; }
// the share of a pixel (size px) that a stripe of half width w covers, d metres from its middle
float opStripe(float d, float w, float px) { px = max(px, .0005); return clamp((d + w) / px + .5, 0., 1.) - clamp((d - w) / px + .5, 0., 1.); }
// the same for a stripe repeated every p metres; past half a period it is its own average
float opLines(float x, float p, float w, float px) { float d = abs(fract(x / p + .5) - .5) * p; return mix(opStripe(d, w, px), 2. * w / p, smoothstep(.35, .85, px / p)); }
float opFade(float px, float size) { return 1. - smoothstep(.28, .95, px / size); }
`;
const EDGES = `
      // the sides of the plane: ridge and hip caps, valleys, drip edges
      float ty = floor(vOpRe.w + .5); vec3 dd = vOpRe.xyz * .2;
      vec3 kinds = vec3(mod(ty, 5.), mod(floor(ty / 5.), 5.), floor(ty / 25.));
      for (int i = 0; i < 3; i++) {
        float t = kinds[i], d = dd[i], e = max(opPe[i] * .2, .002); if (t < .5) continue;
        if (t < 1.5) { float w = kind == 3. ? .13 : .15, c = opStripe(d, w, e), piece = opHash(vec2(floor(dot(W, vec3(3.1, 1.7, 3.1))), s)) - .5;
          vec3 capC = kind == 2. ? B0 * 1.16 : kind == 3. ? B0 * 1.10 : B0 * (1.20 + .22 * piece * opFade(px, .33)) + .0025;
          B = mix(B, capC, c); B *= 1. - .34 * opStripe(d - w - .035, .035, e); }
        else if (t < 2.5) { B *= (1. - .46 * opStripe(d, .075, e)) * (1. - .20 * exp(-d / .38)); }
        else if (t < 3.5) { B *= 1. - .13 * exp(-d / .22); B = mix(B, vec3(.082, .080, .075), .85 * opStripe(d, .045, e)); }
        else { B = mix(B, max(B * 1.3, vec3(.060, .058, .054)), .8 * opStripe(d, .06, e)); }
      }`;
const body = (far, exact) => `
  float opRough = -1., opMetal = -1., opDull = 1.; ${far ? '' : 'float opTh = (floor(vOpRe.x + .5) * 256. + floor(vOpRe.y + .5)) / 10000.;'}
  { vec3 opX = dFdx(vOpW), opY = dFdy(vOpW); ${far ? '' : 'vec3 opPe = fwidth(vOpRe.xyz);'}
  if (opRoof > .5 && vOpRf.a > .002) {
    float code = floor(vOpRf.a * 255. + .5), kind = mod(code, 16.); ${REAL ? (exact ? 'if (kind < 6.5) opDull = .3;' : 'if (kind == 3.) opDull = .3;') : ''} float px = max(length(opX), length(opY)); vec3 B0 = vOpRf.rgb * vOpRf.rgb, B = B0, W = vOpW, N = normalize(vOpN);
    float s = floor(code / 16.) + 16. * floor(fract(dot(vOpRf.rgb, vec3(61., 37., 23.))) * 25.), wear = .45 + .55 * opHash(vec2(s, 4.7));
    if (kind < 3.5) {
      vec2 g = normalize(N.xz + vec2(1e-5, 0.)); ${far ? '' : 'if (N.y > .9985) g = vec2(cos(opTh), sin(opTh));'} float sl = max(length(N.xz), .04);
      vec3 A = vec3(-g.y, 0., g.x), S = vec3(g.x * N.y, -sl, g.y * N.y);
      float u = dot(W, A), v = W.y / sl, pu = abs(dot(opX, A)) + abs(dot(opY, A)), pv = abs(dot(opX, S)) + abs(dot(opY, S));
      B *= 1. + .20 * opNoise(W.xz * .21 + s) * opFade(px, 5.);
      if (kind < 1.5) {          // asphalt shingles, laid in courses, each cut its own tone; older roofs streak down the slope
        float c = floor(v / .145), q1 = u / .31 + 9. * opHash(vec2(c, s)), f = opFade(pv, .145) * opFade(pu, .31);
        B *= 1. + f * (.46 * (opHash(vec2(floor(q1), c)) - .5) - .30 * (opLines(v, .145, .010, pv) - .14));
        float c2 = floor(v / .435), q2 = u / 1.24 + 9. * opHash(vec2(s, c2)); B *= 1. + .26 * (opHash(vec2(floor(q2), c2 + 50.)) - .5) * opFade(pv, .435) * opFade(pu, 1.24);
        B *= 1. + .16 * opNoise(vec2(u / .85 + s, v / .30)) * opFade(pv, .42) + .20 * opNoise(vec2(u / 2.6 - s, v / .82)) * opFade(pv, 1.1);
        float st = opNoise(vec2(u * .95 + s * 3.1, v * .11 + s)); B *= 1. - .30 * wear * smoothstep(.06, .40, st) * opFade(pu, 1.6);
        opRough = .93;
      } else if (kind < 2.5) {   // standing seam metal: ribs down the slope
        float f = opFade(pu, .42), pan = floor(u / .42);
        B *= 1. + f * (.10 * (opHash(vec2(pan, s)) - .5) + .10 * opNoise(vec2(pan * 1.7, v * .55)));
        B *= 1. + .34 * (opLines(u, .42, .016, pu) - .076) - .55 * (opLines(u - .042, .42, .022, pu) - .105);
        B *= 1. - .16 * wear * smoothstep(.1, .42, opNoise(vec2(u * 1.3 + s, v * .13)));
        opRough = .60; opMetal = .05;
      } else {                   // clay tile: barrels in courses, every tile fired its own red
        float x = fract(u / .25), f = opFade(pu, .25), c = floor(v / .37), h = opHash(vec2(floor(u / .25), c + s));
        B *= 1. + f * (.62 * sin(3.14159 * x) - .395); B *= 1. + f * opFade(pv, .37) * .55 * (h - .5) - .42 * (opLines(v, .37, .025, pv) - .135);
        B = mix(B, B * vec3(1.16, .92, .80), f * step(.7, h)); B *= 1. + .26 * opNoise(vec2(u / 1.1, v / .75) + s) * opFade(pv, 1.1);
        opRough = .82;
      }${far ? '' : EDGES}
    } else if (kind < 6.5) {
      float th = ${far ? '.3' : 'opTh'}; vec2 A = vec2(cos(th), sin(th)), C = vec2(-A.y, A.x);
      float a = dot(W.xz, A), b = dot(W.xz, C), pa = abs(dot(opX.xz, A)) + abs(dot(opY.xz, A)), pb = abs(dot(opX.xz, C)) + abs(dot(opY.xz, C));
      float D = 5., ph = 0.; ${far ? '' : 'if (opRoofBox.w > 0.) { vec2 opT = textureGrad(opRoofTex, (W.xz - opRoofBox.xy) / opRoofBox.zw, opX.xz / opRoofBox.zw, opY.xz / opRoofBox.zw).rg; D = opT.g * 5.; ph = opT.r - .706; }'}
      float light = smoothstep(.045, .085, dot(B0, vec3(.21, .72, .07))), inner = smoothstep(.5, 2., D);
      B *= 1. + clamp(ph * 2.1, -.42, .24);
      float n = opFbm(W.xz * .10 + s * 1.7);
      if (kind < 4.5) {          // sheets of membrane: welded seams, end laps, dirt where the water stands, mended places
        float sw = opHash(vec2(s, 1.3)) < .5 ? 1.95 : 3.05, row = floor(b / sw);
        vec2 zq = vec2(a / 23. + opHash(vec2(s, 8.)), b / (sw * 6.)); float zone = opHash(floor(zq) + s * .37);     // parts laid in other years
        B *= 1. + (zone < .34 ? -.15 : zone > .8 ? .07 : 0.) * opFade(max(pa, pb), 14.);
        B *= 1. + .15 * (opHash(vec2(row, s)) - .5) * opFade(pb, sw * 1.4);
        float seam = opLines(b, sw, .032, pb) - .064 / sw, dirt = opLines(b, sw, .20, pb) - .40 / sw, lap = opLines(a + 14. * opHash(vec2(row, s + 2.)), 14., .032, pa) * opFade(pb, sw);
        B *= 1. - .46 * seam - (.08 + .04 * light) * dirt - .38 * lap;
        float pond = smoothstep(.055, .23, n) * inner * (.35 + .65 * wear), ring = (1. - smoothstep(0., .034, abs(n - .055))) * opFade(px, .9) * inner * wear;
        B = mix(B, mix(B * 1.38 + .003, B * vec3(.76, .725, .66), light), pond); B *= 1. - .24 * ring * light;
        vec2 cq = vec2(a, b) / 7.3, ci = floor(cq), cf = (fract(cq) - .5) * 7.3; float ch = opHash(ci + s);
        if (ch < .36) { vec2 mid = vec2(opHash(ci + 3.) - .5, opHash(ci + 5.) - .5) * 3.6, hs = vec2(.35 + 1.2 * opHash(ci + 7.), .3 + .8 * opHash(ci + 11.)), r = hs - abs(cf - mid);
          float inn = clamp(min(r.x / max(pa, .01), r.y / max(pb, .01)) + .5, 0., 1.) * inner; B *= 1. + inn * (ch < .15 ? .15 : -.22); }
        B *= 1. + .20 * opNoise(W.xz * .85 + s) * opFade(px, 1.1) + .10 * opNoise(W.xz * 4.1) * opFade(px, .24);
        opRough = .80;
      } else if (kind < 5.5) {   // gravel over tar: grain, thin places, tar showing along the edge
        B *= 1. + .55 * opNoise(W.xz * 14.) * opFade(px, .07) + .34 * opNoise(W.xz * 4.7 + s) * opFade(px, .21) + .30 * opNoise(W.xz * 1.5 - s) * opFade(px, .67);
        B *= 1. + .55 * n; B = mix(B, B * vec3(.52, .50, .49), smoothstep(.16, .30, opFbm(W.xz * .23 - s)) * .75 * wear);
        B *= 1. - .22 * (1. - smoothstep(.35, .75, D));
        opRough = .96;
      } else {                   // a parking deck: slabs, joints, bays, oil and tyre dirt
        B *= 1. - .30 * (opLines(a, 9.1, .03, pa) - .0066) - .30 * (opLines(b, 9.15, .03, pb) - .0066);
        float m = mod(b, 18.3), bay = step(m, 11.); B *= 1. - .17 * (1. - bay) - .10 * bay * (1. - smoothstep(.6, 1.8, abs(m - 2.9))) - .10 * bay * (1. - smoothstep(.6, 1.8, abs(m - 8.1)));
        float mark = bay * opLines(a, 2.75, .05, pa) * step(.4, D) + opStripe(m - 5.5, .05, pb); B = mix(B, vec3(.150, .148, .140), .75 * clamp(mark, 0., 1.) * smoothstep(1., 1.6, D));
        B *= 1. + .5 * n + .20 * opNoise(W.xz * .9) * opFade(px, 1.1); opRough = .92;
      }
      // the foot of the parapet: grime, the turned-up edge of the sheet
      B *= 1. - (.16 + .24 * light) * exp(-D / .80); B *= 1. - .22 * opStripe(D - .42, .03, px) * step(D, 2.);
    }${far ? '' : ` else {
      vec2 p = vOpRe.xy * .1, pp = max(opPe.xy * .1, vec2(.002)); float pat = mod(floor(vOpRe.w + .5), 16.), sd = floor((vOpRe.w + .5) / 16.); opRough = .58;
      if (pat < 1.5) { B *= 1. - .30 * exp(-p.y / .16) * step(abs(N.y), .5); }
      else if (pat < 2.5) {      // fans under round guards (p counts fans)
        vec2 q1 = p, w = pp, k = (fract(q1) - .5) * 2.; float r = length(k), e = max(w.x, w.y) * 2., cell = vOpRe.z * .02;
        float hole = 1. - smoothstep(.84 - e, .84 + e, r), an = atan(k.y, k.x) + sd + floor(q1.x) * 1.7;
        float blade = .5 + .5 * sin(an * 5. + r * 2.6), guard = opLines(r * cell * .5, .055, .007, e * cell * .5); vec3 in_ = B * (.13 + .20 * blade * opFade(e, .8)) + guard * .012;
        in_ = mix(in_, B * .62, 1. - smoothstep(.20 - e, .20 + e, r)); B = mix(B * (1. + .24 * opStripe(r - .89, .05, e)), in_, hole); }
      else if (pat < 3.5) {      // louvres and panel joints
        float f = opFade(pp.y, .11); B *= 1. - .50 * (opLines(p.y, .11, .026, pp.y)) * smoothstep(.10, .16, p.y); B *= 1. - .34 * opLines(p.x + .6, 1.2, .025, pp.x); }
      else if (pat < 4.5) {      // sun panels
        vec2 m = vec2(1.04, 1.72); float fr = max(opLines(p.x, m.x, .018, pp.x), opLines(p.y, m.y, .018, pp.y)), ce = max(opLines(p.x, m.x / 6., .004, pp.x), opLines(p.y, m.y / 10., .004, pp.y));
        B *= 1. + .4 * (opHash(floor(p / m) + sd) - .5); B = mix(B, vec3(.030, .036, .046), ce * .8); B = mix(B, vec3(.105), fr); opRough = .16; opMetal = 0.; if (abs(N.y) < .5) { B = vec3(.03); opRough = .6; } }
      else if (pat < 5.5) { float fr = max(max(opStripe(p.x, .07, pp.x), opStripe(p.y, .07, pp.y)), max(opStripe(p.x - 1.3, .07, pp.x), opStripe(p.y - 2.5, .07, pp.y))); fr = max(fr, opStripe(p.y - 1.25, .03, pp.y)); B = mix(B, vec3(.09), fr); opRough = .12; }
      else if (pat < 6.5) { B *= 1. - .3 * opLines(p.x, 1., .02, pp.x); }
      else if (pat < 7.5) { vec2 q1 = abs(p - vec2(1.5, 1.05)) - vec2(.5, 1.05); float in_ = clamp(-q1.x / pp.x + .5, 0., 1.) * clamp(-q1.y / pp.y + .5, 0., 1.); B = mix(B, vec3(.022, .023, .025), in_); }
      else { B *= 1. - .38 * opLines(p.x, 1.2, .022, pp.x); }
    }`}
    // (the city's picture curve presses light tones together: the wear is drawn that much stronger)
    if (kind < 6.5) B = B0 * pow(max(B, vec3(.0008)) / max(B0, vec3(.0008)), vec3(kind < 3.5 ? 1.18 : 1.4));
    diffuseColor.rgb = max(B, vec3(.004));
  } }
`;
// (opus/onetile.js: the hook alone for a piece without a roof of this kind: it changes nothing)
export function roofNone(o, exact) { if (ROOFS && !o.material.userData.opRoof) dress(o.material, false, null, null, exact, true); }
const ZERO = { value: 0 };
function dress(m, far, tex, box, exact, off) {
  m.userData.opRoof = true;
  const prev = m.onBeforeCompile, key = m.customProgramCacheKey.bind(m), uT = { value: tex || NONE }, uB = { value: new THREE.Vector4(...(box || [0, 0, 1, 0])) };
  if (tex) m.addEventListener('dispose', () => tex.dispose());
  m.onBeforeCompile = (sh, r) => {
    if (prev) prev.call(m, sh, r);
    sh.uniforms.opRoof = off ? ZERO : U.opRoof; sh.uniforms.opRoofTex = uT; sh.uniforms.opRoofBox = uB;
    // (the survey shader already carries the place and the normal: use its two)
    const own = !/varying vec3 vSurveyPos/.test(sh.fragmentShader), vary = own ? 'varying vec3 vOpW; varying vec3 vOpN;\n' : '#define vOpW vSurveyPos\n#define vOpN vSurveyNor\n';
    sh.vertexShader = `attribute vec4 aRf; ${far ? '' : 'attribute vec4 aRe; varying vec4 vOpRe;'} flat varying vec4 vOpRf; ${own ? vary : ''}\n` + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vOpRf = aRf; ${far ? '' : 'vOpRe = aRe;'} ${own ? 'vOpW = (modelMatrix * vec4(transformed, 1.)).xyz; vOpN = mat3(modelMatrix) * objectNormal;' : ''}`);
    sh.fragmentShader = (far ? '' : 'varying vec4 vOpRe; uniform sampler2D opRoofTex; uniform vec4 opRoofBox;\n') + vary + HEAD + sh.fragmentShader
      .replace('#include <alphatest_fragment>', '#include <alphatest_fragment>\n' + body(far, exact) + (REAL && /vV2Clay/.test(sh.fragmentShader) ? '\n if (vV2Clay > .25 && opRoof > .5) opDull = .3;' : ''))
      .replace('vec3 totalDiffuse', (REAL ? 'reflectedLight.directSpecular *= opDull; reflectedLight.indirectSpecular *= opDull;\n' : '') + 'vec3 totalDiffuse')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n if (opRough >= 0.) roughnessFactor = opRough;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n if (opMetal >= 0.) metalnessFactor = opMetal; else if (opRough >= 0.) metalnessFactor = 0.;');
  };
  m.customProgramCacheKey = () => key() + '|op-roof-' + (far ? 'far' : 'near') + (REAL ? exact ? '-real' : '-tile' : '');
  m.needsUpdate = true;
}
