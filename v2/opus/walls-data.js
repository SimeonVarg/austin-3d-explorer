// The geometry pass (Claude Opus 5.6, "walls"): reads one survey tile, finds its houses and their parts by size and place (wall, window
// frame, front door, garage door, shutter, trim, foundation), gives each house one look (walls-palette.js) and writes what the wall
// shader needs per vertex. No three.js: tools/test-data.mjs runs it in node. Every rule below reads metres.
import { lookOf, hash, rgb, calm } from './walls-palette.js';

export const ROLE = { NONE: 0, WALL: 1, FRAME: 2, DOOR: 3, GARAGE: 4, FAR: 5, PORCH: 6 };
export const GROW = { SIDE: .11, UP: .2, DOWN: .13 };            // how much a window's frame piece grows, to carry its casing, header and sill

export function islands(n, index) {
  const par = new Int32Array(n); for (let i = 0; i < n; i++) par[i] = i;
  for (let i = 0, e = index.length; i < e; i += 3) {
    let a = index[i], b = index[i + 1], c = index[i + 2];
    while (par[a] !== a) a = par[a] = par[par[a]]; while (par[b] !== b) b = par[b] = par[par[b]]; while (par[c] !== c) c = par[c] = par[par[c]];
    if (b !== a) par[b] = a; if (c !== a) par[c] = a; }
  const of = new Int32Array(n), num = new Int32Array(n).fill(-1); let k = 0;
  for (let i = 0; i < n; i++) { let r = i; while (par[r] !== r) r = par[r]; if (num[r] < 0) num[r] = k++; of[i] = num[r]; }
  return { of, count: k };
}

export function boxes(P, n, isl) {
  const m = isl.count, lo = new Float32Array(m * 3).fill(1e9), hi = new Float32Array(m * 3).fill(-1e9), first = new Int32Array(m).fill(-1), nv = new Uint8Array(m);
  const of = isl.of;
  for (let i = 0; i < n; i++) { const o = of[i], a = o * 3, b = i * 3, x = P[b], y = P[b + 1], z = P[b + 2]; if (first[o] < 0) first[o] = i; if (nv[o] < 255) nv[o]++;
    if (x < lo[a]) lo[a] = x; if (x > hi[a]) hi[a] = x; if (y < lo[a + 1]) lo[a + 1] = y; if (y > hi[a + 1]) hi[a + 1] = y; if (z < lo[a + 2]) lo[a + 2] = z; if (z > hi[a + 2]) hi[a + 2] = z; }
  return { lo, hi, first, nv };
}

const sq = (v) => Math.max(0, Math.min(255, Math.round(Math.sqrt(Math.max(0, v)) * 255)));     // colours travel as square roots: finer steps in the darks
const by = (v) => Math.max(0, Math.min(255, Math.round(v)));
const i16 = (v) => Math.max(-32000, Math.min(32000, Math.round(v)));
const lum = (c) => .21 * c[0] + .72 * c[1] + .07 * c[2];
// paint that was matched to photographs: only a weak blue (the sky's, on a wall in the shade) and the hottest reds are eased
const tame = (o) => { const y = .2126 * o[0] + .7152 * o[1] + .0722 * o[2], cool = 1 - o[0] / Math.max(.004, o[2]), k = cool > .1 && cool < .6 ? .62 : (o[0] - o[2]) / Math.max(.02, o[0]) > .62 ? .84 : .9; return o.map((v) => y + (v - y) * k); };
const cladOf = (o, key) => { const y = lum(o), hot = (o[0] - o[2]) / Math.max(.02, o[0]); return hot > .62 && y < .17 ? 2 : hot > .28 && y > .1 ? 4 : y > .16 ? (key % 3 ? 4 : 5) : y < .03 ? 5 : key % 3 ? 2 : 5; };
const FOUNDATION = rgb('#a8a49b'), SHUTTERS = ['#2f3437', '#3b4a44', '#33424f', '#4a342b', '#5b5f5e', '#7b3a30', '#e6e2d8'].map((h) => rgb(h));

