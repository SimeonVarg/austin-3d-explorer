// The train tracks: the Red Line through East Austin and the freight line on the west side (Claude Opus 5.6, 2026-12-31). ?opus=1, off with &rails=0
// Before this the city showed a bare strip of ground there. rails.json (lanes/street/work/rails.py) holds the lines of OpenStreetMap, a height for every 4 m
// (raised on its stones, level with the street at a crossing) and the outlines of the stones from the City's 2025 survey.
// Ties and rails are painted with an exact box filter over the pixel, so from far away nothing shimmers. Close to the eye the rails also stand up as steel.
import { NOISE } from './street-base.js';
import { TRAIN } from './train-way.js';
const DIR = new URL('./', import.meta.url).href, q = new URLSearchParams(location.search);
export const RAILS = q.get('opus') === '1' && q.get('rails') !== '0';
const FAR = [2600, 3600], NEAR = 170, CHUNK = 256, G = .7525;                   // the paint fades out; the steel is there this near; metres of a piece; middle of a rail from the middle of the track

const MAIN = `
{
  float u = rA.x, v = rA.y, k = rA.z, au = abs(u); vec2 p = rW.xz; float mpp = max(length(dFdx(p)), length(dFdy(p))), fu = max(fwidth(u), 1e-4), fv = max(fwidth(v), 1e-4);
  // stones: every one a rounded piece in its own grey or brown with a dark gap around it; from far away only their mean is left
  float n1 = 1. - smoothstep(.022, .075, mpp), s1 = sN(p * 13.), big = sN(p * .33) * .6 + sN(p * 1.7) * .4; vec3 st = mix(vec3(.0375, .0340, .0305), vec3(.0440, .0415, .0390), big);
  if (n1 > .01) { vec2 g = p * 18. + (vec2(sN(p * 7.), sN(p * 7. + 9.)) - .5) * .9, c = floor(g), f = g - c; float d1 = 9., d2 = 9.; vec2 w = vec2(0.);
    for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { vec2 o = vec2(float(x), float(y)), q = c + o, r = o + .5 + (vec2(sH(q + 3.1), sH(q + 17.7)) - .5) * .85 - f; float e = dot(r, r); if (e < d1) { d2 = d1; d1 = e; w = q; } else if (e < d2) d2 = e; }
    float gap = smoothstep(.02, .30, sqrt(d2) - sqrt(d1)), t = sH(w + 5.3), u2 = sH(w + 41.); vec3 one = mix(vec3(.84, .86, .90), vec3(1.16, 1.02, .88), u2) * (.70 + .62 * t) * mix(.52, 1.08, gap); st *= mix(vec3(1.), one, n1); }
  st *= 1. - .16 * (1. - smoothstep(.02, .3, mpp)) * smoothstep(.55, .9, sN(p * .9 + 31.)); vec3 col = st; float rough = .95, metal = 0., al = 1.;
  if (k < 1.5) {
    if (k > .5) {                                                          // a crossing: concrete panels between and beside the rails, a dark groove along each rail
      col = vec3(.083, .080, .073) * (1. + (sN(p * 1.1) - .5) * .16 + (sN(p * 26.) - .5) * .16 * n1); float gr = max(rlOne(au - (${G} - .075), .032, fu), rlOne(au - (${G} + .055), .018, fu));
      col *= 1. - .75 * gr; col *= 1. - .5 * max(rlLine(v, 2.44, .012, fv), rlOne(au - 1.52, .015, fu)); al = 1. - smoothstep(1.52 - fu, 1.54 + fu, au); if (al < .02) discard;
    } else {
      float id = floor(v / .533 + .5), h = sH(vec2(id, 3.7)), one = 1. - smoothstep(.25, .6, fv), end = 1.29 + (h - .5) * .09 * one, tie = rlLine(v + (h - .5) * .03 * one, .533, .112, fv) * rlOne(u, end, fu);
      vec3 wood = mix(vec3(.0150, .0118, .0095), vec3(.0265, .0225, .0195), mix(.5, h, one)) * (1. + (sN(vec2(u * 5., v * 38.)) - .5) * .5 * n1); tie *= 1. - .5 * n1 * smoothstep(.60, .78, s1);
      col = mix(st * (1. - .16 * (1. - smoothstep(.25, .75, au))), wood, tie); col *= mix(vec3(1.), vec3(.98, .86, .76), .55 * smoothstep(.34, .06, abs(au - ${G}))); }     // rust of the rails on ties and stones
    float rl = rlOne(au - ${G}, .036, fu), foot = rlOne(au - ${G}, .070, fu) * step(k, .5); col = mix(col, vec3(.021, .0145, .011), foot * .8); col = mix(col, vec3(.118, .112, .106), rl); rough = mix(rough, .38, rl); metal = .55 * rl;
  } else al = 1.;
  float d = distance(rW, cameraPosition); al *= 1. - smoothstep(${FAR[0]}., ${FAR[1]}., d); if (al < .01) discard; diffuseColor = vec4(col, al); rR = rough; rM = metal;
}`;
const FN = `
  float rlLine(float x, float every, float h, float w) { float a = x - w * .5, b = x + w * .5, na = floor(a / every + .5), nb = floor(b / every + .5);
    return clamp(((nb - na) * 2. * h + clamp(b - nb * every, -h, h) - clamp(a - na * every, -h, h)) / w, 0., 1.); }
  float rlOne(float d, float h, float w) { return clamp((min(d + w * .5, h) - max(d - w * .5, -h)) / w, 0., 1.); }`;

