// Building and apartment names over the city, and the card a click on a building opens.
//   - every Blender model by its name (v2/tiles/manifest.json), every apartment the finder knows (data/finder/homes.json), every
//     UT building the walking graph knows by its code;
//   - placed over the roof, nearest first, never two on top of each other, at most LABELS.MAX on screen;
//   - a name moves WITH its building: every name on screen is projected again on every frame the camera moves (cheap: a few
//     dozen points). Only the choice of WHICH names show (the declutter) runs at most every LAYOUT_MS; a name that leaves that
//     choice, or comes into it, fades (FADE_MS) instead of popping. (Owner, 2026-10-18: "the names for buildings update every
//     like 200 miliseconds fix that".)
//   - a click on a building (or its name) opens a small card: what it is, how tall, and for an apartment its walks to class
//     (the finder) or, for a UT building, a walk to it.
// Every look is a token here or in v2.css (.v2-label, #card).
import * as THREE from 'three';
import { toLocal } from './geo.js';
import { nameGone } from './opus/shapes-gone.js';
import { rayHits, rayHitSoon } from './opus/pick.js';

const LITE = typeof location !== 'undefined' && new URLSearchParams(location.search).get('lite') === '1';
export const LABELS = {
  MAX: 26, MAX_PHONE: LITE ? 8 : 12,              // names on screen at once
  NEAR_M: 60, FAR_M: 2600,             // camera distance range a name shows in
  FAR_LANDMARK_M: 4200,                // tall landmarks (over LANDMARK_TOP_M) show further out
  LANDMARK_TOP_M: 60,
  PAD_PX: 6,                           // free space kept round each name
  CHAR_PX: 7.2, LINE_PX: 16,           // size estimate of a name, before it is measured
  LAYOUT_MS: 120,                      // which names show is decided again at most this often while the camera moves
  LAYOUT_FAST_MS: 340,                 // ... and at most this often while it flies fast (22 Dec: it was a tenth of each picture)
  LIFT_KEEP_MS: 1500,                  // how long the answer "how high is the model here" is kept for a name
  FADE_MS: 220,                        // a name fades in or out over this (v2.css .v2-label transition: keep them equal)
  EDGE_PX: 2,                          // a shown name whose point leaves the screen by more than this is hidden at once (no fade)
  PICK_RADIUS_M: 45,                   // a click picks the nearest named building within this of the point hit
  CAMPUS_LABEL_Y_M: 18,                // a UT building has no height in the graph: its name sits this high
  HOME_LABEL_Y_M: 24,
  KIND: { blender: 'Building', home: 'Apartment', campus: 'UT building' },
  // At street level (the street lane, 2026-10-18; owner: names "crowd the whole view"): below LOW_CAMERA_M of camera height the
  // names thin out hard: only what is near (LOW_FAR_MIN_M, or LOW_FAR_PER_M per metre of height) or a landmark within
  // LOW_LANDMARK_M, at most LOW_MAX of them, and near names are allowed (LOW_NEAR_M) since that is what a walker reads.
  LOW_CAMERA_M: 40, LOW_FAR_MIN_M: 130, LOW_FAR_PER_M: 6, LOW_LANDMARK_M: 700, LOW_MAX: 5, LOW_MAX_PHONE: 3, LOW_NEAR_M: 12, LOW_ABOVE_EYE_M: 2,
  // One building, one name (2026-10-19 demo walk: "Rowling Hall" over "Robert B. Rowling Hall", "Will C. Hogg Bldg." over "Will
  // C. Hogg Building", "AT&T Executive Educ & Conf Center" printed on "AT&T Executive Education and Conference Center"). Two names
  // within SAME_M of each other are one building when every word of the shorter one is in the longer one (a word may be cut
  // short, "Educ" for "Education", or be the longer one's initials, "DKR"). The name added first is kept (the Blender models'
  // names come first, then the apartments, then the UT buildings); the other one gives it its code and address.
  SAME_M: 150, SAME_MIN_WORDS: 2,
  SAME_ABBR: { bldg: 'building', ctr: 'center', cntr: 'center', educ: 'education', conf: 'conference', univ: 'university', lab: 'laboratory', labs: 'laboratories', st: 'street', ave: 'avenue', tx: 'texas' },
  SAME_SKIP: ['the', 'and', 'of', 'at', 'for'],
  // ...and one building, one name by its FOOTPRINT, whatever the words (2026-10-24: "Moore-Hill Dormitory" over "Moore-Hill
  // Residence Hall (MHD)": the model carries the map's name, the walking graph the university's, and no word rule can know that
  // "dormitory" is "residence hall"). A UT building's doors each sit on the wall of the map outline they belong to: when at least
  // FOOT_SHARE of its doors lie within FOOT_DOOR_M of an outline a Blender model (or an apartment's model) owns, it is that
  // building. A model that several UT buildings land on (the DKR stands hold Bellmont Hall, the end-zone buildings) is a complex,
  // not one building: nothing merges there. Two Blender models never merge (two models are two buildings).
  FOOT_DOOR_M: 10, FOOT_SHARE: 0.75,
  // A name shows only when its point can be seen: a building between the camera and the name hides it (names of buildings behind
  // the Tower were drawn on its shaft). Tested on the camera's collision outlines and tops (flycam.js CollisionField), not on the
  // GPU: a march along the ray (about STEPS samples, each STEP_MIN_M to STEP_MAX_M apart), only where the ray is lower than the
  // tallest top in that 32 m square, and only in the throttled layout. The name's own building (its map outlines, or any outline
  // within OWN_M of its point) never hides it; an outline must stand MARGIN_M above the ray.
  OCCLUDE: { ON: true, STEPS: 120, STEP_MIN_M: 3, STEP_MAX_M: 12, OWN_M: 30, MARGIN_M: 1, MODEL_TOP_M: 255, REUSE: 0.02, BUDGET_MS: 3 },
  // A number pin of the finder (maplite.js MarkerLayer) on a name: the name moves up above the pin if there is room, else it hides
  // until the pin moves off it.
  OBSTACLE_GAP_PX: 2,
  LIFT_ABOVE_M: 4, TOP_BAND_PX: 56, LANDMARK_SLIDE_MIN: 0.35,
                                       // (a landmark's name slides down to stay on screen: below the title band, at least this share of its height up)
                    // a name lifted onto a Blender model's top sits this far above it (as the models' own names)
};

