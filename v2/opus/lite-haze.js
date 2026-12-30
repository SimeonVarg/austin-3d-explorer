// The haze of the phone's city (Claude Opus 5.6). The same haze as hours.js hourHaze, at about a quarter of the price.
// Every pixel of ground, walls and trees worked out the colour of the horizon in its direction, tone mapped and graded it, took its own
// finished colour back to light, mixed the two, and went to the screen's code again: some 60 slow steps (powers, roots), a fifth of the
// weak chip's whole picture. The finished horizon colour hangs only on the compass direction: it is fitted here once, in the screen's
// code, with the same five terms, and the mix is one of squares with a small correction (at most 1 of 255 beside the mix of light).
// ?hazeonce=0 = the old way.
import { HOUR } from './hours.js';
const LOBE = [2.5, 10];   // (the second = the first to the power of four)
const W = [.2126, .7152, .0722], dot = (v) => v[0] * W[0] + v[1] * W[1] + v[2] * W[2], cl = (x) => Math.min(1, Math.max(0, x)), ss = (a, b, x) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const knee = new URLSearchParams(location.search).get('knee') !== '0';
// grade.js opusGrade (land = 1) and main.js liteTone for one colour, in numbers
function grade(c, U) {
  { const l = c.map((v) => v * v), L = dot(l), k = U.gLift / (1 + (U.gLift - 1) * L); c = l.map((v) => Math.sqrt(Math.max(v * k, 0))); }
  const y = dot(c), P = U.gPivot, C = U.gContrast, s = y < P ? y - (C + (-.45 - C) * U.gOpen) * y * (P - y) / P : y + C * (y - P) * (1 - y) / (1 - P) * .8;
  c = c.map((v) => v * s / Math.max(y, 1e-4)); const chroma = Math.max(...c) - Math.min(...c), sat = U.gSat + U.gVib * (1 - ss(.04, .34, chroma)) * ss(.02, .06, chroma); c = c.map((v) => s + (v - s) * sat);
  const b = ss(.05, .32, c[2] - c[0]) * ss(-.02, .10, c[2] - c[1]) * U.gBlue, a = ss(.42, .82, s) * U.gWarm, d = (1 - ss(.10, .42, s)) * U.gCool; c = [c[0] - .055 * b + a - .7 * d, c[1] + .022 * b + .35 * a + .05 * d, c[2] + .004 * b - 1.1 * a + d];
  const top = Math.max(...c); if (top > 1) { const l = Math.min(1, dot(c)), k = cl((1 - l) / Math.max(top - l, 1e-4)); c = c.map((v) => l + (v - l) * k); }
  if (knee) { const y1 = dot(c), t = cl((y1 - .76) / .24), k = 1 - U.gBlue * .2 * t * Math.sqrt(t) * (1 - t) / Math.max(y1, 1e-4); c = c.map((v) => v * k); }
  return c.map(cl);
}
function tone(c, o) {
  c = c.map((v) => v * o.exposure); if (o.sat !== 1) { const l = dot(c); c = c.map((v) => Math.max(0, l + (v - l) * o.sat)); }
  const y = dot(c), g = .84 + (1.026 - .84) * ss(.018, .31, y), h = 1 - ss(.005, .07, y); c = c.map((v, i) => (y + (v - y) * .944) * g + [.0021, .0027, .0032][i] * h);
  const S = o.shoulder, peak = Math.max(...c); if (peak >= S) { const d = 1 - S, n = 1 - d * d / (peak + d - S), m = 1 - 1 / (.15 * (peak - n) + 1); c = c.map((v) => v * n / peak).map((v) => v + (n - v) * m); }
  return grade(c.map((v) => Math.max(v, 0) ** .4545), o.grade).map((v) => { v = v ** 2.2; return v <= .0031308 ? 12.92 * v : 1.055 * v ** .41666 - .055; });
}
function solve(A, b) { const n = b.length, M = A.map((r, i) => [...r, b[i]]);
  for (let i = 0; i < n; i++) { let p = i; for (let j = i + 1; j < n; j++) if (Math.abs(M[j][i]) > Math.abs(M[p][i])) p = j; [M[i], M[p]] = [M[p], M[i]]; for (let j = 0; j < n; j++) if (j !== i) { const k = M[j][i] / M[i][i]; for (let c = i; c <= n; c++) M[j][c] -= k * M[i][c]; } }
  return M.map((r, i) => r[n] / r[i]); }

