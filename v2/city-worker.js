// Builds the city's plain geometry off the main thread: extruded building outlines, road and sidewalk ribbons, tree points.
// It only READS the repo's data files (the same ones the old app uses); nothing here is baked or written.
//
// Messages out (all arrays are transferred, not copied):
//   {type:'buildings', tiles:[{key, pos, nrm, col, idx, ids, starts, counts}]}   one merged mesh per 250 m tile
//   {type:'roads', tiles:[{key, pos, col, idx}]}  {type:'sidewalks', tiles:[...]}  {type:'trees', data:Float32Array[x,z,r,h,shade]*}
//   {type:'log', msg}  {type:'error', msg}  {type:'done', stats}
import './opus/again.js';   // (a list that did not arrive is asked for again: without it the plain houses or the streets were missing for the whole visit)
import { ShapeUtils, Vector2 } from './vendor/three/build/three.core.js';
import { toLocal, tileOf, setOrigin } from './geo.js';
import { GROUND_LOOK } from './street-look.js';
import { farWalls, boxPaint } from './opus/walls-far.js';

const DATA = (p) => new URL('../data/' + p, import.meta.url).href;
const SOURCES = {
  campus: 'snapshots/2026-09-15/buildings.detailed.geojson',
  lidar: 'lidar_heights.json',
  downtown: 'outer/downtown_massing.json',
  southbank: 'outer/southbank_massing.json',
  east: 'outer/east_massing.json',             // east of I-35 (scripts/bake_east_massing.py; houses already left out), same rows   // the south shore under the Lady Bird Lake camera (scripts/bake_southbank_massing.py), same rows
  roofs: 'outer/outer_roofs.json',           // the outer blocks' roof colours from the aerial (scripts/outer_roofs.py)
  overrides: 'building_overrides.json',   // its "exclude": true rows (stale footprints, by Overture id) are left out here too
  roads: 'roads.geojson',
  walk: 'walk_graph.json',
};
const DEFAULT_HEIGHT_M = 9;       // an outline with no height anywhere
let N_OUTER_WALLS = 0;            // outer blocks whose walls LOOK.OUTER_WALLS coloured (stats.outerWalls)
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
    const o = { pos: new Float32Array(this.pos), col: this.fine ? new Uint16Array(this.col) : new Uint8Array(this.col), idx: new Uint32Array(this.idx) };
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
  const OR = LOOK.OUTER_ROOFS || { ON: false }, roofsP = OR.ON ? getJSON(SOURCES.roofs).catch(() => ({})) : Promise.resolve({});
  const [campus, lidar, downtown, southbank, east] = await Promise.all([getJSON(SOURCES.campus), getJSON(SOURCES.lidar).catch(() => ({})), getJSON(SOURCES.downtown).catch((e) => { postMessage({ type: 'error', msg: 'downtown massing: ' + e.message }); return { rows: [] }; }), getJSON(SOURCES.southbank).catch(() => ({ rows: [] })), LOOK.EAST && LOOK.EAST.ON ? getJSON(SOURCES.east).catch(() => ({ rows: [] })) : { rows: [] }]);
  const SB = LOOK.SOUTH_BANK || { ON: false }; let nSmall = 0;
  const outer = new Set();   // the rows of the outer bakes (south bank, east and its frames): LOOK.OUTER_WALLS colours their walls
  if (SB.ON) for (const r of southbank.rows || []) {
    if (r.p90 < SB.SMALL_BELOW_M && r.g && Math.abs(area(polysOf(r.g)[0]?.[0] || [])) < SB.SMALL_AREA_M2) { nSmall++; continue; }
    downtown.rows.push(r); outer.add(r);
  }
  // the east blocks' City outlines: 29 % of their corners sit on a straight wall (within LOOK.EAST.JOG_M of the line through their
  // neighbours); each was one more wall quad and roof triangle, ~150,000 triangles in all, for nothing a visitor can see
  for (const r of east.rows || []) { if (LOOK.EAST.JOG_M) r.jog = LOOK.EAST.JOG_M; downtown.rows.push(r); outer.add(r); }
  // LOOK.OUTER_WALLS: an outer block's wall hue is one of the campus buildings' wall colours (the same palette, in the same shares),
  // picked by the block's id, so a block keeps its colour on every visit
  const OW = LOOK.OUTER_WALLS || { ON: false }, PAL = OW.ON ? campus.features.map((f) => f.properties && f.properties.wd).filter(Boolean) : [];
  const wallOf = (id) => { let h = 2166136261; for (const ch of String(id)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return PAL[(h >>> 0) % PAL.length]; };
  N_OUTER_WALLS = 0;
  // the next add()'s outer wall hue and its tint (set per row below, used once: a variable, so add()'s arguments stay as they were)
  let OUTER_WD = null, OUTER_WT = 0;
  const nEast = (east.rows || []).length;
  const L = lidar.buildings || {};
  const ROOFS = (await roofsP).roofs || {};
  let nRoofs = 0;
  // stale footprints the repo already excludes (data/building_overrides.json, "exclude": true, keyed by Overture id): not drawn in v2 either
  const OV = await getJSON(SOURCES.overrides).catch(() => ({})); const OVB = OV.buildings || {};
  const EXCLUDED = new Set(Object.entries(OVB).filter(([, v]) => v && v.exclude).map(([k]) => k));
  // The Erwin Center was removed before the 2025 orthophoto. Its old
  // footprint in the campus snapshot is now an open site.
  const expanded = new URLSearchParams(self.location.search).get('north') === '1';
  if (expanded) {
    EXCLUDED.add('86eafbb4-19ff-467f-a42d-e3815a1545ca');
    // The transit layer supplies the shelter roofs and posts. These
    // outlines would otherwise be extruded into solid buildings.
    EXCLUDED.add('131df653-bcbd-4a1f-8d4f-ac8bd6e37568'); // stop 498
    EXCLUDED.add('30769120-a485-4ef4-956a-d8faf90c9a4e'); // stop 5178
    EXCLUDED.add('41458f7b-1f9f-42a1-adb6-f9124265d28a'); // stop 2003
    EXCLUDED.add('ab07f989-d8ef-4b6e-a47a-6dba8f3954c6'); // stop 494
    EXCLUDED.add('af6c7091-2f81-42fd-8c92-f9126a4d40ba'); // stop 2079
    EXCLUDED.add('7101fe93-4d43-45c9-be02-a8ead940ad8b'); // stop 5024
    EXCLUDED.add('002ab119-7cd1-494b-b103-5f5f8b70fa5a'); // stop 5863
    EXCLUDED.add('794d90f5-2d87-4455-815c-8f455ee55d67'); // stop 5175
    EXCLUDED.add('ec1e77bc-33a1-493c-a574-5871a94f3508'); // stop 4135
    EXCLUDED.add('89924d16-9d0e-4722-8afc-cda04730699d'); // stop 593
    // The downtown dataset also contains these ten outlines. With
    // campus footprints gone, duplicate suppression no longer hides them.
    for(let i=0;i<10;i++)EXCLUDED.add('w152892571'+i);
    EXCLUDED.add('44e5078e-9651-49f4-8e64-6737f39a9bfb'); // Blanton plaza
    EXCLUDED.add('6939670a-b74a-4f4d-b42f-4a87d60ce91f'); // Blanton plaza
    EXCLUDED.add('4a7b9425-3af6-4aed-b416-9b25ee6f1e2e'); // Blanton plaza
    EXCLUDED.add('8dcd88b6-50db-40d6-8913-4faa582a191c'); // Blanton plaza
    EXCLUDED.add('f6fbb1e7-945c-47ff-8071-17af0ea713cc'); // Blanton plaza
    EXCLUDED.add('bab781de-605a-4df3-b7d3-3e1870ef9363'); // Blanton plaza
    EXCLUDED.add('15499cfe-be58-4a75-81dd-001238a5538e'); // Blanton plaza
    EXCLUDED.add('b8d14732-9d80-4ec1-ab35-117321242d3a'); // Blanton plaza
    EXCLUDED.add('fe5816e6-a0eb-486c-981f-86c688e84153'); // Blanton plaza
    EXCLUDED.add('476da41f-4fb8-4ac4-88d0-da3862c84378'); // Blanton plaza
  }
  const WALL = hexToLinear(LOOK.BUILDING_WALL), ROOF = hexToLinear(LOOK.BUILDING_ROOF), T = LOOK.BUILDING_TINT;
  const PAINT = await boxPaint(self.location.search);           // (opus=1) every plain block in the measured colours of its finished building; ?boxpaint=0
  const FARW = PAINT && PAINT.all ? null : await farWalls(self.location.search, !PAINT);   // (opus=1) real paint and stone colours for the plain blocks (without the list, or for a block that it does not know)
  const out = new Map();
  let nGarages = 0, nShops = 0, nFloors = 0; const nTyped = {};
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
  const add = (id, polys, levels, wd, rd, roofLin, facCls = -1) => {
    collide(String(id), levels);
    const [cx, cz] = centroid(polys[0][0]);
    const buf = tiles(out, keyOf(cx, cz));
    const wallC = to8(wd ? mix(WALL, hueOf(wd, WALL), T) : OUTER_WD ? mix(WALL, hueOf(OUTER_WD, WALL), OUTER_WT) : WALL); OUTER_WD = null; const own = FARW && FARW(id, polys[0][0], levels, wd); if (own) wallC.splice(0, 3, ...to8(own));
    const roofC = to8(roofLin ? mix(ROOF, roofLin, OR.STRENGTH) : rd ? mix(ROOF, hueOf(rd, ROOF), T) : ROOF);
    // (the measured colours in 65,536 steps: a dark roof has only 5 to 10 of the 256 linear ones, and rounding gave every second one a mauve or green cast)
    if (PAINT) { const paint = PAINT(id), fine = (c, p) => c.splice(0, 3, ...(p ? p.map((v) => Math.round(v * 65535)) : c.map((v) => v * 257))); fine(wallC, paint && paint.wall); fine(roofC, paint && paint.roof); buf.fine = true; }
    const start = buf.n;
    // the storey height: the class of building by its height (LOOK.FACADE.STOREYS), then stretched so the top is a whole storey
    const H = Math.max(...levels.map((lv) => lv.y1));
    let ci = facCls >= 0 ? facCls : LOOK.FACADE.STOREYS.findIndex((c) => H <= c[0]); if (ci < 0) ci = LOOK.FACADE.STOREYS.length - 1;
    const cls = LOOK.FACADE.STOREYS[ci]; FAC_CLASS = ci;
    const storeyM = H >= LOOK.FACADE.MIN_HEIGHT_M ? H / (FLOORS || Math.max(1, Math.round(H / cls[1]))) : 0;
    FLOORS = 0;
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
    if (!r.g || (expanded && EXCLUDED.has(String(r.id)))) continue;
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
    const wd = PAL.length && outer.has(r) ? wallOf(r.id) : null;
    if (wd) { N_OUTER_WALLS++; OUTER_WD = wd; OUTER_WT = OW.TINT; }
    const garage = r.k === 'parking' && LOOK.FACADE.GARAGE_CLASS != null && LOOK.FACADE.GARAGE_ON !== false;
    const shop = r.k === 'retail' && LOOK.FACADE.RETAIL_CLASS != null && LOOK.FACADE.RETAIL_ON !== false;
    const typed = !garage && !shop && LOOK.FACADE.TYPES_ON !== false && LOOK.FACADE.TYPE_CLASS ? LOOK.FACADE.TYPE_CLASS[r.k] : null;
    if (garage) nGarages++;
    if (shop) nShops++;
    if (typed != null) nTyped[r.k] = (nTyped[r.k] || 0) + 1;
    if (r.fl > 0 && LOOK.FACADE.OSM_FLOORS !== false) { FLOORS = r.fl; nFloors++; }
    add(String(r.id), polys, levels, null, null, pr ? photoRoof(pr, OR.MIN_PHOTO || 0) : null,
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
  return { campus: nCampus, downtown: nDown, downtownDropped: nDup, lidarHeights: nLidar, southBankHouses: nSmall, eastRows: nEast, photoRoofs: nRoofs, garages: nGarages, shops: nShops, types: nTyped, osmFloors: nFloors, tiles: list.length };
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
    else ribbon(buf, pts, (p.w || 7) * LOOK.ROAD_WIDTH_SCALE, cols[p.c] || cols.default);
    n++;
  }
  return { roads: n, tiles: sendRibbons('roads', out) };
}
let bridgePlan = null;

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
    segs.push({ pts, w: (p.w || 7) * LOOK.ROAD_WIDTH_SCALE, c: p.c, name: p.name || '', bg: !!p.bg, p, fi, a: nodeKey(pts[0]), b: nodeKey(pts[pts.length - 1]) });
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
    if (L >= B.MIN_RUN_M) runs.push({ pts, a, b, L, c: segs[i].c, name: segs[i].name, members, lead: segs[members.reduce((x, y) => (lenOf(segs[y].pts) > lenOf(segs[x].pts) ? y : x))].p });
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
  const side = to8(hexToLinear(B.SIDE)), under = to8(hexToLinear(B.UNDER)), top = B.TOP ? to8(hexToLinear(B.TOP)) : null;
  const ease = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
  const out = new Map(), body = [], own = [];
  // I-35 downtown and the lake's street bridges have a body of their own (opus-proof/next/i35/tools): their runs get no deck here. Not loaded: the decks as before
  for (const f of BODIES) try { const L = await footBridges(f); body.push(...L); own.push(...L.runs); } catch (e) { console.warn(f, e.message); }
  for (const r of runs) {
    if (own.some((o) => r.pts.some((q) => Math.hypot(q[0] - o[0], q[1] - o[1]) < 2))) continue;
    const pre = approach(r.a, r.name).reverse(), post = approach(r.b, r.name);
    if (DECK_ROAD) { deckRoad(tiles(out, 'decks'), tiles(out, 'decks:edge'), r, pre, post, B, ease); continue; }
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
    deck(tiles(out, 'decks'), tiles(out, 'decks:edge'), path, h, top || cols[r.c] || cols.default, side, under, B.THICK_M);
  }
  const list = [...body], transfer = body.flatMap((o) => [o.pos.buffer, o.nrm.buffer, o.col.buffer, o.idx.buffer]);
  for (const [key, buf] of out) { const o = buf.pack(true); o.key = key; list.push(o); transfer.push(o.pos.buffer, o.nrm.buffer, o.col.buffer, o.idx.buffer); }
  if (FOOT_BRIDGES) try { for (const o of await footBridges()) { list.push(o); transfer.push(o.pos.buffer, o.nrm.buffer, o.col.buffer, o.idx.buffer); } } catch (e) { console.warn('foot bridges', e.message); }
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
// With ?opus=1 a deck is a ROAD (?deckroad=0: one plain slab as before). LOOK.BRIDGE.TOP was fitted to the old light; in the new one that colour
// is as bright as a pale concrete slab. So the top is laid in strips side by side (never one over the other, so nothing can flicker): asphalt as dark as
// the painted streets it meets, lane lines, walks one kerb up, parapets. Only corner colours, the same material: no new program.
// The foot bridges over the lake, its boardwalks and the railroad bridge: roads.geojson gives no foot way the bridge mark, so planBridges never sees them and they lay flat on the
// water. Baked by lanes/walls/tools/foot_bridges.py; they go the same way as the road decks (same material, no new program). ?footbridges=0 leaves them out
const FOOT_BRIDGES = (() => { const q = new URLSearchParams(self.location.search); return (q.get('opus') === '1' || q.get('lite') === '1') && q.get('footbridges') !== '0'; })();
const BODIES = (() => { const q = new URLSearchParams(self.location.search); return FOOT_BRIDGES ? ['freeway', 'lake'].filter((k) => q.get(k + 'body') !== '0') : []; })();      // ?freewaybody=0, ?lakebody=0: as before
async function footBridges(file = 'foot-bridges') {
  const r = await fetch(new URL(`./opus/${file}.bin.gz`, import.meta.url)); if (!r.ok) throw Error(r.status);
  let b = new Uint8Array(await r.arrayBuffer()); if (b[0] === 31 && b[1] === 139) b = new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  const n = new DataView(b.buffer, b.byteOffset).getUint32(0, true), J = JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + n))), list = []; let at = b.byteOffset + 4 + n;
  if (at % 4) { b = b.slice(4 + n); at = 0; }
  for (const { key, o, u, v, i } of J.meshes) {
    const P = new Int16Array(b.buffer, at, v * 3), N = new Int8Array(b.buffer, at + v * 6, v * 3), C = new Uint8Array(b.buffer, at + v * 9, v * 3), pos = new Float32Array(v * 3), nrm = new Int8Array(v * 3), col = new Uint8Array(v * 3);
    for (let a = 0; a < 3; a++) for (let k = 0; k < v; k++) { pos[k * 3 + a] = P[a * v + k] * u[a] + o[a]; nrm[k * 3 + a] = N[a * v + k]; col[k * 3 + a] = C[a * v + k]; }
    at += v * 12; const idx = new Uint32Array(i), I = new Int32Array(b.buffer, at, i); at += i * 4; let last = 0; for (let k = 0; k < i; k++) idx[k] = last += I[k];
    list.push({ key, pos, nrm, col, idx });
  }
  list.runs = J.runs || [];
  return list;
}
const DECK_ROAD = (() => { const q = new URLSearchParams(self.location.search); return (q.get('opus') === '1' || q.get('lite') === '1') && q.get('deckroad') !== '0'; })();
const DR = { ASPHALT: [8, 8, 8], CONCRETE: [10, 10, 9], WHITE: [60, 60, 57], YELLOW: [60, 38, 6], WALK: [27, 25, 22], RAIL: [30, 28, 25], SIDE: [26, 25, 22], UNDER: [13, 12, 11],   // linear x 255
  RAIL_W: .3, RAIL_H: .9, KERB_M: .06, DASH_M: 3.05, PERIOD_M: 12.2 };
