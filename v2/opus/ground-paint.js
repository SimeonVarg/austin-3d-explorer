// The painter behind opus/surface.js (Claude Opus 5.6). ?opus=1
// Every piece of ground is painted ONCE, at the resolution the camera needs, into a cached tile (a virtual texture), so the frame pays
// one texture read however rich the ground is, and mip maps keep every line and stain calm at any distance.
//   pass 1  what the ground IS (class map, 0.5 m) becomes smooth-edged material: lawn, brush, asphalt, concrete, gravel, soil ...
//   pass 2  what is PAINTED on it (marks): stall rows, lane lines, crosswalks, courts, running tracks, pitches, ball fields
// Colours are linear albedo on the app's scale (road paint .39, modelled asphalt .047). Lengths are metres.
export const NOISE = `
  float opH(vec2 p) { p = fract(p * vec2(.1031, .1130)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
  float opN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(opH(i), opH(i + vec2(1, 0)), f.x), mix(opH(i + vec2(0, 1)), opH(i + vec2(1, 1)), f.x), f.y); }
  const mat2 opR = mat2(.8, .6, -.6, .8);
  float opF2(vec2 p) { return .62 * opN(p) + .38 * opN(opR * p * 2.13 + 19.); }`;

// (28 Dec) an edge of the ground is a ramp two texels wide at its true place, and every edge of asphalt has a pale kerb 15 cm wide. ?edges=0 = as before
const EDGES = typeof location === 'undefined' || new URLSearchParams(location.search).get('edges') !== '0';
// (1 Jan) after sunset the grass is dull and olive: the lamps' light is laid over the finished picture and made the full green of day a poison yellow. The lit sports turf stays green. Not on the phone. ?dullgrass=0 = as before
const DULL = ' col = mix(col, dot(col, vec3(.25, .65, .10)) * vec3(1.06, .98, .72), .62 * clamp(w[0] + w[1] + w[10], 0., 1.));', GRASS = 'tone.b * (.55 + .35 * soft));', baseText = () => (globalThis.__hours?.hour.night ?? 0) > .5 && new URLSearchParams(location.search).get('dullgrass') !== '0' && new URLSearchParams(location.search).get('lite') !== '1' ? BASE_FS.replace(GRASS, GRASS + DULL) : BASE_FS;
const BASE_FS = `
  precision highp float; precision highp int;
  uniform highp sampler2D tCls; uniform sampler2D tTone; uniform vec4 rect; uniform vec2 cell; uniform vec4 toneBox; uniform float have;
  varying vec2 vUv;
  ${NOISE}
  float band(float wave) { return 1. - smoothstep(.22, .62, rect.w / wave); }          // a pattern goes to its mean before it gets finer than a texel
  float nz(vec2 p, float wave) { float b = band(wave); return b < .01 ? .5 : mix(.5, opN(p / wave), b); }
  float crack(vec2 p, float wave, float width) { vec2 q = p + (vec2(opN(p / 2.3), opN(p / 2.3 + 31.)) - .5) * 2.2;                 // a wandering sealed crack
    float n = abs(opN(q / wave) - .5), g = .9 / wave; return (1. - smoothstep(0., max(width, rect.w * .6) * g, n)) * min(1., width / (rect.w * .6)); }
  // the classes around a point: every 0.5 m texel carries its class and, at an edge, how much of it belongs to the neighbour (sub-pixel, so kerbs run true)
  vec3 group(int c) { return c == 2 || c == 3 || c == 15 ? vec3(1, 0, 0) : c == 4 || c == 12 || c == 13 ? vec3(0, 1, 0) : vec3(0, 0, 1); }      // asphalt, paving, all the rest
  int at(ivec2 t) { return int(texelFetch(tCls, clamp(t, ivec2(0), ivec2(1031)), 0).r * 255. + .5) & 15; }
  int beside(ivec2 t, int c) {      // whom a texel shares with: the class, not its own, that most of its four neighbours carry (-1: none; the bake counts the same way, tools/clean_map.py)
    int a = at(t - ivec2(1, 0)), b = at(t + ivec2(1, 0)), d = at(t - ivec2(0, 1)), e = at(t + ivec2(0, 1));
    if (a != c && (a == b || a == d || a == e)) return a; if (b != c && (b == d || b == e)) return b; if (d != c && d == e) return d;
    return a != c ? a : b != c ? b : d != c ? d : e != c ? e : -1; }
  void gather(vec2 q, out float w[16], out float hard) {
    float shareK = texelFetch(tCls, ivec2(0), 0).r > .92 ? 16. : 6.;      // a cleaned tile counts its shares in sixteenths and says so in its first texel (tools/clean_map.py)
    float n[16]; for (int i = 0; i < 16; i++) { w[i] = 0.; n[i] = 0.; } hard = 0.; float sum = 0.; ivec2 b = ivec2(floor(q - .5)); int C[16], E[16]; float K[16], D[16]; int j = 0;
    for (int y = -1; y < 3; y++) for (int x = -1; x < 3; x++) { ivec2 t = clamp(b + ivec2(x, y), ivec2(0), ivec2(1031)); vec2 d = vec2(t) + .5 - q; int v = int(texelFetch(tCls, t, 0).r * 255. + .5), c = v & 15;
      float k = max(0., 1. - dot(d, d) * .25); k = k * k * k; C[j] = c; K[j] = k; D[j] = float(v >> 4) / shareK; E[j] = -1;${EDGES ? ' if (v > 15) E[j] = beside(t, c);' : ''} n[c] += k + .02; sum += k; if (c != 0 && c != 1 && c != 6 && c != 9 && c != 10) hard = 1.; j++; }
    int A = 0, B = 0; for (int i = 1; i < 16; i++) if (n[i] > n[A]) A = i; B = A == 0 ? 1 : 0; for (int i = 0; i < 16; i++) if (i != A && n[i] > n[B]) B = i;
    if (n[B] <= 0.) B = A;
    for (int i = 0; i < 16; i++) { float e = K[i] * D[i] / sum; w[C[i]] += K[i] / sum - e; w[E[i] >= 0 ? E[i] : C[i] == A ? B : A] += e; }
  }
  void main() {
    if (have < .5) { gl_FragColor = vec4(0.); return; }
    vec2 p = rect.xy + vUv * rect.z; float tx = rect.w;
    float w[16]; float hard = 0.; gather((p - cell) * 2. + 4., w, hard);
    if (hard < .5) gather((p - cell) * 2. + 4. + (vec2(opN(p * .9), opN(p * .9 + 17.)) - .5) * 2.4 + (vec2(opN(p * 3.1), opN(p * 3.1 + 17.)) - .5) * 1.1, w, hard);      // planting meets planting on a loose line, a kerb on a true one
    float hardK = w[2] + w[3] + w[15], softK = w[0] + w[1] + w[6] + w[9] + w[10], wet = w[7];
    float kb = 0., pv = 0., asph = 0.;${EDGES ? `
    // how far this point lies outside the asphalt, in metres (the kernel climbs 1.164 a metre at an edge), and what that makes it: asphalt, kerb, paving, living ground
    float hP = w[4] + w[12] + w[13], out_ = max(1. - hardK, 1e-3), r = min(.9 * tx, .25), dA = (.5 - hardK) / 1.164; asph = 1. - smoothstep(-r, r, dA);
    kb = (1. - asph - smoothstep(.15 - r, .15 + r, dA)) * (1. - .7 * min(1., (w[5] + w[14]) / out_)); kb = max(kb, 0.);
    pv = smoothstep(-r, r, (hP / out_ - .5) / 1.164 * max(out_, .35));
    float sharp = clamp(.55 / tx, 1., 5.), s2 = 0.; vec3 sum = vec3(0.); for (int i = 0; i < 16; i++) { w[i] = pow(w[i], sharp); sum += w[i] * group(i); }
    vec3 part = vec3(asph, vec2(pv, 1. - pv) * (1. - asph - kb)) * step(vec3(1e-6), sum) / max(sum, vec3(1e-6));
    for (int i = 0; i < 16; i++) { w[i] *= dot(part, group(i)); s2 += w[i]; } for (int i = 0; i < 16; i++) w[i] *= (1. - kb) / max(s2, 1e-6);` : `
    float sharp = clamp(2.2 / tx, 2., 16.), s2 = 0.; for (int i = 0; i < 16; i++) { w[i] = pow(w[i], sharp); s2 += w[i]; } for (int i = 0; i < 16; i++) w[i] /= s2;`}
    vec4 tone = texture2D(tTone, (p - toneBox.xy) * toneBox.zw);       // r pavement age, g how green the photograph shows the yard, b tree cover
    float big = opF2(p / 47.), mid = opF2(opR * p / 12.3 + 7.), sm = nz(opR * (opR * p) + 3., 3.1), fine = .5 * (nz(p, .9) + nz(opR * p + 5., .66)), grit = nz(opR * p + 11., .34);
    vec3 col = vec3(0.);
    // living ground: August, a little dry, every yard at its own vigour
    float lawnW = w[0] + w[10] + w[9];
    if (lawnW > .004) {
      float v = clamp(.24 + tone.g * .94 + (big - .5) * .34 + (mid - .5) * .32 + (sm - .5) * .20, 0., 1.);
      vec3 g = mix(vec3(.063, .062, .026), vec3(.043, .053, .018), smoothstep(.04, .42, v)); g = mix(g, vec3(.026, .042, .013), smoothstep(.36, .95, v));
      float bare = smoothstep(.70, .92, opF2(opR * p / 5.3 + 40. + sm * .5) + (.40 - tone.g) * .36) * .38; g = mix(g, vec3(.078, .064, .042), bare);
      g *= .86 + .16 * fine + .12 * grit;
      vec3 turf = mix(vec3(.0305, .0510, .0168), vec3(.0260, .0465, .0148), mid) * (.94 + .08 * fine + .04 * grit);        // watered sports turf
      vec3 fair = mix(vec3(.052, .072, .021), vec3(.040, .063, .018), clamp(mid * .6 + sm * .4, 0., 1.)) * (.93 + .10 * fine);
      col += w[0] * g + w[9] * turf + w[10] * fair;
    }
    if (w[1] > .004) { float l = clamp(mid * .5 + sm * .5 + (tone.g - .5) * .5, 0., 1.);                          // under trees and in the creeks: leaf litter, brush, shade
      col += w[1] * mix(vec3(.052, .043, .025), vec3(.029, .036, .013), smoothstep(.22, .72, l)) * (.70 + .34 * fine + .24 * grit); }
    if (w[2] + w[3] + w[15] > .004) {
      float age = tone.r + (big - .5) * .22 + (mid - .5) * .16;
      vec3 a = mix(vec3(.0252, .0252, .0257), vec3(.0571, .0560, .0538), clamp(age, 0., 1.));
      vec3 st = a * (.86 + .10 * sm + .05 * grit), lot = a * (.90 + .15 * sm + .06 * grit);
      float ck = band(.35) * max(crack(p, 13., .09), .8 * crack(p.yx + 71., 21., .11)); st *= 1. - .17 * ck; lot *= 1. - .27 * ck;
      float seal = smoothstep(.56, .60, opN(opR * p / 19. + 60.)) * band(3.); st *= 1. - .07 * seal; lot *= 1. - .12 * seal;                       // patches of newer seal coat
      col += w[2] * st + w[3] * lot + w[15] * mix(vec3(.043, .0392, .0352), vec3(.066, .0602, .0538), clamp(.38 + tone.r * .8 + (mid - .5) * .5, 0., 1.)) * (.90 + .13 * sm + .06 * grit) * (1. - .16 * ck);
    }
    if (w[4] + w[13] > .004) {
      float slab = nz(opR * p + 40., 1.9), age = clamp(.5 + (tone.r - .5) * .6 + (mid - .5) * .4, 0., 1.);
      vec3 c = mix(vec3(.078, .075, .069), vec3(.120, .115, .105), age) * (.93 + .05 * slab + .07 * sm + .05 * grit);
      vec3 br = (abs(dot(p - vec2(-343., 2020.3), vec2(.952, .306))) < 19.5 && abs(p.y - 1962.) < 480. || abs(dot(p - vec2(38., 2118.3), vec2(-.3103, .9507))) < 13.5 && abs(p.x - 38.) < 366. ? mix(vec3(.054, .0445, .0392), vec3(.073, .0605, .0535), slab) : mix(vec3(.060, .043, .035), vec3(.078, .057, .046), slab)) * (.92 + .12 * fine);
      col += w[4] * c + w[13] * br;
    }
    if (w[5] > .004) { float v = clamp(mid * .45 + sm * .3 + big * .25, 0., 1.), g = smoothstep(.56, .78, opF2(opR * p / 8.3 + 21.) * .6 + big * .4); col += w[5] * mix(mix(vec3(.060, .049, .039), vec3(.100, .082, .066), v), vec3(.056, .056, .030), g * .5) * (.84 + .18 * fine + .14 * grit); }
    if (w[6] > .004) { float l = clamp(mid * .55 + sm * .45, 0., 1.); vec3 d = mix(vec3(.050, .039, .031), vec3(.082, .064, .050), l) * (.86 + .16 * fine + .12 * grit);       // bare soil, thin dry grass coming through
      col += w[6] * mix(d, mix(vec3(.086, .076, .038), vec3(.058, .061, .023), mid) * (.84 + .18 * fine + .14 * grit), smoothstep(.42, .66, big * .55 + opF2(opR * p / 7.9 + 3.) * .45) * .75); }
    if (w[7] > .004) col += w[7] * mix(vec3(.030, .027, .018) * (.75 + .5 * fine), mix(vec3(.0026, .0040, .0036), vec3(.0046, .0060, .0046), mid), smoothstep(.55, .97, wet));
    if (w[8] > .004) col += w[8] * mix(vec3(.021, .096, .112), vec3(.030, .118, .134), sm);
    if (w[12] > .004) { vec2 dp = opR * p; float pl = mix(.5, opH(vec2(floor(dp.x / .16), floor(dp.y / 3.6))), band(.5)); col += w[12] * mix(vec3(.052, .037, .026), vec3(.100, .076, .055), clamp(mid * .7 + pl * .3, 0., 1.)); }
    if (w[14] > .004) col += w[14] * mix(vec3(.046, .043, .040), vec3(.074, .069, .062), clamp(mid * .5 + sm * .5, 0., 1.)) * (.84 + .18 * fine + .14 * grit);
    if (w[11] > .004) col += w[11] * vec3(.170, .140, .098) * (.92 + .12 * fine);
    ${EDGES ? 'col += kb * vec3(.128, .123, .112) * (.90 + .12 * mid + .08 * grit);' : `// the kerb: a thin pale edge wherever pavement meets planting
    float kerb = (1. - smoothstep(.10, .46, abs(hardK - softK))) * smoothstep(.82, .96, hardK + softK); col = mix(col, vec3(.112, .108, .099), kerb * min(.72, .30 / max(tx, .30)));`}
    // tree cover: cool, soft shade and leaf litter on the ground below it
    float soft = w[0] + w[1] + w[9] + w[10] + w[6]; col = mix(col, col * vec3(.72, .74, .74), tone.b * (.55 + .35 * soft));
    // alpha says what the ground is, for the near ground's shader: 1 living, .8 paved, .6 asphalt
    gl_FragColor = vec4(col, 1. - .4 * (w[2] + w[3]) - .2 * (w[4] + w[13] + w[12] + w[15] + kb));
  }`;

