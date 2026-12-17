// Builds the city's plain geometry off the main thread: extruded building outlines, road and sidewalk ribbons, tree points.
// It only READS the repo's data files (the same ones the old app uses); nothing here is baked or written.
//
// Messages out (all arrays are transferred, not copied):
//   {type:'buildings', tiles:[{key, pos, nrm, col, idx, ids, starts, counts}]}   one merged mesh per 250 m tile
//   {type:'roads', tiles:[{key, pos, col, idx}]}  {type:'sidewalks', tiles:[...]}  {type:'trees', data:Float32Array[x,z,r,h,shade]*}
//   {type:'log', msg}  {type:'error', msg}  {type:'done', stats}
import { ShapeUtils, Vector2 } from './vendor/three/build/three.core.js';
import { toLocal, tileOf, setOrigin } from './geo.js';
import { GROUND_LOOK } from './street-look.js';
import { hipRoof, simplifyRing } from './skeleton.js';

const DATA = (p) => new URL('../data/' + p, import.meta.url).href;
const SOURCES = {
  campus: 'snapshots/2026-09-15/buildings.detailed.geojson',
  lidar: 'lidar_heights.json',
  downtown: 'outer/downtown_massing.json',
  southbank: 'outer/southbank_massing.json',
  east: 'outer/east_massing.json',             // east of I-35 (scripts/bake_east_massing.py; houses already left out), same rows   // the south shore under the Lady Bird Lake camera (scripts/bake_southbank_massing.py), same rows
  roofs: 'outer/outer_roofs.json',           // the outer blocks' roof colours from the aerial (scripts/outer_roofs.py)
  pitched: 'outer/outer_pitched.json',       // the outer blocks with a pitched roof (scripts/outer_pitched.py)
  campusRoofs: 'campus_roofs.json',          // the campus file's roof colours from the aerial (scripts/campus_roofs.py)
  overrides: 'building_overrides.json',   // its "exclude": true rows (stale footprints, by Overture id) are left out here too
  roads: 'roads.geojson',
  walk: 'walk_graph.json',
};
let N_CAMPUS_ROOFS = 0;            // campus-file buildings drawn with their measured roof colour (stats.buildings.campusRoofs)
const DEFAULT_HEIGHT_M = 9;       // an outline with no height anywhere
const MIN_HEIGHT_M = 2.5;
// Plain massing rows whose upper scan levels belong to a NEIGHBOUR's Blender model, not to them: their levels above this height (m) are
// left out in v2. w516271470, The Independent's podium: the 2021 scan put The Independent's own east overhang (levels at 116 and 172.6 m)
// on the podium's outline, so with the Blender Independent in place it drew a phantom white tower east of it (the site photograph shows
// open sky there; check 2026-10-25). Its podium top is 25.4 m.
const MASSING_CAP_M = { w516271470: 25.4 };

let LOOK = null;
// every data file is reported to the page (the loading screen counts them: js/loader.js "Paperwork")
const getJSON = async (p) => {
  const url = DATA(p);
  postMessage({ type: 'file', url, phase: 'start' });
  try { const r = await fetch(url); if (!r.ok) throw new Error(p + ' ' + r.status); const j = await r.json(); postMessage({ type: 'file', url, phase: 'done' }); return j; }
  catch (e) { postMessage({ type: 'file', url, phase: 'error' }); throw e; }
};

// ── colour ─────────────────────────────────────────────────────────────
function hexToLinear(hex) {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); });
}
// the hue of `hex` at the brightness of `base` (so a surveyed colour tints a plain extrusion without making it lighter or darker)
const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const hueOf = (hex, base) => { const c = hexToLinear(hex), k = lum(base) / Math.max(1e-4, lum(c)); return c.map((v) => v * k); };
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const to8 = (c) => c.map((v) => Math.max(0, Math.min(255, Math.round(v * 255))));
// a roof measured in the aerial (photo linear rgb x 1000) as albedo, by the ground photo's own rule, so it matches the photo beside it
function photoRoof(m, minPhoto) {
  const k = Math.max(1, minPhoto / Math.max(1e-4, lum(m) / 1000));
  const G = GROUND_LOOK, c = m.map((v, i) => (v / 1000) * k * G.GAIN * G.TINT[i]), y = lum(c);
  return c.map((v) => y + (v - y) * G.SATURATION);
}

// ── a growable typed buffer set per tile ───────────────────────────────
class Buf {
  constructor() { this.pos = []; this.nrm = []; this.col = []; this.fac = []; this.idx = []; this.ids = []; this.starts = []; this.counts = []; }
  get n() { return this.pos.length / 3; }
  pack(withNormals = true) {
    const o = { pos: new Float32Array(this.pos), col: new Uint8Array(this.col), idx: new Uint32Array(this.idx) };
    if (withNormals) o.nrm = new Int8Array(this.nrm);
    if (this.fac.length) o.fac = new Float32Array(this.fac);
    if (this.ids.length) { o.ids = this.ids; o.starts = new Uint32Array(this.starts); o.counts = new Uint32Array(this.counts); }
    return o;
  }
}
const tiles = (map, key) => { let b = map.get(key); if (!b) { b = new Buf(); map.set(key, b); } return b; };
const keyOf = (x, z) => { const [i, j] = tileOf(x, z); return `${i}_${j}`; };
// Ribbons are cheap per triangle but many per tile: group them in bigger squares so the draw-call count stays low.
const RIBBON_TILE_M = 750;
const ribbonKey = (x, z) => `${Math.floor(x / RIBBON_TILE_M)}_${Math.floor(z / RIBBON_TILE_M)}`;
// Roads beyond this box (local metres) are not drawn: the camera target never leaves VIEW.BOUNDS (main.js) and fog hides the rest.
const ROAD_BOX = { minX: -6000, maxX: 6000, minZ: -5500, maxZ: 7500 };

