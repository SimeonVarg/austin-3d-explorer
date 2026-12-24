// The wall and window shaders (Claude Opus 5.6, "walls"). Everything is drawn in metres on the survey's own pieces.
// No shimmer: every line and joint is the exact average over the pixel (wlLine: a box filter over the pixel's width), and its
// contrast is gone before two lines share a pixel; what is left far away is the wall's true mean colour.
import { LOW, lowRgb } from './walls-palette.js';
const f = (v) => Number(v).toFixed(5), v3 = (c) => `vec3(${c.map(f).join(',')})`;

export const VERT_DECL = `
attribute vec4 wA, wB, wC, wD;
varying vec2 wlP;
flat varying vec4 wlA, wlB, wlC, wlD;
`;
export const VERT = `
  wlP = wA.xy * .01; wlA = vec4(wA.zw * .01, floor(wB.z + .5) * .04, floor(wB.w + .5) * .05);
  wlB = vec4(floor(wB.x / 16. + .001), mod(floor(wB.x + .5), 16.), floor(wB.y / 16. + .001), mod(floor(wB.y + .5), 16.));
  wlC = vec4(wC.rgb * wC.rgb / 65025., floor(wC.w + .5) * .05); wlD = vec4(wD.rgb * wD.rgb / 65025., floor(wD.w + .5));
`;

const COMMON = `
varying vec2 wlP;
flat varying vec4 wlA, wlB, wlC, wlD;
`, HELP = `
uniform float wlOn;
float wlHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float wlNoise(vec2 v) { vec2 p = floor(v), s = fract(v); s = s * s * (3. - 2. * s); vec4 X = p.xxxx + vec4(0., 1., 0., 1.), Y = p.yyyy + vec4(0., 0., 1., 1.), a = fract(X * .1031), b = fract(Y * .1030), c = fract(X * .0973);
  vec4 d = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33), h = fract((a + d + (b + d)) * (c + d)); return mix(mix(h.x, h.y, s.x), mix(h.z, h.w, s.x), s.y) - .5; }
// how much of this pixel (fw wide, in periods) lies on a line of width w at every whole number: 0..1, exact average
float wlLine(float x, float w, float fw) { x += .5 * w; fw = max(fw, 1e-4); float a = x - .5 * fw, b = x + .5 * fw; return (floor(b) * w + min(fract(b), w) - floor(a) * w - min(fract(a), w)) / fw; }
float wlGone(float fw) { return 1. - smoothstep(.34, .8, fw); }
float wlIn(float d, float px) { return clamp(d / px + .5, 0., 1.); }     // d metres inside an edge: how much of the pixel is inside
`;

