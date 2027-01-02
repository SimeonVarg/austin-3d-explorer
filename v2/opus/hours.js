// Every hour of the day (Claude Opus 5.6, lane "hours"). Only with ?opus=1 (?hours=0 turns this file off alone).
//   sky     which captured sky stands over the city at this sun height, its colour, and a horizon the land melts into
//   haze    aerial perspective: thins with height, takes the red out of far things first, in the sky's own colour in that direction
//   light   the exposure and the finished picture's settings by the height of the sun (the day's stay as they are)
//   night   lit windows one by one (never a floor), lamp pools and lamp heads on every street, the lit crowns
// main.js, street-lens.js, lamplight.js, lamps.js and water.js call it through small hooks; nothing here runs without the switch.
import { OPUS, GRADE, GRADE_UNIFORMS } from './grade.js';
import { ROOM } from './rooms.js';
import { numbers } from './letgo.js';
const q = new URLSearchParams(location.search), num = (k, d) => (q.has(k) && q.get(k) !== '' ? +q.get(k) : d);
export const HOURS = OPUS && q.get('hours') !== '0' && !!q.get('moment');
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), step = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const lum = (c) => .2126 * c[0] + .7152 * c[1] + .0722 * c[2], f = (v) => { const s = (+v).toFixed(6); return s; }, v3 = (c) => `vec3(${c.map(f).join(', ')})`;
// a curve through [height of the sun, value] points, smooth between them
export function byHeight(points, el) {
  if (el >= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i++) if (el >= points[i][0]) { const a = points[i], b = points[i - 1], t = step(a[0], b[0], el), m = (x, y) => x + (y - x) * t;
    return Array.isArray(a[1]) ? a[1].map((v, k) => m(v, b[1][k])) : m(a[1], b[1]); }
  return points[points.length - 1][1];
}

// (28 Dec) what only the sky lights at night (roofs, crowns, the road between two lamps) was near black: its light goes up and the grade no longer pushes it down. Windows, lamps, pools and the sky
// keep their own light (the grade lifts them a little); EXPOSE and the exposure stay: they are printed into programs. ?nightopen=0: as before, 1 = this
const OPEN = num('nightopen', 1), open = (now, was) => was + (now - was) * OPEN;
export const nightOpen = (el) => (HOURS ? open(byHeight([[-2, 1], [-6, 1.35], [-14, 1.5]], el), 1) : 1);

// ── the numbers ────────────────────────────────────────────────────────
export const HOUR = {
  // a day sky asked for with a low sun: the captured sky whose own sun stands about as high (null = the one asked for)
  SKIES: [[24, null], [10.5, 'golden_hour'], [2.2, 'cirrus'], [-4.4, 'sunset_veil'], [-11.5, 'blue_hour'], [-99, 'night_city']],
  // the light the camera wants on level ground (Light B units, green; above 24 degrees the day keeps its own exposure:
  // noon is 15.5, late afternoon 9.4)
  EXPOSE: [[24, 11.5], [14, 10], [7, 8.4], [3, 6.6], [0, 4.4], [-4, 3.1], [-8, 2.3], [-14, 1.8], [-20, 1.6]],
  // how bright the visible sky is in the finished picture (mean light over its lower half, 1 = white); above 24 degrees the day's own
  SKY_LIGHT: [[24, .60], [16, .43], [6, .345], [2, .28], [-1, .215], [-4, .15], [-8, .072], [-12, .026], [-18, .0077]], BLUE_HOUR: [[24, .60], [16, .43], [6, .345], [2, .28], [-1, .20], [-3, .115], [-5, .048], [-6, .032], [-9, .026], [-12, .022], [-18, .0077]],
  // the light a captured sky casts, x: a thin veil before the low sun made that sky as strong as the sun itself
  SKY_CAST: { cirrus: .42, golden_hour: .85 },
  // where over the horizon each sky's own horizon colour is read (sines). A bank of grey under the glow is left out: the glow goes down to the land
  SKY_TINT: { night_city: [.78, .96, 1.36], blue_hour: [.92, .98, 1.12] },
  WARM: { COLOR: [1.16, .84, .50], K: [[16, 0], [9, .45], [4, 1], [-1, .75], [-6, .25], [-10, 0]], LOBE: 2.6 },   // the low sun's side of the sky, on top of the captured colours
  CITY_GLOW: [.036, .024, .017],              // the city's own light on the haze at the horizon at night (finished-picture light)
  DAY_HAZE: { COLOR: [.90, 1.03, 1.17], K: .75 },   // the far air by day: a pale clean blue (its share over the captured sky's own greyish horizon)
  HORIZON_AT: { any: [.018, .035, .06], sunset_streaks: [.10, .13, .16], sunset_veil: [.05, .08, .11], blue_hour: [.10, .13, .16] },
  // the finished picture (opus/grade.js) by the height of the sun
  GRADE: {
    gLift:     [[14, GRADE.gLift], [5, 1.42], [-2, 1.30], [-8, open(1.40, 1.22)], [-14, open(1.35, 1.18)]],
    gContrast: [[14, GRADE.gContrast], [5, .38], [-2, .30], [-8, open(.24, .28)], [-14, open(.22, .26)]],
    gOpen:     [[14, GRADE.gOpen], [5, .2], [-2, .1], [-8, open(.28, 0)], [-14, open(.35, 0)]],
    gPivot:    [[14, GRADE.gPivot], [5, .43], [-2, .38], [-14, .34]],
    gSat:      [[14, GRADE.gSat], [5, 1.10], [-2, 1.08], [-14, 1.05]],
    gVib:      [[14, GRADE.gVib], [5, .20], [-2, .16], [-14, .12]],
    gWarm:     [[14, GRADE.gWarm], [8, .030], [3, .034], [-2, .016], [-14, .012]],
    gCool:     [[14, GRADE.gCool], [4, .018], [-4, .022], [-14, .016]],
    gBlue:     [[14, 1], [6, .5], [1, 0]],
  },
  HAZE: { BETA: [.78e-4, .92e-4, 1.12e-4], HEIGHT_M: 1100, EDGE_M: [7000, 14500], SKY_BAND: .085, LEVEL: 1.0, FROM_M: 120 },
  // windows: share lit, colours (display-linear), how they come on
  WINDOW: { SHARE: [[1, .0], [-1, .10], [-4, .17], [-8, .21], [-14, .345]], LEVEL: [[1.5, 0], [0, .35], [-3, .75], [-7, 1], [-14, 4.5]], N: 256, SEED: 20261221, NEIGHBOUR: .86 },
  NIGHT_FROM: [-6, .8],                       // lamps and windows start as the sun reaches the horizon
  OVERCAST: { TINT: [1, 1, 1], GREY: [.965, 1.0, 1.06], SKY_LIGHT: [[24, .60], [6, .42], [0, .26], [-4, .14], [-8, .07], [-14, .03]], EXPOSE: .80, HAZE: 1.7 },
  SKY_SEEN: [[-10.5, 1], [-14.5, .16], [-18, .055]],
};
if (q.get('hsky')) HOUR.SKIES = [[-99, q.get('hsky')]];
// clear circles under the street lamps, less even light between them, and crowns that are not black (31 Dec). ?nightlight=0 = as before
const CIRCLES = q.get('nightlight') !== '0' && q.get('lite') !== '1';
export const hour = { el: 90, night: 0, exposure: 1, H: null, M: null, sky: null };
const DAY_SKIES = new Set(['cumulus', 'clear_afternoon']);
// the sky for this height of the sun; `name` is what the page asked for
export function hourSky(name, el) {
  // ?sky=overcast: a closed grey sky (the captured overcast sky, turned to daylight): no sun, no shadows, grey haze
  hour.overcast = HOURS && name === 'overcast'; if (hour.overcast) name = 'night_city';
  if (HOURS && DAY_SKIES.has(name) && el != null) for (const [from, sky] of HOUR.SKIES) if (el >= from) { name = sky || name; break; }
  return (hour.sky = name);
}

// before the moment is built: the night's own numbers
export function hourPrepare(LOOK, el, spec) {
  if (!HOURS) return;
  hour.el = el; if (hour.overcast && spec) spec.sun = (spec.sun ?? 1) * .02;
  LOOK.MOMENT.NIGHT.FROM_EL = HOUR.NIGHT_FROM; LOOK.MOMENT.NIGHT_SKY_SEEN = HOUR.SKY_SEEN;
  hour.night = 1 - step(HOUR.NIGHT_FROM[0], HOUR.NIGHT_FROM[1], el);
  if (CIRCLES && el < 1) { const k = globalThis.__leafNight = byHeight([[1, 1], [-3, 2], [-6, 2.5], [-14, 2.2]], el) * num('nleaf', 1); if (globalThis.__leafU) globalThis.__leafU.opLeafGain.value = k; }      // read by leaf.js and trees-city.js
  for (const [k, pts] of Object.entries(HOUR.GRADE)) if (GRADE_UNIFORMS[k] && !q.has({ gLift: 'glift', gContrast: 'gcon', gPivot: 'gpiv' }[k] || k.toLowerCase())) GRADE_UNIFORMS[k].value = byHeight(pts, el);
}
export const hourLens = () => HOURS && hour.el <= 9;                        // the lens stays on below the day's own limit
// the visible sky (and the haze, which ends in it) over the light it casts: by day `day`, lower down whatever gives SKY_LIGHT in the picture
export function hourBoost(day, skyAt, lensGain) {
  if (!HOURS || (hour.el >= 24 && !hour.overcast) || !skyAt) return day * (HOURS ? num('hsk', 1) : 1);
  let y = 0; const N = 48; for (let i = 0; i < N; i++) for (const h of [.03, .10, .2, .34, .5]) { const a = ((i + .5) / N) * 2 * Math.PI, c = Math.sqrt(1 - h * h); y += lum(skyAt([Math.cos(a) * c, h, Math.sin(a) * c])) / N / 5; }
  hour.skyMean = y;
  return (byHeight(hour.overcast ? HOUR.OVERCAST.SKY_LIGHT : CIRCLES && q.get('bluehour') !== '0' ? HOUR.BLUE_HOUR : HOUR.SKY_LIGHT, hour.el) * num('hsk', 1)) / Math.max(y * hour.exposure * lensGain, 1e-12);
}
export const hourSkyCast = (name) => (HOURS ? 1 / (HOUR.SKY_CAST[name] || 1) : 1);
// the exposure (before the lens): `now` is what the moment has, groundE the light on level ground
export function hourExposure(now, groundE, photo) {
  if (!HOURS || photo) return now;
  if (hour.el >= 24 && !hour.overcast) return (hour.exposure = now);
  return (hour.exposure = Math.max(1, (byHeight(HOUR.EXPOSE, hour.el) * (hour.overcast ? HOUR.OVERCAST.EXPOSE : 1) * num('hexp', 1)) / Math.max(groundE, 1e-9)));
}

// ── the sky's colour ───────────────────────────────────────────────────
// The captured day skies are violet where they are deepest (a camera profile's blue). Air scatters green about half as much as blue:
// where blue leads, green is brought up to the line from white to that blue, at the same brightness.
const skyK = () => (hour.overcast ? 0 : step(1, 13, hour.el));
const whiteK = () => .65 * step(16, 28, hour.el);       // by day a sunlit cloud is white, not the camera profile's peach
const warmK = () => (hour.overcast ? 0 : byHeight(HOUR.WARM.K, hour.el));
export function hourSkyColor(c, d, sun, mean = 0) {
  if (hour.overcast && mean > 0) { const l = Math.max(lum(c), 1e-9), L = mean * Math.pow(l / mean, .62) * (.88 + .3 * d[1]); return c.map((v, k) => (v / l) * L * .10 + L * HOUR.OVERCAST.GREY[k] * .90); }
  if (d && sun) { const n = Math.max(Math.hypot(d[0], d[2]), 1e-4), w = warmK() * Math.exp(HOUR.WARM.LOBE * ((d[0] * sun[0] + d[2] * sun[1]) / n - 1)) * (1 - .6 * step(.15, .7, d[1])); c = c.map((v, k) => v * (1 + (HOUR.WARM.COLOR[k] - 1) * w)); }
  const k = skyK(), b = c[2], r = c[0] / Math.max(b, 1e-9); if (r >= 1 && k > 0) { const w = whiteK() * step(1, 1.15, r), y = lum(c); return c.map((v) => v + (y - v) * w); } if (k <= 0) return c;
  const y0 = lum(c), g = Math.max(c[1], c[1] + (b * (.325 + .675 * r) - c[1]) * k), o = [c[0] * (1 - .10 * k * (1 - r)), g, b], s = (y0 / lum(o)) * (1 + .10 * k * (1 - r));
  return o.map((v) => v * s);
}
const SKY_COLOR_GLSL = (sun, mean) => `vec3 v2hourColor(vec3 c, vec3 d) {
${hour.overcast && mean > 0 ? `  const vec3 hW = vec3(.2126, .7152, .0722); float h0 = max(dot(v2real(d), hW), 1e-9), hm = h0;      // the captured sky's few stars are closed up
  hm = min(hm, dot(v2real(normalize(d + vec3(.004, .002, 0.))), hW)); hm = min(hm, dot(v2real(normalize(d + vec3(-.004, .001, .002))), hW)); hm = min(hm, dot(v2real(normalize(d + vec3(0., -.002, .004))), hW));
  float hl = max(dot(c, hW) * hm / h0, 1e-9), hL = ${mean.toExponential(5)} * pow(hl / ${mean.toExponential(5)}, .62) * (.88 + .3 * d.y); return c / max(dot(c, hW), 1e-9) * hL * .10 + hL * ${v3(HOUR.OVERCAST.GREY)} * .90;` : ''}
  float w = ${f(warmK())} * exp(${f(HOUR.WARM.LOBE)} * (dot(d.xz, vec2(${sun.map(f)})) / max(length(d.xz), 1e-4) - 1.)) * (1. - .6 * smoothstep(.15, .7, d.y)); c *= mix(vec3(1.), ${v3(HOUR.WARM.COLOR)}, w);
  float k = ${f(skyK())}, r = c.r / max(c.b, 1e-9); if (k <= 0.) return c;
  const vec3 W = vec3(.2126, .7152, .0722); float y0 = dot(c, W); if (r >= 1.) return mix(c, vec3(y0), ${f(whiteK())} * smoothstep(1., 1.15, r));
  vec3 o = vec3(c.r * (1. - .10 * k * (1. - r)), max(c.g, mix(c.g, c.b * (.325 + .675 * r), k)), c.b);
  return o * (y0 / max(dot(o, W), 1e-9)) * (1. + .10 * k * (1. - r));
}`;
// the horizon all the way round: level, slope and two lobes round the sun's direction, least squares on the sky just over the horizon
const LOBES = [2.5, 11];
function solve(A, b) {   // small dense system (Gauss, with pivots)
  const n = b.length, M = A.map((r, i) => [...r, b[i]]);
  for (let i = 0; i < n; i++) { let p = i; for (let j = i + 1; j < n; j++) if (Math.abs(M[j][i]) > Math.abs(M[p][i])) p = j; [M[i], M[p]] = [M[p], M[i]];
    for (let j = 0; j < n; j++) if (j !== i) { const k = M[j][i] / M[i][i]; for (let c = i; c <= n; c++) M[j][c] -= k * M[i][c]; } }
  return M.map((r, i) => r[n] / r[i]);
}
function fitHorizon(skyAt, at, sun, mean) {
  const N = 120, AA = Array.from({ length: 5 }, () => [0, 0, 0, 0, 0]), Ab = [0, 1, 2].map(() => [0, 0, 0, 0, 0]);
  const day = HOUR.DAY_HAZE, dk = hour.overcast ? 0 : day.K * step(14, 26, hour.el);
  for (let i = 0; i < N; i++) {
    const a = ((i + .5) / N) * 2 * Math.PI, x = Math.cos(a), z = Math.sin(a), g = x * sun[0] + z * sun[1] - 1; let s = [0, 0, 0];
    for (const h of at) { const d = [x * Math.sqrt(1 - h * h), h, z * Math.sqrt(1 - h * h)], c = hourSkyColor(skyAt(d), d, sun, mean); for (let k = 0; k < 3; k++) s[k] += c[k] / at.length; }
    if (dk > 0) { const y = lum(s) / lum(day.COLOR); s = s.map((v, k) => v + (day.COLOR[k] * y - v) * dk); }
    const B = [1, x, z, Math.exp(LOBES[0] * g), Math.exp(LOBES[1] * g)];
    for (let t = 0; t < 5; t++) { for (let u = 0; u < 5; u++) AA[t][u] += B[t] * B[u] + (t === u && t ? .02 : 0); for (let k = 0; k < 3; k++) Ab[k][t] += s[k] * B[t]; }
  }
  const X = Ab.map((b) => solve(AA, b));
  return { C: [0, 1, 2, 3, 4].map((t) => X.map((x) => x[t])), sun, low: X.map((x) => Math.max(.42 * (x[0] + .25 * x[3]), 1e-9)) };
}
export const horizonAt = (H, d) => { const n = Math.max(Math.hypot(d[0], d[2]), 1e-4), x = d[0] / n, z = d[2] / n, g = x * H.sun[0] + z * H.sun[1] - 1, a = Math.exp(LOBES[0] * g), b = Math.exp(LOBES[1] * g);
  return [0, 1, 2].map((k) => Math.max(H.C[0][k] + H.C[1][k] * x + H.C[2][k] * z + H.C[3][k] * a + H.C[4][k] * b, H.low[k])); };