const MARK_VS = `
  precision highp float;
  attribute vec4 iA, iB; uniform vec4 rect; uniform float near; varying vec2 vP; varying vec4 vB; varying vec2 vW;
  void main() { float pad = rect.w * 1.5; vec2 l = position.xy * (iB.xy * .5 + pad); float c = cos(iA.z), s = sin(iA.z);
    bool copy = iB.w > 127.5 && (iB.z < 1.5 || iB.z == 3. || iB.z == 12.);                                    // the modelled street paints this one itself near the camera
    vP = l; vB = copy ? iB - vec4(0., 0., 0., 128.) : iB; vec2 g = iA.xy + mat2(c, s, -s, c) * l; vW = g; gl_Position = copy && near > .5 ? vec4(3., 3., 3., 1.) : vec4((g - rect.xy) / rect.z * 2. - 1., 0., 1.); }`;
const MARK_FS = `
  precision highp float; uniform vec4 rect; varying vec2 vP; varying vec4 vB; varying vec2 vW;
  ${NOISE}
  float T;
  float ed(float x) { return clamp(x / T + .5, 0., 1.); }
  float bar(float d, float wd) { return ed(d + wd * .5) - ed(d - wd * .5); }                           // exact box filter of a stripe, also when it is thinner than a texel
  float rep(float x, float per, float wd) { float a = wd / per; return per < T * 2.2 ? a : mix(bar((fract(x / per + .5) - .5) * per, wd), a, smoothstep(per * .25, per * .5, T)); }
  float box(vec2 q, vec2 h) { return ed(h.x - abs(q.x)) * ed(h.y - abs(q.y)); }
  float frame(vec2 q, vec2 h, float wd) { return box(q, h + wd * .5) - box(q, h - wd * .5); }
  float ring(vec2 q, float r, float wd) { return bar(length(q) - r, wd); }
  void main() {
    T = rect.w; vec2 q = vP, h = vB.xy * .5; int ty = int(vB.z + .5), c = int(vB.w + .5);
    vec3 white = vec3(.36, .36, .34), yellow = vec3(.36, .225, .030), col = white; float a = 0.;
    float wear = .60 + .40 * smoothstep(.25, .7, opN(vW / 1.9)) ;
    if (ty == 0 || ty == 1 || ty == 12 || ty == 14) {
      a = ed(h.y - abs(q.y)); if (ty == 12) a = bar(abs(q.y) - .16, .11);
      a *= ed(h.x - abs(q.x)); 
      // Outside the surveyed core the source repeats the same dash at the centre
      // of every chord. Give each stripe a stable phase from its lateral position.
      if (ty == 1) a *= rep(q.x + (vB.w - float(c)) * 12.2, 12.2, 3.05);
      col = c == 1 ? yellow : c == 2 ? vec3(.118, .112, .100) : c == 3 ? vec3(.021, .057, .034) : white; a *= c == 2 ? 1. : wear * .92;
    } else if (ty == 2) { a = rep(q.x + h.x, 2.65, .11) * ed(h.y - abs(q.y)) * ed(h.x + .06 - abs(q.x)); if (c == 1) a = max(a, bar(q.y - h.y, .11) * ed(h.x - abs(q.x))); a *= wear * .86;
      // oil and tyre wear in the stalls, so a lot is never one flat grey
      float k = (1. - smoothstep(.2, 1., abs(fract((q.x + h.x) / 2.65) - .5) * 2.)) * box(q, h - vec2(.1, .9)) * (.35 + .65 * opH(vec2(floor((q.x + h.x) / 2.65), floor(vW.y / 40.)))) * .20;
      vec3 o = vec3(.022); gl_FragColor = vec4(mix(o, col, a / max(a + k * (1. - a), 1e-4)), a + k * (1. - a)); return;
    } else if (ty == 3) { a = rep(q.x + h.x - .3, 1.22, .61) * ed(h.y - abs(q.y)) * ed(h.x - abs(q.x)) * wear * .95;
    } else if (ty == 4) {      // tennis (or pickleball): L x W is the whole painted slab, courts side by side every 16.5 m across W
      a = box(q, h); vec3 out_ = c == 1 ? vec3(.030, .066, .042) : c == 2 ? vec3(.038, .062, .058) : c == 3 ? vec3(.042, .078, .052) : vec3(.150, .046, .036), in_ = c == 1 ? vec3(.026, .056, .125) : c == 2 ? vec3(.030, .060, .120) : c == 3 ? vec3(.052, .098, .064) : vec3(.040, .082, .062);
      float n = max(1., floor(vB.y / 15. + .02)), pw = vB.y / n; vec2 k = vec2(q.x, (fract((q.y + h.y) / pw) - .5) * pw); vec2 ch = vec2(11.89, 5.485) * min(1., min(vB.x / 30., pw / 14.));
      float sc = ch.x / 11.89; col = mix(out_, in_, box(k, ch)); float l = frame(k, ch, .07);
      l = max(l, bar(abs(k.y) - 4.115 * sc, .06) * ed(ch.x - abs(k.x))); l = max(l, bar(abs(k.x) - 6.40 * sc, .06) * ed(4.115 * sc - abs(k.y))); l = max(l, bar(k.y, .06) * ed(6.40 * sc - abs(k.x)));
      col *= .92 + .14 * opN(vW / 5.); col = mix(col, white, l * .9); col = mix(col, vec3(.05), bar(k.x, .10) * ed(6.2 * sc - abs(k.y)) * .8);
    } else if (ty == 5) {      // basketball
      a = box(q, h); vec3 g = c == 1 ? vec3(.045, .080, .055) : c == 2 ? vec3(.034, .056, .100) : c == 3 ? vec3(.128, .052, .038) : vec3(.108, .102, .092); vec2 ch = min(h - .9, vec2(14.3, 7.6)); float sc = ch.y / 7.6;
      col = g * (.92 + .14 * opN(vW / 4.)); vec2 e = vec2(ch.x - abs(q.x), q.y); float key = box(e - vec2(2.9 * sc, 0.), vec2(2.9, 2.4) * sc); col = mix(col, c == 0 ? vec3(.085, .040, .030) : g * .62, key * .8);
      float l = max(frame(q, ch, .06), max(bar(q.x, .06) * ed(ch.y - abs(q.y)), ring(q, 1.8 * sc, .06))); l = max(l, max(frame(e - vec2(2.9 * sc, 0.), vec2(2.9, 2.4) * sc, .06), ring(e - vec2(1.6 * sc, 0.), 6.4 * sc, .06) * ed(e.x))); col = mix(col, white, l * .85);
    } else if (ty == 6) {      // running track: the outer edge is a stadium L x W, lanes 1.22 m
      float r = h.y, sx = h.x - h.y, dO = length(vec2(max(abs(q.x) - sx, 0.), q.y)) - r, lanes = floor(clamp(vB.w / 16., 4., 9.)); int cc = c % 16; float wd = lanes * 1.22;
      a = ed(-dO) * ed(dO + wd); vec3 g = cc == 1 ? vec3(.050, .085, .190) : cc == 2 ? vec3(.052, .050, .050) : cc == 3 ? vec3(.098, .044, .036) : vec3(.172, .056, .038); col = g * (.90 + .16 * opN(vW / 7.) + .06 * opN(vW / 1.3));
      float l = rep(dO, 1.22, .055); col = mix(col, white, l * .62);
    } else if (ty == 7) {      // football / soccer / plain field on turf
      a = box(q, h); int cc = c % 8, syn = c / 8; vec3 g = syn == 1 ? vec3(.030, .064, .020) : vec3(.0275, .0490, .0165); float m = step(.5, fract(q.x / 9.14)) ; m = mix(.5, m, 1. - smoothstep(1., 4., T));
      col = g * (.90 + .12 * m + .16 * (opN(vW / 6.) - .5) + .10 * opN(vW / 1.1)); float worn = syn == 1 ? 0. : smoothstep(.62, .85, opN(vW / 5. + 3.)) * (1. - smoothstep(6., 14., abs(q.y))) * .14; col = mix(col, vec3(.100, .082, .048), worn);
      float l = 0.; vec2 i = h - 1.5;
      if (cc == 1) { i = min(i, vec2(54.9, 24.4)); l = frame(q, i, .12); float y = abs(q.x); l = max(l, rep(q.x, 4.572, .10) * ed(45.8 - y) * ed(i.y - abs(q.y))); l = max(l, rep(q.x, .9144, .10) * bar(abs(q.y) - 6., .6) * ed(45.7 - y)); vec3 ez = c > 15 ? vec3(.140, .060, .025) : g * .8; col = mix(col, ez, ed(y - 45.8) * box(q, i) * .8); }
      if (cc == 2) { l = frame(q, i, .12); l = max(l, bar(q.x, .12) * ed(i.y - abs(q.y))); l = max(l, ring(q, 9.15, .12)); vec2 e = vec2(i.x - abs(q.x), q.y); l = max(l, frame(e - vec2(8.25, 0.), vec2(8.25, 20.15), .12) * ed(i.y - abs(q.y))); l = max(l, frame(e - vec2(2.75, 0.), vec2(2.75, 9.16), .12)); }
      col = mix(col, white, l * .62);
    } else if (ty == 8) {      // ball field: the box is 2R x 2R round the plate, facing +x; W codes nothing, colour c: 0 grass infield, 1 skinned infield
      float R = h.x, r = length(q); vec2 d = vec2(q.x + q.y, q.x - q.y) * .70711; float fan = ed(min(d.x, d.y) + 1.5), bs = c == 1 ? 18.3 : 27.4; vec2 m = vec2(bs * .70711, 0.);
      float skin = fan * ed(bs * 1.06 - length(q - m)); float inf_ = c == 1 ? 0. : box(d - bs * .5, vec2(bs * .5 - 1.6)); skin = max(skin * (1. - inf_), ed(4. - r)); skin = max(skin, ed(1.6 - length(q - m * .94)) * .95);
      vec3 clay = vec3(.150, .088, .050) * (.90 + .16 * opN(vW / 2.6)), g = vec3(.040, .062, .018) * (.90 + .10 * step(.5, fract(q.x / 8.)) + .10 * opN(vW / 3.));
      float gr = fan * ed(R - r); a = max(gr * .85, skin); col = mix(g, clay, skin / max(a, .001)); col = mix(col, clay * .95, fan * bar(r - R + 2., 4.) * .8);
      float l = max(bar(d.y, .10) * ed(d.x) * ed(R - r), bar(d.x, .10) * ed(d.y) * ed(R - r)); a = max(a, l * .8); col = mix(col, white, l * .8);
    } else if (ty == 10) { float e = length(q / h); a = clamp((1. - e) * min(h.x, h.y) / T + .5, 0., 1.); col = c == 1 ? vec3(.058, .090, .026) : c == 2 ? vec3(.120, .070, .042) : c == 3 ? vec3(.014, .026, .026) : vec3(.215, .185, .135); col *= .93 + .12 * opN(vW / 3.); }
    else { a = box(q, h); col = c == 1 ? vec3(.120, .070, .042) : c == 2 ? vec3(.040, .062, .110) : c == 3 ? vec3(.040, .080, .050) : vec3(.110, .104, .092); col *= .92 + .14 * opN(vW / 3.); }
    gl_FragColor = vec4(col, a);
  }`;