// one cladding: c its colour, p metres (along the wall, up), fw metres per pixel (along, up), s the house's own number
const CLAD = `
vec3 wlClad(float t, vec3 c, vec2 p, vec2 fw, float s, vec2 grid, inout float rough) {
  vec3 o = c, M = c, A = vec3(0.); vec2 n1 = vec2(0.), n2 = n1, n3 = n1; float K = 1., J = 0.;
  if (t > .5 && t < 1.5) {                                   // lap siding: a shadow under each board, boards a little unlike
    float g = mix(mix(.152, .178, float(s >= .4)), .216, float(s >= .75)), y = p.y / g, w = fw.y / g, k = wlGone(w);
    float l = wlLine(y, .13, w) - .13, b = fract(y) - .5; float tone = (wlHash(vec2(floor(y), floor(p.x / 3.66 + floor(y) * .37))) - .5) * (1. - smoothstep(.1, .5, w));
    o = c * (1. + k * (-.62 * l + .10 * b) + .07 * tone);
  }
  if ((t > 1.5 && t < 2.5) || (t > 6.5 && t < 7.5)) {           // brick, laid in running bond; painted brick keeps only the relief
    float paint = float(t > 3.); vec2 u = vec2(.206, .0737), q = p / u; q.x += .5 * mod(floor(q.y), 2.); vec2 w = fw / u;
    float kx = wlGone(w.x), ky = wlGone(w.y), j = max(wlLine(q.x, .05, w.x) * kx + .05 * (1. - kx), wlLine(q.y, .14, w.y) * ky + .14 * (1. - ky));
    float h = wlHash(floor(q)), big = 1. - smoothstep(.25, .8, max(w.x, w.y));
    vec3 mortar = mix(c, vec3(.150, .138, .118), .62); vec3 b = c * (1. + (h - .5) * .52 * big) * mix(vec3(1.), vec3(1.06, .97, .90), float(h > .82) * big);
    o = mix(b, c * (1. - .30 * (j - .18) + .05 * (h - .5) * big), paint); M = mortar; J = j * (1. - paint); A.xy = vec2(.16, .10) * (1. - paint); n1 = p * vec2(.75, 1.9) + s * 17.; n2 = p * vec2(.21, .33) + s * 9.;
  }
  if (t > 2.5 && t < 3.5) {                                   // Austin limestone: courses of unlike height, blocks of unlike length, each its own tone
    float y = p.y / .62, row = floor(y), r = fract(y), a = .36 + .16 * wlHash(vec2(row, s * 31.)), top = step(a, r); float h0 = mix(a, 1. - a, top) * .62, yy = (r - a * top) * .62, id = row * 2. + top;
    float len = .30 + .42 * wlHash(vec2(id, 3.1 + s)), x = p.x / len + wlHash(vec2(id, 7.7)), bx = floor(x); vec2 d = vec2(min(fract(x), 1. - fract(x)) * len, min(yy, h0 - yy)), k = vec2(1. - smoothstep(.16, .42, fw.x), 1. - smoothstep(.14, .36, fw.y));
    float j = max(wlIn(.011 - d.x, max(fw.x, .004)) * k.x, wlIn(.011 - d.y, max(fw.y, .004)) * k.y), h = wlHash(vec2(bx, id)), h2 = wlHash(vec2(bx + 9.3, id)), kk = min(k.x, k.y);
    c *= 1. + (h - .5) * .38 * kk; c *= mix(vec3(1.), mix(mix(vec3(1.), vec3(.86, .89, .93), float(h2 < .16)), vec3(1.07, .97, .82), float(h2 > .72)), kk);
    o = mix(c, c * 1.0 + vec3(.012) - c * .30, j); A.x = .10; n1 = p * .45 + s * 7.;
  }
  if (t > 3.5 && t < 4.5) {                                   // stucco: broad trowel tone, control joints on the floor line and at the bays
    float gx = mix(3.7, grid.x, float(grid.x > 1.3)), gy = max(grid.y, 2.6); vec2 w = fw / vec2(gx, gy); float j = max(wlLine((p.x - grid.x * 0.) / gx, .030 / gx, w.x) * wlGone(w.x * 4.), wlLine(p.y / gy, .034 / gy, w.y) * wlGone(w.y * 4.));
    K = 1. - .42 * j; A = vec3(.10, .07, .05 * (1. - smoothstep(.03, .1, fw.x))); n1 = p * vec2(.55, .8) + s * 11.; n2 = p * vec2(.13, .19) + s * 5.; n3 = p * 9.;
  }
  if (t > 4.5 && t < 5.5) {                                   // fibre-cement panels with open reveals
    // three ways to hang them: wide boards in broken bond, tall sheets a floor high, or half-floor sheets; each sheet a shade of its own
    float m = fract(s * 5.7), low = float(m < .4), gx = mix(1.22, grid.x / max(1., floor(grid.x / 1.25 + .5)), float(grid.x > 1.3)) * (1. + low), gy = max(grid.y, 2.4) * mix(mix(1., .25, low), .5, float(m >= .75));
    vec2 q = p / vec2(gx, gy), w = fw / vec2(gx, gy); q.x += low * (.5 * mod(floor(q.y), 2.) + .25 * step(1.5, mod(floor(q.y), 4.)));
    float j = max(wlLine(q.x, .020 / gx, w.x) * wlGone(w.x * 2.), wlLine(q.y, .026 / gy, w.y) * wlGone(w.y * 2.)), h = wlHash(floor(q) + floor(s * 40.)), k = 1. - smoothstep(.2, .7, max(w.x, w.y)); h = mix(mix((h - .5) * .9, .9, float(h > .8)), -1., float(h < .22));
    rough = min(rough, .78); o = c * (1. + h * mix(.085, .055, low) * k) * (1. - .55 * j);
  }
  if (t > 5.5 && t < 6.5) {                                   // board and batten
    float g = .406, x = p.x / g, w = fw.x / g, k = wlGone(w), l = wlLine(x, .15, w) - .15, d = wlLine(x - .115, .075, w) - .075; o = c * (1. + k * (.16 * l - .85 * d));
  }
  if (t > 7.5 && t < 8.5) {                                   // concrete: tilt-up panels with reveal lines, or block close up
    vec2 q = p / vec2(7.3, 2.45), w = fw / vec2(7.3, 2.45); float j = max(wlLine(q.x, .0055, w.x) * wlGone(w.x * 5.), wlLine(q.y, .018, w.y) * wlGone(w.y * 4.)); float h = wlHash(vec2(floor(q.x), s * 13.));
    K = 1. - .45 * j + .09 * (h - .5); A.xy = vec2(.12, .06 * (1. - smoothstep(.15, .5, fw.x))); n1 = p * vec2(.24, .5) + s * 3.; n2 = p * vec2(1.7, .9);
  }
  if (t > 8.5 && t < 9.5) {                                   // ribbed metal
    float g = .305, x = p.x / g, w = fw.x / g, k = wlGone(w); float l = wlLine(x, .22, w) - .22, d = wlLine(x - .2, .1, w) - .1; rough = min(rough, .55); o = c * (1. + k * (.22 * l - .7 * d)); A.x = .05; n1 = p * vec2(.4, .1);
  }
  if (t > 9.5) { float y = p.y / .14, w = fw.y / .14, k = wlGone(w); float h = wlHash(vec2(floor(y), floor(p.x / 2.4 + floor(y) * .41)));   // stained boards
  K = 1. + (h - .5) * .5 * (1. - smoothstep(.2, .9, w)) - .6 * k * (wlLine(y, .08, w) - .08); A.x = .10; n1 = p * vec2(.6, 2.); }
  return mix(o * (K + A.x * wlNoise(n1) + A.y * wlNoise(n2) + A.z * wlNoise(n3)), M, J);
}
// what a cladding is from far away
vec3 wlMean(float t, vec3 c) { return mix(c, vec3(.150, .138, .118), .0868 * float(t > 1.5 && t < 2.5)); }
const vec4 wlLows[17] = vec4[17](${LOW.map(([h, t], i) => `vec4(${lowRgb(i).map(f).join(',')}, ${t}.)`).concat(Array(17 - LOW.length).fill('vec4(.1, .1, .1, 8.)')).join(', ')});
`;
export const FRAG_DECL = COMMON + HELP + CLAD;