// words of a name, for "is this the same building": lower case, & = and, abbreviations spelt out, initials joined ("T. S." = "ts")
const known = new Map();   // (a name is asked for hundreds of times while the lists are joined)
function words(name) { let w = known.get(name); if (!w) known.set(name, w = split(name)); return w; }
function split(name) {
  const w = String(name).toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(Boolean);
  const out = [];
  for (let i = 0; i < w.length; i++) {
    if (/^[a-z]$/.test(w[i])) {
      let j = i, s = '';
      while (j < w.length && /^[a-z]$/.test(w[j])) s += w[j++];
      if (s.length > 1) { out.push(s); i = j - 1; continue; }
    }
    out.push(LABELS.SAME_ABBR[w[i]] || w[i]);
  }
  return out.filter((x) => !LABELS.SAME_SKIP.includes(x));
}
const GENERIC = ['hall', 'building', 'center', 'house', 'home', 'residence', 'dormitory', 'university'];
function sharesWord(a, b) { const B = words(b); return words(a).some((x) => x.length >= 3 && !GENERIC.includes(x) && B.includes(x)); }
export function sameBuilding(a, b) {
  const dx = a.x - b.x, dz = a.z - b.z; if (dx * dx + dz * dz > LABELS.SAME_M * LABELS.SAME_M) return false;
  let A = words(a.name), B = words(b.name);
  if (A.join(' ') === B.join(' ')) return true;
  if (A.length > B.length) [A, B] = [B, A];
  if (A.length < LABELS.SAME_MIN_WORDS) return false;
  const initials = B.map((x) => x[0]).join('');
  return A.every((x) => B.some((y) => y === x || (x.length >= 3 && y.startsWith(x))) || (x.length >= 3 && !/[aeiou]/.test(x) && initials.includes(x)));
}

// `list` into `items`: a name already there (same text, or sameBuilding) takes the newcomer's code, address and home instead of a
// second name. Returns how many were merged.
function absorb(o, it) { o.home ||= it.home; o.code ||= it.code; o.sub ||= it.sub; if (!o.ids?.length) o.ids = it.ids; if (!o.doors?.length) o.doors = it.doors; }
export function mergeNames(items, list) {
  let n = 0;
  for (const it of list) {
    const low = it.name.toLowerCase(), o = items.find((i) => (i.name.length === it.name.length && i.name.toLowerCase() === low) || sameBuilding(i, it));
    if (o) { absorb(o, it); n++; continue; }
    items.push(it);
  }
  return n;
}

// The map outlines (CollisionField entries) a Blender model or an apartment's model owns, by its map ids.
export function ownOutlines(it, F) {
  const s = new Set();
  for (const id of it.ids || []) for (const e of F.byId.get(String(id)) || []) s.add(e);
  return s;
}
// metres from a point to an outline's outer ring (0 inside it)
function outlineDist(F, e, x, z) {
  const C = F.coords, [a0, b0] = e.rings[0];
  let inside = false, best = Infinity;
  for (let a = a0, b = b0 - 1; a < b0; b = a++) {
    const px = C[a * 2], pz = C[a * 2 + 1], qx = C[b * 2], qz = C[b * 2 + 1], dx = qx - px, dz = qz - pz;
    const L2 = dx * dx + dz * dz, t = L2 ? Math.max(0, Math.min(1, ((x - px) * dx + (z - pz) * dz) / L2)) : 0;
    const d = Math.hypot(x - px - t * dx, z - pz - t * dz); if (d < best) best = d;
    if ((pz > z) !== (qz > z) && x < (qx - px) * (z - pz) / (qz - pz) + px) inside = !inside;
  }
  return inside ? 0 : best;
}
// the outline nearest a point, within LABELS.FOOT_DOOR_M; null over open ground
export function nearestOutline(F, x, z) {
  const B = F.constructor.B || 32, R = LABELS.FOOT_DOOR_M, seen = new Set();
  let best = null, bd = R;
  for (let i = Math.floor((x - R) / B); i <= Math.floor((x + R) / B); i++) for (let j = Math.floor((z - R) / B); j <= Math.floor((z + R) / B); j++) {
    for (const e of F.buckets.get(i * 65536 + j) || []) {
      if (seen.has(e)) continue; seen.add(e);
      if (x + R < e.minX || x - R > e.maxX || z + R < e.minZ || z - R > e.maxZ) continue;
      const d = outlineDist(F, e, x, z); if (d <= bd) { bd = d; best = e; }
    }
  }
  return best;
}

