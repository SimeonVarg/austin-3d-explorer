// Roof analysis for one city tile (Claude Opus 5.6). Pure code, no three.js: runs in roofs-worker.js, and in node for the checks.
// In:  the tile's opaque meshes (typed arrays + world matrix), its glass area per building, the measured roof picture (north/membrane).
// Out: the same meshes with
//   aRf (4 bytes)  : the roof's own colour (square root of linear) + the KIND of roof + 16 x a seed, on roof corners only (0 elsewhere)
//   aRe (4 bytes)  : pitched: distance to the three sides of the triangle + what each side is (ridge, valley, eave, rake);
//                    flat: the building's axis; equipment: place on its face + pattern
//   and new roof equipment, added to the same mesh (no extra draw calls: it fades, casts shadows and leaves with its tile);
//   plus one small picture per tile: R = the measured roof tone, cleaned, G = distance to the roof's edge.
// Nothing is stored: every choice comes from the geometry and from smooth noise at the building's own place, so the near model and the
// far outline of a building (north-horizon.js) come to the same roof colour.
export const KIND = { SHINGLE: 1, METAL: 2, TILE: 3, MEMBRANE: 4, GRAVEL: 5, DECK: 6, KIT: 8, KITGLASS: 9 };
export const PAT = { PLAIN: 1, FAN: 2, LOUVER: 3, SOLAR: 4, SKYLIGHT: 5, PAD: 6, DOOR: 7, DUCT: 8 };
const EDGE = { NONE: 0, RIDGE: 1, VALLEY: 2, EAVE: 3, RAKE: 4 };
const CELL = 0.625, NO = 255, STEP = .2;     // aRe is four bytes: side distances in 0.2 m (linear over the triangle, exact at the side), 255 = nothing there

const hash2 = (x, y) => { let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function noise(x, z) { const i = Math.floor(x), j = Math.floor(z), a = x - i, b = z - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b);
  const p = hash2(i, j), q = hash2(i + 1, j), r = hash2(i, j + 1), s = hash2(i + 1, j + 1); return (p + (q - p) * u) * (1 - v) + (r + (s - r) * u) * v; }
// smooth in place (a building's far copy sits within 0.3 m of the near one), spread evenly over 0..1
const place = (x, z, k) => { const n = noise(x / 13 + k * 17.3, z / 13 - k * 9.1); const t = (n - 0.5) * 1.75 + 0.5; return t < 0 ? 0 : t > 1 ? 1 : t; };
const rng = (s) => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// ── colours, in the city's own scale (its white wall is 0.22, not 0.8: measured on the finished pictures) ──
const DARK = [[.0128, .0130, .0140], [.0098, .0100, .0108], [.0185, .0132, .0098], [.0205, .0200, .0196], [.0125, .0150, .0185], [.0240, .0205, .0170], [.0160, .0118, .0092]];
const MID = [[.0300, .0288, .0272], [.0310, .0215, .0150], [.0370, .0305, .0235], [.0440, .0330, .0230], [.0225, .0228, .0235], [.0340, .0350, .0368], [.0255, .0180, .0132], [.0190, .0190, .0195]];
const LIGHT = [[.0520, .0500, .0470], [.0590, .0475, .0350], [.0420, .0385, .0345], [.0640, .0605, .0550], [.0400, .0410, .0425]];
const pick = (list, t) => list[Math.min(list.length - 1, Math.floor(t * list.length))];
// measured colour (0..1 linear) -> kind + albedo of a pitched roof
export function pitchedLook(c, x, z, ny, home, area) {
  const L = lum(c), mx = Math.max(c[0], c[1], c[2]), mn = Math.min(c[0], c[1], c[2]), sat = (mx - mn) / Math.max(mx, 1 / 255);
  const t = place(x, z, 1), t2 = place(x, z, 2), tone = 0.80 + 0.40 * place(x, z, 3);
  const mul = (a, k) => a.map((v) => v * k);
  if (c[0] > c[2] * 1.9 && c[0] > c[1] * 1.5 && mx > 6 / 255 && sat > .45) {     // red
    if (!home || area > 260 || t > .72) return { kind: KIND.TILE, col: mul(lerp3([.0430, .0158, .0092], [.0480, .0218, .0136], t2), tone) };
    return { kind: t > .45 ? KIND.METAL : KIND.SHINGLE, col: mul(lerp3([.0350, .0150, .0112], [.0310, .0185, .0142], t2), tone) };
  }
  if (c[1] > c[0] * 1.12 && c[1] >= c[2] * 1.05 && mx > 7 / 255) return { kind: KIND.METAL, col: mul(lerp3([.0205, .0300, .0245], [.0370, .0460, .0390], clamp(L * 10 - .1, 0, 1)), tone) };   // green
  if (c[2] > c[0] * 1.22 && mx > 8 / 255) return { kind: KIND.METAL, col: mul(lerp3([.0270, .0340, .0400], [.0760, .0840, .0880], clamp(L * 10 - .2, 0, 1)), tone) };                      // blue grey
  const metal = L > .115 ? .85 : L > .075 ? .55 : L > .045 ? .14 : .07;
  if (t2 < metal) {
    if (L > .075) return { kind: KIND.METAL, col: mul(t > .62 ? [.1380, .1370, .1320] : t > .25 ? [.1010, .1060, .1080] : [.0800, .0830, .0850], .9 + .16 * t) };
    if (L > .045) return { kind: KIND.METAL, col: mul(t > .5 ? [.0780, .0820, .0840] : [.0560, .0540, .0500], tone) };
    return { kind: KIND.METAL, col: mul(t > .55 ? [.0230, .0240, .0260] : t > .3 ? [.0400, .0420, .0440] : [.0300, .0220, .0180], tone) };
  }
  const list = L > .058 ? LIGHT : L > .0245 ? MID : DARK;
  let a = pick(list, t);
  // a warm or cool measured roof stays warm or cool
  const warm = clamp((c[0] - c[2]) / Math.max(L, 6 / 255), -.4, .8);
  if (L > 6 / 255) a = [a[0] * (1 + .16 * (warm - .15)), a[1], a[2] * (1 - .22 * (warm - .15))];
  const want = clamp(L * .62, .009, .062), have = lum(a), k = Math.pow(want / have, list === DARK ? .22 : .42);
  return { kind: KIND.SHINGLE, col: mul(a, k * tone) };
}
// a hand made building: its own hue, brought into the same scale as the rest of the city
export function exactLook(c, x, z) {
  const L = Math.max(lum(c), .004), mx = Math.max(c[0], c[1], c[2]), want = clamp(L * .62, .010, .085), col = c.map((v) => Math.max(.004, (L + (v - L) * .85) * want / L));
  if (c[0] > c[2] * 1.9 && c[0] > c[1] * 1.5 && mx > 6 / 255) return { kind: KIND.TILE, col };
  return { kind: L > .16 || c[1] > c[0] * 1.12 || c[2] > c[0] * 1.3 ? KIND.METAL : KIND.SHINGLE, col };
}
// ── the old hand made buildings: true roof tones (Dec 22, the lead's "own models" note: tile salmon pink, flat roofs glaring) ──
// A true colour (concrete .30, white sheet .62) becomes this city's paint by the same curve the new models use (shapes-dress.js), so an old
// roof beside a new one is the same roof. The tone comes from the 2025 air photo (roofs-real.json, tools/real-tones.mjs); without one: the rule.
export const cityPaint = (c) => { let k = .30 * clamp(lum(c) / .6, .03, 1.2) ** .3; const l = lum(c) * k; if (l > .10) k *= (.10 + (l - .10) * .35) / l; return c.map((v) => Math.max(.004, v * k)); };
export const UT_TILE = [.195, .090, .068];      // UT's clay roofs, true colour: 52 campus roofs in the air photo, sun and shade side together, are .174 .089 .073 (concrete = .30), so .187 .096 .078 lying flat; the new models beside them have .2 .083 .056
export const tileLook = (m) => ({ kind: KIND.TILE, col: cityPaint(m ? UT_TILE.map((v, i) => v * .5 + clamp(m[i], v * .6, v * 1.5) * .5) : UT_TILE) });
const greyer = (c, k) => { const L = lum(c); return c.map((v) => L + (v - L) * k); };
// no measured tone: what the builders' roof colours turned out to stand for (middle of 830 flat and 150 sloped roofs that were measured)
const ruled = (c, flat) => { const L = Math.max(lum(c), .012); return greyer(c, .6).map((v) => Math.max(.01, v * (flat ? clamp(.16 + 1.1 * L, .16, .5) : clamp(.07 + 1.1 * L, .07, .35)) / L)); };
export function realFlat(m, c, x, z) {
  const l = m ? lum(m) : 0, a = m ? greyer(m, l > .3 ? .5 : m[1] > m[0] * 1.12 ? .55 : .85).map((v) => v * (l > .3 ? (.3 + (l - .3) * .25) / l : 1)) : ruled(c, true), L = lum(a), t = place(x, z, 4);      // white sheets stay under the picture's white
  return { kind: L > .17 || t < .5 ? KIND.MEMBRANE : KIND.GRAVEL, col: cityPaint(a) };
}
export function realPitched(m, c, x, z) {
  const red = (v) => v[0] > v[2] * 1.9 && v[0] > v[1] * 1.5;
  if (red(c) && Math.max(...c) > 6 / 255) return tileLook(m && m[0] > m[2] * 1.5 ? m : null);
  const old = exactLook(c, x, z); return { kind: old.kind, col: cityPaint(m ? greyer(m, .9) : ruled(c, false)) };
}
// turf, water, sport courts and awnings on a roof are not roofing
const painted = (c) => { const mx = Math.max(c[0], c[1], c[2]), mn = Math.min(c[0], c[1], c[2]); return mx > .02 && (mx - mn) / mx > .62 && !(c[0] > c[1] && c[1] >= c[2]) || mx > .05 && c[1] > c[0] * 1.25 && c[1] > c[2] * 1.25; };
// measured colour -> kind + albedo of a flat roof. White is held under the picture's white, so seams and stains can be seen on it.
export function flatLook(c, x, z, deck) {
  const L = Math.max(lum(c), .012), soft = 1 / (1 + (L / .33) ** 1.5), t = place(x, z, 4), t2 = place(x, z, 5);
  const keep = c[2] > c[0] ? .42 : .8; let col = c.map((v) => (lum(c) + (v - lum(c)) * keep) * soft);
  const l2 = Math.max(lum(col), 1e-4), floor = .021 + .014 * t; if (l2 < floor) col = col.map((v) => (v * .5 + l2 * .5) * floor / l2);
  if (deck) return { kind: KIND.DECK, col };
  if (L > .085) { const cool = t2 > .5 ? [.965, 1, 1.02] : [1.02, 1, .965]; col = col.map((v, i) => v * cool[i] * (.93 + .14 * t)); return { kind: KIND.MEMBRANE, col }; }
  if (L > .040 && t > .42) return { kind: KIND.GRAVEL, col: col.map((v, i) => v * [1.03, 1, .95][i]) };
  return { kind: L > .040 ? KIND.MEMBRANE : t2 > .5 ? KIND.GRAVEL : KIND.MEMBRANE, col: col.map((v) => v * (.92 + .2 * t)) };
}

const pad4 = (T, n) => { const b = T.BYTES_PER_ELEMENT; return Math.ceil(n * b / 4) * 4 / b; };