// measured in the City's 2025 aerial, metres from the yellow line: kerb, outer edge, dashed lines, solid lines (Lady Bird Lake's three street bridges)
const DECK_MEASURED = { 'South Congress Avenue 18.8': [8.7, 12.4, [3], [6.4]], 'South 1st Street 27.4': [11.9, 14.9, [3.2, 6.2], [9.2, 9.6]], 'South Lamar Boulevard 15.2': [6.4, 7.6, [3.6], []] };
function deckProfile(p, w) {
  const m = p.ow ? null : DECK_MEASURED[p.name + ' ' + w], hw = w / 2, lines = [];              // lines: [offset (+ = right of the way it runs), width, colour, dashed]
  const both = (o, ...a) => lines.push([-o, ...a], [o, ...a]);
  if (m) { both(.15, .12, DR.YELLOW, false); for (const o of m[2]) both(o, .14, DR.WHITE, true); for (const o of m[3]) both(o, .14, DR.WHITE, false); return { kerb: m[0], edge: m[1], lines }; }
  const lw = 3.4, n = Math.max(1, p.ln || Math.round((w - 1.6) / lw)), l = p.bl ? 1.7 : 0, r = p.br ? 1.7 : 0;
  if (p.ow) {                                                                                   // one way: yellow on the left, white on the right
    const a = -hw + .8 + l, b = hw - .8 - r, s = (b - a) / n;
    lines.push([a, .14, DR.YELLOW, false], [b, .14, DR.WHITE, false]); for (let i = 1; i < n; i++) lines.push([a + s * i, .14, DR.WHITE, true]);
  } else if (n > 1) {
    const e = hw - .6 - Math.max(l, r), s = 2 * e / n, c = n % 2 ? s / 2 : 0;                    // an odd lane is the turn lane in the middle
    if (c) both(c, .14, DR.YELLOW, false); else both(.15, .12, DR.YELLOW, false);
    for (let i = 1; c + s * i < e - .5; i++) both(c + s * i, .14, DR.WHITE, true); both(e, .14, DR.WHITE, false);
  }
  return { kerb: hw - DR.RAIL_W, edge: hw, lines };
}
function deckRoad(top, edge, r, pre, post, B, ease) {
  const raw = pre.concat(r.pts, post), rs = [0];
  for (let i = 1; i < raw.length; i++) rs.push(rs[i - 1] + Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]));
  const S = rs[rs.length - 1], s0 = rs[pre.length], s1 = rs[pre.length + r.pts.length - 1];
  const rin = pre.length ? s0 : Math.min(B.RAMP_M, r.L / 3), rout = post.length ? S - s1 : Math.min(B.RAMP_M, r.L / 3);
  // the cross cuts: every bend of the line, and where a dash begins and ends
  const w0 = r.lead.w, F = deckProfile(r.lead, w0), dashes = F.lines.some((l) => l[3]);
  const path = [], s = [], put = (x, z, w, v) => { path.push([x, z, w]); s.push(v); }, D = DR.DASH_M, P = DR.PERIOD_M;
  for (let i = 0; i < raw.length; i++) {
    if (i) { const a = raw[i - 1], q = raw[i], L = rs[i] - rs[i - 1];
      for (let k = Math.floor(rs[i - 1] / P); k * P < rs[i]; k++) for (const v of dashes ? [k * P, k * P + D] : [k * P]) if (v > rs[i - 1] + 1.8 && v < rs[i] - 1.8) { const t = (v - rs[i - 1]) / L; put(a[0] + (q[0] - a[0]) * t, a[1] + (q[1] - a[1]) * t, q[2], v); } }
    put(raw[i][0], raw[i][1], raw[i][2], rs[i]);
  }
  const n = path.length, road = r.lead.s === 'roadconcrete' ? DR.CONCRETE : DR.ASPHALT, walk = F.edge - F.kerb > 1, X = [], N = [], Y = [], K = [];
  for (let i = 0; i < n; i++) {
    const p = path[i], a = path[Math.max(0, i - 1)], q = path[Math.min(n - 1, i + 1)], l1 = Math.hypot(p[0] - a[0], p[1] - a[1]) || 1, l2 = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    let d1x = (p[0] - a[0]) / l1, d1z = (p[1] - a[1]) / l1, d2x = (q[0] - p[0]) / l2, d2z = (q[1] - p[1]) / l2;
    if (i === 0) { d1x = d2x; d1z = d2z; } if (i === n - 1) { d2x = d1x; d2z = d1z; }
    let nx = -(d1z + d2z), nz = d1x + d2x, nl = Math.hypot(nx, nz); if (nl < 1e-6) { nx = -d2z; nz = d2x; nl = 1; } nx /= nl; nz /= nl;
    const m = 1 / Math.max(.5, nx * -d2z + nz * d2x), k = p[2] / w0, h = B.DECK_M * Math.min(ease(s[i] / Math.max(1, rin)), ease((S - s[i]) / Math.max(1, rout)));
    N.push([nx, nz]); K.push(k); Y.push(h);
    X.push((o) => { const v = (Math.abs(o) <= F.kerb ? o * k : Math.sign(o) * (F.kerb * k + Math.abs(o) - F.kerb)) * m; return [p[0] + nx * v, p[1] + nz * v]; });
  }
  const quad = (buf, v, nrm, c) => {                                                            // four corners in strip order, wound to face their own normal; c: one colour, or one for each end
    const b = buf.n, two = Array.isArray(c[0]);
    for (let k = 0; k < 4; k++) { buf.pos.push(v[k][0], v[k][1], v[k][2]); buf.nrm.push(Math.round(nrm[k][0] * 127), Math.round(nrm[k][1] * 127), Math.round(nrm[k][2] * 127)); const q = two ? c[k >> 1] : c; buf.col.push(q[0], q[1], q[2]); }
    const ux = v[1][0] - v[0][0], uy = v[1][1] - v[0][1], uz = v[1][2] - v[0][2], wx = v[2][0] - v[0][0], wy = v[2][1] - v[0][1], wz = v[2][2] - v[0][2], g = [uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx];
    if (g[0] * (nrm[0][0] + nrm[3][0]) + g[1] * (nrm[0][1] + nrm[3][1]) + g[2] * (nrm[0][2] + nrm[3][2]) >= 0) buf.idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); else buf.idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
  };
  // the strips from left to right: [from, to, colour (null = road), dashed, height over the road]
  const strips = [], inner = F.edge - DR.RAIL_W, lines = F.lines.filter((l) => Math.abs(l[0]) + l[1] / 2 < F.kerb - .05).sort((a, b) => a[0] - b[0]);
  if (walk) strips.push([-inner, -F.kerb, DR.WALK, false, 1]);
  let at = -F.kerb; for (const [o, wd, c, dash] of lines) { strips.push([at, o - wd / 2, null, false, 0], [o - wd / 2, o + wd / 2, c, dash, 0]); at = o + wd / 2; } strips.push([at, F.kerb, null, false, 0]);
  if (walk) strips.push([F.kerb, inner, DR.WALK, false, 1]);
  const UP = [0, 1, 0], DOWN = [0, -1, 0], lift = .05, at3 = (i, o, y) => { const q = X[i](o); return [q[0], y, q[1]]; };
  const solid = lines.filter((l) => !l[3] && l[2] === DR.WHITE).map((l) => Math.abs(l[0])), side = (j) => walk && solid.length && Math.min(Math.abs(strips[j][0]), Math.abs(strips[j][1])) >= Math.max(...solid) - .01 ? 2 : 0;   // the bicycle lanes are paler
  const worn = strips.map((_, j) => s.map((v) => { const t = Math.sin(v * .031 + j * 2.4 + w0) + Math.sin(v * .0117 + j * 1.3) > .55 ? 1 : 0; return road.map((c) => c + t + side(j)); }));   // a little older here and there, lane by lane
  for (let i = 0; i < n - 1; i++) {
    const t0 = Y[i] + lift, t1 = Y[i + 1] + lift, b0 = Math.max(lift / 2, Y[i] - B.THICK_M), b1 = Math.max(lift / 2, Y[i + 1] - B.THICK_M), g0 = Math.min(1, Y[i] / 1.5), g1 = Math.min(1, Y[i + 1] / 1.5);
    const mid = (s[i] + s[i + 1]) / 2, on = mid % P < D, fit = Math.min(K[i], K[i + 1]) > .8 && Math.max(K[i], K[i + 1]) < 1.25;   // where the road turns much narrower (a slip road) the lanes are not drawn
    const kb = DR.KERB_M, rl = DR.RAIL_H;
    strips.forEach(([a, b, c, dash, up], j) => {
      const u0 = t0 + up * kb * g0, u1 = t1 + up * kb * g1, col = up ? c : c && fit && (!dash || on) ? c : [worn[c ? j - 1 : j][i], worn[c ? j - 1 : j][i + 1]];
      quad(top, [at3(i, a, u0), at3(i, b, u0), at3(i + 1, a, u1), at3(i + 1, b, u1)], [UP, UP, UP, UP], col);
    });
    for (const g of [-1, 1]) {
      const n0 = [N[i][0] * g, 0, N[i][1] * g], n1 = [N[i + 1][0] * g, 0, N[i + 1][1] * g], m0 = n0.map((x) => -x), m1 = n1.map((x) => -x), E = F.edge * g, I = inner * g, C = F.kerb * g;
      const h0 = t0 + rl * g0, h1 = t1 + rl * g1, f0 = t0 + (walk ? kb * g0 : 0), f1 = t1 + (walk ? kb * g1 : 0);
      quad(edge, [at3(i, E, h0), at3(i, E, b0), at3(i + 1, E, h1), at3(i + 1, E, b1)], [n0, n0, n1, n1], DR.SIDE);
      quad(edge, [at3(i, I, h0), at3(i, E, h0), at3(i + 1, I, h1), at3(i + 1, E, h1)], [UP, UP, UP, UP], DR.RAIL);
      quad(edge, [at3(i, I, h0), at3(i, I, f0), at3(i + 1, I, h1), at3(i + 1, I, f1)], [m0, m0, m1, m1], DR.SIDE);
      if (walk) quad(edge, [at3(i, C, f0), at3(i, C, t0), at3(i + 1, C, f1), at3(i + 1, C, t1)], [m0, m0, m1, m1], DR.SIDE);
    }
    if (Y[i] > B.THICK_M || Y[i + 1] > B.THICK_M) quad(top, [at3(i, -F.edge, b0), at3(i, F.edge, b0), at3(i + 1, -F.edge, b1), at3(i + 1, F.edge, b1)], [DOWN, DOWN, DOWN, DOWN], DR.UNDER);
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
  // LOOK.OUTER_WALLS's count, read when the stats are sent (a getter: no line beside the steps, where other branches add theirs)
  Object.defineProperty(stats, 'outerWalls', { enumerable: true, get: () => N_OUTER_WALLS });
  const t0 = performance.now();
  const step = async (name, fn) => {
    try { Object.assign(stats, { [name]: await fn() }); postMessage({ type: 'log', msg: `${name} ${Math.round(performance.now() - t0)} ms` }); }
    catch (e) { postMessage({ type: 'error', msg: name + ': ' + (e && e.message) }); }
  };
  // Order = what the eye needs first.
  await step('roads', buildRoads);
  await step('buildings', buildBuildings);
  await step('bridges', buildBridges);
  await step('sidewalks', buildSidewalks);
  postMessage({ type: 'done', stats, ms: Math.round(performance.now() - t0) });
};