// ── polygons ───────────────────────────────────────────────────────────
function ringLocal(ring) {
  const out = [];
  for (const [lon, lat] of ring) {
    const p = toLocal(lon, lat);
    const q = out[out.length - 1];
    if (!q || Math.abs(q[0] - p[0]) > 0.01 || Math.abs(q[1] - p[1]) > 0.01) out.push(p);
  }
  if (out.length > 1) { const a = out[0], b = out[out.length - 1]; if (Math.abs(a[0] - b[0]) < 0.01 && Math.abs(a[1] - b[1]) < 0.01) out.pop(); }
  return out;
}
function area(r) { let s = 0; for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; }
function centroid(r) { let x = 0, z = 0; for (const p of r) { x += p[0]; z += p[1]; } return [x / r.length, z / r.length]; }
function pointInRing(x, z, r) {
  let inside = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const a = r[i], b = r[j];
    if ((a[1] > z) !== (b[1] > z) && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
}
// A ring without the corners that sit within tol metres of the line through their neighbours (a straight wall traced in several
// pieces). The ring itself if that would leave under 3 corners or change its area by over 1 %.
function dropJogs(r, tol) {
  const q = r.slice();
  for (let i = 0; q.length > 3 && i < q.length;) {
    const a = q[(i + q.length - 1) % q.length], b = q[i], c = q[(i + 1) % q.length], L = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1;
    if (Math.abs((c[0] - a[0]) * (a[1] - b[1]) - (a[0] - b[0]) * (c[1] - a[1])) / L < tol) q.splice(i, 1); else i++;
  }
  return Math.abs(area(q) - area(r)) <= 0.01 * Math.abs(area(r)) ? q : r;
}
// GeoJSON Polygon coordinates or MultiPolygon coordinates -> [[outer, ...holes], ...] in local metres, outer CCW (+area), holes CW.
function polysOf(coords) {
  const multi = Array.isArray(coords[0][0][0]);
  const list = multi ? coords : [coords];
  const out = [];
  for (const poly of list) {
    const rings = poly.map(ringLocal).filter((r) => r.length >= 3);
    if (!rings.length) continue;
    if (area(rings[0]) < 0) rings[0].reverse();
    for (let k = 1; k < rings.length; k++) if (area(rings[k]) > 0) rings[k].reverse();
    out.push(rings);
  }
  return out;
}

// One prism: walls from y0 to y1 for every ring, a flat roof at y1. Indexed; flat normals per wall quad.
// Facade coordinates (main.js draws the windows from them): per vertex [bay, storey]. A wall of length L holds
// n = round(L / bay) equal bays, bay runs 0..n along it; storey = height / the building's storey height. A wall too short for
// one bay, and every roof, gets [-1, -1]: no windows.
let FAC_CLASS = 0;
// the next add()'s floor count from the data (the bakes' fl, from OpenStreetMap); 0 = guess it from the height. add() uses it once
let FLOORS = 0;
function extrude(buf, rings, y0, y1, wallC, roofC, storeyM, noTop = false) {
  if (y1 - y0 < 0.05) return;
  for (const r of rings) {
    for (let i = 0; i < r.length; i++) {
      const p = r[i], q = r[(i + 1) % r.length];
      const dx = q[0] - p[0], dz = q[1] - p[1], L = Math.hypot(dx, dz);
      if (L < 1e-3) continue;
      const nx = Math.round((dz / L) * 127), nz = Math.round((-dx / L) * 127);
      const b = buf.n;
      buf.pos.push(p[0], y0, p[1], q[0], y0, q[1], q[0], y1, q[1], p[0], y1, p[1]);
      for (let k = 0; k < 4; k++) { buf.nrm.push(nx, 0, nz); buf.col.push(...wallC); }
      const bays = L >= LOOK.FACADE.MIN_WALL_M ? Math.max(1, Math.round(L / LOOK.FACADE.BAY_M)) : 0;
      // the building's class rides in the bay coordinate's thousands (the shader splits it off): 1000 x class + bay
      if (bays && storeyM) { const c = FAC_CLASS * 1000; buf.fac.push(c, y0 / storeyM, c + bays, y0 / storeyM, c + bays, y1 / storeyM, c, y1 / storeyM); }
      else buf.fac.push(-1, -1, -1, -1, -1, -1, -1, -1);
      // (p0, p1, q0) and (q0, p1, q1): counter-clockwise seen from outside
      buf.idx.push(b, b + 3, b + 1, b + 1, b + 3, b + 2);
    }
  }
  // noTop: true = no top; a number = the top that far BELOW y1 (the lid under a pitched roof: apart from the roof's eave in depth)
  if (noTop === true) return;
  const yTop = y1 - (+noTop || 0);
  const contour = rings[0].map((p) => new Vector2(p[0], p[1]));
  const holes = rings.slice(1).map((h) => h.map((p) => new Vector2(p[0], p[1])));
  let tris;
  try { tris = ShapeUtils.triangulateShape(contour, holes); } catch (e) { return; }
  const flat = rings.flat();
  const b = buf.n;
  for (const p of flat) { buf.pos.push(p[0], yTop, p[1]); buf.nrm.push(0, 127, 0); buf.col.push(...roofC); buf.fac.push(-1, -1); }
  for (const t of tris) {
    const A = flat[t[0]], B = flat[t[1]], C = flat[t[2]];
    // y of (B-A) x (C-A) = uz*vx - ux*vz; it must be positive (facing up)
    const ny = (B[1] - A[1]) * (C[0] - A[0]) - (B[0] - A[0]) * (C[1] - A[1]);
    if (ny >= 0) buf.idx.push(b + t[0], b + t[1], b + t[2]); else buf.idx.push(b + t[0], b + t[2], b + t[1]);
  }
}

// The smallest rectangle around a ring (it lies along one of the ring's edges): centre, unit axis u along the LONG side,
// half-sizes a (along u) >= b, and k = ring area / rectangle area (1 = a rectangle).
function rectOf(r) {
  let best = null;
  for (let i = 0; i < r.length; i++) {
    const p = r[i], q = r[(i + 1) % r.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (L < 1e-3) continue;
    const ux = (q[0] - p[0]) / L, uz = (q[1] - p[1]) / L;
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (const s of r) { const u = s[0] * ux + s[1] * uz, v = -s[0] * uz + s[1] * ux; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    const A = (u1 - u0) * (v1 - v0);
    if (!best || A < best.A) best = { A, ux, uz, u0, u1, v0, v1 };
  }
  if (!best || best.A < 1) return null;
  const { ux, uz, u0, u1, v0, v1 } = best, cu = (u0 + u1) / 2, cv = (v0 + v1) / 2;
  const c = [cu * ux - cv * uz, cu * uz + cv * ux];
  const k = Math.abs(area(r)) / best.A;
  return (u1 - u0) >= (v1 - v0) ? { c, u: [ux, uz], a: (u1 - u0) / 2, b: (v1 - v0) / 2, k }
    : { c, u: [-uz, ux], a: (v1 - v0) / 2, b: (u1 - u0) / 2, k };
}

// A right-angled outline (L, T, U ... after dropping vertices that sit within SIMPLIFY_M of the line through their neighbours) as
// the few largest rectangles that cover it, overlapping where its wings meet: each gets its own hipped roof, and where they cross
// they make the cross-hips and valleys of a real roof (the narrower wing's ridge is lower). null if the outline is not right-angled
// or needs more than maxParts rectangles. R = rectOf of the outline (its axes); the parts come back in rectOf's form.
function coverOrtho(r, R, maxParts, SIMPLIFY_M = 0.6, ANGLE_TOL = 0.17) {
  const [ux, uz] = R.u, vx = -uz, vz = ux, TOL = 0.4;
  let q = r.map((p) => [(p[0] - R.c[0]) * ux + (p[1] - R.c[1]) * uz, (p[0] - R.c[0]) * vx + (p[1] - R.c[1]) * vz]);
  for (let again = true; again && q.length > 4;) {
    again = false;
    for (let i = 0; i < q.length; i++) {
      const a = q[(i + q.length - 1) % q.length], b = q[i], c = q[(i + 1) % q.length], L = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1;
      if (Math.abs((c[0] - a[0]) * (a[1] - b[1]) - (a[0] - b[0]) * (c[1] - a[1])) / L < SIMPLIFY_M) { q.splice(i, 1); again = true; break; }
    }
  }
  for (let i = 0; i < q.length; i++) {
    const a = q[(i + q.length - 1) % q.length], b = q[i], c = q[(i + 1) % q.length];
    const e = [b[0] - a[0], b[1] - a[1]], f = [c[0] - b[0], c[1] - b[1]];
    if (Math.abs(e[0] * f[0] + e[1] * f[1]) > ANGLE_TOL * Math.hypot(...e) * Math.hypot(...f)) return null;
  }
  const uniq = (v) => { const o = []; for (const x of [...v].sort((m, n) => m - n)) if (!o.length || x - o[o.length - 1] > TOL) o.push(x); return o; };
  const xs = uniq(q.map((p) => p[0])), ys = uniq(q.map((p) => p[1])), nx = xs.length - 1, ny = ys.length - 1;
  if (nx < 1 || ny < 1 || nx > 7 || ny > 7) return null;
  const inside = [], done = [];
  for (let i = 0; i < nx; i++) { inside.push([]); done.push([]); for (let j = 0; j < ny; j++) { inside[i].push(pointInRing((xs[i] + xs[i + 1]) / 2, (ys[j] + ys[j + 1]) / 2, q)); done[i].push(false); } }
  const full = (i0, i1, j0, j1) => { for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) if (!inside[i][j]) return false; return true; };
  const parts = [];
  for (;;) {
    let seed = null, seedA = 0;
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) if (inside[i][j] && !done[i][j]) { const A = (xs[i + 1] - xs[i]) * (ys[j + 1] - ys[j]); if (A > seedA) { seedA = A; seed = [i, j]; } }
    if (!seed) break;
    if (parts.length >= maxParts) return null;
    let best = null;
    for (let i0 = 0; i0 <= seed[0]; i0++) for (let i1 = seed[0]; i1 < nx; i1++) for (let j0 = 0; j0 <= seed[1]; j0++) for (let j1 = seed[1]; j1 < ny; j1++) {
      if (!full(i0, i1, j0, j1)) continue;
      const A = (xs[i1 + 1] - xs[i0]) * (ys[j1 + 1] - ys[j0]);
      if (!best || A > best.A) best = { A, i0, i1, j0, j1 };
    }
    for (let i = best.i0; i <= best.i1; i++) for (let j = best.j0; j <= best.j1; j++) done[i][j] = true;
    const wu = xs[best.i1 + 1] - xs[best.i0], wv = ys[best.j1 + 1] - ys[best.j0], cu = (xs[best.i1 + 1] + xs[best.i0]) / 2, cv = (ys[best.j1 + 1] + ys[best.j0]) / 2;
    const c = [R.c[0] + cu * ux + cv * vx, R.c[1] + cu * uz + cv * vz];
    parts.push(wu >= wv ? { c, u: [ux, uz], a: wu / 2, b: wv / 2 } : { c, u: [vx, vz], a: wv / 2, b: wu / 2 });
  }
  return parts.length ? parts : null;
}

// A pitched roof over the outline's rectangle (rectOf), from the eave at y0 up to the ridge at y1 (LOOK.PITCHED.SHAPE). Gable ends
// are wall (wall colour, no windows); slopes are roof. Normals are each face's own (flat shaded, as the walls are).
function pitchedRoof(buf, R, y0, y1, wallC, roofC, P) {
  const o = P.OVERHANG_M, a = R.a + o, b = R.b + o, [ux, uz] = R.u, vx = -uz, vz = ux;
  const at = (u, v, y) => [R.c[0] + u * ux + v * vx, y, R.c[1] + u * uz + v * vz];
  const hip = P.SHAPE !== 'gable', r = hip ? Math.max(0, a - b) : a;   // the ridge runs from -r to r along u
  // the eave drops by the overhang's share of the slope, so the eaves stand out and down, as real ones do
  const ye = y0 - o * (y1 - y0) / Math.max(0.1, R.b);
  const E = [at(-a, -b, ye), at(a, -b, ye), at(a, b, ye), at(-a, b, ye)], K = [at(-r, 0, y1), at(r, 0, y1)];
  const face = (pts, c) => {
    // normal of the first three points, flipped to face up / out
    const [A, B, C] = pts, e1 = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], e2 = [C[0] - A[0], C[1] - A[1], C[2] - A[2]];
    let n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length - R.c[0], cz = pts.reduce((s, p) => s + p[2], 0) / pts.length - R.c[1];
    const flip = n[1] < -1e-6 || (Math.abs(n[1]) <= 1e-6 && n[0] * cx + n[2] * cz < 0);
    const L = Math.hypot(...n) || 1; n = n.map((x) => Math.round((flip ? -x : x) / L * 127));
    const i0 = buf.n;
    for (const p of pts) { buf.pos.push(...p); buf.nrm.push(...n); buf.col.push(...c); buf.fac.push(-1, -1); }
    for (let i = 1; i + 1 < pts.length; i++) { if (flip) buf.idx.push(i0, i0 + i + 1, i0 + i); else buf.idx.push(i0, i0 + i, i0 + i + 1); }
  };
  // the two long slopes (trapezoids for a hip, rectangles for a gable) and the two ends (hip slopes, or gable walls standing on the walls' top)
  face([E[0], E[1], K[1], K[0]], roofC);
  face([E[2], E[3], K[0], K[1]], roofC);
  // a hip's end slopes, or a gable's triangular end walls (drawn in the eaves' plane: 0.35 m out from the wall, not seen at this scale)
  face([E[1], E[2], K[1]], hip ? roofC : wallC); face([E[3], E[0], K[0]], hip ? roofC : wallC);
}