const e3 = (c) => `vec3(${c.map((v) => (+v).toExponential(5)).join(', ')})`;
const HORIZON_GLSL = (name, H) => `vec3 ${name}(vec3 d) { vec2 h = d.xz / max(length(d.xz), 1e-4); float g = dot(h, vec2(${H.sun.map(f)})) - 1.;
  return max(${e3(H.C[0])} + ${e3(H.C[1])} * h.x + ${e3(H.C[2])} * h.y + ${e3(H.C[3])} * exp(${f(LOBES[0])} * g) + ${e3(H.C[4])} * exp(${f(LOBES[1])} * g), ${e3(H.low)}); }`;

// the same as numbers (uniforms): one program for all hours of the day. three.js hands `hazeNumbers` to every material with haze (vendor/three, 'haze numbers')
export const hazeNumbers = {}, HAZE_NUM = new URLSearchParams(location.search).get('opus') === '1' && new URLSearchParams(location.search).get('oneform') !== '0';
const HORIZON_NUM = (THREE, H, air) => { const V = (c) => new THREE.Vector3(...c.map((v) => +v));
  Object.assign(hazeNumbers, { v2hz: { value: [...H.C.slice(0, 5).map(V), V(H.low)] }, v2hzSun: { value: new THREE.Vector2(H.sun[0], H.sun[1]) }, v2hzAir: { value: V(air) } });
  return `uniform vec3 v2hz[6], v2hzAir; uniform vec2 v2hzSun; vec3 v2horizon(vec3 d) { vec2 h = d.xz / max(length(d.xz), 1e-4); float g = dot(h, v2hzSun) - 1.;
  return max(v2hz[0] + v2hz[1] * h.x + v2hz[2] * h.y + v2hz[3] * exp(${f(LOBES[0])} * g) + v2hz[4] * exp(${f(LOBES[1])} * g), v2hz[5]); }`; };

// ── haze ───────────────────────────────────────────────────────────────
// In the lit materials' own shader (so edges keep their multisampling). `hazeC` stays the haze colour that arriving tiles fade from.
let base = null;
export function hourHaze(THREE, M, skyAt, domeGain) {
  if (!HOURS) return;
  const tint = hour.tint = (hour.overcast ? HOUR.OVERCAST.TINT : HOUR.SKY_TINT[hour.sky]) || [1, 1, 1], S = THREE.ShaderChunk, Z = HOUR.HAZE;
  const C = hour.H = fitHorizon((d) => skyAt(d).map((v, k) => v * domeGain[k] * tint[k] * HOUR.HAZE.LEVEL), HOUR.HORIZON_AT[hour.sky] || HOUR.HORIZON_AT.any, M.sunXZ, (hour.skyMean || 0) * domeGain[1]);
  for (let k = 0; k < 3; k++) { const g = (HOUR.CITY_GLOW[k] * (1 - step(-14, -7, hour.el))) / hour.exposure; C.C[0][k] += g; C.low[k] += g; }
  hour.M = M; hour.domeGain = domeGain;
  base ||= { pv: S.fog_pars_vertex, v: S.fog_vertex, pf: S.fog_pars_fragment };
  S.fog_pars_vertex = base.pv + '\n#ifdef USE_FOG\n varying vec3 vHazeEye;\n#endif\n';
  S.fog_vertex = base.v + '\n#ifdef USE_FOG\n vHazeEye = mvPosition.xyz;\n#endif\n';
  const low = 1 - step(0, 14, hour.el);
  S.fog_pars_fragment = base.pf + `\n#ifdef USE_FOG\n varying vec3 vHazeEye;\n ${HORIZON_GLSL('v2horizon', C)}\n#endif\n`;
  const B = hour.beta = Z.BETA.map((b) => b * num('hhaze', 1) * (M.haze ? .55 + .45 * M.haze : 1) * (1 + .25 * low) * (hour.overcast ? HOUR.OVERCAST.HAZE : 1));
  S.fog_pars_fragment = base.pf + `\n#ifdef USE_FOG\n varying vec3 vHazeEye;\n ${HAZE_NUM ? HORIZON_NUM(THREE, C, B) : HORIZON_GLSL('v2horizon', C)}\n#endif\n`;
  S.fog_fragment = `
#ifdef USE_FOG
  vec3 hazeRay = (vec4(vHazeEye, 0.0) * viewMatrix).xyz; float hazeLen = length(hazeRay);
  vec3 hazeC = v2horizon(hazeRay / max(hazeLen, .001));
  #ifdef TONE_MAPPING
    hazeC = toneMapping(hazeC);
  #endif
  // the air thins with height: its mean density between the eye and the point
  float hazeT = clamp(hazeRay.y / ${f(Z.HEIGHT_M)}, -4., 4.), hazeAir = exp(-max(cameraPosition.y, 0.) / ${f(Z.HEIGHT_M)}) * (abs(hazeT) < .001 ? 1. : (1. - exp(-hazeT)) / hazeT);
  vec3 hazeKeep = exp(-max(0., hazeLen - ${f(Z.FROM_M)}) * hazeAir * ${HAZE_NUM ? 'v2hzAir' : v3(B.map((b) => b * 1000)) + ' * .001'});
  hazeKeep *= 1. - smoothstep(${f(Z.EDGE_M[0])}, ${f(Z.EDGE_M[1])}, hazeLen);
  if (linearToOutputTexel(vec4(.5)).r > .6) {   // mixed as light, not as sRGB numbers
    vec3 hazeOwn = sRGBTransferEOTF(vec4(clamp(gl_FragColor.rgb, 0., 1.), 1.)).rgb;
    gl_FragColor.rgb = linearToOutputTexel(vec4(mix(hazeC, hazeOwn, hazeKeep), 1.)).rgb;
  } else gl_FragColor.rgb = mix(hazeC, gl_FragColor.rgb, hazeKeep);
  hazeC = linearToOutputTexel(vec4(hazeC, 1.)).rgb;
#endif
`;
}
// the visible dome: its colour, and its last degrees over the horizon run into the haze colour the land ends in
export function hourDome(mat) {
  if (!HOURS || !hour.H || !mat.fragmentShader) return;
  const B = HOUR.HAZE.SKY_BAND;
  // the captured pictures are packed in small squares of slightly different blue: even sky is averaged over them, clouds and stars keep their edges
  if (num('hsoft', 1)) mat.fragmentShader = mat.fragmentShader.replace('vec3 v2real(vec3 d) {', `vec3 hourSoft(vec2 uv, vec2 dx, vec2 dy) {
      vec3 c = textureGrad(rTex, uv, dx, dy).rgb, sum = c; float all = 1., l = 1. / max(dot(c, vec3(.2126, .7152, .0722)), 1e-4), a = 6.2831853 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
      for (int i = 0; i < 12; i++) { float n = (float(i) + .5) / 12., b = a + float(i) * 2.3999632; vec3 t = textureGrad(rTex, uv + vec2(cos(b), sin(b)) * sqrt(n) * 18. / vec2(textureSize(rTex, 0)), dx, dy).rgb, e = (t - c) * l; float w = exp(-dot(e, e) * 90.); sum += t * w; all += w; }
      return sum / all; }
    vec3 v2real(vec3 d) {`).replace('textureGrad(rTex, vec2(fract(uv.x), uv.y), dx, dy).rgb;', 'd.y > -.02 ? hourSoft(vec2(fract(uv.x), uv.y), dx, dy) : textureGrad(rTex, vec2(fract(uv.x), uv.y), dx, dy).rgb;');
  mat.fragmentShader = mat.fragmentShader.replace('void main() {', `${SKY_COLOR_GLSL(hour.H.sun, hour.skyMean * hour.domeGain[1])}\n ${HORIZON_GLSL('v2horizon', hour.H)}\n void main() {`)
    .replace('gl_FragColor = vec4(c, 1.0);', `
        { float hrDisc = ${hour.overcast ? '0.' : '1.'}; vec3 sunHalo = sunColor * glow * pow(s, 600.0) * 4.0;      // the sun stands in front of the haze band, a small bright disc in its own glow
          c = v2hourColor(max(c - sunHalo, 0.0) * ${v3(hour.tint)}, d);
          c = mix(v2horizon(d), c, smoothstep(0.0, ${f(B)}, d.y));
          c += hrDisc * (sunHalo * .55 + sunColor * glow * smoothstep(.99994, .99998, s) * 14.) * smoothstep(-.004, .004, d.y); }
        gl_FragColor = vec4(c, 1.0);`);
}

// the sky that glass mirrors: the same colours and the same horizon as the visible one (a captured night sky has its own town's lights at the
// horizon: every glass tower shone with them), and after sunset no brighter than it
export function hourMirror(mat, scale) {
  if (!HOURS || !hour.H || !mat.fragmentShader) return mat;
  const dim = 1 - hour.night * (1 - Math.min(1, .9 * hour.domeGain[1] / Math.max(scale[1], 1e-6))), k = scale.map((v, i) => dim * v / Math.max(hour.domeGain[i], 1e-9));
  mat.fragmentShader = mat.fragmentShader.replace('void main() {', `${SKY_COLOR_GLSL(hour.H.sun, hour.skyMean * scale[1] * dim)}\n ${HORIZON_GLSL('v2horizon', hour.H)}\n void main() {`)
    .replace('gl_FragColor = vec4(c, 1.0);', `if (d.y > -.01) c = mix(v2horizon(d) * ${e3(k)}, v2hourColor(c * ${v3(hour.tint.map((v) => v * dim))}, d), smoothstep(0.0, .16, d.y));
        gl_FragColor = vec4(c, 1.0);`);
  return mat;
}