// far: the horizon shells (walls and roofs only, no panes). hold: keep the survey's own wall hue (West Campus was matched to photos).
// (24 Dec, calm) The loops of analyse are small functions of their own: the browser translates a function as a whole, once more for every loop in it that runs hot, for each of its two
// translators and in each worker (opus-proof/calm/CALM.md). The sums and their order are the same, and so is every byte that comes out.
function measurePieces(M, first, lo, hi, N, C, W, H, V, CK, CX, CZ) {
  for (let o = 0; o < M; o++) { const a = o * 3, f = first[o]; W[o] = Math.hypot(hi[a] - lo[a], hi[a + 2] - lo[a + 2]); H[o] = hi[a + 1] - lo[a + 1]; const ny = N[f * 3 + 1]; V[o] = ny > .28 ? 1 : ny < -.28 ? 2 : 0;
    CK[o] = C[f * 3] << 16 | C[f * 3 + 1] << 8 | C[f * 3 + 2]; CX[o] = (lo[a] + hi[a]) / 2; CZ[o] = (lo[a + 2] + hi[a + 2]) / 2; }
}
const CELL = 1.7, ci = (v) => Math.floor(v / CELL), ck = (x, y, z) => Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791);
function chainPanes(panes, cell, chain) {
  for (let i = 0; i < panes.count; i++) { const k = ck(ci(panes.x[i]), ci(panes.y[i]), ci(panes.z[i])), e = cell.get(k); chain[i] = e === undefined ? -1 : e; cell.set(k, i); }
}
function inCell(i, panes, chain, x, y, z, w, h) { for (; i >= 0; i = chain[i])
  if (Math.abs(panes.x[i] - x) < .25 && Math.abs(panes.z[i] - z) < .25 && Math.abs(panes.y[i] - y) < .16 && w - panes.w[i] > .02 && w - panes.w[i] < .5 && h - panes.h[i] > .02 && h - panes.h[i] < .5) return i; return -1; }
