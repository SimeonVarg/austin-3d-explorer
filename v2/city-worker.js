// Builds the city's plain geometry off the main thread: extruded building outlines, road and sidewalk ribbons, tree points.
// It only READS the repo's data files (the same ones the old app uses); nothing here is baked or written.
//
// Messages out (all arrays are transferred, not copied):
//   {type:'buildings', tiles:[{key, pos, nrm, col, idx, ids, starts, counts}]}   one merged mesh per 250 m tile
//   {type:'roads', tiles:[{key, pos, col, idx}]}  {type:'sidewalks', tiles:[...]}  {type:'trees', data:Float32Array[x,z,r,h,shade]*}
//   {type:'log', msg}  {type:'error', msg}  {type:'done', stats}
import { ShapeUtils, Vector2 } from './vendor/three/build/three.core.js';
import { toLocal, tileOf, setOrigin } from './geo.js';

const DATA = (p) => new URL('../data/' + p, import.meta.url).href;
const SOURCES = {
  campus: 'snapshots/2026-09-15/buildings.detailed.geojson',
  lidar: 'lidar_heights.json',
  downtown: 'outer/downtown_massing.json',
  overrides: 'building_overrides.json',   // its "exclude": true rows (stale footprints, by Overture id) are left out here too
  roads: 'roads.geojson',
  walk: 'walk_graph.json',
};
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
function extrude(buf, rings, y0, y1, wallC, roofC, storeyM) {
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
  const contour = rings[0].map((p) => new Vector2(p[0], p[1]));
  const holes = rings.slice(1).map((h) => h.map((p) => new Vector2(p[0], p[1])));
  let tris;
  try { tris = ShapeUtils.triangulateShape(contour, holes); } catch (e) { return; }
  const flat = rings.flat();
  const b = buf.n;
  for (const p of flat) { buf.pos.push(p[0], y1, p[1]); buf.nrm.push(0, 127, 0); buf.col.push(...roofC); buf.fac.push(-1, -1); }
  for (const t of tris) {
    const A = flat[t[0]], B = flat[t[1]], C = flat[t[2]];
    // y of (B-A) x (C-A) = uz*vx - ux*vz; it must be positive (facing up)
    const ny = (B[1] - A[1]) * (C[0] - A[0]) - (B[0] - A[0]) * (C[1] - A[1]);
    if (ny >= 0) buf.idx.push(b + t[0], b + t[1], b + t[2]); else buf.idx.push(b + t[0], b + t[2], b + t[1]);
  }
}