// runs last of the colour steps, from the piece's own paint (vColor), so nothing older shows through
export const FRAG = `
float wlRough = -1.;
if (wlB.x > .5 && wlOn > .5) {
  float role = wlB.x, kind = mod(wlB.w, 8.), bays = step(8., wlB.w), s = wlHash(vec2(wlC.r * 900. + wlD.w * 3.7, wlC.g * 700. + wlC.b * 500. + wlB.y * 1.3));
  vec2 fw = vec2(length(vec2(dFdx(wlP.x), dFdy(wlP.x))), length(vec2(dFdx(wlP.y), dFdy(wlP.y)))) + 1e-5; float px = max(fw.x, fw.y);
  vec3 c = vColor.rgb; float rough = 1.; vec2 grid = vec2(wlA.w, wlA.z);
  bool isWall = role < 1.5 || role > 4.5; vec2 p = mix(vec2(wlP.x, wlP.y + 40.), vec2(wlP.x - wlC.w, wlP.y), float(isWall)); float two = -1., seam = 1., split = floor(wlD.w / 64.), h = mix(.98, grid.y, float(split > 1.5)), foot = float(isWall && split > .5 && wlP.y < h + .4);
  if (isWall && bays > .5 && grid.x > 1.) {                                  // some bays wear the second material, edges midway between windows
      float q = p.x / grid.x, e = floor(q + .5), st = mix(.3334, .5, float(s < .5)), a = step(.5, fract((e - 1.) * st + s * 3.)), b = step(.5, fract(e * st + s * 3.)), m = mix(a, b, wlIn((q - e) * grid.x, fw.x));
      two = m; seam = 1. - abs(a - b) * .45 * wlIn(.03 - abs(q - e) * grid.x, fw.x);
  }
  // up to three claddings meet on one wall: the one that fills most of this pixel is drawn, the others give their mean tone to the soft edge
  vec4 low = wlLows[int(mod(floor(wlD.w / 4.), 16.))]; float in1 = foot * wlIn(h - wlP.y, fw.y), is2 = step(.5, in1), is1 = step(.5, two) * (1. - is2);
  vec3 r0 = mix(wlC.rgb, c, float(isWall)), r1 = wlC.rgb, r2 = low.rgb, r = r0;
  if (isWall || role < 2.5) r = wlClad(mix(mix(wlB.y, wlB.z, is1), low.a, is2), mix(mix(r0, r1, is1), r2, is2), p, fw, s, grid * float(isWall), rough);
  r0 = mix(r, wlMean(wlB.y, r0), max(is1, is2)); r1 = mix(wlMean(wlB.z, r1), r, is1); r2 = mix(wlMean(low.a, r2), r, is2);
  if (role < 1.5 || role > 4.5) {                                    // a wall
    float y = wlP.y, u = wlP.x, wide = wlA.x, top = abs(wlA.y), flatTop = step(0., wlA.y), t = wlB.y;
    c = mix(r0, r1, max(two, 0.)) * seam;
    if (foot > .5) { vec3 lc = r2;
      vec3 cap = wlD.rgb * .9 + .1 * lc; c = mix(c, lc, in1); c = mix(c, cap, wlIn(.07 - abs(y - h), fw.y)); c *= 1. - .35 * wlIn(.05 - abs(y - h + .12), fw.y); }
    if (kind < 1.5 && (t < 1.5 || (t > 5.5 && t < 6.5)) && role < 5.5) {   // corner boards and the frieze under the eave
      float e = min(u, wide - u), b = wlIn(.12 - e, fw.x); if (flatTop > .5) b = max(b, wlIn(.2 - (top - y), fw.y)); b *= step(h * step(.5, split), y); c = mix(c, wlD.rgb, b * step(1.6, wide)); c *= 1. - .22 * wlIn(.03 - abs(e - .145), fw.x) * step(1.6, wide); }
    if (kind > 1.5 && kind < 2.5 && split < 1.5 && y > grid.y * .5 && y < top - 1.) { float k = y / grid.y; c *= 1. - .28 * wlLine(k, .05 / grid.y, fw.y / grid.y) * wlGone(fw.y / grid.y * 3.); }
    if (kind < 1.5 && wide > 4. && fract(s * 7.3) < .6 && role < 1.5) {    // a downspout near one corner, with its thin shadow
      float d = abs(u - .42), g = wlIn(.045 - d, fw.x); c = mix(c, mix(wlD.rgb, c, .3), g * .9); c *= 1. - .30 * wlIn(.035 - abs(u - .515), fw.x); }
    if (role > 4.5 && role < 5.5 && flatTop > .5) {                  // the far shells have no window pieces: draw their rhythm
      float gx = kind < 1.5 ? 3.3 : kind < 2.5 ? 3.1 : kind > 3.5 ? 9. : 3.9, gy = max(2.8, grid.y), n = max(1., floor(wide / gx)); gx = wide / n; float ww = kind < 1.5 ? 1.35 : kind < 2.5 ? 1.75 : kind > 3.5 ? 2.2 : 2.3, wh = kind < 1.5 ? 1.42 : 1.75, sill = kind > 3.5 ? .6 : .86;
      vec2 q = vec2(u / gx + .5, (y - sill - wh * .5) / gy), w = fw / vec2(gx, gy); float inTop = step(wh * .5 + .25, top - (floor(q.y + .5) * gy + sill + wh * .5));
      float k = 1. - smoothstep(.30, .62, max(w.x, w.y)), a = mix(ww / gx, wlLine(q.x, ww / gx, w.x), k) * mix(wh / gy, wlLine(q.y, wh / gy, w.y), k) * inTop * step(1.6, wide), b = mix((ww + .22) / gx, wlLine(q.x, (ww + .22) / gx, w.x), k) * mix((wh + .26) / gy, wlLine(q.y, (wh + .26) / gy, w.y), k) * inTop * step(1.6, wide);
      c = mix(c, wlD.rgb, clamp(b - a, 0., 1.)); c = mix(c, vec3(.019, .023, .027), a); rough = mix(rough, .3, a); }
    if (flatTop > .5) c *= 1. - (kind < 1.5 ? .34 : .13) * exp(-max(0., top - y) / (kind < 1.5 ? .42 : .3));      // the eave keeps the sky off the top of the wall
    c *= 1. - .24 * exp(-max(0., y) / .55) ;                                                                        // and the ground's dirt and shade its foot
    c *= 1. + .07 * wlNoise(vec2(u * .11 + s * 13., y * .16)) ;
  } else {
    vec2 a = abs(wlP), h = wlA.xy; float inx = h.x - a.x, iny = h.y - a.y; vec3 wall = wlC.rgb; float inside = wlIn(min(inx, iny), px);
    if (role < 2.5) {                                                // a window's frame piece: casing, header, sill, and the wall round it in soft shade
      wall = r0;
      float side = max(0., -inx), over = wlP.y - h.y, under = -h.y - wlP.y; wall *= 1. - .30 * exp(-side / .05) * step(-h.y, wlP.y) - .34 * exp(-max(0., under - .05) / .06) * step(.05, under);
      float header = wlIn(kind < 1.5 ? .11 - over : .05 - over, fw.y) * step(0., over) * step(inx, 9.) * wlIn(h.x + .07 - a.x, fw.x), sill = wlIn(.055 - under, fw.y) * step(0., under) * wlIn(h.x + .08 - a.x, fw.x);
      bool masonry = (wlB.y > 1.5 && wlB.y < 3.5); vec3 head = masonry ? mix(wall, vec3(.20, .185, .155), .55) : c; wall = mix(wall, head, header); wall = mix(wall, (masonry ? vec3(.21, .195, .165) : c) * 1.05, sill);
      c = mix(wall, c, inside); c *= 1. - .25 * wlIn(.03 - min(inx, iny), px) * inside;
    } else if (role < 3.5) {                                         // a front door: casing, panels, a small light, a handle
      vec3 d = c; vec2 q = wlP / h; float up = q.y; vec2 g = abs(fract(vec2(q.x * .5 + .5, 0.) * 2.) - .5);
      float px2 = px / max(.1, h.x), rail = max(max(wlIn(.13 - abs(up - .28), px / h.y), wlIn(.1 - abs(up + .30), px / h.y)), max(wlIn(abs(up) - .87, px / h.y), max(wlIn(abs(q.x) - .74, px2), wlIn(.13 - abs(q.x), px2))));
      d *= mix(.74, 1., rail); if (s > .45) d = mix(d, vec3(.016, .020, .024), wlIn(.80 - abs(q.x), px2) * wlIn(up - .36, px / h.y) * wlIn(.86 - up, px / h.y)); d = mix(d, vec3(.16, .15, .12), wlIn(.03 - length(vec2(wlP.x - h.x * .84, wlP.y + .03)), px));
      d *= 1. - .3 * smoothstep(.75, 1., up); vec3 cas = wlD.rgb; c = mix(cas * (1. - .2 * step(h.y + .09, wlP.y)), d, inside); rough = mix(rough, .5, inside); if (wlP.y < -h.y) c = wall;
    } else {                                                         // a garage door: four rows of pressed panels, some with a row of lights
      float nx = max(2., floor(h.x * 2. / .62 + .5)); vec2 g = vec2(2. * h.x / nx, h.y * .5), q = (wlP + h) / g; vec2 d = min(fract(q), 1. - fract(q)) * g; float e = min(d.x, d.y), seam = wlLine(q.y, .03 / g.y, fw.y / g.y) * wlGone(fw.y / g.y * 2.);
      vec3 r = c * (1. - .16 * wlIn(.05 - abs(e - .10), px) * (1. - smoothstep(.06, .2, px))); r *= 1. - .5 * seam; r *= 1. + .05 * (wlHash(floor(vec2(0., q.y))) - .5);
      if (s > .5 && q.y > 3.) r = mix(r, vec3(.018, .022, .026), wlIn(d.x - .09, fw.x) * wlIn(d.y - .11, fw.y)); r *= 1. - .30 * smoothstep(.86, 1., wlP.y / h.y); c = mix(wlD.rgb, r, inside); rough = mix(rough, .55, inside);
    }
  }
  diffuseColor.rgb = c; wlRough = rough;
}
`;
export const FRAG_ROUGH = `
if (wlRough > 0.) roughnessFactor = min(roughnessFactor, wlRough);
`;