function paneAt(o, panes, cell, chain, CX, CZ, lo, hi, W, H) {
  const a = o * 3, x = CX[o], y = (lo[a + 1] + hi[a + 1]) / 2, z = CZ[o];
    const x0 = ci(x - .25), x1 = ci(x + .25), Y0 = ci(y - .16), Y1 = ci(y + .16), z0 = ci(z - .25), z1 = ci(z + .25);
    for (let ix = x0; ix <= x1; ix++) for (let iy = Y0; iy <= Y1; iy++) for (let iz = z0; iz <= z1; iz++) { let i = cell.get(ck(ix, iy, iz)); if (i === undefined) continue; i = inCell(i, panes, chain, x, y, z, W[o], H[o]); if (i >= 0) return i; } return -1;
}
const rootOf = (up, a) => { while (up[a] !== a) { up[a] = up[up[a]]; a = up[a]; } return a; };
function tallWalls(M, V, H, W, lo) {
  const isW = []; for (let o = 0; o < M; o++) if (!V[o] && H[o] > 2 && W[o] > .6 && lo[o * 3 + 1] < 1.3) isW.push(o);
  return isW;
}
function joinCorners(n, of, isW, M, P, up, byId, B, first) {
  const at = new Map(), slot = new Int32Array(M).fill(-1); isW.forEach((o, i) => { slot[o] = i; });
    for (let v = 0; v < n; v++) { const s = slot[of[v]]; if (s < 0) continue; const k = Math.round(P[v * 3] * 25) * 4194304 + Math.round(P[v * 3 + 2] * 25), e = at.get(k); if (e === undefined) at.set(k, s); else { const a = rootOf(up, s), b = rootOf(up, e); if (a !== b && (!byId || B[first[isW[a]]] === B[first[isW[b]]])) up[a] = b; } }
}
function onePaint(cores, byId) {
  const j = cores.map((_, i) => i), f = (a) => { while (j[a] !== a) a = j[a]; return a; }, order = cores.map((_, i) => i).sort((a, b) => cores[a].x0 - cores[b].x0);
    for (let p = 0; p < order.length; p++) for (let q = p + 1; q < order.length; q++) { const a = cores[order[p]], b = cores[order[q]]; if (b.x0 > a.x1 + .6) break; if (a.old === b.old && b.z0 < a.z1 + .6 && a.z0 < b.z1 + .6 && (byId ? a.b === b.b : Math.min(a.area, b.area) < .4 * Math.max(a.area, b.area) || a.area > 900 && b.area > 900)) j[f(order[q])] = f(order[p]); }
    const lead = new Map(); cores.forEach((c, i) => { const r = f(i), l = lead.get(r); if (!l || c.area > l.area) lead.set(r, c); }); cores.forEach((c, i) => { c.lead = lead.get(f(i)); });
}
function giveLook(c, main, keyOf, kindOf, hold, ownPaint, far) {
  const x = (c.x0 + c.x1) / 2, z = (c.z0 + c.z1) / 2, plan = (c.x1 - c.x0) * (c.z1 - c.z0);
  c.key = keyOf ? keyOf(c.b, x, z) : hash(Math.floor(x / 4), Math.floor(z / 4)); c.kind = kindOf(c.b, x, z, plan, c.top); if (c.kind === 10) { c.keep = true; c.kind = 3; } c.storeys = Math.max(1, Math.round((c.top - .1) / (c.kind === 4 ? 6 : 3.2)));
  c.look = lookOf(c.key, { kind: c.kind, x, z, storeys: c.storeys });
  // West Campus: the survey's paint was matched to photos. Only its cladding is drawn (which one follows from the colour); no new first
  // floor, no new bays, and every trim, door and second material keeps its own paint, a little less orange
  c.held = hold || !!ownPaint && (ownPaint(c.b, x, z, c.old) || !far && ownPaint(c.b, x, z, main.get(c.b).old));
  if (c.held) { c.look.main = tame(c.oldRgb); c.look.clad = cladOf(c.oldRgb, c.key); c.look.split = c.look.bays = 0; }
}
function likeLead(c) { c.keep = c.lead.keep; c.held = c.lead.held; c.key = c.lead.key; c.kind = c.lead.kind; c.look = c.lead.look; c.floorH = 0; c.frames = []; }
function wallNumbers(c, first, N, W, CX, CZ) { const w = c.w = new Float32Array(c.walls.length * 7); c.walls.forEach((o, i) => { const f = first[o] * 3, l = Math.hypot(N[f], N[f + 2]) || 1; w.set([CX[o], CZ[o], -N[f + 2] / l, N[f] / l, W[o] / 2, N[f] / l, N[f + 2] / l], i * 7); }); }
function nearestWall(w, x, z, best) { for (let k = 0; k < w.length; k += 7) { const dx = x - w[k], dz = z - w[k + 1], u = Math.abs(dx * w[k + 2] + dz * w[k + 3]) - w[k + 4], d = dx * w[k + 5] + dz * w[k + 6], e = (u > 0 ? u * u : 0) + d * d; if (e < best) best = e; } return best; }
function ownerAt(x, z, b, l, cores) {
  if (!l) return -1;
    let one = -1, many = 0; for (let t = 0; t < l.length; t++) { const c = cores[l[t]]; if (x > c.x0 - .7 && x < c.x1 + .7 && z > c.z0 - .7 && z < c.z1 + .7 && (b < 0 || c.b === b)) { one = l[t]; many++; } }
    if (many === 1) return one;
    let best = 16, hit = -1; for (let t = 0; t < l.length; t++) { const c = cores[l[t]]; if (x < c.x0 - 3.5 || x > c.x1 + 3.5 || z < c.z0 - 3.5 || z > c.z1 + 3.5 || b >= 0 && c.b !== b) continue;
      const e = nearestWall(c.w, x, z, best); if (e < best) { best = e; hit = l[t]; } }
    return hit;
}
function findOwners(M, own, CX, CZ, byId, B, first, ownerOf) {
  for (let o = 0; o < M; o++) if (own[o] < 0) own[o] = ownerOf(CX[o], CZ[o], byId ? B[first[o]] : -1);
}
function twinKey(a, lo, hi) { return (Math.round(lo[a] * 50) * 8191 + Math.round(hi[a] * 50)) * 131071 + Math.round(lo[a + 2] * 50) * 8191 + Math.round(hi[a + 2] * 50) + Math.round(lo[a + 1] * 50) * 37; }
function twinsOf(M, V, nv, W, tk) {
  const twin = new Map();
  for (let o = 0; o < M; o++) if (!V[o] && nv[o] === 3 && W[o] > 1.2) { const k = tk(o); twin.set(k, (twin.get(k) || 0) + 1); }
  return twin;
}
function doorPiece(o, c, at, spot, CK, H, W, hi, gable, isWall, doorish) { if (CK[o] === 0x0a0807 || CK[o] === c.old || H[o] > 2.8 || W[o] < .72 || W[o] > 2.3 || gable(o) || hi[o * 3 + 1] > c.top - .4) return;
      if (W[o] > 1.3 && lum([CK[o] >> 16 & 255, CK[o] >> 8 & 255, CK[o] & 255]) > 26) { isWall[o] = 1; return; }
      doorish[o] = 1; const k = spot(o, 0, 0), l = at.get(k); if (l) l.push(o); else at.set(k, [o]); }
