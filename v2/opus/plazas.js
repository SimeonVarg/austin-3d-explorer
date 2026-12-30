// Real floors on named places (Claude Opus 5.6, 2026-12-22). ?opus=1, off with &plazas=0
// Plazas and malls get the floor that is really there: brick in its bond, scored colour concrete, exposed aggregate in panels, bands and
// borders of stone, drain plates. plazas.json holds the pieces (cut from the 2025 air photo and the campus survey by lanes/plazas/tools/build.py)
// and the kinds of floor (unit size, joint, colours; measured in photos). One mesh, one draw call: later pieces lie on earlier ones.
// Every joint is an exact box filter over the pixel and every unit colour fades to its mean, so nothing shimmers and the far view keeps the colour.
import { NOISE } from './street-base.js';
const DIR = new URL('./', import.meta.url).href, q = new URLSearchParams(location.search);
const LITE = q.get('lite') === '1' && q.get('ownground') !== '0';               // (the phone's city: far away these floors are painted into the ground tiles, floorPaint; only what is near keeps its own mesh)
export const PLAZAS = (q.get('opus') === '1' || LITE) && q.get('plazas') !== '0';
const FAR = LITE ? [70, 120] : [900, 1300];                                                   // fades into the ground picture from here to there (metres)

const FN = `
  float pzLine(float x, float every, float h, float w) {                    // share of a pixel w wide that joints of half width h cover
    float a = x - w * .5, b = x + w * .5, na = floor(a / every + .5), nb = floor(b / every + .5);
    return clamp(((nb - na) * 2. * h + clamp(b - nb * every, -h, h) - clamp(a - na * every, -h, h)) / w, 0., 1.); }
  float pzOne(float d, float h, float w) { return clamp((min(d + w * .5, h) - max(d - w * .5, -h)) / w, 0., 1.); }
  float pzH(vec2 c, float s) { return sH(c * 1.37 + s); }`;