// ---- the panes ----
export const GLASS_VERT_DECL = `
attribute vec4 wG;
flat varying vec4 wlG;
`;
export const GLASS_VERT = `
  wlG = vec4(wG.rgb * wG.rgb / 65025., floor(wG.w + .5));
`;
export const GLASS_DECL = `
flat varying vec4 wlG;
uniform float wlOn, wlDark;
float wlgIn(float d, float px) { return clamp(d / px + .5, 0., 1.); }
`;
// a window set back in its wall: sash and bars, a reveal that shades the head and the sunny jamb, blinds and curtains behind dark glass
export const GLASS_FRAG = `
if (wlG.w > .5 && wlOn > .5 && vPaneSeed.x >= 0.) {
  vec3 wgU = mat3(viewMatrix) * vec3(0., 1., 0.), wgX = cross(wgU, geometryNormal); float wgL = length(wgX);
  if (wgL > .5) { wgX /= wgL; vec3 wgY = cross(geometryNormal, wgX); vec2 q = vec2(dot(vPaneOff, wgX), dot(vPaneOff, wgY)), h = vPaneSeed.yz;
    float px = max(length(dFdx(vViewPosition)), length(dFdy(vViewPosition))), code = floor((wlG.w - 1.) / 42. + .001), kind = floor(code * .5 + .01), bare = mod(code, 2.), id = mod(wlG.w - 1., 42.), sharp = 1. - smoothstep(.28, .75, px / min(h.x, h.y));
    vec4 r = v2paneRand(vPaneSeed.x + .137), r2 = v2paneRand2(vPaneSeed.x + .291); vec3 lamp = totalEmissiveRadiance, seen = max(outgoingLight - lamp, 0.);
    vec3 E = (reflectedLight.directDiffuse + reflectedLight.indirectDiffuse) / max(material.diffuseContribution, vec3(.002)), Es = reflectedLight.indirectDiffuse / max(material.diffuseContribution, vec3(.002));
    vec2 rim = h - abs(q); float edge = min(rim.x, rim.y), D = kind < .5 ? .085 : .13, lit = 0., sunny = 0.;
    #if NUM_DIR_LIGHTS > 0
      vec3 wgS = directionalLights[0].direction; float sn = dot(wgS, geometryNormal); if (sn > .03) { vec2 o = q + D * vec2(dot(wgS, wgX), dot(wgS, wgY)) / sn; lit = wlgIn(min(h.x - abs(o.x), h.y - o.y), px + .02); sunny = 1.; }
    #endif
    vec3 Ein = Es + (E - Es) * lit;                                   // light on what stands just behind the opening's edge
    float eye = clamp(dot(normalize(vViewPosition), geometryNormal), .1, 1.);
    // the room: dark; blinds part down in some, curtains at the sides in others
    float share = kind < .5 ? .46 : kind < 1.5 ? .52 : .16, cover = 0.; vec3 cloth = vec3(0.);
    if (r.x < share) { float down = kind < .5 ? mix(.18, 1., r.y * r.y) : mix(.12, .85, r.y); cover = wlgIn(q.y - h.y + 2. * h.y * down, px); float sl = 1. - .30 * (.5 + .5 * cos(q.y * 125.)) * (1. - smoothstep(.012, .03, px)); cloth = mix(vec3(.30, .29, .265), vec3(.24, .215, .18), step(.6, r.z)) * sl; }
    else if (kind < 1.5 && r.x < share + .24) { float g = h.x * mix(.35, .8, r.y); cover = wlgIn(abs(q.x) - g, px); cloth = mix(vec3(.26, .25, .235), vec3(.17, .15, .13), step(.55, r.w)) * (.8 + .2 * cos(q.x * 44.) * (1. - smoothstep(.02, .06, px))); }
    cover *= .72 * eye;
    float head = exp(-max(0., rim.y * step(0., q.y) + 9. * step(q.y, 0.)) / .16), jamb = exp(-rim.x / .07), shade = 1. - .62 * head - .30 * jamb * (1. - head);
    vec3 room = seen * wlDark * mix(1., shade, sharp) + cloth * Ein * .34 * cover * mix(1., shade, .8);
    vec3 mean = seen * wlDark * .86 + vec3(.27, .255, .23) * Ein * .34 * .26 * eye;                     // the same window from far away
    room = mix(mean, room, sharp);
    // sash and bars, each its true width averaged over the pixel
    float bar = 1. - wlgIn(edge - .042, px);
    if (kind < .5) { if (h.y > .5 && h.x < .95) bar = max(bar, wlgIn(.021 - abs(q.y), px)); if (id < 14. && h.x > .3) { float mx = wlgIn(.011 - abs(q.x), px), my = wlgIn(.011 - abs(abs(q.y) - h.y * .5), px); bar = max(bar, .9 * max(mx, my)); } if (h.x > .95) bar = max(bar, wlgIn(.02 - abs(abs(q.x) - h.x * .5), px)); }
    else if (kind < 1.5) { if (h.x > .7) bar = max(bar, wlgIn(.024 - abs(q.x + h.x * (id < 21. ? .33 : -.33)), px)); if (h.y > .8 && id > 16.) bar = max(bar, wlgIn(.022 - abs(q.y + h.y * .45), px)); }
    else if (h.x > .9) bar = max(bar, wlgIn(.024 - abs(q.x), px));
    if (bare > .5) bar = max(bar, 1. - wlgIn(edge, px));
    vec3 sash = wlG.rgb * mix(mix(Ein, E, .35), E, wlgIn(-edge, px)) * (1. - .45 * head * sharp * step(0., edge));
    outgoingLight = mix(outgoingLight, mix(room, sash, bar) + lamp * (1. - bar * .8), wlOn);
  }
}
`;

