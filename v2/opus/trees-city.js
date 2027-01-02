import { bring } from './again.js';
import { numbers } from './letgo.js';
// The city's trees, all of them (Claude Opus 5.6). Only with ?opus=1. Hooks: trees.js (the list) and trees-real.js (the drawing).
//
// WHERE: opus/trees-city.bin = trees learned from the aerial photo and the City's canopy survey, planted only where the canopy is and
//        no trunk on a road, roof, court, pool or in water (made by lanes/trees/work/plant.py). The old lists stay, minus opus/drop.json.
// FORMS: a tree is one crown or a small group of crowns from the same tree library ("lobes"): spreading live oaks, twin oaks, mottes,
//        groves. Near and mid copies draw every lobe; the far copy is a picture of the whole form.
// FAR:   the pictures are taken on the graphics card when the page loads (12 directions round, 4 heights), from the near crowns
//        themselves: normal, light and cover, premultiplied, so the rim has no black line and the sun finds every bough.
//        One texture holds all trees (8 bytes each); a tree is 6 vertices made in the shader. Trees lie in 1 km squares, large ones
//        first, so a far square draws only the trees that are still bigger than a pixel.
// SHADE: a tree's shadow is its own picture seen from the sun: leafy, with light coming through.
const { OPUS, LEAF, leafColor, leafShader, crownLift, lowLeaf } = await bring(() => import('./leaf.js'), './opus/leaf.js');

import { TREES as LT, CITY_TREES, SKY } from './lite-trees.js';
const LIGHT = CITY_TREES ? +(LT.get('treelight') ?? 5) : 0;
const q = new URLSearchParams(location.search), num = (k, d) => (q.has(k) ? +q.get(k) : d), pair = (k, d) => (q.has(k) ? q.get(k).split(',').map(Number) : d);
const X0 = -12000, Z0 = -14000, STEP = .25, SQ = 1024, GRID = 64;
const D1 = pair('cnear', [52, 8]), D2 = pair('cfar', [150, 20]), PX = pair('cpix', LIGHT ? [1.7, 3] : [.42, .95]), WIDEMAX = num('cwide', 4);   // (the phone: a crown under 1.7 dots of its fine screen is left to the ground's picture)
// how far a tree of crown radius r keeps its near / mid copy, as a share of D1 / D2 (a shrub changes early, a grove late)
// a flat picture was 20 to 30 % brighter than the model that takes its place, so a tree got dark when one came near: FG = its share of light where they change, the distance up to which that holds, where its own light is back, and that light
const FG = q.has('cfargain') ? q.get('cfargain').split(',').map(Number) : [.68, 170, 1100, .96];
const kNear = (r) => Math.min(1, Math.max(.3, .22 + .17 * r)), kFar = (r) => Math.min(1.4, Math.max(.34, .30 + .14 * r));
const HASH = (a) => { let h = Math.imul(a | 0, 0x9E3779B1); h ^= h >>> 15; h = Math.imul(h, 0x85EBCA6B); h ^= h >>> 13; return (h >>> 0) / 4294967296; };
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// ── forms: lobes [species, variant, x, z, height, width, turn, light] in units of the form's height ──
const L1 = (sp, v, w = 1) => [[sp, v, 0, 0, 1, w, 0, 1]];
export const FORMS = [
  /*0*/ { name: 'oak', lobes: L1('live_oak', 0) },
  /*1*/ { name: 'oak b', lobes: L1('live_oak', 1, 1.08) },
  /*2*/ { name: 'oak wide', lobes: [['live_oak', 2, -.10, .02, 1, 1.05, 0, 1], ['live_oak', 0, .36, -.16, .84, 1.05, 2.1, .94]] },
  /*3*/ { name: 'oak twin', lobes: [['live_oak', 0, -.34, .06, 1, 1, .4, 1.04], ['live_oak', 1, .36, .12, .88, 1.08, 3.5, .93], ['live_oak', 2, .02, -.36, .8, .95, 1.2, 1]] },
  /*4*/ { name: 'oak motte', lobes: [['live_oak', 0, -.52, .10, .92, 1, .4, 1.05], ['live_oak', 1, .46, .30, 1, 1, 3.5, .95], ['live_oak', 2, .12, -.52, .86, 1, 1.2, .98], ['cedar_elm', 1, -.10, .62, .97, 1.15, 5, 1.08], ['live_oak', 0, .72, -.34, .72, 1, 2.4, .9]] },
  /*5*/ { name: 'elm', lobes: L1('cedar_elm', 0, 1.1) },
  /*6*/ { name: 'elm b', lobes: L1('cedar_elm', 1, 1.05) },
  /*7*/ { name: 'pecan', lobes: L1('pecan', 0, 1.08) },
  /*8*/ { name: 'pecan b', lobes: [['pecan', 1, -.10, 0, 1, 1.05, 0, 1], ['pecan', 2, .27, .12, .8, 1.1, 2, .95]] },
  /*9*/ { name: 'grove', lobes: [['pecan', 0, -.42, .06, 1, 1.05, .4, 1.04], ['cedar_elm', 1, .34, .30, .9, 1.15, 3.5, .93], ['pecan', 2, .14, -.42, .94, 1.05, 1.2, 1], ['live_oak', 0, -.18, .56, .68, .95, 5, .9], ['cedar_elm', 2, .66, -.20, .8, 1.15, 2.4, 1.06]] },
  /*10*/ { name: 'crape', lobes: L1('crape_myrtle', 0) },
  /*11*/ { name: 'crape b', lobes: L1('crape_myrtle', 1) },
  /*12*/ { name: 'juniper', lobes: L1('ashe_juniper', 0) },
  /*13*/ { name: 'juniper b', lobes: [['ashe_juniper', 1, -.12, 0, 1, 1, 0, 1], ['ashe_juniper', 0, .32, .14, .78, 1, 2, .93]] },
  /*14*/ { name: 'cedar brake', lobes: [['ashe_juniper', 0, -.52, .10, .94, 1.15, .4, 1.04], ['ashe_juniper', 1, .44, .32, 1, 1.1, 3.5, .95], ['live_oak', 1, .10, -.50, .92, .9, 1.2, 1], ['ashe_juniper', 0, -.12, .66, .8, 1.2, 5, 1.06], ['ashe_juniper', 1, .76, -.30, .82, 1.1, 2.4, .9]] },
  /*15*/ { name: 'mixed wood', lobes: [['live_oak', 0, -.46, .08, .9, .92, .4, 1.03], ['cedar_elm', 0, .38, .32, 1, 1.2, 3.5, .97], ['live_oak', 1, .16, -.48, .84, .95, 1.2, .95], ['ashe_juniper', 0, -.14, .62, .7, 1.1, 5, .95], ['pecan', 1, .68, -.22, .95, 1, 2.4, 1.05]] },
  /*16*/ { name: 'cypress', lobes: L1('bald_cypress', 0, 1.15) },
  /*17*/ { name: 'shrub', shrub: true, lobes: [['live_oak', 2, 0, 0, 1.52, .64, 0, 1.1, -.57]] },   // (-.30 put 4.4 % of its leaves below the ground, which writes no depth: the contact shadow drew them as a dark ghost in front of the bush)
];
const HEDGE = 17;
// A grove has up to five trunks and only its middle was kept off the roads, so its side trunks stood on carriageways; and cedars stood along the streets of the middle
// of the city. opus/trees-fix.bin (lanes/trees/work/roadtrunks/onepass.py) holds another turn, form or place for those trees. ?treefix=0: without it.
// 'FIXT', n, then two numbers a tree: x | form << 17 | turn << 22 | shift x << 26, z | shift z << 17 | height << 23 (steps of .25 m)
const FIX = q.get('treefix') !== '0', LOW = q.get('cedarlift') !== '1';      // LOW: planted cedars keep their low branches like those of the old lists (?cedarlift=1: bare stubs under the crown, as before)
// A tree over a cut in the ground (Waller Creek; ?pits=0: none) stands on the bed: opus/trees-deep.bin (lanes/creek/make.py) = depth in dm on a grid. A record has 3 bits for it, steps of 1.5 m:
// a trunk goes a little into the bed, never over it (a grove looks under all its trunks); a bush takes the nearest step.
export function mender(fix, A, B, LIFT, liftOf, pit) {
  const mend0 = mendFix(fix, A, B, LIFT, liftOf);
  // the last word on its kind: a cedar or a cypress with a crown as wide as a road is an oak or a pecan (whatever list it came from)
  const mend = (k) => { mend0(k); const f = A[k] >>> 24 & 31, r = (A[k] >>> 17 & 127) * .2; if (f < 12 || f > 16 || f === 15 || r <= (f === 16 ? 5.5 : f === 14 ? 5.4 : 4.6)) return;
    const g = f === 16 ? 7 : HASH(k * 23 + 9) < .5 ? 0 : 1; A[k] = (A[k] & 0xe0ffffff | g << 24) >>> 0; LIFT[k] = liftOf(g, (B[k] >>> 17 & 127) * STEP) * 255; };
  if (!pit) return mend; const { x0, z0, q: c, w, h, d } = pit;
  const at = (x, z) => { const i = Math.floor((x - x0) / c), j = Math.floor((z - z0) / c); return i < 0 || j < 0 || i >= w || j >= h ? 0 : d[j * w + i]; };
  return (k) => { mend(k); const x = X0 + (A[k] & 131071) * STEP, z = Z0 + (B[k] & 131071) * STEP; if (x < x0 - 9 || z < z0 - 9 || x > x0 + w * c + 9 || z > z0 + h * c + 9) return;
    const f = A[k] >>> 24 & 31, r = (A[k] >>> 17 & 127) * .12, m = f < HEDGE && FORMS[f].lobes.length > 2 ? Math.max(at(x, z), at(x - r, z), at(x + r, z), at(x, z - r), at(x, z + r)) : at(x, z);
    if (pit.flat) { if (f === HEDGE && m > 6) { A[k] = (A[k] & 131071 | 2 << 17 | f << 24 | 7 << 29) >>> 0; B[k] = (B[k] & 131071 | 3 << 17) >>> 0; } return; }   // (31 Dec, the phone: flat water without a bed. Trees stay on the ground, a bush of the steep bank would swim on the water: away)
    const s = Math.min(6, f === HEDGE ? Math.round(m / 15) : Math.ceil((m - 1.5) / 15)); if (s > A[k] >>> 29) A[k] = (A[k] & 0x1fffffff | s << 29) >>> 0; };
}
function mendFix(fix, A, B, LIFT, liftOf) {
  if (!fix?.length) return () => {}; const M = new Map(), some = new Uint8Array(1 << 20), hash = (x, z) => (Math.imul(x, 40503) ^ z) & 1048575;
  for (let i = 0; i < fix.length; i += 2) { const x = fix[i] & 131071, z = fix[i + 1] & 131071; some[hash(x, z)] = 1; M.set(x * 131072 + z, i); }
  return (k) => {
    const x = A[k] & 131071, z = B[k] & 131071; if (!some[hash(x, z)]) return; const i = M.get(x * 131072 + z); if (i === undefined) return;
    const a = fix[i], b = fix[i + 1], f = a >>> 17 & 31, h = b >>> 23 & 127, was = A[k] >>> 24 & 31;
    if (!h) { A[k] = (x | 2 << 17 | f << 24 | 7 << 29) >>> 0; B[k] = (z | 3 << 17) >>> 0; return; }      // no place beside the road: half a metre high and ten metres under it
    A[k] = (x + (a >> 26) | A[k] & 0xe0fe0000 | f << 24) >>> 0; B[k] = (z + (b << 9 >> 26) | h << 17 | (a >>> 22 & 15) << 24 | B[k] & 0xf0000000) >>> 0;
    if (was >= 12 && was <= 14 && f < 12) LIFT[k] = liftOf(f, h * STEP) * 255;
  };
}

