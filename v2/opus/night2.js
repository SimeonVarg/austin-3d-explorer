// Night (Claude Opus 5.6, Jan 2, 2027). The city keeps its day programs: for a night picture it is drawn once as pure paint (no sun, one even
// white light, glass painted in a key colour), and ONE pass over that picture then makes all the light: sky, street lamps, the rooms behind
// every window, haze. So night needs no new city programs, comes without a new start of the page, and houses that are still loading are dark, not lit.
import * as THREE from 'three';
const Q = new URLSearchParams(location.search), num = (k, d) => (Q.has(k) && Number.isFinite(+Q.get(k)) ? +Q.get(k) : d);
export const PAINT = .5, KEY = .40;      // white paint and the key colour of glass in the paint picture (linear, before the screen's code)

const COMMON = `
  precision highp float; precision highp int; precision highp sampler2D; precision highp usampler2D;
  uniform sampler2D tDepth; uniform mat4 uCam, uInv, uVP; uniform vec2 uSize; uniform vec3 uEye; uniform float uNight, uTime;
  // (the lake, parking lots and far streets lie at height 0 and write no depth: there the ray itself finds the ground, as in contact.js)
  vec3 viewAt(ivec2 p) { float d = texelFetch(tDepth, clamp(p, ivec2(0), ivec2(uSize) - 1), 0).r; vec2 s = (vec2(p) + .5) / uSize * 2. - 1.; vec4 q = uInv * vec4(s, ZED(d), 1.); vec3 P = q.xyz / q.w;
    if (P.z < -11000. && uEye.y > 0.) { vec3 r = vec3(s.x * uInv[0][0], s.y * uInv[1][1], -1.); float y = uCam[0].y * r.x + uCam[1].y * r.y - uCam[2].y; if (y < -1e-4 && uEye.y > 0.) { float t = uEye.y / -y; if (t < 11000.) P = r * t; } } return P; }
  uint pcg(uint v) { uint s = v * 747796405u + 2891336453u, w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return (w >> 22u) ^ w; }
  float h1(ivec3 p, int k) { uint v = pcg(uint(p.x + 32768) + pcg(uint(p.y + 32768) + pcg(uint(p.z + 32768) + uint(k) * 7919u))); return float(v >> 8) / 16777216.; }
  float vn(vec2 p) { ivec2 i = ivec2(floor(p)); vec2 f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h1(ivec3(i, 0), 9), h1(ivec3(i + ivec2(1, 0), 0), 9), f.x), mix(h1(ivec3(i + ivec2(0, 1), 0), 9), h1(ivec3(i + ivec2(1, 1), 0), 9), f.x), f.y); }
  uniform vec3 uZen, uHor, uGlow;      // sky high up, sky at the horizon, the warm light of the city in the air
  uniform vec3 uSet; uniform vec2 uSun; uniform float uHaze;      // the colour over the place where the sun went down, and where that is
  vec3 sky(vec3 d) { float y = max(d.y, 0.), h = exp(-y * 4.5), g = exp(-y * 22.), a = max(dot(d.xz / max(length(d.xz), 1e-4), uSun), 0.); return mix(uZen, uHor, h) + uGlow * g + uSet * (exp(-y * 9.) * (.25 + .75 * a * a * a) + .35 * exp(-y * 3.5) * a * a); }
`;