function toWorld(P, N, e, pk, nk, nv) {
  const W = new Float32Array(nv * 3), NY = new Float32Array(nv), A = P.array, B = N.array, ps = P.stride, ns = N.stride, e0 = +e[0], e1 = +e[1], e2 = +e[2], e4 = +e[4], e5 = +e[5], e6 = +e[6], e8 = +e[8], e9 = +e[9], e10 = +e[10], tx = +e[12], ty = +e[13], tz = +e[14];
  for (let i = 0, o = P.offset, q = N.offset, w = 0; i < nv; i++, o += ps, q += ns, w += 3) {
    const x = A[o] * pk, y = A[o + 1] * pk, z = A[o + 2] * pk;
    W[w] = e0 * x + e4 * y + e8 * z + tx; W[w + 1] = e1 * x + e5 * y + e9 * z + ty; W[w + 2] = e2 * x + e6 * y + e10 * z + tz; NY[i] = (e1 * B[q] + e5 * B[q + 1] + e9 * B[q + 2]) * nk;
  }
  return { W, NY };
}
// the old corners, then copies of some of them
function copyOver(arr, st, a, nv, src, f) {
  const A = a.array, s = a.itemSize, as = a.stride, o0 = a.offset;
  if (f === 1 && as === st && o0 === 0) arr.set(A.subarray(0, Math.min(A.length, nv * st)));
  else for (let i = 0; i < nv; i++) for (let k = 0; k < s; k++) arr[i * st + k] = A[o0 + i * as + k] * f;
  for (let i = 0, w = nv * st; i < src.length; i++, w += st) { const q = o0 + src[i] * as; for (let k = 0; k < s; k++) arr[w + k] = A[q + k] * f; }
}

// (24 Dec, calm) buildRoofs was one function with some fifty loops. The browser translates a function into fast code as a whole, once more for every loop in it that runs hot, for each of its two
// translators and in each worker: 64 times 0.05 to 0.5 s in one worker, and it threw that code away each time an inner loop had ended (opus-proof/calm/CALM.md). So every loop over corners,
// triangles or cells is a small function of its own. The sums and their order are the same: every byte that comes out is the same (opus-proof/calm/blocks.mjs, replay.mjs).
function glassArea(g, glass) {
  const P = g.position, B = g.b, I = g.index, k = P.normalized ? 1 / 32767 : 1, sc = Math.hypot(g.matrix[0], g.matrix[1], g.matrix[2]) * k, at = (v, c) => P.array[P.offset + v * P.stride + c] * sc;
  for (let t = 0; t < I.length; t += 3) { const a = I[t], b = I[t + 1], c = I[t + 2], ux = at(b, 0) - at(a, 0), uy = at(b, 1) - at(a, 1), uz = at(b, 2) - at(a, 2), vx = at(c, 0) - at(a, 0), vy = at(c, 1) - at(a, 1), vz = at(c, 2) - at(a, 2), id = B.array[B.offset + a * B.stride];
    glass[id] = (glass[id] || 0) + Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2; }
}
function roofTriangle(t, I, W, NY, B, C, ck, clay, exact, real, Nx, Ny, Nz, Ar, slot, isClay, reach, wallOf, tri) {
    const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3;
    const ux = W[b] - W[a], uy = W[b + 1] - W[a + 1], uz = W[b + 2] - W[a + 2], vx = W[c] - W[a], vy = W[c + 1] - W[a + 1], vz = W[c + 2] - W[a + 2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const L = Math.hypot(nx, ny, nz); if (L < 1e-6) return;
    const s = ny * NY[I[t * 3]] < 0 ? -1 / L : 1 / L; nx *= s; ny *= s; nz *= s;
    Nx[t] = nx; Ny[t] = ny; Nz[t] = nz; Ar[t] = L / 2;
    if (B) { const id = B.array[B.offset + I[t * 3] * B.stride], y0 = Math.min(W[a + 1], W[b + 1], W[c + 1]), y1 = Math.max(W[a + 1], W[b + 1], W[c + 1]), r = reach.get(id); if (!r) reach.set(id, [y0, y1]); else { if (y0 < r[0]) r[0] = y0; if (y1 > r[1]) r[1] = y1; } }
    if (Math.abs(ny) < .2 && B && C && L > 4) { const id = B.array[B.offset + I[t * 3] * B.stride], q = C.offset + I[t * 3] * C.stride; let w = wallOf.get(id); if (!w) wallOf.set(id, w = [0, 0, 0, 0]); w[0] += L / 2; for (let k = 0; k < 3; k++) w[k + 1] += C.array[q + k] * ck * L / 2; }
    if (ny < .28 || Math.max(W[a + 1], W[b + 1], W[c + 1]) < (exact ? 4 : 2.05)) return;
    const cl = clay ? clay.array[clay.offset + I[t * 3] * clay.stride] * (clay.normalized ? 1 / 255 : 1) : 0;
    if (cl > .25 && !(real && cl > .75)) return;                    // campus clay tile: clay.js draws it
    slot[t] = tri.length; tri.push(t); if (cl > .25) isClay[t] = 1;
  }
function roofTriangles(nt, I, W, NY, B, C, ck, clay, exact, real, Nx, Ny, Nz, Ar, slot, isClay, reach, wallOf, tri) {
  for (let t = 0; t < nt; t++) roofTriangle(t, I, W, NY, B, C, ck, clay, exact, real, Nx, Ny, Nz, Ar, slot, isClay, reach, wallOf, tri);
}
function weldCorners(n, I, tri, W, X0, Z0, weld, vid) {
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) {
    const v = I[tri[i] * 3 + k] * 3, key = Math.round((W[v] - X0) * 50) * 4294967296 + Math.round((W[v + 2] - Z0) * 50) * 32768 * 1 + Math.round((W[v + 1] + 20) * 50);
    let q = weld.get(key); if (q === undefined) weld.set(key, q = weld.size); vid[i * 3 + k] = q;
  }
}
function sidesOf(n, nw, vid, edges) {
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) {
    const a = vid[i * 3 + k], b = vid[i * 3 + (k + 1) % 3]; if (a === b) continue;
    const key = a < b ? a * nw + b : b * nw + a, l = edges.get(key); if (l) l.push(i * 3 + k); else edges.set(key, [i * 3 + k]);
  }
}
const oneToN = (n) => { const up = new Int32Array(n); for (let i = 0; i < n; i++) up[i] = i; return up; };
const rootOf = (up, i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
function joinPlanes(n, edges, tri, Nx, Ny, Nz) {
  const up = oneToN(n);
  for (const l of edges.values()) for (let q = 1; q < l.length; q++) { const i = (l[0] / 3) | 0, j = (l[q] / 3) | 0; const c = tri[i], d = tri[j]; if (Nx[c] * Nx[d] + Ny[c] * Ny[d] + Nz[c] * Nz[d] > .99955) { const a = rootOf(up, i), b = rootOf(up, j); if (a !== b) up[a] = b; } }
  return up;
}
function planeAdd(i, up, tri, B, C, ck, I, W, Ar, Nx, Ny, Nz, isClay, planes, pid, planeOf) {
    const r = rootOf(up, i), t = tri[i]; let p = planeOf.get(r);
    if (!p) { p = { id: planes.length, A: 0, x: 0, z: 0, nx: 0, ny: 0, nz: 0, y0: 1e9, y1: -1e9, c: [0, 0, 0], tris: [], per: 0, b: B ? B.array[B.offset + I[t * 3] * B.stride] : 0, ax: 0, az: 0, clay: 0 }; planeOf.set(r, p); planes.push(p); }
    pid[i] = p.id; p.tris.push(i); const A = Ar[t], a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3;
    if (isClay[t]) p.clay += A;
    p.A += A; p.x += A * (W[a] + W[b] + W[c]) / 3; p.z += A * (W[a + 2] + W[b + 2] + W[c + 2]) / 3; p.nx += Nx[t] * A; p.ny += Ny[t] * A; p.nz += Nz[t] * A;
    p.y0 = Math.min(p.y0, W[a + 1], W[b + 1], W[c + 1]); p.y1 = Math.max(p.y1, W[a + 1], W[b + 1], W[c + 1]);
    if (C) { const q = C.offset + I[t * 3] * C.stride; const c3 = p.c; c3[0] += C.array[q] * ck * A; c3[1] += C.array[q + 1] * ck * A; c3[2] += C.array[q + 2] * ck * A; }
  }
function planesOf(n, up, tri, B, C, ck, I, W, Ar, Nx, Ny, Nz, isClay, planes, pid) {
  const planeOf = new Map();
  for (let i = 0; i < n; i++) planeAdd(i, up, tri, B, C, ck, I, W, Ar, Nx, Ny, Nz, isClay, planes, pid, planeOf);
}
function openSide(l, pid, tri, I, W, planes) {
    let i = -1; for (const q of l) { const o = pid[(q / 3) | 0]; let alone = true; for (const r of l) if (r !== q && pid[(r / 3) | 0] === o) alone = false; if (!alone) return;
      i = (q / 3) | 0; const k = q % 3, a = I[tri[i] * 3 + k] * 3, b = I[tri[i] * 3 + (k + 1) % 3] * 3, dx = W[b] - W[a], dz = W[b + 2] - W[a + 2], L = Math.hypot(dx, dz), p = planes[o];
      p.per += Math.hypot(L, W[b + 1] - W[a + 1]); if (L > .5) { const c2 = dx * dx - dz * dz, s2 = 2 * dx * dz, L2 = L * L; p.ax += (c2 * c2 - s2 * s2) / L2; p.az += 2 * c2 * s2 / L2; } }
  }
function openSides(edges, pid, tri, I, W, planes) {
  for (const l of edges.values()) openSide(l, pid, tri, I, W, planes);
}
function roofOrNot(p, def, far, nbh, exact, reach) {
  const wide = 2 * p.A / Math.max(p.per, 1e-3);
  p.roof = exact ? (p.flat ? p.A >= 40 && wide > 2 : p.A >= 6 && wide > .9) && !painted(p.c) : p.flat ? p.A >= 9 && wide > .85 : p.A >= 1.1 && wide > .22;
  if (p.clay && p.flat) p.roof = false;          // (a level piece in tile colour: a ridge or an edge. clay.js gives it the tile's middle colour)
  // shop awnings and canopies (narrow, low, with the building going on above them) are not roofs: they keep their own cloth and colour
  const rc = !far && !nbh && p.roof && reach.get(p.b);
  if (rc && p.y0 - rc[0] < 5.5 && p.y1 < rc[1] - .25 && !(def.homes && def.homes[p.b] === 1) && (p.flat ? wide < 2.2 : p.ny / Math.sqrt(Math.max(1 - p.ny * p.ny, 1e-9)) * (p.y1 - p.y0) < 1.9)) p.roof = false;
  p.th = p.ax || p.az ? Math.atan2(p.az, p.ax) / 4 : 0; p.g = p.id;
}
function houseLook(h, f, def, nbh, exact, real, measured) {
  if (f) { h.small = f[0]; h.big = f[1]; }
  h.x /= h.A; h.z /= h.A;
  let ax = 0, az = 0; for (const p of h.planes) { ax += p.ax; az += p.az; } h.th = Math.atan2(az, ax) / 4;
  const c = [0, 0, 0]; let big = 0, ny = 0; for (const p of h.planes) { for (let k = 0; k < 3; k++) c[k] += p.c[k] * p.A / h.A; ny += p.ny * p.A / h.A; if (p.A > big) { big = p.A; h.best = p; } }
  const home = nbh || (def.homes ? def.homes[h.best.b] === 1 : false);
  const lk = exact ? exactLook(c, h.x, h.z) : pitchedLook(c, h.x, h.z, ny, home || h.A < 260, h.A);
  // a measured, crumpled surface: one low roof, not many small slopes. Its folds are mostly shallow, or its slopes face every way
  // (a real hipped roof has slopes along the building's two directions only)
  let sq = 0, sA = 0; for (const p of h.planes) if (p.ny < .99) { const az = 4 * (Math.atan2(p.nz, p.nx) - h.th); sq += Math.cos(az) * p.A; sA += p.A; } h.square = sA > 0 ? sq / sA : 1; if (h.square < 0) { h.square = -h.square; h.th += Math.PI / 4; }     // (long hips had turned the axis by 45 degrees)
  const facets = h.planes.length > 8 && h.A > 120 && ((h.small || 0) > (h.big || 0) * 1.15 || h.square < .66 && h.planes.length > 20) || ny > .985 && !home && h.A > 120;
  // true tones: slopes marked as clay are clay, whatever else touches them; the others go by their own colour
  if (real) { const n = [0, 0, 0], cl = [0, 0, 0]; let nA = 0, cA = 0, mA = 0, nm = null, cm = null, cmA = 0; h.clay = false;
    for (const p of h.planes) { const m = measured(p.b, p.x, p.z, p.y0); if (p.clay) { cA += p.A; if (m) { cmA += p.A; for (let k = 0; k < 3; k++) cl[k] += m[k] * p.A; } } else { nA += p.A; for (let k = 0; k < 3; k++) n[k] += p.c[k] * p.A; if (m && p.A > mA) { mA = p.A; nm = m; } } }
    if (cmA > 0) cm = cl.map((v) => v / cmA); if (cA) h.clayLook = tileLook(cm); if (nA) h.other = realPitched(nm, n.map((v) => v / nA), h.x, h.z); h.clay = cA > h.A * .4; }
  h.home = home; h.look = real ? (h.clay ? h.clayLook : h.other || h.clayLook) : lk; h.seed = (hash2(Math.round(h.x / 2), Math.round(h.z / 2)) * 499) | 0;
  for (const p of h.planes) {
    p.house = h; p.kind = lk.kind; p.seed = h.seed;
    if (real) { const e = p.clay ? h.clayLook : h.other, k = .95 + .10 * hash2(Math.round(p.nx * 9) + h.seed, Math.round(p.nz * 9) + p.id % 3); p.kind = e.kind; p.col = e.col.map((v) => v * k); continue; }
    if (facets) { const f = h.low || (h.low = flatLook(c, h.x, h.z, false)); p.kind = f.kind; p.col = f.col; p.low = true; p.g = h.best.id; continue; }
    const k = .955 + .09 * hash2(Math.round(p.nx * 9) + h.seed, Math.round(p.nz * 9) + p.id % 3); p.col = lk.col.map((v) => v * k);
  }
}
function joinAt(x, z, id, X0, Z0, gw, gh, cells, last, hu) { const i = ((x - X0) / .9) | 0, j = ((z - Z0) / .9) | 0; if (i < 0 || j < 0 || i >= gw || j >= gh) return; const key = j * gw + i, q = cells[key]; if (q === 0) cells[key] = id + 1; else if (q !== id + 1 && (last[0] !== q || last[1] !== id)) { last[0] = q; last[1] = id; const a = rootOf(hu, q - 1), b = rootOf(hu, id); if (a !== b) hu[a] = b; } }
function joinTriangle(W, a, b, c, k, id, X0, Z0, gw, gh, cells, last, hu) { for (let u = 0; u <= k; u++) for (let v = 0; v <= k - u; v++) { const s = u / k, r = v / k, q = 1 - s - r; joinAt(W[a] * q + W[b] * s + W[c] * r, W[a + 2] * q + W[b + 2] * s + W[c + 2] * r, id, X0, Z0, gw, gh, cells, last, hu); } }
function joinHouses(pit, bounds, X0, Z0, tri, I, W, hu) {
  const gw = Math.ceil((bounds[2] - X0 + 60) / .9) + 1, gh = Math.ceil((bounds[3] - Z0 + 60) / .9) + 1, cells = new Int32Array(pit.length ? gw * gh : 0), last = new Int32Array(2).fill(-1);
    for (const p of pit) for (const i of p.tris) {
      const t = tri[i], a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3, L = Math.max(Math.hypot(W[b] - W[a], W[b + 2] - W[a + 2]), Math.hypot(W[c] - W[a], W[c + 2] - W[a + 2]), Math.hypot(W[c] - W[b], W[c + 2] - W[b + 2])), k = Math.min(40, Math.ceil(L / .8));
      joinTriangle(W, a, b, c, k, p.id, X0, Z0, gw, gh, cells, last, hu);
    }
}
function foldOne(l, planes, pid, tri, I, W, hu, folds) { if (l.length < 2) return; const i = (l[0] / 3) | 0, p = planes[pid[i]], o = planes[pid[(l[1] / 3) | 0]]; if (p === o || !p.roof || !o.roof || p.flat && o.flat) return;
    const d = p.nx * o.nx + p.ny * o.ny + p.nz * o.nz, k = l[0] % 3, a = I[tri[i] * 3 + k] * 3, b = I[tri[i] * 3 + (k + 1) % 3] * 3, L = Math.hypot(W[b] - W[a], W[b + 1] - W[a + 1], W[b + 2] - W[a + 2]), r = rootOf(hu, (p.flat ? o : p).id), f = folds.get(r) || [0, 0]; f[d > .972 ? 0 : 1] += L; folds.set(r, f); }
function foldsOf(edges, planes, pid, tri, I, W, hu, folds) {
  for (const l of edges.values()) foldOne(l, planes, pid, tri, I, W, hu, folds);
}
function topOne(l, planes, pid) { if (l.length < 2) return; let any = false; for (const q of l) { const p = planes[pid[(q / 3) | 0]]; if (p.flat && p.roof) any = true; } if (!any) return; const ids = l.map((q) => planes[pid[(q / 3) | 0]]), f = ids.find((p) => p.flat && p.roof && !p.top && p.A < 90), h = f && ids.find((p) => p.house && !p.low && p.kind < 4)?.house; if (h && !h.clay && f.A < h.A * .45 && f.y0 > h.y0 + .3) { f.top = h; } }
function topsOf(edges, planes, pid) {
  for (const l of edges.values()) topOne(l, planes, pid);
}
function nearOf(roofs, tri, I, W) {
  const G = 4, near = new Map();
  for (const p of roofs) for (const i of p.tris) { const t = tri[i], a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3;
    const x0 = Math.floor(Math.min(W[a], W[b], W[c]) / G), x1 = Math.floor(Math.max(W[a], W[b], W[c]) / G), z0 = Math.floor(Math.min(W[a + 2], W[b + 2], W[c + 2]) / G), z1 = Math.floor(Math.max(W[a + 2], W[b + 2], W[c + 2]) / G);
    if ((x1 - x0 + 1) * (z1 - z0 + 1) > 400) continue;
    for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) { const k = x * 100003 + z, l = near.get(k); if (l) l.push(i); else near.set(k, [i]); } }
  return near;
}
function roofAt(near, pid, tri, I, W, x, z, y, me) { const G = 4; const l = near.get(Math.floor(x / G) * 100003 + Math.floor(z / G)); if (!l) return null; let best = null, bd = .5;
        for (const i of l) { if (pid[i] === me) continue; const t = tri[i], a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3, d = (W[b] - W[a]) * (W[c + 2] - W[a + 2]) - (W[b + 2] - W[a + 2]) * (W[c] - W[a]); if (Math.abs(d) < 1e-5) continue;
          const u = ((x - W[a]) * (W[c + 2] - W[a + 2]) - (z - W[a + 2]) * (W[c] - W[a])) / d, v = ((W[b] - W[a]) * (z - W[a + 2]) - (W[b + 2] - W[a + 2]) * (x - W[a])) / d; if (u < -.002 || v < -.002 || u + v > 1.002) continue;
          const yy = W[a + 1] + u * (W[b + 1] - W[a + 1]) + v * (W[c + 1] - W[a + 1]); if (Math.abs(yy - y) < bd) { bd = Math.abs(yy - y); best = { i, y: yy }; } } return best; }