// A hipped roof over any outline (v2/skeleton.js: every wall's slope at one pitch, hips and valleys where they meet): each strip is
// drawn with its own wall's plane normal, so one slope shades as one face. roof: { sk, eave, slope } (pitchedOf).
function skeletonRoof(buf, roof, roofC) {
  const { sk, eave, slope } = roof, P = sk.ccw;
  for (const f of sk.faces) {
    const a = P[f.e], b = P[(f.e + 1) % P.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / L, nz = (b[0] - a[0]) / L;
    const k = Math.hypot(slope, 1), n = [Math.round(-slope * nx / k * 127), Math.round(127 / k), Math.round(-slope * nz / k * 127)];
    // a face is one polygon in its plane (often not convex: it bends where a neighbour's hip or valley does)
    const pts = f.pts.map((q) => [q[0], eave + slope * q[2], q[1]]), i0 = buf.n;
    for (const p of pts) { buf.pos.push(...p); buf.nrm.push(...n); buf.col.push(...roofC); buf.fac.push(-1, -1); }
    for (const t of ShapeUtils.triangulateShape(f.pts.map((q) => new Vector2(q[0], q[1])), [])) {
      // wound to face up: y of (B-A) x (C-A) > 0
      const [A, B, C] = t.map((k) => pts[k]), up = (B[2] - A[2]) * (C[0] - A[0]) - (B[0] - A[0]) * (C[2] - A[2]);
      if (up >= 0) buf.idx.push(i0 + t[0], i0 + t[1], i0 + t[2]); else buf.idx.push(i0 + t[0], i0 + t[2], i0 + t[1]);
    }
  }
}

// ── buildings ──────────────────────────────────────────────────────────
async function buildBuildings() {
  const OR = LOOK.OUTER_ROOFS || { ON: false }, roofsP = OR.ON ? getJSON(SOURCES.roofs).catch(() => ({})) : Promise.resolve({});
  const [campus, lidar, downtown, southbank, east] = await Promise.all([getJSON(SOURCES.campus), getJSON(SOURCES.lidar).catch(() => ({})), getJSON(SOURCES.downtown).catch((e) => { postMessage({ type: 'error', msg: 'downtown massing: ' + e.message }); return { rows: [] }; }), getJSON(SOURCES.southbank).catch(() => ({ rows: [] })), LOOK.EAST && LOOK.EAST.ON ? getJSON(SOURCES.east).catch(() => ({ rows: [] })) : { rows: [] }]);
  const SB = LOOK.SOUTH_BANK || { ON: false }; let nSmall = 0;
  if (SB.ON) for (const r of southbank.rows || []) {
    if (r.p90 < SB.SMALL_BELOW_M && r.g && Math.abs(area(polysOf(r.g)[0]?.[0] || [])) < SB.SMALL_AREA_M2) { nSmall++; continue; }
    downtown.rows.push(r);
  }
  // the east blocks' City outlines: 29 % of their corners sit on a straight wall (within LOOK.EAST.JOG_M of the line through their
  // neighbours); each was one more wall quad and roof triangle, ~150,000 triangles in all, for nothing a visitor can see
  for (const r of east.rows || []) { if (LOOK.EAST.JOG_M) r.jog = LOOK.EAST.JOG_M; downtown.rows.push(r); }
  const nEast = (east.rows || []).length;
  const L = lidar.buildings || {};
  const ROOFS = (await roofsP).roofs || {};
  // the campus file's roofs measured in the same aerial (LOOK.CAMPUS_ROOFS): the next add() takes CAMPUS_ROOF once, set per row below
  const CR = LOOK.CAMPUS_ROOFS && LOOK.CAMPUS_ROOFS.ON ? (await getJSON(SOURCES.campusRoofs).catch(() => ({}))).roofs || {} : {};
  let CAMPUS_ROOF = null; N_CAMPUS_ROOFS = 0;
  const PO = LOOK.PITCHED && LOOK.PITCHED.ON && LOOK.PITCHED.OUTER ? new Set((await getJSON(SOURCES.pitched).catch(() => ({}))).ids || []) : new Set();
  let nRoofs = 0;
  // stale footprints the repo already excludes (data/building_overrides.json, "exclude": true, keyed by Overture id): not drawn in v2 either
  const OV = await getJSON(SOURCES.overrides).catch(() => ({})); const OVB = OV.buildings || {};
  const EXCLUDED = new Set(Object.entries(OVB).filter(([, v]) => v && v.exclude).map(([k]) => k));
  const WALL = hexToLinear(LOOK.BUILDING_WALL), ROOF = hexToLinear(LOOK.BUILDING_ROOF), T = LOOK.BUILDING_TINT;
  const out = new Map();
  let nGarages = 0, nShops = 0, nFloors = 0; const nTyped = {};
  let nCampus = 0, nDown = 0, nDup = 0, nLidar = 0, nPitched = 0, nSkeleton = 0;
  // a pitched roof where the scan measured one (LOOK.PITCHED): one outline, no holes, close to a rectangle, not a tall block
  const pitchedOf = (s, polys, h, maxArea = LOOK.PITCHED && LOOK.PITCHED.MAX_AREA_M2, simplifyM, angleTol, maxParts) => {
    const P = LOOK.PITCHED;
    if (!P || !P.ON || !s || s.roof !== 'pitched' || s.rv || polys.length !== 1 || polys[0].length !== 1 || h > P.MAX_HEIGHT_M) return null;
    const ring = polys[0][0], R = rectOf(ring);
    if (!R || Math.abs(area(ring)) > maxArea) return null;
    const parts = R.k >= P.RECT_MIN ? [R] : coverOrtho(ring, R, maxParts || P.MAX_PARTS, simplifyM, angleTol);
    if (!parts) {
      // not a few rectangles (a slanted wall, a bay, many wings): the outline's own hipped roof (LOOK.PITCHED.SKELETON), its slope
      // lowered as the rectangles' is when the roof would be more than MAX_RISE_SHARE of the building
      if (!P.SKELETON) return null;
      const sk = hipRoof(simplifyRing(ring, simplifyM ?? P.SKELETON_SIMPLIFY_M), { start: -P.OVERHANG_M });
      if (!sk || !(sk.tEnd > 0)) return null;
      const rise = Math.min(sk.tEnd * P.PITCH, h * P.MAX_RISE_SHARE);
      nSkeleton++;
      return { sk, eave: h - rise, slope: rise / sk.tEnd };
    }
    // the widest part's ridge is the building's top; a narrower wing's ridge is lower by the same pitch
    const bMax = Math.max(...parts.map((q) => q.b)), rise = Math.min(bMax * P.PITCH, h * P.MAX_RISE_SHARE);
    return { parts, eave: h - rise, ridge: (q) => h - rise + rise * q.b / bMax };
  };
  // an outer block the bake lists as pitched (outer_pitched.json: a dark roof in the aerial; a large one also on a residential
  // parcel), one level: pitchedOf's shape rules as above, up to the bake's own size limit (LOOK.PITCHED.OUTER_MAX_AREA_M2)
  let nPitchedOuter = 0;
  const outerPitched = (id, polys, levels) => {
    if (!PO.has(id) || levels.length !== 1 || levels[0].y0 !== 0) return null;
    const P = LOOK.PITCHED;
    const roof = pitchedOf({ roof: 'pitched' }, polys, levels[0].y1, P.OUTER_MAX_AREA_M2, P.OUTER_SIMPLIFY_M, P.OUTER_ANGLE_TOL, P.OUTER_MAX_PARTS);
    if (roof) nPitchedOuter++;
    return roof;
  };

  // A coarse grid of the campus outlines, so downtown rows that the campus file already has are dropped.
  const GRID = 50, grid = new Map();
  const put = (x, z, v) => { const k = Math.floor(x / GRID) + ',' + Math.floor(z / GRID); (grid.get(k) || grid.set(k, []).get(k)).push(v); };

  // the camera's collision footprints (flycam.js CollisionField): every level of every building, outer ring + holes, with its top
  const CO = { coords: [], ringStart: [0], polyRing: [0], polyTop: [], polyId: [], ids: [], idIndex: new Map() };
  const collide = (id, levels) => {
    let k = CO.idIndex.get(id); if (k == null) { k = CO.ids.length; CO.ids.push(id); CO.idIndex.set(id, k); }
    for (const lv of levels) for (const rings of lv.polys) {
      for (const r of rings) { for (const p of r) CO.coords.push(p[0], p[1]); CO.ringStart.push(CO.coords.length / 2); }
      CO.polyRing.push(CO.ringStart.length - 1); CO.polyTop.push(lv.y1); CO.polyId.push(k);
    }
  };
  // roofLin: the measured roof colour (outer blocks); roof (optional, campus plain buildings): { parts: rectangles in rectOf's form,
  // eave, ridge(part) } -> walls up to the eave, a pitched roof up to the levels' top (one level only)
  const add = (id, polys, levels, wd, rd, roofLin, roof = null, facCls = -1) => {
    collide(String(id), levels);
    const [cx, cz] = centroid(polys[0][0]);
    if (CAMPUS_ROOF) { roofLin = CAMPUS_ROOF; CAMPUS_ROOF = null; }
    const buf = tiles(out, keyOf(cx, cz));
    const wallC = to8(wd ? mix(WALL, hueOf(wd, WALL), T) : WALL);
    const roofC = to8(roofLin ? mix(ROOF, roofLin, OR.STRENGTH) : rd ? mix(ROOF, hueOf(rd, ROOF), T) : ROOF);
    const start = buf.n;
    // the storey height: the class of building by its height (LOOK.FACADE.STOREYS), then stretched so the top is a whole storey
    // (under a pitched roof the storeys fill the walls up to the eave; whether it is tall enough for windows is still asked of its top,
    // so a one-storey house under a roof keeps its one row of windows)
    const top = Math.max(...levels.map((lv) => lv.y1)), H = roof ? roof.eave : top;
    let ci = facCls >= 0 ? facCls : LOOK.FACADE.STOREYS.findIndex((c) => H <= c[0]); if (ci < 0) ci = LOOK.FACADE.STOREYS.length - 1;
    const cls = LOOK.FACADE.STOREYS[ci]; FAC_CLASS = ci;
    const storeyM = top >= LOOK.FACADE.MIN_HEIGHT_M ? H / (FLOORS || Math.max(1, Math.round(H / cls[1]))) : 0;
    FLOORS = 0;
    if (roof) { extrude(buf, polys[0], 0, roof.eave, wallC, roofC, storeyM, LOOK.PITCHED.LID ? LOOK.PITCHED.LID_DROP_M : true); if (roof.sk) skeletonRoof(buf, roof, roofC); else for (const q of roof.parts) pitchedRoof(buf, q, roof.eave, roof.ridge(q), wallC, roofC, LOOK.PITCHED); nPitched++; }
    else for (const lv of levels) for (const rings of lv.polys) extrude(buf, rings, lv.y0, lv.y1, wallC, roofC, storeyM);
    if (buf.n > start) { buf.ids.push(id); buf.starts.push(start); buf.counts.push(buf.n - start); }
  };

  for (const f of campus.features) {
    if (EXCLUDED.has(String(f.properties && f.properties.id))) continue;
    const p = f.properties, g = f.geometry;
    if (!g) continue;
    const polys = polysOf(g.coordinates);
    if (!polys.length) continue;
    const s = L[p.id];
    if (CR[p.id]) { CAMPUS_ROOF = photoRoof(CR[p.id], OR.MIN_PHOTO || 0); N_CAMPUS_ROOFS++; }
    let h = p.final_height;
    if (s && s.h && !s.rv) { h = s.h; nLidar++; }
    h = Math.max(MIN_HEIGHT_M, h || DEFAULT_HEIGHT_M);
    add(p.id, polys, [{ polys, y0: 0, y1: h }], p.wd, p.rd, null, pitchedOf(s, polys, h));
    outlineById.set(String(p.id).slice(0, 8), polys.map((r) => r[0]));
    for (const rings of polys) { const [cx, cz] = centroid(rings[0]); put(cx, cz, rings[0]); for (const q of rings[0]) put(q[0], q[1], rings[0]); }
    nCampus++;
  }

  for (const r of downtown.rows) {
    if (!r.g) continue;
    const polys = r.jog ? polysOf(r.g).map((p) => p.map((q) => dropJogs(q, r.jog))) : polysOf(r.g);
    if (!polys.length) continue;
    const [cx, cz] = centroid(polys[0][0]);
    const near = grid.get(Math.floor(cx / GRID) + ',' + Math.floor(cz / GRID));
    if (near && near.some((ring) => pointInRing(cx, cz, ring))) { nDup++; continue; }
    const levels = [];
    if (Array.isArray(r.lv) && r.lv.length) {
      let y0 = 0;
      for (const [top, plans] of r.lv) {
        if (MASSING_CAP_M[r.id] != null && top > MASSING_CAP_M[r.id] + 0.01) continue;
        const lp = plans ? polysOf(plans) : polys;
        if (top > y0) levels.push({ polys: lp, y0, y1: top });
        y0 = Math.max(y0, top);
      }
    } else {
      const h = r.p90 || r.osm_h || r.city_h || DEFAULT_HEIGHT_M;
      levels.push({ polys, y0: 0, y1: Math.max(MIN_HEIGHT_M, h) });
    }
    const pr = OR.ON && ROOFS[String(r.id)];
    const garage = r.k === 'parking' && LOOK.FACADE.GARAGE_CLASS != null && LOOK.FACADE.GARAGE_ON !== false;
    const shop = r.k === 'retail' && LOOK.FACADE.RETAIL_CLASS != null && LOOK.FACADE.RETAIL_ON !== false;
    const typed = !garage && !shop && LOOK.FACADE.TYPES_ON !== false && LOOK.FACADE.TYPE_CLASS ? LOOK.FACADE.TYPE_CLASS[r.k] : null;
    if (garage) nGarages++;
    if (shop) nShops++;
    if (typed != null) nTyped[r.k] = (nTyped[r.k] || 0) + 1;
    if (r.fl > 0 && LOOK.FACADE.OSM_FLOORS !== false) { FLOORS = r.fl; nFloors++; }
    add(String(r.id), polys, levels, null, null, pr ? photoRoof(pr, OR.MIN_PHOTO || 0) : null, outerPitched(String(r.id), polys, levels),
      garage ? LOOK.FACADE.GARAGE_CLASS : shop ? LOOK.FACADE.RETAIL_CLASS : typed != null ? typed : -1);
    if (pr) nRoofs++;
    nDown++;
  }

  const list = [], transfer = [];
  for (const [key, buf] of out) { const o = buf.pack(); o.key = key; list.push(o); transfer.push(o.pos.buffer, o.nrm.buffer, o.col.buffer, o.fac.buffer, o.idx.buffer, o.starts.buffer, o.counts.buffer); }
  postMessage({ type: 'buildings', tiles: list }, transfer);
  const co = { coords: new Float32Array(CO.coords), ringStart: new Uint32Array(CO.ringStart), polyRing: new Uint32Array(CO.polyRing),
    polyTop: new Float32Array(CO.polyTop), polyId: new Uint32Array(CO.polyId), ids: CO.ids };
  postMessage({ type: 'collide', data: co }, [co.coords.buffer, co.ringStart.buffer, co.polyRing.buffer, co.polyTop.buffer, co.polyId.buffer]);
  return { campus: nCampus, downtown: nDown, downtownDropped: nDup, lidarHeights: nLidar, southBankHouses: nSmall, eastRows: nEast, photoRoofs: nRoofs, pitchedRoofs: nPitched, pitchedOuter: nPitchedOuter, skeletonRoofs: nSkeleton, garages: nGarages, shops: nShops, types: nTyped, osmFloors: nFloors, tiles: list.length };
}

// ── ribbons (roads, sidewalks) ─────────────────────────────────────────
// A polyline as a flat strip on y=0: two vertices per point, offset along the averaged (mitred, capped) normal.
function ribbon(buf, pts, w, c) {
  if (pts.length < 2) return;
  const h = w / 2, b = buf.n;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], a = pts[Math.max(0, i - 1)], n = pts[Math.min(pts.length - 1, i + 1)];
    let d1x = p[0] - a[0], d1z = p[1] - a[1], d2x = n[0] - p[0], d2z = n[1] - p[1];
    const l1 = Math.hypot(d1x, d1z) || 1, l2 = Math.hypot(d2x, d2z) || 1;
    d1x /= l1; d1z /= l1; d2x /= l2; d2z /= l2;
    if (i === 0) { d1x = d2x; d1z = d2z; }
    if (i === pts.length - 1) { d2x = d1x; d2z = d1z; }
    let nx = -(d1z + d2z), nz = d1x + d2x;
    let nl = Math.hypot(nx, nz);
    if (nl < 1e-6) { nx = -d2z; nz = d2x; nl = 1; }
    nx /= nl; nz /= nl;
    const cos = nx * -d2z + nz * d2x;           // miter length = 1 / cos(half angle), capped
    const m = h / Math.max(0.5, cos);
    buf.pos.push(p[0] + nx * m, 0, p[1] + nz * m, p[0] - nx * m, 0, p[1] - nz * m);
    buf.col.push(...c, ...c);
  }
  for (let i = 0; i < pts.length - 1; i++) {
    const k = b + i * 2;
    buf.idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
  }
}
function fixUp(buf) {
  // make every triangle face up (+y), whatever the line's direction
  const P = buf.pos, I = buf.idx;
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
    const ny = (P[b + 2] - P[a + 2]) * (P[c] - P[a]) - (P[b] - P[a]) * (P[c + 2] - P[a + 2]);
    if (ny < 0) { const s = I[t + 1]; I[t + 1] = I[t + 2]; I[t + 2] = s; }
  }
}
function sendRibbons(type, map) {
  const list = [], transfer = [];
  for (const [key, buf] of map) { fixUp(buf); const o = buf.pack(false); o.key = key; list.push(o); transfer.push(o.pos.buffer, o.col.buffer, o.idx.buffer); }
  postMessage({ type, tiles: list }, transfer);
  return list.length;
}