// ── the list ──
async function bin(url) {
  const r = await (globalThis.__soon || fetch)(url); if (!r.ok) throw Error('trees-city ' + r.status);
  let b = new Uint8Array(await r.arrayBuffer());
  if (b[0] === 31 && b[1] === 139) b = new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  return b;
}
let fileP = null;
const deep = () => (q.get('pits') === '0' ? null : bin(new URL('./trees-deep.bin', import.meta.url)).then((b) => { const v = new Int16Array(b.slice(0, 10).buffer); return { x0: v[0], z0: v[1], q: v[2], w: v[3], h: v[4], d: b.slice(10), flat: q.get('lite') === '1' }; }).catch(() => null));
// the packed file: 'TREE', squares, then per square ix iz count, then five byte planes: x lo, z lo, x/z hi, radius code, form
const fixes = () => (FIX ? bin(new URL('./trees-fix.bin', import.meta.url)).then((b) => new Int32Array(b.slice(8).buffer)).catch(() => null) : null);
// planted trees with more than a quarter of the crown over a carriageway, one bit a tree (tools: next/trees/tools/over.py): their lowest leaves hang 4.4 m up, or at half the height of a small tree. ?overroad=0: as before
const overs = () => (q.get('overroad') === '0' ? null : bin(new URL('./trees-over.bin', import.meta.url)).catch(() => null));
// a cedar stays small (up to about 9 m wide) and never hangs over a road: a larger dark crown is an oak
const kindOf = (file, i, nF) => { const f = Math.min(nF - 1, file.F[i]); return f === 16 && file.R[i] > 5.5 ? 7 : f >= 12 && f <= 14 && ((f < 14 && file.R[i] > 4.6) || (file.over && file.over[i >> 3] >> (i & 7) & 1)) ? (HASH(i * 23 + 9) < .5 ? 0 : 1) : f; };
const lowest = (f) => Math.min(...FORMS[f].lobes.map((l) => l[4])), roadLift = (file, i, f, h) => (file.over && file.over[i >> 3] >> (i & 7) & 1 ? (Math.min(.5, 4.4 / (h * lowest(f))) - lowLeaf(FORMS[f].lobes[0][0])) / (1 - lowLeaf(FORMS[f].lobes[0][0])) : 0);   // (a grove: its lowest crown)
export const cityFile = () => fileP || (fileP = Promise.all([bin(new URL('./trees-city.bin', import.meta.url)), fixes(), deep(), overs()]).then(([b, fix, pit, over]) => {
  const dv = new DataView(b.buffer, b.byteOffset), nSq = dv.getUint32(4, true), n = dv.getUint32(8, true); let o = 12; const sq = [];
  for (let i = 0; i < nSq; i++, o += 8) sq.push([dv.getInt16(o, true), dv.getInt16(o + 2, true), dv.getUint32(o + 4, true)]);
  const pl = [0, 1, 2, 3, 4].map((k) => b.subarray(o + k * n, o + (k + 1) * n)), X = new Float32Array(n), Z = new Float32Array(n), R = new Float32Array(n), F = new Uint8Array(n);
  let i = 0;
  for (const [ix, iz, c] of sq) for (let e = i + c; i < e; i++) {
    X[i] = ix * SQ + (pl[0][i] | (pl[2][i] & 15) << 8) * STEP; Z[i] = iz * SQ + (pl[1][i] | (pl[2][i] >> 4) << 8) * STEP; R[i] = pl[3][i] * .1; F[i] = pl[4][i];
  }
  return { n, X, Z, R, F, fix, pit, over: over?.length === n + 7 >> 3 ? over : null };
}).catch((e) => { console.warn('[trees-city]', e.message); return { n: 0, X: [], Z: [], R: [], F: [] }; }));
// the old lists' crowns get the size the City's canopy survey gives them (opus/trees-grow.bin: one byte a tree in the order of the lists, radius in 0.1 m, 0 = as it was)
export async function growOld(files) {
  const b = await bin(new URL('./trees-grow.bin', import.meta.url)).catch(() => null); if (!b) return; let o = 0;
  let n = 0; for (const f of files) if (f) n += f.trees.length / 6; if (n !== b.length) { console.warn('[trees-city] trees-grow.bin does not fit the lists', n, b.length); return; }
  for (const f of files) if (f) for (let i = 2; i < f.trees.length; i += 6, o++) if (b[o]) { const t = f.trees, r = b[o] * .1; t[i + 1] = Math.max(t[i + 1], Math.min(t[i + 1] * 1.35, r * 1.05 + 2)); t[i] = r; }
}
// a height for a crown of radius r (the aerial shows the crown, not the height)
export function heightOf(f, r, u) {
  if (f === HEDGE) return Math.min(2.4, r * (1.05 + .5 * u) + .25);
  const k = f <= 1 ? 1.28 : f <= 3 ? 1.12 : f === 4 ? .98 : f <= 6 ? 1.75 : f <= 8 ? 1.72 : f === 9 ? 1.16 : f <= 11 ? 1.55 : f === 12 ? 1.7 : f === 13 ? 1.35 : f === 14 ? .72 : f === 15 ? 1.0 : 2.9;
  return Math.max(2.2, Math.min(24, (r * k + 1.4) * (.88 + .26 * u)));
}
// the old lists give a group; its form follows from the crown's spread
function formOf(group, r, h, u) {
  const w = r / h;
  if (group === 'oak') return w > .68 ? (u < .5 ? 2 : 3) : (u < .5 ? 0 : 1);
  if (group === 'small' || group === 'palm') return u < .5 ? 10 : 11;
  if (group === 'conifer') return r > 4.6 && !(h >= 11 && u < .3 && w < .36) ? (u < .65 ? 0 : 1) : h >= 11 && u < .3 ? 16 : w > .5 ? 13 : 12;
  return w > .62 ? (u < .5 ? 2 : 8) : h >= 12 ? (u < .3 ? 7 : u < .6 ? 8 : u < .8 ? 5 : 6) : (u < .5 ? 5 : u < .9 ? 6 : 7);
}