// ── buildings ──────────────────────────────────────────────────────────
async function buildBuildings() {
  const [campus, lidar, downtown] = await Promise.all([getJSON(SOURCES.campus), getJSON(SOURCES.lidar).catch(() => ({})), getJSON(SOURCES.downtown).catch((e) => { postMessage({ type: 'error', msg: 'downtown massing: ' + e.message }); return { rows: [] }; })]);
  const L = lidar.buildings || {};
  // stale footprints the repo already excludes (data/building_overrides.json, "exclude": true, keyed by Overture id): not drawn in v2 either
  const OV = await getJSON(SOURCES.overrides).catch(() => ({})); const OVB = OV.buildings || {};
  const EXCLUDED = new Set(Object.entries(OVB).filter(([, v]) => v && v.exclude).map(([k]) => k));
  const WALL = hexToLinear(LOOK.BUILDING_WALL), ROOF = hexToLinear(LOOK.BUILDING_ROOF), T = LOOK.BUILDING_TINT;
  const out = new Map();
  let nCampus = 0, nDown = 0, nDup = 0, nLidar = 0;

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
  const add = (id, polys, levels, wd, rd) => {
    collide(String(id), levels);
    const [cx, cz] = centroid(polys[0][0]);
    const buf = tiles(out, keyOf(cx, cz));
    const wallC = to8(wd ? mix(WALL, hueOf(wd, WALL), T) : WALL);
    const roofC = to8(rd ? mix(ROOF, hueOf(rd, ROOF), T) : ROOF);
    const start = buf.n;
    // the storey height: the class of building by its height (LOOK.FACADE.STOREYS), then stretched so the top is a whole storey
    const H = Math.max(...levels.map((lv) => lv.y1));
    let ci = LOOK.FACADE.STOREYS.findIndex((c) => H <= c[0]); if (ci < 0) ci = LOOK.FACADE.STOREYS.length - 1;
    const cls = LOOK.FACADE.STOREYS[ci]; FAC_CLASS = ci;
    const storeyM = H >= LOOK.FACADE.MIN_HEIGHT_M ? H / Math.max(1, Math.round(H / cls[1])) : 0;
    for (const lv of levels) for (const rings of lv.polys) extrude(buf, rings, lv.y0, lv.y1, wallC, roofC, storeyM);
    if (buf.n > start) { buf.ids.push(id); buf.starts.push(start); buf.counts.push(buf.n - start); }
  };

  for (const f of campus.features) {
    if (EXCLUDED.has(String(f.properties && f.properties.id))) continue;
    const p = f.properties, g = f.geometry;
    if (!g) continue;
    const polys = polysOf(g.coordinates);
    if (!polys.length) continue;
    const s = L[p.id];
    let h = p.final_height;
    if (s && s.h && !s.rv) { h = s.h; nLidar++; }
    h = Math.max(MIN_HEIGHT_M, h || DEFAULT_HEIGHT_M);
    add(p.id, polys, [{ polys, y0: 0, y1: h }], p.wd, p.rd);
    outlineById.set(String(p.id).slice(0, 8), polys.map((r) => r[0]));
    for (const rings of polys) { const [cx, cz] = centroid(rings[0]); put(cx, cz, rings[0]); for (const q of rings[0]) put(q[0], q[1], rings[0]); }
    nCampus++;
  }

  for (const r of downtown.rows) {
    if (!r.g) continue;
    const polys = polysOf(r.g);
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
    add(String(r.id), polys, levels, null, null);
    nDown++;
  }

  const list = [], transfer = [];
  for (const [key, buf] of out) { const o = buf.pack(); o.key = key; list.push(o); transfer.push(o.pos.buffer, o.nrm.buffer, o.col.buffer, o.fac.buffer, o.idx.buffer, o.starts.buffer, o.counts.buffer); }
  postMessage({ type: 'buildings', tiles: list }, transfer);
  const co = { coords: new Float32Array(CO.coords), ringStart: new Uint32Array(CO.ringStart), polyRing: new Uint32Array(CO.polyRing),
    polyTop: new Float32Array(CO.polyTop), polyId: new Uint32Array(CO.polyId), ids: CO.ids };
  postMessage({ type: 'collide', data: co }, [co.coords.buffer, co.ringStart.buffer, co.polyRing.buffer, co.polyTop.buffer, co.polyId.buffer]);
  return { campus: nCampus, downtown: nDown, downtownDropped: nDup, lidarHeights: nLidar, tiles: list.length };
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
  bridgePlan = planBridges(roads);
  const out = new Map();
  const cols = {};
  for (const [k, v] of Object.entries(LOOK.ROAD)) cols[k] = to8(hexToLinear(v));
  const cycle = to8(hexToLinear(LOOK.CYCLE));
  let n = 0;
  for (let fi = 0; fi < roads.features.length; fi++) {
    const f = roads.features[fi], p = f.properties, g = f.geometry;
    if (!g || g.type !== 'LineString' || p.k === 'stopbar') continue;
    if (bridgePlan && bridgePlan.raised.has(fi)) continue;   // a raised deck replaces its flat strip (no road drawn on the water under it)
    const pts = ringLocalLine(g.coordinates);
    if (pts.length < 2) continue;
    const mid = pts[pts.length >> 1];
    if (mid[0] < ROAD_BOX.minX || mid[0] > ROAD_BOX.maxX || mid[1] < ROAD_BOX.minZ || mid[1] > ROAD_BOX.maxZ) continue;
    const buf = tiles(out, ribbonKey(mid[0], mid[1]));
    if (p.k === 'cycle') ribbon(buf, pts, LOOK.CYCLE_WIDTH_M, cycle);
    else { ribbon(buf, pts, (p.w || 7) * LOOK.ROAD_WIDTH_SCALE, cols[p.c] || cols.default); lightRoads.push([pts, (p.w || 7) * LOOK.ROAD_WIDTH_SCALE, p.c]); }
    n++;
  }
  lightJunctions();
  return { roads: n, tiles: sendRibbons('roads', out) };
}
let bridgePlan = null;