// Which pairs of names are one building by footprint. `twins` = [[kept, dropped]] (the model-owned name is kept, the UT building's
// code and address go to it); `complexes` = pairs a model and a UT building share most of but that cannot be told apart 1 to 1
// (a model several UT buildings land on: kept as two names). Pure: reads `items` and the CollisionField, changes nothing.
// (23 Dec: an outline knows its owners, and what a name stands on is remembered: 140 ms -> a few, the same pairs in the same order)
const footOf = new WeakMap();
function remembered(it, F, key, make) { let r = footOf.get(it); const v = F.polys.length + ' ' + key; if (!r || r.F !== F || r.v !== v) footOf.set(it, (r = { F, v, x: make() })); return r.x; }
export function footprintTwins(items, F) {
  const owners = items.filter((i) => i.kind !== 'campus' && i.ids?.length).map((it) => ({ it, own: remembered(it, F, 'o' + it.ids.join(), () => ownOutlines(it, F)) })).filter((o) => o.own.size);
  const who = new Map(); owners.forEach((o, i) => { for (const e of o.own) { const l = who.get(e); if (l) l.push(i); else who.set(e, [i]); } });
  const camp = items.filter((i) => i.kind === 'campus' && i.doors?.length);
  const hits = [];                                           // [owner, campus item, share of its doors on the owner's outlines]
  for (const c of camp) {
    const near = remembered(c, F, 'd' + c.doors.join(), () => c.doors.map((d) => nearestOutline(F, d[0], d[1]))), n = new Map();
    for (const e of near) if (e) for (const i of who.get(e) || []) n.set(i, (n.get(i) || 0) + 1);
    for (const i of [...n.keys()].sort((a, b) => a - b)) hits.push([owners[i], c, n.get(i) / c.doors.length]);
  }
  const strong = hits.filter((h) => h[2] >= LABELS.FOOT_SHARE);
  const count = (key, v) => strong.filter((h) => h[key] === v).length;
  const twins = [], complexes = [];
  for (const h of strong) {
    const [m, c] = [h[0].it, h[1]];
    // a model that already took a UT code by its words takes a second building only if the two names have a word in common
    // ("Dealey Center for New Media" and "Belo Center For New Media"; not "Hal C. Weaver Power Plant" and "Utm Cooling Tower 2")
    const another = m.code && m.code !== c.code && !sharesWord(m.name, c.name);
    if (count(0, h[0]) === 1 && count(1, h[1]) === 1 && !another) twins.push([m, c]);
    else complexes.push([m, c]);
  }
  // a model and an apartment on the same model (a home's ids ARE the model's): one building, the model's name stays
  for (let a = 0; a < owners.length; a++) { const both = new Map(); for (const e of owners[a].own) for (const b of who.get(e)) if (b > a) both.set(b, (both.get(b) || 0) + 1);
   for (const b of [...both.keys()].sort((x, y) => x - y)) {
    const A = owners[a], B = owners[b];
    if (A.it.kind === 'blender' && B.it.kind === 'blender') continue;
    if (A.it.kind !== 'blender' && B.it.kind !== 'blender') continue;
    const shared = both.get(b);
    if (shared / Math.min(A.own.size, B.own.size) >= LABELS.FOOT_SHARE) { const [keep, drop] = A.it.kind === 'blender' ? [A.it, B.it] : [B.it, A.it]; if (!twins.some((t) => t[1] === drop)) twins.push([keep, drop]); }
   } }
  return { twins, complexes };
}

// footprintTwins applied: the dropped name leaves `items`, its code, address and home go to the kept one. Returns the twins.
export function mergeFootprints(items, F) {
  const { twins } = footprintTwins(items, F);
  for (const [keep, drop] of twins) {
    absorb(keep, drop); items.splice(items.indexOf(drop), 1);
    if (drop.kind === 'home' && drop.name !== keep.name) { keep.name = drop.name; keep.w = 0; }   // an apartment is called by its own name, not the model's address
  }
  return twins;
}