async function buildRoads() {
  const roads = await getJSON(SOURCES.roads);
  const out = new Map();
  const cols = {};
  for (const [k, v] of Object.entries(LOOK.ROAD)) cols[k] = to8(hexToLinear(v));
  const cycle = to8(hexToLinear(LOOK.CYCLE));
  let n = 0;
  for (const f of roads.features) {
    const p = f.properties, g = f.geometry;
    if (!g || g.type !== 'LineString' || p.k === 'stopbar') continue;
    const pts = ringLocalLine(g.coordinates);
    if (pts.length < 2) continue;
    const mid = pts[pts.length >> 1];
    if (mid[0] < ROAD_BOX.minX || mid[0] > ROAD_BOX.maxX || mid[1] < ROAD_BOX.minZ || mid[1] > ROAD_BOX.maxZ) continue;
    const buf = tiles(out, ribbonKey(mid[0], mid[1]));
    if (p.k === 'cycle') ribbon(buf, pts, LOOK.CYCLE_WIDTH_M, cycle);
    else ribbon(buf, pts, (p.w || 7) * LOOK.ROAD_WIDTH_SCALE, cols[p.c] || cols.default);
    n++;
  }
  return { roads: n, tiles: sendRibbons('roads', out) };
}
function ringLocalLine(coords) {
  const out = [];
  for (const [lon, lat] of coords) { const p = toLocal(lon, lat); const q = out[out.length - 1]; if (!q || Math.hypot(q[0] - p[0], q[1] - p[1]) > 0.05) out.push(p); }
  return out;
}