function doorPieces(cores, CK, H, W, CX, CZ, hi, gable, isWall, doorish) {
  const at = new Map(), spot = (o, i, j) => `${Math.round(CX[o] * 2) + i},${Math.round(CZ[o] * 2) + j}`;
    for (const c of cores) for (const o of c.walls) doorPiece(o, c, at, spot, CK, H, W, hi, gable, isWall, doorish);
    for (const [, l] of at) for (const o of l) for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const q of at.get(spot(o, i, j)) || []) if (q !== o && W[o] > W[q] + .08 && H[o] >= H[q] && Math.hypot(CX[o] - CX[q], CZ[o] - CZ[q]) < .3) doorish[o] = 2;
}
function roleOf(o, cores, own, far, V, lo, hi, W, H, CK, isWall, doorish, role, paint, pane, wallOf, gable, panes, paneOf, stats) { const c = cores[own[o]]; if (!c || c.keep) { stats.left++; return; }
    const L = c.look, a = o * 3, y0 = lo[a + 1], y1 = hi[a + 1], w = W[o], h = H[o], same = CK[o] === c.old, col = [CK[o] >> 16 & 255, CK[o] >> 8 & 255, CK[o] & 255];
    if (V[o]) {   // tops and undersides: only the small ones that belong to a sill, a band or a canopy, never a roof
      const sx = hi[a] - lo[a], sz = hi[a + 2] - lo[a + 2]; if (far) return;
      if (same && Math.min(sx, sz) < 1.2) { paint[o] = L.main; return; }
      if (y1 < c.top - .2 && y0 > .1 && (Math.min(sx, sz) < .45 || sx * sz < .5) && Math.max(col[0], col[1], col[2]) < 72) { paint[o] = L.trim; stats.trim++; }
      return; }
    if (isWall[o] && !doorish[o] || same && w * h > 1.2) { role[o] = far ? ROLE.FAR : ROLE.WALL; paint[o] = L.main; stats.wall++; if (!far && !same && !gable(o)) { if (lum(col) < 11) { paint[o] = L.second; role[o] = ROLE.PORCH; } else { paint[o] = L.second; role[o] = ROLE.PORCH; stats.second++; } } wallOf.set(o, gable(o)); return; }
    if (far) return;
    if (same) { paint[o] = L.main; return; }
    if (y0 > c.top - .05 && y1 > c.top + .4) { stats.left++; return; }        // chimneys, vents, roof plant: the roofs lane
    const p = panes && w > .45 && h > .4 && w < 9 ? paneOf(o) : -1;
    if (p >= 0) { role[o] = ROLE.FRAME; paint[o] = L.trim; pane[o] = p; c.frames.push(o); stats.frame++; return; }
    if (doorish[o] === 2) { paint[o] = L.trim; stats.trim++; return; }
    if (doorish[o]) { role[o] = ROLE.DOOR; paint[o] = c.kind !== 1 && w > 1.3 && lum(col) < 26 ? col.map((v) => v / 255) : L.door; stats.door++; return; }
    if (y0 < 1.3 && h > 1.55 && h < 2.75 && w > .72 && w < 2.1 && CK[o] !== 0x0a0807) { const big = w > 1.02 && w < 1.3; if (big) { paint[o] = L.trim; stats.trim++; } else { role[o] = ROLE.DOOR; paint[o] = L.door; stats.door++; } return; }
    if (CK[o] === 0x0a0807 && w > 1.6) { role[o] = ROLE.PORCH; paint[o] = L.main; stats.porch++; return; }                    // the wall at the back of a porch
    if (y0 < .8 && h > 1.7 && h < 3.3 && w >= 2.1 && w < 6.2) { role[o] = ROLE.GARAGE; paint[o] = L.garage; stats.garage++; return; }
    if (y0 < .12 && y1 < .5 && w > 1.2) { paint[o] = FOUNDATION; stats.base++; return; }
    if (c.kind === 1 && w > .2 && w < .52 && h > .9 && h < 2.4 && y0 > .3) { paint[o] = L.trimName === 'black' && c.key % 3 ? SHUTTERS[0] : SHUTTERS[c.key % SHUTTERS.length]; stats.shutter++; return; }
    if (w * h < 6 || h < .6 || w < .6) { paint[o] = L.trim; stats.trim++; return; }
    role[o] = ROLE.PORCH; paint[o] = L.second; stats.second++; }