const GLSL_TREE = (n) => `
  uniform highp usampler2D uTrees; uniform vec4 uForm[${n}]; uniform vec3 uFormTint[${n}];
  struct Tree { vec3 at; float r, h, yaw, shade, kx; int form; };
  Tree treeOf(int id) {
    uvec2 t = texelFetch(uTrees, ivec2(id & 2047, id >> 11), 0).rg; Tree o;
    o.at = vec3(${X0.toFixed(1)} + float(t.x & 131071u) * ${STEP}, -1.5 * float(t.x >> 29), ${Z0.toFixed(1)} + float(t.y & 131071u) * ${STEP});
    o.r = float((t.x >> 17) & 127u) * .2; o.h = float((t.y >> 17) & 127u) * .25; o.form = int((t.x >> 24) & 31u);
    o.yaw = float((t.y >> 24) & 15u) * .39269908; o.shade = float(t.y >> 28) / 15.0;
    o.kx = clamp(o.r / (o.h * uForm[o.form].z), .6, 1.6); return o;
  }
  vec2 cornerOf(int c) { return c == 0 || c == 3 ? vec2(-1., -1.) : c == 1 ? vec2(1., -1.) : c == 5 ? vec2(-1., 1.) : vec2(1., 1.); }
  // the picture's place for a tree seen from direction d (towards the eye): azimuth in cells, height in cells
  vec2 viewOf(vec3 d, Tree t) {
    float a = (atan(d.x, d.z) - t.yaw) / 6.28318531 * AZN; vec3 f = normalize(vec3(d.x / t.kx, d.y, d.z / t.kx)); float e = degrees(asin(clamp(f.y, -1., 1.)));
    return vec2(a - AZN * floor(a / AZN), clamp((e - EL0) / ELD, 0., 3.));
  }
  // right, up of the card and its half sizes
  void cardOf(vec3 d, Tree t, out vec3 r, out vec3 u, out vec2 s) {
    vec2 g = vec2(d.z, -d.x); float l = length(g); r = l > 1e-3 ? vec3(g.x / l, 0., g.y / l) : vec3(1., 0., 0.); u = cross(d, r);
    float k = t.h * uForm[t.form].x; s = k * vec2(t.kx, sqrt(u.y * u.y + (1. - u.y * u.y) * t.kx * t.kx));
  }`;
const { turn: rest } = await bring(() => import('./trees-turn.js'), './opus/trees-turn.js');
const AZN = 12, ELS = [6, 32, 58, 84], CELL = 128, COLS = 2;
const DEF = `#define GRAIN ${num('cgrain', 1).toFixed(3)}\n#define BOUGH ${num('cbough', .8).toFixed(3)}\n#define SHARP ${num('csharp', .6).toFixed(3)}\n#define AZN ${AZN}.0\n#define EL0 ${ELS[0]}.0\n#define ELD 26.0\n`;

// (?bake=1: the packing of cityTrees below, in one go, for opus/bake-worker.js. lists: x z r h v y and the lift from the road, seven numbers a tree)
export function packCity({ lists, groups, file, nF }) {
  let N = file.n; for (const l of lists) N += l.length / 7;
  const A = new Uint32Array(N), B = new Uint32Array(N), LIFT = new Uint8Array(N); let k = 0;
  const liftOf = (f, h) => (f === HEDGE || (f >= 12 && f <= 14) ? 0 : crownLift(h, FORMS[f].lobes[0][0])), mend = mender(file.fix, A, B, LIFT, liftOf, file.pit);
  const put = (x, z, r, h, f, v, y, lift) => {
    const xq = Math.min(131071, Math.max(0, Math.round((x - X0) / STEP))), zq = Math.min(131071, Math.max(0, Math.round((z - Z0) / STEP)));
    const rq = Math.min(127, Math.max(2, Math.round(r / .2))), hq = Math.min(127, Math.max(3, Math.round(h / .25)));
    A[k] = (xq | rq << 17 | f << 24 | Math.min(7, Math.max(0, Math.round(-y / 1.5))) << 29) >>> 0;
    B[k] = (zq | hq << 17 | Math.floor(HASH(xq * 13 + zq * 29 + 11) * 16) << 24 | Math.round(v * 15) << 28) >>> 0; LIFT[k] = lift * 255; mend(k++);
  };
  lists.forEach((l, gi) => { for (let i = 0; i < l.length; i += 7) { const x = l[i], z = l[i + 1], r = l[i + 2], h = l[i + 3], u = HASH(Math.round(x * 10) * 7919 + Math.round(z * 10)), f = formOf(groups[gi], r, h, u); put(x, z, r, h, f, l[i + 4], l[i + 5], l[i + 6] || liftOf(f, h)); } });
  const old = k;
  for (let i = 0; i < file.n; i++) { const u = HASH(i * 7919 + 13), f = kindOf(file, i, nF); const h = heightOf(f, file.R[i], u); put(file.X[i], file.Z[i], file.R[i], h, f, HASH(i * 31 + 5), 0, f === HEDGE || (LOW && f >= 12 && f <= 14) ? 0 : Math.max(liftOf(f, h), .12 * HASH(i * 17 + 3), roadLift(file, i, f, h))); }
  const SW = Math.ceil(33000 / SQ), nS = SW * SW, sqOf = (i) => Math.floor((B[i] & 131071) * STEP / SQ) * SW + Math.floor((A[i] & 131071) * STEP / SQ);
  const start = new Uint32Array(nS * 128 + 1); for (let i = 0; i < N; i++) start[sqOf(i) * 128 + 127 - (A[i] >>> 17 & 127) + 1]++;
  for (let c = 0; c < nS * 128; c++) start[c + 1] += start[c];
  const TW = 2048, TH = Math.ceil(N / TW), data = new Uint32Array(TW * TH * 2), lift = new Uint8Array(N), at = start.slice();
  for (let i = 0; i < N; i++) { const j = at[sqOf(i) * 128 + 127 - (A[i] >>> 17 & 127)]++; data[j * 2] = A[i]; data[j * 2 + 1] = B[i]; lift[j] = LIFT[i]; }
  for (let i = 0; i < N; i++) { A[i] = data[i * 2]; B[i] = data[i * 2 + 1]; }
  return { N, old, A, B, data, lift, start };
}
const bake = () => (globalThis.__bake?.on ? globalThis.__bake : null);   // (opus/bake.js)
export async function packAway({ rows, groups, roadside, file, nF }) {
  if (!bake()) return null; const lists = [];
  for (const list of rows) { const w = rest(); if (w) await w; const l = new Float64Array(list.length * 7); let o = 0; for (const t of list) { l[o] = t[0]; l[o + 1] = t[1]; l[o + 2] = t[2]; l[o + 3] = t[3]; l[o + 4] = t[4]; l[o + 5] = t[5] ?? 0; l[o + 6] = roadside.get(Math.round(t[0] * 2) * 180000 + Math.round(t[1] * 2)) || 0; o += 7; } lists.push(l); }
  return bake().away('trees', { lists, groups, file, nF });
}