const fold = (p, o) => p.nx * o.nx + p.ny * o.ny + p.nz * o.nz < .982;
function sideKinds(edges, near, pid, planes, tri, I, W, Nx, Ny, Nz, typ) {
  for (const l of edges.values()) for (const q of l) sideKind(q, l, near, pid, planes, tri, I, W, Nx, Ny, Nz, typ);
}
function sideKind(q, l, near, pid, planes, tri, I, W, Nx, Ny, Nz, typ) {
  const i = (q / 3) | 0, k = q % 3, p = planes[pid[i]]; if (!p.roof || p.flat || p.low) return;
  const t = tri[i], a = I[t * 3 + k] * 3, b = I[t * 3 + (k + 1) % 3] * 3, c = I[t * 3 + (k + 2) % 3] * 3;
  let other = -1, flush = false; for (const r of l) if (r !== q) { const j = (r / 3) | 0; if (pid[j] === p.id) flush = true; else if (planes[pid[j]].roof && other < 0) other = r; }
  if (flush) return;
  const mx = (W[a] + W[b]) / 2, my = (W[a + 1] + W[b + 1]) / 2, mz = (W[a + 2] + W[b + 2]) / 2;
  if (other >= 0) { const j = (other / 3) | 0, o = I[tri[j] * 3 + (other % 3 + 2) % 3] * 3, d = Nx[t] * (W[o] - mx) + Ny[t] * (W[o + 1] - my) + Nz[t] * (W[o + 2] - mz); typ[q] = !fold(p, planes[pid[j]]) ? 0 : d < -.015 ? EDGE.RIDGE : d > .015 ? EDGE.VALLEY : 0; return; }
  // an open side: does another roof go on just past it?
  let ex = W[b] - W[a], ez = W[b + 2] - W[a + 2]; const el = Math.hypot(ex, ez) || 1; let ox = ez / el, oz = -ex / el; if (ox * (W[c] - mx) + oz * (W[c + 2] - mz) > 0) { ox = -ox; oz = -oz; }
  const D = .22, ye = my - (Nx[t] * ox + Nz[t] * oz) * D / Ny[t], hit = roofAt(near, pid, tri, I, W, mx + ox * D, mz + oz * D, ye, p.id);
  if (hit) { typ[q] = !fold(p, planes[pid[hit.i]]) && Math.abs(hit.y - ye) < .12 ? 0 : hit.y < ye - .02 ? EDGE.RIDGE : hit.y > ye + .02 ? EDGE.VALLEY : 0; return; }
  const dy = Math.abs(W[b + 1] - W[a + 1]) / Math.hypot(el, W[b + 1] - W[a + 1]);
  typ[q] = dy < .1 ? (W[c + 1] > my ? EDGE.EAVE : EDGE.RIDGE) : EDGE.RAKE;
}
function notRoof(nt, slot, planes, pid, I, own) {
  for (let t = 0; t < nt; t++) if (slot[t] < 0 || !planes[pid[slot[t]]].roof) for (let k = 0; k < 3; k++) own[I[t * 3 + k]] = -2;
}
function sideCorners(i, t, ty, rf, nv, typ, I, W, Ar, nidx, src, Rf, Re) {
  const A = [0, 1, 2].map((k) => I[t * 3 + k] * 3), len = (a, b) => Math.hypot(W[a] - W[b], W[a + 1] - W[b + 1], W[a + 2] - W[b + 2]), h = [0, 1, 2].map((k) => 2 * Ar[t] / Math.max(1e-3, len(A[k], A[(k + 1) % 3])));
  for (let k = 0; k < 3; k++) {     // corner k: on side k (k,k+1) and side k-1; its height over side k+1
    const d = [0, 1, 2].map((s) => (typ[i * 3 + s] ? (s === (k + 1) % 3 ? clamp(Math.round(h[s] / STEP), 1, 254) : 0) : NO));
    nidx[t * 3 + k] = nv + src.length; src.push(I[t * 3 + k]); Rf.push(...rf); Re.push(...d, ty); }
}
function roofCorners(p, rf, far, nv, tri, typ, I, W, Ar, own, rf0, re0, nidx, src, Rf, Re) {
  const axis = Math.round(((p.low ? p.house.th : p.flat ? p.th : p.house ? p.house.th : 0) % (Math.PI / 2) + Math.PI / 2) % (Math.PI / 2) * 10000);
  for (const i of p.tris) {
    const t = tri[i], ty = typ[i * 3] + 5 * typ[i * 3 + 1] + 25 * typ[i * 3 + 2];
    if (far || p.flat || p.low || ty === 0) {
      const re = p.flat || p.low ? [axis >> 8, axis & 255, 0, 0] : [NO, NO, NO, 0];
      for (let k = 0; k < 3; k++) { const v = I[t * 3 + k];
        if (own[v] === -1 || own[v] === p.id) { own[v] = p.id; rf0.set(rf, v * 4); if (re0) re0.set(re, v * 4); }
        else if (!far) { nidx[t * 3 + k] = nv + src.length; src.push(v); Rf.push(...rf); Re.push(...re); } }
    } else {
      sideCorners(i, t, ty, rf, nv, typ, I, W, Ar, nidx, src, Rf, Re);
    }
  }
}
function softOnes(roofs, tri, vid, nidx, many, Nx, Ny, Nz, Ar) {
  const soft = [];
  const round = new Map(), low = roofs.filter((p) => p.low); for (const p of low) for (const i of p.tris) for (let k = 0; k < 3; k++) { const q = vid[i * 3 + k], l = round.get(q); if (l) l.push(i); else round.set(q, [i]); }
    const done = new Uint8Array(many); for (const p of low) for (const i of p.tris) for (let k = 0; k < 3; k++) { const o = nidx[tri[i] * 3 + k]; if (done[o]) continue; done[o] = 1; let x = 0, y = 0, z = 0; for (const j of round.get(vid[i * 3 + k])) { const t = tri[j]; if (Nx[t] * p.nx + Ny[t] * p.ny + Nz[t] * p.nz > .9) { x += Nx[t] * Ar[t]; y += Ny[t] * Ar[t]; z += Nz[t] * Ar[t]; } } y *= 1.6; const l = Math.hypot(x, y, z) || 1; soft.push(o, x / l, y / l, z / l); }
  return soft;
}
function boundsOf(flats, tri, I, W) {
  let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
  for (const p of flats) for (const i of p.tris) for (let k = 0; k < 3; k++) { const v = I[tri[i] * 3 + k] * 3; x0 = Math.min(x0, W[v]); x1 = Math.max(x1, W[v]); z0 = Math.min(z0, W[v + 2]); z1 = Math.max(z1, W[v + 2]); }
  return [x0, z0, x1, z1];
}
function paintTop(a, b, c, W, { x0, z0, cell, w, h }, topY, top, g) { const ax = (W[a] - x0) / cell - .5, az = (W[a + 2] - z0) / cell - .5, bx = (W[b] - x0) / cell - .5, bz = (W[b + 2] - z0) / cell - .5, cx = (W[c] - x0) / cell - .5, cz = (W[c + 2] - z0) / cell - .5, d = (bx - ax) * (cz - az) - (bz - az) * (cx - ax); if (Math.abs(d) < 1e-7) return;
  const i0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx))), i1 = Math.min(w - 1, Math.floor(Math.max(ax, bx, cx))), j0 = Math.max(0, Math.ceil(Math.min(az, bz, cz))), j1 = Math.min(h - 1, Math.floor(Math.max(az, bz, cz)));
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const u = ((i - ax) * (cz - az) - (j - az) * (cx - ax)) / d, v = ((bx - ax) * (j - az) - (bz - az) * (i - ax)) / d; if (u < -1e-4 || v < -1e-4 || u + v > 1.0001) continue; const o = j * w + i, y = W[a + 1] + u * (W[b + 1] - W[a + 1]) + v * (W[c + 1] - W[a + 1]); if (y > topY[o]) { topY[o] = y; top[o] = g; } } }
function paintObs(a, b, c, W, { x0, z0, cell, w, h }, obs) { const ax = (W[a] - x0) / cell - .5, az = (W[a + 2] - z0) / cell - .5, bx = (W[b] - x0) / cell - .5, bz = (W[b + 2] - z0) / cell - .5, cx = (W[c] - x0) / cell - .5, cz = (W[c + 2] - z0) / cell - .5, d = (bx - ax) * (cz - az) - (bz - az) * (cx - ax); if (Math.abs(d) < 1e-7) return;
  const i0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx))), i1 = Math.min(w - 1, Math.floor(Math.max(ax, bx, cx))), j0 = Math.max(0, Math.ceil(Math.min(az, bz, cz))), j1 = Math.min(h - 1, Math.floor(Math.max(az, bz, cz)));
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const u = ((i - ax) * (cz - az) - (j - az) * (cx - ax)) / d, v = ((bx - ax) * (j - az) - (bz - az) * (i - ax)) / d; if (u < -1e-4 || v < -1e-4 || u + v > 1.0001) continue; const o = j * w + i, y = W[a + 1] + u * (W[b + 1] - W[a + 1]) + v * (W[c + 1] - W[a + 1]); if (y > obs[o]) obs[o] = y; } }
function paintFlats(flats, tri, I, W, Q, topY, top) { for (const p of flats) for (const i of p.tris) { const t = tri[i]; paintTop(I[t * 3] * 3, I[t * 3 + 1] * 3, I[t * 3 + 2] * 3, W, Q, topY, top, p.g); } }
function markAt(x, z, y, { x0, z0, cell, w, h }, obs) { const i = Math.floor((x - x0) / cell), j = Math.floor((z - z0) / cell); if (i >= 0 && j >= 0 && i < w && j < h) { const o = j * w + i; if (y > obs[o]) obs[o] = y; } }
function standOne(t, Ny, slot, pid, flatIds, I, W, Q, obs) { if (Ny[t] < .2 || (slot[t] >= 0 && flatIds.has(pid[slot[t]]))) return; const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3; if (W[a + 1] < 2.2) return;
    paintObs(a, b, c, W, Q, obs); markAt(W[a], W[a + 2], W[a + 1], Q, obs); markAt(W[b], W[b + 2], W[b + 1], Q, obs); markAt(W[c], W[c + 2], W[c + 1], Q, obs); markAt((W[a] + W[b] + W[c]) / 3, (W[a + 2] + W[b + 2] + W[c + 2]) / 3, W[a + 1], Q, obs); }