export class Labels {
  constructor({ camera, canvas, container, scene, pickRoots, onCard, phone, field, obstacles, liftOf, modelHeightAt, outlineHidden }) {
    Object.assign(this, { camera, canvas, container, scene, pickRoots, onCard, phone, field, obstacles, liftOf, modelHeightAt, outlineHidden });
    this.items = []; this.pool = []; this.last = 0; this.v = new THREE.Vector3();
    this.ray = new THREE.Raycaster(); this.ndc = new THREE.Vector2();
    this.layer = document.createElement('div'); this.layer.id = 'labels'; container.append(this.layer);
    this.card = document.getElementById('card');
  }
  // [{ id, name, sub, kind, x, z, y, top, home, code }]
  add(list) {
    list = nameGone(list);
    this.merged ||= 0;
    this.merged += mergeNames(this.items, list);
    this.dirty = true;
  }
  // The footprint rule needs the map outlines, which can arrive after the names: asked again in every layout, it runs only when
  // the outlines or the names changed.
  mergeFootprints() {
    const F = this.field;
    if (!F?.ready) return;
    const key = F.polys.length + ':' + this.items.length;
    if (key === this.footKey) return;
    this.footKey = key;
    const twins = mergeFootprints(this.items, F);
    if (!twins.length) return;
    this.merged = (this.merged || 0) + twins.length;
    for (const [keep, drop] of twins) if (this.selected === drop) this.selected = keep;
    this.footKey = F.polys.length + ':' + this.items.length;
  }
  update(now, force = false) {
    // called every frame, before the frame is drawn. The camera's matrices are brought up to date first: the frame loop moves
    // the camera after the last draw, and projecting with last frame's matrix is exactly a name lagging one frame behind.
    const cam = this.camera;
    cam.updateMatrixWorld();
    const W = this.canvas.clientWidth, H = this.canvas.clientHeight;
    const key = cam.matrixWorld.elements.join(',') + cam.projectionMatrix.elements[0] + W + 'x' + H;
    const moved = key !== this.key;
    this.key = key;
    const at = cam.matrixWorld.elements, was = this.wasAt ||= [at[12], at[13], at[14], now]; let rest = LABELS.LAYOUT_MS;
    if (moved) { const s = Math.hypot(at[12] - was[0], at[13] - was[1], at[14] - was[2]) / Math.max(1, now - was[3]) * 1000; if (s > 25) rest = LABELS.LAYOUT_FAST_MS; was[0] = at[12]; was[1] = at[13]; was[2] = at[14]; was[3] = now; }   // (metres in a second)
    if (force || this.dirty || (moved && now - this.last >= rest) || (this.pendingLayout && now - this.last >= rest)) {
      this.layout(now, W, H);
      this.pendingLayout = false;
    } else if (moved) this.pendingLayout = true;     // the last move before a stop gets its layout too
    if (moved || this.placedNow) this.place(W, H);
    this.placedNow = false;
    this.reap(now);
  }

  // project one item; null when it is behind the camera
  screenOf(it, W, H) {
    const cam = this.camera.position;
    this.v.set(it.x - cam.x, it.y - cam.y, it.z - cam.z);
    if (this.v.dot(this.fwd) <= 0) return null;
    this.v.set(it.x, it.y, it.z).project(this.camera);
    if (this.v.z > 1 || this.v.z < -1) return null;
    return { x: (this.v.x + 1) / 2 * W, y: (1 - this.v.y) / 2 * H, ndcX: this.v.x, ndcY: this.v.y };
  }