const MAIN = `
{
  vec2 p = pzW.xz, l = pzL, fw = max(fwidth(pzL), vec2(1e-4)); float mpp = max(length(dFdx(p)), length(dFdy(p)));
  int s = int(pzS + .5) * 6; vec4 A = pzT[s], B = pzT[s + 1], C = pzT[s + 2], D = pzT[s + 3], E = pzT[s + 4], G = pzT[s + 5];
  float L = A.y, W = A.z, h = A.w, share = B.w, vary = C.w, grain = D.w; vec2 id = floor(l / vec2(L, W)); float jo = 0., nearU = 0., edge = 0., tone = 1.;
  float meanJ = 2. * h / L + 2. * h / W, sel, rnd; vec3 col;
  if (A.x < .5 || (A.x > 2.5 && A.x < 3.5)) { jo = max(pzLine(l.x, L, h, fw.x), pzLine(l.y, W, h, fw.y)); nearU = 1. - smoothstep(.45, 1.1, max(fw.x / L, fw.y / W)); }
  else if (A.x < 1.5) {                                                     // running bond along u
    float x = l.x + L * .5 * mod(id.y, 2.); id.x = floor(x / L); float far = smoothstep(.45, 1., fw.y / W);
    jo = max(mix(pzLine(x, L, h, fw.x), 2. * h / L, far), pzLine(l.y, W, h, fw.y)); nearU = 1. - smoothstep(.45, 1.1, max(fw.x / L, fw.y / W)); }
  else if (A.x < 2.5) {                                                     // herringbone, units n to 1, square to the axis
    float n = floor(L / W + .5); vec2 g = l / W, c = floor(g), f = (g - c) * W; float k = mod(c.x - c.y, 2. * n), al, ac, wl, wc;
    if (k < n) { id = vec2(c.x - k, c.y); al = k * W + f.x; ac = f.y; wl = fw.x; wc = fw.y; } else { k = 2. * n - 1. - k; id = vec2(c.x + .5, c.y - k); al = k * W + f.y; ac = f.x; wl = fw.y; wc = fw.x; tone = 1.05; }
    float near2 = 1. - smoothstep(.42, .95, max(fw.x, fw.y) / W);
    jo = mix(meanJ, max(max(pzOne(al, h, wl), pzOne(al - L, h, wl)), max(pzOne(ac, h, wc), pzOne(ac - W, h, wc))), near2);
    float over = pzLine((l.x - l.y) / W + .5 - n * .5, 2. * n, n * .5, (fw.x + fw.y) / W); tone = 1. + .13 * (mix(over, float(tone < 1.04), near2) - .5); nearU = near2; }
  else if (A.x < 4.5) {                                                     // rough stone in courses: every stone its own length, wavy joints
    vec2 q2 = l + (vec2(sN(p * 2.3), sN(p * 2.1 + 9.)) - .5) * .055; float r = floor(q2.y / W), off = pzH(vec2(r, 3.), 1.) * L, x = q2.x + off, i = floor(x / L);
    float e0 = (i + (pzH(vec2(i, r), 5.) - .5) * .56) * L, e1 = (i + 1. + (pzH(vec2(i + 1., r), 5.) - .5) * .56) * L; if (x < e0) { i -= 1.; e1 = e0; e0 = (i + (pzH(vec2(i, r), 5.) - .5) * .56) * L; } else if (x > e1) { i += 1.; e0 = e1; e1 = (i + 1. + (pzH(vec2(i + 1., r), 5.) - .5) * .56) * L; }
    id = vec2(i, r); nearU = 1. - smoothstep(.4, 1., max(fw.x / L, fw.y / W)); float wx = max(fw.x, .006), wy = max(fw.y, .006);
    jo = mix(meanJ, max(max(pzOne(x - e0, h, wx), pzOne(x - e1, h, wx)), pzLine(q2.y, W, h, wy)), nearU); }
  else if (A.x < 5.5) {                                                     // steel drain plates between two frame bars
    float half_ = L * .5, u = l.x - L * floor(l.x / L + .5); jo = pzLine(l.y, W, h, fw.y); float bar = clamp((abs(u) - half_ * .80) / fw.x + .5, 0., 1.);
    float holes = (1. - bar) * mix(.34, pzLine(l.x, .024, .0075, fw.x) * pzLine(l.y, .032, .0110, fw.y), 1. - smoothstep(.006, .016, max(fw.x, fw.y)));
    edge = bar; jo = max(jo, holes); nearU = 0.; }
  rnd = pzH(id, 7.); sel = A.x > 2.5 && A.x < 3.5 ? mod(id.x + id.y, 2.) : step(1. - share, pzH(id, 19.));
  if (A.x > 4.5 && A.x < 5.5) col = mix(B.rgb, C.rgb, edge); else col = mix(mix(B.rgb, C.rgb, share), mix(B.rgb, C.rgb, sel) * (1. + (rnd - .5) * 2. * vary), nearU);
  if (A.x > 5.5) { vec2 pid = floor(l / mix(vec2(1e5), max(E.xy, vec2(.5)), step(.6, E.xy)) + vec2(0., 1e-4)); float np = 1. - smoothstep(.10, .55, mpp / max(1., min(E.x > 0. ? E.x : 9., E.y > 0. ? E.y : 9.) * .3)); tone *= 1. + (pzH(pid, 23.) - .5) * 2. * vary * np * step(.01, E.x + E.y); }
  float pj = 0.; if (E.x > .01) pj = pzLine(l.x, E.x, E.z, fw.x); if (E.y > .01) pj = max(pj, pzLine(l.y, E.y, E.z, fw.y)); jo = max(jo, pj);
  // the same slow dirt as the city's walks, then pebbles (exposed aggregate), stains and old gum
  float big = sN(p / 37.), mid = sN(p / 6.1 + 5.), fine = mix(sN(p * 2.3), .5, smoothstep(.2, .7, mpp)); vec2 pr = vec2(.80 * p.x - .60 * p.y, .60 * p.x + .80 * p.y);
  tone *= .86 + .14 * big + .14 * mid + .08 * fine;
  float n1 = 1. - smoothstep(.006, .024, mpp), n2 = 1. - smoothstep(.03, .14, mpp);
  float peb = (sN(pr * 71.) - .5) * .85 + (sN(p * 113. + 5.) - .5) * .6, grit = (sN(pr * 47.) - .5) * .62 + (sN(p * 83. + 5.) - .5) * .5;
  tone *= 1. + mix(grit * .26, peb * .62, step(.6, grain)) * n1 * (.45 + .55 * grain) + (sN(pr * 9.3) - .5) * .10 * n2;
  if (grain > .6) { float hue = sN(p * 53. + 31.); col *= mix(vec3(1.), mix(vec3(.90, .96, 1.06), vec3(1.10, 1.03, .92), hue), n1 * .8); }
  float st = G.x; tone *= 1. - st * .60 * smoothstep(.50, .86, sN(p / 2.3 + 3.) * .42 + sN(p * 1.1 + 17.) * .33 + sN(p * 3.7 + 7.) * .25) * (1. - smoothstep(.4, 2.2, mpp));
  float g2 = 1.9, gum = (1. - smoothstep(.022, .034, length(fract(p * g2 + pzH(floor(p * g2), 2.)) - .5) / g2)) * step(.80, pzH(floor(p * g2), 5.)); tone *= 1. - .26 * gum * step(.2, st) * (1. - smoothstep(.01, .04, mpp));
  col = mix(col * tone, D.rgb, clamp(jo, 0., 1.));
  pzR = G.y;
  diffuseColor.rgb *= col; diffuseColor.a *= 1. - smoothstep(${FAR[0]}., ${FAR[1]}., distance(cameraPosition, pzW)); if (diffuseColor.a < .01) discard;
}`;