const COMPOSE = COMMON + `
  uniform vec4 uLow; uniform sampler2D tImg, tAO, tSpot, tLampN, tLampF, tFacts; uniform usampler2D tMap; uniform vec4 uBoxN, uBoxF, uMap;
  uniform vec3 uUp, uSide; uniform float uBack, uLit, uRoom, uLamp, uGrid, uEmit, uShow, uBare;
  vec3 lin(vec3 c) { return mix(c / 12.92, pow((c + .055) / 1.055, vec3(2.4)), step(.04045, c)); }
  // the screen's tone curve backwards (main.js CustomToneMapping), so that the picture is light again
  vec3 undo(vec3 c, out float peak) {
    peak = max(c.r, max(c.g, c.b)); const float S = .52, D = .48; if (peak > S) { float p = D * D / max(1. - peak, .02) - D + S; c *= p / peak; peak = p; }
    float yo = dot(c, vec3(.2126, .7152, .0722)), y = yo; for (int i = 0; i < 3; i++) y = max(0., (yo - .00263 * (1. - smoothstep(.005, .07, y))) / mix(.84, 1.026, smoothstep(.018, .31, y)));
    c = max((c - vec3(.0021, .0027, .0032) * (1. - smoothstep(.005, .07, y))) / mix(.84, 1.026, smoothstep(.018, .31, y)), 0.); return max(vec3(y) + (c - y) / .944, 0.);
  }
  vec3 lampAt(vec2 p) { vec2 a = (p - uBoxN.xy) / uBoxN.z, b = (p - uBoxF.xy) / uBoxF.z; vec2 e = min(a, 1. - a); float k = smoothstep(0., .06, min(e.x, e.y));
    vec3 f = all(greaterThan(b, vec2(0.))) && all(lessThan(b, vec2(1.))) ? textureLod(tLampF, b, 0.).rgb : vec3(0.); return k > 0. ? mix(f, textureLod(tLampN, a, 0.).rgb, k) : f; }
  // street lamps hang 8.7 m up and shine down: full light near the ground, almost none above them, a weak glow from the lit street higher up
  float reach(float y) { return (1. - smoothstep(4.5, 10.5, y)) * .90 + .10 * exp(-max(y, 0.) / 26.); }
  vec3 kelvin(float k) { return k < .5 ? mix(vec3(1., .54, .21), vec3(1., .71, .41), k * 2.) : mix(vec3(1., .71, .41), vec3(1., .92, .79), k * 2. - 1.); }

  // lit from the ground: the UT Tower (white or orange), the dome of the Capitol, the crown of the Frost tower and three more crowns; the walls of the Capitol; the stadium under its own lamps
  uniform vec2 uTower;
  vec3 floods(vec3 w, vec3 n, vec3 paint) { vec3 o = vec3(0.); if (w.y < 1.) return o;
    if (w.y > 22.) { vec4 A = vec4(0.), B = vec4(0.); vec3 c = vec3(0.); float low = .2;      // x, z, from, to
      if (distance(w.xz, vec2(-4.5, -26.8)) < 17.) { A = vec4(-4.5, -26.8, 23., 100.); low = .5; c = mix(vec3(1., .87, .66), vec3(.82, .115, .009) * (w.y > 73.6 ? 1. : mix(1.7, .5, smoothstep(26., 72., w.y))), w.y > 73.6 ? uTower.y : uTower.x);
        vec2 d = w.xz - A.xy, q = abs(vec2(d.x * .99635 + d.y * .08542, d.y * .99635 - d.x * .08542)); float m = min(q.x, q.y); if (abs(max(q.x, q.y) - 8.3) < .12 && m * m + (w.y - 77.4) * (w.y - 77.4) < 3.04) return vec3(2.2, 1.6, 1.6); }
      else if (distance(w.xz, vec2(-98.6, 1262.)) < 24.) { A = vec4(-98.6, 1262., 34., 95.); low = 1.25; c = vec3(1.46, 1.85, 2.24); }
      else if (distance(w.xz, vec2(-337.2, 2184.3)) < 39.) { A = vec4(-337.2, 2184.3, 118., 162.); low = .25; c = vec3(.92, .95, 1.) * 1.2; }
      else if (distance(w.xz, vec2(-1122., 2033.)) < 62.) { A = vec4(-1122., 2033., 200., 210.); c = vec3(.93, .96, 1.); }
      else if (distance(w.xz, vec2(-998., 2072.)) < 62.) { A = vec4(-998., 2072., 158., 176.); c = vec3(.93, .96, 1.); }
      else if (distance(w.xz, vec2(-709., 1823.)) < 62.) { A = vec4(-709., 1823., 259., 262.); c = vec3(.66, .80, .96); }
      else if (distance(w.xz, vec2(-503.1, 2360.3)) < 62.) { A = vec4(-503.1, 2360.3, 190., 212.); c = vec3(.80, .90, 1.); }
      if (A.w > 0. && w.y > A.z && w.y < A.w + 6.) { vec2 d = w.xz - A.xy; float up = clamp((w.y - A.z) / (A.w - A.z), 0., 1.); o += c * (.35 + .65 * clamp(dot(n.xz, d / max(length(d), .01)), 0., 1.)) * mix(low, 1., up) * smoothstep(0., 3., w.y - A.z) * (1. - .55 * clamp(n.y, 0., 1.)) * 1.5; } }
    if (w.y < 41. && distance(w.xz, vec2(-98.6, 1260.5)) < 96.) { vec2 d = w.xz - vec2(-98.6, 1260.5); const float cs = .95106, sn = .30902; vec2 q = abs(vec2(d.x * cs + d.y * sn, d.y * cs - d.x * sn)); float k = 0.; if (q.x < 89. && q.y < 31. && w.y < 33.) k = mix(1., .62, (w.y - 1.2) / 31.8) * (1. - smoothstep(29., 33., w.y)); if (q.x < 27. && q.y < 54. && w.y < 40.) k = max(k, mix(1., .62, (w.y - 1.2) / 38.8) * (1. - smoothstep(36., 40., w.y)));
      o = max(o, vec3(1.12, 1.42, 1.72) * k * (1. - smoothstep(.25, .8, n.y)) * .42); }
    return o; }
  vec3 stadium(vec3 w, vec3 n, vec3 paint) { if (w.x < 516. || w.x > 778. || w.z < 106. || w.z > 391. || w.y < -2. || w.y > 62.) return vec3(0.);
    vec3 a = vec3(541., 67., clamp(w.z, 190., 315.)) - w, b = vec3(759., 65., clamp(w.z, 222., 317.)) - w; float da = length(a), db = length(b), s = max(dot(n, a / da), 0.) * 1.15 * min(1.6, 95. / (da + 12.)) * smoothstep(.05, .32, -a.x / da) + max(dot(n, b / db), 0.) * min(1.6, 95. / (db + 12.)) * smoothstep(.05, .32, b.x / db);
    s = (s + .16 * max(n.y, 0.)) * smoothstep(107., 122., w.z) * (1. - smoothstep(372., 386., w.z)); return vec3(1., .975, .93) * s * .8; }

  // one room behind the glass. w place, n wall, v from the eye, px metres in a pixel
  uint house(vec3 w, vec3 n) {
    vec2 q = (w.xz - uMap.xy) / uMap.z; ivec2 m = ivec2(floor(q)); uint id = all(greaterThanEqual(m, ivec2(0))) && all(lessThan(m, ivec2(int(uMap.w)))) ? texelFetch(tMap, m, 0).r : 0u;
    if (id == 0u) { m = ivec2(floor((w.xz - n.xz * 2.5 - uMap.xy) / uMap.z)); if (all(greaterThanEqual(m, ivec2(0))) && all(lessThan(m, ivec2(int(uMap.w))))) id = texelFetch(tMap, m, 0).r; }
    return id; }
  vec3 rooms(uint id, vec3 w, vec3 n, vec3 v, float px) {
    vec4 A = id > 0u ? texelFetch(tFacts, ivec2(int(id) * 2 % 2048, int(id) * 2 / 2048), 0) : vec4(0., 3.3, 0., 0.); vec4 B = id > 0u ? texelFetch(tFacts, ivec2((int(id) * 2 + 1) % 2048, (int(id) * 2 + 1) / 2048), 0) : vec4(0., 9., 0., 0.);
    int kind = int(A.x + .5), seed = int(B.x + .5) + int(id) * 3; float H = clamp(A.y, 2.6, 6.);
    if (kind == 0) kind = B.y > 14. ? 2 : 5;
    float cs = cos(uGrid), sn = sin(uGrid); vec2 g = vec2(w.x * cs + w.z * sn, -w.x * sn + w.z * cs), gn = vec2(n.x * cs + n.z * sn, -n.x * sn + n.z * cs), gv = vec2(v.x * cs + v.z * sn, -v.x * sn + v.z * cs);
    bool fx = abs(gn.x) > abs(gn.y); float u = fx ? g.y : g.x, du = fx ? gv.y : gv.x, dn = max(-dot(v, n), .08), fy = w.y / H - A.z, fl = floor(fy); fy -= fl; int F = int(fl), side = fx ? (gn.x > 0. ? 1 : 2) : (gn.y > 0. ? 3 : 4);
    if (A.w > 0. && fl > A.w) kind = 2;
    bool office = kind == 1 || kind == 8, ground = w.y < 4.6;
    float W = office ? 3. : kind == 3 ? 3.9 : kind == 2 ? 3.3 + 1.4 * h1(ivec3(seed, 1, 1), 1) : 3.4, c = u / W + float(side) * 17.3, ci = floor(c), cu = c - ci; int C = int(ci);
    float r1 = h1(ivec3(C, F, seed), side), r2 = h1(ivec3(C, F, seed), side + 8), r3 = h1(ivec3(C, F, seed), side + 16), on = 0., b = 1., tint = .5, mean = .3, D = 4.5;
    if (office) {      // a floor is one tenant: dark, a few late rooms, half of it, or all of it while it is cleaned
      float f1 = h1(ivec3(F, seed, side / 3), 31), f2 = h1(ivec3(F, seed, 5), 32), p = f1 < .42 ? .05 : f1 < .74 ? .20 : f1 < .93 ? .46 : .80; if (kind == 8) p = min(.9, p * 1.3 + .04);
      float z = h1(ivec3((C + F) / (2 + seed % 3), F, seed), side + 40); on = step(mix(r1, z, .7), p); b = (.28 + 1.2 * f2 * f2 * f2) * (.45 + .9 * r2); tint = .62 + .38 * h1(ivec3(F, seed, 2), 33); mean = p; D = 9.; }
    else if (kind == 2 || kind == 5 || kind == 0) { float p = kind == 2 ? .22 + .22 * h1(ivec3(seed, 4, 4), 7) : .34; on = step(r1, p); b = .07 + 2.3 * r2 * r2 * r2 * r2 + .34 * r2; tint = .06 + .72 * r3 * r3 + .1 * r2; mean = p * .55; if (r3 > .955) { b *= .45; tint = 2.; } }
    else if (kind == 3) { on = step(r1, .36); b = .14 + 1.1 * r2 * r2 * r2; tint = .16 + .30 * r3; mean = .36 * .5; }
    else if (kind == 4) { float f1 = h1(ivec3(F, seed, side), 31), z = h1(ivec3(C >> 1, F, seed), side + 40); on = step(z, f1 < .35 ? .08 : .34); b = .28 + .6 * r2 * r2; tint = .72 + .28 * h1(ivec3(seed, F, 1), 3); mean = .2; D = 7.; }
    else if (kind == 6) { on = step(r1, .045); b = .3 + .4 * r2; tint = .6; mean = .03; }
    else { on = 1.; b = .7 + .3 * r2; tint = .7; mean = .8; }
    if (ground && kind != 5) { float z = h1(ivec3(C >> 2, 77, seed), side); on = step(z, kind == 6 ? .25 : .62); b = .55 + .75 * z; tint = .35 + .5 * h1(ivec3(C >> 2, 78, seed), side); D = 8.; mean = .5; }
    vec3 T = tint > 1.5 ? vec3(.45, .62, 1.) : kelvin(tint), far = T * b * .52;
    // near by the room has depth: a ceiling with its lamps, a back wall, things that stand in it, curtains
    vec3 near_ = far; float close = 1. - smoothstep(.24, .62, px);
    if (close > .01 && on > .5) {
      float top = H * .90, y = fy * H, X = cu * W; int o = int(r3 * 97.); float tb = D / dn, tc = v.y > 1e-3 ? (top - y) / v.y : 1e4, tf = v.y < -1e-3 ? y / -v.y : 1e4, t = min(tb, min(max(tc, 0.), tf));
      vec2 at = vec2(X + du * t, dn * t); float hy = y + v.y * t; vec3 col;
      if (t == tf) col = T * .16 * (1. - .5 * at.y / D);
      else if (t == max(tc, 0.)) { float lamp; if (office || kind == 4) { vec2 e = abs(fract(vec2((u + du * t) / 2.4, at.y / 3.)) - .5); lamp = step(e.x, .13) * step(e.y, .21) * 3.4; } else { vec2 e = vec2(mod(u + du * t, W) - W * .5, at.y - D * .45); float rr = dot(e, e); lamp = smoothstep(.10, .04, rr) * 5. + .55 / (1. + rr * 1.6); } col = T * (.34 + lamp); }
      else { float lamp = exp(-abs(hy - H * .62) * .55) * .62 + .14; float stuff = h1(ivec3(int(floor((u + du * t) / .9)), F, seed), side + 50), hi = .5 + 1.5 * stuff * stuff; lamp *= hy < hi ? .30 + .25 * stuff : 1.; if (h1(ivec3(int(floor((u + du * t) / 1.7)), F, seed), 51) > .72 && abs(hy - 1.7) < .38) lamp *= .55; col = T * lamp * vec3(1., .97, .93); }
      near_ = col * b * 1.15;
      if (!office && kind != 4 && !ground) { float k = fract(r3 * 7.13), e = min(cu, 1. - cu), fold = .78 + .22 * sin(X * 38. + r1 * 9.); vec3 cloth = T * b * .46 * fold; if (k < .26) near_ = cloth; else if (k < .62) near_ = mix(near_, cloth * .8, smoothstep(.30, .285, e)); else if (k < .72) near_ = mix(near_, cloth * .6, step(1. - fract(r3 * 31.) * .8, fy)); }
      else if (office && fract(r3 * 7.13) < .30) near_ = mix(near_, T * b * (.30 + .10 * step(.5, fract(y * 9.))), step(1. - fract(r3 * 31.) * .7, fy));
    } else if (on < .5) { near_ = far = vec3(.0007, .0008, .0011) + T * .0022 * r2 * r2; on = 1.; mean = 0.; if (true) return near_ * uRoom; }
    // a room smaller than a pixel: the mean of its wall
    vec3 c0 = mix(far * (.45 + 1.1 * smoothstep(.25, .85, fy) * smoothstep(1., .9, fy)), near_, close); return mix(c0 * on, T * b * .5 * mean, smoothstep(.55, 1.6, px / W)) * uRoom;
  }

  void main() {
    ivec2 p = ivec2(gl_FragCoord.xy); vec3 P = viewAt(p); float dist = length(P); vec3 w = (uCam * vec4(P, 1.)).xyz, v = normalize(w - uEye); float peak; vec3 x; if (uBare > 0.) { x = max(texelFetch(tImg, p, 0).rgb, 0.) * uBare; peak = max(x.r, max(x.g, x.b)); } else x = undo(lin(texelFetch(tImg, p, 0).rgb), peak);
    if (dist > (uBare > 0. ? 3300. : 11500.)) { gl_FragColor = vec4(sky(v), 0.); return; }
    vec3 a = viewAt(p + ivec2(1, 0)) - P, b = P - viewAt(p - ivec2(1, 0)), c = viewAt(p + ivec2(0, 1)) - P, d = P - viewAt(p - ivec2(0, 1));
    vec3 n = normalize(mat3(uCam) * cross(abs(a.z) < abs(b.z) ? a : b, abs(c.z) < abs(d.z) ? c : d)); if (dot(n, v) > 0.) n = -n;
    float px = dist * uInv[1][1] * 2. / uSize.y, ao = uBare > 0. ? 1. : texelFetch(tAO, p / 2, 0).a;
    // the key colours: glass is r = b, water is g = b
    float glass = clamp((min(x.r, x.b) - x.g * 1.02) / ${KEY.toFixed(3)}, 0., 1.), lake = clamp((min(x.g, x.b) - x.r * 1.02) / ${KEY.toFixed(3)}, 0., 1.); glass = glass < .06 ? 0. : glass; bool pool = x.b > .70 && x.r < .20 * x.b && x.g > .70 * x.b && x.g < .95 * x.b; x = max(x - ${KEY.toFixed(3)} * lake * vec3(0., 1., 1.), 0.); lake = lake < .6 || pool ? 0. : lake;
    x = max(x - ${KEY.toFixed(3)} * glass * vec3(1., 0., 1.), 0.); float hot = smoothstep(.56, .80, max(x.r, max(x.g, x.b))); vec3 E = x * hot, paint = min(x * (1. - hot) / ${PAINT.toFixed(3)}, .92);
    if (uShow > 0.) { gl_FragColor = vec4(uShow < 1.5 ? x : uShow < 2.5 ? vec3(glass, lake, hot) : uShow < 3.5 ? n * .5 + .5 : uShow < 4.5 ? lampAt(w.xz) * .3 : vec3(ao), 0.); return; }
    bool flat_ = n.y > .6; vec3 amb = mix(uSide, uUp, clamp(n.y * .5 + .5, 0., 1.)) * mix(.55, 1., smoothstep(0., 60., w.y)), L = vec3(0.); uint id = house(w, n); L = lampAt(w.xz + n.xz * 2.2) * uLamp * (flat_ && id == 0u ? 1. : reach(w.y) * (flat_ ? 1. : .62)) + floods(w, n, paint) + stadium(w, n, paint) + texelFetch(tSpot, p, 0).rgb;
    if (uLow.w > 0.) {      // the last low sun: it reaches only what stands above the roofs around it
      float up = w.y - uLow.y * 260. - 14. * (vn(w.xz * .02) - .5), on = smoothstep(0., 16., up) * max(dot(n, normalize(vec3(uSun.x, .07, uSun.y))), 0.); L += vec3(1.55, .78, .30) * uLow.w * on; }
    { vec2 q = (w.xz + n.xz * 14. - uBoxF.xy) / uBoxF.z; if (all(greaterThan(q, vec2(.01))) && all(lessThan(q, vec2(.99)))) amb += textureLod(tLampF, q, 3.3).rgb * vec3(1., .90, .74) * uLamp * uBack * (exp(-max(w.y, 0.) / 22.) + .055) * (flat_ ? .20 : 1.); }
    if (pool) E = vec3(.012, .100, .135) * (.70 + .55 * vn(w.xz * 1.1 + uTime * .25) + .35 * vn(w.zx * 2.7 - uTime * .4));      // a swimming pool with its lamps on
    vec3 col = paint * (amb * mix(ao * ao, ao, .5) + L * sqrt(ao)) + E * uEmit;
    if (glass > 0.) { float gold = uLow.w > 0. ? smoothstep(0., 16., w.y - uLow.y * 260.) * uLow.w : 0.; float f = .035 + .75 * pow(1. - max(-dot(v, n), 0.), 5.); vec3 r = reflect(v, n), env = r.y > 0. ? sky(r) * 1.5 : uGlow * .5 * exp(r.y * 5.) + lampAt(w.xz + r.xz * min(w.y / max(-r.y, .05), 120.)) * .011 * uLamp; vec3 G = env * f * 1.6 + vec3(.0012, .0016, .0022) + gold * vec3(1.5, .72, .26) * pow(max(dot(r, normalize(vec3(uSun.x, .07, uSun.y))), 0.), 24.) * (.25 + f);
      if (abs(n.y) < .75) G += rooms(id, w, n, v, px) * (1. - f) * .8; col = mix(col, G, glass); }
    if (lake > .5) { gl_FragColor = vec4(0., 0., 0., 1.); return; }
    float k = 1. - exp(-dist * uHaze); col = mix(col, uHor * mix(.7, 1.1, smoothstep(2500., 9000., dist)) + uGlow * .9, k); gl_FragColor = vec4(min(col, 40.), 0.);
  }`;