export function liteHaze(THREE, hour, horizonAt, o) {
  if (!hour.H || !hour.beta) return;
  const H = hour.H, S = THREE.ShaderChunk, N = 180, AA = Array.from({ length: 5 }, () => [0, 0, 0, 0, 0]), Ab = [0, 1, 2].map(() => [0, 0, 0, 0, 0]), rows = [];
  for (let i = 0; i < N; i++) { const a = i / N * 2 * Math.PI, x = Math.cos(a), z = Math.sin(a), g = x * H.sun[0] + z * H.sun[1] - 1, c = tone(horizonAt(H, [x, 0, z]), o), B = [1, x, z, Math.exp(LOBE[0] * g), Math.exp(LOBE[1] * g)]; rows.push([B, c]);
    for (let t = 0; t < 5; t++) { for (let u = 0; u < 5; u++) AA[t][u] += B[t] * B[u] + (t === u && t ? 1e-7 : 0); for (let k = 0; k < 3; k++) Ab[k][t] += c[k] * B[t]; } }
  const X = Ab.map((b) => solve(AA, b)); let worst = 0; for (const [B, c] of rows) for (let k = 0; k < 3; k++) worst = Math.max(worst, Math.abs(B.reduce((s, b, t) => s + b * X[k][t], 0) - c[k]) * 255);
  window.__liteHaze = { worst, X, first: rows[0][1], sun: H.sun, rows: rows.map((r) => r[1]) };
  if (!(worst < 3)) return;   // (a sky that five terms cannot hold: the old way stays)
  const f = (v) => (+v).toFixed(6), v3 = (t) => `vec3(${X.map((x) => f(x[t])).join(', ')})`, { HEIGHT_M: HEIGHT, FROM_M: FROM, EDGE_M: EDGE } = HOUR.HAZE;
  // for a point `w` metres from the eye (world directions): hazeC = the finished haze colour, hazeKeep = the share of its own colour that a thing keeps
  S.lite_haze = `float hazeLen = length(hazeW); vec2 hazeD = hazeW.xz * inversesqrt(max(dot(hazeW.xz, hazeW.xz), 1e-4));
  float hazeE = exp(${f(LOBE[0])} * (dot(hazeD, vec2(${H.sun.map(f).join(', ')})) - 1.)), hazeE4 = hazeE * hazeE; hazeE4 *= hazeE4;
  vec3 hazeC = clamp(${v3(0)} + ${v3(1)} * hazeD.x + ${v3(2)} * hazeD.y + ${v3(3)} * hazeE + ${v3(4)} * hazeE4, 0., 1.);
  float hazeT = clamp(hazeW.y / ${f(HEIGHT)}, -4., 4.), hazeAir = exp(-max(cameraPosition.y, 0.) / ${f(HEIGHT)}) * (abs(hazeT) < .001 ? 1. : (1. - exp(-hazeT)) / hazeT);   // the air thins with height
  vec3 hazeKeep = exp(-max(0., hazeLen - ${f(FROM)}) * hazeAir * vec3(${hour.beta.map((b) => f(b * 1000)).join(', ')}) * .001);
  hazeKeep *= 1. - smoothstep(${f(EDGE[0])}, ${f(EDGE[1])}, hazeLen);`;   // (horizon.js looks for this line: the far land ends later)
  S.lite_haze_mix = `{ vec3 hazeOwn = clamp(gl_FragColor.rgb, 0., 1.), hazeB = hazeOwn - hazeC; gl_FragColor.rgb = sqrt(mix(hazeC * hazeC, hazeOwn * hazeOwn, hazeKeep)) + (.0126 + .3267 * hazeKeep) * hazeKeep * (1. - hazeKeep) * hazeB * hazeB; }`;
  const old = S.fog_fragment;
  S.fog_pars_vertex += '\n#ifdef USE_FOG\n varying vec3 vHazeW;\n#endif\n'; S.fog_vertex += '\n#ifdef USE_FOG\n vHazeW = (vec4(mvPosition.xyz, 0.) * viewMatrix).xyz;\n#endif\n'; S.fog_pars_fragment += '\n#ifdef USE_FOG\n varying vec3 vHazeW;\n#endif\n';
  // (into a mirror's picture, without tone mapping, the light itself is mixed: hours.js's own text)
  S.fog_fragment = `\n#if defined( USE_FOG ) && defined( TONE_MAPPING )\n  vec3 hazeW = vHazeW;\n  ${S.lite_haze}\n  ${S.lite_haze_mix}\n#else\n${old}\n#endif\n`;
}