function standing(nt, Ny, slot, pid, flatIds, I, W, Q, obs) {
  for (let t = 0; t < nt; t++) standOne(t, Ny, slot, pid, flatIds, I, W, Q, obs);
}
function rimSide(i0, i1, j0, j1, ax, az, dx, dz, L2, x0, z0, cell, w, top, g, dist) {
  for (let j = j0; j <= j1; j++) for (let i2 = i0; i2 <= i1; i2++) { const o = j * w + i2; if (top[o] !== g) continue; const x = x0 + (i2 + .5) * cell - ax, z = z0 + (j + .5) * cell - az, s = clamp((x * dx + z * dz) / L2, 0, 1), d = Math.hypot(x - dx * s, z - dz * s); if (d < dist[o]) dist[o] = d; }
}
const aloneIn = (l, q, planes, pid, g) => { let alone = true; for (const r of l) if (r !== q && planes[pid[(r / 3) | 0]].g === g) alone = false; return alone; };
function rimOne(q, l, planes, pid, flatIds, tri, I, W, R, x0, z0, cell, w, h, top, dist) { const p = planes[pid[(q / 3) | 0]]; if (!flatIds.has(p.id)) return; if (!aloneIn(l, q, planes, pid, p.g)) return;
    const i = (q / 3) | 0, k = q % 3, a = I[tri[i] * 3 + k] * 3, b = I[tri[i] * 3 + (k + 1) % 3] * 3, ax = W[a], az = W[a + 2], dx = W[b] - ax, dz = W[b + 2] - az, L2 = dx * dx + dz * dz; if (L2 < 1e-6) return;
    const i0 = Math.max(0, Math.floor((Math.min(ax, ax + dx) - R - x0) / cell)), i1 = Math.min(w - 1, Math.ceil((Math.max(ax, ax + dx) + R - x0) / cell)), j0 = Math.max(0, Math.floor((Math.min(az, az + dz) - R - z0) / cell)), j1 = Math.min(h - 1, Math.ceil((Math.max(az, az + dz) + R - z0) / cell));
    rimSide(i0, i1, j0, j1, ax, az, dx, dz, L2, x0, z0, cell, w, top, p.g, dist); }