  // which names show: nearest and tallest first, decluttered (the expensive half; throttled)
  layout(now, W, H) {
    this.last = now; this.dirty = false;
    this.mergeFootprints();
    const cam = this.camera.position;
    const low = cam.y < LABELS.LOW_CAMERA_M;
    const lowFar = Math.max(LABELS.LOW_FAR_MIN_M, cam.y * LABELS.LOW_FAR_PER_M);
    this.fwd = this.camera.getWorldDirection(this.fwd || (this.fwd = new THREE.Vector3()));
    const cand = [], most = Math.max(LABELS.FAR_M, LABELS.FAR_LANDMARK_M), fx = this.fwd.x, fy = this.fwd.y, fz = this.fwd.z;
    for (const it of this.items) {
      { const X = it.x - cam.x, Z = it.z - cam.z; if (X * X + Z * Z > most * most || X * fx + Z * fz + Math.max((0 - cam.y) * fy, (600 - cam.y) * fy) <= 0) continue; }   // (too far, or behind the eye at any height: nothing more to ask)
      // a building a Blender model stands over (main.js coverLift: Bellmont Hall under the DKR stands) has its name on the model's top
      it.y0 ??= it.y;
      if (this.liftOf) { if (!(now - it.liftAt < LABELS.LIFT_KEEP_MS)) { it.lift = this.liftOf(it.x, it.z); it.liftAt = now; } const t = it.lift; it.y = t ? Math.max(it.y0, t + LABELS.LIFT_ABOVE_M) : it.y0; } else it.y = it.y0;
      // a tall landmark seen close (the Tower from 150 m): its point over the roof is above the screen, so the name slides down
      // the building to just under the top edge, never lower than LANDMARK_SLIDE_MIN of its height
      if ((it.top || 0) >= LABELS.LANDMARK_TOP_M) this.slideDown(it, W, H);
      const d = Math.hypot(it.x - cam.x, it.y - cam.y, it.z - cam.z);
      const landmark = (it.top || 0) >= LABELS.LANDMARK_TOP_M;
      const far = low ? (landmark ? LABELS.LOW_LANDMARK_M : lowFar) : (landmark ? LABELS.FAR_LANDMARK_M : LABELS.FAR_M);
      if (d < (low ? LABELS.LOW_NEAR_M : LABELS.NEAR_M) || d > far) continue;
      // a name sits over a roof: at street level one whose point is not above the eye lies on the road (some items carry no height)
      if (low && it.y < cam.y + LABELS.LOW_ABOVE_EYE_M) continue;
      if (LITE && d > 130 && /^\d/.test(it.name || '')) continue;   // (the phone's city: a name that is only an address waits until one is near)
      // behind the camera? (with v2's reversed depth buffer a point behind the eye can project to a z inside [-1, 1] and show
      // mirrored on the screen: seen at street level on Guadalupe, 2026-10-18, with names of buildings 600 m behind)
      const p = this.screenOf(it, W, H);
      if (!p || Math.abs(p.ndcX) > 1.05 || Math.abs(p.ndcY) > 1.05) continue;
      // nearer first; tall ones a little earlier; a selected one first of all
      cand.push({ it, d, x: p.x, y: p.y, score: d / (1 + (it.top || 0) / 80) - (it === this.selected ? 1e9 : 0) });
    }
    cand.sort((a, b) => a.score - b.score);
    { const L = cand.filter((c) => !c.it.w).slice(0, 80); if (L.length) this.measureAll(L.map((c) => c.it)); }
    const placed = [], P = LABELS.PAD_PX;
    const max = low ? (this.phone ? LABELS.LOW_MAX_PHONE : LABELS.LOW_MAX) : (this.phone ? LABELS.MAX_PHONE : LABELS.MAX);
    // a name already showing keeps its place against a newcomer of nearly the same rank (no flicker between two names)
    const showing = new Set(this.live ? [...this.live.keys()] : []);
    cand.forEach((c) => { if (showing.has(c.it)) c.score -= Math.abs(c.score) * 0.15 + 1; });
    cand.sort((a, b) => a.score - b.score);
    const obst = this.obstacles ? this.obstacles() : [];
    // (23 Dec) the page's own buttons, the line of controls and the credits: no name lies half under them (their places are read once a second at most)
    if (!(now - this.barsAt < 1000)) { this.barsAt = now; this.bars = ['explore-toggle', 'fd-pill', 'controls-hint', 'credits'].map((id) => document.getElementById(id)?.getBoundingClientRect()).filter((b) => b && b.width > 0).map((b) => [b.left - 2, b.top - 2, b.right + 2, b.bottom + 2]); }
    const hits = (r, list) => list.some((q) => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1]);
    const placedR = [];
    this.occludedN = 0; this.occGen ||= 0;
    // A clear ray to the anchor alone does not keep the ends of a long
    // name off a foreground tower. Reserve its central strip in lake mode.
    const strips = [];
    if (this.protectSkyline && !low) {
      for (const {it,d,x,y} of cand) {
        if (it.kind !== 'blender' || it.top < 150) continue;
        const base = this.screenOf({...it,y:0}, W, H);
        if (!base || base.y-y < H*.16) continue;
        const half = (base.y-y)*.085;
        strips.push({d, rect:[Math.min(x,base.x)-half,y,Math.max(x,base.x)+half,base.y]});
      }
    }
    const budgetEnd = performance.now() + LABELS.OCCLUDE.BUDGET_MS;
    for (const c of cand) {
      if (placed.length >= max) break;
      // the name's real size BEFORE the overlap test (a name measured only after it was placed could sit on another one until the
      // camera next moved: the stacked names of the demo walk)
      if (!c.it.w) this.measure(c.it);
      const w = c.it.w + P * 2, h = c.it.h + P * 2;
      let r = [c.x - w / 2, c.y - h, c.x + w / 2, c.y], dy = 0;
      if (r[0] < 0 || r[2] > W || r[1] < 56) continue;            // keep clear of the edges and the title bar
      if (hits(r, placedR) || hits(r, this.bars)) continue;
      if (obst.length && hits(r, obst)) {
        // a pin is on it: up above the pins it touches, if that place is free; else not shown
        const top = Math.min(...obst.filter((q) => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1]).map((q) => q[1]));
        dy = top - LABELS.OBSTACLE_GAP_PX - r[3];
        r = [r[0], r[1] + dy, r[2], r[3] + dy];
        if (r[1] < 56 || hits(r, obst) || hits(r, placedR)) continue;
      }
      if (c.it !== this.selected && strips.some(s => c.d > s.d*1.05 && hits(r,[s.rect]))) continue;
      if (this.hidden(c.it, budgetEnd)) { this.occludedN++; continue; }
      placed.push({ ...c, r, dy }); placedR.push(r);
    }
    // the live set: item -> element. New ones get an element and fade in; ones that left fade out (reap() returns them).
    this.live ||= new Map();
    const want = new Set(placed.map((p) => p.it));
    for (const [it, el] of this.live) if (!want.has(it) && el._on) { el._on = false; el._offAt = now; el.classList.remove('on'); }
    for (const p of placed) {
      let el = this.live.get(p.it);
      if (!el) {
        el = this.pool.pop() || this.makeEl();
        el._it = p.it; el.textContent = p.it.name; el.dataset.kind = p.it.home ? 'home' : p.it.kind;
        if (p.it.sub) { const s = document.createElement('small'); s.textContent = p.it.sub; el.append(s); }
        el.hidden = false; el.classList.remove('on');
        this.live.set(p.it, el);
        el._fresh = true;
      }
      el._d = p.d; el._dy = p.dy || 0;
      if (!el._on) { el._on = true; el._offAt = 0; }
    }
    this.shown = placed.length;
    this.placedNow = true;
  }

  slideDown(it, W, H) {
    const minY = LABELS.TOP_BAND_PX + (it.h || LABELS.LINE_PX * 2) + LABELS.PAD_PX * 2;
    const at = (y) => { const s = it.y; it.y = y; const p = this.screenOf(it, W, H); it.y = s; return p; };
    const p = at(it.y);
    if (p && p.y >= minY) return;                           // on screen already
    let lo = it.top * LABELS.LANDMARK_SLIDE_MIN, hi = it.y;
    const q = at(lo);
    if (!q || q.y < minY || q.y > H || q.x < 0 || q.x > W) return;   // even its lower part is off screen: leave it
    for (let k = 0; k < 8; k++) { const m = (lo + hi) / 2, r = at(m); if (r && r.y >= minY) lo = m; else hi = m; }
    it.y = lo;
  }

  // many names at once: all are written first and read after, so the page is laid out once and not once for each name
  measureAll(list) {
    const box = document.createElement('div'), E = []; box.style.visibility = 'hidden'; box.setAttribute('aria-hidden', 'true');
    for (const it of list) {
      const el = document.createElement('div'); el.className = 'v2-label'; el.textContent = it.name; el.dataset.kind = it.home ? 'home' : it.kind;
      if (it.sub) { const s = document.createElement('small'); s.textContent = it.sub; el.append(s); }
      box.append(el); E.push(el);
    }
    this.layer.append(box);
    const R = E.map((el) => el.getBoundingClientRect()); box.remove();
    list.forEach((it, i) => { it.w = R[i].width || it.name.length * LABELS.CHAR_PX; it.h = R[i].height || LABELS.LINE_PX; });
  }

  // a name's size on screen, once (a hidden copy of the name element; the size is kept on the item)
  measure(it) {
    if (!this.ruler) {
      this.ruler = document.createElement('div'); this.ruler.className = 'v2-label'; this.ruler.setAttribute('aria-hidden', 'true');
      this.ruler.style.visibility = 'hidden'; this.layer.append(this.ruler);
    }
    const el = this.ruler;
    el.textContent = it.name; el.dataset.kind = it.home ? 'home' : it.kind;
    if (it.sub) { const s = document.createElement('small'); s.textContent = it.sub; el.append(s); }
    const b = el.getBoundingClientRect();
    it.w = b.width || it.name.length * LABELS.CHAR_PX; it.h = b.height || LABELS.LINE_PX;
  }

  // hiddenFrom, kept for a name until the camera has moved REUSE of its distance (or the city's shapes changed: occGen), and
  // never more than BUDGET_MS of new marches in one layout (past it a name keeps its last answer)
  hidden(it, budgetEnd) {
    const O = LABELS.OCCLUDE, c = this.camera.position, C = it.occ;
    const d = Math.hypot(it.x - c.x, it.y - c.y, it.z - c.z);
    if (C && C.gen === this.occGen && C.y0 === it.y && (Math.hypot(c.x - C.x, c.y - C.y, c.z - C.z) < O.REUSE * d || performance.now() > budgetEnd)) return C.v;
    const v = this.hiddenFrom(it);
    it.occ = { x: c.x, y: c.y, z: c.z, y0: it.y, gen: this.occGen, v };
    return v;
  }

  // true when a building stands between the camera and the name's point (LABELS.OCCLUDE)
  hiddenFrom(it) {
    const F = this.field, O = LABELS.OCCLUDE;
    if (!O.ON || !F || !F.ready) return false;
    const B = F.constructor.B || 32;
    if (F.bucketTopFor !== F.polys) {                // the tallest top in every 32 m square, once per set of outlines
      F.bucketMax = new Map();
      for (const [k, list] of F.buckets) { let m = 0; for (const e of list) if (e.top > m) m = e.top; F.bucketMax.set(k, m); }
      F.topsAt = F.polys.reduce((m, e) => Math.max(m, e.top), 0); F.bucketTopFor = F.polys;
    }
    if (it.ownFor !== F.polys) {                     // the name's own outlines: its map ids, and every outline within OWN_M of its point
      it.own = new Set(); it.ownFor = F.polys;
      for (const id of it.ids || []) for (const e of F.byId.get(id) || []) it.own.add(e);
      if (it.ids?.some((id) => !F.byId.has(id))) for (const [k, list] of F.byId) if (it.ids.some((id) => k.startsWith(id + '-'))) for (const e of list) it.own.add(e);
      for (let i = Math.floor((it.x - O.OWN_M) / B); i <= Math.floor((it.x + O.OWN_M) / B); i++) for (let j = Math.floor((it.z - O.OWN_M) / B); j <= Math.floor((it.z + O.OWN_M) / B); j++) {
        for (const e of F.buckets.get(i * 65536 + j) || []) if (F.touches(e, it.x, it.z, O.OWN_M)) it.own.add(e);
      }
    }
    const o = this.camera.position, dx = it.x - o.x, dy = it.y - o.y, dz = it.z - o.z, L = Math.hypot(dx, dz);
    if (L < 1) return false;
    const step = Math.min(O.STEP_MAX_M, Math.max(O.STEP_MIN_M, L / O.STEPS));
    const ownAt = (x, z) => { for (const e of it.own) if (F.touches(e, x, z, 0)) return true; return false; };
    for (let s = step; s < L; s += step) {
      const t = s / L, h = o.y + dy * t;
      if (h + O.MARGIN_M >= Math.max(F.topsAt, O.MODEL_TOP_M)) continue;      // above every outline and every model
      const x = o.x + dx * t, z = o.z + dz * t, k = Math.floor(x / B) * 65536 + Math.floor(z / B);
      // a Blender model's real shape (main.js modelHeightAt), unless it is the name's own building
      if (this.modelHeightAt && this.modelHeightAt(x, z, h + O.MARGIN_M) > h + O.MARGIN_M && !ownAt(x, z)) return true;
      if (!(F.bucketMax.get(k) > h + O.MARGIN_M)) continue;
      for (const e of F.buckets.get(k)) {
        if (e.top <= h + O.MARGIN_M || it.own.has(e) || x < e.minX || x > e.maxX || z < e.minZ || z > e.maxZ) continue;
        if (this.outlineHidden && this.outlineHidden(e)) continue;   // a plain outline a model replaces: the model decides (above)
        if (F.touches(e, x, z, 0)) return true;
      }
    }
    return false;
  }

  makeEl() {
    const el = document.createElement('button'); el.type = 'button'; el.className = 'v2-label'; el.tabIndex = -1;
    // A name is a button over the city. A click opens the building; a drag or a wheel that starts on a name is for the camera, so the canvas gets it.
    let down = null, dragged = false; el.style.touchAction = 'none';
    el.addEventListener('pointerdown', (e) => { down = e; dragged = false; try { el.setPointerCapture(e.pointerId); } catch (err) {} });
    el.addEventListener('pointermove', (e) => { if (!down || e.pointerId !== down.pointerId || Math.hypot(e.clientX - down.clientX, e.clientY - down.clientY) < 6) return;
      const d = down; down = null; dragged = true; try { el.releasePointerCapture(e.pointerId); } catch (err) {} this.canvas.dispatchEvent(new PointerEvent('pointerdown', d)); });
    for (const t of ['pointerup', 'pointercancel']) el.addEventListener(t, () => { down = null; });
    el.addEventListener('wheel', (e) => { e.preventDefault(); this.canvas.dispatchEvent(new WheelEvent('wheel', e)); }, { passive: false });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('click', (e) => { e.stopPropagation(); if (dragged) { dragged = false; return; } if (el._it) this.open(el._it); });
    this.layer.append(el);
    return el;
  }

  // every frame the camera moved: each live name to its building's point on screen (the cheap half)
  place(W, H) {
    if (!this.live) return;
    this.fwd = this.camera.getWorldDirection(this.fwd || (this.fwd = new THREE.Vector3()));
    const E = LABELS.EDGE_PX;
    for (const [it, el] of this.live) {
      const p = this.screenOf(it, W, H);
      const off = !p || p.x < -E || p.x > W + E || p.y < -E || p.y > H + E;
      if (off) { el.style.visibility = 'hidden'; continue; }
      el.style.visibility = '';
      el.style.transform = `translate(${p.x.toFixed(1)}px,${(p.y + (el._dy || 0)).toFixed(1)}px) translate(-50%,-100%)`;
      el.classList.toggle('far', (el._d || 0) > LABELS.FAR_M * 0.6);
      if (el._fresh) {
        // first placement: the element starts transparent where it belongs, then fades in with the next picture (to ask the page for
        // its size here made it lay everything out at once, for each new name)
        el._fresh = false; const mine = it; requestAnimationFrame(() => { if (el._it === mine && el._on) el.classList.add('on'); }); continue;
      }
      if (el._on) el.classList.add('on');
    }
  }

  // names that faded out go back to the pool
  reap(now) {
    if (!this.live) return;
    for (const [it, el] of this.live) {
      if (el._on || !el._offAt || now - el._offAt < LABELS.FADE_MS + 40) continue;
      this.live.delete(it);
      el.hidden = true; el._it = null; el._offAt = 0; el.textContent = ''; el.style.visibility = '';
      this.pool.push(el);
    }
  }
  // a click on the canvas: the named building nearest the point the ray hits
  // (24 Dec, opus/pick.js: the houses are asked from near to far, and it stops at the first one; soon = a press of the mouse button: the page does not stand still meanwhile, the answer comes some pictures later; ?keep=clicks = as before)
  pick(clientX, clientY, soon = false) {
    const r = this.canvas.getBoundingClientRect();
    this.ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(this.ndc, this.camera);
    const ray = this.ray.ray.clone(), roots = this.pickRoots();
    if (soon && rayHitSoon.on) {   // (only the last press counts, and a hand that already begins to drag wants no name any more)
      if (this.turn === undefined) { this.turn = 0; this.canvas.addEventListener('pointerdown', () => { this.turn++; }, true); }
      const turn = ++this.turn; const last = () => turn === this.turn; return void rayHitSoon(this.ray, roots, last).then((h) => { if (last()) this.picked(h === null ? [] : [h], ray); });
    }
    this.picked(rayHits(this.ray, roots), ray);
  }
  picked(hits, ray) {
    let p;
    if (hits.length) p = hits[0].point;
    else { const o = ray.origin, d = ray.direction; if (d.y >= 0) return this.close(); const t = -o.y / d.y; p = o.clone().addScaledVector(d, t); }
    let best = null, bd = LABELS.PICK_RADIUS_M;
    for (const it of this.items) { const d = Math.hypot(it.x - p.x, it.z - p.z); if (d < bd) { bd = d; best = it; } }
    if (best) this.open(best); else this.close();
  }
  open(it) { this.selected = it; this.dirty = true; this.onCard(it); }
  close() { this.selected = null; this.dirty = true; this.onCard(null); }
}