export function makePainter({ THREE, renderer, N, LEVELS, arrayTex, packer = () => null, lay }) {   // packer: opus/pack7.js, or null = the tiles lie on the card as they are painted
  const gl = renderer.getContext(), P = renderer.properties;
  const rt = new THREE.WebGLRenderTarget(N, N, { depthBuffer: false, stencilBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, colorSpace: THREE.SRGBColorSpace, internalFormat: 'SRGB8_ALPHA8' });
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), scene = new THREE.Scene(); scene.matrixWorldAutoUpdate = false;
  const U = { tCls: { value: null }, tTone: { value: null }, toneBox: { value: new THREE.Vector4() }, rect: { value: new THREE.Vector4() }, cell: { value: new THREE.Vector2() }, have: { value: 1 }, near: { value: 0 } };
  const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const opt = { depthTest: false, depthWrite: false, toneMapped: false, fog: false };
  const base = new THREE.Mesh(tri, new THREE.ShaderMaterial({ ...opt, uniforms: U, vertexShader: 'varying vec2 vUv; void main() { vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: baseText(), blending: THREE.NoBlending }));
  const markMat = new THREE.ShaderMaterial({ ...opt, uniforms: { rect: U.rect, near: U.near }, vertexShader: MARK_VS, fragmentShader: MARK_FS, side: THREE.DoubleSide, forceSinglePass: true, transparent: true,   // (one pass: with two, one of its two programs was not waited for: a stop of 1 s)
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
  const none = new THREE.InstancedBufferGeometry(), marks = new THREE.Mesh(none, markMat);
  base.frustumCulled = marks.frustumCulled = false; base.renderOrder = 0; marks.renderOrder = 1; scene.add(base, marks);
  const quad = new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3);
  const fbo = [];
  // parts: [{ x0, z0, size, px, pz, pw, cell:{tex, geo, x0, z0} | null }]   (px, pz, pw: where in the tile, 0..1)
  function render(parts, near) {
    U.near.value = near ? 1 : 0;
    const old = renderer.getRenderTarget(), face = renderer.getActiveCubeFace(), lvl = renderer.getActiveMipmapLevel(), ac = renderer.autoClear;
    renderer.autoClear = false;
    for (const q of parts) {
      const n = q.pw * N; rt.viewport.set(q.px * N, q.pz * N, n, n); rt.scissor.copy(rt.viewport); rt.scissorTest = true;
      renderer.setRenderTarget(rt); U.rect.value.set(q.x0, q.z0, q.size, q.size / n);
      if (q.cell) { U.have.value = 1; U.tCls.value = q.cell.tex; U.cell.value.set(q.cell.x0, q.cell.z0); marks.visible = !!q.cell.geo; if (q.cell.geo) marks.geometry = q.cell.geo; } else { U.have.value = 0; marks.visible = false; }
      rt.texture.generateMipmaps = q === parts[parts.length - 1]; renderer.render(scene, cam);
    }
    rt.texture.generateMipmaps = true; renderer.setRenderTarget(old, face, lvl); renderer.autoClear = ac;
  }
  // (22 Dec) its programs are built off the page first: false = not yet, ask again (opus/surface.js work)
  let mats = null, built = false;
  function ready() {
    if (built || !renderer.waitless) return true;
    if (!mats) { const old = renderer.getRenderTarget(), face = renderer.getActiveCubeFace(), lvl = renderer.getActiveMipmapLevel(); marks.visible = true; renderer.setRenderTarget(rt); mats = [...renderer.compile(scene, cam)]; renderer.setRenderTarget(old, face, lvl); }
    return built = mats.every((m) => { const p = P.get(m).currentProgram; return !p || p.isReady(); });
  }
  return { U, rt, quad, ready, add: (o) => { if (o) { scene.add(o); mats = null; built = false; } },
    // done: called when the tile lies in its layer (packed: some pictures later). whole: packed in one go (the camera stands)
    paint(parts, layer, near, done, whole) {
      render(parts, near); const pack = packer(); if (pack) return pack.take(rt.texture, N, N, LEVELS, true, lay(layer), done, { whole }); const src = P.get(rt.texture).__webglTexture, S = renderer.state;
      if (!fbo.length) for (let l = 0; l < LEVELS; l++) { const f = gl.createFramebuffer(); S.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, src, l); fbo.push(f); }
      S.bindTexture(gl.TEXTURE_2D_ARRAY, typeof arrayTex === 'function' ? arrayTex() : arrayTex);
      for (let l = 0, w = N; l < LEVELS; l++, w >>= 1) { S.bindFramebuffer(gl.FRAMEBUFFER, fbo[l]); gl.copyTexSubImage3D(gl.TEXTURE_2D_ARRAY, l, 0, 0, layer, 0, 0, w, w); }
      S.bindFramebuffer(gl.FRAMEBUFFER, null); done?.();
    },
    // the tile's mean colours, n x n (the far map's bake)
    read(parts, n) { render(parts); const l = Math.round(Math.log2(N / n)), f = gl.createFramebuffer(), b = new Uint8Array(n * n * 4), S = renderer.state;
      S.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, P.get(rt.texture).__webglTexture, l); gl.readPixels(0, 0, n, n, gl.RGBA, gl.UNSIGNED_BYTE, b); S.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(f); return b; },
    // a cell's marks: 12 bytes each (see tools: x, z in 1/32 m from the cell's corner -256 m, angle 1/10000 rad, length and width 1/16 m, type, colour)
    geometry(dv, from, count, x0, z0) {
      if (!count) return null; const A = new Float32Array(count * 4), B = new Float32Array(count * 4);
      for (let i = 0; i < count; i++) { const o = from + i * 12; A[i * 4] = x0 - 256 + dv.getUint16(o, true) / 32; A[i * 4 + 1] = z0 - 256 + dv.getUint16(o + 2, true) / 32; A[i * 4 + 2] = dv.getUint16(o + 4, true) / 10000;
        B[i * 4] = dv.getUint16(o + 6, true) / 16; B[i * 4 + 1] = dv.getUint16(o + 8, true) / 64; B[i * 4 + 2] = dv.getUint8(o + 10); B[i * 4 + 3] = dv.getUint8(o + 11);
        if (B[i * 4 + 2] === 1) {
          const a = A[i * 4 + 2], lateral = A[i * 4 + 1] * Math.cos(a) - A[i * 4] * Math.sin(a);
          const phase = lateral / 9.7;
          B[i * 4 + 3] += (phase - Math.round(phase)) * .94;
        }
      }
      const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', quad.clone()); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = count;
      g.setAttribute('iA', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(B, 4)); return g; } };
}