// the driving cars and the walkers that cars-over.js puts on the finished picture: their paint under the lamps of the street below them, and their own lamps
const GLUE = COMPOSE.slice(0, COMPOSE.lastIndexOf('void main()')) + `uniform mat4 gInv, gCam; uniform float uExp;
  void main() { ivec2 p = ivec2(gl_FragCoord.xy); vec4 q = texelFetch(tImg, p, 0); if (q.a + q.r + q.b <= 0.) discard; float k, part = q.a < .04 ? 1. : q.a; vec3 x = undo(lin(min(q.rgb / part, 1.)), k);      // (a small car covers a part of a dot)
    vec4 a = gInv * vec4((vec2(p) + .5) / vec2(textureSize(tImg, 0)) * 2. - 1., .5, 1.); vec3 d = normalize(mat3(gCam) * (a.xyz / a.w)), e = gCam[3].xyz;
    float t = d.y < -.004 ? min((e.y - .7) / -d.y, 3000.) : 3000.; vec3 w = e + d * t; float hot = q.a < .04 ? 1. : smoothstep(.56, .80, max(x.r, max(x.g, x.b)));
    vec3 c = x * (1. - hot) / ${PAINT.toFixed(3)} * (mix(uSide, uUp, .6) * .8 + lampAt(w.xz) * uLamp * .8) + x * hot * uEmit; c = mix(c, uHor * .7 + uGlow * .9, 1. - exp(-t * uHaze)) * uExp; c = 1. - exp(-c * 1.25);
    gl_FragColor = vec4(part * mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)), q.a); }`;