function roles(M, cores, own, far, V, lo, hi, W, H, CK, isWall, doorish, role, paint, pane, wallOf, gable, panes, paneOf, stats) {
  for (let o = 0; o < M; o++) roleOf(o, cores, own, far, V, lo, hi, W, H, CK, isWall, doorish, role, paint, pane, wallOf, gable, panes, paneOf, stats);
}
function ownTone(o, hold, cores, own, paint, CK, role, own2) { if (!hold && !cores[own[o]]?.held) return; if (!paint[o] || paint[o] === cores[own[o]]?.look.main && CK[o] === cores[own[o]].old) return; const c = [CK[o] >> 16 & 255, CK[o] >> 8 & 255, CK[o] & 255].map((v) => v / 255); paint[o] = tame(c); if (role[o] === ROLE.PORCH) own2.set(o, cladOf(c, cores[own[o]].key)); }
function ownTones(M, hold, cores, own, paint, CK, role, own2) {
  for (let o = 0; o < M; o++) ownTone(o, hold, cores, own, paint, CK, role, own2);
}
function paneRow(frames, o, nx, nz, tx, tz, us, rows, first, N, CX, CZ, W, lo, hi) {
  for (const q of frames) { const dx = CX[q] - CX[o], dz = CZ[q] - CZ[o], d = dx * nx + dz * nz; if (d > .35 || d < -.35) continue; const u = dx * tx + dz * tz + W[o] / 2; if (u < 0 || u > W[o]) continue; const g = first[q] * 3; if (N[g] * nx + N[g + 2] * nz < .96) continue; us.push(u); rows.push((lo[q * 3 + 1] + hi[q * 3 + 1]) / 2); }
}
function wallGrid(o, c, rows, role, first, N, CX, CZ, W, lo, hi, grids) { if (role[o] !== ROLE.WALL) return; const f = first[o] * 3, nx = N[f], nz = N[f + 2], l = Math.hypot(nx, nz) || 1, tx = -nz / l, tz = nx / l, us = [];
    paneRow(c.frames, o, nx, nz, tx, tz, us, rows, first, N, CX, CZ, W, lo, hi);
    us.sort((p, q) => p - q); const uq = us.filter((v, i) => !i || v - us[i - 1] > .5); if (uq.length < 2) return; const df = uq.slice(1).map((v, i) => v - uq[i]).sort((p, q) => p - q), pitch = df[df.length >> 1];
    if (pitch < 1.4 || pitch > 12.5 || df.some((d) => Math.abs(d / pitch - Math.round(d / pitch)) > .16)) return; grids.set(o, [pitch, ((uq[0] - pitch / 2) % pitch + pitch) % pitch]); }