// ---- the hand-built mid-rises (walls-mid-data.js) ----
export const MID_VERT_DECL = `
attribute float mF; uniform highp sampler2D mT; uniform vec3 mS, mO;
varying vec2 vMp; flat varying vec4 vMa, vMb, vMc;
`;
export const MID_VERT = `
  vMp = vec2(0.); vMa = vMc = vec4(0.); vMb = vec4(-1.);
  if (mF > 65533.5) { vMb.x = -3.; vMc.x = mF > 65534.5 ? .94 : .72; }
  else if (mF > .5) { int r = int(mF + .5); ivec2 at = ivec2((r % 64) * 3, r / 64); vec4 a = texelFetch(mT, at, 0), b = texelFetch(mT, at + ivec2(1, 0), 0), c = texelFetch(mT, at + ivec2(2, 0), 0); vec3 q = position * mS + mO; float fl = floor(c.w * .5 + .25);
    vMp = vec2(q.z * a.x - q.x * a.y - a.z, q.y); vMa = vec4(a.w, b.xyz); vMb = vec4(c.xy, 0., 0.); vMc = vec4(c.z, b.w, c.w - 2. * fl, fl); }
`;
export const MID_DECL = `
varying vec2 vMp; flat varying vec4 vMa, vMb, vMc;
` + HELP + CLAD + `
// these palettes hold screen colours (white .83); the city's sun is set for paint where white is about .3: above that a colour burns out to pastel
vec3 midPaint(vec3 c, float keep) { float L = dot(c, vec3(.2126, .7152, .0722)); return (L + (c - L) * keep) * (L < .05 ? L : .05 + (L - .05) * .36) / max(L, 1e-4); }
`;
export const MID_FRAG = `
float wlRough = -1.;
if (vMb.x < -2. && wlOn > .5) diffuseColor.rgb = midPaint(diffuseColor.rgb, vMc.x);
if (vMb.x > -.5 && wlOn > .5) {
  float t = vMb.x, s = vMb.y, W = vMa.x, top = vMa.y, pitch = max(vMa.z, 2.5), y = vMp.y; vec2 p = vec2(vMp.x, y - vMa.w), fw = vec2(length(vec2(dFdx(vMp.x), dFdy(vMp.x))), length(vec2(dFdx(vMp.y), dFdy(vMp.y)))) + 1e-5;
  vec3 c = midPaint(diffuseColor.rgb, vMc.x); float rough = 1.;
  float n = max(1., floor(W / 3.7 + .5)); vec2 grid = vec2(max(1.4, W / n), pitch);
  c = wlClad(t, c, p, fw, s, grid, rough);
  float k = p.y / pitch, fk = fw.y / pitch, body = wlIn(y - vMc.y - 1.6, fw.y) * wlIn(top - .9 - y, fw.y) * vMc.w; bool brick = t > 1.5 && t < 3.5;
  if (brick) { c = mix(c, c * 1.10 + .014, wlLine(k, .22 / pitch, fk) * wlGone(fk * 2.) * body * .85); c *= 1. - .42 * wlLine(k + .145 / pitch, .05 / pitch, fk) * wlGone(fk * 2.) * body; }     // a raised course at each floor
  else c *= 1. - .40 * wlLine(k, .055 / pitch, fk) * wlGone(fk * 2.) * body;                                    // the floor joint and its shadow
  if (vMc.y < .7) { float b = .62 + .25 * floor(s * 3.); c = mix(c, mix(c * .55, vec3(.150, .142, .128), .75) * (1. + .1 * wlNoise(p * vec2(.8, 2.))), wlIn(b - y, fw.y)); c *= 1. - .38 * wlIn(.035 - abs(y - b + .02), fw.y) + .10 * wlIn(.03 - abs(y - b - .05), fw.y); c *= 1. - .22 * exp(-max(0., y) / .5); }
  if (vMc.z > .5) { c = mix(c, s < .55 ? vec3(.055, .053, .050) : c * .7, wlIn(.13 - (top - y), fw.y)); c *= 1. - .34 * exp(-max(0., top - y - .13) / .22); c *= 1. - .10 * exp(-max(0., top - y) / 1.6) * (.6 + wlNoise(vec2(p.x * 1.4, 3.))); }
  c *= 1. + .13 * wlNoise(p * vec2(.09, .13) + s * 23.) + .08 * wlNoise(vec2(p.x * .9, y * .06) + s * 7.) * (1. - smoothstep(.25, .8, fw.x));      // sun, rain and years: broad and faint
  diffuseColor.rgb = max(c, vec3(.004)); wlRough = rough;
}
`;