// ── ground-floor shops at night ────────────────────────────────────────
// Every ground-floor window front of the city is cut into shops of 6.4 m along the wall. A shop's place decides everything: is it open
// (about four of five), what kind it is, its light. The same numbers are made here (light on the walk, lamps in modelled rooms) and in the
// shader (the room behind the glass), so the walk is bright exactly where the glass is. No light source, no draw call, nothing by day.
const SHOP = { W: 6.4, DEEP: 48, OPEN: .80, TOP: 4.4, TALL_M2: 9, K: num('hshop', 1.2), WALK: num('hwalk', 1) };
const shopHash = (q, k) => { let n = (Math.imul(q[0] + 4096, 1597334673) ^ Math.imul(q[1] + 4096, 3812015801) ^ Math.imul(q[2] + 4096, 2798796415)) + Math.imul(k, 2654435769); n ^= n >>> 15; n = Math.imul(n, 2246822519); n ^= n >>> 13; n = Math.imul(n, 3266489917); n ^= n >>> 16; return (n >>> 8) / 16777216; };
// [light colour, share of the shops up to here]: bar with coloured light, warm bar or restaurant, shop, cool white shop
const SHOP_KIND = [[.26, [1, .50, .30]], [.62, [1, .66, .34]], [.88, [1, .80, .55]], [1, [.92, .95, 1]]];
// the same shops as one sees them through the glass: red light on red walls came out salmon pink on the screen, real lamps look yellow there
const SHOP_SEEN = [[.26, [1, .64, .36]], [.62, [1, .75, .45]], [.88, [1, .85, .64]]];
export function shopOf(x, z, nx, nz) {
  const X = Math.abs(nx) > Math.abs(nz), id = [Math.floor((X ? z : x) / SHOP.W), Math.floor((X ? x : z) / SHOP.DEEP), X ? (nx > 0 ? 1 : 0) : (nz > 0 ? 3 : 2)], h = (k) => shopHash(id, k);
  const open = h(0) < SHOP.OPEN, k = SHOP_KIND.findIndex((r) => h(1) < r[0]); return { id, key: id.join(), open, level: open ? .62 + .55 * h(3) : .045, color: SHOP_KIND[k < 0 ? 3 : k][1] };
}
// v2Kind: numbers of one material that were written into the text before (29 Dec). Each number made a program of its own, 9 of the 84 the evening start waits for; now one program serves them all.
// Glass and panes: x = 0 no shop, 1 shops, 2 one lit lobby, -1 the data of each window says it (vShop). Painted parts: y, z = between which heights the light of the sign lamps begins, 0 = none
const DUSK_ROOMS = () => 1 + 1.2 * Math.min(1, Math.max(0, (hour.el + 14) / 8)); const duskLift = (v) => { const k = Math.min(1, Math.max(0, (hour.el + 14) / 8)); return k > 0 && q.get('bluehour') !== '0' ? ` * ${f(1 + (v - 1) * k)}` : ''; };      // at dusk the rooms keep their strength against the light of the sky
const SHOP_GLSL = () => `
#define V2_SHOP_NIGHT 1
uniform vec3 v2Kind;
float v2sf(ivec3 q, uint k) { uvec3 u = uvec3(q + ivec3(4096)) * uvec3(1597334673u, 3812015801u, 2798796415u); uint n = (u.x ^ u.y ^ u.z) + k * 2654435769u; n ^= n >> 15; n *= 2246822519u; n ^= n >> 13; n *= 3266489917u; n ^= n >> 16; return float(n >> 8) / 16777216.; }
ivec3 v2shopId(vec3 p, vec3 n) { bool X = abs(n.x) > abs(n.z); return ivec3(int(floor((X ? p.z : p.x) / ${f(SHOP.W)})), int(floor((X ? p.x : p.z) / ${f(SHOP.DEEP)})), X ? (n.x > 0. ? 1 : 0) : (n.z > 0. ? 3 : 2)); }
vec4 v2shopLight(ivec3 id) { float k = v2sf(id, 1u); vec3 c = ${SHOP_SEEN.map(([a, r]) => `k < ${f(a)} ? ${v3(r)} : `).join('')}${v3(SHOP_KIND[3][1])}; return vec4(c, v2sf(id, 0u) < ${f(SHOP.OPEN)} ? .62 + .55 * v2sf(id, 3u) : .045); }
vec3 v2white(float k) { return k < .27 ? vec3(1., .98, .93) : k < .72 ? vec3(1., .93, .77) : vec3(1., .85, .63); } vec3 v2night(vec3 C, vec3 n, float r, float s, float px, float grain) { float kd = floor(v2Kind.y / 16.), bo = step(7.5, kd), H = kd > .5 ? v2Kind.y - kd * 16. : 3.3, sp = floor(v2Kind.z / 256.), sd = floor(v2Kind.z) - sp * 256., fl = floor(C.y / H - fract(v2Kind.z)); if (sp > .5 && fl > sp) bo = 0.; if (kd < .5 || bo > .5 || sp > .5 && fl > sp) kd = 2.; bool X = abs(n.x) > abs(n.z), off = kd < 1.5 || kd > 3.5 && kd < 4.5, home = kd < 2.5 && !off, lab = kd > 2.; float bw = fract(sd * .618034), bd = sd > .5 ? fract(sd * .754878) : .25, rc = fract(s * 91.7), u = X ? C.z : C.x; int F = int(fl), S = int(sd), T = S + (X ? (n.x > 0. ? 300 : 0) : (n.z > 0. ? 900 : 600)); float a = v2sf(ivec3(F, S, 21), 1u), b = v2sf(ivec3(F, S, 22), 2u), g = smoothstep(.8, 1.9, H / px), q = smoothstep(.7, 2., 3. / px), v = u / (off ? lab ? 9. : 17. : bo > .5 ? 3.2 + 6.5 * b : 7.2) + b * 31., i = floor(v), t = v - i, h0 = v2sf(ivec3(int(i), F, T), 9u), h1 = v2sf(ivec3(int(i) + 1, F, T), 9u), w = mix(h0, h1, t * t * (3. - 2. * t)); float full = lab ? .18 : ${f(.19)}, part = lab ? .46 : ${f(.42)}, tv = step(fract(s * 17.31), .06) * q, p = off ? (a < full ? .94 : a < part ? .92 : lab ? .07 : .05) : bo > .5 ? clamp((a < .24 ? 1.1 : a < .62 ? .64 : .14) * (.60 + .62 * bd), .04, .97) : home ? .03 + ${f(hw(.64))} * (.36 + 1.2 * bd) * smoothstep(.52 - .03 * bo, .70 - .08 * bo, w) : kd < 3.5 ? ${f(hw(.30))} : kd < 5.5 ? ${f(hw(.40))} : kd < 6.5 ? .04 : .92, on = mix(p, bo > .5 ? step(h0, p) * (r > .92 ? .35 : 1.) : 1. - smoothstep(p - .03, p + .03, r), q), l = bo > .5 ? (.20 + .80 * pow(fract(h0 * 53.3), 1.8)) * (.86 + .28 * s) * (.50 + 1. * fract(a * 91.3)) * ${f(0.5*DUSK_ROOMS())} : off ? (.25 + .36 * fract(b * 7.3))${duskLift(1.6)} * (.84 + .26 * s) * mix(1., .45 + .85 * fract(h0 * 53.3), q) : home ? mix(${f(.40 + .06 * DUSK_ROOMS())}, mix((.45 + .55 * s * s) * (.12 + .85 * pow(fract(h0 * 53.3), 1.6)) * ${f(DUSK_ROOMS())}, .32, tv), q) * (1. + .12 * bo) : kd > 6.5 ? ${duskLift(3.0) ? '(.24 + .30 * s * s)' + duskLift(3.0) : '.24 + .30 * s * s'} : .42 + .50 * s; if (off && a >= full) on = a < part ? on * smoothstep(.46, .54, w) + .02 : on + .012; vec3 c = off ? (b < .36 ? vec3(.88, .95, 1.) : b < .74 ? vec3(1., .93, .80) : vec3(1., .79, .54)) : home ? mix(bo > .5 ? v2white(fract(h0 * 7.77) < .24 ? fract(h0 * 35.1) : bw) : mix(mix(vec3(1., .59, .28), vec3(1., .83, .60), smoothstep(.15, .85, fract((t < .5 ? h0 : h1) * 37.7))), rc < .30 * bw * bw ? vec3(.80, .90, 1.) : vec3(1., .90, .76), .8 * bw * bw), vec3(.42, .62, 1.), tv * (1. - bo)) : mix(vec3(1., .66, .36), kd > 5.5 ? vec3(1., .86, .64) : vec3(1., .80, .54), fract(s * 5.7)); return mix((off ? vec3(.95, .91, .84) * (lab ? .23 : .15) : home ? (bo > .5 ? v2white(bw) * 1.35 : mix(vec3(1., .72, .45), vec3(.98, .89, .78), .8 * bw * bw)) * (.36 + 1.2 * bd) * ${f(.115)} : vec3(1., .74, .46) * p * .66) * mix(1., grain, .8), c * on * l, g); } float v2sL(float x, float w, float h, float px) { float a = abs(fract(x / w + .5) - .5) * w; return (1. - smoothstep(h - px * .5, h + px * .5 + 1e-4, a)) * (1. - smoothstep(w * .3, w * .8, px)); }
// p on the glass, n out of the wall, e from the eye to p, px = metres in a pixel, plain = a lobby or a living room without people and shelves
vec3 v2shop(vec3 p, vec3 n, vec3 e, float px, float plain) {
  if (dot(n, e) > 0.) n = -n; ivec3 id = v2shopId(p, n); vec4 L = v2shopLight(id); float kd = v2sf(id, 1u), sd = v2sf(id, 5u);
  if (plain > .5) { if (plain < 1.5 && v2sf(id, 0u) > .5) return vec3(.012, .011, .010); L.rgb = mix(L.rgb, vec3(1., .84, .64), .7); L.w *= .8; }
  bool X = abs(n.x) > abs(n.z); float m = max(abs(X ? n.x : n.z), .5), W = ${f(SHOP.W)} / m, u = fract((X ? p.z : p.x) / ${f(SHOP.W)}) * W;
  vec3 tv = normalize(X ? vec3(-n.z, 0., n.x) * sign(n.x) : vec3(n.z, 0., -n.x) * sign(n.z)); float en = max(-dot(e, n), .16), kx = dot(e, tv) / en, ky = e.y / en;
  float H = max(3.5, p.y + .4), D = 5. + 4. * sd, dx = kx > 0. ? (W - u) / max(kx, 1e-4) : u / max(-kx, 1e-4), dy = ky > 0. ? (H - p.y) / max(ky, 1e-4) : max(p.y - .05, 0.) / max(-ky, 1e-4), d = min(D, min(dx, dy));
  vec3 q = vec3(u + kx * d, p.y + ky * d, d); float w = px * (1. + d * .3) / en, near = 1. - smoothstep(.05, .22, w); bool bar = kd < .62 && plain < .5;
  vec3 wall = mix(vec3(.40, .33, .25), mix(vec3(.26, .175, .125), vec3(.50, .47, .42), step(.45, v2sf(id, 6u))), step(.3, v2sf(id, 7u))), neon = kd < .08 ? vec3(.85, .14, 1.) : kd < .15 ? vec3(.12, .42, 1.) : kd < .19 ? vec3(.16, .95, .55) : kd < .22 ? vec3(1., .10, .16) : vec3(1., .42, .10), c; float lamp = 0.;
  if (d >= D - .001) {                                                                      // the back wall: bottles over a counter, or shelves
    c = wall * (.45 + .5 * smoothstep(.2, 2.8, q.y));
    if (bar) { vec2 g = vec2(q.x / .11, (q.y - 1.25) / .42), i = floor(g); float r = v2sf(ivec3(int(i.x), int(i.y), id.x), 2u), b = step(abs(fract(g.x) - .5), .34) * step(fract(g.y), .45 + .35 * r) * step(.12, r);
      vec3 glow = mix(vec3(1., .55, .20), neon, kd < .26 ? .55 : 0.); c = mix(c, mix(glow * .62, vec3(.10 + .5 * r, .16 + .22 * fract(r * 7.), .05 + .2 * fract(r * 13.)), b * near), step(1.25, q.y) * step(q.y, 2.51) * step(.12, abs(fract(q.x / 2.6) - .5) * 1.4)); c = mix(c, vec3(.085, .045, .025), step(q.y, 1.08));
      float s = step(abs(q.x - W * (.3 + .4 * sd)), .55) * step(abs(q.y - 2.95), .32); c = mix(c, vec3(.25, .45, .80), s * (1. - step(.55, v2sf(id, 8u)))); }
    else if (plain < .5) { vec2 g = vec2(q.x / .24, (q.y - .3) / .44), i = floor(g); float r = v2sf(ivec3(int(i.x), int(i.y), id.x), 2u); vec3 good = mix(vec3(.10 + .30 * fract(r * 5.9)), vec3(.04) + .50 * pow(vec3(r, fract(r * 7.3), fract(r * 17.1)), vec3(1.7)), .55); c = mix(c, good * step(fract(g.y), .5 + .4 * fract(r * 3.7)), near * .72 * step(q.y, 2.5) * step(.3, q.y)); } else { float o = v2sf(id, 8u), s = q.x - W * (.2 + .15 * o); vec2 g = vec2(q.x - W * (.62 + .1 * sd), q.y - 1.72); c *= 1. - .45 * step(q.y, .12); c = mix(c, vec3(.085, .055, .036) * (1. + .5 * step(.40, abs(s))), step(abs(s), .47) * step(q.y, 2.12)); c = mix(c, mix(vec3(.05), mix(vec3(.10, .17, .22), vec3(.30, .20, .09), fract(o * 7.3)) * (.7 + .6 * step(.1, g.y + g.x * .3)), step(max(abs(g.x) - .62, abs(g.y) - .37), 0.)), step(max(abs(g.x) - .67, abs(g.y) - .42), 0.)); c = mix(c, vec3(.11, .072, .046) * (1. + 1.2 * step(1.0, q.y)), step(o, .5) * step(q.y, 1.06) * step(abs(q.x - W * .62), 1.3)); } }
  else if (d >= dy - .001 && ky > 0.) { c = wall * .30; vec2 g = (fract(vec2(q.x / 1.6, q.z / 1.9)) - .5) * vec2(1.6, 1.9); lamp = 1. - smoothstep(.10, .20 + w, length(g)); lamp = mix(lamp, .04, smoothstep(.3, .9, w)); }
  else if (d >= dy - .001) c = vec3(.16, .095, .055) * (.75 + .5 * exp(-q.z * .5));
  else c = wall * (.40 + .45 * smoothstep(.2, 2.8, q.y)) * (1. - .35 * step(abs(q.y - 1.7), .42) * step(abs(fract(q.z / 1.9) - .5), .24) * near);
  { vec2 g = (fract(vec2(q.x / 1.6, q.z / 1.9)) - .5) * vec2(1.6, 1.9); c *= mix(1., .62 + .85 * exp(-dot(g, g) * 2.2) * smoothstep(.2, 2.6, q.y) + .22 * (1. - smoothstep(0., 1.5, q.y)), near); }      // each lamp lights its own piece of wall
  if (kd < .26 && plain < .5) c = mix(c, c * neon * 2.3, .55 * smoothstep(.0, 5., q.z)); c *= L.rgb * 1.25;
  if (plain < .5) for (int k = 0; k < 2; k++) {                                              // lamps that hang over the tables, then people and tables, dark against the light
    float z = k == 0 ? 3.1 : 1.35; if (d < z) continue; vec2 a = vec2(u + kx * z, p.y + ky * z); float pw = px * (1. + z * .3) / en; int col = int(floor(a.x / .95)); float r = v2sf(ivec3(col, id.x, k + 11), 4u), o = (fract(a.x / .95) - .5) * .95 * clamp(1. / sqrt(1. + kx * kx), .62, 1.) - (r - .5) * .22, tall = 1.55 + .25 * r;
    float h = a.y / tall, ww = h < .50 ? mix(.12, .165, h * 2.) : h < .80 ? mix(.15, .215, (h - .50) / .30) : mix(.215, .055, smoothstep(.80, .865, h)); ww *= .92 + .2 * fract(r * 11.);
    float body = (1. - smoothstep(ww - pw * .5, ww + pw * .5 + .004, abs(o))) * step(h, .90) * (1. - step(abs(o), .018) * step(h, .44) * step(.10, h)), arm = (1. - smoothstep(.034, .036 + pw, abs(abs(o - .02) - ww - .02 - .06 * fract(r * 41.) * smoothstep(.8, .55, h)))) * step(.46, h) * step(h, .79);
    float head = 1. - smoothstep(1., 1.08 + pw * 9., length(vec2(o - .02 * (fract(r * 67.) - .5), a.y - tall * .935) / vec2(.086, .118))), here = step(r, bar ? .62 : .24) * step(.1, L.w) * (1. - smoothstep(.12, .4, pw));
    float dress = fract(r * 31.), back = step(.5, fract(r * 23.)); vec3 cloth = (dress < .45 ? vec3(.026) : dress < .65 ? vec3(.045, .06, .09) : dress < .85 ? vec3(.10) : vec3(.24)) * (.88 + .24 * vec3(fract(r * 47.), fract(r * 61.), fract(r * 91.))), who = h > .855 ? (h > mix(.968, .895, back) ? mix(vec3(.022, .016, .012), vec3(.13, .08, .04), step(.7, fract(r * 53.))) : mix(vec3(.30, .17, .11), vec3(.10, .055, .035), step(.6, fract(r * 19.)))) : h < .50 ? vec3(.022, .026, .036) : cloth;
    c = mix(c, who * L.rgb * (.45 + .7 * smoothstep(.3, 1.7, a.y)), max(max(body, head), arm) * here);
    if (k == 0) lamp += (1. - smoothstep(.10, .13 + pw, length(vec2((fract(a.x / 2.1) - .5) * 2.1, a.y - 2.35)))) * (1. - smoothstep(.12, .5, pw)); }
  c += lamp * step(.1, L.w) * mix(vec3(1.3), L.rgb * 1.5, .7);
  return mix(c, wall * L.rgb * .62, smoothstep(.12, .5, px)) * L.w * ${f(.52 * SHOP.K)};
}
`;
// The upright glass triangles of one building near the ground -> its shops. Only a building with real shop glass (tall panes that start
// near the walk) has any: [{x, z, nx, nz, w (metres along the wall), level, color, key}]
export function shopFronts(tris) {
  const by = new Map(); let tall = 0;
  for (const [ax, ay, az, bx, by_, bz, cx, cy, cz] of tris) {
    const lo = Math.min(ay, by_, cy), hi = Math.max(ay, by_, cy); if ((lo + hi) / 2 > SHOP.TOP || hi - lo < .2) continue;
    const ux = bx - ax, uy = by_ - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz); if (l < .02 || Math.abs(ny) > .4 * l) continue; nx /= l; nz /= l;
    const area = l / 2; if (lo < 1.4 && hi - lo > 1.3) tall += area; const x = (ax + bx + cx) / 3, z = (az + bz + cz) / 3, s = shopOf(x, z, nx, nz); let g = by.get(s.key); if (!g) by.set(s.key, (g = { ...s, x: 0, z: 0, nx: 0, nz: 0, area: 0, a: 1e9, b: -1e9 }));
    g.area += area; g.x += x * area; g.z += z * area; g.nx += nx * area; g.nz += nz * area; for (const [px, pz] of [[ax, az], [bx, bz], [cx, cz]]) { const t = px * -nz + pz * nx; g.a = Math.min(g.a, t); g.b = Math.max(g.b, t); }
  }
  if (tall < SHOP.TALL_M2) return [];
  return [...by.values()].filter((g) => g.area > .8).map((g) => { const n = Math.hypot(g.nx, g.nz) || 1; return { ...g, x: g.x / g.area, z: g.z / g.area, nx: g.nx / n, nz: g.nz / n, w: Math.min(9, g.b - g.a) }; });
}
// 1 = shops (the bar streets, the Drag, low downtown blocks), 2 = one lit lobby (towers, glass halls), 0 = homes and closed walls: their windows light up like the ones upstairs
const NOT_SHOPS = /hall|school|church|library|museum|stadium|cent(er|re)|college|courthouse|-house|sorority|fraternity|-omega|cooperative|21st-street-co-op|garage|police|capitol|residence|apartments|condominiums|training|gym|fieldhouse|homeless|(sanchez|smith|doty|drama|hearst|theatre|discovery|administration|system|main)-building|blanton|graduate|longview|26-west|rambler|small-things|cascade|windsor/;
export function shopClass(id, F, lamps, top) {
  if (!F.length) return 0; const D = F.map((g) => g.area / Math.max(1, g.w)).sort((a, b) => a - b), d = D[D.length >> 1];
  return NOT_SHOPS.test(id || '') ? (d > 2 ? 2 : 0) : top > 45 ? 2 : lamps || d > 1.2 ? 1 : 0;
}
// shapes-dress.js, after sunset only: which glass of a new building is shop glass, and lamps for its modelled rooms (glass you look through)
export function shopRooms(obj, THREE, id) {
  if (!HOURS || hour.night <= .01) return null; if (id) obj.traverse((o) => { const m = o.material; if (o.isMesh && !Array.isArray(m) && /^glass/.test(m.name)) m.userData.v2Model = id; if (o.isMesh && m.name === 'opaque') ownLight(m, id); });
  const S = globalThis.__bake?.shop?.(obj); if (S !== undefined) { if (S) obj.traverse((o) => { const m = o.material; if (o.isMesh && !Array.isArray(m) && /^glass/.test(m.name)) m.userData.v2ShopFloor = S.kind; }); return S; }   // (?final=1: what this function said at the release, opus/bake.js)
  const glass = [], pane = [], mats = [], v = new THREE.Vector3(); let own = [], top = 0; obj.updateMatrixWorld(true);
  obj.traverse((o) => { const m = o.material; if (!o.isMesh || Array.isArray(m)) return; if (m.name === 'opaque' && m.userData.lamps) own = m.userData.lamps; const to = m.name === 'pane' ? pane : /^glass/.test(m.name) ? glass : null; if (!to) return; if (to === glass) mats.push(m);
    const P = o.geometry.attributes.position, I = o.geometry.index, n = I ? I.count : P.count; for (let i = 0; i < n; i += 3) { const t = []; for (let k = 0; k < 3; k++) { v.fromBufferAttribute(P, I ? I.getX(i + k) : i + k).applyMatrix4(o.matrixWorld); t.push(v.x, v.y, v.z); } top = Math.max(top, t[1]); if (Math.min(t[1], t[4], t[7]) < SHOP.TOP + 1) to.push(t); } });
  const kind = shopClass(id, shopFronts([...glass, ...pane]), own.some((l) => l[1] > 1.2 && l[1] < 7.5), top); if (!kind) return null; for (const m of mats) m.userData.v2ShopFloor = kind;
  // a model with lit rooms of its own (Raising Cane's) keeps them and gets the missing lamps; everywhere else the room behind see-through glass is dark, so the pane shows the shop
  const P = shopFronts([...pane, ...pane, ...pane, ...pane]), without = P.filter((g) => !own.some((l) => { const x = l[0] - g.x, z = l[2] - g.z, d = -(x * g.nx + z * g.nz); return d > .4 && d < 7 && Math.abs(x * -g.nz + z * g.nx) < 4.5; })), own_ = P.length && without.length < P.length * .5, inside = own_ ? without.filter((g) => g.open).sort((a, b) => b.area - a.area) : [];
  return { kind, pane: !own_, lamps: inside.map((g) => [g.x - g.nx * 2.1, 2.75, g.z - g.nz * 2.1, 2.7, ...g.color.map((c) => c * g.level * 2.6 * SHOP.K)]) };
}
// The light of the shop fronts and wall lanterns on the walk, the road and the lower walls: written into the lamp map that lamplight.js reads
// (see there: 48 m cells, 64 texels each; x lamp, y shop light, zw the way to the light). hours-shops.bin.gz: hours/tools/bake_shops.mjs
const POST6 = 2.1;      // light of one iron post on the ground right below it, in the units of the lamp map
export async function shopWalk(buf) {
  if (!HOURS || hour.night <= .01 || q.get('hwalk') === '0') return buf;
  let b; try { const r = await fetch(new URL('./hours-shops.bin.gz', import.meta.url)); if (!r.ok) throw Error(r.status); b = new Uint8Array(await r.arrayBuffer()); if (b[0] === 31 && b[1] === 139) b = new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()); } catch (e) { console.warn('Shop light', e.message); return buf; }
  const D = new DataView(b.buffer, b.byteOffset), n = D.getUint32(0, true), F = []; for (let i = 0, o = 4; i < n; i++, o += 8) F.push([D.getInt16(o, true) / 8, D.getInt16(o + 2, true) / 8, b[o + 4] / 256 * 2 * Math.PI, b[o + 5] / 16, b[o + 6] / 100, b[o + 7] / 16]);
  const P6 = await sixthPosts(); if (P6) for (let i = 0; i < P6.lamps.length; i += 6) { const a = P6.lamps[i + 3], o = P6.model.arm_m; F.push([P6.lamps[i] + Math.cos(a) * o, P6.lamps[i + 2] + Math.sin(a) * o, a, -1, num('hpost', 1), P6.model.light_m]); }
  const PL = await pathLamps(); if (PL) for (let i = 0; i < PL.lamps.length; i += 6) if (!PL.lamps[i + 1]) F.push([PL.lamps[i], PL.lamps[i + 2], 0, -1, num('hpath', .5), PL.model.light_m]);     // those on the ground; the ones on a deck shine there (deckPools)     // -1: a street lamp, written into the lamp channel
  // the campus lamps (-2: as -1, but their light ends after 16 m). The map was full before them, so their squares come on top of it, 1 MB for 64 squares. MOST: lamplight.js takes no map of more than 128 rows, and without the map there is no street light at all
  const CL = await campusLamps(), own = CL ? [...CL.lamps, ...CL.old, ...CL.twins] : [], C6 = []; for (let i = 0; i < own.length; i += 6) C6.push([own[i], own[i + 2], 0, -2, num('hcamp', .6), CL.model.light_m]); if (CL?.lights) for (const [x, z, h, g, far] of CL.lights) C6.push([x, z, 0, -2, g, h, far]);     // lights: posts and light masts that a ground model draws itself (place, height, strength, how far)
  const RAD = 16, need = new Map(), slot = (i, j) => buf[(j * 4096 + i) * 4 + 1] >= 3, reach = (f) => (f[3] === -1 ? 24 : f[6] || RAD), cells = (f) => { const [x, z] = f, RAD = reach(f), o = []; for (let i = Math.floor((x - RAD) / 48 + 96); i <= Math.floor((x + RAD) / 48 + 96); i++) for (let j = Math.floor((z - RAD) / 48 + 96); j <= Math.floor((z + RAD) / 48 + 96); j++) if (i >= 0 && j >= 0 && i < 192 && j < 192) o.push([i, j]); return o; };
  let top = 3 * 64; for (let j = 0; j < 192; j++) for (let i = 0; i < 192; i++) if (slot(i, j)) top = Math.max(top, buf[(j * 4096 + i) * 4 + 1] * 64 + buf[(j * 4096 + i) * 4] + 1);
  for (const f of F) for (const [i, j] of cells(f)) if (!slot(i, j)) need.set(j * 192 + i, (need.get(j * 192 + i) || 0) + f[4] * (f[3] < 0 ? 9 : f[3] || 1));
  const rows = Math.min(64, Math.max(buf.length / 16384 / 64, Math.ceil((top + need.size) / 64))), extra = new Set(C6.flatMap(cells).filter(([i, j]) => !slot(i, j)).map(([i, j]) => j * 192 + i)), all = Math.min(128, Math.max(rows, Math.ceil((Math.min(rows * 64, top + need.size) + extra.size) / 64))), out = new Uint8Array(all * 64 * 16384); out.set(buf);
  if (PL?.drop) {      // the map holds the old street masts of Pfluger, 42 in two rows on the water: they lit the new deck, and the park under its ends, like a stage. A quarter of it stays
    const M = new Map(), R = 20; for (let q4 = 0; q4 < PL.drop.length; q4 += 2) { const x = PL.drop[q4], z = PL.drop[q4 + 1]; for (let i = Math.floor((x - R) / 48 + 96); i <= Math.floor((x + R) / 48 + 96); i++) for (let j = Math.floor((z - R) / 48 + 96); j <= Math.floor((z + R) / 48 + 96); j++) { if (!slot(i, j)) continue; const key = j * 192 + i; let S = M.get(key); if (!S) M.set(key, (S = new Float32Array(4096)));
      for (let v = 0; v < 64; v++) for (let u = 0; u < 64; u++) { const r2 = ((i - 96 + (u - 1.5) / 60) * 48 - x) ** 2 + ((j - 96 + (v - 1.5) / 60) * 48 - z) ** 2; if (r2 < R * R) S[v * 64 + u] = Math.max(S[v * 64 + u], (1 - r2 / (R * R)) ** .5); } } }
    for (const [key, S] of M) { const at = (Math.floor(key / 192) * 4096 + key % 192) * 4, sx = out[at] * 64, sy = out[at + 1] * 64; for (let v = 0; v < 64; v++) for (let u = 0; u < 64; u++) out[((sy + v) * 4096 + sx + u) * 4] *= 1 - .5 * S[v * 64 + u]; }
  }
  const give = (k) => { const at = ((Math.floor(k / 192) * 4096) + k % 192) * 4; if (out[at + 1] >= 3) return; out[at] = top % 64; out[at + 1] = Math.floor(top / 64); const sx = (top % 64) * 64, sy = Math.floor(top / 64) * 64; for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) { const p = ((sy + y) * 4096 + sx + x) * 4; out[p + 2] = out[p + 3] = 128; } top++; };
  for (const [k] of [...need].sort((a, b) => b[1] - a[1])) { if (top >= rows * 64) break; /* brightest first: room for 4096 cells */ give(k); }
  for (const k of extra) { if (top >= all * 64) break; give(k); }
  const E = new Map();      // sums first, so a hundred lights do not lose their small shares to rounding
  for (const f of [...F, ...C6]) { const [x, z, a, w, g, y] = f, RAD = reach(f), nx = Math.cos(a), nz = Math.sin(a), post = w < 0, lamp = w < .01, h = lamp ? Math.max(1.2, y) : 1.6;
    for (const [i, j] of cells(f)) { const at = (j * 4096 + i) * 4; if (out[at + 1] < 3) continue; const key = j * 192 + i; let S = E.get(key); if (!S) E.set(key, (S = new Float32Array(64 * 64 * 4)));
      const at0 = (c, k) => ((c - (k - 96) * 48) / 48) * 60 + 1.5, u0 = Math.max(0, Math.floor(at0(x - RAD, i))), u1 = Math.min(63, Math.ceil(at0(x + RAD, i))), v0 = Math.max(0, Math.floor(at0(z - RAD, j))), v1 = Math.min(63, Math.ceil(at0(z + RAD, j)));
      for (let v = v0; v <= v1; v++) for (let u = u0; u <= u1; u++) { const px = (i - 96 + (u - 1.5) / 60) * 48 - x, pz = (j - 96 + (v - 1.5) / 60) * 48 - z, r2 = px * px + pz * pz; if (r2 > RAD * RAD) continue; const d = px * nx + pz * nz, s = px * -nz + pz * nx, rim = (1 - r2 / (RAD * RAD)) ** 2; let e = 0, dx, dz; if (post) { S[(v * 64 + u) * 4 + 3] += g * POST6 * h * h / (h * h + r2) * rim; continue; }
        if (lamp) { if (d < -.6) continue; e = g * 9 * h / (h * h + r2 + .6) ** 1.5 * rim; dx = -px; dz = -pz; }
        else { if (d < -.25) continue; const k = d + .6; if (r2 < 60) for (let c = -1; c < 2; c++) { const t = s - c * w / 3, l2 = k * k + h * h + t * t; e += k * h / (l2 * l2); } else e = 3 * k * h / ((r2 + h * h) * (r2 + h * h)); e = (e * w * 1.05 + .055 * Math.min(1, w / 4)) * g * rim * Math.min(1, (d + .25) * 2.5); /* the .055: what walls and walk throw on */ dx = -nx * k; dz = -nz * k; }
        const l = Math.hypot(dx, dz, h), p = (v * 64 + u) * 4; S[p] += e; S[p + 1] += e * dx / l; S[p + 2] += e * dz / l; } } }
  for (const [key, S] of E) { const at = ((Math.floor(key / 192) * 4096) + key % 192) * 4, sx = out[at] * 64, sy = out[at + 1] * 64;
    for (let v = 0; v < 64; v++) for (let u = 0; u < 64; u++) { const q3 = (v * 64 + u) * 4, e = S[q3]; if (S[q3 + 3] > 1e-4) { const p = ((sy + v) * 4096 + sx + u) * 4; out[p] = Math.min(255, Math.sqrt(Math.min(4, 4 * (out[p] / 255) ** 2 + S[q3 + 3]) / 4) * 255); } if (e < 1e-4) continue; const p = ((sy + v) * 4096 + sx + u) * 4, a = 4 * (out[p] / 255) ** 2, b2 = 4 * (out[p + 1] / 255) ** 2, t = a + b2 + e * .5, dx = ((out[p + 2] / 127.5 - 1) * (a + b2) + S[q3 + 1] * .5) / t, dz = ((out[p + 3] / 127.5 - 1) * (a + b2) + S[q3 + 2] * .5) / t;
      const add = e * .5 * SHOP.WALK; /* soft limit: the walk never gets brighter than the windows that light it */ out[p + 1] = Math.min(255, Math.sqrt(Math.min(4, b2 + add / (1 + 1.3 * add)) / 4) * 255); out[p + 2] = Math.round((dx + 1) * 127.5); out[p + 3] = Math.round((dz + 1) * 127.5); } }
  hour.shops = { fronts: n, cells: need.size, rows, campus: C6.length, all }; return out;
}
// road paint at night (street.js, street_near.js: lanes, stop lines, crosswalks). By day the asphalt here is painted 3 times darker than real asphalt so that it
// looks right in full sun; paint is not. Under the sky alone that shows: 14 to 1 where a photo has 3 or 4 to 1. After sunset the paint keeps this share
export function hourPaint(m) {
  if (!HOURS || hour.night <= .01) return m; const prev = m.onBeforeCompile, key = m.customProgramCacheKey.bind(m), k = 1 - .68 * hour.night;
  m.onBeforeCompile = (s, r) => { prev && prev.call(m, s, r); s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>\n diffuseColor.rgb *= ${f(k)};`); }; m.customProgramCacheKey = () => key() + '|hour-paint'; return m;
}
export const hourWash = () => (HOURS ? '.85,7.' : '.85,3.27');                  // how high the light of the shop fronts reaches on walls, awnings and signs
export const hourStall = () => (HOURS ? '1.12,.84,.58' : '1.42,.791,.339');      // the light of shop fronts: warm white, not orange

// ── windows after sunset ───────────────────────────────────────────────
// A sheet of 256 x 256 rooms: dark, or lit in its own colour. One texel is one window; two lit neighbours on a floor are rare by
// construction, and no floor and no column shares anything. Read with an exact box filter near by and with its mip maps far away, so a
// distant tower keeps a grain of single lights and nothing flickers.
let sheet = null, roomMean = .1; const hw = (v) => v * Math.min(1, byHeight(HOUR.WINDOW.SHARE, hour.el) / .345) * num('hwin', 1);
export function windowSheet(THREE) {
  if (sheet) return sheet;
  const W = HOUR.WINDOW, N = W.N, share = byHeight(W.SHARE, hour.el) * num('hwin', 1), d = new Uint8Array(N * N * 4), lit = new Uint8Array(N * N);
  let s = W.SEED; const r = () => { s |= 0; s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  // quiet and busy corners, a few rooms wide, so a wall is not one even sprinkle
  const flats = q.get('hkind') !== '0'; const G = 32, soft = Array.from({ length: G * G }, r), at = (x, y) => soft[((y % G) + G) % G * G + ((x % G) + G) % G];
  const busy = (x, y) => { const u = x * G / N, v = y * G / N, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j; return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b; };
  const order = Array.from({ length: N * N }, (_, i) => i); for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  const L = (x, y) => lit[((y + N) % N) * N + ((x + N) % N)];
  for (const i of order) { const x = i % N, y = (i / N) | 0; let p = share * (.35 + 1.75 * busy(x, y) ** 1.4) * 1.35;
    if (L(x - 1, y) || L(x + 1, y)) p *= 1 - W.NEIGHBOUR; if (L(x, y - 1) || L(x, y + 1)) p *= .55; if (r() < p) lit[i] = 1; }
  if (flats) { lit.fill(0); for (let y = 0; y < N; y++) for (let x = 0; x < N;) { const n = Math.min(N - x, 2 + Math.floor(r() * 3)), on = r() < share * (.35 + 1.75 * busy(x, y) ** 1.4) * 1.12, k = r(); for (let i = 0; i < n; i++) if (on && r() < .8) lit[y * N + x + i] = 1 + Math.round(k * 250); x += n; } }   for (let i = 0; i < N * N; i++) { if (!lit[i]) continue;
    const t = flats ? (lit[i] - 1) / 250 : r(), c = t < .62 ? [1, .60, .26] : t < .84 ? [1, .74, .44] : t < .95 ? [1, .88, .70] : [.62, .78, 1], e = (t > .95 ? .30 : .34 + .66 * r() ** 1.3) * (r() < .22 ? .42 : 1);
    for (let k = 0; k < 3; k++) d[i * 4 + k] = Math.round(255 * clamp(c[k] * e)); d[i * 4 + 3] = 255; }
  { let e = 0; for (let i = 0; i < N * N; i++) e += d[i * 4] + d[i * 4 + 1] + d[i * 4 + 2]; roomMean = Math.max(.004, e / (N * N * 765)); } sheet = new THREE.DataTexture(d, N, N, THREE.RGBAFormat); sheet.wrapS = sheet.wrapT = THREE.RepeatWrapping; sheet.magFilter = THREE.LinearFilter; sheet.minFilter = THREE.LinearMipmapLinearFilter;
  sheet.generateMipmaps = true; sheet.anisotropy = 8; sheet.colorSpace = THREE.NoColorSpace; sheet.needsUpdate = true;
  return sheet;
}
const KINDS = { list: null, wait: [], job: null }, kindSet = (v, id) => { const k = KINDS.list[id]; if (!k) return; let s = 7; for (const c of id) s = (s * 31 + c.charCodeAt(0)) & 255; if (k[4]) s = k[4]; v.y = k[0] * 16 + k[1]; v.z = s + Math.min(.99, k[2]) + 256 * (k[3] || 0); }, kindFill = (v, id) => { if (!id) return; id = id.replace(/^shape_/, ''); if (KINDS.list) kindSet(v, id); else KINDS.wait.push([v, id]); };      // night-kinds.json: office, homes, hotel ... of every model, its storey height, and the red lights on the towers. ?hkind=0: all as homes
export const nightKinds = () => (KINDS.job ||= !HOURS || q.get('hkind') === '0' ? Promise.resolve(null) : fetch(new URL('./night-kinds.json', import.meta.url)).then((r) => { if (!r.ok) throw Error(r.status); return r.json(); }).then((d) => { KINDS.list = d.kinds; for (const [v, id] of KINDS.wait) kindSet(v, id); KINDS.wait = []; return d; }).catch((e) => { console.warn('Night windows', e.message); return null; }));
const windowsOn = () => HOURS && byHeight(HOUR.WINDOW.LEVEL, hour.el) > .001;
ROOM.on = () => windowsOn() && q.get('rooms') !== '0';      // (rooms.js: the panes of one window get one room number together, only after sunset. ?rooms=0: each pane its own, as before)
// how bright a room is, in the scene's own units: a camera sees a lit room at nearly the same brightness all evening
const roomGain = () => byHeight(HOUR.WINDOW.LEVEL, hour.el) * num('hroom', 1) * 1.05 / Math.max(1, hour.exposure);
export function hourWindows(THREE, S) {   // once, before any material is made
  if (!windowsOn()) return; windowSheet(THREE); nightKinds();
  for (const id of ['standard', 'physical', 'lambert', 'phong']) if (S[id]) { S[id].uniforms.v2Rooms = { value: null }; S[id].uniforms.v2Glow = { value: null }; S[id].uniforms.v2GlowK = { value: new THREE.Vector4() }; }
  THREE.ShaderChunk.lights_pars_begin += `
uniform sampler2D v2Rooms, v2Glow; uniform vec4 v2GlowK;
#if defined(V2_MIRROR_RADIANCE)
#define V2_ROOM_SEEN 3.   // a lit room is far brighter than the picture can show: the water keeps that
#elif defined(TONE_MAPPING)
#define V2_ROOM_SEEN (toneMappingExposure < 0. ? 3. : 1.)
#else
#define V2_ROOM_SEEN 1.
#endif
vec3 v2room(vec2 p) {
  vec2 w = max(fwidth(p), 1e-4), e = floor(p + .5), t = e + clamp((p - e) / min(w, 1.), -.5, .5);
  return textureGrad(v2Rooms, t / ${f(HOUR.WINDOW.N)}, dFdx(p) * ${f(.72 / HOUR.WINDOW.N)}, dFdy(p) * ${f(.72 / HOUR.WINDOW.N)}).rgb;
}\n` + SHOP_GLSL();
}
export function hourBind(THREE, u) { if (u.v2Rooms && !u.v2Rooms.value && HOURS) { u.v2Rooms.value = windowSheet(THREE); u.v2Glow.value = glowMap(THREE); u.v2GlowK.value = glowK(THREE); } }
// the plain buildings: pos = [bay, storey] on the wall, cover = the share of the pixel that is glass; seed = GLSL for a per-building offset
export function hourWindowGLSL(pos, cover, seed = 'vec2(0.)') {
  if (!windowsOn()) return '';
  return `
  { vec2 hrSeed = ${seed};
  #if defined(USE_COLOR) || defined(USE_COLOR_ALPHA)
    hrSeed += floor(vColor.rg * 255. + .5) * vec2(7., 13.) + floor(vColor.b * 255. + .5) * vec2(31., 3.);
  #endif
    totalEmissiveRadiance += v2room(${pos} + hrSeed) * ${cover} * ${roomGain().toExponential(5)} * V2_ROOM_SEEN; }\n`;
}
// the modelled glass: each window is one room (glass.js numbers the panes, rooms.js joins those of one window: a number of 1 and more is a room's, 2 and more a glass
// vault's or a fan's, whose glass is lit where it lies flat too, 3 and more the rail of a balcony in front of that room); small single panes and whole glass walls go by a 3 m x 3.3 m grid
export function hourGlassGLSL(panes, cell, vision, wall, shop = '0.') {
  if (!windowsOn()) return '';
  return `
  {
    vec3 hgP = cameraPosition + (vec4(-vViewPosition, 0.0) * viewMatrix).xyz, hgN = inverseTransformDirection(nonPerturbedNormal, viewMatrix);
    bool hgX = abs(hgN.x) > abs(hgN.z);
    float hgPxN = max(length(dFdx(vViewPosition)), length(dFdy(vViewPosition))), hgH0 = v2Kind.y > 15.9 ? mod(v2Kind.y, 16.) : ${f(cell[0])}; vec2 hgC = vec2((hgX ? hgP.z + 53. : hgP.x) / ${f(cell[1])}, hgP.y / hgH0 - fract(v2Kind.z));
    float hgFw = max(fwidth(hgC.y), 1e-4), hgY = fract(hgC.y);
    float hgBand = smoothstep(${f(vision[0])} - hgFw, ${f(vision[0])} + hgFw, hgY) * (1. - smoothstep(${f(vision[1])} - hgFw, ${f(vision[1])} + hgFw, hgY));
    hgBand = mix(hgBand, ${f(vision[1] - vision[0])}, smoothstep(.35, .9, hgFw));
    ivec3 hgI = ivec3(floor(hgC), hgX ? 71 : 70); vec3 hgG = v2room(hgC + vec2(hgX ? 71. : 0., floor(v2Kind.z))), hgO = hgP; vec4 hgQ = vec4(v2sf(hgI, 3u), v2sf(hgI, 4u), dot(hgG, vec3(.3333)) * ${f(1 / roomMean)}, ${panes ? 'mix(hgBand, 1., vPaneSeed.x >= 0. ? .75 : 0.)' : 'hgBand'});${panes ? '' : ' vec3 hgL = v2night(hgO, hgN, hgQ.x, hgQ.y, hgPxN, hgQ.z) * hgQ.w; if (v2Kind.y > 127.5 && (v2Kind.z < 256. || floor(hgC.y) <= floor(v2Kind.z / 256.)) || abs(v2Kind.y - 24.) < 8. || abs(v2Kind.y - 72.) < 8.) { float hgT = smoothstep(.64 - hgFw, .64 + hgFw, hgY) * (1. - smoothstep(.88 - hgFw, .88 + hgFw, hgY)), hgU = smoothstep(.10 - hgFw, .10 + hgFw, hgY) * (1. - smoothstep(.90 - hgFw, .90 + hgFw, hgY)); hgL *= mix(.05 + .42 * hgU + 2.3 * hgT, .94, smoothstep(.30, .55, hgFw)); }'}
    ${panes ? `if (vPaneSeed.x >= 1.0 || vPaneSeed.x >= 0.0 && vPaneSeed.y > .42 && vPaneSeed.z > .42) {
      float hgV = vPaneSeed.x < 3.0 ? vPaneSeed.x : vPaneSeed.x - 3.0, hgS = hgV < 1.0 ? hgV : (floor(hgV * 4096.0) + .5) / 4096.0, hgPx = 2.0 * max(min(vPaneSeed.y, vPaneSeed.z), .42) / max(max(length(dFdx(vViewPosition)), length(dFdy(vViewPosition))), 1e-5);
      if (hgPx > 1. + fract(hgS * 53.7)) {
      float hgW = dot(vPaneOff, (viewMatrix * vec4(0., 1., 0., 0.)).xyz) / vPaneSeed.z;                      // -1 the sill, 1 the head
      float hgH = fract(hgS * 331.7), hgBlind = hgH < .4 ? smoothstep(-.06, .06, hgW - (hgH * 4. - .9)) : 0.;
      hgO -= (vec4(vPaneOff, 0.) * viewMatrix).xyz; hgQ = vec4(fract(hgS * 977.13), fract(hgS * 7919.71), 1., (.48 + .60 * smoothstep(-.9, .7, hgW)) * (1. - .42 * hgBlind) * (1. - .65 * step(2., hgV)));      // (a vault: the light of a high hall)
      }
    } vec3 hgL = v2night(hgO, hgN, hgQ.x, hgQ.y, hgPxN, hgQ.z) * hgQ.w; if (v2Kind.y > 127.5 && (v2Kind.z < 256. || floor(hgC.y) <= floor(v2Kind.z / 256.)) || abs(v2Kind.y - 24.) < 8. || abs(v2Kind.y - 72.) < 8.) { float hgT = smoothstep(.64 - hgFw, .64 + hgFw, hgY) * (1. - smoothstep(.88 - hgFw, .88 + hgFw, hgY)), hgU = smoothstep(.10 - hgFw, .10 + hgFw, hgY) * (1. - smoothstep(.90 - hgFw, .90 + hgFw, hgY)); hgL *= mix(.05 + .42 * hgU + 2.3 * hgT, .94, smoothstep(.30, .55, hgFw)); }` : ''}
    // at eye level every pane shows its room: a shop where the data says shop (vShop; the day's display is too dark at night) or in a building with shop
    // glass, a plain lit or dark room behind the other big panes, and small windows (houses) light up like the ones upstairs
    float hgMid = hgP.y${panes ? ' - (vPaneSeed.x >= 0. ? dot(vPaneOff, (viewMatrix * vec4(0., 1., 0., 0.)).xyz) : 0.)' : ''}, hgSet = ${shop}, hgBig = ${panes ? 'vPaneSeed.x >= 0. && vPaneSeed.z > .9 && vPaneSeed.y > .5 ? 1. : 0.' : '1.'};
    float hgPxM = max(length(dFdx(vViewPosition)), length(dFdy(vViewPosition)));
    if (hgMid < ${f(SHOP.TOP)} && (hgSet > .5 || hgBig > .5)) hgL = v2shop(hgP, normalize(hgN), normalize(hgP - cameraPosition), hgPxM, hgSet > 1.5 ? 2. : hgSet > .5 ? 0. : 1.);
    else hgL *= mix(smoothstep(4.0, 5.2, hgP.y), 1., max(1. - hgBig, smoothstep(110., 260., length(vViewPosition))));
    totalEmissiveRadiance += hgL * (1. - smoothstep(${f(wall[0])}, ${f(wall[1])}, abs(hgN.y))${panes ? ' * step(vPaneSeed.x, 2.)' : ''}) * ${panes ? '(vPaneSeed.x < 3. ? 1. : .03) * ' : ''}${roomGain().toExponential(5)} * V2_ROOM_SEEN;
  }\n`;
}
// main.js nightGlass: one glass material of a loaded tile
export function hourGlass(THREE, m, night, band) {
  if (!windowsOn()) return;
  const prev = m.onBeforeCompile, panes = !!m.userData.v2GlassReal, shop = m.userData.v2ShopFloor || 0;
  m.onBeforeCompile = (sh, r) => { prev && prev.call(m, sh, r); const each = /varying\s+float\s+vShop\s*;/.test(sh.fragmentShader), block = hourGlassGLSL(panes, night.CELL_M, [band[0], band[0] + band[1]], night.GLASS_WALL_NY || [.35, .65], each ? '(v2Kind.x < -.5 ? (vShop > .01 ? 1. : 0.) : v2Kind.x)' : 'v2Kind.x'); sh.uniforms.v2Kind = { value: new THREE.Vector3(shop || (each && m.userData.windowDisplay ? -1 : 0), 0, 0) }; kindFill(sh.uniforms.v2Kind.value, m.userData.v2Model); if (sh.uniforms.displayAmount) sh.uniforms.displayAmount = { value: 0 }; sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_begin>', block + '#include <lights_fragment_begin>'); };
  const key = m.customProgramCacheKey ? m.customProgramCacheKey.bind(m) : () => '';
  m.customProgramCacheKey = () => key() + '|hour-rooms' + (panes ? 'p' : 'g'); m.needsUpdate = true;
}

// ── lamps ──────────────────────────────────────────────────────────────
// the full night (Dec 23: far away the skyline was duller than Astra's): lamps, street glow and floodlights grow as the sky goes from blue to black
const deep = (k, el = hour.el) => 1 + (k - 1) * (1 - step(-14, -7, el));
export const hourPools = { power: (el) => (1 - step(-4.5, 2.5, el)) * 2.4 * deep(2.2, el) * num('hpool', 1), far: '900., 3200.' };
export const hourLampGlow = (c) => [16, 12.2, 7.4][c] * hour.night / Math.max(1, hour.exposure);

// East 6th Street's iron posts (posts.json, tools/make_posts.mjs: places from the City's air photo of 2025): lamps.js draws them, shopWalk writes their
// light into the lamp map, hourCity counts them among the lamps that light walls and trees
let posts6 = null;
export const sixthPosts = () => (posts6 ||= HOURS && q.get('hposts') !== '0' ? fetch(new URL('./posts.json', import.meta.url)).then((r) => { if (!r.ok) throw Error(r.status); return r.json(); }).catch((e) => { console.warn('Lamp posts', e.message); return null; }) : Promise.resolve(null));
export async function hourPosts(models, data) {
  for (const p of [await sixthPosts(), await pathLamps(), await campusLamps()]) { if (!p) continue; if (p.old) data.lamps.push(...p.old); models.types.push(p.model); const k = models.types.length - 1, gone = new Set(); if (p.drop) for (let i = 0; i < p.drop.length; i += 2) gone.add(p.drop[i] + ',' + p.drop[i + 1]);
    if (gone.size) { const L = data.lamps, o = []; for (let i = 0; i < L.length; i += 6) if (!gone.has(L[i] + ',' + L[i + 2])) o.push(...L.slice(i, i + 6)); data.lamps = o; }
    for (let i = 0; i < p.lamps.length; i += 6) data.lamps.push(p.lamps[i], p.lamps[i + 1], p.lamps[i + 2], p.lamps[i + 3], k, p.lamps[i + 5]); }
}
// path lights (path-lamps.json, lanes/hours/tools/path_lamps.py): on the raised Pfluger bridge instead of the street masts that stood in the water, and in the court and
// along the walks of the Mexican American Cultural Center, which was dark at night. ?pathlamps=0 leaves them out
let pathL = null;
const pathLamps = () => (pathL ||= HOURS && q.get('pathlamps') !== '0' ? fetch(new URL('./path-lamps.json', import.meta.url)).then((r) => { if (!r.ok) throw Error(r.status); return r.json(); }).catch((e) => { console.warn('Path lights', e.message); return null; }) : Promise.resolve(null));

// the acorn lamps of the University's walks (campus-lamps.json, lanes/hours/tools/campus: places from two laser scans and the City's air photos). ?campuslamps=0 leaves them out
let campusL = null;
const campusLamps = () => (campusL ||= HOURS && q.get('campuslamps') !== '0' ? fetch(new URL('./campus-lamps.json', import.meta.url)).then((r) => { if (!r.ok) throw Error(r.status); return r.json(); }).catch((e) => { console.warn('Campus lamps', e.message); return null; }) : Promise.resolve(null));

// ── lamps on raised bridge decks ────────────────────────────────────────
// Every lamp of the maps stands on the ground, y 0; since the bridges have real decks, 6 m up, their light fell on the water and on the roads below and the decks stayed dark.
// One sheet of the decks' own faces (roads: the underside lifted to the top, two triangles a cut; foot bridges and low ramps: the top) says how high the deck is at a place, and a
// copy of its triangles round each lamp carries the lamp's pool. ?decklight=0: as before
const DECK_LIGHT = HOURS && q.get('decklight') !== '0', DECK_CELL = 24;
let deckP = null;
export const deckSheet = (scene) => (deckP ||= !DECK_LIGHT || q.get('bridges') === '0' ? Promise.resolve(null) : new Promise((done) => { const t0 = performance.now(), look = () => {
  const road = scene.getObjectByName('bridge decks'); if (!road) return performance.now() - t0 < 240000 ? setTimeout(look, 600) : done(null);
  let low = null; const T = [], put = (P, a, b, c, up) => { T.push(P.getX(a), P.getY(a) + up, P.getZ(a), P.getX(b), P.getY(b) + up, P.getZ(b), P.getX(c), P.getY(c) + up, P.getZ(c)); };
  for (const m of road.parent.children) { if (m !== road && !(m.name.startsWith('bridge foot') && !m.name.endsWith(':edge') && m.name !== 'bridge foot rail')) continue; const first = T.length / 9;
    const G = m.geometry, P = G.attributes.position, N = G.attributes.normal, I = G.index.array; for (let i = 0; i < I.length; i += 3) { const a = I[i], b = I[i + 1], c = I[i + 2], n = N.getY(a), y = Math.min(P.getY(a), P.getY(b), P.getY(c));
      if (m !== road) { if (n > .5) put(P, a, b, c, 0); } else if (n < -.5) { if (y > .03) put(P, a, b, c, 1.85); } else if (n > .5 && y < 1.875 && Math.max(P.getY(a), P.getY(b), P.getY(c)) > .3) put(P, a, b, c, 0); }
    if (m.name === 'bridge foot road') low = [first, T.length / 9]; }
  const cells = new Map(), n = T.length / 9; for (let t = 0; t < n; t++) { const o = t * 9, x0 = Math.min(T[o], T[o + 3], T[o + 6]), x1 = Math.max(T[o], T[o + 3], T[o + 6]), z0 = Math.min(T[o + 2], T[o + 5], T[o + 8]), z1 = Math.max(T[o + 2], T[o + 5], T[o + 8]);
    for (let i = Math.floor(x0 / DECK_CELL); i <= Math.floor(x1 / DECK_CELL); i++) for (let j = Math.floor(z0 / DECK_CELL); j <= Math.floor(z1 / DECK_CELL); j++) { const k = i * 4096 + j; (cells.get(k) || cells.set(k, []).get(k)).push(t); } }
  const near = (x, z, R) => { const s = new Set(); for (let i = Math.floor((x - R) / DECK_CELL); i <= Math.floor((x + R) / DECK_CELL); i++) for (let j = Math.floor((z - R) / DECK_CELL); j <= Math.floor((z + R) / DECK_CELL); j++) for (const t of cells.get(i * 4096 + j) || []) s.add(t); return s; };
  // the deck's nearest place to x, z: [distance, x, y, z]; of several decks one above the other the highest
  const at = (x, z, R = 3) => { let B = null; for (const t of near(x, z, R)) { const o = t * 9, ax = T[o], az = T[o + 2], ux = T[o + 3] - ax, uz = T[o + 5] - az, vx = T[o + 6] - ax, vz = T[o + 8] - az, d = ux * vz - uz * vx; if (Math.abs(d) < 1e-6) continue;
      const u = ((x - ax) * vz - (z - az) * vx) / d, v = (ux * (z - az) - uz * (x - ax)) / d; let c = null;
      if (u >= 0 && v >= 0 && u + v <= 1) c = [0, x, T[o + 1] + u * (T[o + 4] - T[o + 1]) + v * (T[o + 7] - T[o + 1]), z];
      else for (let e = 0; e < 3; e++) { const p = o + e * 3, q2 = o + ((e + 1) % 3) * 3, ex = T[q2] - T[p], ez = T[q2 + 2] - T[p + 2], k = clamp(((x - T[p]) * ex + (z - T[p + 2]) * ez) / (ex * ex + ez * ez + 1e-9)), px = T[p] + ex * k, pz = T[p + 2] + ez * k, D = Math.hypot(px - x, pz - z); if (D <= R && (!c || D < c[0])) c = [D, px, T[p + 1] + (T[q2 + 1] - T[p + 1]) * k, pz]; }
      if (c && (!B || c[0] < B[0] - .01 || (c[0] < B[0] + .01 && c[2] > B[2]))) B = c; } return B; };
  done({ T, near, at, low }); }; look(); }));
// the lamp posts themselves (lamps.js calls this with its rows): the ones on a deck are lifted onto it
export async function liftPosts(scene, rows) { const S = await deckSheet(scene); let n = 0; if (S) for (const r of rows) if (!r[1]) { const h = S.at(r[0], r[2], 1.5); if (h && h[2] > .4) { r[1] = h[2]; n++; } } return n; }
function deckPools({ THREE, S, lamps, pool, group, U, far, COLOR }) {
  const mine = new Float32Array(lamps), pos = [], lamp = [], heads = group.children[1].geometry.attributes.position; let lifted = 0;
  for (let i = 0; i < lamps.length; i += 4) { const h = lamps[i + 2] === 5 ? null : S.at(lamps[i], lamps[i + 1]); if (!h || h[2] < 1.2) continue; lifted++; mine[i + 2] = 2; const k = h[0] > 0 ? 1 + .6 / h[0] : 0, x = lamps[i] + (h[1] - lamps[i]) * k, z = lamps[i + 1] + (h[3] - lamps[i + 1]) * k; lamps[i] = x; lamps[i + 1] = z; heads.array[i / 4 * 3 + 1] = lamps[i + 2] === 2 ? h[2] - 9.5 : h[2]; const R = lamps[i + 2] === 3 ? 9 : 28;      // path lights stand every 10 m in two rows: small soft pools, or they add up to white
    for (const t of S.near(x, z, R)) { const T = S.T, o = t * 9; const low = [1, 4, 7].map((c) => { const k = clamp((Math.abs(T[o + c] - h[2]) - 1.2) / 4.8); return k * k * (3 - 2 * k); }); if (Math.min(...low) > .97 || Math.min(T[o], T[o + 3], T[o + 6]) > x + R || Math.max(T[o], T[o + 3], T[o + 6]) < x - R || Math.min(T[o + 2], T[o + 5], T[o + 8]) > z + R || Math.max(T[o + 2], T[o + 5], T[o + 8]) < z - R) continue;
      for (let c = 0; c < 9; c += 3) { pos.push(T[o + c], T[o + c + 1] + .13, T[o + c + 2]); lamp.push(x, z, lamps[i + 2] + .9 * low[c / 3], lamps[i + 3]); } } }
  // the short road bridges over the creeks lie a hand above the water and hide the pool that lies on the ground there: they get a copy of it, the banks keep theirs (?lowdeck=0: without)
  if (S.low && q.get('lowdeck') !== '0') { const [t0, t1] = S.low, T = S.T, key = (x, z) => Math.floor(x / 48) * 4096 + Math.floor(z / 48), by = new Set(); for (let t = t0; t < t1; t++) for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) by.add(key(T[t * 9] + i * 48, T[t * 9 + 2] + j * 48));
    for (let i = 0; i < lamps.length; i += 4) { const x = lamps[i], z = lamps[i + 1], R = lamps[i + 2] === 3 ? 9 : 28; if (mine[i + 2] === 2 || lamps[i + 2] === 5 || !by.has(key(x, z))) continue;
      for (const t of S.near(x, z, R)) { const o = t * 9; if (t < t0 || t >= t1 || Math.min(T[o], T[o + 3], T[o + 6]) > x + R || Math.max(T[o], T[o + 3], T[o + 6]) < x - R || Math.min(T[o + 2], T[o + 5], T[o + 8]) > z + R || Math.max(T[o + 2], T[o + 5], T[o + 8]) < z - R) continue;
        for (let c = 0; c < 9; c += 3) { pos.push(T[o + c], T[o + c + 1] + .06, T[o + c + 2]); lamp.push(x, z, lamps[i + 2], lamps[i + 3]); } } } }
  heads.needsUpdate = true; if (!pos.length) return { lifted, triangles: 0 };
  pool.geometry.setAttribute('lamp', new THREE.InstancedBufferAttribute(mine, 4)); pool.userData.core?.geometry.setAttribute('lamp', pool.geometry.attributes.lamp); const h = group.children[1].geometry.attributes.lamp; h.needsUpdate = true;      // no pool below the deck; the heads move with their lamps
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('lamp', new THREE.Float32BufferAttribute(lamp, 4));
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ name: 'hours deck pools', uniforms: U, transparent: true, depthWrite: false, toneMapped: false, fog: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    vertexShader: `attribute vec4 lamp; varying vec2 vP; varying vec3 vC; varying float vF; uniform float on, pool; ${COLOR}
      void main() { vF = 0.; float kd = floor(lamp.z), R = kd == 3. ? 9. : 28., k = (1. - fract(lamp.z) / .9) * on * (1. - smoothstep(${f(far * .55)}, ${f(far)}, distance(cameraPosition, position))) * (kd == 3. ? .34 : .46);      // (lamp.z after the point: run out down the bank; added, not multiplied: hourGlow stops at roof height, a high deck would stay black)
        vP = (position.xz - lamp.xy) / R; vC = pow(lampColor(lamp.w), vec3(.72)) * k * pool; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`,
    fragmentShader: pool.material.fragmentShader }));
  m.name = 'hours deck pools'; m.renderOrder = 1.2; group.add(m); return { lifted, triangles: pos.length / 9 };
}

// what the lamps throw on everything that is not the road: the lower walls, the hedges and the crowns of trees along a lit street. A map of
// 12 m cells (orange lamps, white lamps), filled when the lamps have come; one read a pixel, after sunset only
const GLOW = { N: 1280, CELL: 12, X: -300, Z: 900, R_M: 20, PATH_M: 15 }; let glow = null, glowKV = null;
// how strong it is on level ground and on walls: read by every lit material, so it is a uniform and not a number in their text
const glowK = (THREE) => (glowKV ||= new THREE.Vector4(CIRCLES ? .55 : 1, num('hwallglow', CIRCLES ? .56 : .62), 0, 0).multiplyScalar(hour.night * byHeight([[-6, .5], [-14, .84]], hour.el) * num('hglow', 1) / Math.max(1, hour.exposure)));
function glowMap(THREE) {
  if (glow) return glow;
  glow = new THREE.DataTexture(new Uint8Array(GLOW.N * GLOW.N * 2), GLOW.N, GLOW.N, THREE.RGFormat); glow.minFilter = glow.magFilter = THREE.LinearFilter; glow.generateMipmaps = false; glow.colorSpace = THREE.NoColorSpace; glow.unpackAlignment = 1; glow.needsUpdate = true;
  return glow;
}
// (31 Dec) PORCH LAMPS: a small warm lamp at the front door of about two houses in three (porch-lamps.bin.gz, opus-proof/night/porch.py: x, z on the wall beside the door, the way it looks, strength).
// Drawn by the programs of the street lamps: a round pool of 6 m on the walk, a bulb at 2.2 m, and a little light on the walls near it. Not on the phone. ?porch=0: without
const porchLamps = async () => { if (!CIRCLES || q.get('porch') === '0') return null; try { const r = await fetch(new URL('./porch-lamps.bin.gz', import.meta.url)); if (!r.ok) throw Error(r.status); let b = new Uint8Array(await r.arrayBuffer());
  if (b[0] === 31 && b[1] === 139) b = new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()); const D = new DataView(b.buffer, b.byteOffset), n = D.getUint32(0, true), a = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { const o = 4 + i * 6; a.set([D.getInt16(o, true) / 4, D.getInt16(o + 2, true) / 4, b[o + 4] / 256 * 2 * Math.PI, b[o + 5] / 255], i * 4); } return a; } catch (e) { console.warn('Porch lamps', e.message); return null; } };
function fillGlow(THREE, lamps, oval, porch) {
  const t = glowMap(THREE), N = GLOW.N, C = GLOW.CELL, F = new Float32Array(N * N * 2), x0 = GLOW.X - N * C / 2, z0 = GLOW.Z - N * C / 2, R = 4;
  for (let i = 0; i < lamps.length; i += 4) { const x = (lamps[i] - x0) / C, z = (lamps[i + 1] - z0) / C, a = Math.floor(x), b = Math.floor(z), k = lamps[i + 3] < .16 ? 0 : 1, e = [.62, 1, .8, .8, .8, 1][lamps[i + 2]] ?? .8, M = lamps[i + 2] >= 3 ? GLOW.PATH_M : GLOW.R_M; if (a < R || b < R || a >= N - R || b >= N - R) continue;
    if (lamps[i + 2] === 5) { const [ux, uz, w, l] = oval.slice(i, i + 4), r = Math.ceil(Math.hypot(w, l) / C); for (let v = -r; v <= r; v++) for (let u = -r; u <= r; u++) { const p = a + u, q2 = b + v; if (p < 0 || q2 < 0 || p >= N || q2 >= N) continue; const dx = (p + .5 - x) * C, dz = (q2 + .5 - z) * C;      // a lit sports field
      F[(q2 * N + p) * 2 + 1] += 1.5 * lamps[i + 3] * (1 - step(w - 6, w + 6, Math.abs(dx * ux + dz * uz))) * (1 - step(l - 6, l + 6, Math.abs(dz * ux - dx * uz))); } continue; }
    for (let v = -R; v <= R; v++) for (let u = -R; u <= R; u++) { const d = Math.hypot(a + u + .5 - x, b + v + .5 - z) * C / M; F[((b + v) * N + a + u) * 2 + k] += e * Math.exp(-d * d); } }
  if (porch) for (let i = 0; i < porch.length; i += 4) { const x = (porch[i] - x0) / C - .5, z = (porch[i + 1] - z0) / C - .5, a = Math.floor(x), b = Math.floor(z), u = x - a, v = z - b, e = porch[i + 3] * num('porchwall', 1.2); if (a < 0 || b < 0 || a > N - 2 || b > N - 2) continue;
    for (const [p, w] of [[b * N + a, (1 - u) * (1 - v)], [b * N + a + 1, u * (1 - v)], [(b + 1) * N + a, (1 - u) * v], [(b + 1) * N + a + 1, u * v]]) F[p * 2 + 1] += e * w; }
  const D = t.image.data; for (let i = 0; i < D.length; i++) D[i] = 255 * (1 - Math.exp(-1.1 * F[i])); t.needsUpdate = true;
}
export function hourGlow(THREE) {
  if (!HOURS || hour.night <= .01) return;
  const S = 1 / (GLOW.N * GLOW.CELL);
  THREE.ShaderChunk.lights_fragment_end += `
  { vec3 glP = cameraPosition - (vec4(vViewPosition, 0.) * viewMatrix).xyz;
    if (glP.y < 26.) { vec2 glA = texture2D(v2Glow, (glP.xz - vec2(${f(GLOW.X - GLOW.N * GLOW.CELL / 2)}, ${f(GLOW.Z - GLOW.N * GLOW.CELL / 2)})) * ${S.toExponential(6)}).rg;
      float glN = inverseTransformDirection(normal, viewMatrix).y, glL = dot(diffuseColor.rgb, vec3(.2126, .7152, .0722)), glY = exp(-max(glP.y - 6., 0.) / 5.) * (1. - smoothstep(.35, .9, glN) * smoothstep(3.6, 7.2, glP.y));
      reflectedLight.directDiffuse += min(mix(vec3(glL), diffuseColor.rgb, .74) * clamp(.085 / max(glL, .004), 1., 3.2), vec3(.6)) * (glA.x * vec3(1., .62, .24) + glA.y * vec3(1., .81, .57)) * (glY * mix(v2GlowK.y, v2GlowK.x, abs(glN))); } }\n`;
}

// ── lit crowns ─────────────────────────────────────────────────────────
// Buildings that really are floodlit at night: the UT Tower's shaft and top, the Capitol dome, Frost Bank Tower's crown, the Austonian's
// top. [x, z, radius, from height, to height, light r g b, how far down the light still reaches (share)]. Middles measured on the new models (lead, Dec 22 19:59)
export const FLOODS = [
  [-4.5, -26.8, 17, 23, 100, 1.00, .87, .66, .50],
  [-98.6, 1262, 24, 34, 95, 1.46, 1.85, 2.24, 1.25],
  [-337.2, 2184.3, 39, 118, 162, .92, .95, 1.00, .25],
];
// The Capitol is lit bright white in every night photograph, the ring of columns under the dome strongest. Its stone is pink, so the light here has more blue than red (Jan 1; it was 1.00 .84 .62 and came out orange)
// Walls lit from the ground: the stone of the Capitol glows from the lawn to the cornice, the roofs stay dark (night photographs of 2009-2025 on Wikimedia Commons).
// x, z, turn of the building in degrees, half length, half width, from height, to height, colour
export const WALLS = [
  [-98.6, 1260.5, 18, 89, 31, 1.2, 33, 1.12, 1.42, 1.72],
  [-98.6, 1260.5, 18, 27, 54, 1.2, 40, 1.12, 1.42, 1.72],
];
// The stadium on a game night: a light of its own, only in the programs of this model (ownLight; ?hstadium=0)
const OWN = { glsl: '', IDS: /^(shape_)?dkr-memorial-stadium$/ };
export function ownLight(m, id) {
  if (!OWN.glsl || id && !OWN.IDS.test(id) || m.userData.v2Own) return; m.userData.v2Own = true;
  const prev = m.onBeforeCompile, key = m.customProgramCacheKey.bind(m); m.onBeforeCompile = (sh, r) => { prev && prev.call(m, sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <aomap_fragment>', OWN.glsl + '#include <aomap_fragment>'); }; m.customProgramCacheKey = () => key() + '|own-light'; m.needsUpdate = true;
}
// The lights of the UT Tower (Jan 1, 2027; opus/hour-switch.js): 0 white (every night), 1 white with an orange top, 2 all orange, the three settings of tower.utexas.edu. The third and
// fourth number of v2GlowK say how orange the shaft and the top are; the top begins over the cornice at TOP_Y.
const ORANGE = [.82, .115, .009], TOP_Y = 73.6;
// (the orange lamps stand at the foot of the shaft: bright and warm below, deep red-orange under the cornice, as on the photos)
const SHAFT = ` * (flP.y > ${TOP_Y} ? 1. : mix(1.7, .5, smoothstep(26., 72., flP.y)))`;
// (the four clocks have their own white light behind the glass, also when the stone is orange: 8.25 m from the middle, 77.4 m high, 1.75 m wide, turned 4.9 degrees)
const DIALS = ' vec2 q = abs(vec2(d.x * .99635 + d.y * .08542, d.y * .99635 - d.x * .08542)); float qn = min(q.x, q.y); if (abs(max(q.x, q.y) - 8.3) < .12 && qn * qn + (flP.y - 77.4) * (flP.y - 77.4) < 3.04) flL = vec3(2.2, 1.6, 1.6);';
let towerRun = 0;
export function towerLight(mode, ms = 900, redraw = () => {}) {
  const to = [mode > 1 ? 1 : 0, mode > 0 ? 1 : 0], run = ++towerRun, t0 = performance.now(); let from = null;
  const step = () => { if (run !== towerRun) return; if (!glowKV) { setTimeout(step, 300); return; } from ||= [glowKV.z, glowKV.w]; const k = ms > 0 ? Math.min(1, (performance.now() - t0) / ms) : 1, e = k * k * (3 - 2 * k);
    glowKV.z = from[0] + (to[0] - from[0]) * e; glowKV.w = from[1] + (to[1] - from[1]) * e; redraw(); if (k < 1) requestAnimationFrame(step); }; step();
}
export function hourFloods(THREE) {
  if (!HOURS || hour.night <= .01) return;
  hourGlow(THREE);
  const k = hour.night * deep(1.4) * num('hflood', 1) * 3.4 / Math.max(1, hour.exposure);
  const row = ([x, z, r, a, b, R, G, B, low], i) => `{ vec2 d = flP.xz - vec2(${f(x)}, ${f(z)}); float e = length(d);
      if (e < ${f(r)} && flP.y > ${f(a)} && flP.y < ${f(b + 6)}) { float up = clamp((flP.y - ${f(a)}) / ${f(b - a)}, 0., 1.), face = .35 + .65 * clamp(dot(flN.xz, d / max(e, .01)), 0., 1.);
        flL += ${i || !windowsOn() ? `vec3(${f(R)}, ${f(G)}, ${f(B)})` : `mix(vec3(${f(R)}, ${f(G)}, ${f(B)}), vec3(${ORANGE.map(f).join(', ')})${SHAFT}, flP.y > ${f(TOP_Y)} ? v2GlowK.w : v2GlowK.z)`} * face * mix(${f(low)}, 1., up) * smoothstep(0., ${f(a < 30 ? 14 : 3)}, flP.y - ${f(a)}) * (1. - .55 * clamp(flN.y, 0., 1.));${i || !windowsOn() ? '' : DIALS} } }`, rows = FLOODS.map(row).join('\n') + `\n{ vec4 tt = flP.x < -1060. ? vec4(-1122., 2033., 200., 10.) : flP.x < -850. ? vec4(-998., 2072., 158., 18.) : flP.x < -600. ? vec4(-709., 1823., 259., 3.) : vec4(-503.1, 2360.3, 190., 22.); vec2 d = flP.xz - tt.xy; float e = length(d), th = flP.y - tt.z;
      if (e < 62. && th > 0. && th < tt.w + 6.) { float up = clamp(th / tt.w, 0., 1.), face = .35 + .65 * clamp(dot(flN.xz, d / max(e, .01)), 0., 1.);
        flL += (flP.x < -850. ? vec3(.93, .96, 1.) : flP.x < -600. ? vec3(.66, .80, .96) : vec3(.80, .90, 1.)) * face * mix(.2, 1., up) * smoothstep(0., 3., th) * (1. - .55 * clamp(flN.y, 0., 1.)); } }`;
  OWN.glsl = `
  { vec3 flP = cameraPosition - (vec4(vViewPosition, 0.) * viewMatrix).xyz;if (flP.x > 516. && flP.x < 778. && flP.z > 106. && flP.z < 391. && flP.y > -2. && flP.y < 62.) { vec3 sn = inverseTransformDirection(normal, viewMatrix), sw = vec3(541., 67., clamp(flP.z, 190., 315.)) - flP, se = vec3(759., 65., clamp(flP.z, 222., 317.)) - flP;  float dw = length(sw), de = length(se), sl = max(dot(sn, sw / dw), 0.) * 1.15 * min(1.6, 95. / (dw + 12.)) * smoothstep(.05, .32, -sw.x / dw) + max(dot(sn, se / de), 0.) * min(1.6, 95. / (de + 12.)) * smoothstep(.05, .32, se.x / de), sf = smoothstep(107., 122., flP.z) * (1. - smoothstep(372., 386., flP.z));  sl += .16 * max(sn.y, 0.); float fd = (1. - smoothstep(44., 60., abs(flP.x - 650.))) * (1. - smoothstep(60., 72., abs(flP.z - 257.))) * (1. - smoothstep(1., 3., flP.y)), sy = dot(diffuseColor.rgb, vec3(.3, .6, .1)); vec3 sc = max(diffuseColor.rgb, vec3(.012)); sc = mix(sc, max(mix(vec3(sy), sc, 1.75), vec3(.004)), fd);  reflectedLight.directDiffuse += sc * vec3(1., .975, .93) * sl * sf * mix(.62, .66, fd) * ${(k * num('hstadium', 1)).toExponential(5)};  if (sn.z < -.6 && flP.z > 354.5 && flP.z < 361. && flP.y > 24.8 && flP.y < 37.2 && flP.x > 623.6 && flP.x < 665.1 && max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)) < .03) { vec2 bp = vec2((665.1 - flP.x) / 41.5, (flP.y - 24.8) / 12.4), bq = vec2(bp.x / .72, bp.y); float bx = fwidth(flP.x) + fwidth(flP.y), far = smoothstep(.25, .8, bx); vec3 bc;  if (bp.x < .72) { if (bq.y > .66) { float h = fract(sin(dot(floor(vec2(bq.x * 210., bq.y * 90.)), vec2(12.98, 78.23))) * 43758.5); bc = mix(mix(vec3(.42, .19, .09), vec3(.20, .16, .14), h) * (.55 + .9 * (1. - bq.y) / .34), vec3(.30, .17, .11), far); } else { float w = .3 / (.78 - bq.y), fx = (bq.x - .5) * w * 2.2, yl = abs(fract(w * 3.4) - .5); bc = mix(vec3(.15, .33, .13), vec3(.17, .37, .15), step(.5, fract(w * 1.7))); bc = mix(bc, vec3(.72), .8 * (1. - far) * (step(.455, yl) * step(abs(fx), .78) + step(abs(abs(fx) - .78), .016))); vec2 pc = vec2(fx * 15., w * 13.), pi = floor(pc); float ph = fract(sin(dot(pi, vec2(41.3, 17.9))) * 9137.3); pc = fract(pc) - .5; if (ph > .86 && abs(fx) < .7) bc = mix(bc, ph > .93 ? vec3(.80) : vec3(.66, .28, .08), 1. - smoothstep(.10, .26, length(pc * vec2(1.5, .8)))); } }  else { vec2 dq = vec2((bp.x - .76) / .20, bp.y); bc = vec3(.035, .03, .03); int row = dq.y > .53 ? 0 : 1; float y0 = row == 0 ? .58 : .12; bc = mix(bc, row == 0 ? vec3(.75, .27, .03) : vec3(.20, .22, .26), .55 * step(y0 - .05, dq.y) * step(dq.y, y0 + .36)); vec2 dc = vec2((dq.x - .18) / .64 * 7., (dq.y - y0 - .05) / .24 * 5.); ivec2 di = ivec2(floor(dc)); if (di.x >= 0 && di.x < 7 && di.x != 3 && di.y >= 0 && di.y < 5) { int dn = row * 2 + (di.x > 3 ? 1 : 0), bits = dn == 0 ? 31183 : dn == 1 ? 23524 : dn == 2 ? 9879 : 31012; if (((bits >> (di.y * 3 + di.x % 4)) & 1) == 1) bc = vec3(1., .96, .88); } }  totalEmissiveRadiance += bc * bc * 1.5 * ${(hour.night / Math.max(1, hour.exposure)).toExponential(5)}; } } }
`;
  const lit = WALLS.map(([x, z, t, hu, hw, a, b, R, G, B]) => { const c = Math.cos(t * Math.PI / 180), s = Math.sin(t * Math.PI / 180);
    return `{ vec2 d = flP.xz - vec2(${f(x)}, ${f(z)}); if (abs(d.x * ${f(c)} + d.y * ${f(s)}) < ${f(hu)} && abs(d.y * ${f(c)} - d.x * ${f(s)}) < ${f(hw)} && flP.y > ${f(a)} && flP.y < ${f(b)})
        flW = max(flW, vec3(${f(R)}, ${f(G)}, ${f(B)}) * mix(1., .62, (flP.y - ${f(a)}) / ${f(b - a)}) * (1. - smoothstep(${f(b - 4)}, ${f(b)}, flP.y))); }` }).join('\n');
  THREE.ShaderChunk.lights_fragment_end += `
  #if defined(STANDARD)
  { vec3 flP = cameraPosition - (vec4(vViewPosition, 0.) * viewMatrix).xyz;
    if (flP.y > 22.) { vec3 flL = vec3(0.), flN = inverseTransformDirection(normal, viewMatrix);
      ${rows}
      reflectedLight.directDiffuse += clamp(diffuseColor.rgb, vec3(.03), vec3(.7)) * flL * ${k.toExponential(5)}; }
    if (flP.y < 41. && flP.y > 1. && distance(flP.xz, vec2(${f(WALLS[0][0])}, ${f(WALLS[0][1])})) < 96.) { vec3 flW = vec3(0.), flM = inverseTransformDirection(normal, viewMatrix);
      ${lit}
      reflectedLight.directDiffuse += clamp(diffuseColor.rgb, vec3(.03), vec3(.7)) * flW * (1. - smoothstep(.25, .8, flM.y)) * ${(k * num('hwall', .8)).toExponential(5)}; } }
  #endif\n`;
}