function windowGrid(c, role, first, N, CX, CZ, W, lo, hi, grids) {
  const rows = [];
  for (const o of [...c.walls]) wallGrid(o, c, rows, role, first, N, CX, CZ, W, lo, hi, grids);
  rows.sort((p, q) => p - q); const ry = rows.filter((v, i) => !i || v - rows[i - 1] > .8); if (ry.length > 1) { const d = ry.slice(1).map((v, i) => v - ry[i]).filter((v) => v > 2.4).sort((p, q) => p - q); if (d.length) c.floorH = d[d.length >> 1]; }
}
const u32 = (a, b, c, d) => (a | b << 8 | c << 16 | d << 24) >>> 0;
function writePiece(o, paint, role, cores, own, first, N, W, H, hi, grids, wallOf, own2, { TX, TZ, PB, PC, PD, PK, A2, A3 }) { const p = paint[o]; if (p) PK[o] = by(p[0] * 255) | by(p[1] * 255) << 8 | by(p[2] * 255) << 16; const r = role[o]; if (!r) return;
    const c = cores[own[o]], L = c.look, f = first[o] * 3, l = Math.hypot(N[f], N[f + 2]) || 1, g = grids.get(o), piece = r === ROLE.FRAME || r === ROLE.DOOR || r === ROLE.GARAGE; TX[o] = -N[f + 2] / l; TZ[o] = N[f] / l;
    if (piece) { A2[o] = i16(W[o] * 50); A3[o] = i16(H[o] * 50); } else { A2[o] = i16(W[o] * 100); A3[o] = i16((wallOf.get(o) ? -1 : 1) * hi[o * 3 + 1] * 100); }
    const swap = r === ROLE.PORCH && p === L.second, cl = own2.get(o) ?? (swap ? L.clad2 : L.clad), T = c.held && piece ? p : L.trim, bays = g && L.bays ? 1 : 0, s = piece ? L.main : L.second;
    PB[o] = u32(r * 16 + cl, L.clad2 * 16 + bays * 8 + c.kind, by(c.floorH / .04), by((g ? g[0] : 0) / .05)); PC[o] = u32(sq(s[0]), sq(s[1]), sq(s[2]), by((g ? g[1] : 0) / .05));
    PD[o] = u32(sq(T[0]), sq(T[1]), sq(T[2]), (swap ? 0 : L.split) * 64 + L.low * 4 + (c.key & 3)); }
function writePieces(M, paint, role, cores, own, first, N, W, H, hi, grids, wallOf, own2, to) {
  for (let o = 0; o < M; o++) writePiece(o, paint, role, cores, own, first, N, W, H, hi, grids, wallOf, own2, to);
}
function paintCorners(n, of, PK, C, color) {
  for (let v = 0; v < n; v++) { const o = of[v], k = PK[o], t = v * 3; if (k >= 0) { color[t] = k & 255; color[t + 1] = k >> 8 & 255; color[t + 2] = k >> 16; } else { color[t] = C[t]; color[t + 1] = C[t + 1]; color[t + 2] = C[t + 2]; } }
}
function writeCorners(n, of, role, P, CX, CZ, W, lo, hi, { TX, TZ, PB, PC, PD, A2, A3 }, wA, b32, c32, d32, moved) {
  let moves = 0; for (let v = 0; v < n; v++) { const o = of[v], t = v * 3;
    const r = role[o]; if (!r) continue; const i = v * 4, x = P[t], y = P[t + 1]; let u = (x - CX[o]) * TX[o] + (P[t + 2] - CZ[o]) * TZ[o];
    if (r === ROLE.FRAME || r === ROLE.DOOR || r === ROLE.GARAGE) { const a = o * 3, e = r === ROLE.FRAME ? 1 : .8, su = u < 0 ? -GROW.SIDE * e : GROW.SIDE * e; let dy = y - (lo[a + 1] + hi[a + 1]) / 2; const sy = dy > 0 ? GROW.UP * e : r === ROLE.FRAME ? -GROW.DOWN : 0;
      moved[t] = TX[o] * su; moved[t + 1] = sy; moved[t + 2] = TZ[o] * su; moves++; wA[i] = i16((u + su) * 100); wA[i + 1] = i16((dy + sy) * 100); }
    else { wA[i] = i16((u + W[o] / 2) * 100); wA[i + 1] = i16(y * 100); }
    wA[i + 2] = A2[o]; wA[i + 3] = A3[o]; b32[v] = PB[o]; c32[v] = PC[o]; d32[v] = PD[o]; }
  return moves;
}
function glassLook(i, panes, has, at, pk, cores, ownerOf, byId, hold, glass, stats) { let c = has[i], bare = 0; if (c < 0) { const e = at.get(pk(i)); if (e !== undefined) c = e; else { c = ownerOf(panes.x[i], panes.z[i], byId ? panes.b[i] : -1); bare = panes.w[i] > .75 && panes.h[i] > .75 && panes.w[i] < 5 && panes.h[i] < 4 && !hold ? 1 : 0; } } if (c < 0 || cores[c].keep) return; if (cores[c].held) bare = 0;
      const q = cores[c], T = q.sash || q.look.trim, k = q.kind === 1 ? 0 : q.kind === 2 ? 1 : 2; if (k > 1) bare = 0; glass.set([sq(T[0]), sq(T[1]), sq(T[2]), 1 + (k * 2 + bare) * 42 + hash(q.key, 40) % 42], i * 4); stats.bare = (stats.bare || 0) + bare; }