// A crossing gate with its arm up: mast, crossed boards, two red lamps with black hoods, the arm in red and white. Local axes: e = away from the road, d = the way one drives, y = up.
const GATE = 420, WHITE = [.62, .62, .60], RED = [.42, .018, .014], ALU = [.30, .305, .31], BLACK = [.012, .012, .013];
// every triangle turns its front to the side of its normal: a two-sided material lights a back face from below
const face = (P, N, I) => { for (let i = 0; i < I.length; i += 3) { const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    if ((uy * vz - uz * vy) * N[a] + (uz * vx - ux * vz) * N[a + 1] + (ux * vy - uy * vx) * N[a + 2] < 0) { const t = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = t; } } return I; };
function gateGeometry(THREE, rows) {
  const P = [], N = [], C = [], I = [];
  for (const [x, z, ang, w, fwd, moves] of rows) {
    const E = [Math.cos(ang), 0, Math.sin(ang)], D = [E[2], 0, -E[0]], Y = [0, 1, 0], mix = (a, b, u, v) => a.map((q, i) => q * u + b[i] * v);
    const put = (e, d, y) => [x + E[0] * e + D[0] * d, y, z + E[2] * e + D[2] * d];
    const box = (c, A, B, a, b, t, col) => { const T = [A[1] * B[2] - A[2] * B[1], A[2] * B[0] - A[0] * B[2], A[0] * B[1] - A[1] * B[0]]; for (const [U, V, W, u, v, h] of [[A, B, T, a, b, t], [B, T, A, b, t, a], [T, A, B, t, a, b]]) for (const s of [1, -1]) { const o = P.length / 3;
        for (const [m, n] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { for (let i = 0; i < 3; i++) P.push(c[i] + U[i] * u * m + V[i] * v * n + W[i] * h * s); N.push(W[0] * s, W[1] * s, W[2] * s); C.push(...col); }
        I.push(...(s > 0 ? [o, o + 1, o + 2, o, o + 2, o + 3] : [o, o + 2, o + 1, o, o + 3, o + 2])); } };
    const disc = (c, r, col, back) => { const o = P.length / 3, n = 12; P.push(...c); N.push(-D[0], 0, -D[2]); C.push(...col); for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2; for (let k = 0; k < 3; k++) P.push(c[k] + E[k] * Math.cos(a) * r + Y[k] * Math.sin(a) * r); N.push(-D[0], 0, -D[2]); C.push(...col); if (i) I.push(o, o + i, o + i + 1); } };
    box(put(0, 0, .06), E, Y, .42, .10, .42, [.16, .155, .145]); const n = 8, o = P.length / 3; for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2, c = Math.cos(a), k = Math.sin(a), q = mix(E, D, c, k); for (const y of [.1, 4.05]) { const g = put(c * .065, k * .065, y); P.push(...g); N.push(...q); C.push(...ALU); } if (i) I.push(o + 2 * i - 2, o + 2 * i - 1, o + 2 * i, o + 2 * i, o + 2 * i - 1, o + 2 * i + 1); }
    for (const s of [1, -1]) box(put(0, -.09 - .012 * s, 3.62), mix(E, Y, .7071, .7071 * s), mix(E, Y, -.7071 * s, .7071), .62, .115, .010, WHITE);
    box(put(0, -.08, 2.62), E, Y, .52, .03, .03, ALU); for (const s of [1, -1]) { disc(put(.40 * s, -.17, 2.62), .30, BLACK); disc(put(.40 * s, -.185, 2.62), .105, [.20, .010, .008]); box(put(.40 * s, -.13, 2.62), E, Y, .13, .13, .03, BLACK); }
    box(put(0, .02, 1.12), E, Y, .20, .33, .24, ALU); const L = Math.max(3.4, w - .4), lean = .10, A = mix(Y, E, Math.cos(lean), -Math.sin(lean)), B = mix(E, Y, Math.cos(lean), Math.sin(lean)), q0 = put(-.02, -.30, 1.12);
    if (!(TRAIN && moves)) { box(q0.map((v, i) => v - A[i] * .62), A, B, .5, .07, .05, ALU); box(q0.map((v, i) => v - A[i] * 1.0), A, B, .16, .20, .07, BLACK); for (let a = 0, i = 0; a < L; a += .42, i++) { const h = Math.min(.42, L - a) / 2; box(q0.map((v, k) => v + A[k] * (a + h)), A, B, h, .055 - .02 * a / L, .018, i & 1 ? WHITE : RED); } } }      // (where trains come the arm is drawn by train.js: it moves)
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(face(P, N, I)); g.computeBoundingSphere(); return g;
}