const FINAL = COMMON + `
  uniform sampler2D tHdr, tB0, tB1, tB2, tB3, tB4; uniform float uExp, uBloom, uWave;
  // the lake: the mirrored city of water.js with the same night light on it. Waves tilt the mirror most along the view, so a lamp becomes a long broken streak; far water is calmer and softer
  uniform sampler2D tM0, tM1, tM2, tM3; uniform mat4 uMir; uniform float uMirOn, uLake;
  vec3 city(vec3 c, vec3 s) { const vec3 Y = vec3(.2126, .7152, .0722); float yc = dot(c, Y), ys = dot(s, Y) * 1.2; vec3 e = mix(c, c * vec3(1.06, .99, .80), .5) * max(1. - ys / max(yc, 1e-5), 0.); return min(c, s * 1.15) * .68 + max(mix(vec3(dot(e, Y)), e, 1.25), 0.) * uLake; }
  vec3 wet(ivec2 p) {
    vec3 P = viewAt(p), w = (uCam * vec4(P, 1.)).xyz, v = normalize(w - uEye); float dist = length(P), calm = 1. / (1. + dist * .0016), j = fract(52.9829189 * fract(dot(vec2(p), vec2(.06711056, .00583715)))) - .5;
    vec2 s = (vec2(vn(w.xz * .45 + uTime * .35), vn(w.zx * .52 - uTime * .28)) - .5) + .6 * (vec2(vn(w.xz * 1.6 - uTime * .6), vn(w.zx * 1.8 + uTime * .5)) - .5) + .35 * calm * (vec2(vn(w.xz * 5. - uTime), vn(w.zx * 5.6 + uTime)) - .5);
    vec3 r = reflect(v, vec3(0., 1., 0.)), sum = vec3(0.); vec4 m = uMir * vec4(w, 1.); vec2 uv = m.xy / m.w; float all = 0.;
    for (int k = 0; k < 7; k++) { float o = (float(k) + j - 3.) / 3., g = exp(-o * o * 1.1); vec2 q = uv + vec2(s.x * .012, s.y * .055 + o * .052 * uWave) * (.35 + .65 * calm);
      vec3 c = q.y > 1. || q.y < 0. || uMirOn < .5 ? sky(r) : mix(textureLod(tM0, q, 0.).rgb, mix(textureLod(tM1, q, 0.).rgb, textureLod(tM2, q, 0.).rgb, abs(o)), .35 + .65 * abs(o)); sum += min(c, 5.) * g; all += g; }
    float f = .02 + .98 * pow(1. - clamp(-v.y, 0., 1.), 5.); vec3 c = vec3(.0007, .0012, .0016) + mix(city(sum / all, sky(r)), sky(r), smoothstep(1600., 3600., dist)) * mix(f, .8, .5); return mix(c, uHor * 1.1 + uGlow * .9, 1. - exp(-dist * uHaze)); }
  void main() {
    ivec2 p = ivec2(gl_FragCoord.xy); vec2 uv = gl_FragCoord.xy / uSize; vec4 h = texelFetch(tHdr, p, 0); vec3 c = h.rgb; if (h.a > .5) c += wet(p);
    vec3 b = textureLod(tB0, uv, 0.).rgb * .30 + textureLod(tB1, uv, 0.).rgb * .26 + textureLod(tB2, uv, 0.).rgb * .20 + textureLod(tB3, uv, 0.).rgb * .14 + textureLod(tB4, uv, 0.).rgb * .10;
    c = mix(c, b, uBloom) * uExp; vec2 o = uv - .5; c *= 1. - .22 * dot(o, o);
    c = 1. - exp(-c * 1.25); float y = dot(c, vec3(.2126, .7152, .0722)); c = max(mix(vec3(y), c, 1.16), 0.) + vec3(.0006, .0007, .0010);
    c = mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)); c += (h1(ivec3(p, 5), 2) + h1(ivec3(p, 6), 3) - 1.) / 255.; gl_FragColor = vec4(c, 1.);
  }`;

const DOWN = `precision highp float; uniform sampler2D t; uniform vec2 px; uniform float first; varying vec2 vU;
  void main() { vec3 s = vec3(0.); float m = 0.; for (int i = 0; i < 4; i++) for (int j = 0; j < 4; j++) { vec3 c = textureLod(t, vU + (vec2(i, j) - 1.5) * px, 0.).rgb; float k = (1.5 - abs(float(i) - 1.5) * .6) * (1.5 - abs(float(j) - 1.5) * .6) * (first > 0. ? 1. / (1. + .25 * max(c.r, max(c.g, c.b))) : 1.); s += min(c, 24.) * k; m += k; } gl_FragColor = vec4(s / m, 1.); }`;
const UPP = `precision highp float; uniform sampler2D t, u; uniform vec2 px; varying vec2 vU;
  void main() { vec3 s = vec3(0.); for (int i = -1; i < 2; i++) for (int j = -1; j < 2; j++) s += textureLod(t, vU + vec2(i, j) * px, 0.).rgb * float((2 - abs(i)) * (2 - abs(j))); gl_FragColor = vec4(mix(textureLod(u, vU, 0.).rgb, s / 16., .55), 1.); }`;

