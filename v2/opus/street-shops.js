// Shopfronts for street walls that had none (Claude Opus 5.6, 2026-12-22). ?opus=1
// Which wall gets one is decided offline from the building models themselves (lanes/street/work/shops.py): a street wall of a shop,
// office or mixed building whose ground floor is mostly blank. Here each front is built from real-size parts: brick or stone piers,
// a base under the glass, frames and transoms, doors, a sign band with a name, awnings or a steel canopy, and lit rooms behind glass.
//   street-shops.json   [x0, z0, x1, z1, outward side, height cm, seed, kind (0 shop, 1 lobby, 2 signs only), wall colour rgb, names]
// Fronts are merged per 128 m cell (one opaque mesh, one glass mesh, one sign mesh) and live only within REACH of the camera.
import { STREET, NOISE } from './street-base.js';
import { drawnOnce } from './letgo.js';
const DIR = new URL('./', import.meta.url).href, CELL = 128, REACH = 420, TOP = 330;
const INK = { black: [.020, .021, .023], bronze: [.045, .035, .027], steel: [.20, .205, .21], white: [.46, .455, .43], green: [.024, .062, .044], navy: [.022, .038, .082], red: [.17, .026, .020], teal: [.025, .085, .088], ochre: [.26, .145, .035], wood: [.140, .082, .044], stone: [.26, .24, .205], brick: [.155, .058, .036], brown: [.105, .056, .034], buff: [.255, .175, .105], char: [.050, .050, .052], cream: [.40, .36, .28] };
const pick = (a, r) => a[Math.min(a.length - 1, Math.floor(r * a.length))];
const WORDS = ['CAFE', 'MARKET', 'BOOKS', 'TACOS', 'BARBER', 'VINTAGE', 'BICYCLES', 'PHARMACY', 'BAKERY', 'PIZZA', 'NOODLES', 'COFFEE', 'RECORDS', 'FLOWERS', 'OPTICAL', 'CLEANERS', 'TAILOR', 'DELI', 'GRILL', 'SALON', 'YOGA', 'GALLERY', 'TOYS', 'HARDWARE', 'NAILS', 'THAI KITCHEN', 'ICE CREAM', 'PRINT SHOP', 'TAPROOM', 'WINE BAR', 'DENTAL', 'FITNESS', 'PET SUPPLY', 'THREADS', 'STUDIO', 'GUITARS', 'SHOE REPAIR', 'CAMERAS', 'TEA HOUSE', 'BURGERS', 'SANDWICHES', 'PLANTS', 'EYEWEAR', 'BBQ', 'SUSHI', 'FRAMES', 'COMICS', 'GIFTS'];
const FONTS = [['700 $px Georgia, serif', 0], ['600 $px "Segoe UI", Arial, sans-serif', .08], ['900 $px "Arial Black", Arial, sans-serif', 0], ['400 $px "Trebuchet MS", sans-serif', .12], ['italic 700 $px Georgia, serif', 0], ['700 $px "Courier New", monospace', 0], ['300 $px "Segoe UI Light", "Segoe UI", sans-serif', .2], ['700 $px "Palatino Linotype", serif', .04], ['400 $px Impact, sans-serif', .05]];
const rnd = (s) => { let a = s >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

const ROOM = `
  // the room behind the glass: one ray per pixel to its back wall, floor, ceiling or sides, then a counter or display in front of it
  vec3 sRoom(vec2 at, vec3 dir, float W, float seed, float kind, float mpp, out float lamp) {
    float D = 4.2 + 3.2 * fract(seed * 7.13), H = 3.35, n = max(dir.z, .16), kx = dir.x / n, ky = dir.y / n; lamp = 0.;
    float dy = ky > 0. ? (H - at.y) / max(ky, 1e-4) : (.03 - at.y) / min(ky, -1e-4), dx = kx > 0. ? (W - at.x) / max(kx, 1e-4) : -at.x / min(kx, -1e-4), d = min(D, min(dy, dx));
    vec3 p = vec3(at + vec2(kx, ky) * d, d); float px = mpp * (1. + d * .5) / n; vec3 c;
    vec3 wall = mix(vec3(.30, .25, .19), mix(vec3(.10, .13, .14), vec3(.34, .33, .30), step(.5, fract(seed * 3.7))), step(.45, fract(seed * 5.1)));
    float fade = 1. - smoothstep(.03, .14, px);
    if (d >= D - .001) {
      c = wall * (.60 + .40 * smoothstep(0., 2.6, p.y));
      if (kind < .5) {
        float bay = floor(p.x / 1.25), sh = sLine(p.y - .25, .42, .022), up = sLine(p.x, 1.25, .035);                      // shelves with goods
        vec2 g = vec2(p.x / .17, (p.y - .25) / .42); float hh = sH(floor(g) + seed * 91.), top = .42 + .5 * hh; vec3 good = .10 + .34 * vec3(sH(floor(g) + 1.7 + seed), sH(floor(g) + 5.1), sH(floor(g) + 8.3 + seed)); good = mix(vec3(dot(good, vec3(.36))) * vec3(1.06, 1., .90), good, .34);
        vec3 s = mix(vec3(.045, .038, .032), good, step(fract(g.y), top) * fade + .45 * (1. - fade)); s = mix(s, wall * .5, max(sh, up)); c = mix(c, s, step(p.y, 2.35) * step(.3, sH(vec2(bay, seed * 13.)))); lamp += .10 * (1. - smoothstep(.0, .5, abs(p.y - 2.55)));
      } else if (kind < 1.5) {
        float menu = step(abs(p.y - 2.15), .38) * step(.10, fract(p.x / 1.6)) , ln = sLine(p.y, .13, .018) * step(fract(p.x / 1.6), .8) * fade; c = mix(c, vec3(.018, .019, .018) + ln * vec3(.5, .46, .38), menu); c = mix(c, vec3(.13, .075, .04), step(p.y, 1.05)); lamp += .07 * step(abs(p.y - 1.08), .03);
      } else { float slat = sLine(p.x, .16, .02) * fade; c = mix(vec3(.17, .10, .06), vec3(.36, .33, .29), step(.5, fract(seed * 11.3))) * (1. - .5 * slat) * (.55 + .5 * smoothstep(0., 3., p.y)); float art = step(abs(fract(p.x / 5.3) - .5), .16) * step(abs(p.y - 1.75), .55); c = mix(c, .08 + .30 * vec3(sN(p.xy * 2.1 + seed * 9.), sN(p.xy * 1.7 + 4.), sN(p.xy * 2.9 + 8.)), art); }
    } else if (d >= dy - .001 && ky > 0.) { c = vec3(.10, .095, .085); float r = sLine(p.z - .9, 1.9, .10) * step(.22, abs(fract(p.x / 2.4) - .5)); lamp += r * 1.15; }
    else if (d >= dy - .001) { float t = max(sLine(p.x, .6, .006), sLine(p.z, .6, .006)) * fade; c = mix(vec3(.18, .165, .14), vec3(.15, .088, .05), step(.6, fract(seed * 17.9))) * (1. - .4 * t) * (.55 + .6 * exp(-p.z * .7)); }
    else c = wall * (.45 + .30 * smoothstep(0., 2.6, p.y)) * (1. - .25 * step(abs(p.y - 1.5), .7) * step(.35, fract(p.z / 1.3)));
    // in front of that: tables and chairs, racks, a counter; then the window display itself
    for (int i = 0; i < 2; i++) { float z = i == 0 ? 2.3 + fract(seed * 23.) : .55; if (d < z) continue; vec2 q = at + vec2(kx, ky) * z; float pw = max(mpp * (1. + z * .5) / n, .004); float m = 0.; vec3 k = vec3(.03);
      float id = floor(q.x / 1.45), r = sH(vec2(id, seed * 57. + float(i) * 7.)), u = (fract(q.x / 1.45) - .5) * 1.45;
      if (i == 0) { float tb = step(abs(u), .42) * step(abs(q.y - .74), .03), lg = step(abs(u), .03) * step(q.y, .74), ch = step(abs(abs(u) - .55), .035) * step(q.y, .92) + step(abs(abs(u) - .45), .14) * step(abs(q.y - .46), .025); m = clamp(tb + lg + ch, 0., 1.) * step(.25, r); k = tb > 0. ? vec3(.24, .15, .085) : vec3(.045, .038, .032);
        float pend = step(length(vec2(u, q.y - 2.35)), .11); lamp += pend * .9 * step(kind, 1.6); m *= 1. - pend; if (kind < .5) { float rail = step(abs(q.y - 1.45), .02) * step(abs(u), .55), cl = step(abs(u), .5) * step(abs(q.y - 1.0), .43); k = cl > 0. ? (.05 + .22 * sH(vec2(floor(q.x / .09), 1.))) * mix(vec3(1.), vec3(sH(vec2(floor(q.x / .27), 2.)), sH(vec2(floor(q.x / .27), 3.)), sH(vec2(floor(q.x / .27), 4.))) * 1.5, .38) : vec3(.10); m = max(rail, cl) * step(.35, r); } }
      else if (kind < 1.6) { float box = step(abs(u), .22 + .2 * r) * step(q.y, .62 + .35 * r) , pl = step(length((q - vec2((id + .5) * 1.45, 1.12 + .25 * r)) * vec2(1., .8)) + .16 * (sN(q * 11.) - .5) + .07 * (sN(q * 31.) - .5), .25); m = max(box, pl * step(r, .34)) * step(.28, fract(r * 7.7)); k = pl > box ? vec3(.030, .060, .022) * (.6 + .8 * sN(q * 23.)) : mix(vec3(.26, .22, .17), vec3(.05, .07, .085), step(.5, fract(r * 5.3))); }
      m *= 1. - smoothstep(.10, .30, pw); c = mix(c, k * (.55 + .45 * smoothstep(0., 1.4, q.y)), m); lamp *= 1. - .85 * m * step(d, 99.) * step(.5, float(i == 1)); }
    return c; }`;

function materials(THREE) {
  const opaque = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .74, side: THREE.DoubleSide });
  opaque.onBeforeCompile = (s) => {                                                        // aM: 0 painted, 1 brick, 2 canvas awning, 3 rough stone
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aM; varying vec4 vM; varying vec3 vSP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvM = aM; vSP = (modelMatrix * vec4(position, 1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec4 vM; varying vec3 vSP;${NOISE}`).replace('#include <color_fragment>', `#include <color_fragment>
      { float u = vM.y, y = vM.z, px = max(length(vec2(dFdx(u), dFdy(u))), length(vec2(dFdx(y), dFdy(y)))), near = 1. - smoothstep(.012, .05, px); vec3 c = diffuseColor.rgb;
        if (vM.x > .5 && vM.x < 1.5) { float row = floor(y / .0762), uu = u + .1016 * mod(row, 2.); vec2 b = vec2(floor(uu / .2032), row); float j = max(sLine(y, .0762, .0055), sLine(uu, .2032, .0055)); c *= mix(1., .78 + .44 * sH(b + vM.w), near); c = mix(c, mix(c, vec3(.21, .195, .17), .62), j * mix(.5, 1., near)); }
        else if (vM.x > 1.5 && vM.x < 2.5) { float w = step(.5, vM.w) * (1. - smoothstep(.08, .25, px)); float st = step(.5, fract(u / .44)); c = mix(c, mix(c * (step(.5, vM.w) * -.18 + 1.), vec3(.42, .40, .355), st), w); c *= .90 + .14 * sN(vec2(u * 3., y * 9.)); }
        else if (vM.x > 2.5) { float j = max(sLine(y, .40, .005), sLine(u + .3 * mod(floor(y / .40), 2.), .80, .005)); c *= (1. - .45 * j) * (.84 + .28 * sN(vec2(u, y) * 6.)); }
        c *= .93 + .10 * sN(vSP.xz * .7 + vSP.y); c *= .72 + .28 * smoothstep(0., .35, vSP.y); diffuseColor.rgb = c; }`); };
  opaque.customProgramCacheKey = () => 'opus-shops-o1';
  const glass = new THREE.MeshStandardMaterial({ color: '#0b0d0e', roughness: .07, metalness: 0, side: THREE.DoubleSide }); glass.name = 'shop pane';
  glass.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aG; attribute vec4 aT; varying vec4 vG; varying vec4 vT; varying vec3 vSP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvG = aG; vT = aT; vSP = (modelMatrix * vec4(position, 1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec4 vG; varying vec4 vT; varying vec3 vSP;${NOISE}${ROOM}`).replace('#include <aomap_fragment>', `
      { vec3 e = normalize(vSP - cameraPosition); vec3 dir = vec3(dot(e.xz, vT.xy), e.y, abs(dot(e.xz, vec2(vT.y, -vT.x)))); float mpp = max(length(dFdx(vSP)), length(dFdy(vSP))), lamp, far = smoothstep(.10, .32, mpp);
        vec3 room = far < 1. ? sRoom(vG.xy, dir, vG.z, vG.w, vT.z, mpp, lamp) : vec3(0.); if (far >= 1.) lamp = 0.; room = mix(room * .46 + vec3(1., .84, .64) * lamp * .62, vec3(.052, .047, .040), far);
        float day = .27;
        #if NUM_DIR_LIGHTS > 0
          day += .73 * smoothstep(.01, 1.2, length(directionalLights[0].color));
        #endif
        float see = smoothstep(.02, .55, dir.z); reflectedLight.directDiffuse *= .3; reflectedLight.indirectDiffuse *= .4; float az = atan(e.x, e.z) * 11., sky = .09 + .13 * sH(vec2(floor(az), 3.)) + .05 * sH(vec2(floor(az * 2.7), 5.));   // the houses across the street stand in the lower part of the reflection
        reflectedLight.indirectSpecular *= mix(.30, 1.05, smoothstep(sky, sky + .02, e.y));
        #ifdef V2_SHOP_NIGHT
          vec3 nsN = vec3(vT.y, 0., -vT.x); if (dot(nsN, e) > 0.) nsN = -nsN; vec4 nsL = v2shopLight(v2shopId(vSP, nsN)); room = mix(room, vec3(.10, .085, .07), .25) * nsL.rgb * nsL.w * 4.2;
        #endif
        totalEmissiveRadiance += room * see * v2NightRadiance * (.62 + .50 * day); }
      #include <aomap_fragment>`); };
  glass.customProgramCacheKey = () => 'opus-shops-g2';
  const sign = () => { const m = new THREE.MeshStandardMaterial({ roughness: .6, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 }); m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aInk; varying vec3 vInk;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvInk = aInk;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vInk;').replace('#include <map_fragment>', 'diffuseColor.rgb = vInk; diffuseColor.a = smoothstep(.30, .62, texture2D(map, vMapUv).r); if (diffuseColor.a < .01) discard;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n#ifdef V2_SHOP_NIGHT\ntotalEmissiveRadiance += (vInk * 1.5 + .06) * v2NightRadiance;\n#endif'); }; m.customProgramCacheKey = () => 'opus-shops-s1'; return m; };
  return { opaque, glass, sign };
}

// one cell's fronts -> geometry
function build(THREE, fronts, MAT) {
  const O = { p: [], n: [], c: [], m: [], x: [] }, G = { p: [], n: [], g: [], t: [], x: [] }, L = [];
  for (const F of fronts) {
    const [x0, z0, x1, z1, side, hc, seed, kind, wr, wg, wb, names] = F, len = Math.hypot(x1 - x0, z1 - z0), tx = (x1 - x0) / len, tz = (z1 - z0) / len, nx = -tz * side, nz = tx * side, H = hc / 100, R = rnd(seed), wall = [wr / 255, wg / 255, wb / 255];
    const at = (u, y, o) => [x0 + tx * u + nx * o, y, z0 + tz * u + nz * o];
    const face = (B, P, nr, extra) => { const o = B.p.length / 3; for (const q of P) { B.p.push(...q); B.n.push(...nr); } extra(o); B.x.push(o, o + 1, o + 2, o, o + 2, o + 3); };
    const N3 = [nx, 0, nz], T3 = [tx, 0, tz], U3 = [0, 1, 0], D3 = [0, -1, 0], neg = (a) => a.map((q) => -q);
    const box = (a, b, y0, y1, o0, o1, c, mat = 0, w = 0) => {                            // a..b along the wall, y0..y1, o0..o1 out of the wall
      const q = (u, y, o) => at(u, y, o), put = (P, nr, uv) => face(O, P, nr, () => { for (const t of uv) { O.c.push(...c); O.m.push(mat, t[0], t[1], w); } });
      put([q(a, y0, o1), q(b, y0, o1), q(b, y1, o1), q(a, y1, o1)], N3, [[a, y0], [b, y0], [b, y1], [a, y1]]);
      put([q(a, y0, o0), q(a, y0, o1), q(a, y1, o1), q(a, y1, o0)], neg(T3), [[o0, y0], [o1, y0], [o1, y1], [o0, y1]]); put([q(b, y0, o1), q(b, y0, o0), q(b, y1, o0), q(b, y1, o1)], T3, [[o1, y0], [o0, y0], [o0, y1], [o1, y1]]);
      put([q(a, y1, o1), q(b, y1, o1), q(b, y1, o0), q(a, y1, o0)], U3, [[a, o1], [b, o1], [b, o0], [a, o0]]); if (y0 > .2) put([q(a, y0, o0), q(b, y0, o0), q(b, y0, o1), q(a, y0, o1)], D3, [[a, o0], [b, o0], [b, o1], [a, o1]]); };
    const slope = (a, b, yT, oT, yB, oB, c, mat, w) => { const dy = yT - yB, dz = oB - oT, l = Math.hypot(dy, dz), nr = [nx * dy / l, dz / l, nz * dy / l]; face(O, [at(a, yB, oB), at(b, yB, oB), at(b, yT, oT), at(a, yT, oT)], nr, () => { for (const t of [[a, 0], [b, 0], [b, l], [a, l]]) { O.c.push(...c); O.m.push(mat, t[0], t[1], w); } });
      for (const [u, s] of [[a, -1], [b, 1]]) { const o = O.p.length / 3; O.p.push(...at(u, yB, oB), ...at(u, yT, oT), ...at(u, yB, oT)); for (let i = 0; i < 3; i++) { O.n.push(tx * s, 0, tz * s); O.c.push(...c); O.m.push(mat, a, i * .3, 0); } O.x.push(o, o + 1, o + 2); } };
    const pane = (a, b, y0, y1, o, uA, W, s, room) => face(G, [at(a, y0, o), at(b, y0, o), at(b, y1, o), at(a, y1, o)], N3, () => { for (const [u, y] of [[a, y0], [b, y0], [b, y1], [a, y1]]) { G.g.push(u - uA, y, W, s); G.t.push(tx, tz, room, 0); } });
    const text = (word, font, u0, u1, y0, y1, o, ink, blade = 0) => L.push({ word, font, P: blade ? null : [at(u0, y0, o), at(u1, y0, o), at(u1, y1, o), at(u0, y1, o)], u0, u1, y0, y1, o, at, N3, T3, ink, blade });
    const bright = (wall[0] + wall[1] + wall[2]) / 3;
    const pierStyle = R(), pierC = pierStyle < .42 ? wall : pierStyle < .64 ? pick([INK.brick, INK.brown, INK.buff], R()) : pierStyle < .82 ? INK.stone : pick([INK.char, INK.cream, INK.wood], R()), pierM = pierStyle < .42 ? (wall[0] > wall[2] * 1.5 && bright < .24 ? 1 : 0) : pierStyle < .64 ? 1 : pierStyle < .82 ? 3 : 0, brickW = R() * 40;
    const nU = Math.max(1, Math.round(len / (kind === 1 ? 9.5 : 6.4 + R() * 2.2))), U = len / nU, pw = kind === 1 ? .34 : .38 + .22 * R();
    if (kind === 2) {                                                                       // already glazed: only a hanging sign, low enough to stay under the awning these shops have (its underside is near 2.9 m)
      for (let i = 0; i < nU; i++) { if (R() > .6) continue; const u = (i + .5) * U, c = pick([INK.black, INK.green, INK.navy, INK.red, INK.wood, INK.white], R()), ink = c === INK.white ? INK.black : INK.cream; box(u - .03, u + .03, 2.34, 2.80, .12, .95, c); box(u - .015, u + .015, 2.82, 2.85, 0, 1.0, INK.black); text(names?.[i] || pick(WORDS, R()), pick(FONTS, R()), u, .16, 2.41, 2.73, .91, ink, 1); }
      continue; }
    const top = H, head = Math.min(top - (kind === 1 ? .35 : .85), kind === 1 ? 3.7 : 3.05), trans = Math.min(2.42, head - .35), capC = R() < .5 ? pierC.map((v) => v * .8) : INK.char;
    box(0, len, top - .10, top + .04, 0, .34, capC); if (R() < .5) box(0, len, top - .22, top - .10, 0, .26, capC);             // cornice
    for (let i = 0; i <= nU; i++) { const u = Math.min(len - pw / 2, Math.max(pw / 2, i * U)); box(u - pw / 2, u + pw / 2, 0, top - .10, 0, .24, pierC, pierM, brickW); box(u - pw / 2 - .025, u + pw / 2 + .025, 0, .34, 0, .27, pierM === 1 ? INK.stone : pierC.map((v) => v * .72), pierM === 1 ? 3 : 0); }
    const same = R() < .35, base = R();
    for (let i = 0; i < nU; i++) {
      const Q = same ? rnd(seed + 5) : R, a = Math.max(pw, i * U + pw / 2), b = Math.min(len - pw, (i + 1) * U - pw / 2), w = b - a; if (w < 1.6) continue; const s = R(), room = kind === 1 ? 2 : pick([0, 0, 1, 1, 1.7], R());
      const frame = pick([INK.black, INK.black, INK.bronze, INK.bronze, INK.steel, INK.white, INK.green, INK.char], Q()), band = kind === 1 ? pierC : pick([INK.black, INK.green, INK.navy, INK.red, INK.teal, INK.ochre, INK.wood, INK.cream, INK.char, INK.white, INK.bronze, wall], Q()), bulk = kind === 1 ? .12 : pick([.12, .42, .52, .62], Q()), bc = Q() < .4 ? frame : Q() < .5 ? band : pierC;
      // fascia with the name
      box(a, b, head, top - .10, 0, .12, band, 0); if (kind !== 1) { box(a, b, head, head + .05, .12, .17, frame); box(a, b, top - .19, top - .14, .12, .16, frame); }
      const lum = band[0] * .3 + band[1] * .6 + band[2] * .1, ink = lum > .20 ? pick([INK.black, INK.navy, INK.red, INK.green], Q()) : pick([INK.cream, INK.cream, INK.white, INK.ochre], Q()), sh = Math.min(.46, top - head - .30);
      const word = (names && names[i]) || (kind === 1 ? (i === (nU >> 1) ? String(100 + Math.floor(R() * 890)) : '') : pick(WORDS, R())); if (word && sh > .16) text(word, pick(FONTS, Q()), a + .15, b - .15, head + .12, head + .12 + sh, .128, ink);
      // glass between frames, with the door in one bay
      const n = Math.max(2, Math.round(w / (kind === 1 ? 1.5 : 1.75))), bw = w / n, door = kind === 1 ? (i === (nU >> 1) ? (n >> 1) : -1) : Math.floor(R() * n), g = .05, f = .032;
      pane(a, b, bulk, head, g, a, w, s, room);
      for (let j = 0; j < n; j++) { const l = a + j * bw, r = l + bw;
        if (j === door) { const dw = Math.min(bw, 1.9), m = (l + r) / 2, dl = m - dw / 2, dr = m + dw / 2, two = dw > 1.45; pane(l, r, .02, bulk, g, a, w, s, room);
          box(dl - .035, dl + .035, 0, head, g, .13, frame); box(dr - .035, dr + .035, 0, head, g, .13, frame); box(dl, dr, 2.12, 2.20, g, .13, frame);
          for (const [p, q] of two ? [[dl, m], [m, dr]] : [[dl, dr]]) { box(p + .02, p + .085, .02, 2.12, g, .10, frame); box(q - .085, q - .02, .02, 2.12, g, .10, frame); box(p + .02, q - .02, .02, .26, g, .10, frame); box(p + .02, q - .02, 2.02, 2.12, g, .10, frame); const hx = two ? (p === dl ? q - .13 : p + .13) : q - .13; box(hx - .014, hx + .014, .82, 1.32, .10, .16, INK.steel); }
          if (bw - dw > .3) { box(l, dl, 0, bulk, 0, .11, bc); box(dr, r, 0, bulk, 0, .11, bc); } }
        else { box(l, r, 0, bulk, 0, .11, bc, 0); if (bulk > .3) box(l, r, bulk - .04, bulk + .03, .11, .17, frame); }
        if (j) box(l - f, l + f, bulk * (j === door || j === door + 1 ? 0 : 1), head, g, .13, frame); if (j !== door) box(l, r, trans - f, trans + f, g, .12, frame); }
      box(a, a + .06, 0, head, g, .13, frame); box(b - .06, b, 0, head, g, .13, frame); box(a, b, head - .07, head, g, .14, frame);
      // shade
      const k = Q();
      if (kind === 1) { if (door >= 0) { const m = a + (door + .5) * bw, hw = Math.min(w / 2, 2.4); box(m - hw, m + hw, head - .55, head - .38, .13, 1.9, INK.char); } }
      else if (k < .46) { const c = pick([INK.black, INK.green, INK.navy, INK.red, INK.char, INK.teal, INK.cream, INK.ochre], Q()), st = Q() < .28 ? 1 : 0, d = 1.05 + .45 * Q(), y = head + .04; slope(a + .04, b - .04, y, .14, y - .62, d, c, 2, st); box(a + .04, b - .04, y - .82, y - .62, d - .012, d, c, 2, st); }
      else if (k < .68) { const d = 1.3 + .5 * Q(); box(a, b, head - .02, head + .12, .12, d, frame === INK.white ? INK.steel : frame); for (const u of [a + .3, b - .3]) box(u - .012, u + .012, head + .12, head + .16, .12, d - .1, INK.steel); }
      else if (k < .84) for (let j = 0; j < 3; j++) { const u = a + w * (j + .5) / 3; box(u - .012, u + .012, top - .16, top - .13, .12, .52, INK.black); box(u - .09, u + .09, top - .26, top - .16, .42, .60, INK.black); }
      if (kind === 0 && R() < .34) { const u = i * U + (i ? 0 : pw / 2), c = R() < .5 ? band : pick([INK.black, INK.white, INK.red, INK.navy], R()), l2 = c[1] > .2; box(u - .035, u + .035, 2.62, 3.22, .34, 1.06, c); box(u - .015, u + .015, 3.25, 3.29, .2, 1.1, INK.black); text(word || pick(WORDS, R()), FONTS[1], u, .38, 2.72, 3.12, 1.02, l2 ? INK.black : INK.cream, 1); }
      if (kind === 0 && R() < .3) box(a + .02, b - .02, .001, .02, .13, .75, [.03, .03, .03]);                              // door mat, darker threshold
    }
  }
  const out = [], geo = (B, at2) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(B.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(B.n, 3)); for (const [k, d, n] of at2) g.setAttribute(k, new THREE.Float32BufferAttribute(d, n)); g.setIndex(B.x); g.computeBoundingSphere(); return g; };
  if (O.x.length) { const m = new THREE.Mesh(geo(O, [['color', O.c, 3], ['aM', O.m, 4]]), MAT.opaque); m.castShadow = m.receiveShadow = true; m.name = 'opus shop parts'; out.push(m); }
  if (G.x.length) { const m = new THREE.Mesh(geo(G, [['aG', G.g, 4], ['aT', G.t, 4]]), MAT.glass); m.name = 'opus shop glass'; m.receiveShadow = true; out.push(m); }
  if (L.length) {
    const RH = 48, W = 1024, cols = 2, cw = W / cols, rows = Math.ceil(L.length / cols), h = Math.max(64, 2 ** Math.ceil(Math.log2(rows * RH))), cv = document.createElement('canvas'); cv.width = W; cv.height = h; const x = cv.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, W, h); x.fillStyle = '#fff'; x.textBaseline = 'middle'; x.textAlign = 'center';
    const B = { p: [], n: [], u: [], i: [], x: [] };
    L.forEach((s, i) => { const cx = (i % cols) * cw, cy = Math.floor(i / cols) * RH; let px = 36; x.font = s.font[0].replace('$px', px + 'px'); try { x.letterSpacing = (s.font[1] * px) + 'px'; } catch { } let tw = x.measureText(s.word).width + 8; if (tw > cw - 8) { px *= (cw - 8) / tw; x.font = s.font[0].replace('$px', px + 'px'); try { x.letterSpacing = (s.font[1] * px) + 'px'; } catch { } tw = x.measureText(s.word).width + 8; } x.fillText(s.word, cx + cw / 2, cy + RH / 2 + 1);
      const asp = tw / (RH - 4), a0 = (cx + cw / 2 - tw / 2) / W, a1 = (cx + cw / 2 + tw / 2) / W, b1 = 1 - (cy + 2) / h, b0 = 1 - (cy + RH - 2) / h, q = (P, n, r) => { const o = B.p.length / 3; for (const v of P) { B.p.push(...v); B.n.push(...n); B.i.push(...s.ink); } B.u.push(...(r ? [a1, b0, a0, b0, a0, b1, a1, b1] : [a0, b0, a1, b0, a1, b1, a0, b1])); B.x.push(o, o + 1, o + 2, o, o + 2, o + 3); };
      if (!s.blade) { let hh = s.y1 - s.y0, ww = hh * asp; const mx = s.u1 - s.u0; if (ww > mx) { hh *= mx / ww; ww = mx; } ww = Math.min(ww, mx); const m = (s.u0 + s.u1) / 2, y = (s.y0 + s.y1) / 2, flip = (s.T3[0] * s.N3[2] - s.T3[2] * s.N3[0]) < 0; q([s.at(m - ww / 2, y - hh / 2, s.o), s.at(m + ww / 2, y - hh / 2, s.o), s.at(m + ww / 2, y + hh / 2, s.o), s.at(m - ww / 2, y + hh / 2, s.o)], s.N3, flip); }
      else { const l = s.o - s.u1; let hh = s.y1 - s.y0, ww = hh * asp; if (ww > l) { hh *= l / ww; ww = l; } const m = (s.o + s.u1) / 2 , y = (s.y0 + s.y1) / 2; for (const d of [-1, 1]) { const n = [s.T3[0] * d, 0, s.T3[2] * d], P = [s.at(s.u0 + d * .040, y - hh / 2, m - ww / 2), s.at(s.u0 + d * .040, y - hh / 2, m + ww / 2), s.at(s.u0 + d * .040, y + hh / 2, m + ww / 2), s.at(s.u0 + d * .040, y + hh / 2, m - ww / 2)]; const e = [P[1][0] - P[0][0], P[1][2] - P[0][2]]; q(P, n, (e[0] * n[2] - e[1] * n[0]) < 0); } } });
    const t = drawnOnce(new THREE.CanvasTexture(cv)); t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; const mt = MAT.sign(); mt.map = t; mt.side = THREE.DoubleSide; const m = new THREE.Mesh(geo(B, [['uv', B.u, 2], ['aInk', B.i, 3]]), mt); m.name = 'opus shop signs'; m.receiveShadow = true; m.renderOrder = 1.2; out.push(m); }
  return out;
}