let floors = null;
const load = (THREE, url) => fetch(url).then((r) => { if (!r.ok) throw Error('HTTP ' + r.status); return r.json(); }).then((d) => {
    const pos = [], nor = [], loc = [], sty = [], ix = [], V2 = THREE.Vector2;
    for (const [s, a, ox, oz, rings, , y = .006] of d.polys) {
      const mx = d.styles[s].mx ? -1 : 1, c = Math.cos(a), n = Math.sin(a), R = rings.map((r) => { const o = []; for (let i = 0; i < r.length; i += 2) o.push(new V2(r[i], r[i + 1])); return o; });
      const v = pos.length / 3, all = R.flat(); let f; try { f = THREE.ShapeUtils.triangulateShape(R[0], R.slice(1)); } catch { continue; }
      for (const w of all) { const dx = w.x - ox, dz = w.y - oz; pos.push(w.x, y, w.y); nor.push(0, 1, 0); loc.push(mx * (dx * c + dz * n), -dx * n + dz * c); sty.push(s); }
      for (const [i, j, k] of f) { const A = all[i], B = all[j], C = all[k], up = (B.x - A.x) * (C.y - A.y) - (B.y - A.y) * (C.x - A.x) < 0; ix.push(v + i, v + (up ? j : k), v + (up ? k : j)); }
    }
    // kerb faces: where the floor ends above a drawn road (15 cm lower) that has no kerb of its own there; the outside is on the right of a -> b
    for (const [s, x0, z0, x1, z1] of d.faces || []) { const v = pos.length / 3, L = Math.hypot(x1 - x0, z1 - z0), nx = (z1 - z0) / L, nz = -(x1 - x0) / L;
      for (const [x, z, u] of [[x0, z0, 0], [x1, z1, L]]) for (const y of [-.15, .006]) { pos.push(x, y, z); nor.push(nx, 0, nz); loc.push(u, y); sty.push(s); } ix.push(v, v + 3, v + 2, v, v + 1, v + 3); }
    const T = []; for (const s of d.styles) T.push(new THREE.Vector4(s.k, s.L, s.W, s.h), new THREE.Vector4(...s.a, s.m), new THREE.Vector4(...s.b, s.v), new THREE.Vector4(...s.c, s.g), new THREE.Vector4(...s.P, 0), new THREE.Vector4(s.t, s.r ?? .92, 0, 0));
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('aL', new THREE.Float32BufferAttribute(loc, 2)); g.setAttribute('aS', new THREE.Float32BufferAttribute(sty, 1)); g.setIndex(ix); g.computeBoundingSphere();
    return { g, T }; });
// the floors as one mesh for the ground painter (opus/ground-paint.js): seen from straight above, colour only
export async function floorPaint({ THREE, rect }) {
  if (!PLAZAS) return null; floors ??= load(THREE, DIR + 'plazas.json'); const f = await floors.catch(() => null); if (!f) return null;
  const m = new THREE.ShaderMaterial({ uniforms: { rect, pzT: { value: f.T } }, side: THREE.DoubleSide, forceSinglePass: true, depthTest: false, depthWrite: false, toneMapped: false, fog: false, blending: THREE.NoBlending,
    vertexShader: 'precision highp float; attribute vec2 aL; attribute float aS; uniform vec4 rect; varying vec3 pzW; varying vec2 pzL; flat varying float pzS; void main() { pzW = position; pzL = aL; pzS = aS; gl_Position = vec4((position.xz - rect.xy) / rect.z * 2. - 1., 0., 1.); }',
    fragmentShader: `precision highp float; varying vec3 pzW; varying vec2 pzL; flat varying float pzS; uniform vec4 pzT[${f.T.length}]; float pzR;${NOISE}${FN}\nvoid main() { vec4 diffuseColor = vec4(1.);\n${MAIN.split('diffuseColor.a *=')[0]}}\n gl_FragColor = vec4(diffuseColor.rgb, .8); }` });
  const o = new THREE.Mesh(f.g, m); o.frustumCulled = false; o.renderOrder = 2; return o;
}

export function installPlazas({ THREE, scene, redraw = () => {}, hooks = [], url = DIR + 'plazas.json' }) {
  if (!PLAZAS) return null;
  const api = { ready: false, mesh: null };
  floors ??= load(THREE, url); floors.then(({ g, T }) => {
    const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .92, metalness: 0, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    m.onBeforeCompile = (sh) => {
      sh.uniforms.pzT = { value: T };
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aL; attribute float aS; varying vec3 pzW; varying vec2 pzL; flat varying float pzS;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\npzW = (modelMatrix * vec4(position, 1.)).xyz; pzL = aL; pzS = aS;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 pzW; varying vec2 pzL; flat varying float pzS; uniform vec4 pzT[${T.length}]; float pzR;${NOISE}${FN}`)
        .replace('#include <color_fragment>', '#include <color_fragment>' + MAIN).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = pzR;');
    };
    m.customProgramCacheKey = () => 'opus-plazas-2-' + T.length; for (const h of hooks) if (h) h(m);
    const mesh = new THREE.Mesh(g, m); mesh.name = 'opus plazas'; mesh.renderOrder = .974; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; scene.add(mesh);
    api.mesh = mesh; api.ready = true; redraw();
  }).catch((e) => console.warn('[opus plazas]', e.message));
  return api;
}