export async function installNight2({ renderer, scene, camera, lamps, redraw = () => {}, water = () => null }) {
  const ZED = '#define ZED(d) ' + (renderer.capabilities.reversedDepthBuffer ? '(d)' : '((d) * 2. - 1.)') + '\n';      // (the city keeps its depth reversed: 1 is near)
  const T = THREE, r = renderer, U = (v) => ({ value: v }), eyeCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), layer = new T.Scene(), tri = new T.BufferGeometry();
  tri.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); const quad = new T.Mesh(tri); quad.frustumCulled = false; layer.add(quad); layer.matrixWorldAutoUpdate = false;
  const pass = (uniforms, fragmentShader, name) => new T.ShaderMaterial({ name, depthWrite: false, depthTest: false, toneMapped: false, uniforms, vertexShader: 'varying vec2 vU; void main() { vU = position.xy * .5 + .5; gl_Position = vec4(position, 1.); }', fragmentShader: ZED + fragmentShader });
  const own = (w, h, o = {}) => new T.WebGLRenderTarget(w, h, { depthBuffer: false, type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, ...o });

  // the facts: which building stands where, and what it is
  const b = await unzip('./night2-map.bin.gz'), D = new DataView(b.buffer, b.byteOffset), n = D.getInt32(0, true), N = D.getInt32(4, true), x0 = D.getInt32(8, true), z0 = D.getInt32(12, true), M = D.getFloat32(16, true);
  const f6 = new Float32Array(b.slice(24, 24 + n * 24).buffer), rows = Math.ceil(n * 2 / 2048), fa = new Float32Array(2048 * rows * 4); for (let i = 0; i < n; i++) fa.set([f6[i * 6], f6[i * 6 + 1], f6[i * 6 + 2], f6[i * 6 + 3], f6[i * 6 + 4], f6[i * 6 + 5], 0, 0], i * 8);
  const facts = new T.DataTexture(fa, 2048, rows, T.RGBAFormat, T.FloatType); facts.needsUpdate = true;
  const map = new T.DataTexture(new Uint16Array(b.slice(24 + n * 24).buffer), N, N, T.RedIntegerFormat, T.UnsignedShortType); map.internalFormat = 'R16UI'; map.unpackAlignment = 2; map.needsUpdate = true;

  // the lamps as light on the ground, seen from above: a small sharp map round the camera and a wide one of the whole city
  const L = await lamps(), LN = own(1024, 1024), LF = own(2048, 2048, { minFilter: T.LinearMipmapLinearFilter, generateMipmaps: true }), boxN = new T.Vector4(0, 0, 400, 0), boxF = new T.Vector4(-5120, -5120, 10240, 0);
  const lg = new T.InstancedBufferGeometry(); lg.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); lg.setIndex([0, 1, 2, 0, 2, 3]);
  const A = [], B = [], Y = [], ran = (i, k) => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); }, WHITE = [1, .875, .69], WARM = [1, .74, .45], GOLD = [1, .60, .27];
  const lamp = (x, z, h, R, c, s, y = 0) => { A.push(x, z, h, R); B.push(...c, s); Y.push(y); };
  for (let i = 0; i < L.n; i++) { const k = L.lamps[i * 4 + 2]; if (k === 2) continue; const s = ran(i, 1) < .03 ? 0 : (.75 + .5 * ran(i, 2)) * (k === 1 ? 1.25 : k > 2 ? .8 : 1) * (.35 + .65 * L.lamps[i * 4 + 3]); lamp(L.lamps[i * 4], L.lamps[i * 4 + 1], k > 2 ? 4.6 : 8.7, k > 2 ? 17 : k === 1 ? 36 : 30, ran(i, 3) < .78 ? WHITE : ran(i, 4) < .7 ? WARM : GOLD, s); }
  // the lamps along the walks, of the campus, and the small ones beside front doors
  const json = (f) => fetch(new URL(f, import.meta.url)).then((x) => x.json()).catch(() => null), [PL, CL, porch] = await Promise.all([json('./path-lamps.json'), json('./campus-lamps.json'), unzip('./porch-lamps.bin.gz').catch(() => null)]);
  for (const q of [PL?.lamps, CL?.lamps, CL?.old, CL?.twins]) for (let i = 0; i + 5 < (q || []).length; i += 6) lamp(q[i], q[i + 2], 4.3, 17, WHITE, .66 + .3 * ran(i, 5), q[i + 1]);
  for (let i = 0; i + 2 < (CL?.lights || []).length; i += 3) { const [x, z, h] = Array.isArray(CL.lights[i]) ? CL.lights[i] : CL.lights.slice(i, i + 3); if (Array.isArray(CL.lights[i])) i -= 2; lamp(x, z, Math.min(h, 10), h > 8 ? 30 : 17, ran(i, 6) < .7 ? WHITE : WARM, h > 8 ? .9 : .5); }
  if (porch) { const V = new DataView(porch.buffer, porch.byteOffset), c = V.getUint32(0, true); for (let i = 0; i < c; i++) { const o = 4 + i * 6, t = porch[o + 4] / 256 * 2 * Math.PI; lamp(V.getInt16(o, true) / 4 + Math.cos(t) * 1.1, V.getInt16(o + 2, true) / 4 + Math.sin(t) * 1.1, 2.3, 8, WARM, .16 * porch[o + 5] / 255); } }
  const m = Y.length, at = new Float32Array(A), tone = new Float32Array(B);
  lg.setAttribute('at', new T.InstancedBufferAttribute(at, 4)); lg.setAttribute('tone', new T.InstancedBufferAttribute(tone, 4)); lg.instanceCount = m;
  const lampMat = new T.ShaderMaterial({ name: 'night2 lamps', depthTest: false, depthWrite: false, toneMapped: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, uniforms: { box: U(boxN), px: U(1) },
    vertexShader: 'attribute vec4 at, tone; uniform vec4 box; uniform float px; varying vec2 vP; varying vec4 vT; varying float vH, vR; void main() { float R = max(at.w, px * 2.); vec2 p = at.xy + position.xy * R; vP = position.xy * R; vT = tone; vH = at.z; vR = R; gl_Position = vec4((p - box.xy) / box.z * 2. - 1., 0., tone.w > 0. ? 1. : 0.); }',
    fragmentShader: 'precision highp float; varying vec2 vP; varying vec4 vT; varying float vH, vR; void main() { float q = dot(vP, vP), t = q / (vH * vH), e = pow(1. + t, -1.5) * (1. + 1.1 * t / (1. + .35 * t)) * pow(max(0., 1. - q / (vR * vR)), 2.); gl_FragColor = vec4(vT.rgb * vT.w * e, 1.); }' });
  const lampMesh = new T.Mesh(lg, lampMat); lampMesh.frustumCulled = false; const lampScene = new T.Scene(); lampScene.add(lampMesh); lampScene.matrixWorldAutoUpdate = false;
  function lampDraw(rt, box) { const c = r.autoClear, cc = new T.Color(), ca = r.getClearAlpha(); r.getClearColor(cc); lampMat.uniforms.box.value = box; lampMat.uniforms.px.value = box.z / rt.width; lampMat.uniformsNeedUpdate = true; r.setRenderTarget(rt); r.setClearColor(0, 0); r.autoClear = true; r.render(lampScene, eyeCam); r.autoClear = c; r.setClearColor(cc, ca); }

  // the lamps themselves, as points of light: what makes a city at night from far away
  const pg = new T.BufferGeometry(), pp = new Float32Array(m * 3), pc = new Float32Array(m * 4); for (let i = 0; i < m; i++) { pp.set([at[i * 4], Y[i] + at[i * 4 + 2] - .1, at[i * 4 + 1]], i * 3); pc.set(tone.subarray(i * 4, i * 4 + 4), i * 4); }
  pg.setAttribute('position', new T.BufferAttribute(pp, 3)); pg.setAttribute('tone', new T.BufferAttribute(pc, 4));
  const shared = { tDepth: U(null), uCam: U(new T.Matrix4()), uInv: U(new T.Matrix4()), uVP: U(new T.Matrix4()), uSize: U(new T.Vector2()), uEye: U(new T.Vector3()), uNight: U(1), uTime: U(0), uZen: U(new T.Vector3(.0030, .0040, .0080)), uHor: U(new T.Vector3(.0098, .0090, .0115)), uGlow: U(new T.Vector3(.0190, .0115, .0062)), uHaze: U(.00005), uSet: U(new T.Vector3()), uFame: U(1), uSun: U(new T.Vector2(-.94, -.34)) };
  const points = new T.Points(pg, new T.ShaderMaterial({ name: 'night2 points', depthTest: false, depthWrite: false, toneMapped: false, transparent: true, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor, uniforms: { ...shared, uPt: U(1) },
    vertexShader: ZED + `precision highp float; precision highp sampler2D; attribute vec4 tone; uniform mat4 uVP; uniform vec2 uSize; uniform float uPt; uniform sampler2D tDepth; uniform mat4 uInv; varying vec3 vC; varying float vS;
      void main() { vec4 c = uVP * vec4(position, 1.); gl_Position = c; float f = uSize.y * .5 / uInv[1][1], d = max(c.w, .1), s = .55 * f / d; vS = clamp(s, 2.2, 15.); gl_PointSize = vS; vC = tone.rgb * tone.w * uPt * clamp(s / 2.2, .10, 1.) * 3.2 * mix(1., .30 + 2.6 * pow(fract(tone.w * 917.31), 5.), smoothstep(250., 1400., d)); vC *= mix(vec3(1.), vec3(1.06, .86, .62), smoothstep(600., 3500., d));
        vec2 uv = c.xy / c.w * .5 + .5; if (c.w <= 0. || tone.w <= 0. || any(lessThan(uv, vec2(0.))) || any(greaterThan(uv, vec2(1.)))) { gl_Position = vec4(2., 2., 2., 1.); return; }
        float z = textureLod(tDepth, uv, 0.).r; vec4 q = uInv * vec4(0., 0., ZED(z), 1.); if (c.w > -q.z / q.w * 1.01 + 1.2) gl_Position = vec4(2., 2., 2., 1.); }`,
    fragmentShader: 'precision highp float; varying vec3 vC; varying float vS; void main() { vec2 q = gl_PointCoord * 2. - 1.; float e = max(0., 1. - dot(q, q)); gl_FragColor = vec4(vC * (vS < 4. ? e : e * e * e), 0.); }' }));
  points.frustumCulled = false; const over = new T.Scene(); over.matrixWorldAutoUpdate = false; over.add(points);

  // the famous lights of downtown (opus/night-lights.json: lines and glowing surfaces on the city's own models, from photographs), red lamps on high roofs, the stadium's lamps
  const { own: famous, spots } = await build(shared), spotScene = new T.Scene(); spotScene.matrixWorldAutoUpdate = false; spotScene.add(spots); for (const x of famous) over.add(x);
  // lamps on bridges stand on the deck, not on the ground below it
  { let tries = 0; const lift = () => { const y = deckHeights(scene); if (!y) { if (++tries < 200) setTimeout(lift, 1200); return; } let k = 0; for (let i = 0; i < m; i++) { const h = y(at[i * 4], at[i * 4 + 1]); if (h > 1.2) { pp[i * 3 + 1] = h + at[i * 4 + 2] - .1; k++; } } pg.attributes.position.needsUpdate = true; api.stats.onDecks = k; redraw(); }; setTimeout(lift, 0); }
  const C = pass({ ...shared, tImg: U(null), tAO: U(null), tSpot: U(null), tLampN: U(LN.texture), tLampF: U(LF.texture), tFacts: U(facts), tMap: U(map), uBoxN: U(boxN), uBoxF: U(boxF), uMap: U(new T.Vector4(x0, z0, M, N)), uUp: U(new T.Vector3(.032, .034, .043)), uSide: U(new T.Vector3(.052, .045, .043)), uRoom: U(num('n2room', 1.9)), uLamp: U(num('n2lamp', 1.15)), uGrid: U(.3037), uEmit: U(1.5), uBack: U(num('n2back', .55)), uLit: U(1), uShow: U(0), uBare: U(0), uLow: U(new T.Vector4()), uTower: U(new T.Vector2()) }, COMPOSE, 'night2 light');
  const F = pass({ ...shared, tHdr: U(null), tB0: U(null), tB1: U(null), tB2: U(null), tB3: U(null), tB4: U(null), uExp: U(num('n2exp', 1.6)), uBloom: U(num('n2bloom', .12)), uWave: U(2.6), uLake: U(num('n2lake', 4)), tM0: U(null), tM1: U(null), tM2: U(null), tM3: U(null), uMir: U(new T.Matrix4()), uMirOn: U(0) }, FINAL, 'night2 picture');
  const DM = pass({ t: U(null), px: U(new T.Vector2()), first: U(0) }, DOWN, 'night2 glow down'), UM = pass({ t: U(null), u: U(null), px: U(new T.Vector2()) }, UPP, 'night2 glow up');
  const put = (mat, to) => { mat.uniformsNeedUpdate = true; quad.material = mat; r.setRenderTarget(to); r.render(layer, eyeCam); };
  const sets = new Map();      // one set of targets for each size that is drawn (the screen's picture and the one of the smooth flight)
  function targets(w, h) { const k = w + 'x' + h; let s = sets.get(k); if (!s) { if (sets.size > 2) { const [a, o] = sets.entries().next().value; o.hdr.dispose(); o.spot.dispose(); o.dn.forEach((x) => x.dispose()); o.up.forEach((x) => x.dispose()); sets.delete(a); } const dn = [], up = []; for (let i = 1; i < 6; i++) { const a = Math.max(2, w >> i), c = Math.max(2, h >> i); dn.push(own(a, c)); if (i < 5) up.push(own(a, c)); } s = { hdr: own(w, h), spot: own(w, h), dn, up }; sets.set(k, s); } return s; }

  // day -> paint: the sun off (its shadow stays in the programs), one even white light, no haze, no mirrors, glass and water in their key colours
  let sun = null, probe = null; scene.traverse((o) => { if (o.isDirectionalLight) sun ||= o; if (o.isLightProbe) probe ||= o; });
  const was = {}, marked = new Map(), isGlass = /^(glass|pane|shop pane)/i, waters = new Map(), keyWater = new T.MeshBasicMaterial({ name: 'night2 water', fog: false, side: T.DoubleSide }); let lastMark = 0;
  const air = () => { const a = r.hazeNumbers?.v2hzAir; return a && (a.value ?? a); };
  function mark() {
    const k = KEY / r.toneMappingExposure; keyWater.color.setRGB(0, k, k);
    scene.traverse((o) => { if (!o.isMesh) return; for (const m of Array.isArray(o.material) ? o.material : [o.material]) { if (marked.has(m)) continue;
      if (isGlass.test(m.name || '') && m.emissive) { marked.set(m, [m.emissive.getHex(T.LinearSRGBColorSpace), m.emissiveIntensity, m.color.clone()]); m.emissive.setRGB(k, 0, k, T.LinearSRGBColorSpace); m.emissiveIntensity = 1; }
      else if (m.name === 'pool water' && m.emissive) { marked.set(m, [m.emissive.getHex(T.LinearSRGBColorSpace), m.emissiveIntensity, m.color.clone()]); const e = .98 / r.toneMappingExposure; m.color.setRGB(0, 0, 0); m.emissive.setRGB(0, .84 * e, e, T.LinearSRGBColorSpace); m.emissiveIntensity = 1; }
      else if (m.name === 'v2-water' && !waters.has(o)) { waters.set(o, m); o.material = keyWater; } } });
  }
  function flat() {
    if (!sun || !probe) return; Object.assign(was, { sun: sun.intensity, sh: probe.sh.clone(), pi: probe.intensity, env: scene.environmentIntensity }); const a = air(); if (a) was.air = [a.x, a.y, a.z];
    sun.intensity = 0; probe.intensity = 1; for (const c of probe.sh.coefficients) c.set(0, 0, 0); probe.sh.coefficients[0].setScalar(Math.PI * PAINT / .886227 / r.toneMappingExposure); scene.environmentIntensity = 0; for (const P of water()?.planes || []) { if (!P.rt.depthTexture) { P.rt.dispose(); P.rt.depthTexture = new T.DepthTexture(P.rt.width, P.rt.height, T.UnsignedIntType); P.rt.resolveDepthBuffer = true; } P.lastView = null; } if (a) a.x = a.y = a.z = 0; mark();
  }
  function day() {
    if (was.sun == null) return; sun.intensity = was.sun; probe.sh.copy(was.sh); probe.intensity = was.pi; scene.environmentIntensity = was.env; const a = air(); if (a && was.air) [a.x, a.y, a.z] = was.air; was.sun = null;
    for (const [m, [e, i, c]] of marked) { m.emissive.setHex(e, T.LinearSRGBColorSpace); m.emissiveIntensity = i; m.color.copy(c); } marked.clear(); for (const [o, m] of waters) o.material = m; waters.clear();
  }
  // what the sky gives at each height of the sun (degrees): zenith, horizon, glow of the city, sunset, light from above, light from the side, lamps, rooms, famous lights, exposure
  const SKY = [
    [-28, [.0019, .0038, .0118], [.0074, .0087, .0165], [.0340, .0190, .0088], [0, 0, 0], [.0170, .0215, .0360], [.0230, .0225, .0290], 3.10, 1.80, .92, 2.60],
    [-12, [.0038, .0076, .0262], [.0145, .0178, .0340], [.0300, .0172, .0096], [.012, .006, .004], [.0320, .0420, .0780], [.0380, .0410, .0620], 2.95, 1.78, .92, 2.30],
    [-8, [.0130, .0260, .0780], [.0520, .0630, .1100], [.0180, .0130, .0092], [.130, .055, .022], [.118, .146, .250], [.118, .126, .172], 2.15, 1.70, .92, 1.62],
    [-5.9, [.0280, .0580, .1650], [.1250, .1450, .2150], [.0130, .0096, .0074], [.420, .170, .055], [.222, .274, .445], [.208, .228, .320], 1.65, 1.82, .96, 1.25],
    [-3, [.0700, .1400, .3600], [.3300, .3500, .4500], [.0080, .0060, .0050], [1.00, .430, .130], [.330, .400, .640], [.280, .300, .400], .95, 1.7, .9, .98],
    [0, [.1500, .2700, .5600], [.6600, .6200, .6600], [0, 0, 0], [1.70, .800, .280], [.600, .680, .940], [.430, .445, .540], .36, 1.4, .6, 1.12],
    [6, [.2000, .3600, .7000], [.9500, .8600, .8200], [0, 0, 0], [2.10, 1.15, .480], [.860, .930, 1.16], [.580, .590, .680], .02, .70, .22, 1.18]], V = (u, a, b, k) => u.value.set(...a.map((x, i) => Math.exp(Math.log(x + 1e-4) * (1 - k) + Math.log(b[i] + 1e-4) * k) - 1e-4));
  const mix01 = (x, a, b, u, v) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return u + (v - u) * k; };
  function hour(el, az) { let i = 0; while (i < SKY.length - 2 && el > SKY[i + 1][0]) i++; const a = SKY[i], b = SKY[i + 1], k = Math.min(1, Math.max(0, (el - a[0]) / (b[0] - a[0]))), m = (j) => a[j] + (b[j] - a[j]) * k, c = C.uniforms; V(shared.uZen, a[1], b[1], k); V(shared.uHor, a[2], b[2], k); V(shared.uGlow, a[3], b[3], k); V(shared.uSet, a[4], b[4], k); V(c.uUp, a[5], b[5], k); V(c.uSide, a[6], b[6], k);
    c.uLamp.value = m(7) * num('n2lamp', 1); c.uRoom.value = m(8) * num('n2room', 1); points.material.uniforms.uPt.value = Math.min(1.75, m(7) * .9); shared.uFame.value = m(9); for (const P of water()?.planes || []) P.litAt = null; F.uniforms.uExp.value = base = m(10) * num('n2exp', 1); c.uLow.value.set(0, mix01(el, 6, 0, .03, .22), 0, Math.max(0, Math.min(1, (el + 1.2) / 3.2)) * 1.25); api.el = el; if (az != null) { const t = az * Math.PI / 180; shared.uSun.value.set(Math.sin(t), -Math.cos(t)); } }
  const G = pass({ ...C.uniforms, tImg: U(null), gInv: U(new T.Matrix4()), gCam: U(new T.Matrix4()), uExp: F.uniforms.uExp }, GLUE, 'night2 cars'); Object.assign(G, { transparent: true, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor });
  let farDone = false, base = 1.6; const look = new T.Vector3(), look2 = new T.Vector3();
  const api = { on: false, el: -28, moment: (M) => ({ ...M, el: api.el }), U: { ...shared, ...C.uniforms, ...F.uniforms, uPt: points.material.uniforms.uPt }, stats: { lamps: m, draws: 0 },
    same: false, glue(sheet, cam) { const u = G.uniforms; u.tImg.value = sheet.texture; u.gInv.value.copy(cam.projectionMatrixInverse); u.gCam.value.copy(cam.matrixWorld); G.uniformsNeedUpdate = true; return G; },
    hour(el, az) { hour(el, az); api.same = true; redraw(); }, tower(k) { const o = C.uniforms.uTower.value, t = [[0, 0], [0, 1], [1, 1]][k] || [0, 0]; if (o.x === t[0] && o.y === t[1]) return; o.set(...t); redraw(); },
    set(on) { if (on === api.on) return; api.on = on; if (on) flat(); else day(); redraw(); },
    before() { const now = performance.now(); if (now - lastMark > 250) { lastMark = now; mark(); } }, after() {},
    light(img, depth, cam, S, ao, bare) {
      const w = S.hdr.width, h = S.hdr.height; shared.tDepth.value = depth; shared.uCam.value.copy(cam.matrixWorld); shared.uInv.value.copy(cam.projectionMatrix).invert(); shared.uVP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); shared.uSize.value.set(w, h); shared.uEye.value.setFromMatrixPosition(cam.matrixWorld);
      const cc = r.getClearColor(new T.Color()), ca = r.getClearAlpha(); spots.material.uniformsNeedUpdate = true; r.setRenderTarget(S.spot); r.setClearColor(0, 0); r.clear(true, false, false); r.render(spotScene, cam); r.setClearColor(cc, ca);
      Object.assign(C.uniforms.tImg, { value: img }); C.uniforms.tAO.value = ao; C.uniforms.tSpot.value = S.spot.texture; C.uniforms.uBare.value = bare; put(C, S.hdr); for (const o of over.children) o.material.uniformsNeedUpdate = true; r.render(over, cam);
      let from = S.hdr; S.dn.forEach((t, i) => { DM.uniforms.t.value = from.texture; DM.uniforms.px.value.set(1 / from.width, 1 / from.height); DM.uniforms.first.value = i ? 0 : 1; put(DM, t); from = t; });
    },
    draw(full, cam, to, ao) {
      const auto = r.autoClear, S = targets(full.width, full.height); r.autoClear = false; if (!farDone) { farDone = true; lampDraw(LF, boxF); }
      const e = look2.setFromMatrixPosition(cam.matrixWorld), size = Math.min(2400, Math.max(420, e.y * 7)); look.set(0, 0, -1).transformDirection(cam.matrixWorld); const k = Math.hypot(look.x, look.z) || 1, cx = e.x + look.x / k * size * .36, cz = e.z + look.z / k * size * .36;
      if (boxN.w !== 1 || Math.abs(size / boxN.z - 1) > .25 || Math.hypot(cx - boxN.x - boxN.z / 2, cz - boxN.y - boxN.z / 2) > boxN.z * .1) { const q = size / 1024 * 8; boxN.set(Math.round((cx - size / 2) / q) * q, Math.round((cz - size / 2) / q) * q, size, 1); lampDraw(LN, boxN); }
      F.uniforms.uExp.value = base * (1 + .40 * mix01(e.y, 15, 320, 0, 1) * mix01(api.el, -4, -12, 0, 1));      // (high up there is less light in the picture: the eye opens)
      const P = water()?.planes.find((x) => x.mat.uniforms.mirrorOn.value > 0 && x.rt.depthTexture && x.rt.width > 16); F.uniforms.uMirOn.value = P ? 1 : 0;
      if (P) { const M = targets(P.rt.width, P.rt.height); if (P.drawnAt !== P.litAt) { P.litAt = P.drawnAt; api.light(P.rt.texture, P.rt.depthTexture, P.mirrorCam, M, null, r.toneMappingExposure); } F.uniforms.uMir.value.copy(P.textureMatrix); [M.hdr, M.dn[0], M.dn[1], M.dn[2]].forEach((t, i) => { F.uniforms['tM' + i].value = t.texture; }); }
      shared.uTime.value = performance.now() / 1000 % 1000; api.light(full.texture, full.depthTexture, cam, S, ao, 0);
      let from = S.dn[4]; for (let i = 3; i >= 0; i--) { UM.uniforms.t.value = from.texture; UM.uniforms.u.value = S.dn[i].texture; UM.uniforms.px.value.set(1 / from.width, 1 / from.height); put(UM, S.up[i]); from = S.up[i]; }
      F.uniforms.tHdr.value = S.hdr.texture; S.up.forEach((t, i) => { F.uniforms['tB' + i].value = t.texture; }); F.uniforms.tB4.value = S.dn[4].texture; put(F, to); if (to) r.setRenderTarget(null); r.autoClear = auto; api.stats.draws++;
    },
    dispose() { api.set(false); for (const s of sets.values()) { s.hdr.dispose(); s.spot.dispose(); s.dn.forEach((x) => x.dispose()); s.up.forEach((x) => x.dispose()); } LN.dispose(); LF.dispose(); facts.dispose(); map.dispose(); for (const x of [C, F, G, DM, UM, lampMat, points.material, keyWater]) x.dispose(); lg.dispose(); pg.dispose(); for (const x of [...famous, spots]) { x.geometry.dispose(); x.material.dispose(); } if (r.night2 === api) r.night2 = null; } };
  hour(-28, 290); return api;
}
// one quad a line (never thinner than a dot or two: then it gets weaker, not thinner), one triangle a surface; each asks the depth of the picture whether something stands before it
async function build(shared) {
  const d = await (await fetch(new URL('./night-lights.json', import.meta.url))).json(), K = await fetch(new URL('./night-kinds.json', import.meta.url)).then((r) => r.json()).catch(() => ({})), T = THREE, out = [], lin = (v) => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4, hue = (r, g, b, k) => [r, g, b].map((v) => lin(v / 255 * k));      // (strengths were chosen as parts of full screen brightness)
  const list = () => ({ p: [], q: [], c: [], s: [], i: [], n: 0 });
  const line = (o, l, k, min) => { const w = l[3] / 100, c = hue(l[0], l[1], l[2], l[4] / 100).map((v) => v * k); for (let p = 5; p + 5 < l.length; p += 3) { const a = [l[p] / 10, l[p + 1] / 10, l[p + 2] / 10], b = [l[p + 3] / 10, l[p + 4] / 10, l[p + 5] / 10]; for (let e = 0; e < 4; e++) { const f = e < 2; o.p.push(...(f ? a : b)); o.q.push(...(f ? b : a)); o.c.push(...c); o.s.push((e & 1 ? 1 : -1) * (f ? 1 : -1), w, min); } o.i.push(o.n, o.n + 1, o.n + 2, o.n + 2, o.n + 1, o.n + 3); o.n += 4; } };
  const skin = (o, s, k) => { const y0 = s[3] / 10, y1 = s[4] / 10, k0 = s[5] / 100, k1 = s[6] / 100; for (let p = 7; p + 2 < s.length; p += 3) { const P = [s[p] / 10, s[p + 1] / 10, s[p + 2] / 10], h = Math.min(1, Math.max(0, (P[1] - y0) / (y1 - y0 || 1))), g = k0 + (k1 - k0) * h; o.p.push(...P); o.q.push(...P); o.c.push(...hue(s[0], s[1], s[2], g).map((v) => v * k)); o.s.push(0, 0, 0); o.i.push(o.n++); } };
  const mesh = (o, name, blend) => { if (!o.n) return; const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(o.p, 3)); g.setAttribute('q', new T.Float32BufferAttribute(o.q, 3)); g.setAttribute('c', new T.Float32BufferAttribute(o.c, 3)); g.setAttribute('s', new T.Float32BufferAttribute(o.s, 3)); g.setIndex(o.i);
    const m = new T.Mesh(g, new T.ShaderMaterial({ name: 'night2 ' + name, depthTest: false, depthWrite: false, toneMapped: false, transparent: true, side: T.DoubleSide, blending: T.CustomBlending, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor, blendEquationAlpha: T.AddEquation, ...blend, uniforms: shared,
      vertexShader: `precision highp float; attribute vec3 q, c, s; uniform mat4 uVP; uniform mat4 uInv; uniform vec2 uSize; varying vec3 vC; varying float vW, vS; void main() { vec4 a = uVP * vec4(position, 1.); vW = a.w; vC = c; vS = s.x; if (s.z > 0.) { vec4 b = uVP * vec4(q, 1.); vec2 A = a.xy / max(a.w, .1) * uSize, B = b.xy / max(b.w, .1) * uSize, d = B - A; float L = length(d); d = L > 1e-3 ? d / L : vec2(1., 0.); float w = s.y * uSize.y * .5 / uInv[1][1] / max(a.w, .1), W = max(w, s.z); vC *= clamp(w / W, .12, 1.); a.xy += vec2(-d.y, d.x) * s.x * W / uSize * a.w; if (b.w < .1) a = vec4(2., 2., 2., 1.); } gl_Position = a; }`,
      fragmentShader: `#define ZED(d) (d)
        precision highp float; precision highp sampler2D; uniform sampler2D tDepth; uniform mat4 uInv; uniform float uFame; varying vec3 vC; varying float vW, vS; void main() { vec4 q = uInv * vec4(0., 0., texelFetch(tDepth, ivec2(gl_FragCoord.xy), 0).r, 1.); if (vW > -q.z / q.w * 1.006 + .7) discard; gl_FragColor = vec4(vC * uFame * (1. - .45 * vS * vS), ${blend.cover ? '.9' : '0.'}); }` })); m.frustumCulled = false; m.renderOrder = out.length - 9; out.push(m); };
  const plus = { blendSrc: T.OneFactor, blendDst: T.OneFactor }, most = { ...plus, blendEquation: T.MaxEquation };
  let o = list(); for (const s of d.covers || []) skin(o, s, .5); mesh(o, 'dark crowns', { blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor });
  o = list(); for (const s of d.floods || []) skin(o, [...[0, 1, 2].map((i) => s[i] * .5 + 128 * [1, .92, .78][i]), ...s.slice(3)], 1.2); mesh(o, 'lit walls', plus); const spots = out.pop();
  o = list(); for (const s of d.skins || []) skin(o, s, 1.6); for (const l of d.lines || []) line(o, l, 1.5, 1.5); for (const l of d.stars || []) line(o, l, 1.6, 3.2); for (let i = 0; i + 2 < (K.red || []).length; i += 3) { const [x, y, z] = K.red.slice(i, i + 3).map((v) => v * 10); line(o, [255, 22, 10, 60, 130, x, y - 3, z, x, y + 3, z], 1.2, 2); }
  for (let i = 0; i + 2 < (K.stadium || []).length; i += 3) { const [x, y, z] = K.stadium.slice(i, i + 3).map((v) => v * 10); line(o, [255, 250, 240, 300, 400, x - 20, y, z, x + 20, y, z], 1., 3); } mesh(o, 'famous lights', most); return { own: out, spots };
}
// how high the bridge decks lie over a place (the decks of the page, seen from above, in cells of 2 m)
function deckHeights(scene) {
  const road = scene.getObjectByName('bridge decks'); if (!road) return null; const H = new Map(), key = (i, j) => i * 65536 + j;
  for (const m of road.parent.children) { if (!m.geometry?.index || m !== road && !(m.name.startsWith('bridge foot') && !m.name.endsWith(':edge') && m.name !== 'bridge foot rail')) continue; const P = m.geometry.attributes.position, N = m.geometry.attributes.normal, I = m.geometry.index.array, v = (k) => [P.getX(k), P.getY(k), P.getZ(k)];
    for (let t = 0; t < I.length; t += 3) { const ny = N.getY(I[t]), up = m === road ? ny < -.5 : ny > .5; if (!up) continue; const a = v(I[t]), b = v(I[t + 1]), c = v(I[t + 2]), add = m === road ? 1.85 : 0, L = Math.max(Math.hypot(a[0] - b[0], a[2] - b[2]), Math.hypot(c[0] - b[0], c[2] - b[2]), Math.hypot(a[0] - c[0], a[2] - c[2])), n = Math.min(160, Math.ceil(L / 1.2));
      for (let i = 0; i <= n; i++) for (let j = 0; i + j <= n; j++) { const u = i / n, w = j / n, k = key(Math.floor((a[0] + (b[0] - a[0]) * u + (c[0] - a[0]) * w) / 2) + 20000, Math.floor((a[2] + (b[2] - a[2]) * u + (c[2] - a[2]) * w) / 2) + 20000), y = a[1] + (b[1] - a[1]) * u + (c[1] - a[1]) * w + add; if (!(H.get(k) > y)) H.set(k, y); } } }
  return (x, z) => { let y = 0; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) y = Math.max(y, H.get(key(Math.floor(x / 2) + 20000 + i, Math.floor(z / 2) + 20000 + j)) || 0); return y; };
}
async function unzip(f) { const a = await fetch(new URL(f, import.meta.url)); if (!a.ok) throw Error(f + ' ' + a.status); let b = new Uint8Array(await a.arrayBuffer()); if (b[0] === 31 && b[1] === 139) b = new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()); return b; }