// the label list from what v2 already loads
export function blenderItems(manifest) {
  // A name that ends in the map outline's id, "Gabled walk-up (07ebbe8f)", is the builders' description of a building nobody has
  // named: it is not a name, so it gets no label.
  // (23 Dec: the code may stand anywhere in the name: "West Campus house a435f080 (1802)" is a code and a house number)
  const working = (n) => (String(n).match(/\b[0-9a-f]{8}\b/gi) || []).some((w) => /[0-9]/.test(w));
  // "Campus-area building 4ec95561 (Kola Dentistry)", "West Campus building aa286e15 (Rio House Apartments)": the name is the part between the brackets
  // (23 Dec, before the launch: misspellings of the open map, a list of shops in brackets after a street block, names that are only a house number or a joke)
  const SPELL = { 'Texas Workforce Comission': 'Texas Workforce Commission', 'Historic US Fedral Courthouse': 'Historic US Federal Courthouse', 'Lakeside Apartmments': 'Lakeside Apartments', 'Municpal Building': 'Municipal Building',
    'Texas Public Policy Foundtation': 'Texas Public Policy Foundation', 'Scarbough Building': 'Scarbrough Building', 'Millenium Rainey': 'Millennium Rainey', 'Stubs BBQ': "Stubb's BBQ", 'Saint Elias Antiochan Orthodox Church - Downtown Campus': 'Saint Elias Antiochian Orthodox Church',
    'The Contemporary Austin - Jones Center on Congress Avenue;The Contemporary Austin - Jones Center': 'The Contemporary Austin - Jones Center', "former Torchy's Tacos, 2801 Guadalupe": "Former Torchy's Tacos, 2801 Guadalupe" };
  const NO_NAME = /^(?:\d{1,3}|The Asscastle|Rear wing|Phase 2|Single Family Residential - Historic Home|university yard building near .*|car shelter, .*)$/;
  const real = (n) => (/^(?:Campus-area|West Campus) (?:building|house) [0-9a-f]{8} \((.*[a-z].*)\)$/i.exec(n)?.[1] || SPELL[n] || n).replace(/ \((?:\d+ to \d+: .*|.* on the map)\)$/, '');
  return Object.entries(manifest?.buildings || {}).filter(([, b]) => b.name && !NO_NAME.test(b.name) && !working(real(b.name)) &&
      // The survey tiles carry a nearby street plus a source key when
      // there is no public name. Keep those out of the label matcher.
      !(b.model === 'survey' && b.name.includes(' · ')))
    .map(([slug, b]) => ({ id: slug, name: real(b.name), kind: 'blender', x: b.x, z: b.z, y: (b.top || 20) + 4, top: b.top || 0, ids: (b.map_ids || []).map(String) }));
}
export function homeItems(homes, manifest) {
  return homes.map((h) => {
    const m = h.model && manifest?.buildings?.[h.model];
    const [x, z] = m ? [m.x, m.z] : toLocal(h.p[0], h.p[1]);
    return { id: h.id, name: h.name, kind: 'home', sub: h.addr || '', x, z, y: (m?.top || LABELS.HOME_LABEL_Y_M) + 4, top: m?.top || 0, home: h, ids: (m?.map_ids || []).map(String) };
  });
}
export function campusItems(buildings, doors) {
  return buildings.filter((b) => b.doors.length).map((b) => {
    let x = 0, z = 0; for (const d of b.doors) { x += doors[d][0]; z += doors[d][1]; }
    x /= b.doors.length; z /= b.doors.length;
    return { id: b.code, name: b.name.replace(/^Utm /, ''), sub: b.code, kind: 'campus', code: b.code, x, z, y: LABELS.CAMPUS_LABEL_Y_M, top: 0, doors: b.doors.map((d) => doors[d]) };
  });
}