// ── street light (LOOK.STREET_LIGHT, drawn by v2/street-light.js) ─────────
// Each road (and each raised deck, at its height) as one strip for its lamps' light: per vertex the centre point, the offset to the
// strip's edge (signed: the two sides), and [distance along the road (m), road class index, side]. The page widens the strip about
// its centre where it is under MIN_HALF_PX on screen, so the offset stays separate from the centre.
const lights = { pos: [], off: [], u: [], idx: [] }, lightRoads = [];
// Light adds, so where roads cross their strips would double the light over the junction. At a junction the lesser road (the
// narrower; on a tie, the more north-south one) stops its strip at the other's lit edge (half width + EDGE_M). Only an END of a
// strip is trimmed, and only against a road that meets it at an angle: a road that continues as the next map piece is untouched.
function lightJunctions() {
  const L = LOOK.STREET_LIGHT;
  if (!L || !L.ON) return;
  const key = (q) => Math.round(q[0] * 2) + ',' + Math.round(q[1] * 2), at = new Map();
  const unit = (a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1; return [dx / l, dz / l]; };
  lightRoads.forEach(([pts, w], i) => {
    for (let t = 0; t < pts.length; t++) {
      const k = key(pts[t]), d = unit(pts[Math.max(0, t - 1)], pts[Math.min(pts.length - 1, t + 1)]);
      (at.get(k) || at.set(k, []).get(k)).push([i, w / 2 + L.EDGE_M, d]);
    }
  });
  const ANGLE_COS = Math.cos(35 * Math.PI / 180);
  // how far the end of road i (half width h, direction d) at point q gives way
  const reach = (i, h, d, q) => {
    let r = 0;
    for (const [j, hj, dj] of at.get(key(q)) || []) {
      if (j === i || Math.abs(d[0] * dj[0] + d[1] * dj[1]) > ANGLE_COS) continue;
      if (hj > h + 1e-6 || (Math.abs(hj - h) <= 1e-6 && Math.abs(dj[0]) > Math.abs(d[0]))) r = Math.max(r, hj);
    }
    return r;
  };
  // drop length d from the start of a polyline (null when nothing is left)
  const cut = (pts, d) => {
    let left = d;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], s = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (s > left) { const f = left / s; return [[a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f], ...pts.slice(i)]; }
      left -= s;
    }
    return null;
  };
  lightRoads.forEach(([pts, w, c], i) => {
    const h = w / 2 + L.EDGE_M, n = pts.length;
    const r0 = reach(i, h, unit(pts[0], pts[1]), pts[0]), r1 = reach(i, h, unit(pts[n - 2], pts[n - 1]), pts[n - 1]);
    let p = r0 > 0 ? cut(pts, r0) : pts;
    if (p && p.length >= 2 && r1 > 0) { const q = cut(p.slice().reverse(), r1); p = q && q.reverse(); }
    if (p && p.length >= 2) lightStrip(p.map((q) => [q[0], 0, q[1]]), w, c);
  });
  lightRoads.length = 0;
}
function lightStrip(pts, w, cls) {
  const L = LOOK.STREET_LIGHT;
  if (!L || !L.ON || pts.length < 2) return;
  const keys = Object.keys(L.CLASS), ci = Math.max(0, keys.indexOf(cls in L.CLASS ? cls : 'default'));
  const h = w / 2 + L.EDGE_M, b = lights.pos.length / 3;
  let u = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], a = pts[Math.max(0, i - 1)], n = pts[Math.min(pts.length - 1, i + 1)];
    if (i) u += Math.hypot(p[0] - a[0], p[2] - a[2]);
    let d1x = p[0] - a[0], d1z = p[2] - a[2], d2x = n[0] - p[0], d2z = n[2] - p[2];
    const l1 = Math.hypot(d1x, d1z) || 1, l2 = Math.hypot(d2x, d2z) || 1;
    d1x /= l1; d1z /= l1; d2x /= l2; d2z /= l2;
    if (i === 0) { d1x = d2x; d1z = d2z; }
    if (i === pts.length - 1) { d2x = d1x; d2z = d1z; }
    let nx = -(d1z + d2z), nz = d1x + d2x, nl = Math.hypot(nx, nz);
    if (nl < 1e-6) { nx = -d2z; nz = d2x; nl = 1; }
    nx /= nl; nz /= nl;
    const m = h / Math.max(0.8, nx * -d2z + nz * d2x);   // a short mitre: overlapping light adds, so a long spike would show
    for (const sd of [1, -1]) { lights.pos.push(p[0], p[1], p[2]); lights.off.push(nx * m * sd, nz * m * sd); lights.u.push(u, ci, sd); }
  }
  for (let i = 0; i < pts.length - 1; i++) { const k = b + i * 2; lights.idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
}
function sendLights() {
  if (!lights.idx.length) return { verts: 0 };
  const o = { pos: new Float32Array(lights.pos), off: new Float32Array(lights.off), u: new Float32Array(lights.u), idx: new Uint32Array(lights.idx) };
  postMessage({ type: 'lights', data: o }, [o.pos.buffer, o.off.buffer, o.u.buffer, o.idx.buffer]);
  return { verts: o.pos.length / 3, tris: o.idx.length / 3 };
}