export function installRails({ THREE, scene, camera, redraw = () => {}, hooks = [], url = DIR + 'rails.json' }) {
  if (!RAILS) return null;
  const api = { ready: false, meshes: [], steel: [] };
  fetch(url).then((r) => { if (!r.ok) throw Error('HTTP ' + r.status); return r.json(); }).then((d) => {
    const C = new Map(), at = (x, z) => { const k = Math.floor(x / CHUNK) + ',' + Math.floor(z / CHUNK); let c = C.get(k); if (!c) C.set(k, c = { p: [], n: [], a: [], i: [], sp: [], sn: [], sc: [], si: [] }); return c; };
    // the stones: flat, the outlines of the survey
    for (const R of d.bed) { const L = R.map((r) => { const o = []; for (let i = 0; i < r.length; i += 2) o.push(new THREE.Vector2(r[i], r[i + 1])); return o; }); let f; try { f = THREE.ShapeUtils.triangulateShape(L[0], L.slice(1)); } catch { continue; }
      const all = L.flat(), c = at(all[0].x, all[0].y), v = c.p.length / 3; for (const w of all) { c.p.push(w.x, .035, w.y); c.n.push(0, 1, 0); c.a.push(0, 0, 2); }
      for (const [i, j, k] of f) { const A = all[i], B = all[j], D = all[k], up = (B.x - A.x) * (D.y - A.y) - (B.y - A.y) * (D.x - A.x) < 0; c.i.push(v + i, v + (up ? j : k), v + (up ? k : j)); } }
    // the tracks: stones up to the ties with a slope on both sides, flat plates at a crossing
    for (const [, xz, Y, K] of d.tracks) {
      const n = Y.length, px = (i) => xz[2 * i], pz = (i) => xz[2 * i + 1]; let s = 0; const N = [];
      for (let i = 0; i < n; i++) { const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), dx = px(b) - px(a), dz = pz(b) - pz(a), l = Math.hypot(dx, dz) || 1; N.push([-dz / l, dx / l]); }
      for (let i = 0; i + 1 < n; i++) {
        const L = Math.hypot(px(i + 1) - px(i), pz(i + 1) - pz(i)), k = K[i] !== '0' && K[i + 1] !== '0' ? 1 : 0, c = at(px(i), pz(i)), v = c.p.length / 3, U = k ? [-1.56, 1.56] : [-2.45, -1.55, 1.55, 2.45];
        for (const e of [0, 1]) for (const u of U) { const j = i + e, out = !k && Math.abs(u) > 2, y = Y[j] + (k ? .015 : 0); c.p.push(px(j) + N[j][0] * u, out ? (y > .4 ? y - .13 : Math.min(y, .03)) : y, pz(j) + N[j][1] * u); const t = k ? 0 : Math.abs(u) > 1 ? Math.sign(u) * .16 : 0; c.n.push(N[j][0] * t, .987, N[j][1] * t); c.a.push(u, s + e * L, k); }
        const w = U.length; for (let m = 0; m + 1 < w; m++) c.i.push(v + m, v + w + m, v + m + 1, v + m + 1, v + w + m, v + w + m + 1);
        // the steel: head and web of both rails, only near the eye
        for (const g of [-G, G]) { const b = c.sp.length / 3; for (const e of [0, 1]) { const j = i + e, h = K[j] === '0' ? .16 : .004, y = Y[j] + (K[j] === '0' ? 0 : .015); for (const [o, r, nn, tone] of [[-.036, h, -1, 0], [-.036, h, 0, 1], [.036, h, 0, 1], [.036, h, 1, 0], [-.036, 0, -1, 0], [.036, 0, 1, 0]]) {
            c.sp.push(px(j) + N[j][0] * (g + o), y + r, pz(j) + N[j][1] * (g + o)); c.sn.push(N[j][0] * nn, nn ? 0 : 1, N[j][1] * nn); c.sc.push(...(tone ? [.118, .112, .106] : [.030, .0205, .0155])); } }
          c.si.push(b + 1, b + 7, b + 2, b + 2, b + 7, b + 8); if (!k) c.si.push(b + 4, b + 10, b, b, b + 10, b + 6, b + 3, b + 9, b + 5, b + 5, b + 9, b + 11); }
        s += L; } }
    const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .95, metalness: 0, transparent: true, depthWrite: true, side: THREE.DoubleSide, forceSinglePass: true });
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aR; varying vec3 rW, rA;').replace('#include <begin_vertex>', '#include <begin_vertex>\nrW = (modelMatrix * vec4(position, 1.)).xyz; rA = aR;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 rW, rA; float rR, rM;${NOISE}${FN}`).replace('#include <color_fragment>', '#include <color_fragment>' + MAIN)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = rR;').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = rM;');
    };
    m.customProgramCacheKey = () => 'opus-rails-1'; for (const h of hooks) if (h) h(m);
    const steel = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .42, metalness: .5, side: THREE.DoubleSide });
    const mk = (p, n, a, i, size, name) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute(name, new THREE.Float32BufferAttribute(a, size)); g.setIndex(face(p, n, i)); g.computeBoundingSphere(); return g; };
    for (const c of C.values()) {
      if (c.i.length) { const o = new THREE.Mesh(mk(c.p, c.n, c.a, c.i, 3, 'aR'), m); o.name = 'opus rails'; o.renderOrder = 1.05; o.receiveShadow = true; o.matrixAutoUpdate = false; scene.add(o); api.meshes.push(o); }
      if (c.si.length) { const o = new THREE.Mesh(mk(c.sp, c.sn, c.sc, c.si, 3, 'color'), steel); o.name = 'opus rail steel'; o.receiveShadow = true; o.matrixAutoUpdate = false; o.visible = false; scene.add(o); api.steel.push(o); } }
    // the crossing gates, two of a crossing in one piece
    const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .55, metalness: 0, side: THREE.DoubleSide }), gates = d.gates || [];
    for (let i = 0; i < gates.length; i += 2) { const o = new THREE.Mesh(gateGeometry(THREE, gates.slice(i, i + 2)), paint); o.name = 'opus rail gate'; o.castShadow = o.receiveShadow = true; o.matrixAutoUpdate = false; o.visible = false; o.userData.reach = GATE; scene.add(o); api.steel.push(o); }
    let ex = 1e9, ez = 1e9; api.tick = () => { const e = camera?.position; if (!e || Math.hypot(e.x - ex, e.z - ez) < 4) return; ex = e.x; ez = e.z; for (const o of api.steel) { const b = o.geometry.boundingSphere; o.visible = Math.hypot(b.center.x - e.x, b.center.y - e.y, b.center.z - e.z) < (o.userData.reach || NEAR) + b.radius; } };
    for (const o of api.meshes) o.onBeforeRender = api.tick;                   // (a piece in view asks which steel is near; the answer counts from the next picture on)
    api.ready = true; api.tick(); redraw();
  }).catch((e) => console.warn('[opus rails]', e.message));
  return api;
}