function glassLooks(panes, M, pane, own, cores, paint, byId, ownerOf, hold, stats) {
  const glass = new Uint8Array(panes.count * 4); const has = new Int32Array(panes.count).fill(-1); for (let o = 0; o < M; o++) if (pane[o] >= 0) { has[pane[o]] = own[o]; if (cores[own[o]].held) cores[own[o]].sash ||= paint[o]; }
    const at = new Map(), pk = (i) => (Math.round(panes.x[i] * 20) * 1048576 + Math.round(panes.z[i] * 20)) * 4096 + Math.round(panes.y[i] * 20); for (let i = 0; i < panes.count; i++) if (has[i] >= 0) at.set(pk(i), has[i]);
    for (let i = 0; i < panes.count; i++) glassLook(i, panes, has, at, pk, cores, ownerOf, byId, hold, glass, stats);
  return glass;
}
export function analyse({ n, P, N, C, B, index, panes, far = false, byId = false, hold = false, kindOf, keyOf, ownPaint = null }) {
  const isl = islands(n, index), { lo, hi, first, nv } = boxes(P, n, isl), M = isl.count;
  const W = new Float32Array(M), H = new Float32Array(M), V = new Uint8Array(M), CK = new Int32Array(M), CX = new Float32Array(M), CZ = new Float32Array(M);
  measurePieces(M, first, lo, hi, N, C, W, H, V, CK, CX, CZ);

  // window panes by place, so a frame piece knows it is one
  const cell = new Map(), chain = panes ? new Int32Array(panes.count).fill(-1) : null; if (panes) chainPanes(panes, cell, chain);
  const paneOf = (o) => paneAt(o, panes, cell, chain, CX, CZ, lo, hi, W, H);

  // walls that meet at a corner belong to one house
  const isW = tallWalls(M, V, H, W, lo), up = new Int32Array(isW.length); for (let i = 0; i < up.length; i++) up[i] = i;
  const root = (a) => rootOf(up, a); joinCorners(n, isl.of, isW, M, P, up, byId, B, first);
  if (byId) { const lead = new Map(); isW.forEach((o, i) => { const b = B[first[o]], l = lead.get(b); if (l === undefined) lead.set(b, i); else up[root(i)] = root(l); }); }
  let cores = new Map();
  isW.forEach((o, i) => { const r = root(i); let c = cores.get(r); if (!c) cores.set(r, c = { walls: [], x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9, top: 0, area: 0, hue: new Map(), b: B[first[o]] });
    const a = o * 3, s = W[o] * H[o]; c.walls.push(o); c.x0 = Math.min(c.x0, lo[a]); c.x1 = Math.max(c.x1, hi[a]); c.z0 = Math.min(c.z0, lo[a + 2]); c.z1 = Math.max(c.z1, hi[a + 2]); c.top = Math.max(c.top, hi[a + 1]); c.area += s; c.hue.set(CK[o], (c.hue.get(CK[o]) || 0) + s); });
  cores = [...cores.values()].filter((c) => c.walls.length >= 3 && c.area > 14 && (c.x1 - c.x0) * (c.z1 - c.z0) > 9);
  for (const c of cores) { let best = 0; for (const [k, s] of c.hue) if (s > best) { best = s; c.old = k; } c.oldRgb = [c.old >> 16 & 255, c.old >> 8 & 255, c.old & 255].map((v) => v / 255); }
  // pieces of one building that touch and share their old colour share the new one
  onePaint(cores, byId);
  // a building whose colour was picked for it alone (not one of the shared filler colours) keeps it, all parts of it
  const main = new Map(); if (ownPaint && !far) for (const c of cores) if (c.lead === c && !(main.get(c.b)?.area >= c.area)) main.set(c.b, c);
  for (const c of cores) if (c.lead === c) giveLook(c, main, keyOf, kindOf, hold, ownPaint, far);
  for (const c of cores) likeLead(c);

  // every piece finds its house: the nearest wall among the houses whose box is near
  const grid = new Map(), G = 12, gk = (x, z) => Math.floor(x / G) * 65536 + Math.floor(z / G);
  cores.forEach((c, i) => { for (let x = Math.floor((c.x0 - 3.5) / G); x <= Math.floor((c.x1 + 3.5) / G); x++) for (let z = Math.floor((c.z0 - 3.5) / G); z <= Math.floor((c.z1 + 3.5) / G); z++) { const k = x * 65536 + z; (grid.get(k) || grid.set(k, []).get(k)).push(i); } });
  // (a door is often a little over 2 m high, so the list of walls above holds it too: door size, own colour, and the house goes on above it)
  const doorLike = (o, c) => !far && CK[o] !== c.old && CK[o] !== 0x0a0807 && W[o] > .72 && W[o] < 2.1 && H[o] < 2.75 && c.top > hi[o * 3 + 1] + .35;
  const own = new Int32Array(M).fill(-1), isWall = new Uint8Array(M); cores.forEach((c, i) => { for (const o of c.walls) { own[o] = i; isWall[o] = doorLike(o, c) ? 0 : 1; } });
  // each house's walls as flat numbers: middle, direction, half length, normal
  for (const c of cores) wallNumbers(c, first, N, W, CX, CZ);
  const ownerOf = (x, z, b) => ownerAt(x, z, b, grid.get(gk(x, z)), cores); findOwners(M, own, CX, CZ, byId, B, first, ownerOf);

  const role = new Uint8Array(M), paint = new Array(M), pane = new Int32Array(M).fill(-1), wallOf = new Map();
  const tk = (o) => twinKey(o * 3, lo, hi), twin = twinsOf(M, V, nv, W, tk);
  const gable = (o) => nv[o] === 3 && W[o] > 1.2 && twin.get(tk(o)) === 1;             // a lone triangle; a wall cut in two halves has its other half
  const own2 = new Map();     // (West Campus) a second material drawn as what its own colour says
  const stats = { cores: cores.length, wall: 0, frame: 0, door: 0, garage: 0, trim: 0, shutter: 0, porch: 0, base: 0, second: 0, left: 0 };

  // which of those pieces is what: of two at one place the larger is the casing; a pale wide one is a low wall or a pier; a dark wide one keeps its bronze
  const doorish = new Uint8Array(M); if (!far && byId) doorPieces(cores, CK, H, W, CX, CZ, hi, gable, isWall, doorish);
  roles(M, cores, own, far, V, lo, hi, W, H, CK, isWall, doorish, role, paint, pane, wallOf, gable, panes, paneOf, stats);

  ownTones(M, hold, cores, own, paint, CK, role, own2);
  // the window grid of each wall: bay width, where the bays part, storey height
  const grids = new Map();
  if (!far) for (const c of cores) windowGrid(c, role, first, N, CX, CZ, W, lo, hi, grids);
  for (const c of cores) if (!c.floorH) c.floorH = Math.min(10, c.top / c.lead.storeys);

  // write: once per piece, then copied to its corners
  const wA = new Int16Array(n * 4), b32 = new Uint32Array(n), c32 = new Uint32Array(n), d32 = new Uint32Array(n), color = new Uint8Array(n * 3), moved = new Float32Array(n * 3), of = isl.of; let moves = 0;
  const TX = new Float32Array(M), TZ = new Float32Array(M), PB = new Uint32Array(M), PC = new Uint32Array(M), PD = new Uint32Array(M), PK = new Int32Array(M).fill(-1), A2 = new Int16Array(M), A3 = new Int16Array(M);
  writePieces(M, paint, role, cores, own, first, N, W, H, hi, grids, wallOf, own2, { TX, TZ, PB, PC, PD, PK, A2, A3 });
  paintCorners(n, of, PK, C, color); moves = writeCorners(n, of, role, P, CX, CZ, W, lo, hi, { TX, TZ, PB, PC, PD, A2, A3 }, wA, b32, c32, d32, moved);
  const wB = new Uint8Array(b32.buffer), wC = new Uint8Array(c32.buffer), wD = new Uint8Array(d32.buffer);

  // what each pane's glass has to know: the sash colour, what kind of house it is in, and if it has no frame piece of its own (then the
  // pane itself grows by its casing). A pane cut in two halves is two entries at one place: both get the same.
  const glass = panes ? glassLooks(panes, M, pane, own, cores, paint, byId, ownerOf, hold, stats) : null;
  return { wA, wB, wC, wD, color, moved: moves ? moved : null, role, own, isl, cores, glass, stats };
}