function rims(edges, planes, pid, flatIds, tri, I, W, { x0, z0, cell, w, h }, top, dist) {
  const R = 5;
  for (const l of edges.values()) for (const q of l) rimOne(q, l, planes, pid, flatIds, tri, I, W, R, x0, z0, cell, w, h, top, dist);
}
function greyTone(grey, { x0, z0, cell, w, h }, tone) {
  const [gx, gz, gw, gh] = grey.box, sx = grey.w / gw, sz = grey.h / gh; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const x = Math.floor((x0 + (i + .5) * cell - gx) * sx), z = Math.floor((z0 + (j + .5) * cell - gz) * sz); if (x >= 0 && z >= 0 && x < grey.w && z < grey.h) tone[j * w + i] = grey.array[z * grey.w + x]; }
}
function darkSpots(w, h, top, raw, dist) {
  const blobs = new Map(), seen = new Uint8Array(w * h), st = [];
  for (let o = 0; o < w * h; o++) { if (seen[o] || top[o] < 0 || raw[o] > 134) continue; seen[o] = 1; st.length = 0; st.push(o); const cells = [], p = top[o]; let minD = 9;
    while (st.length) { const q = st.pop(); cells.push(q); minD = Math.min(minD, dist[q]); const i = q % w; for (const r of [i > 0 ? q - 1 : -1, i < w - 1 ? q + 1 : -1, q - w, q + w]) if (r >= 0 && r < w * h && !seen[r] && top[r] === p && raw[r] <= 142) { seen[r] = 1; st.push(r); } }
    if (cells.length >= 3 && cells.length < 260 && minD > .5) { (blobs.get(p) || blobs.set(p, []).get(p)).push(cells); } }
  return blobs;
}
function toneRound(s, w, h, i, j) { let a = 0, k = 0; for (let dj = -4; dj <= 4; dj += 2) for (let di = -4; di <= 4; di += 2) { const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= w || jj >= h) continue; const v = s[jj * w + ii]; if (v > 146) { a += v; k++; } } return k ? a / k : 165; }
function liftSpots(s, tone, w, h) {
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const o = j * w + i; if (s[o] > 146) continue; tone[o] = toneRound(s, w, h, i, j); }
}
function toneAndRim(n, rg, tone, top, dist) {
  for (let o = 0; o < n; o++) { rg[o * 2] = tone[o]; rg[o * 2 + 1] = top[o] < 0 ? 0 : Math.round(clamp(dist[o] / 5, 0, 1) * 255); }
}
function freeCells(n, free, top, obs, topY) {
  for (let o = 0; o < n; o++) free[o] = top[o] >= 0 && obs[o] < topY[o] + .1 ? 99 : 0;
}
function stepsDown(w, h, free) {
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const o = j * w + i; if (!free[o]) continue; let v = Math.min(i ? free[o - 1] : 0, j ? free[o - w] : 0) + 1; if (i && j) v = Math.min(v, free[o - w - 1] + 1.41); if (j && i < w - 1) v = Math.min(v, free[o - w + 1] + 1.41); free[o] = Math.min(free[o], v); }
}
function stepsUp(w, h, free) {
  for (let j = h - 1; j >= 0; j--) for (let i = w - 1; i >= 0; i--) { const o = j * w + i; if (!free[o]) continue; let v = Math.min(i < w - 1 ? free[o + 1] : 0, j < h - 1 ? free[o + w] : 0) + 1; if (i < w - 1 && j < h - 1) v = Math.min(v, free[o + w + 1] + 1.41); if (j < h - 1 && i) v = Math.min(v, free[o + w - 1] + 1.41); free[o] = Math.min(free[o], v); }
}
function unitsThere(w, h, top, obs, topY, dist, cell) {
  const isl = new Map(), sn = new Uint8Array(w * h), st = [];
  for (let o = 0; o < w * h; o++) { if (sn[o] || top[o] < 0 || obs[o] < topY[o] + .25 || obs[o] > topY[o] + 7) continue; sn[o] = 1; st.length = 0; st.push(o); let k = 0, edge = false; const p = top[o];
    while (st.length) { const q = st.pop(); k++; if (dist[q] < .45) edge = true; const i = q % w; for (const r of [i > 0 ? q - 1 : -1, i < w - 1 ? q + 1 : -1, q - w, q + w]) if (r >= 0 && r < w * h && !sn[r] && top[r] === p && obs[r] > topY[r] + .25) { sn[r] = 1; st.push(r); } }
    if (k < 500 && !edge) { const v = isl.get(p) || [0, 0]; v[0]++; v[1] += k * cell * cell; isl.set(p, v); } }
  return isl;
}
function kitPlaces(nk2, pos, inv, quant, Kp) {
  let over = false;
  for (let i = 0; i < nk2; i++) { const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2]; for (let k = 0; k < 3; k++) { const v = inv[k] * x + inv[k + 4] * y + inv[k + 8] * z + inv[k + 12]; Kp[i * 3 + k] = v; if (quant && Math.abs(v) > 1) over = true; } }
  return over;
}
function kitPosition(nk2, arr, o, st, Kp, plain, mx) {
  for (let i = 0; i < nk2; i++) for (let k = 0; k < 3; k++) arr[(o + i) * st + k] = plain ? Kp[i * 3 + k] : Math.round(Kp[i * 3 + k] * mx);
}
function kitNormal(nk2, arr, o, st, rot, nrm, one) {
  for (let i = 0; i < nk2; i++) { const x = nrm[i * 3], y = nrm[i * 3 + 1], z = nrm[i * 3 + 2]; for (let k = 0; k < 3; k++) arr[(o + i) * st + k] = Math.round((rot[k * 3] * x + rot[k * 3 + 1] * y + rot[k * 3 + 2] * z) * one); }
}
function kitBuilding(nk2, arr, o, st, b) {
  for (let i = 0; i < nk2; i++) arr[(o + i) * st] = b[i];
}
function kitShade(nk2, arr, o, st, s, one) {
  for (let i = 0; i < nk2; i++) for (let k = 0; k < s; k++) arr[(o + i) * st + k] = one;
}
function kitColour(nk2, arr, o, st, s, rf, one) {
  for (let i = 0; i < nk2; i++) for (let k = 0; k < s; k++) arr[(o + i) * st + k] = k < 3 ? Math.round((rf[i * 4 + k] / 255) ** 2 * one) : one;
}
function softNormal(soft, arr, st, rot, one) {
  for (let i = 0; i < soft.length; i += 4) for (let k = 0; k < 3; k++) arr[soft[i] * st + k] = Math.round((rot[k * 3] * soft[i + 1] + rot[k * 3 + 1] * soft[i + 2] + rot[k * 3 + 2] * soft[i + 3]) * one);
}
function kitIndex(index, from, idx, nv, add) { for (let i = 0; i < idx.length; i++) index[from + i] = idx[i] + nv + add; }
function highest(pos) { let top = -1e9; for (let i = 1; i < pos.length; i += 3) top = Math.max(top, pos[i]); return top; }
export function buildRoofs(msg) {
  const { def, meshes, grey } = msg, glass = {}, out = { meshes: [], tex: null, stats: { roofs: 0, kit: 0, tris: 0, houses: 0 } };
  const far = !!def.horizon, nbh = !!def.neighborhood, exact = !!def.exact;      // exact: a building modelled by hand. Its own colours stay, and no equipment is added.
  // real: [building, x, z, y, r, g, b, ...] measured roof planes of this tile (true colours x 1000); every one looks for its own plane
  const real = exact && msg.real ? new Map() : null; if (real) for (let i = 0; i + 6 < msg.real.length; i += 7) { const b = msg.real[i], l = real.get(b), m = [msg.real[i + 4] / 1000, msg.real[i + 5] / 1000, msg.real[i + 6] / 1000], e = [msg.real[i + 1], msg.real[i + 2], msg.real[i + 3], lum(m) < .4 ? [m[0], m[1] * 1.05, m[2] * .95] : m]; if (l)      // (the photo's middle greys are a little purple: asphalt .131 .120 .137, concrete .325 .306 .308)
      l.push(e); else real.set(b, [e]); }
  const measured = (b, x, z, y) => { let best = null, bd = 2.2; for (const e of real.get(b) || []) { const d = Math.hypot(e[0] - x, e[1] - z) + 1.5 * Math.abs(e[2] - y); if (d < bd) { bd = d; best = e[3]; } } return best; };
  const tileSeed = [...String(def.id)].reduce((h, ch) => Math.imul(h ^ ch.charCodeAt(0), 16777619), 2166136261);
  let kitDone = false;
  for (const g of msg.glassMeshes || []) glassArea(g, glass);
  for (const m of meshes) {
    const P = m.attrs.position, N = m.attrs.normal, C = m.attrs.color, B = m.attrs._building, clay = m.attrs.v2clay, I = m.index, e = m.matrix, nv = P.count, nt = I.length / 3;
    const pk = P.normalized ? 1 / (P.array instanceof Int8Array ? 127 : P.array instanceof Int16Array ? 32767 : 1) : 1, nk = N.normalized ? 1 / (N.array instanceof Int8Array ? 127 : 32767) : 1;
    const ck = C ? (C.normalized ? 1 / (C.array instanceof Uint8Array ? 255 : 65535) : 1) : 0;
    const det = Math.cbrt(Math.abs(e[0] * (e[5] * e[10] - e[6] * e[9]) - e[4] * (e[1] * e[10] - e[2] * e[9]) + e[8] * (e[1] * e[6] - e[2] * e[5]))) || 1;
    const { W, NY } = toWorld(P, N, e, pk, nk / det, nv);
    // ── 1. roof triangles ──
    const tri = [], Nx = new Float32Array(nt), Ny = new Float32Array(nt), Nz = new Float32Array(nt), Ar = new Float32Array(nt), slot = new Int32Array(nt).fill(-1), isClay = new Uint8Array(real ? nt : 0);
    const reach = new Map();       // building -> its lowest and highest point
    const wallOf = new Map();      // building -> [area, r, g, b] of its walls
    roofTriangles(nt, I, W, NY, B, C, ck, clay, exact, !!real, Nx, Ny, Nz, Ar, slot, isClay, reach, wallOf, tri);
    const n = tri.length;
    // weld the corners (2 cm)
    const weld = new Map(), vid = new Int32Array(n * 3);
    const X0 = def.bounds[0] - 60, Z0 = def.bounds[1] - 60;
    weldCorners(n, I, tri, W, X0, Z0, weld, vid);
    const nw = weld.size, edges = new Map();
    sidesOf(n, nw, vid, edges);
    // planes: neighbours that lie in one plane
    const up = joinPlanes(n, edges, tri, Nx, Ny, Nz);
    const planes = [], pid = new Int32Array(n); planesOf(n, up, tri, B, C, ck, I, W, Ar, Nx, Ny, Nz, isClay, planes, pid);
    for (const p of planes) { p.x /= p.A; p.z /= p.A; const l = Math.hypot(p.nx, p.ny, p.nz); p.nx /= l; p.ny /= l; p.nz /= l; p.c = p.c.map((v) => v / p.A); p.flat = p.ny > .9985; p.clay = p.clay > p.A / 2; }
    // open sides: length of the outline, and the building's main direction from it (fourfold, weighted by length)
    openSides(edges, pid, tri, I, W, planes);
    const roofs = []; for (const p of planes) { roofOrNot(p, def, far, nbh, exact, reach); if (p.roof) roofs.push(p); }
    out.stats.roofs += roofs.length;
    // ── 2. houses: pitched planes that touch or overlap on the map are one roof ──
    const pit = roofs.filter((p) => !p.flat), hu = oneToN(planes.length), hroot = (i) => rootOf(hu, i);
    joinHouses(pit, def.bounds, X0, Z0, tri, I, W, hu);
    const houses = new Map(), folds = new Map();
    foldsOf(edges, planes, pid, tri, I, W, hu, folds);
    for (const p of pit) { const r = hroot(p.id); let h = houses.get(r); if (!h) houses.set(r, h = { planes: [], A: 0, x: 0, z: 0, best: null, y1: -1e9, y0: 1e9 }); h.planes.push(p); h.A += p.A; h.x += p.x * p.A; h.z += p.z * p.A; h.y1 = Math.max(h.y1, p.y1); h.y0 = Math.min(h.y0, p.y0); }
    for (const [r, h] of houses) houseLook(h, folds.get(r), def, nbh, exact, real, measured);
    out.stats.houses += houses.size;
    // a small level piece that meets the slopes of a house (the cut-off top of a hipped roof) has the house's own roof
    topsOf(edges, planes, pid);
    // garages: tall enough, big, and no glass at all
    const deckOf = (p) => { const w = wallOf.get(p.b); return !nbh && !far && !exact && p.A > 900 && p.y0 > 5.5 && w && w[0] > 500 && (glass[p.b] || 0) < w[0] * .012; };
    for (const p of roofs) if (p.top) { p.house = p.top; p.kind = p.top.look.kind; p.col = p.top.look.col; p.seed = p.top.seed; } else if (p.flat) { p.deck = deckOf(p); const f = real ? realFlat(measured(p.b, p.x, p.z, p.y0), p.c, p.x, p.z) : flatLook(p.c, p.x, p.z, p.deck); p.kind = f.kind; p.col = f.col; p.seed = (hash2(Math.round(p.x / 3), Math.round(p.z / 3)) * 499) | 0; }

    if (msg.planes) (out.planes ||= []).push(...planes.map((p) => ({ b: p.b, x: p.x, z: p.z, y: p.y0, A: p.A, flat: p.flat, roof: !!p.roof, clay: p.clay, c: p.c, k: p.kind, col: p.col, h: p.house ? p.house.best.id : -1, tri: p.tris.map((i) => [0, 1, 2].flatMap((k) => { const v = I[tri[i] * 3 + k] * 3; return [W[v], W[v + 2], W[v + 1]]; })) })));
    if (msg.debug) (out.debug ||= []).push(...[...houses.values()].map((h) => ({ home: h.home, y0: h.y0, y1: h.y1, reach: reach.get(h.best.b), run: h.best.ny / Math.sqrt(1 - h.best.ny ** 2 + 1e-9) * (h.best.y1 - h.best.y0), x: h.x, z: h.z, A: h.A, n: h.planes.length, sq: h.square, small: h.small, big: h.big, k: h.low ? h.low.kind : h.look.kind, col: h.low ? h.low.col : h.look.col, pitched: true })), ...roofs.filter((p) => p.flat && !p.top).map((p) => ({ x: p.x, z: p.z, y: p.y0, A: p.A, k: p.kind, col: p.col })));
    // ── 3. what each side of a pitched triangle is ──
    const typ = new Uint8Array(n * 3);
    if (!far && pit.length) sideKinds(edges, nearOf(roofs, tri, I, W), pid, planes, tri, I, W, Nx, Ny, Nz, typ);

    // ── 4. new corners for the roof triangles ──
    const own = new Int32Array(nv).fill(-1); // -1 free, -2 used by something that is not a roof, else plane id
    notRoof(nt, slot, planes, pid, I, own);
    const src = [], nidx = new Uint32Array(I.length); nidx.set(I);
    const Rf = [], Re = [];                    // of the added corners
    const rf0 = new Uint8Array(nv * 4), re0 = far ? null : new Uint8Array(nv * 4);
    const code = (p) => [...p.col.map((v) => clamp(Math.round(Math.sqrt(Math.max(v, 0)) * 255), 0, 255)), p.kind + 16 * (p.seed % 16)];
    for (const p of roofs) roofCorners(p, code(p), far, nv, tri, typ, I, W, Ar, own, rf0, re0, nidx, src, Rf, Re);

    // the crumpled ones: light them as one soft surface (corner normals averaged over folds under 26 degrees)
    const soft = far ? [] : softOnes(roofs, tri, vid, nidx, nv + src.length, Nx, Ny, Nz, Ar);

    // ── 5. the flat roofs as a grid: tone, distance to the edge, and room for equipment ──
    const kit = { pos: [], nrm: [], rf: [], re: [], b: [], idx: [] };
    function flatWork(flats) {
      let [x0, z0, x1, z1] = boundsOf(flats, tri, I, W);
      x0 -= 1.3; z0 -= 1.3; x1 += 1.3; z1 += 1.3;
      const cell = Math.max(CELL, Math.sqrt((x1 - x0) * (z1 - z0) / 360000)), w = Math.ceil((x1 - x0) / cell / 2) * 2, h = Math.ceil((z1 - z0) / cell), top = new Int32Array(w * h).fill(-1), topY = new Float32Array(w * h).fill(-1e9), obs = new Float32Array(w * h).fill(-1e9), dist = new Float32Array(w * h).fill(5);
      const flatIds = new Set(flats.map((p) => p.id)), Q = { x0, z0, cell, w, h };
      paintFlats(flats, tri, I, W, Q, topY, top);
      // everything else that stands on a roof
      standing(nt, Ny, slot, pid, flatIds, I, W, Q, obs);
      // the true distance to the outline, for each roof's own cells
      rims(edges, planes, pid, flatIds, tri, I, W, Q, top, dist);
      // the measured tone: its dark spots are the shadows of units in the photo. They say where units stand; on the roof itself they are lifted out.
      const tone = new Uint8Array(w * h).fill(180);
      if (grey) greyTone(grey, Q, tone);
      const blobs = darkSpots(w, h, top, tone.slice(), dist);
      // lift the spots: each dark cell takes the median-ish tone round it (two passes of a wide mean of the not-dark cells)
      for (let pass = 0; pass < 2; pass++) liftSpots(tone.slice(), tone, w, h);
      const rg = new Uint8Array(w * h * 2 + 0);
      toneAndRim(w * h, rg, tone, top, dist);
      out.tex = { array: rg, w, h, box: [x0, z0, w * cell, h * cell] };
      // free room: steps to the nearest cell that is not open roof
      const free = new Float32Array(w * h);
      freeCells(w * h, free, top, obs, topY); stepsDown(w, h, free); stepsUp(w, h, free);
      // units the model already has: small islands standing on the roof (one that touches the edge is a piece of the rim, not a unit)
      const isl = unitsThere(w, h, top, obs, topY, dist, cell);
      if (!exact) for (const p of flats) if (p.flat && !p.low && !p.top && p.A >= 45 && p.y0 > 2.6) flatKit(p, { x0, z0, w, h, cell, top, topY, free, dist, rg }, blobs.get(p.id) || [], isl.get(p.id) || [0, 0]);
    }

    // ── 6. equipment ──
    // a box: middle of its foot (x,y,z), two directions on the ground (or on the slope) and up; half sizes a, b; height h
    function face(p0, u, v, n, lu, lv, rf, pat, cellSize, seed, bid) {   // p0 a corner, u x v = n
      const o = kit.pos.length / 3; for (const [s, t] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { for (let k = 0; k < 3; k++) { kit.pos.push(p0[k] + u[k] * lu * s + v[k] * lv * t); } kit.nrm.push(...n); kit.rf.push(...rf); if (pat === PAT.FAN) kit.re.push(Math.min(25, Math.max(1, Math.round(lu / cellSize))) * s * 10, Math.min(25, Math.max(1, Math.round(lv / cellSize))) * t * 10, clamp(Math.round(cellSize * 50), 1, 255), pat + 16 * (seed % 16));
      else kit.re.push(clamp(Math.round(lu * s * 10), 0, 255), clamp(Math.round(lv * t * 10), 0, 255), clamp(Math.round(cellSize * 50), 1, 255), pat + 16 * (seed % 16)); kit.b.push(bid); }
      kit.idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
    }
    const rfOf = (c, kind) => [...c.map((v) => clamp(Math.round(Math.sqrt(Math.max(0, v)) * 255), 0, 255)), kind];
    function box(x, y, z, ex, ez, up3, a, b, h, o) {   // o: {top, side, topPat, topCell, sidePat, sideCell, endPat, seed, b, kind, noTop}
      const ey = up3, neg = (v) => [-v[0], -v[1], -v[2]], at3 = (s, t, r) => [x + ex[0] * s + ez[0] * t + ey[0] * r, y + ex[1] * s + ez[1] * t + ey[1] * r, z + ex[2] * s + ez[2] * t + ey[2] * r];
      const S = rfOf(o.side, KIND.KIT), T = rfOf(o.top || o.side, o.kind || KIND.KIT), sp = o.sidePat || PAT.PLAIN, ep = o.endPat || sp;
      // ex, up, ez are right handed the way (ex x ez = -up): faces run counter-clockwise from outside
      face(at3(-a, b, 0), ex, ey, ez, 2 * a, h, S, sp, o.sideCell || 1, o.seed, o.b); face(at3(a, -b, 0), neg(ex), ey, neg(ez), 2 * a, h, S, sp, o.sideCell || 1, o.seed, o.b);
      face(at3(a, b, 0), neg(ez), ey, ex, 2 * b, h, S, ep, o.sideCell || 1, o.seed, o.b); face(at3(-a, -b, 0), ez, ey, neg(ex), 2 * b, h, S, ep, o.sideCell || 1, o.seed, o.b);
      if (!o.noTop) face(at3(-a, b, h), ex, neg(ez), ey, 2 * a, 2 * b, T, o.topPat || PAT.PLAIN, o.topCell || 1, o.seed, o.b);
    }
    function drum(x, y, z, r, h, c, seed, bid, sides = 6, topC) {
      const rf = rfOf(c, KIND.KIT), o = kit.pos.length / 3, re = [0, 0, 50, PAT.PLAIN + 16 * (seed % 16)];
      for (let i = 0; i < sides; i++) { const t0 = i / sides * 6.28318, t1 = (i + 1) / sides * 6.28318, tm = (t0 + t1) / 2, q = kit.pos.length / 3; for (const [t, yy] of [[t0, 0], [t1, 0], [t1, h], [t0, h]]) { kit.pos.push(x + Math.cos(t) * r, y + yy, z - Math.sin(t) * r); kit.nrm.push(Math.cos(tm), 0, -Math.sin(tm)); kit.rf.push(...rf); kit.re.push(...re); kit.b.push(bid); } kit.idx.push(q, q + 1, q + 2, q, q + 2, q + 3); }
      const t = kit.pos.length / 3, rt = rfOf(topC || c, KIND.KIT); for (let i = 0; i < sides; i++) { const a = i / sides * 6.28318; kit.pos.push(x + Math.cos(a) * r, y + h, z - Math.sin(a) * r); kit.nrm.push(0, 1, 0); kit.rf.push(...rt); kit.re.push(...re); kit.b.push(bid); } for (let i = 1; i < sides - 1; i++) kit.idx.push(t, t + i, t + i + 1);
    }

    function flatKit(p, g, blobs, [nIsl, aIsl]) {
      if (nIsl >= 3 && nIsl > p.A / 300 || aIsl > p.A * .05) return;          // this roof has its own units already
      const r = rng(tileSeed ^ Math.round(p.x * 7) ^ Math.imul(Math.round(p.z * 7), 7919)), th = p.th, ca = Math.cos(th), sa = Math.sin(th), Y = p.y0, bid = p.b, up3 = [0, 1, 0];
      const EX = [ca, 0, sa], EZ = [-sa, 0, ca];                    // building axes: a along EX, b along EZ   (EX x EZ = -up)
      const toA = (x, z) => [x * ca + z * sa, -x * sa + z * ca], toW = (a, b) => [a * ca - b * sa, a * sa + b * ca];
      let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9; for (const i of p.tris) for (let k = 0; k < 3; k++) { const v = I[tri[i] * 3 + k] * 3, [a, b] = toA(W[v], W[v + 2]); a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); }
      const put = [];
      const room = (a, b) => { const [x, z] = toW(a, b), i = Math.floor((x - g.x0) / g.cell), j = Math.floor((z - g.z0) / g.cell); if (i < 0 || j < 0 || i >= g.w || j >= g.h) return 0; const o = j * g.w + i; return g.top[o] === p.id ? Math.min(g.free[o] * g.cell, g.dist[o] + .2) : 0; };
      const fits = (a, b, ha, hb, edge, gap = .5) => { for (const s of [-1, 0, 1]) for (const t of [-1, 0, 1]) if (room(a + ha * s, b + hb * t) < edge) return false; const na = Math.ceil(ha / .8), nb = Math.ceil(hb / .8); if (na > 1 || nb > 1) for (let i = -na; i <= na; i++) for (let j = -nb; j <= nb; j++) if (room(a + ha * i / na, b + hb * j / nb) < edge * .8) return false;
        for (const q of put) if (Math.abs(a - q[0]) < ha + q[2] + gap && Math.abs(b - q[1]) < hb + q[3] + gap) return false; return true; };
      const keep = (a, b, ha, hb) => put.push([a, b, ha, hb]);
      // darken (or lighten) the roof's own tone picture in a rectangle: dirt under units, paving pads (no geometry that could flicker)
      const stamp = (a, b, ha, hb, k) => { const [x, z] = toW(a, b), R = Math.hypot(ha, hb) + g.cell, i0 = Math.max(0, Math.floor((x - R - g.x0) / g.cell)), i1 = Math.min(g.w - 1, Math.floor((x + R - g.x0) / g.cell)), j0 = Math.max(0, Math.floor((z - R - g.z0) / g.cell)), j1 = Math.min(g.h - 1, Math.floor((z + R - g.z0) / g.cell));
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const o = j * g.w + i; if (g.top[o] !== p.id) continue; const [aa, bb] = toA(g.x0 + (i + .5) * g.cell, g.z0 + (j + .5) * g.cell), e = Math.min(ha - Math.abs(aa - a), hb - Math.abs(bb - b)) / g.cell + .5; if (e > 0) g.rg[o * 2] = Math.max(60, g.rg[o * 2] * (1 + (k - 1) * Math.min(1, e))); } };
      const seed = () => (r() * 4000) | 0;
      const wallC = (() => { const w = wallOf.get(bid); return w && w[0] > 1 ? [w[1] / w[0], w[2] / w[0], w[3] / w[0]].map((v) => clamp(v * .85, .02, .12)) : [.07, .068, .064]; })();
      const TONE = r() < .5 ? [.094, .093, .088] : r() < .6 ? [.108, .102, .088] : [.070, .073, .076];
      const S2 = r() < .5 ? 1 : 0;                                   // which way the long sides of units lie
      const obj = (a, b, y, ha, hb, h, o) => { const [x, z] = toW(a, b); box(x, Y + y, z, EX, EZ, up3, ha, hb, h, { seed: seed(), b: bid, ...o }); };
      // a rooftop package unit: curb, body with louvred sides, fans on top, an intake hood
      const rtu = (a, b, L, Wd, H, turn) => { const k = .92 + .16 * r(), c = TONE.map((v) => v * k), ha = turn ? Wd / 2 : L / 2, hb = turn ? L / 2 : Wd / 2;
        obj(a, b, 0, ha - .08, hb - .08, .3, { side: [.030, .030, .030], noTop: true }); obj(a, b, .3, ha, hb, H, { side: c, top: c.map((v) => v * 1.05), topPat: PAT.FAN, topCell: Math.max(.8, Math.min(Wd, L / Math.max(1, Math.round(L / Wd)))), sidePat: turn ? PAT.PLAIN : PAT.LOUVER, endPat: turn ? PAT.LOUVER : PAT.PLAIN });
        const hs = r() < .5 ? -1 : 1, hd = .42; if (L > 1.7) obj(a + (turn ? 0 : hs * (ha + hd / 2)), b + (turn ? hs * (hb + hd / 2) : 0), .3 + H * .35, turn ? ha * .72 : hd / 2, turn ? hd / 2 : hb * .72, H * .5, { side: c.map((v) => v * .9), sidePat: PAT.PLAIN });
        keep(a, b, ha + .4, hb + .4); };
      const ac = (a, b, k) => { obj(a, b, .12, .43, .43, .86 * k, { side: [.052, .054, .055], top: [.078, .080, .080], topPat: PAT.FAN, topCell: .86, sidePat: PAT.LOUVER }); };
      const pipe = (a, b) => { const [x, z] = toW(a, b); drum(x, Y, z, .07 + .05 * r(), .35 + .4 * r(), [.070, .070, .068], 1, bid, 5); };
      const cap = (a, b) => { const [x, z] = toW(a, b), s = .32 + .16 * r(); drum(x, Y, z, s * .62, .38, [.075, .076, .076], 1, bid, 6); drum(x, Y + .38, z, s, .22, [.100, .102, .102], 1, bid, 6); keep(a, b, s, s); };
      const spot = (ha, hb, edge, gap, tries = 14) => { for (let k = 0; k < tries; k++) { const a = a0 + (a1 - a0) * r(), b = b0 + (b1 - b0) * r(); if (fits(a, b, ha, hb, edge, gap)) return [a, b]; } return null; };
      const big = p.A, tall = Y > 24, multi = !nbh && def.homes ? def.homes[bid] === 2 : false, home = nbh || (def.homes ? def.homes[bid] === 1 : false);
      out.stats.kit++;
      if (home && big < 260) { for (let k = 0, m2 = 1 + (r() * 3 | 0); k < m2; k++) { const q = spot(.15, .15, .7, .5); if (q) { pipe(...q); keep(...q, .1, .1); } } if (big > 70 && r() < .6) { const q = spot(.5, .5, 1, .5); if (q) { ac(q[0], q[1], .9); keep(...q, .5, .5); } } return; }
      let up1 = null;                                                    // the stair house, if there is one
      if (p.deck) { if (nIsl < 1 && big > 1200) { const q = spot(2.6, 1.6, .5, 1, 60); if (q) stair(...q); } return; }
      // a. the way up: a stair or lift house, from 3 floors
      if (Y > 8 && big > 260 && nIsl < 1) { const q = spot(2.7, 1.7, 2, 1, 30); if (q) stair(...q); if (big > 1500) { const s = spot(2.7, 1.7, 3, 8, 30); if (s) stair(...s); } }
      function stair(a, b) { const t = r() < .5, ha = t ? 1.5 : 2.6, hb = t ? 2.6 : 1.5; obj(a, b, 0, ha, hb, 2.7, { side: wallC, noTop: true, sidePat: PAT.PLAIN, endPat: PAT.DOOR }); obj(a, b, 2.7, ha + .14, hb + .14, .2, { side: [.10, .10, .097], top: p.col.map((v) => v * .92) }); keep(a, b, ha + .5, hb + .5); up1 ||= put[put.length - 1]; }
      // b. tall buildings: a screened machine room with cooling fans
      if (tall && big > 420 && nIsl < 2) { const ha = Math.min(7, (a1 - a0) * .17), hb = Math.min(4.5, (b1 - b0) * .17); if (ha > 1.8 && hb > 1.8) { const q = fits((a0 + a1) / 2, (b0 + b1) / 2, ha, hb, 2) ? [(a0 + a1) / 2, (b0 + b1) / 2] : spot(ha, hb, 2, 1, 40); if (q) { obj(q[0], q[1], 0, ha, hb, 3.1, { side: [.058, .060, .062], top: [.050, .051, .052], sidePat: PAT.LOUVER, topPat: PAT.FAN, topCell: Math.min(2.6, 2 * hb), sideCell: 1 }); keep(q[0], q[1], ha + .8, hb + .8); } } }
      // c. units where the photo shows their shadows
      let units = 0; const cap2 = Math.max(4, big / 45);
      for (const cells of blobs.sort((a, b) => b.length - a.length)) { if (units >= cap2) break; let m0 = 1e9, m1 = -1e9, n0 = 1e9, n1 = -1e9; for (const o of cells) { const [a, b] = toA(g.x0 + (o % g.w + .5) * g.cell, g.z0 + (Math.floor(o / g.w) + .5) * g.cell); m0 = Math.min(m0, a); m1 = Math.max(m1, a); n0 = Math.min(n0, b); n1 = Math.max(n1, b); }
        const da = m1 - m0 + .4, db = n1 - n0 + .4, a = (m0 + m1) / 2, b = (n0 + n1) / 2, long = Math.max(da, db), wide = Math.min(da, db); if (cells.length * g.cell * g.cell < .35 * da * db && long > 6) continue;
        const turn = db > da, Wd = clamp(wide, .9, 2.3), step = Wd > 1.5 ? 3.6 : Wd + .35, k = Math.max(1, Math.min(9, Math.round(long / step))), L = clamp(long / k - .35, .9, 3.2);
        for (let i = 0; i < k; i++) { const s = (i - (k - 1) / 2) * long / k, aa = a + (turn ? 0 : s), bb = b + (turn ? s : 0); if (!fits(aa, bb, turn ? Wd / 2 : L / 2, turn ? L / 2 : Wd / 2, .7, .15)) continue; if (L < 1.35 && Wd < 1.35) { ac(aa, bb, 1); keep(aa, bb, .45, .45); } else { rtu(aa, bb, Math.max(L, Wd), Math.min(L, Wd), 1.05 + .5 * r(), turn === (L >= Wd)); const q = put[put.length - 1]; q[2] -= .35; q[3] -= .35; } units++; } }
      // d. roofs without any: apartments get ranks of small condensers, the others scattered package units
      const want = Math.round(clamp(multi ? big / 70 : big / 210, 1, multi ? 60 : 34)), lack = want - units - nIsl;
      if (lack > 0) {
        if (multi && big > 160) { let left = lack; for (let bank = 0; bank < 9 && left > 0; bank++) { const cols = Math.min(left, 4 + (r() * 6 | 0)), rows = r() < .6 ? 2 : 1, turn = S2, ha = (turn ? rows : cols) * .56, hb = (turn ? cols : rows) * .56, q = spot(ha, hb, 1.5, 1.2, 24); if (!q) continue;
          for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) { if (r() < .06) continue; const s = (i - (cols - 1) / 2) * 1.1, t = (j - (rows - 1) / 2) * 1.15; ac(q[0] + (turn ? t : s), q[1] + (turn ? s : t), .92 + .12 * r()); left--; } keep(q[0], q[1], ha, hb); } }
        else for (let k = 0; k < lack; k++) { const L = 1.9 + 2.2 * r() * r() + (big > 2500 ? .9 : 0), Wd = L * (.52 + .16 * r()), q = spot(S2 ? Wd / 2 : L / 2, S2 ? L / 2 : Wd / 2, 2, 2.2, 16); if (q) rtu(q[0], q[1], L, Wd, 1 + .55 * r(), !!S2); }
      }
      // e. a duct from some units, and paving pads to the stair
      for (const q of put.slice(0, 40)) if (!multi && q[2] > .9 && r() < .34) { const along = r() < .5, dir = r() < .5 ? -1 : 1, L = 2.5 + 5 * r(), a = q[0] + (along ? dir * (q[2] - .3 + L / 2) : 0), b = q[1] + (along ? 0 : dir * (q[3] - .3 + L / 2)); let ok = true; const ha = along ? L / 2 : .28, hb = along ? .28 : L / 2; for (const s of [-1, 0, 1]) if (room(a + (along ? s * ha : 0), b + (along ? 0 : s * hb)) < 1.2) ok = false; if (ok) for (const o of put) if (o !== q && Math.abs(a - o[0]) < ha + o[2] + .1 && Math.abs(b - o[1]) < hb + o[3] + .1) ok = false; if (!ok) continue; obj(a, b, .28, ha, hb, .46, { side: [.088, .091, .093], top: [.098, .101, .103], topPat: PAT.DUCT, sidePat: PAT.DUCT }); keep(a, b, ha, hb); }
      // dirt round every unit, a stain where its water runs, and a line of pads from the way up to the first units
      for (const q of put) if (q[2] * q[3] > .3) { stamp(q[0], q[1], q[2] + .35, q[3] + .35, .80); if (r() < .4) { const L = 1.2 + 3.5 * r(), d = r() < .5 ? -1 : 1; if (r() < .5) stamp(q[0] + d * (q[2] + L / 2), q[1], L / 2, .35, .80); else stamp(q[0], q[1] + d * (q[3] + L / 2), .35, L / 2, .80); } }
      if (up1) { const near = put.filter((q) => q !== up1 && q[2] > .8).sort((m, n) => Math.abs(m[0] - up1[0]) + Math.abs(m[1] - up1[1]) - Math.abs(n[0] - up1[0]) - Math.abs(n[1] - up1[1])); let a = up1[0], b = up1[1]; for (const q of near.slice(0, 5)) { const c = q[0], d = q[1] + (q[1] > b ? -1 : 1) * (q[3] + .5); stamp((a + c) / 2, b, Math.abs(a - c) / 2 + .32, .32, .70); stamp(c, (b + d) / 2, .32, Math.abs(b - d) / 2 + .32, .70); a = c; b = d; } }
      // f. skylights in rows on low wide roofs, sun panels on some
      const low = Y < 11 && big > 420 && !multi;
      if (low && r() < .30) { const da = 6 + 4 * r(), db = 7 + 5 * r(); let k = 0; for (let a = a0 + 4; a < a1 - 3 && k < 40; a += da) for (let b = b0 + 4; b < b1 - 3 && k < 40; b += db) if (fits(a, b, .65, 1.25, 1.5, .5)) { obj(a, b, 0, .65, 1.25, .34, { side: [.080, .080, .078], top: [.030, .042, .046], topPat: PAT.SKYLIGHT, kind: KIND.KITGLASS }); keep(a, b, .65, 1.25); k++; } }
      else if (big > 500 && Y < 30 && r() < .16) { // rows of tilted panels, facing the side nearest south
        const south = toA(0, 1), useB = Math.abs(south[1]) > Math.abs(south[0]), sg = Math.sign(useB ? south[1] : south[0]) || 1, rows = 3 + (r() * 6 | 0), len = Math.min(useB ? a1 - a0 : b1 - b0, 24) * .42, q = spot(useB ? len : rows * .95, useB ? rows * .95 : len, 1.6, .6, 40);
        if (q) { const tilt = .17, ct = Math.cos(tilt), stt = Math.sin(tilt); for (let i = 0; i < rows; i++) { const s = (i - (rows - 1) / 2) * 1.9, [x, z] = toW(q[0] + (useB ? 0 : s), q[1] + (useB ? s : 0)); const D = useB ? [EZ[0] * sg, 0, EZ[2] * sg] : [EX[0] * sg, 0, EX[2] * sg];   // the way the panels face
            const V = [D[0] * ct, -stt, D[2] * ct], Nn = [D[0] * stt, ct, D[2] * stt], Ux = [D[2], 0, -D[0]];  // Ux x V = -Nn
            box(x, Y + .42, z, Ux, V, Nn, len, .84, .05, { side: [.05, .05, .052], top: [.0075, .0100, .0170], topPat: PAT.SOLAR, kind: KIND.KITGLASS, seed: seed(), b: bid }); } keep(q[0], q[1], useB ? len : rows * .95, useB ? rows * .95 : len); } }
      // g. exhaust fans and pipes everywhere
      for (let k = 0, m2 = clamp(big / 240, 1, 14); k < m2; k++) { const q = spot(.5, .5, 1, .5, 8); if (q) cap(...q); }
      for (let k = 0, m2 = clamp(big / 110, 2, 26); k < m2; k++) { const q = spot(.12, .12, .8, .25, 6); if (q) pipe(...q); }
    }

    function houseKit(h) {
      const r = rng(Math.imul(Math.round(h.x), 7349) ^ Math.imul(Math.round(h.z), 9151)), pl = h.planes.filter((p) => p.A > 9 && p.ny > .6 && p.ny < .995 && !p.low).sort((a, b) => b.A - a.A); if (!pl.length || h.A < 45) return;
      const b = h.best.b, frame = (p) => { const l = Math.hypot(p.nx, p.nz) || 1, D = [p.nx / l * p.ny, -l, p.nz / l * p.ny], Nn = [p.nx, p.ny, p.nz], Ux = [D[1] * Nn[2] - D[2] * Nn[1], D[2] * Nn[0] - D[0] * Nn[2], D[0] * Nn[1] - D[1] * Nn[0]]; return { D, N: Nn, U: [-Ux[0], -Ux[1], -Ux[2]] }; };
      const inside = (p, x, z) => { for (const i of p.tris) { const t = tri[i], a = I[t * 3] * 3, q = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3, d = (W[q] - W[a]) * (W[c + 2] - W[a + 2]) - (W[q + 2] - W[a + 2]) * (W[c] - W[a]); if (Math.abs(d) < 1e-6) continue; const u = ((x - W[a]) * (W[c + 2] - W[a + 2]) - (z - W[a + 2]) * (W[c] - W[a])) / d, v = ((W[q] - W[a]) * (z - W[a + 2]) - (W[q + 2] - W[a + 2]) * (x - W[a])) / d; if (u > -.001 && v > -.001 && u + v < 1.001) return W[a + 1] + u * (W[q + 1] - W[a + 1]) + v * (W[c + 1] - W[a + 1]); } return null; };
      const any = (p) => { const i = p.tris[(r() * p.tris.length) | 0], t = tri[i]; let u = r(), v = r(); if (u + v > 1) { u = 1 - u; v = 1 - v; } const a = I[t * 3] * 3, q = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3; return [W[a] + u * (W[q] - W[a]) + v * (W[c] - W[a]), W[a + 2] + u * (W[q + 2] - W[a + 2]) + v * (W[c + 2] - W[a + 2])]; };
      const clear = (p, x, z, m2) => { for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) if (inside(p, x + i * m2, z + j * m2) == null) return false; return true; };
      const seed = (r() * 4000) | 0, used = [];
      // sun panels: about one house in fourteen, on the plane that sees most sun
      if (r() < .075) { const p = pl.filter((q) => q.A > 26 && q.nz > -.12).sort((a, c) => (c.nz * 1.2 + Math.min(1, c.A / 60)) - (a.nz * 1.2 + Math.min(1, a.A / 60)))[0];
        if (p) { const f = frame(p), pw = 1.04, ph = 1.72; let best = null; for (let k = 0; k < 40; k++) { const [x, z] = any(p); for (const [nc, nr] of [[8, 2], [6, 2], [5, 2], [4, 2], [6, 1], [4, 1]]) { if (best && best.n >= nc * nr) break; let ok = true; for (let i = 0; i <= nc && ok; i++) for (let j = 0; j <= nr * 2 && ok; j++) { const s = (i - nc / 2) * (pw + .001), t = (j / 2 - nr / 2) * ph, m2 = 1.12; if (inside(p, x + (f.U[0] * s + f.D[0] * t) * m2, z + (f.U[2] * s + f.D[2] * t) * m2) == null) ok = false; } if (ok) best = { n: nc * nr, nc, nr, x, z }; } }
          if (best) { const y = inside(p, best.x, best.z); box(best.x + f.N[0] * .1, y + f.N[1] * .1, best.z + f.N[2] * .1, f.U, f.D, f.N, best.nc * pw / 2, best.nr * ph / 2, .05, { side: [.03, .03, .032], top: [.0070, .0092, .0155], topPat: PAT.SOLAR, kind: KIND.KITGLASS, seed, b }); used.push(p); } } }
      const metal = h.look.kind === KIND.METAL, vents = h.look.kind === KIND.SHINGLE ? (r() < .55 ? 2 + (r() * 3 | 0) : 0) : 0;
      // attic vents in a row, just under the ridge, on the plane away from the street side
      if (vents) { const p = pl[Math.min(pl.length - 1, r() < .5 ? 0 : 1)], f = frame(p); if (!used.includes(p)) { let k = 0; const c = h.look.col.map((v) => v * .72 + .006), spin = r() < .22; const [x, z] = any(p); let yTop = p.y1 - .55; for (let i = 0; i < 12 && k < vents; i++) { const s = (i - 5.5) * 1.9; // along the ridge line at a fixed height
            const y0 = inside(p, x, z); if (y0 == null) break; const t = (y0 - yTop) / Math.hypot(p.nx, p.nz), X = x + f.U[0] * s - f.D[0] * t, Z = z + f.U[2] * s - f.D[2] * t; if (!clear(p, X, Z, .3)) continue; const y = inside(p, X, Z); if (y == null) continue; if (spin) { drum(X, y - .05, Z, .17, .42, [.105, .108, .110], 1, b, 6); } else box(X, y, Z, f.U, f.D, f.N, .24, .24, .13, { side: c, top: c, seed, b }); k++; } } }
      // plumbing pipes
      for (let k = 0, m2 = metal ? 1 : 1 + (r() * 3 | 0); k < m2; k++) { const p = pl[(r() * Math.min(3, pl.length)) | 0], [x, z] = any(p); if (used.includes(p) || !clear(p, x, z, .35)) continue; drum(x, inside(p, x, z) - .08, z, .06, .45, [.07, .07, .068], 1, b, 5); }
    }

    if (!far) {
      const flats = roofs.filter((p) => p.low || p.flat && !p.top && p.A >= 14), sum = flats.reduce((s, p) => s + p.A, 0);
      if (sum > 60 && !kitDone) { kitDone = true; flatWork(flats); }
      if (!exact) for (const h of houses.values()) if (h.home || h.A < 420) houseKit(h);
    }

    // ── 7. put the mesh together ──
    const add = src.length, nk2 = kit.pos.length / 3, total = nv + add + nk2, attrs = {};
    if (far) { attrs.aRf = { array: rf0, itemSize: 4, stride: 4, normalized: true }; out.meshes.push({ attrs, index: null, base: I.length }); continue; }
    // world -> the mesh's own numbers
    const inv = inverse(e), quant = pk !== 1, Kp = new Float32Array(nk2 * 3), over = kitPlaces(nk2, kit.pos, inv, quant, Kp);
    const rot = [e[0] / det, e[1] / det, e[2] / det, e[4] / det, e[5] / det, e[6] / det, e[8] / det, e[9] / det, e[10] / det];
    for (const [name, a] of Object.entries(m.attrs)) {
      if (name === 'color' && m.palette) continue;      // (read from the palette picture for this work only)
      const T = a.array.constructor, float = name === 'position' && over, TT = float ? Float32Array : T, st = float ? 3 : pad4(T, a.itemSize), arr = new TT(total * st), s = a.itemSize;
      const f = float ? pk : 1;
      copyOver(arr, st, a, nv, src, f);
      const o = nv + add, mx = T === Int8Array ? 127 : T === Uint8Array ? 255 : T === Int16Array ? 32767 : T === Uint16Array ? 65535 : 1, one = a.normalized ? mx : 1;
      if (name === 'position') kitPosition(nk2, arr, o, st, Kp, float || !quant, mx);
      else if (name === 'normal') { kitNormal(nk2, arr, o, st, rot, kit.nrm, one); softNormal(soft, arr, st, rot, one); }
      else if (name === '_building') kitBuilding(nk2, arr, o, st, kit.b);
      else if (name === '_ao') kitShade(nk2, arr, o, st, s, one);
      else if (name === 'color') kitColour(nk2, arr, o, st, s, kit.rf, one);
      attrs[name] = { array: arr, itemSize: s, stride: st, normalized: float ? false : a.normalized };
    }
    const rf = new Uint8Array(total * 4), re = new Uint8Array(total * 4); rf.set(rf0); re.set(re0); rf.set(Rf, nv * 4); re.set(Re, nv * 4); rf.set(kit.rf, (nv + add) * 4); re.set(kit.re, (nv + add) * 4);
    attrs.aRf = { array: rf, itemSize: 4, stride: 4, normalized: true }; attrs.aRe = { array: re, itemSize: 4, stride: 4, normalized: false };
    const big = total > 65535 ? Uint32Array : Uint16Array, index = new big(I.length + kit.idx.length); index.set(nidx); kitIndex(index, I.length, kit.idx, nv, add);
    const top = highest(kit.pos);
    out.stats.tris += kit.idx.length / 3; out.stats.split = (out.stats.split || 0) + add;
    out.meshes.push({ attrs, index, base: I.length, top });
  }
  return out;
}
function inverse(m) {   // rigid with scale: enough for the city's nodes (no shear)
  const a = m[0], b = m[1], c = m[2], d = m[4], e = m[5], f = m[6], g = m[8], h = m[9], i = m[10], A = e * i - f * h, B = f * g - d * i, D = d * h - e * g, det = a * A + b * B + c * D, k = 1 / det;
  const r = [A * k, (c * h - b * i) * k, (b * f - c * e) * k, 0, B * k, (a * i - c * g) * k, (c * d - a * f) * k, 0, D * k, (b * g - a * h) * k, (a * e - b * d) * k, 0, 0, 0, 0, 1];
  r[12] = -(r[0] * m[12] + r[4] * m[13] + r[8] * m[14]); r[13] = -(r[1] * m[12] + r[5] * m[13] + r[9] * m[14]); r[14] = -(r[2] * m[12] + r[6] * m[13] + r[10] * m[14]); return r;
}
export function transfers(out) { const l = []; for (const m of out.meshes) { for (const a of Object.values(m.attrs)) l.push(a.array.buffer); if (m.index) l.push(m.index.buffer); } if (out.tex) l.push(out.tex.array.buffer); return l; }