export function installStreetShops({ THREE, scene, camera, redraw, file = 'street-shops.json' }) {
  if (!STREET || new URLSearchParams(location.search).get('shops') === '0') return null;
  const root = new THREE.Group(); root.name = 'opus street shops'; root.matrixAutoUpdate = false; scene.add(root); const MAT = materials(THREE), cells = new Map(), live = new Map(); let ready = false, last = '';
  fetch(DIR + file).then((r) => { if (!r.ok) throw Error('HTTP ' + r.status); return r.json(); }).then((d) => { for (const f of d.fronts) { const k = Math.floor((f[0] + f[2]) / 2 / CELL) + '_' + Math.floor((f[1] + f[3]) / 2 / CELL); let a = cells.get(k); if (!a) cells.set(k, a = []); a.push(f); } ready = true; redraw(); }).catch((e) => console.warn('[opus shops]', e.message));
  function update() {
    if (!ready) return; const c = camera.position; root.visible = c.y < TOP; if (!root.visible) return; const key = Math.round(c.x / 16) + ',' + Math.round(c.z / 16); if (key === last) return;
    const r = Math.ceil(REACH / CELL), i0 = Math.floor(c.x / CELL), j0 = Math.floor(c.z / CELL), want = []; for (const s of live.values()) s.seen = false;
    for (let i = i0 - r; i <= i0 + r; i++) for (let j = j0 - r; j <= j0 + r; j++) { const k = i + '_' + j; if (!cells.has(k)) continue; const d = Math.hypot((i + .5) * CELL - c.x, (j + .5) * CELL - c.z); if (d > REACH + 70) continue; const s = live.get(k); if (s) s.seen = true; else want.push([d, k]); }
    want.sort((a, b) => a[0] - b[0]); for (const [, k] of want.slice(0, 3)) { const m = build(THREE, cells.get(k), MAT); for (const o of m) { o.matrixAutoUpdate = false; root.add(o); } live.set(k, { m, seen: true }); }
    if (want.length > 3) redraw(); else last = key;
    for (const [k, s] of live) { for (const o of s.m) o.visible = s.seen; if (!s.seen && live.size > 60) { for (const o of s.m) { root.remove(o); o.geometry.dispose(); if (o.material.map) { o.material.map.dispose(); o.material.dispose(); } } live.delete(k); } }
  }
  const prev = scene.onBeforeRender; scene.onBeforeRender = function (r, s, cam, target) { prev.call(this, r, s, cam, target); if (!target && cam === camera) update(); };
  return { root, stats: () => ({ cells: live.size }) };
}