export async function cityTrees({ THREE, scene, group, root, redraw, rows, groups, roadside, manifest, speciesNames, buckets, leafTexes, leafTint, renderer, phone, msaa, look }) {
  const file = await cityFile(), nF = FORMS.length, spI = Object.fromEntries(speciesNames.map((s, i) => [s, i]));
  // ── pack every tree into 8 bytes, squares in a row, large crowns first ──
  const ready = await packAway({ rows, groups, roadside, file, nF });   // (?bake=1: made in a worker; null = here)
  if (ready) fileP = null;   // (28 Dec: nobody reads the file again, its places are packed in `ready`: 18 MB. Whoever should ask after all gets it from the store of the browser)
  let N = file.n; for (const r of rows) N += r.length;
  const A = ready ? ready.A : new Uint32Array(N), B = ready ? ready.B : new Uint32Array(N), LIFT = new Uint8Array(ready ? 0 : N); let k = 0;
  const liftOf = (f, h) => (f === HEDGE || (f >= 12 && f <= 14) ? 0 : crownLift(h, FORMS[f].lobes[0][0])), mend = mender(ready ? null : file.fix, A, B, LIFT, liftOf, ready ? null : file.pit);   // leaves start about 3 m up; junipers and hedges keep their low branches
  const put = (x, z, r, h, f, v, y, lift) => {
    const xq = Math.min(131071, Math.max(0, Math.round((x - X0) / STEP))), zq = Math.min(131071, Math.max(0, Math.round((z - Z0) / STEP)));
    const rq = Math.min(127, Math.max(2, Math.round(r / .2))), hq = Math.min(127, Math.max(3, Math.round(h / .25)));
    A[k] = (xq | rq << 17 | f << 24 | Math.min(7, Math.max(0, Math.round(-y / 1.5))) << 29) >>> 0;
    B[k] = (zq | hq << 17 | Math.floor(HASH(xq * 13 + zq * 29 + 11) * 16) << 24 | Math.round(v * 15) << 28) >>> 0; LIFT[k] = lift * 255; mend(k++);
  };
  const step = async () => { const w = rest(); if (w) await w; };
  if (!ready) for (const [gi, list] of rows.entries()) { for (const [x, z, r, h, v, y = 0] of list) {
    if (!(k & 2047)) await step();
    const u = HASH(Math.round(x * 10) * 7919 + Math.round(z * 10));
    const f = formOf(groups[gi], r, h, u); put(x, z, r, h, f, v, y, roadside.get(Math.round(x * 2) * 180000 + Math.round(z * 2)) || liftOf(f, h));
  } }
  const old = ready ? ready.old : k;
  if (!ready) for (let i = 0; i < file.n; i++) { if (!(i & 2047)) await step(); const u = HASH(i * 7919 + 13), f = kindOf(file, i, nF); const h = heightOf(f, file.R[i], u); put(file.X[i], file.Z[i], file.R[i], h, f, HASH(i * 31 + 5), 0, f === HEDGE || (LOW && f >= 12 && f <= 14) ? 0 : Math.max(liftOf(f, h), .12 * HASH(i * 17 + 3), roadLift(file, i, f, h))); }
  const xOf = (i) => X0 + (A[i] & 131071) * STEP, zOf = (i) => Z0 + (B[i] & 131071) * STEP, rOf = (i) => (A[i] >>> 17 & 127) * .2, hOf = (i) => (B[i] >>> 17 & 127) * .25;
  const SW = Math.ceil(33000 / SQ), nS = SW * SW, sqOf = (i) => Math.floor((B[i] & 131071) * STEP / SQ) * SW + Math.floor((A[i] & 131071) * STEP / SQ);
  await step(); const start = ready ? ready.start : new Uint32Array(nS * 128 + 1); if (!ready) for (let i = 0; i < N; i++) { if (!(i & 131071)) await step(); start[sqOf(i) * 128 + 127 - (A[i] >>> 17 & 127) + 1]++; }
  if (!ready) for (let c = 0; c < nS * 128; c++) start[c + 1] += start[c];
  await step(); const TW = 2048, TH = Math.ceil(N / TW), data = ready ? ready.data : new Uint32Array(TW * TH * 2), lift = ready ? ready.lift : new Uint8Array(N);
  if (!ready) { const at = start.slice(); for (let i = 0; i < N; i++) { if (!(i & 131071)) await step(); const j = at[sqOf(i) * 128 + 127 - (A[i] >>> 17 & 127)]++; data[j * 2] = A[i]; data[j * 2 + 1] = B[i]; lift[j] = LIFT[i]; } }
  await step(); if (!ready) for (let i = 0; i < N; i++) { if (!(i & 131071)) await step(); A[i] = data[i * 2]; B[i] = data[i * 2 + 1]; }
  if (!ready && q.get('lite') === '1') { fileP = null; for (const l of ['X', 'Z', 'R', 'F', 'over', 'fix', 'pit']) file[l] = null; }   // (30 Dec, the phone: every place is packed in A and B now, 25 MB)
  const trees = new THREE.DataTexture(data, TW, TH, THREE.RGIntegerFormat, THREE.UnsignedIntType); trees.internalFormat = 'RG32UI'; trees.minFilter = trees.magFilter = THREE.NearestFilter; trees.generateMipmaps = false; trees.unpackAlignment = 4; trees.needsUpdate = true; numbers(trees);

  // ── forms: sizes ──
  const forms = FORMS.map((f) => {
    const lobes = f.lobes.map(([sp, vi, x, z, s, w, yaw, light, y = 0]) => { const vs = manifest.species[sp].variants, v = vi % vs.length; return { sp, si: spI[sp], vi: v, info: vs[v], x, z, s, w, yaw, light, y }; });
    let cy = 0, ww = 0, R = 0, rs = 0; for (const l of lobes) { const m = l.s * l.s; cy += (l.y + l.info.centre[1] * l.s) * m; ww += m; } cy /= ww;
    const tint = [0, 0, 0]; for (const l of lobes) { const c = leafTint(l.sp), m = l.s * l.s / ww; tint[0] += c.r * m; tint[1] += c.g * m; tint[2] += c.b * m; }
    for (const l of lobes) { const d = Math.hypot(l.x, l.z); R = Math.max(R, d + l.info.crownR * l.s * l.w * .92); rs = Math.max(rs, Math.hypot(d + l.info.crownR * l.s * l.w * 1.08, .56 * Math.max(1, l.s))); }
    if (lobes.length === 1) rs = Math.max(lobes[0].info.rs * lobes[0].s * (f.shrub ? .92 : 1), rs * .9);
    return { ...f, lobes, cy, R, rs: rs * 1.04, tint };
  });
  // ── the pictures ──
  const cell = phone ? 64 : CELL, FW = AZN * cell, FH = ELS.length * cell, ROWS = Math.ceil(nF / COLS);
  const atlas = new THREE.WebGLRenderTarget(FW * COLS, FH * ROWS, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, type: THREE.UnsignedByteType, format: THREE.RGBAFormat });
  function* bakes() {   // it stops once, when its materials are there: their programs are built off the page (22 Dec)
    const big = new THREE.WebGLRenderTarget(FW * 2, FH * 2, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    const leafM = {}, mk = (map) => new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { map: { value: map }, uLight: { value: 1 }, uLift: { value: 0 } }, vertexColors: !!map,
      vertexShader: `uniform float uLift; varying vec3 vN; varying vec2 vU; varying float vL; void main() { vec3 q = position; q.y += max(step(0., q.y), smoothstep(.064, .124, length(q.xz))) * smoothstep(.016, .129, max(length(q.xz), q.y)) * uLift * max(0., 1. - q.y);   // (the same lift of the low leaves as close by, trees-real.js)
        vN = normalize(normalMatrix * normal); vU = uv; vL = ${map ? 'color.g' : '1.0'}; gl_Position = projectionMatrix * modelViewMatrix * vec4(q, 1.); }`,
      fragmentShader: `varying vec3 vN; varying vec2 vU; varying float vL; uniform sampler2D map; uniform float uLight;
        void main() { ${map ? 'vec4 t = texture2D(map, vU); if (t.a < .24) discard; float l = t.g * vL;' : 'float l = .13;'} vec3 n = normalize(vN); l *= mix(.5, 1., smoothstep(-.75, .35, n.z)) * uLight; gl_FragColor = vec4(n.xy * .5 + .5, min(1., l * 1.5), 1.); }` });
    for (const kind of Object.keys(leafTexes)) leafM[kind] = mk(leafTexes[kind]);
    const trunkM = mk(null), sc = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, -4, 4); cam.matrixAutoUpdate = false; sc.matrixWorldAutoUpdate = true;
    const flat = new THREE.Scene(), fcam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), fm = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, blending: THREE.NoBlending, uniforms: { t: { value: big.texture } }, vertexShader: 'varying vec2 v; void main() { v = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'varying vec2 v; uniform sampler2D t; void main() { gl_FragColor = texture2D(t, v); }' });
    flat.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), fm)); flat.children[0].frustumCulled = false;
    const probe = new THREE.Scene(); for (const f of forms) for (const l of f.lobes) { const b = buckets[l.si][l.vi].near; probe.add(new THREE.Mesh(buckets[l.si][l.vi].cards || b.leaf.geometry, leafM[manifest.species[l.sp].leafCard])); if (!f.shrub) probe.add(new THREE.Mesh(b.trunk.geometry, trunkM)); }
    yield [[probe, cam, big], [flat, fcam, atlas]];
    const rt0 = renderer.getRenderTarget(), face0 = renderer.getActiveCubeFace(), mip0 = renderer.getActiveMipmapLevel(), auto = renderer.autoClear, col0 = renderer.getClearColor(new THREE.Color()), al0 = renderer.getClearAlpha(), tm0 = renderer.toneMapping;
    renderer.autoClear = false; renderer.setClearColor(0, 0); renderer.toneMapping = THREE.NoToneMapping;
    atlas.texture.generateMipmaps = false; renderer.setRenderTarget(atlas); renderer.clear();
    const X = new THREE.Vector3(), Y = new THREE.Vector3(), D = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    forms.forEach((f, fi) => {
      sc.clear(); const liftA = f.shrub ? 0 : liftOf(fi, 9.5);   // a tree of middle height
      for (const l of f.lobes) {
        const b = buckets[l.si][l.vi].near, g = new THREE.Group(); g.position.set(l.x, l.y - f.cy, l.z); g.rotation.y = l.yaw; g.scale.set(l.s * l.w, l.s, l.s * l.w);
        const leaf = new THREE.Mesh(buckets[l.si][l.vi].cards || b.leaf.geometry, leafM[manifest.species[l.sp].leafCard]); leaf.frustumCulled = false; leaf.onBeforeRender = (r, s, c, ge, m) => { m.uniforms.uLight.value = l.light; m.uniforms.uLift.value = liftA; m.uniformsNeedUpdate = true; }; g.add(leaf);
        if (!f.shrub) { const t = new THREE.Mesh(b.trunk.geometry, trunkM); t.frustumCulled = false; t.onBeforeRender = (r, s, c, ge, m) => { m.uniforms.uLift.value = liftA; m.uniformsNeedUpdate = true; }; g.add(t); }
        sc.add(g);
      }
      cam.left = cam.bottom = -f.rs; cam.right = cam.top = f.rs; cam.updateProjectionMatrix();
      big.viewport.set(0, 0, FW * 2, FH * 2); big.scissorTest = false; renderer.setRenderTarget(big); renderer.clear();
      for (let e = 0; e < ELS.length; e++) for (let a = 0; a < AZN; a++) {
        const az = a / AZN * Math.PI * 2, el = ELS[e] * Math.PI / 180;
        D.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)); X.crossVectors(up, D).normalize(); Y.crossVectors(D, X);
        cam.matrix.makeBasis(X, Y, D); cam.matrixWorld.copy(cam.matrix); cam.matrixWorldInverse.copy(cam.matrixWorld).invert(); cam.matrixWorldAutoUpdate = false;
        big.viewport.set(a * cell * 2, e * cell * 2, cell * 2, cell * 2); renderer.setRenderTarget(big); renderer.render(sc, cam);
      }
      if (fi === nF - 1) atlas.texture.generateMipmaps = true;
      atlas.viewport.set((fi % COLS) * FW, Math.floor(fi / COLS) * FH, FW, FH); renderer.setRenderTarget(atlas); renderer.render(flat, fcam);
    });
    atlas.viewport.set(0, 0, atlas.width, atlas.height);
    renderer.setRenderTarget(rt0, face0, mip0); renderer.autoClear = auto; renderer.setClearColor(col0, al0); renderer.toneMapping = tm0;
    big.dispose(); fm.dispose(); trunkM.dispose(); Object.values(leafM).forEach((m) => m.dispose());
    let own = false; for (const vs of buckets) for (const b of vs) if (b.cards) { b.cards.dispose(); own = true; } if (own) for (const t of Object.values(leafTexes)) t.dispose();   // (the flat cards were for these pictures only: opus/sprays.js)
  }
  const bake = () => { for (const _ of bakes()); };
  async function bakeLater() {
    const g = bakes(), jobs = g.next().value, P = renderer.properties, rt0 = renderer.getRenderTarget(), tm0 = renderer.toneMapping, mats = [];
    renderer.toneMapping = THREE.NoToneMapping; for (const [s, c, rt] of jobs) { renderer.setRenderTarget(rt); mats.push(...renderer.compile(s, c)); } renderer.setRenderTarget(rt0); renderer.toneMapping = tm0;
    for (let n = 0; n < 600 && !mats.every((m) => { const p = P.get(m).currentProgram; return !p || p.isReady(); }); n++) await new Promise((r) => setTimeout(r, 50));
    g.next();
  }
  const tb = performance.now(); if (renderer.waitless) await bakeLater(); else bake(); const bakeMs = performance.now() - tb;
  renderer.domElement.addEventListener('webglcontextrestored', () => setTimeout(() => { try { bake(); redraw(); } catch (e) { console.warn('[trees-city]', e.message); } }, 0));

  const SHARE = num('cshare', 1), WIDE = [], wideAt = (x) => { const f = Math.min(15, x / 2), i = Math.min(14, Math.floor(f)); return WIDE[i].y + (WIDE[i + 1].y - WIDE[i].y) * (f - i); };
  if (LIGHT) { const n = new Float64Array(128); for (let c = 0; c < nS; c++) for (let j = 0; j < 128; j++) n[j] += start[c * 128 + 128 - j] - start[c * 128 + 127 - j]; let all = 0; for (let j = 0; j < 128; j++) all += n[j] * j;
    const k = (r) => { let s = 0; for (let j = 0; j < 128; j++) { const t = Math.min(1, Math.max(0, (j * .2 - r) / (.35 * r + .01))); s += n[j] * j * t * t * (3 - 2 * t); } return r <= 0 ? 1 : Math.min(9, all * SHARE / Math.max(1, s)); };
    for (let i = 0; i < 16; i++) { let r = 0; while (r < 25 && 1.2 * r * k(r) < i * 2 && k(r) < WIDEMAX) r += .05; WIDE.push(new THREE.Vector2(Math.max(1, k(r)), r)); } }

  // ── the far material ──
  const U = { uTrees: { value: trees }, uAtlas: { value: atlas.texture }, uForm: { value: forms.map((f) => new THREE.Vector4(f.rs, f.cy, f.R, f.R / f.rs)) },
    uFormTint: { value: forms.map((f) => new THREE.Vector3(...f.tint)) }, uBand: { value: new THREE.Vector4(D2[0], D2[1], PX[0], PX[1]) }, uTall: { value: 812 }, uWide: { value: WIDE } };
  // the sky's light on a leaf that looks up and on one that looks down, read from the sky picture once for each sky
  U.uSkyTop = SKY.uSkyTop; U.uSkyLow = SKY.uSkyLow; SKY.uSkyTop.value = new THREE.Vector3(); SKY.uSkyLow.value = new THREE.Vector3(); let skyOf = null;
  const skyPair = () => { const e = scene.environment, h = e?.image?.height; if (!LIGHT || !h || e === skyOf) return; skyOf = e; const m = Math.log2(h) - 2, rt = new THREE.WebGLRenderTarget(2, 1, { depthBuffer: false }), px = new Uint8Array(8);
    const mat = new THREE.ShaderMaterial({ uniforms: { envMap: { value: e } }, depthTest: false, depthWrite: false, toneMapped: false, vertexShader: 'void main() { gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: '#define ENVMAP_TYPE_CUBE_UV\n#define CUBEUV_TEXEL_WIDTH ' + 1 / (3 * Math.max(2 ** m, 112)) + '\n#define CUBEUV_TEXEL_HEIGHT ' + 1 / h + '\n#define CUBEUV_MAX_MIP ' + m + '.0\nuniform sampler2D envMap;\n#include <common>\n#include <cube_uv_reflection_fragment>\nvoid main() { gl_FragColor = vec4(textureCubeUV(envMap, vec3(.001, gl_FragCoord.x > 1. ? 1. : -1., .001), 1.).rgb * .25, 1.); }' });
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)), one = new THREE.Mesh(g, mat), now = renderer.getRenderTarget(); one.frustumCulled = false;
    renderer.setRenderTarget(rt); renderer.render(one, new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)); renderer.readRenderTargetPixels(rt, 0, 0, 2, 1, px); renderer.setRenderTarget(now); rt.dispose(); mat.dispose(); g.dispose();
    U.uSkyLow.value.set(px[0], px[1], px[2]).multiplyScalar(4 / 255); U.uSkyTop.value.set(px[4], px[5], px[6]).multiplyScalar(4 / 255); };
  const PICT = `
    vec4 pictAt(float az, float el, int form, vec2 q, vec2 dx, vec2 dy) {
      vec2 c = vec2(mod(az, AZN), el), b = vec2(float(form % ${COLS}), float(form / ${COLS})); vec2 k = vec2(${(1 / AZN / COLS).toFixed(9)}, ${(1 / ELS.length / ROWS).toFixed(9)});
      return textureGrad(uAtlas, ((b * vec2(AZN, ${ELS.length}.0) + c) + q) * k, dx * k, dy * k);
    }`;
  const SHORT_MAP = `{
        vec2 qp = vQ / vCs.z; float r2 = dot(qp, qp); vec2 qs = r2 > 1. ? qp * inversesqrt(r2) : qp; vec3 b = vec3(qs, sqrt(max(0., 1. - r2)));
        vec3 p = (vec3(vCb4.y, 0., -vCb4.x) * qp.x + vec3(-vCb4.x * vCb4.z, vCb4.w, -vCb4.y * vCb4.z) * qp.y + vec3(vCb4.x * vCb4.w, vCb4.z, vCb4.y * vCb4.w) * b.z * .92) * vCs.z; vec4 s = vec4(0.);
        #define PART(w, bx, by, A, E) if (w > 0.) s += w * texture(uAtlas, vec2(bx, by) + clamp(seen(p, A, E), .004, .996) * CELLK, SHARPB);
        PART(vCw.x, vCp.x, vCp.z, vCa4.xy, vCe4.xy) PART(vCw.y, vCp.y, vCp.z, vCa4.zw, vCe4.xy) PART(vCw.z, vCp.x, vCp.w, vCa4.xy, vCe4.zw) PART(vCw.w, vCp.y, vCp.w, vCa4.zw, vCe4.zw)
        if (s.a < .02) discard;
        float ia = 1. / max(s.a, 1e-3), lum = s.b * ia; vec2 n2 = s.rg * ia * 2. - 1.; n2 *= ${num('cln', 1.15).toFixed(3)}; lum = max(.03, lum + (lum - ${num('clm', .60).toFixed(3)}) * ${num('clb', .8).toFixed(3)}); cityN = normalize(vCr * n2.x + vCu * n2.y + vCd * sqrt(max(.02, 1. - dot(n2, n2))));
        v2ImpN = vCr * b.x + vCu * b.y + vCd * b.z; v2ImpP = vCc + (vCr * b.x * vCs.x + vCu * b.y * vCs.y + vCd * b.z * min(vCs.x, vCs.y)) * vCs.z;
        diffuseColor.rgb = vCt * (lum / 1.5) * mix(.60, 1.08, smoothstep(.12, .95, (v2ImpP.y - vCc.y) / vCs.w + .5));
        diffuseColor.a = smoothstep(${LEAF.COVER[0].toFixed(3)}, ${LEAF.COVER[1].toFixed(3)}, s.a - .9 * (1. - vCa)); }`;
  const LIGHT_MAP = `{
        #define PART(w, da, de, A, E) { float k = w; if (k > 0.) s += k * pictAt(a0 + da, e0 + de, vCf, clamp(seen(p, A, E), .004, .996), dx, dy); }
        vec2 q01 = vQ * .5 + .5, dx = dFdx(q01) * SHARP, dy = dFdy(q01) * SHARP; float a0 = floor(vCv.x), ta = smoothstep(.36, .64, vCv.x - a0), e0 = min(floor(vCv.y), 2.), te = smoothstep(.36, .64, vCv.y - e0);
        vec2 qs = vQ / vCs.z; float r2 = dot(qs, qs); if (r2 > 1.) { qs *= inversesqrt(r2); r2 = 1.; } vec3 b = vec3(qs, sqrt(1. - r2));
        vec2 av = vec2(sin(vCb.x), cos(vCb.x)), ev = vec2(sin(vCb.y), cos(vCb.y)), qp = vQ / vCs.z;
        vec3 p = (vec3(av.y, 0., -av.x) * qp.x + vec3(-av.x * ev.x, ev.y, -av.y * ev.x) * qp.y + vec3(av.x * ev.y, ev.x, av.y * ev.y) * b.z * .92) * vCs.z; vec4 s = vec4(0.);
        PART((1. - ta) * (1. - te), 0., 0., vCa4.xy, vCe4.xy) PART(ta * (1. - te), 1., 0., vCa4.zw, vCe4.xy) PART((1. - ta) * te, 0., 1., vCa4.xy, vCe4.zw) PART(ta * te, 1., 1., vCa4.zw, vCe4.zw)
        if (s.a < .02) discard;
        float ia = 1. / max(s.a, 1e-3), lum = s.b * ia; vec2 n2 = s.rg * ia * 2. - 1.; n2 *= ${num('cln', 1.15).toFixed(3)}; lum = max(.03, lum + (lum - ${num('clm', .60).toFixed(3)}) * ${num('clb', .8).toFixed(3)}); cityN = normalize(vCr * n2.x + vCu * n2.y + vCd * sqrt(max(.02, 1. - dot(n2, n2))));
        v2ImpN = vCr * b.x + vCu * b.y + vCd * b.z; v2ImpP = vCc + (vCr * b.x * vCs.x + vCu * b.y * vCs.y + vCd * b.z * min(vCs.x, vCs.y)) * vCs.z;
        diffuseColor.rgb = vCt * (lum / 1.5) * mix(.60, 1.08, smoothstep(.12, .95, (v2ImpP.y - vCc.y) / vCs.w + .5));
        diffuseColor.a = smoothstep(${LEAF.COVER[0].toFixed(3)}, ${LEAF.COVER[1].toFixed(3)}, s.a - .9 * (1. - vCa)); }`;
  // (the phone: the haze of a far tree once for the whole crown, opus/lite-haze.js)
  const HAZE = LIGHT > 4 && THREE.ShaderChunk.lite_haze || '';
  const far = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: look.LEAF_ROUGHNESS, metalness: 0, alphaToCoverage: msaa, side: THREE.DoubleSide }); far.shadowSide = THREE.DoubleSide; if (globalThis.__leafNight) far.color.setScalar(globalThis.__leafNight);      // (after sunset: hours.js)
  far.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = DEF + sh.vertexShader.replace('#include <common>', `#include <common>
        ${GLSL_TREE(nF)} uniform vec4 uBand; uniform float uTall;${LIGHT ? ' uniform vec2 uWide[16];' : ''}
        flat varying vec3 vCr, vCu, vCd, vCc, vCt; flat varying vec4 vCs; flat varying vec2 vCv; flat varying int vCf; varying vec2 vQ; flat varying float vCa; flat varying vec4 vCa4, vCe4; flat varying vec2 vCb;${LIGHT > 4 ? ' flat varying vec4 vCb4, vCw, vCp;' : ''}${HAZE ? ' flat varying vec3 vHzC, vHzK;' : ''}`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0., 1., 0.);')
      .replace('#include <begin_vertex>', `
        int id = gl_VertexID / 6; Tree t = treeOf(id); vec2 c = cornerOf(gl_VertexID - id * 6); vec4 fo = uForm[t.form];
        vec3 cc = t.at + vec3(0., fo.y * t.h, 0.), d = cameraPosition - cc; float dl = length(d); d /= max(dl, 1e-3);
        float kf = clamp(.30 + .14 * t.r, .34, 1.4) * uBand.x, dm = distance(cameraPosition, t.at + vec3(0., .5 * t.h, 0.));
        vCa = min(1., 2. * smoothstep(kf - uBand.y, kf + uBand.y, dm)) * smoothstep(uBand.z, uBand.w, t.r * projectionMatrix[1][1] * uTall * .5 / max(dl, 1.));
${LIGHT ? '        vec2 wide; { float f = min(uBand.z * max(dl, 1.) / (projectionMatrix[1][1] * uTall), 15.); int i = min(int(f), 14); wide = mix(uWide[i], uWide[i + 1], f - float(i)); vCa = min(1., 2. * smoothstep(kf - uBand.y, kf + uBand.y, dm)) * smoothstep(wide.y, wide.y * 1.35 + .01, t.r + .001); }\n' : ''}        vec2 s; cardOf(d, t, vCr, vCu, s);${LIGHT ? ' s.x *= wide.x;' : ''} vCd = d; vCc = cc; vCv = viewOf(d, t); vCf = t.form; vQ = c; vCs = vec4(s, fo.w, t.h);
        { float a0 = floor(vCv.x) / AZN * 6.28318531, a1 = a0 + 6.28318531 / AZN, av = vCv.x / AZN * 6.28318531, e0 = min(floor(vCv.y), 2.), ev; vec3 f = normalize(vec3(d.x / t.kx, d.y, d.z / t.kx)); ev = asin(clamp(f.y, -1., 1.));
          float r0 = radians(EL0 + ELD * e0), r1 = r0 + radians(ELD); vCa4 = vec4(sin(a0), cos(a0), sin(a1), cos(a1)); vCe4 = vec4(sin(r0), cos(r0), sin(r1), cos(r1)); vCb = vec2(av, ev);${LIGHT > 4 ? `
          float dots = max(s.x, s.y) * projectionMatrix[1][1] * uTall / max(dl, 1.), half_ = mix(.001, .14, smoothstep(14., 40., dots)), ta = smoothstep(.5 - half_, .5 + half_, vCv.x - floor(vCv.x)), te = smoothstep(.5 - half_, .5 + half_, vCv.y - e0);
          vCb4 = vec4(sin(av), cos(av), sin(ev), cos(ev)); vCw = vec4((1. - ta) * (1. - te), ta * (1. - te), (1. - ta) * te, ta * te); vec2 bk = vec2(float(t.form % ${COLS}), float(t.form / ${COLS})) * vec2(AZN, ${ELS.length}.0); float c0 = floor(vCv.x);
          vCp = vec4(bk.x + mod(c0, AZN), bk.x + mod(c0 + 1., AZN), bk.y + e0, bk.y + e0 + 1.) * vec4(${(1 / AZN / COLS).toFixed(9)}, ${(1 / AZN / COLS).toFixed(9)}, ${(1 / ELS.length / ROWS).toFixed(9)}, ${(1 / ELS.length / ROWS).toFixed(9)});` : ''} }
        vCt = uFormTint[t.form] * (1. + (t.shade - .5) * ${(2 * look.SHADE_JITTER).toFixed(3)}) * mix(${FG[0].toFixed(3)}, ${FG[3].toFixed(3)}, smoothstep(${FG[1].toFixed(1)}, ${FG[2].toFixed(1)}, dl)); vec2 treeRoot = t.at.xz;
        vec3 transformed = cc + vCr * (c.x * s.x) + vCu * (c.y * s.y);
        /*leaf*/`)
      .replace('#include <project_vertex>', '#include <project_vertex>\n' + (HAZE ? `{ vec3 hazeW = cc - cameraPosition; ${HAZE} vHzC = hazeC; vHzK = hazeKeep; }` : '') + ' if (vCa <= .004) gl_Position = vec4(2., 2., 2., 1.);');
    sh.fragmentShader = DEF + sh.fragmentShader.replace('#include <common>', `#include <common>
        flat varying vec3 vCr, vCu, vCd, vCc, vCt; flat varying vec4 vCs; flat varying vec2 vCv; flat varying int vCf; varying vec2 vQ; flat varying float vCa;
        flat varying vec4 vCa4, vCe4; ${LIGHT > 4 ? 'flat varying vec4 vCb4, vCw, vCp;' : 'flat varying vec2 vCb;'}${HAZE ? ' flat varying vec3 vHzC, vHzK;' : ''}
${LIGHT > 4 ? `        #define CELLK vec2(${(1 / AZN / COLS).toFixed(9)}, ${(1 / ELS.length / ROWS).toFixed(9)})
        #define SHARPB (log2(SHARP))
` : ''}        uniform sampler2D uAtlas; vec3 v2ImpP, v2ImpN, cityN; ${PICT}
        // the four pictures round the eye's direction, each looked up where the crown's round front would show this very bough: they agree, so nothing doubles
        // clumps of leaves: smooth random values from -1 to 1 in the tree's own space (they stay on the tree when the eye moves)
        float hash3(ivec3 q) { uvec3 u = uvec3(q) * uvec3(1597334673u, 3812015801u, 2798796415u); return float((u.x ^ u.y ^ u.z) * 1597334673u >> 8) * 1.1920929e-7 - 1.; }
        float leafy(vec3 x) { vec3 i = floor(x), f = x - i; f = f * f * (3. - 2. * f); ivec3 q = ivec3(i); const ivec2 e = ivec2(0, 1);
          return mix(mix(mix(hash3(q), hash3(q + e.yxx), f.x), mix(hash3(q + e.xyx), hash3(q + e.yyx), f.x), f.y), mix(mix(hash3(q + e.xxy), hash3(q + e.yxy), f.x), mix(hash3(q + e.xyy), hash3(q + e.yyy), f.x), f.y), f.z); }
        vec2 seen(vec3 p, vec2 a, vec2 e) { return vec2(p.x * a.y - p.z * a.x, p.y * e.y - (p.x * a.x + p.z * a.y) * e.x) * .5 + .5; }`)
      .replace('#include <map_fragment>', LIGHT > 4 ? SHORT_MAP : LIGHT ? LIGHT_MAP : `{
        vec2 q01 = vQ * .5 + .5, dx = dFdx(q01) * SHARP, dy = dFdy(q01) * SHARP; float a0 = floor(vCv.x), ta = smoothstep(.12, .88, vCv.x - a0), e0 = min(floor(vCv.y), 2.), te = smoothstep(.12, .88, vCv.y - e0);
        vec2 qs = vQ / vCs.z; float r2 = dot(qs, qs); if (r2 > 1.) { qs *= inversesqrt(r2); r2 = 1.; } vec3 b = vec3(qs, sqrt(1. - r2));
        vec2 av = vec2(sin(vCb.x), cos(vCb.x)), ev = vec2(sin(vCb.y), cos(vCb.y)), qp = vQ / vCs.z;   // the crown's front as a ball, in the tree's own frame
        vec3 p = (vec3(av.y, 0., -av.x) * qp.x + vec3(-av.x * ev.x, ev.y, -av.y * ev.x) * qp.y + vec3(av.x * ev.y, ev.x, av.y * ev.y) * b.z * .92) * vCs.z;
        vec4 s = mix(mix(pictAt(a0, e0, vCf, clamp(seen(p, vCa4.xy, vCe4.xy), .004, .996), dx, dy), pictAt(a0 + 1., e0, vCf, clamp(seen(p, vCa4.zw, vCe4.xy), .004, .996), dx, dy), ta),
          mix(pictAt(a0, e0 + 1., vCf, clamp(seen(p, vCa4.xy, vCe4.zw), .004, .996), dx, dy), pictAt(a0 + 1., e0 + 1., vCf, clamp(seen(p, vCa4.zw, vCe4.zw), .004, .996), dx, dy), ta), te);
        // boughs stand out against the soft mean of their surroundings, and leaves break the surface and the rim while a clump is wider than a pixel
        vec2 cm = step(.5, vec2(ta, te)); vec4 sm = pictAt(a0 + cm.x, e0 + cm.y, vCf, clamp(seen(p, cm.x > .5 ? vCa4.zw : vCa4.xy, cm.y > .5 ? vCe4.zw : vCe4.xy), .03, .97), dx * 7., dy * 7.);
        vec3 lw = p * vCs.x + fract(vCc * .37) * 200.; float fp = length(fwidth(vQ * vCs.xy)) * .7;
        float gr = GRAIN * (1.5 * leafy(lw * 2.1) * (1. - smoothstep(.20, .62, fp)) + 1.3 * leafy(lw * 4.7) * (1. - smoothstep(.09, .28, fp)));
        float ia = 1. / max(s.a, 1e-3), im = 1. / max(sm.a, 1e-3); vec2 n2 = (s.rg * ia + (s.rg * ia - sm.rg * im) * .4) * 2. - 1.; s.b = max(.03, s.b * ia + (s.b * ia - sm.b * im) * BOUGH) * (1. + .30 * gr) * s.a; float nz = sqrt(max(.02, 1. - dot(n2, n2))); cityN = normalize(vCr * n2.x + vCu * n2.y + vCd * nz);
        v2ImpN = normalize(vCr * b.x + vCu * b.y + vCd * b.z); v2ImpP = vCc + (vCr * b.x * vCs.x + vCu * b.y * vCs.y + vCd * b.z * min(vCs.x, vCs.y)) * vCs.z;
        diffuseColor.rgb = vCt * (s.b * ia / 1.5) * mix(.60, 1.08, smoothstep(.12, .95, (v2ImpP.y - vCc.y) / vCs.w + .5));
        diffuseColor.a = smoothstep(${LEAF.COVER[0].toFixed(3)}, ${LEAF.COVER[1].toFixed(3)}, s.a + .8 * gr * s.a * max(0., 1. - s.a) - .9 * (1. - vCa)); }`)
      .replace('#include <alphatest_fragment>', `#include <alphatest_fragment>
        #ifdef ALPHA_TO_COVERAGE
          if (diffuseColor.a < .02) discard;
        #else
          { vec2 g = floor(gl_FragCoord.xy); if (diffuseColor.a <= fract(52.9829189 * fract(dot(g, vec2(0.06711056, 0.00583715))))) discard; diffuseColor.a = 1.; }
        #endif`)
      .replace('#include <shadowmap_pars_fragment>', `#include <shadowmap_pars_fragment>
        #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0 && !defined( V2_DSM )
        uniform mat4 directionalShadowMatrix[ NUM_DIR_LIGHT_SHADOWS ];
        #endif`)
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize((viewMatrix * vec4(cityN, 0.)).xyz), nonPerturbedNormal = normal;')
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
        material.specularColor *= ${look.SPECULAR.toFixed(4)}; material.specularColorBlended = mix(material.specularColor, diffuseColor.rgb, metalnessFactor); material.specularF90 = ${look.SPECULAR.toFixed(4)};`)
      .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace('vDirectionalShadowCoord[ i ] ) : 1.0;',
        'directionalShadowMatrix[ i ] * vec4( v2ImpP + v2ImpN * directionalLightShadow.shadowNormalBias, 1.0 ) ) : 1.0;'));
    leafShader(sh, 'treeRoot', '/*leaf*/');
    // the light of the leaves in short: the sun with one look into its shadow picture, the light through the leaves (leaf.js), the sky from two numbers (up, down). Then the same last steps as every other surface
    if (LIGHT > 3) { const at = sh.fragmentShader.indexOf('#include <alphahash_fragment>'); sh.fragmentShader = 'uniform vec3 uSkyTop, uSkyLow;\n' + sh.fragmentShader.slice(0, at) + `   // (everything behind this place is cut away: it would never run)
      { vec3 sunW = inverseTransformDirection(directionalLights[0].direction, viewMatrix); float nl = dot(cityN, sunW), lit = 1.;
        #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
          vec4 sc = directionalShadowMatrix[0] * vec4(v2ImpP + v2ImpN * directionalLightShadows[0].shadowNormalBias, 1.);
          if (sc.x > 0. && sc.x < 1. && sc.y > 0. && sc.y < 1. && sc.z < 1.) lit = texture(directionalShadowMap[0], vec3(sc.xy, sc.z + directionalLightShadows[0].shadowBias));
        #endif
        vec3 light = directionalLights[0].color * (max(nl, 0.) * lit + vec3(1.12, 1.06, .62) * opLeafWrap * (.35 + .65 * smoothstep(-1., .6, nl))) + ambientLightColor + PI * mix(uSkyLow, uSkyTop, .5 + .5 * cityN.y);
        #if defined( USE_LIGHT_PROBES )
          light += getLightProbeIrradiance(lightProbe, normalize((viewMatrix * vec4(cityN, 0.)).xyz));
        #endif
        gl_FragColor = vec4(diffuseColor.rgb * light * RECIPROCAL_PI, diffuseColor.a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        ${HAZE ? '{ vec3 hazeC = vHzC, hazeKeep = vHzK; ' + THREE.ShaderChunk.lite_haze_mix + ' }' : '#include <fog_fragment>'}
      }
}`; }
  };
  far.customProgramCacheKey = () => 'city-far-8' + msaa + LIGHT;

  // ── the shadow: the tree's picture from the sun, on a card through the middle of the crown ──
  const dark = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uTrees: U.uTrees, uAtlas: U.uAtlas, uForm: U.uForm, uFormTint: U.uFormTint },
    vertexShader: DEF + GLSL_TREE(nF) + `
      flat varying vec2 vCv; flat varying int vCf; varying vec2 vQ;
      void main() { int id = gl_VertexID / 6; Tree t = treeOf(id); vec2 c = cornerOf(gl_VertexID - id * 6); vec3 cc = t.at + vec3(0., uForm[t.form].y * t.h, 0.), d = normalize(vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2])), r, u; vec2 s;
        cardOf(d, t, r, u, s); vCv = viewOf(d, t); vCf = t.form; vQ = c * .5 + .5; gl_Position = projectionMatrix * viewMatrix * vec4(cc + r * (c.x * s.x) + u * (c.y * s.y), 1.); }`,
    fragmentShader: DEF + `flat varying vec2 vCv; flat varying int vCf; varying vec2 vQ; uniform sampler2D uAtlas; ${PICT}
      void main() { float a = pictAt(floor(vCv.x + .5), floor(vCv.y + .5), vCf, vQ, dFdx(vQ), dFdy(vQ)).a;
        ivec2 g = ivec2(gl_FragCoord.xy) & 3; int m = g.x ^ g.y; float b = (float(((m & 1) << 3) | ((g.y & 1) << 2) | (m & 2) | ((g.y & 2) >> 1)) + .5) / 16.;
        if (a < ${num('cshade0', .10).toFixed(3)} + ${num('cshade1', .52).toFixed(3)} * b) discard; gl_FragColor = vec4(1.); }` });

  // ── one mesh per square ──
  const farG = new THREE.Group(); farG.name = 'trees-city'; const squares = [], v3 = new THREE.Vector3(), size = new THREE.Vector2();
  const HMAX = 26, casts = q.get('treeproxy') !== '0';
  for (let c = 0; c < nS; c++) {
    const s = start[c * 128], e = start[c * 128 + 128]; if (e <= s) continue; await step();
    const g = new THREE.BufferGeometry(), pos = new THREE.BufferAttribute(new Float32Array(9), 3); pos.count = (e + 1) * 6; g.setAttribute('position', pos);   // (three asks for a count; the shader makes the corners itself)
    let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (let i = s; i < e; i++) { const x = xOf(i), z = zOf(i); if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }
    const pad = 14; g.boundingBox = new THREE.Box3(new THREE.Vector3(x0 - pad, -10, z0 - pad), new THREE.Vector3(x1 + pad, HMAX, z1 + pad)); g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere());
    const full = (e - s) * 6, dr = g.drawRange; dr.start = s * 6; dr.count = full;
    const m = new THREE.Mesh(g, far); m.castShadow = casts; m.receiveShadow = look.RECEIVE_SHADOW && look.IMPOSTOR_SHADOW; m.customDepthMaterial = dark; m.raycast = () => {}; m.name = 'trees ' + c;
    // the trees with a crown of radius >= r come first
    const upTo = (r) => { const rq = Math.max(0, Math.ceil(r / .2)); return rq > 127 ? 0 : (start[c * 128 + 128 - rq] - s) * 6; };
    m.onBeforeRender = (rn, sc, cam) => { const d = Math.max(1, g.boundingBox.distanceToPoint(v3.setFromMatrixPosition(cam.matrixWorld))); { const need = PX[0] * d / (cam.projectionMatrix.elements[5] * U.uTall.value * .5); dr.count = upTo(LIGHT ? wideAt(need) : need); } };
    m.onBeforeShadow = (rn, o, cam, scam) => { const t = (scam.right - scam.left) / 4096; dr.count = upTo(t * 1.6); };
    m.onAfterRender = m.onAfterShadow = () => { dr.count = full; };
    farG.add(m); squares.push(m);
  }
  group.add(farG);

  // ── near and mid: real crowns, refilled when the camera moves ──
  let maxX = 0, maxZ = 0; const GW = Math.ceil(33000 / GRID), first = new Uint32Array(GW * GW + 1), ids = new Uint32Array(N), gOf = (i) => Math.floor((B[i] & 131071) * STEP / GRID) * GW + Math.floor((A[i] & 131071) * STEP / GRID);
  await step(); for (let i = 0; i < N; i++) { if (!(i & 131071)) await step(); first[gOf(i) + 1]++; } await step(); for (let c = 0; c < GW * GW; c++) first[c + 1] += first[c];
  { const at = first.slice(); for (let i = 0; i < N; i++) { if (!(i & 131071)) await step(); ids[at[gOf(i)]++] = i; } }
  const frustum = new THREE.Frustum(), pm = new THREE.Matrix4(), stats = { N, old, near: 0, mid: 0, far: N, ms: 0, updates: 0, full: 0, bakeMs: Math.round(bakeMs) };
  const all = []; for (const vs of buckets) for (const b of vs) for (const band of [b.near, b.mid]) for (const m of [band.leaf, band.trunk]) { m.userData.n = 0; m.userData.cap = m.instanceMatrix.count; all.push(m); }
  const setUp = (a, n) => { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; };
  const write = (m, x, y, z, c, s, sx, sy, fade, shade, lf) => {
    const j = m.userData.n; if (j >= m.userData.cap) { stats.full++; return; } m.userData.n = j + 1;
    const e = m.instanceMatrix.array, o = j * 16; e[o] = c * sx; e[o + 1] = 0; e[o + 2] = -s * sx; e[o + 3] = 0; e[o + 4] = 0; e[o + 5] = sy; e[o + 6] = 0; e[o + 7] = 0; e[o + 8] = s * sx; e[o + 9] = 0; e[o + 10] = c * sx; e[o + 11] = 0; e[o + 12] = x; e[o + 13] = y; e[o + 14] = z; e[o + 15] = 1;
    m.fadeAttr.array[j] = fade; const co = m.instanceColor.array; co[j * 3] = co[j * 3 + 1] = co[j * 3 + 2] = shade; if (m.liftAttr) m.liftAttr.array[j] = lf;
  };
  function update(camera) {
    const t0 = performance.now(); skyPair(); renderer.getDrawingBufferSize(size); U.uTall.value = size.y || 812;
    camera.updateMatrixWorld(); pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frustum.setFromProjectionMatrix(pm, camera.coordinateSystem, camera.reversedDepth);
    for (const m of all) m.userData.n = 0;
    const { x: cx, y: cy, z: cz } = camera.position, reach = D2[0] * 1.4 + D2[1], P = frustum.planes; let nN = 0, nM = 0; stats.full = 0;
    if (cy < reach + HMAX) {
      const g0 = (v, o) => Math.min(GW - 1, Math.max(0, Math.floor((v - o) / GRID))), xa = g0(cx - reach, X0), xb = g0(cx + reach, X0), za = g0(cz - reach, Z0), zb = g0(cz + reach, Z0);
      for (let gz = za; gz <= zb; gz++) for (let gx = xa; gx <= xb; gx++) for (let t = first[gz * GW + gx], te = first[gz * GW + gx + 1]; t < te; t++) {
        const i = ids[t], x = xOf(i), z = zOf(i), r = rOf(i), h = hOf(i), y = -1.5 * (A[i] >>> 29), dx = x - cx, dy = y + h * .5 - cy, dz = z - cz, d = Math.sqrt(dx * dx + dy * dy + dz * dz), d2 = D2[0] * kFar(r);
        if (d >= d2 + D2[1]) continue;
        const rad = Math.max(r * 1.4, h * .6) + d * look.FRUSTUM_MARGIN; let out = false;
        for (let p = 0; p < 6; p++) { const pl = P[p], n = pl.normal; if (n.x * x + n.y * (y + h * .5) + n.z * z + pl.constant < -rad) { out = true; break; } } if (out) continue;
        const d1 = D1[0] * kNear(r), a = smooth(d1 - D1[1] * Math.min(1, d1 / 30), d1 + D1[1], d), b = smooth(d2 - D2[1], d2 + D2[1], d), fn = 1 - a, fm = a * (1 - b);
        const f = forms[A[i] >>> 24 & 31], yaw = (B[i] >>> 24 & 15) * .39269908, kx = Math.min(1.6, Math.max(.6, r / (h * f.R))), shade = 1 + ((B[i] >>> 28) / 15 - .5) * 2 * look.SHADE_JITTER, c0 = Math.cos(yaw), s0 = Math.sin(yaw), hk = h * kx, lf = lift[i] / 255;
        for (const l of f.lobes) {   // (the wood of a copy that fades goes before its leaves: no bare branches)
          const yw = yaw + l.yaw, c = Math.cos(yw), s = Math.sin(yw), lx = x + (c0 * l.x + s0 * l.z) * hk, lz = z + (c0 * l.z - s0 * l.x) * hk, ly = y + l.y * h, sx = hk * l.s * l.w, sy = h * l.s, sd = shade * l.light, bk = buckets[l.si][l.vi];
          if (fn > .004) { write(bk.near.leaf, lx, ly, lz, c, s, sx, sy, fn, sd, lf); if (!f.shrub) write(bk.near.trunk, lx, ly, lz, c, s, sx, sy, fn, sd, lf); nN++; }
          if (fm > .004) { write(bk.mid.leaf, lx, ly, lz, c, s, sx, sy, fm, sd, lf); if (!f.shrub) write(bk.mid.trunk, lx, ly, lz, c, s, sx, sy, fm < .5 ? Math.max(.004, 4 * fm - 1.5) : fm, sd, lf); nM++; }
        }
      }
    }
    for (const m of all) { const n = m.userData.n; m.count = n; m.visible = n > 0; if (n) { setUp(m.instanceMatrix, n); setUp(m.instanceColor, n); setUp(m.fadeAttr, n); if (m.liftAttr) setUp(m.liftAttr, n); } }
    stats.near = nN; stats.mid = nM; stats.updates++; stats.ms = performance.now() - t0;
  }
  if (q.get('ctrees') === '0') group.visible = false;   // (speed tests)
  if (q.get('ctrees') === 'far') { root.visible = false; }
  if (q.get('ctrees') === 'near') { farG.visible = false; }
  const api = { stats, update, squares, forms, atlas, U, bake, farG };
  window.__v2city = api; return api;
}