// ── the street grid at night ───────────────────────────────────────────
// Lamp heads and the pools under them on every street of the map (tools/bake_hours.py places them along OpenStreetMap's roads by rule;
// the surveyed lamps of v2/data/lamps.json are marked, and near by those keep their own model and light map), and far head and tail
// lights on the big roads. Three draws, only after sunset.
// ?lampset=1: the lamps of 22 December (fewer, no arms, no poles)
let cityL = null;
export const cityLamps = () => (cityL ||= (async () => {
  const r = await fetch(new URL(q.get('lampset') === '1' ? './hours-lamps.bin.gz' : './hours-lamps2.bin.gz', import.meta.url)); if (!r.ok) throw Error('lamps of the city');
  let b = new Uint8Array(await r.arrayBuffer());
  if (b[0] === 31 && b[1] === 139) b = new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  const D = new DataView(b.buffer, b.byteOffset), n = D.getUint32(0, true), c = D.getUint32(4, true), at = 8 + (n + c) * 6, arms = b.length >= at + n;
  const read = (o, m) => { const a = new Float32Array(m * 4); for (let i = 0; i < m; i++) { const p = o + i * 6; a.set([D.getInt16(p, true) / 2, D.getInt16(p + 2, true) / 2, b[p + 4], b[p + 5] / 255], i * 4); } return a; };
  // the file has the foot of each pole; from here on a lamp is where its light hangs: ARM_M out over the road
  const lamps = read(8, n), dense = new Uint8Array(n), oval = new Float32Array(n * 4), poles = new Float32Array(arms ? n * 4 : 0); let np = 0;
  for (let i = 0; i < n; i++) { const k = lamps[i * 4 + 2], a = arms ? b[at + i] / 256 * 2 * Math.PI : 0, x = Math.cos(a), z = Math.sin(a); lamps[i * 4 + 2] = k & 15; dense[i] = k & 32; oval.set([x, z, ...POOL_M[(k & 15) > 2 ? 3 : !arms || k & 16 ? (k & 15) + 4 : k & 15]], i * 4);
    if (arms && (k & 15) < 2) { poles.set([lamps[i * 4], 0, lamps[i * 4 + 1], a], np++ * 4); lamps[i * 4] += x * ARM_M; lamps[i * 4 + 1] += z * ARM_M; } }
  return { n, c, lamps, oval, dense, poles, np, cars: read(8 + n * 6, c) };
})());
// how far a pool reaches across and along the street: small street, main street, raised motorway (none), lamps with their own light map (seen from far only), and the first two at a crossing
const POOL_M = [[22, 33], [27, 38], [0, 0], [17, 17], [27, 27], [31, 31], [0, 0]];
// sports fields with floodlights (fields.json, OpenStreetMap: pitches marked lit; the stadiums only a working light). ?fields=0: dark
const litFields = () => (q.get('fields') === '0' ? Promise.resolve([]) : fetch(new URL('./fields.json', import.meta.url)).then((r) => { if (!r.ok) throw Error(r.status); return r.json(); }).then((d) => d.fields).catch((e) => { console.warn('Lit fields', e.message); return []; }));
// their poles, for lamps.js: near(x, z, reach, put) calls put(x, y, z, angle) for each pole in reach. Kept in squares of 128 m, so that a turn of the camera never walks through the whole city.
// A pole on a raised bridge is lifted onto it when its square is first in reach. By day the file comes when the first picture has long been there. ?poles=0: without
export async function cityPoles(scene, changed) {
  if (!HOURS || q.get('poles') === '0') return null;
  if (hour.night <= .01) await new Promise((r) => setTimeout(r, 9000));
  const { poles: P, np } = await cityLamps(), C = 128, cells = new Map(); if (!np) return null; let S = null;
  for (let i = 0; i < np; i++) { const k = Math.floor(P[i * 4] / C) * 4096 + Math.floor(P[i * 4 + 2] / C); (cells.get(k) || cells.set(k, []).get(k)).push(i * 4); }
  deckSheet(scene).then((s) => { S = s; if (S) changed(); }).catch(() => {});
  return (x, z, reach, put) => { for (let a = Math.floor((x - reach) / C); a <= Math.floor((x + reach) / C); a++) for (let b = Math.floor((z - reach) / C); b <= Math.floor((z + reach) / C); b++) { const L = cells.get(a * 4096 + b); if (!L) continue;
    if (S && !L.up) { L.up = true; for (const o of L) { const h = S.at(P[o], P[o + 2], 2.5); if (h && h[2] > .4) { const k = h[0] > 0 ? 1 + .3 / h[0] : 0; P[o] += (h[1] - P[o]) * k; P[o + 1] = h[2]; P[o + 2] += (h[3] - P[o + 2]) * k; } } }
    for (const o of L) if ((P[o] - x) ** 2 + (P[o + 2] - z) ** 2 < reach * reach) put(P[o], P[o + 1], P[o + 2], P[o + 3]); } };
}
const ARM_M = 2.08;      // the cobra-head model (data/lamp_models.json): its glass hangs 2.08 m from the pole, 8.75 m up
export async function hourCity({ THREE, scene, camera, renderer, redraw }) {
  if (!HOURS || hour.night <= .01 || q.get('hcity') === '0') return null;
  const porchP = porchLamps(), { n, c, lamps: lamps0, oval: oval0, dense, cars } = await cityLamps();
  const PL = await pathLamps(), more = []; if (PL) for (let i = 0; i < PL.lamps.length; i += 6) if (!PL.lamps[i + 1]) more.push(PL.lamps[i], PL.lamps[i + 2], 3, .5);
  const CL = await campusLamps(); if (CL) for (const L of [CL.lamps, CL.old, CL.twins]) for (let i = 0; i < L.length; i += 6) more.push(L[i], L[i + 2], 3, .5); if (CL?.lights) for (const [x, z, h] of CL.lights) more.push(x, z, h > 8 ? 9 : 3, .5);
  const fields = await litFields(), nHeads = (lamps0.length + more.length) / 4, lamps = new Float32Array(nHeads * 4 + fields.length / 6 * 4), oval = new Float32Array(lamps.length); oval.set(oval0); for (let i = lamps0.length; i < nHeads * 4; i += 4) oval.set([1, 0, 17, 17], i); lamps.set(lamps0);
  for (let i = 0; i < fields.length; i += 6) { const [x, z, w, l, a, s] = fields.slice(i, i + 6), o = nHeads * 4 + i / 6 * 4; lamps.set([x, z, 5, s], o); oval.set([-Math.sin(a), Math.cos(a), w, l], o); } lamps.set(more, lamps0.length); const porch = await porchP; fillGlow(THREE, lamps, oval, porch); const group = new THREE.Group(); group.name = 'hours street lights';
  const U = { on: { value: hour.night }, pool: { value: byHeight(CIRCLES ? [[1, .14], [-3, .62], [-6, .92], [-14, 1.05]] : [[1, .14], [-3, .48], [-6, .66], [-14, 1]], hour.el) * num('hpool', 1) }, px: { value: 600 }, carFrom: { value: new THREE.Vector2(230, 330) } }, far = 9000;
  const COLOR = 'vec3 lampColor(float h) { return h > 2.5 ? vec3(1., .97, .90) : h > 1.5 ? vec3(1., .045, .025) : h < .16 ? vec3(1., .54, .14) : h < .72 ? vec3(1., .74, .46) : vec3(1., .87, .70); }';
  // the pools: they multiply the ground that is already in the picture (up to twice as bright, in its own sRGB steps), so asphalt, grass and paint stay themselves; the even
  // light between the lamps comes from hourGlow. Along a street they are longer than wide, as real street lamps throw their light
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], 3)); g.setIndex([0, 2, 1, 0, 3, 2]);
  g.setAttribute('lamp', new THREE.InstancedBufferAttribute(lamps, 4)); g.setAttribute('oval', new THREE.InstancedBufferAttribute(oval, 4)); g.instanceCount = lamps.length / 4;
  const pool = new THREE.Mesh(g, new THREE.ShaderMaterial({ name: 'hours pools', uniforms: U, transparent: true, depthWrite: false, toneMapped: false, fog: false, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.DstColorFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    vertexShader: `attribute vec4 lamp, oval; varying vec2 vP; varying vec3 vC; varying float vF; uniform float on, pool; ${COLOR}
      void main() { float d = distance(cameraPosition, vec3(lamp.x, 0., lamp.y)); vF = lamp.z == 5. ? 1. : 0.;
        float k = on * (1. - smoothstep(${f(far * .55)}, ${f(far)}, d)) * (lamp.z == 3. ? smoothstep(900., 3200., d) : 1.);
        vP = position.xz; vC = (vF > .5 ? vec3(1., .97, .92) * lamp.w : pow(lampColor(lamp.w), vec3(.36)) * (oval.z == oval.w ? .82 : lamp.z == 1. ? 1.1 : .9)) * k * pool; vec2 q = position.xz * oval.zw, u = oval.xy;
        vec3 p = vec3(lamp.x + u.x * q.x - u.y * q.y, .1, lamp.y + u.y * q.x + u.x * q.y); if (k < .004 || lamp.z == 2.) p = vec3(0., -50., 0.);
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
    fragmentShader: `varying vec2 vP; varying vec3 vC; varying float vF; void main() { float r = dot(vP, vP), a = max(1. - r, 0.); vec2 e = 1. - smoothstep(.84, 1., abs(vP)); gl_FragColor = vec4(min(vC * mix(a * a * (.55 + .45 * exp(-4. * r)), e.x * e.y, vF), 1.), 1.); }` }));
  pool.frustumCulled = false; pool.renderOrder = 1.2; group.add(pool);
  // heads: one point a lamp, as bright as its size on the screen allows
  const points = (data, body) => { const h = new THREE.BufferGeometry(); h.setAttribute('position', new THREE.BufferAttribute(new Float32Array((data.length / 4) * 3), 3)); h.setAttribute('lamp', new THREE.BufferAttribute(data, 4)); h.setDrawRange(0, data === lamps ? nHeads : data.length / 4); h.attributes.position.stays = h.attributes.lamp.stays = true;      // (deckPools writes into both later)
    const p = new THREE.Points(h, new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, toneMapped: false, fog: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, ...body }));
    p.frustumCulled = false; p.renderOrder = 6; group.add(p); return p; };
  const SPOT = 'varying vec3 vC; void main() { vec2 p = gl_PointCoord * 2. - 1.; float r = dot(p, p); if (r > 1.) discard; gl_FragColor = vec4(vC * (1. - r) * (1. - r), 1.); }';
  const heads0 = { name: 'hours lamp heads', fragmentShader: SPOT, vertexShader: `attribute vec4 lamp; varying vec3 vC; uniform float on, px; ${COLOR}
      void main() { vec3 w = vec3(lamp.x, position.y + (lamp.z == 2. ? 19. : lamp.z == 3. ? 7.5 : 8.72), lamp.y); vec4 v = viewMatrix * vec4(w, 1.); float d = max(length(v.xyz), 1.), s = (lamp.w > 2.5 ? 7. : lamp.w > 1.5 ? 2.2 : 1.5) * px / d; v.xyz *= 1. - min(.5, .1 * d) / d;      // half a metre nearer: seen past its own lamp head
        float k = on * (1. - smoothstep(${f(far * .6)}, ${f(far)}, d)) * (lamp.z == 3. ? smoothstep(380., 620., d) : 1.);
        gl_PointSize = clamp(s, 2., lamp.w > 2.5 ? 60. : 9.); vC = lampColor(lamp.w) * k * clamp(s / 2., lamp.w > 1.5 ? .55 : .20, 1.) * .95; gl_Position = k < .004 ? vec4(0., 0., 2., 1.) : projectionMatrix * v; }` }; points(lamps, heads0);
  nightKinds().then((d) => { const L = [...(d?.red || []).map((v) => v), ...[]], S = d?.stadium || [], n = L.length / 3, a = new Float32Array((n + S.length / 3) * 4); if (!a.length) return; const h = points(a, heads0), y = h.geometry.attributes.position; h.name = 'hours high lights'; for (let i = 0; i < a.length / 4; i++) { const R = i < n ? L : S, k = (i < n ? i : i - n) * 3; a.set([R[k], R[k + 2], 0, i < n ? 2 : 3], i * 4); y.setY(i, R[k + 1] - 8.72); } redraw(); });
  points(cars, { name: 'hours far car lights', fragmentShader: SPOT, vertexShader: `attribute vec4 lamp; varying vec3 vC; uniform float on, px; uniform vec2 carFrom;
      void main() { vec3 w = vec3(lamp.x, .9, lamp.y); vec4 v = viewMatrix * vec4(w, 1.); float d = max(length(v.xyz), 1.), s = 1.5 * px / d, a = lamp.z / 255. * 6.2831853;
        vec2 dir = vec2(cos(a), sin(a)); float toward = dot(dir, normalize(cameraPosition.xz - w.xz));
        float k = on * (1. - smoothstep(${f(far * .5)}, ${f(far * .85)}, d)) * smoothstep(carFrom.x, carFrom.y, d);
        gl_PointSize = clamp(s, 1.6, 4.); vC = mix(vec3(.85, .06, .03), vec3(1., .93, .80), smoothstep(-.15, .25, toward)) * k * clamp(s / 2., .2, 1.) * (.45 + .55 * abs(toward)); gl_Position = k < .004 ? vec4(0., 0., 2., 1.) : projectionMatrix * v; }` });
  // the same lamps for the water's mirror only (water.js draws layer 7 there, unexposed): long broken streaks on the lake
  const MU = { on: U.on, px: { value: 300 } }, heads = group.children[1], mir = new THREE.Points(heads.geometry, heads.material.clone());
  mir.material.uniforms = MU; mir.material.depthWrite = true; mir.material.name = 'hours lamp heads, mirrored'; mir.userData.reflect = true; mir.frustumCulled = false; mir.layers.set(7); mir.renderOrder = 6;
  mir.material.vertexShader = mir.material.vertexShader.replace('gl_PointSize = clamp(s, 2.,', 'k *= 1. - smoothstep(700., 2600., d); gl_PointSize = clamp(s, 2.,');      // lamps far behind the banks pile up in one bright patch
  mir.material.fragmentShader = SPOT.replace('vec4(vC', `vec4(vC * ${(num('hmir', 11) / Math.max(1, hour.exposure)).toExponential(5)}`); group.add(mir);
  // right under the lamp the light is strongest: the same picture once more, smaller, by the same program. (31 Dec) Not where many lamps stand close together (dense: South Lamar at the
  // railroad bridge, about 1 lamp in 20, opus-proof/night/dense.py): there the circles alone add up, and with this one the street was burnt white
  if (CIRCLES) { const cg = new THREE.InstancedBufferGeometry(), small = Float32Array.from(oval, (v, i) => (i % 4 > 1 ? v * (dense[i >> 2] ? 0 : .58) : v)); cg.setAttribute('position', g.attributes.position); cg.setIndex(g.index); cg.setAttribute('lamp', g.attributes.lamp); cg.setAttribute('oval', new THREE.InstancedBufferAttribute(small, 4)); cg.instanceCount = nHeads;
    const cm = pool.material.clone(); cm.uniforms = { ...U, pool: { value: byHeight([[1, .08], [-3, .55], [-6, .85], [-14, .8]], hour.el) * num('hcore', 1) } }; const core = pool.userData.core = new THREE.Mesh(cg, cm); core.name = 'hours pool cores'; core.frustumCulled = false; core.renderOrder = 1.21; group.add(core); }
  if (porch) { const m = porch.length / 4, at = new Float32Array(porch.length), ov = new Float32Array(porch.length), R = num('porchm', 6); for (let i = 0; i < porch.length; i += 4) { const [x, z, a, s] = porch.slice(i, i + 4); at.set([x + Math.cos(a) * 1.6, z + Math.sin(a) * 1.6, 0, s < .47 ? .17 : .4], i); ov.set([1, 0, R * (.75 + .5 * s), R * (.75 + .5 * s)], i); }
    const pg = new THREE.InstancedBufferGeometry(); pg.setAttribute('position', g.attributes.position); pg.setIndex(g.index); pg.setAttribute('lamp', new THREE.InstancedBufferAttribute(at, 4)); pg.setAttribute('oval', new THREE.InstancedBufferAttribute(ov, 4)); pg.instanceCount = m;
    const pm = pool.material.clone(); pm.uniforms = { ...U, pool: { value: byHeight([[1, .1], [-3, .6], [-6, .95], [-14, 1]], hour.el) * num('hporch', 2.6) } }; const pp = new THREE.Mesh(pg, pm); pp.name = 'hours porch pools'; pp.frustumCulled = false; pp.renderOrder = 1.22; group.add(pp);
    const bulbs = Float32Array.from(at, (v, i) => (i % 4 === 0 ? porch[i] : i % 4 === 1 ? porch[i] : v)), h = points(bulbs, { ...heads0, uniforms: { ...U, on: { value: hour.night * num('porchbulb', 1.3) } } }); h.name = 'hours porch lamps'; const y = h.geometry.attributes.position; for (let i = 0; i < m; i++) y.setY(i, (porch[i * 4 + 3] < .47 ? -60 : 2.2) - 8.72); }      // (weaker than .47: a lantern of a building model, which has its own bulb)
  // the circles multiply what is there, and two or three of them on bright concrete burnt it to plain white. So last of all a limit: lit ground gets no brighter than the color of its lamp (the darker
  // of the two stays), full at the lamp, none at the rim of its circle; near the camera only. ?hcap=0: without
  const CAP = num('hcap', .86); if (CIRCLES && CAP > 0) for (const geo of [g, group.children.find((o) => o.name === 'hours porch pools')?.geometry]) { if (!geo) continue; const m = pool.material.clone(); m.name = 'hours light limit'; m.uniforms = U; m.blendEquation = THREE.MinEquation; m.blendEquationAlpha = THREE.AddEquation;
    m.vertexShader = `attribute vec4 lamp, oval; varying vec2 vP; varying vec3 vC; uniform float on; ${COLOR}
      void main() { float d = distance(cameraPosition, vec3(lamp.x, 0., lamp.y)), k = on * (1. - smoothstep(900., 2200., d)); vP = position.xz; vC = mix(vec3(1.), ${f(CAP)} * pow(lampColor(lamp.w), vec3(${f(num('hcapc', .3))})), k); vec2 q = position.xz * oval.zw, u = oval.xy;
        vec3 p = vec3(lamp.x + u.x * q.x - u.y * q.y, .1, lamp.y + u.y * q.x + u.x * q.y); if (k < .01 || lamp.z == 2. || lamp.z == 5.) p = vec3(0., -50., 0.);
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`;
    m.fragmentShader = `varying vec2 vP; varying vec3 vC; void main() { float r = dot(vP, vP); gl_FragColor = vec4(mix(vec3(1.), min(vC * (.9 + .2 * exp(-5. * r)), 1.), smoothstep(0., .5, 1. - r)), 1.); }`;
    const lid = new THREE.Mesh(geo, m); lid.name = 'hours light limit'; lid.frustumCulled = false; lid.renderOrder = 1.23; group.add(lid); }
  // where driving cars carry their own lamps (opus/cars.js), these standing lights begin only where those end
  let look = 0; const handOver = () => { if (++look % 60 === 1 && look < 4000 && scene.getObjectByName('Driving lamps')) { U.carFrom.value.set(1350, 1700); look = 4000; } };
  const size = new THREE.Vector2(), prev = scene.onBeforeRender;
  scene.onBeforeRender = function (rr, s, cam, rt) { prev.call(this, rr, s, cam, rt); if (cam.userData.waterMirror && rt) { MU.px.value = rt.height * .5 * cam.projectionMatrix.elements[5]; return; } if (cam !== camera) return; handOver(); rr.getDrawingBufferSize(size); U.px.value = size.y * .5 * camera.projectionMatrix.elements[5]; };
  scene.add(group); redraw(); const back = { group, lamps: n, cars: c, U, decks: null }; if (window.__hours) window.__hours.city = back;
  deckSheet(scene).then((S) => { if (!S) return; back.decks = deckPools({ THREE, S, lamps, pool, group, U, far, COLOR }); if (window.__hours) window.__hours.decks = back.decks; redraw(); }).catch((e) => console.warn('Light on the decks', e.message));
  return back;
}
if (HOURS) window.__hours = { hour, HOUR, byHeight, shopRooms, windows: windowsOn, ownLight, glow: () => glowKV };

// ── water ──────────────────────────────────────────────────────────────
// water.js stays the water; this changes what its shader does with the light. A lake seen from a tower: green shallows along the banks
// and a deep green-blue middle, cat's paws of wind, a far reach that mirrors the sky higher up (a wave facing you does), a broad path of
// broken sun.
export const HOUR_WATER = {
  DEEP: [.034, .072, .066], SHALLOW: [.086, .108, .058], BANK_M: [2, 26],     // the body's colour far from and near the bank (linear, Light B units)
  GAIN: .86, SIGMA: [.055, .125], PATCH_M: 210, LIFT: .95, GLINT: .2, GLINT_MAX: 1, GLINT_WIDE: [.0015, .0009],      // the sun on the water: strength, where it saturates, its smallest width (variance of the slopes): a path, not a sheet
};
export async function hourWater({ THREE, mat, WATER, sunCol, renderer, redraw }) {
  if (!HOURS || q.get('hwater') === '0') return;
  WATER.BODY = [1, 1, 1];      // the light on the water; its colour is in the shader
  const W = HOUR_WATER, U = mat.uniforms;
  U.tShore = { value: null }; U.shoreBox = { value: new THREE.Vector4(0, 0, 1, 1) }; U.hwGlint = { value: new THREE.Vector4(num('glint', W.GLINT), 1 / num('glintmax', W.GLINT_MAX), ...W.GLINT_WIDE) }; U.reflGain.value = num('waterrefl', W.GAIN);
  const at = (a, b) => { if (mat.fragmentShader.split(a).length !== 2) throw Error('water hook: ' + a.slice(0, 40)); mat.fragmentShader = mat.fragmentShader.replace(a, b); };
  at('uniform float mirrorOn, mirrorFar; uniform samplerCube tSky;', `uniform float mirrorOn, mirrorFar; uniform samplerCube tSky; uniform sampler2D tShore; uniform vec4 shoreBox, hwGlint;
        float hwHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float hwNoise(vec2 p) { vec2 i = floor(p), u = fract(p); u = u * u * (3. - 2. * u); return mix(mix(hwHash(i), hwHash(i + vec2(1, 0)), u.x), mix(hwHash(i + vec2(0, 1)), hwHash(i + 1.), u.x), u.y); }`);
  // the ripples' phase wanders, so the wave sheet's repeat never lines up into even stripes across the lake
  at('vec2 s = vec2(0.0); float vr = 0.0, vf = 0.0;', `vec2 s = vec2(0.0); float vr = 0.0, vf = 0.0;
          vec2 hwWarp = .8 * vec2(hwNoise(vWorld.xz / 3.1), hwNoise(vWorld.xz / 2.7 + 9.)) + 1.7 * vec2(hwNoise(vWorld.xz / 12.), hwNoise(vWorld.xz / 14. + 4.));`);
  at('vec2 uv = vec2(dot(p, e), dot(p, d)) - vec2(0.0, time * lSpeed[i]);', 'vec2 uv = vec2(dot(p, e), dot(p, d)) - vec2(0.0, time * lSpeed[i]) + hwWarp;');
  at('s *= slope;', `
          // wind: rough patches and slicks drifting north, long along the wind
          vec2 hwP = vWorld.xz + vec2(.25, 1.) * time * .9; float hwWind = hwNoise(hwP * vec2(1., .55) / ${f(W.PATCH_M)}) * .62 + hwNoise(hwP * vec2(1., .6) / ${f(W.PATCH_M / 3.7)} + 7.) * .38; hwWind = smoothstep(.26, .74, hwWind);
          vec2 hwS = (vWorld.xz - shoreBox.xy) * shoreBox.zw; float hwBank = any(lessThan(hwS, vec2(0.))) || any(greaterThan(hwS, vec2(1.))) ? 3. : texture2D(tShore, hwS).r * 63.75;
          s *= slope * mix(.62, 1.18, hwWind) * mix(.45, 1., smoothstep(0., 14., hwBank));`);
  at('vec3 R = reflect(-V, N);', `vec3 R = reflect(-V, N);
          // the slopes this pixel cannot show, and what is always there: the image a rough far reach mirrors comes from higher up
          float hwSig = sqrt(mix(${f(W.SIGMA[0])}, ${f(W.SIGMA[1])}, hwWind) * mix(${f(W.SIGMA[0])}, ${f(W.SIGMA[1])}, hwWind) + (vr + vf) * .5 * slope * slope);
          vec3 hwR = R; hwR.y = abs(hwR.y) + hwSig * ${f(W.LIFT)} * (1. - .6 * V.y); hwR = normalize(hwR);`);
  at('vec3 refl = skyAt(R);', 'vec3 refl = skyAt(hwR);');
  at('refl = mix(refl, m, mk);', 'refl = mix(refl, m, mk * (1. - .5 * smoothstep(.10, .24, hwSig)));');
  at('float F = f0 + (1.0 - f0) * pow(1.0 - cosT, 5.0);', 'float F = f0 + (1.0 - f0) * pow(1.0 - clamp(V.y, 0., 1.), 5. * exp(-2.69 * hwSig)) / (1. + 22.7 * pow(hwSig, 1.5));   // the mean Fresnel of a rough surface (Bruneton 2010)\n          F = mix(F, f0 + (1.0 - f0) * pow(1.0 - cosT, 5.0), .35 * (1. - smoothstep(150., 900., dist)));');
  at('vec3 col = mix(body, refl * reflGain, F);', `float hwShal = exp(-max(hwBank - ${f(W.BANK_M[0])}, 0.) / ${f(W.BANK_M[1])});
          vec3 hwBody = mix(${v3(W.DEEP)}, ${v3(W.SHALLOW)}, hwShal * (.75 + .35 * hwNoise(vWorld.xz / 31.))) * (.90 + .2 * hwNoise(vWorld.xz / 420. + 3.));
          vec3 col = mix(body * hwBody, refl * reflGain, F) * mix(.70, 1., smoothstep(0., 5., hwBank));`);
  const g0 = mat.fragmentShader.indexOf('float sh = mix(shine.x'), g1 = mat.fragmentShader.indexOf('#if DEBUG == 1'); if (g0 < 0 || g1 < 0) throw Error('water hook: glitter');
  mat.fragmentShader = mat.fragmentShader.slice(0, g0) + `
          // the sun: the share of facets that turn it to the eye (Cox and Munk), never sharper than a soft floor, so it cannot sparkle by pixels
          vec3 hwH = normalize(V + sunDir); vec2 hwD = -hwH.xz / max(hwH.y, .05) + s * .9 * (1. - .85 * smoothstep(120., 700., dist)); float hwV = max(hwSig * hwSig * .18, hwGlint.z) + hwGlint.w;
          float hwG = exp(-dot(hwD, hwD) / (2. * hwV)) / (6.2832 * hwV) / (4. * max(V.y, .12) * pow(max(hwH.y, .2), 4.)) * (f0 + (1. - f0) * pow(1. - clamp(dot(hwH, V), 0., 1.), 5.));
          col += sunCol * glitter * hwGlint.x * hwG / (1. + hwG * hwGlint.y) * smoothstep(-.01, .05, sunDir.y);
          ` + mat.fragmentShader.slice(g1);
  mat.needsUpdate = true;
  try {
    const J = await (await fetch(new URL('./hours-shore.json', import.meta.url))).json(), r = await fetch(new URL('./hours-shore.bin.gz', import.meta.url)); let b = new Uint8Array(await r.arrayBuffer());
    if (b[0] === 31 && b[1] === 139) b = new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
    if (b.length !== J.w * J.h) throw Error('size');
    const t = new THREE.DataTexture(b, J.w, J.h, THREE.RedFormat); t.unpackAlignment = 1; t.minFilter = t.magFilter = THREE.LinearFilter; t.colorSpace = THREE.NoColorSpace; t.needsUpdate = true;
    U.tShore.value = numbers(t); U.shoreBox.value.set(J.x0, J.z0, 1 / (J.w * J.cell), 1 / (J.h * J.cell)); redraw();
  } catch (e) { console.warn('[opus hours] shore', e.message); }
}
// materials drawn into the water's mirror are not exposed: sources given in finished-picture units (v2NightRadiance) need the real exposure there
export const mirrorDefines = (m, renderer) => (HOURS ? { ...m.defines, V2_MIRROR_RADIANCE: (1 / Math.max(1, renderer.toneMappingExposure)).toExponential(6) } : m.defines);