// ── bridges (LOOK.BRIDGE) ───────────────────────────────────────────────
// The OSM bridge=yes road pieces (roads.geojson "bg") are joined into runs (pieces that meet end to end, one piece on each side of a
// joint). A run of MIN_RUN_M or more is drawn as a deck DECK_M up: a top in the road's colour, a concrete edge on each side, a dark
// underside, so it casts a shadow on the water. Past each end it comes down along the road that continues there over RAMP_M (when
// no road continues, inside the run's own ends). The run's own flat road strips are not drawn (buildRoads skips them).
// planBridges runs first, inside buildRoads, so the strips can be left out; buildBridges then makes the decks.
function planBridges(roads) {
  const B = LOOK.BRIDGE;
  if (!B || !B.ON) return null;
  const nodeKey = (p) => Math.round(p[0]) + ',' + Math.round(p[1]);
  const segs = [];
  for (let fi = 0; fi < roads.features.length; fi++) {
    const f = roads.features[fi], p = f.properties, g = f.geometry;
    if (!g || g.type !== 'LineString' || p.k !== 'road') continue;
    const pts = ringLocalLine(g.coordinates);
    if (pts.length < 2) continue;
    const mid = pts[pts.length >> 1];
    if (mid[0] < ROAD_BOX.minX - 500 || mid[0] > ROAD_BOX.maxX + 500 || mid[1] < ROAD_BOX.minZ - 500 || mid[1] > ROAD_BOX.maxZ + 500) continue;
    segs.push({ pts, w: (p.w || 7) * LOOK.ROAD_WIDTH_SCALE, c: p.c, name: p.name || '', bg: !!p.bg, fi, a: nodeKey(pts[0]), b: nodeKey(pts[pts.length - 1]) });
  }
  const at = new Map();   // node -> segment indices
  segs.forEach((s, i) => { for (const k of [s.a, s.b]) (at.get(k) || at.set(k, []).get(k)).push(i); });
  const lenOf = (pts) => { let L = 0; for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return L; };
  // a segment's points oriented to start at node k
  const from = (s, k) => (s.a === k ? s.pts : s.pts.slice().reverse());
  const otherEnd = (s, k) => (s.a === k ? s.b : s.a);

  // runs: walk bridge pieces through joints where exactly two bridge pieces meet
  const used = new Set(), runs = [];
  const bridgeAt = (k) => (at.get(k) || []).filter((j) => segs[j].bg);
  for (let i = 0; i < segs.length; i++) {
    if (!segs[i].bg || used.has(i)) continue;
    used.add(i);
    const members = [i];
    let pts = segs[i].pts.map((q) => [q[0], q[1], segs[i].w]), a = segs[i].a, b = segs[i].b;
    const grow = (end) => {
      for (;;) {
        const k = end ? b : a, nb = bridgeAt(k);
        if (nb.length !== 2) return;
        const j = nb.find((x) => !used.has(x));
        if (j === undefined) return;
        used.add(j); members.push(j);
        const add = from(segs[j], k).map((q) => [q[0], q[1], segs[j].w]);
        if (end) { pts = pts.concat(add.slice(1)); b = otherEnd(segs[j], k); }
        else { pts = add.reverse().slice(0, -1).concat(pts); a = otherEnd(segs[j], k); }
      }
    };
    grow(true); grow(false);
    const L = lenOf(pts);
    if (L >= B.MIN_RUN_M) runs.push({ pts, a, b, L, c: segs[i].c, name: segs[i].name, members });
  }
  const inRun = new Set(runs.flatMap((r) => r.members));

  // the approach past an end: follow road that is not part of a raised run from node k (same name first, else the widest) for up
  // to RAMP_M (short bridge pieces count as road: the one-way spurs where South 1st Street's bridge meets Riverside are bridges too)
  const approach = (k, name) => {
    const out = []; let left = B.RAMP_M, node = k;
    const seen = new Set();
    for (let hop = 0; hop < 6 && left > 0; hop++) {
      const cand = (at.get(node) || []).filter((j) => !inRun.has(j) && !seen.has(j));
      if (!cand.length) break;
      cand.sort((x, y) => ((segs[y].name === name) - (segs[x].name === name)) || (segs[y].w - segs[x].w));
      const j = cand[0]; seen.add(j);
      const p = from(segs[j], node);
      for (let t = 1; t < p.length && left > 0; t++) {
        const q = out.length ? out[out.length - 1] : [p[0][0], p[0][1]];
        const d = Math.hypot(p[t][0] - q[0], p[t][1] - q[1]);
        if (d <= left) { out.push([p[t][0], p[t][1], segs[j].w]); left -= d; }
        else { const f = left / d; out.push([q[0] + (p[t][0] - q[0]) * f, q[1] + (p[t][1] - q[1]) * f, segs[j].w]); left = 0; }
      }
      node = otherEnd(segs[j], node);
    }
    return out;
  };
  return { B, runs, approach, raised: new Set([...inRun].map((j) => segs[j].fi)) };
}
async function buildBridges() {
  if (!bridgePlan) return { bridges: 0 };
  const { B, runs, approach } = bridgePlan;
  const cols = {};
  for (const [k, v] of Object.entries(LOOK.ROAD)) cols[k] = to8(hexToLinear(v));
  const side = to8(hexToLinear(B.SIDE)), under = to8(hexToLinear(B.UNDER));
  const ease = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
  const out = new Map();
  for (const r of runs) {
    const pre = approach(r.a, r.name).reverse(), post = approach(r.b, r.name);
    // points at most STEP_M apart, so a ramp inside a long straight piece bends where it should (a 260 m piece has two points)
    const path = [], raw = pre.concat(r.pts, post), STEP_M = 10;
    let nPre = 0, nRun = 0;
    for (let i = 0; i < raw.length; i++) {
      if (i) { const a = raw[i - 1], q = raw[i], n = Math.ceil(Math.hypot(q[0] - a[0], q[1] - a[1]) / STEP_M);
        for (let t = 1; t < n; t++) path.push([a[0] + (q[0] - a[0]) * t / n, a[1] + (q[1] - a[1]) * t / n, q[2]]); }
      path.push(raw[i]);
      if (i === pre.length) nPre = path.length - 1;
      if (i === pre.length + r.pts.length - 1) nRun = path.length - 1;
    }
    // distance along the path; height: up over the approach before, level over the run, down over the approach after
    const s = [0];
    for (let i = 1; i < path.length; i++) s.push(s[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]));
    const s0 = s[nPre], s1 = s[nRun], S = s[s.length - 1];
    const rin = pre.length ? s0 : Math.min(B.RAMP_M, r.L / 3), rout = post.length ? S - s1 : Math.min(B.RAMP_M, r.L / 3);
    const h = s.map((v) => B.DECK_M * Math.min(ease(v / Math.max(1, rin)), ease((S - v) / Math.max(1, rout))));
    // one mesh for every deck top and underside and one for every edge: 18 km of deck is about 22,000 triangles, and on the owner's
    // Mac a draw call costs about as much as 4,000 (one a map square was 48 calls)
    deck(tiles(out, 'decks'), tiles(out, 'decks:edge'), path, h, cols[r.c] || cols.default, side, under, B.THICK_M);
    lightStrip(path.map((q, i) => [q[0], h[i] + 0.05, q[1]]), path.reduce((t, q) => t + q[2], 0) / path.length, r.c);
  }
  const list = [], transfer = [];
  for (const [key, buf] of out) { const o = buf.pack(true); o.key = key; list.push(o); transfer.push(o.pos.buffer, o.nrm.buffer, o.col.buffer, o.idx.buffer); }
  postMessage({ type: 'bridges', tiles: list }, transfer);
  return { bridges: runs.length, bridgeM: Math.round(runs.reduce((t, r) => t + r.L, 0)) };
}
// A deck along path [x, z, width] at heights h: top and underside into buf, the two edges into edge (they take no shadow: an edge
// 1.8 m tall right under the deck's rim falls inside the rim's own shadow-map texel and drew dark blue in full sun); each quad wound
// to face its own normal.
function deck(top_, edge, path, h, top, side, under, thick) {
  const n = path.length, L = [], R = [], N = [];
  for (let i = 0; i < n; i++) {
    const p = path[i], a = path[Math.max(0, i - 1)], q = path[Math.min(n - 1, i + 1)];
    let d1x = p[0] - a[0], d1z = p[1] - a[1], d2x = q[0] - p[0], d2z = q[1] - p[1];
    const l1 = Math.hypot(d1x, d1z) || 1, l2 = Math.hypot(d2x, d2z) || 1;
    d1x /= l1; d1z /= l1; d2x /= l2; d2z /= l2;
    if (i === 0) { d1x = d2x; d1z = d2z; }
    if (i === n - 1) { d2x = d1x; d2z = d1z; }
    let nx = -(d1z + d2z), nz = d1x + d2x, nl = Math.hypot(nx, nz);
    if (nl < 1e-6) { nx = -d2z; nz = d2x; nl = 1; }
    nx /= nl; nz /= nl;
    const m = p[2] / 2 / Math.max(0.5, nx * -d2z + nz * d2x);
    L.push([p[0] + nx * m, p[1] + nz * m]); R.push([p[0] - nx * m, p[1] - nz * m]); N.push([nx, nz]);
  }
  const quad = (v, nrm, c, buf = top_) => {
    // v: four [x, y, z] corners in strip order (0-1 one end, 2-3 the other); nrm: four normals
    const b = buf.n;
    for (let k = 0; k < 4; k++) { buf.pos.push(...v[k]); buf.nrm.push(...nrm[k].map((x) => Math.round(x * 127))); buf.col.push(...c); }
    const ux = v[1][0] - v[0][0], uy = v[1][1] - v[0][1], uz = v[1][2] - v[0][2], wx = v[2][0] - v[0][0], wy = v[2][1] - v[0][1], wz = v[2][2] - v[0][2];
    const gx = uy * wz - uz * wy, gy = uz * wx - ux * wz, gz = ux * wy - uy * wx;
    const want = nrm[0].map((x, k) => x + nrm[3][k]);
    if (gx * want[0] + gy * want[1] + gz * want[2] >= 0) buf.idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
    else buf.idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
  };
  const UP = [0, 1, 0], DOWN = [0, -1, 0];
  const lift = 0.05;   // the deck's top never sits exactly on the ground plane (no fight with the ground photo at the ramp feet)
  for (let i = 0; i < n - 1; i++) {
    const t0 = h[i] + lift, t1 = h[i + 1] + lift, b0 = Math.max(lift / 2, h[i] - thick), b1 = Math.max(lift / 2, h[i + 1] - thick);
    quad([[L[i][0], t0, L[i][1]], [R[i][0], t0, R[i][1]], [L[i + 1][0], t1, L[i + 1][1]], [R[i + 1][0], t1, R[i + 1][1]]], [UP, UP, UP, UP], top);
    const nl0 = [N[i][0], 0, N[i][1]], nl1 = [N[i + 1][0], 0, N[i + 1][1]], nr0 = nl0.map((x) => -x), nr1 = nl1.map((x) => -x);
    quad([[L[i][0], t0, L[i][1]], [L[i][0], b0, L[i][1]], [L[i + 1][0], t1, L[i + 1][1]], [L[i + 1][0], b1, L[i + 1][1]]], [nl0, nl0, nl1, nl1], side, edge);
    quad([[R[i][0], t0, R[i][1]], [R[i][0], b0, R[i][1]], [R[i + 1][0], t1, R[i + 1][1]], [R[i + 1][0], b1, R[i + 1][1]]], [nr0, nr0, nr1, nr1], side, edge);
    if (h[i] > thick || h[i + 1] > thick)
      quad([[L[i][0], b0, L[i][1]], [R[i][0], b0, R[i][1]], [L[i + 1][0], b1, L[i + 1][1]], [R[i + 1][0], b1, R[i + 1][1]]], [DOWN, DOWN, DOWN, DOWN], under);
  }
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
  await step('bridges', buildBridges);
  await step('lights', async () => sendLights());
  await step('sidewalks', buildSidewalks);
  postMessage({ type: 'done', stats, ms: Math.round(performance.now() - t0) });
};