// Sidewalks: the walking graph's own edges (the router walks exactly these), minus plaza chords, road legs and crossings.
async function buildSidewalks() {
  const w = await getJSON(SOURCES.walk);
  const q = w.q;
  const X = [], Z = [];
  let ax = 0, ay = 0;
  for (let i = 0; i < w.n.x.length; i++) { ax += w.n.x[i]; ay += w.n.y[i]; const p = toLocal(ax * q, ay * q); X.push(p[0]); Z.push(p[1]); }
  const skip = new Set();
  for (const list of [w.re || [], w.pe || []]) { let k = 0; for (const d of list) { k += d; skip.add(k); } }
  const out = new Map();
  const c = to8(hexToLinear(LOOK.SIDEWALK));
  let a = 0, n = 0;
  for (let e = 0; e < w.e.a.length; e++) {
    a += w.e.a[e];
    const b = a + w.e.b[e];
    if (skip.has(e) || (w.e.f[e] & 2)) continue;
    const pts = [[X[a], Z[a]], [X[b], Z[b]]];
    const buf = tiles(out, ribbonKey((X[a] + X[b]) / 2, (Z[a] + Z[b]) / 2));
    ribbon(buf, pts, LOOK.SIDEWALK_WIDTH_M, c);
    n++;
  }
  return { sidewalks: n, tiles: sendRibbons('sidewalks', out) };
}

// Trees are NOT built here any more: data/canopy_detected.json was detected on Esri World Imagery, which a public product may not
// use (2026-10-18). v2/trees.js draws trees from the City's inventories and its 2025 aerial (scripts/v2/street_trees.py) instead.
// The outlines are still kept by id (buildBuildings fills this map).
const outlineById = new Map();

onmessage = async (ev) => {
  const m = ev.data;
  if (m.type !== 'init') return;
  LOOK = m.look;
  if (m.origin) setOrigin(m.origin.lat, m.origin.lon);
  const stats = {};
  const t0 = performance.now();
  const step = async (name, fn) => {
    try { Object.assign(stats, { [name]: await fn() }); postMessage({ type: 'log', msg: `${name} ${Math.round(performance.now() - t0)} ms` }); }
    catch (e) { postMessage({ type: 'error', msg: name + ': ' + (e && e.message) }); }
  };
  // Order = what the eye needs first.
  await step('roads', buildRoads);
  await step('buildings', buildBuildings);
  await step('sidewalks', buildSidewalks);
  if (stats.buildings) stats.buildings.campusRoofs = N_CAMPUS_ROOFS;
  postMessage({ type: 'done', stats, ms: Math.round(performance.now() - t0) });
};
