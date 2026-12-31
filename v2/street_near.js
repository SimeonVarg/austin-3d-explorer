import { rest, each } from './opus/pace.js';
import { hour, hourPaint } from './opus/hours.js';   // night only: the paint gets the same piece of sky as the asphalt
import {inserts} from './inserts.js';
import {beds,planted,omit} from './tree-wells.js';
import {pavementSky,setHorizon} from './open-sky.js';
import {creekCut, syncBed} from './creek-grade.js';
import { removeRoadSeams } from './road-seams.js';
import { applyPavement, preparePavement } from './pavement.js';
// v2 street level near the camera (owner, 2026-10-18: "Can you get street level detail"), from v2/data/street/near.json
// (scripts/v2/street_near.py): modelled asphalt with the lane lines the photograph shows, kerbs with gutters, sidewalk slabs with
// joints, driveway aprons, validated lane-use arrows and street signs. The carriageway is opaque across the entire baked demo area;
// finer details fade with distance. Everything is merged or instanced; the asphalt is one shared draw.
//
// Rule 15: fine detail is procedural only where it is bigger than a pixel (the asphalt grain and the slab joints fade with the
// screen-space derivative). The opaque asphalt stays; fine detail is not drawn past NEAR.FADE[1].
import { NEAR_LOOK as N, SIDEWALK_LOOK as SWL, GROUND_NEAR_LOOK as GNL } from './street-look.js';
import { groundNearEnabled } from './ground-near.js';
import { loadSafeStreet } from './street-data.js';
import { installStreetBase, STREET, REPLACED, streetLanes, publishLanes, laneRange, stopGone } from './opus/street-base.js';   // ?opus=1 only
import { installStreetThings } from './opus/street-things.js';   // ?opus=1 only
import { stops, signNames } from './opus/street-stops.js';   // ?opus=1 only
import { onDeck } from './opus/on-deck.js';   // signs on a raised road deck, ?opus=1 only
import { installStreetShops } from './opus/street-shops.js';   // ?opus=1 only
import { installStreetCanopies } from './opus/street-canopies.js';   // ?opus=1 only
import { installPlazas } from './opus/plazas.js';   // ?opus=1 only, off with &plazas=0
import { installRails } from './opus/rails.js';   // ?opus=1 only, off with &rails=0
import { clipCopies } from './opus/clip.js';   // the phone's city: only the signs near the camera are sent

const params = new URLSearchParams(location.search);
// grey concrete at the buildings' grade with the street one curb lower (street-look.js SIDEWALK_LOOK); ?sidewalk=0 = the old raised slab
const SW = SWL.ON && params.get('sidewalk') !== '0';
// the drawn ground near buildings (ground-near.js) replaces the flat frontage colours (paving / lawn / mulch) when it is on
const NO_FRONT = GNL.FRONTAGE_OFF && groundNearEnabled();
const DATA = new URL('./data/street/near.json', import.meta.url).href;
const DATA_OSM = new URL('./data/street/near_osm.json', import.meta.url).href;   // lane lines from OSM lane counts (ODbL)
// One road surface (scripts/v2/street_graph.py): carriageway union with junction fillets; kerbs, sidewalks, frontage and lane lines all
// derived from it. When it is there it replaces near.json's separately built roads, kerbs, walks, frontage and lanes.
const SURFACE = new URL('./data/street/surface.json', import.meta.url).href;
const SURFACE_OSM = new URL('./data/street/surface_osm.json', import.meta.url).href;

export function installStreetNear({ THREE, scene, redraw, phone = false, renderer = null, camera = null }) {
  if (params.get('near') === '0') return null;
  const group = new THREE.Group(); group.name = 'street near';
  scene.add(group);
  if (SW) group.position.y = -SWL.ROAD_DROP_M;   // walk top at y = 0 (the base every building stands on), the street below it
  const surveyRoads = params.get('north') === '1' && !phone;
  const ONGROUND = params.get('lite') === '1' && params.get('ownground') !== '0';   // the phone's city: roads, kerbs, walks and paint are in the painted ground (opus/surface.js); only the signs stand here
  const pavement=surveyRoads && ['1','test'].includes(params.get('paving'));
  if(pavement)preparePavement(THREE,redraw,params);
  const streetArt=surveyRoads && params.get('drag')==='1';
  const FADE = phone ? N.FADE_PHONE : surveyRoads ? [106, 174] : N.FADE;
  const stats = { ready: false }, ONE_PAVE = params.get('opus') === '1' && params.get('onetile') !== '0';   // (0 = as before)
  if (ONGROUND) installStreetThings({ THREE, scene, camera, redraw });   // the phone's city: benches, bikes, planters, meters, poles and wires
  if (STREET && !phone) { installStreetBase({ THREE, scene, camera, redraw, hooks: [creekCut, pavementSky] }); installStreetThings({ THREE, scene, camera, redraw }); installStreetShops({ THREE, scene, camera, redraw }); installStreetCanopies({ THREE, scene, redraw }); }
  if (!phone || params.get('lite') === '1') installPlazas({ THREE, scene, redraw, hooks: [creekCut, pavementSky] });   // real floors of the plazas and malls
  if (!phone) installRails({ THREE, scene, camera, redraw, hooks: [creekCut, pavementSky] });   // the train tracks

  // ── materials: alpha by distance from the camera; optional procedural grain / joints in world space ──
  function nearMaterial(color, { stripe = false, grain = 0, joints = false, jointM = N.JOINT_M, jointDark = N.JOINT_DARK, jointHalf = 0.012, jointFade = [0.08, 0.3], opaqueDepth = false, roughness = 0.95, permanent = false, shared = false, faceColor = null, facePx = [1.5, 4] } = {}) {
    const range = stripe && surveyRoads ? [212, 353] : FADE;
    const fc = faceColor ? new THREE.Color(faceColor) : null;   // linear (three's working space)
    const m = new THREE.MeshStandardMaterial({ color, roughness, metalness: 0, transparent: !permanent, depthWrite: opaqueDepth || permanent,
      polygonOffset: !opaqueDepth, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    if (ONE_PAVE && !permanent) {   // walks, kerbs, joints and paint: one card program, the numbers are uniforms
      const num = (v, n) => +v.toFixed(n), kind = !pavement ? 0 : stripe ? 2 : joints || grain === N.CONCRETE_GRAIN ? 1 : 0;
      m.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, { uPaintR: shared ? laneRange : { value: new THREE.Vector2(range[0], range[1]) }, nG: { value: grain > 0 ? num(grain, 3) : 0 },
          nJ: { value: new THREE.Vector4(num(jointM, 3), num(jointHalf / jointM, 4), joints ? num(jointDark, 2) : 0, 0) }, nJf: { value: new THREE.Vector2(jointFade[0], jointFade[1]) },
          nF: { value: new THREE.Vector4(fc ? fc.r : 0, fc ? fc.g : 0, fc ? fc.b : 0, fc ? 1 : 0) }, nFp: { value: new THREE.Vector2(facePx[0], facePx[1]) } });
        sh.vertexShader = sh.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vNearW;\nattribute float aS;\nvarying float vS;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvNearW = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvS = aS;');
        sh.fragmentShader = sh.fragmentShader
          .replace('#include <common>', `#include <common>
          varying vec3 vNearW; varying float vS; uniform vec2 uPaintR, nJf, nFp; uniform float nG; uniform vec4 nJ, nF;
          float nHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          float nNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
            return mix(mix(nHash(i), nHash(i + vec2(1, 0)), f.x), mix(nHash(i + vec2(0, 1)), nHash(i + vec2(1, 1)), f.x), f.y); }`)
          .replace('#include <alphatest_fragment>', `#include <alphatest_fragment>
          float nd = length(vViewPosition);
          diffuseColor.a *= 1.0 - smoothstep(uPaintR.x, uPaintR.y, nd);
          if (diffuseColor.a < 0.01) discard;
          { vec2 gp = vNearW.xz;   // two octaves of grain, each faded out before its cells get smaller than a pixel (rule 15)
            float w1 = fwidth(gp.x * 4.0) + fwidth(gp.y * 4.0), w2 = fwidth(gp.x * 0.7) + fwidth(gp.y * 0.7);
            float g = (nNoise(gp * 4.0) - 0.5) * (1.0 - smoothstep(0.3, 0.8, w1)) + (nNoise(gp * 0.7) - 0.5) * (1.0 - smoothstep(0.3, 0.8, w2));
            diffuseColor.rgb *= 1.0 + nG * g;
            float js = vS / nJ.x, jw = fwidth(js);   // the joints, antialiased (rule 15)
            float jl = 1.0 - smoothstep(0.0, max(jw, 1e-4) * 1.5 + nJ.y, abs(fract(js + 0.5) - 0.5));
            diffuseColor.rgb *= 1.0 - nJ.z * jl * (1.0 - smoothstep(nJf.x, nJf.y, jw));
            float fpx = ${(SWL.ROAD_DROP_M || 0.15).toFixed(3)} / max(fwidth(vNearW.y), 1e-5);   // a vertical face's own colour, where it is a few pixels tall
            diffuseColor.rgb = mix(diffuseColor.rgb, nF.rgb * (diffuseColor.rgb / max(diffuse, vec3(1e-4))), nF.w * smoothstep(nFp.x, nFp.y, fpx)); }`);
        if (pavement) applyPavement(sh, 'one', kind);
      };
      m.userData.streetEnd = range[1];
      m.customProgramCacheKey = () => 'v2-near-one-' + pavement;
      creekCut(m); if (!stripe) pavementSky(m); else if (hour.night > .01) pavementSky(hourPaint(m)); else pavementSky(m, false, true); return m;
    }
    m.onBeforeCompile = (sh) => {
      if (shared) sh.uniforms.uPaintR = laneRange;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vNearW;\nattribute float aS;\nvarying float vS;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvNearW = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvS = aS;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
          varying vec3 vNearW; varying float vS;${shared ? ' uniform vec2 uPaintR;' : ''}
          float nHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          float nNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
            return mix(mix(nHash(i), nHash(i + vec2(1, 0)), f.x), mix(nHash(i + vec2(0, 1)), nHash(i + vec2(1, 1)), f.x), f.y); }`)
        .replace('#include <alphatest_fragment>', `#include <alphatest_fragment>
          float nd = length(vViewPosition);
          ${permanent ? '' : `diffuseColor.a *= 1.0 - smoothstep(${shared ? 'uPaintR.x, uPaintR.y' : `${range[0].toFixed(1)}, ${range[1].toFixed(1)}`}, nd);
          if (diffuseColor.a < 0.01) discard;`}
          #if ${grain > 0 ? 1 : 0}
            // two octaves of grain, each faded out before its cells get smaller than a pixel (rule 15)
            vec2 gp = vNearW.xz;
            float w1 = fwidth(gp.x * 4.0) + fwidth(gp.y * 4.0), w2 = fwidth(gp.x * 0.7) + fwidth(gp.y * 0.7);
            float g = (nNoise(gp * 4.0) - 0.5) * (1.0 - smoothstep(0.3, 0.8, w1)) + (nNoise(gp * 0.7) - 0.5) * (1.0 - smoothstep(0.3, 0.8, w2));
            diffuseColor.rgb *= 1.0 + ${grain.toFixed(3)} * g;
          #endif
          ${surveyRoads && permanent ? `
          // Patch-scale variation and broad aggregate tint. Both bands stay anchored to local metres.
          vec2 sp = vNearW.xz;
          float distPerPixel = length(fwidth(sp));
          float streetPatch = nNoise(sp * 0.085 + vec2(4.3, 1.2)) - 0.5;
          float finePatch = (nNoise(sp * 0.42) - 0.5) * (1.0 - smoothstep(0.5, 1.4, distPerPixel));
          diffuseColor.rgb *= vec3(0.78, 0.80, 0.82) + vec3(0.24, 0.21, 0.18) * streetPatch + 0.082 * finePatch;` : ''}
          #if ${joints ? 1 : 0}
            // the line is antialiased over its own pixel footprint and fades out before the slabs get a few pixels long (rule 15)
            float js = vS / ${jointM.toFixed(3)};
            float jw = fwidth(js);
            float jl = 1.0 - smoothstep(0.0, max(jw, 1e-4) * 1.5 + ${(jointHalf / jointM).toFixed(4)}, abs(fract(js + 0.5) - 0.5));
            diffuseColor.rgb *= 1.0 - ${jointDark.toFixed(2)} * jl * (1.0 - smoothstep(${jointFade[0].toFixed(4)}, ${jointFade[1].toFixed(4)}, jw));
          #endif
          #if ${fc ? 1 : 0}
            // a vertical face's own colour, drawn only where the face is a few pixels tall: 0.15 m over its world-height footprint
            float fpx = ${(SWL.ROAD_DROP_M || 0.15).toFixed(3)} / max(fwidth(vNearW.y), 1e-5);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(${fc ? [fc.r, fc.g, fc.b].map((v) => v.toFixed(4)).join(', ') : '0.0'}) * (diffuseColor.rgb / max(diffuse, vec3(1e-4))),
              smoothstep(${facePx[0].toFixed(2)}, ${facePx[1].toFixed(2)}, fpx));
          #endif`);
      if(pavement && (permanent||joints||stripe||grain===N.CONCRETE_GRAIN))
        applyPavement(sh,permanent?'road':stripe?'paint':'concrete');
    };
    m.userData.streetEnd = range[1];
    m.customProgramCacheKey = () => `v2-near-${pavement}-${stripe}-${grain}-${joints}-${jointM}-${jointDark}-${jointHalf}-${jointFade}-${permanent}-${range.join(',')}-${faceColor}-${facePx}${shared ? '-shared' : ''}`;
    creekCut(m); if(!stripe)pavementSky(m); else if(hour.night>.01)pavementSky(hourPaint(m)); return m;
  }

  // ── geometry helpers: everything is pushed into per-square buckets and merged ──
  const SQ = 250;
  const buckets = new Map();   // key -> { [kind]: {pos, nrm, s, idx} }
  function buf(kind, x, z) {
    const k = kind === 'asphalt' ? 'all asphalt' : Math.floor(x / SQ) + ',' + Math.floor(z / SQ);
    let b = buckets.get(k); if (!b) buckets.set(k, (b = {}));
    return b[kind] || (b[kind] = { pos: [], nrm: [], s: [], idx: [] });
  }
  // a flat strip along a polyline from offset o0 to o1 (n = (-dz, dx)), at height y, normal up; s = distance along
  function strip(kind, pts, o0, o1, y, s0 = 0) {
    const B = buf(kind, pts[0][0], pts[0][1]);
    let s = s0;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / L, nz = (b[0] - a[0]) / L;
      if (i > 0) s += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      const v = B.pos.length / 3;
      B.pos.push(pts[i][0] + nx * o0, y, pts[i][1] + nz * o0, pts[i][0] + nx * o1, y, pts[i][1] + nz * o1);
      B.nrm.push(0, 1, 0, 0, 1, 0); B.s.push(s, s);
      if (i > 0) B.idx.push(v - 2, v - 1, v, v - 1, v + 1, v);
    }
    return s;
  }
  // a vertical face along a polyline at offset o, from y0 to y1, facing +n * facing
  function face(kind, pts, o, y0, y1, facing) {
    const B = buf(kind, pts[0][0], pts[0][1]);
    for (let i = 0; i < pts.length - 1; i++) {
      const p = pts[i], q = pts[i + 1], L = Math.hypot(q[0] - p[0], q[1] - p[1]); if (L < 1e-3) continue;
      const nx = -(q[1] - p[1]) / L, nz = (q[0] - p[0]) / L, v = B.pos.length / 3;
      const px = p[0] + nx * o, pz = p[1] + nz * o, qx = q[0] + nx * o, qz = q[1] + nz * o;
      const hp = typeof y1 === 'function' ? y1(px, pz) : y1, hq = typeof y1 === 'function' ? y1(qx, qz) : y1;
      B.pos.push(px, y0, pz, qx, y0, qz, qx, hq, qz, px, hp, pz);
      for (let k = 0; k < 4; k++) { B.nrm.push(nx * facing, 0, nz * facing); B.s.push(0); }
      B.idx.push(v, v + 1, v + 2, v, v + 2, v + 3);
    }
  }
  // a flat strip whose outer edge varies: per point [x, z, outer offset], inner offset constant (offsets along n = (-dz, dx), signed)
  function stripVar(kind, pts, o0, y) {
    const B = buf(kind, pts[0][0], pts[0][1]);
    for (let i = 0; i < pts.length; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / L, nz = (b[0] - a[0]) / L;
      const v = B.pos.length / 3, o1 = pts[i][2];
      B.pos.push(pts[i][0] + nx * o0, y, pts[i][1] + nz * o0, pts[i][0] + nx * o1, y, pts[i][1] + nz * o1);
      B.nrm.push(0, 1, 0, 0, 1, 0); B.s.push(0, 0);
      if (i > 0) B.idx.push(v - 2, v - 1, v, v - 1, v + 1, v);
    }
  }
  const pairs = (a, from) => { const o = []; for (let i = from; i + 1 < a.length; i += 2) o.push([a[i], a[i + 1]]); return o; };

  // (28 Dec) a function of its own: written inside build() the two little functions of this material kept everything that build() had in its hands, the whole street data (10 MB of objects), for as long as the signs stand
  const signInk = (atlas) => {
    const mat = nearMaterial('#ffffff',{opaqueDepth:true}); mat.vertexColors=true; mat.side=THREE.DoubleSide;
    // The one atlas is linear data. Its signed distance is antialiased at the actual screen-pixel width.
    atlas.flipY=false;atlas.generateMipmaps=false;atlas.minFilter=THREE.LinearFilter;atlas.magFilter=THREE.LinearFilter;
    const compile=mat.onBeforeCompile;
    mat.onBeforeCompile=sh=>{
      compile(sh);sh.uniforms.uSignAtlas={value:atlas};
      sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nattribute vec2 aAtlas; varying vec2 vAtlas;').replace('#include <begin_vertex>','#include <begin_vertex>\nvAtlas=aAtlas;');
      sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nuniform sampler2D uSignAtlas; varying vec2 vAtlas;').replace('#include <alphatest_fragment>',`#include <alphatest_fragment>
          if(vAtlas.x >= 0.0) { float d=texture2D(uSignAtlas,vAtlas).r;float w=max(fwidth(d),0.002);diffuseColor.a*=smoothstep(0.5-w,0.5+w,d); }
          if(diffuseColor.a<0.01)discard;`);
    };
    mat.customProgramCacheKey=()=> 'v2-sign-distance-atlas';
    return mat;
  };
  async function build() {
    const step = async () => { const w = rest(); if (w) await w; };
    const inkReady = STREET && !phone && params.get('streetink') !== '0'
      ? fetch(new URL('./opus/street-ink.json', import.meta.url)).then(r => r.ok ? r.json() : null).catch(() => null) : null;
    const paintReady=streetArt ? fetch(new URL('./north/west-mall.json',import.meta.url))
      .then(res=>res.ok?res.json():null).catch(()=>null) : null;
    const useSurface = params.get('surface') !== '0';
    const [d, dOsm, surf, surfOsm, safe, safeOsm, signFaces, lotPaint, paths] = await Promise.all([fetch(DATA).then((r) => r.json()), fetch(DATA_OSM).then((r) => r.json()).catch(() => null),
      useSurface ? fetch(SURFACE).then((r) => (r.ok ? r.json() : null)).catch(() => null) : null,
      useSurface ? fetch(SURFACE_OSM).then((r) => (r.ok ? r.json() : null)).catch(() => null) : null,
      loadSafeStreet('safe'), loadSafeStreet('safe_osm'),
      fetch(new URL('./data/street/sign_faces.json', import.meta.url)).then(r => r.ok ? r.json() : null).catch(() => null),
      fetch(new URL('./data/ground/paint.json', import.meta.url)).then(r => r.ok ? r.json() : null).catch(() => null),
      surveyRoads && useSurface && params.get('paths')!=='0'
        ? fetch(new URL('./north/paths.json', import.meta.url)).then(r=>r.ok?r.json():null).catch(()=>null)
        : null]);
    // Fail closed: raw point inventories aren't safe render positions. OSM-derived arrows remain in the ODbL file.
    d.signs = safe?.signs || []; d.arrows = safeOsm?.arrows || [];
    const H = N.CURB_HEIGHT_M;
    if (surf) {
      if(pavement)removeRoadSeams(surf);
      const walkRows = surf.walk.flatMap((r, i) => surf.walk_panels?.[i] || [r]);
      // Infill is trimmed to the prior curbs and panels. The newer survey
      // also catches several retail sidewalks under the old road ribbons.
      if (paths) for (const polygon of paths.walk) walkRows.push(polygon);
      const rampCells = new Map();
      for (const r of surf.walk_ramps || []) {
        const pts = pairs(r.region[0], 0), xs = pts.map(p => p[0]), zs = pts.map(p => p[1]);
        for (let x = Math.floor(Math.min(...xs) / 10); x <= Math.floor(Math.max(...xs) / 10); x++)
          for (let z = Math.floor(Math.min(...zs) / 10); z <= Math.floor(Math.max(...zs) / 10); z++) {
            const k = x + ',' + z; if (!rampCells.has(k)) rampCells.set(k, []); rampCells.get(k).push(r);
          }
      }
      const walkHeight = (x, z) => {
        let height = H;
        for (const r of rampCells.get(Math.floor(x / 10) + ',' + Math.floor(z / 10)) || []) {
          const dx = x - r.end[0], dz = z - r.end[1], along = dx * r.inward[0] + dz * r.inward[1];
          const width = Math.max(...pairs(r.region[0], 0).map(p => Math.abs((p[0] - r.end[0]) * -r.inward[1] + (p[1] - r.end[1]) * r.inward[0])));
          if (along >= -.2 && along <= r.length_m + .05 && Math.abs(dx * -r.inward[1] + dz * r.inward[0]) <= width + .05)
            height = Math.min(height, N.FRONT_Y_M + (H - N.FRONT_Y_M) * THREE.MathUtils.clamp(along / r.length_m, 0, 1));
        }
        return height;
      };
      // Polygons with holes: sidewalk slabs are raised; classified frontage stays at ground level.
      const poly = (kind, rings, y, alongAxis = false) => {
        const toV = (r) => { const o = []; for (let i = 0; i + 1 < r.length; i += 2) o.push(new THREE.Vector2(r[i], r[i + 1])); return o; };
        const outer = toV(rings[0]), holes = rings.slice(1).map(toV);
        if (outer.length < 3) return;
        let tris; try { tris = THREE.ShapeUtils.triangulateShape(outer, holes); } catch (e) { return; }
        const all = outer.concat(...holes), B = buf(kind, all[0].x, all[0].y), v0 = B.pos.length / 3;
        // s = distance along the polygon's longest outer edge, so the slab joints run across the walk (a linear function: exact per triangle)
        let ax = 1, az = 0;
        if (alongAxis) { let best = 0; for (let i = 0; i < outer.length; i++) { const a = outer[i], b = outer[(i + 1) % outer.length], L = Math.hypot(b.x - a.x, b.y - a.y);
          if (L > best) { best = L; ax = (b.x - a.x) / L; az = (b.y - a.y) / L; } } }
        for (const p of all) { B.pos.push(p.x, typeof y === 'function' ? y(p.x, p.y) : y, p.y); B.nrm.push(0, 1, 0); B.s.push(alongAxis ? p.x * ax + p.y * az : 0); }
        for (const t of tris) B.idx.push(v0 + t[0], v0 + t[2], v0 + t[1]);   // (x, z) shape -> faces up
      };
      const drag=await paintReady;
      if(drag) {
        // T E X A S in the 2025 City survey, with the centerline visible over the letters.
        for(const r of drag.orange)poly('orange',r,.011);
        for(const r of drag.border)poly('outline',r,.011);
        for(const r of drag.center)poly('yellow',r,N.PAINT_Y_M);
        surf.lanes=surf.lanes.filter(row=>!drag.omit.some(coords=>coords.every((x,i)=>x===row[i+4])));
      }
      // Close narrow survey seams that put vertical curbs across the Drag.
      if(params.get('traffic')==='1'&&!phone){
        const fix={"asphalt":[[[-314.946044,-1091.40055,-314.85,-1091.35,-314.944927,-1091.402585]],[[-327.486869,-992.620772,-327.467284,-992.581694,-327.46719,-992.581613,-320.3,-996.2,-327.486876,-992.620878]],[[-223.760408,-228.970695,-223.767823,-228.827283,-223.768356,-228.81684,-223.774981,-228.685393,-223.774772,-228.684813,-214.4,-228.35,-223.760142,-228.971248]],[[-236.833158,165.16112,-236.828863,165.11345,-236.828885,165.113379,-250.0,163.95,-236.833195,165.16119]],[[-225.5085,36.993999,-225.498705,36.873938,-225.498809,36.873617,-233.3,36.3,-225.508644,36.994279]],[[-220.868799,-24.425488,-220.866545,-24.456152,-220.866567,-24.456219,-234.7,-25.45,-220.86881,-24.425467]],[[-181.956372,-540.195043,-181.950932,-540.259721,-181.951048,-540.260084,-189.95,-540.9,-181.956552,-540.194696]]],"kerb_tops":{"1082":[[[-230.4,126.6,-229.85,125.45,-229.05,124.5,-228.0,123.85,-226.8,123.5,-224.8,123.55,-223.55,123.95,-222.55,124.65,-221.95,125.3,-221.55,126.0,-221.45,125.95,-222.0,125.0,-222.75,124.25,-223.95,123.65,-224.8,123.4,-226.35,123.35,-227.2,123.45,-228.05,123.7,-228.8,124.15,-229.75,125.0,-230.4,126.15,-230.75,127.4,-234.15,165.35,-236.828885,165.113379,-236.828863,165.11345,-236.831895,165.1471,-234.05,165.4,-234.0,165.35,-230.6,127.4]]],"1157":[[[-20.4,256.85,-21.1,256.7,-21.75,256.5,-21.8,256.5,-143.85,245.8,-144.6,245.7,-145.3,245.4,-145.35,245.4,-169.2,243.3,-169.15,242.95,-169.3,242.8,-235.15,237.25,-236.4,236.95,-237.1,236.55,-237.8,236.05,-238.55,235.0,-239.0,233.8,-239.1,232.5,-233.0,165.5,-233.15,165.35,-234.15,165.25,-234.15,165.35,-236.828885,165.113379,-236.828863,165.11345,-236.833158,165.16112,-236.833195,165.16119,-233.15,165.5,-239.25,232.5,-239.25,233.4,-239.05,234.25,-238.7,235.05,-237.9,236.15,-237.2,236.7,-236.45,237.1,-235.15,237.4,-169.3,242.95,-169.35,243.45,-145.35,245.55,-144.65,245.85,-143.85,245.95,-125.0,247.6,-97.65,250.0,-21.8,256.65,-21.15,256.85,-20.4,257.0,0.0,258.7,29.85,261.2,29.5,265.65,29.65,265.65,30.0,261.2,29.85,261.05]]],"1590":[[[-217.3,-24.05,-217.15,-24.2,-206.65,-170.9,-206.35,-172.15,-205.7,-173.3,-204.7,-174.15,-203.55,-174.75,-202.25,-174.95,-166.05,-171.2,-165.9,-171.35,-165.1,-178.75,-165.0,-180.85,-166.05,-171.35,-202.25,-175.1,-203.15,-175.0,-204.05,-174.75,-204.8,-174.3,-205.5,-173.75,-206.3,-172.65,-206.6,-171.8,-206.8,-170.9,-210.05,-125.0,-217.3,-24.2,-220.866567,-24.456219,-220.866545,-24.456152,-220.868799,-24.425488,-220.86881,-24.425467,-218.5,-24.25,-220.3,0.0,-223.1,37.05,-225.498809,36.873617,-225.498705,36.873938,-225.5085,36.993999,-225.508644,36.994279,-223.2,37.2,-228.8,100.5,-228.75,101.85,-228.45,102.65,-227.75,103.8,-227.1,104.4,-225.95,105.1,-225.1,105.35,-224.6,105.4,-216.35,105.7,-214.15,105.7,-213.2,105.4,-211.65,104.85,-209.75,103.9,-204.3,100.9,-197.75,97.0,-188.4,91.1,-186.2,89.9,-183.5,88.65,-180.75,87.7,-176.55,86.85,-173.3,86.6,-168.95,86.85,-162.05,87.35,-162.05,87.15,-173.3,86.45,-176.55,86.7,-176.6,86.7,-179.05,87.15,-180.8,87.55,-183.55,88.5,-186.25,89.75,-188.45,90.95,-188.5,90.95,-201.25,98.9,-207.2,102.35,-209.8,103.75,-211.7,104.7,-214.15,105.55,-216.35,105.55,-219.8,105.5,-225.05,105.2,-225.9,104.95,-226.65,104.55,-227.35,104.05,-227.9,103.35,-228.45,102.2,-228.65,101.4,-228.65,100.5,-223.05,37.2,-223.1,37.2,-222.95,37.05,-218.35,-24.15]]],"1758":[[[-182.35,-509.7,-182.5,-509.85,-184.0,-510.0,-181.3,-540.15,-181.35,-540.2,-181.951842,-540.2489,-181.956372,-540.195043,-181.956459,-540.194876,-181.45,-540.15,-184.15,-509.85,-182.5,-509.7,-182.75,-506.8,-182.6,-506.8]]],"1759":[[[-172.3,-649.15,-171.95,-650.0,-171.2,-651.05,-170.1,-651.8,-169.35,-652.15,-161.1,-654.5,-160.35,-654.65,-159.5,-654.65,-99.95,-649.35,-99.9,-649.35,-98.85,-649.6,-98.0,-649.6,-80.3,-647.75,-79.45,-647.55,-78.65,-647.25,-77.65,-646.5,-76.95,-645.5,-76.5,-644.3,-76.4,-643.05,-80.05,-596.55,-79.9,-596.55,-77.65,-625.0,-76.25,-643.5,-76.45,-644.75,-77.0,-645.95,-77.9,-646.9,-78.6,-647.4,-79.4,-647.7,-80.25,-647.9,-98.0,-649.75,-98.85,-649.75,-99.95,-649.5,-125.0,-651.75,-159.5,-654.8,-160.35,-654.8,-161.15,-654.65,-169.4,-652.3,-170.2,-651.95,-171.3,-651.15,-171.9,-650.45,-172.3,-649.65,-172.6,-648.3,-174.45,-625.0,-181.2,-540.2,-181.950987,-540.259895,-181.950932,-540.259721,-181.956372,-540.195043,-181.956459,-540.194876,-181.45,-540.15,-181.45,-540.05,-181.2,-540.05,-181.05,-540.2,-172.45,-648.3]]],"1919":[[[-224.2,-228.85,-227.0,-228.95,-227.15,-228.8,-228.2,-199.3,-228.4,-198.55,-228.75,-197.75,-229.2,-197.1,-229.8,-196.5,-230.45,-196.1,-231.25,-195.75,-232.5,-195.55,-281.15,-199.95,-282.45,-200.3,-283.5,-200.9,-284.4,-201.85,-284.8,-202.55,-285.1,-203.8,-285.15,-204.65,-281.7,-248.7,-281.85,-248.85,-285.5,-249.15,-280.85,-301.0,-280.95,-301.3,-280.95,-301.45,-285.55,-250.0,-285.65,-249.0,-281.85,-248.7,-285.3,-204.2,-285.1,-202.9,-284.75,-202.1,-284.25,-201.4,-283.6,-200.8,-282.9,-200.3,-282.05,-200.0,-281.2,-199.8,-250.0,-197.0,-232.5,-195.4,-231.2,-195.6,-230.05,-196.15,-229.1,-197.0,-228.4,-198.1,-228.15,-198.9,-228.0,-199.75,-227.0,-228.8,-223.774772,-228.684813,-223.774981,-228.685393,-223.768356,-228.81684,-223.767823,-228.827283,-223.760408,-228.970695,-223.760142,-228.971248,-225.7,-229.1,-224.75,-243.35,-224.35,-243.35,-223.9,-250.0,-221.35,-286.2,-221.0,-286.2,-220.45,-294.3,-221.05,-295.15,-221.55,-296.1,-222.0,-297.15,-222.15,-297.6,-222.2,-297.6,-222.2,-297.55,-222.25,-297.55,-222.25,-297.5,-222.15,-297.1,-221.7,-296.05,-221.2,-295.1,-221.15,-295.05,-220.6,-294.25,-221.15,-286.35,-221.35,-286.35,-221.5,-286.2,-224.5,-243.5,-224.75,-243.5,-224.9,-243.35,-225.85,-229.1,-225.7,-228.95]]],"1988":[[[-336.6,-1060.05,-337.35,-1059.7,-338.65,-1059.55,-339.45,-1059.65,-340.7,-1060.1,-375.55,-1079.3,-375.65,-1079.2,-375.0,-1078.85,-340.75,-1059.95,-339.5,-1059.5,-338.65,-1059.4,-337.75,-1059.45,-336.9,-1059.7,-336.1,-1060.1,-335.1,-1061.0,-334.6,-1061.75,-317.7,-1092.85,-314.946044,-1091.40055,-314.944927,-1091.402585,-321.8,-1095.2,-313.1,-1110.85,-313.25,-1110.9,-321.95,-1095.25,-321.85,-1095.05,-317.85,-1092.85,-334.75,-1061.85,-335.5,-1060.8]]],"2061":[[[-330.7,-990.85,-318.9,-967.55,-308.9,-944.4,-308.8,-944.3,-307.85,-943.8,-306.9,-942.85,-306.3,-941.75,-306.05,-940.9,-306.0,-940.1,-306.15,-939.25,-307.25,-935.9,-309.65,-929.6,-311.1,-923.05,-311.1,-923.0,-312.75,-913.15,-314.75,-899.7,-316.4,-887.85,-316.25,-887.85,-314.6,-899.7,-312.6,-913.15,-310.95,-923.0,-309.5,-929.55,-307.1,-935.85,-306.0,-939.2,-305.85,-940.1,-305.9,-940.95,-306.15,-941.8,-306.8,-942.95,-307.75,-943.9,-308.75,-944.45,-318.75,-967.6,-330.6,-991.0,-327.46719,-992.581613,-327.467284,-992.581694,-327.486869,-992.620772,-327.486876,-992.620878,-332.85,-989.95,-337.85,-1000.0,-343.75,-1012.1,-344.65,-1014.1,-344.8,-1014.0,-343.9,-1012.05,-341.15,-1006.3,-333.0,-989.9,-332.8,-989.8]]]},"kerbs":{"759":[[-254.0,117.25,-252.85,117.95,-251.95,118.9,-251.35,120.1,-251.15,121.4,-254.9,163.5,-250.032295,163.933988],[-236.829599,165.111096,-234.15,165.35,-230.75,127.4,-230.55,126.55,-230.0,125.35,-229.15,124.4,-228.05,123.7,-226.8,123.35,-224.8,123.4,-223.5,123.8,-222.45,124.55,-221.85,125.2,-221.4,125.9]],"787":[[29.2,269.25,29.85,261.2,-20.4,257.0,-21.15,256.85,-21.8,256.65,-143.85,245.95,-144.65,245.85,-145.35,245.55,-169.342817,243.450629],[-169.342817,243.450629,-169.35,243.45,-169.95,250.55,-169.342817,243.450629],[-169.342817,243.450629,-169.3,242.95,-235.15,237.4,-236.45,237.1,-237.2,236.7,-237.9,236.15,-238.7,235.05,-239.15,233.85,-239.25,232.5,-233.15,165.5,-236.83476,165.164174],[-250.034263,163.961181,-252.9,163.7,-259.3,234.3,-259.5,235.15,-259.8,236.0,-260.6,237.05,-261.25,237.6,-262.0,238.05,-262.85,238.3,-264.15,238.4,-303.45,235.2]],"1097":[[-162.05,87.3,-173.3,86.6,-176.55,86.85,-179.0,87.3,-180.75,87.7,-183.5,88.65,-186.2,89.9,-188.4,91.1,-201.15,99.05,-207.15,102.5,-209.75,103.9,-211.65,104.85,-214.15,105.7,-216.35,105.7,-219.8,105.65,-225.1,105.35,-225.95,105.1,-226.75,104.7,-227.45,104.15,-228.05,103.45,-228.6,102.25,-228.8,101.4,-228.8,100.5,-223.2,37.2,-225.508644,36.994279],[-225.498809,36.873617,-223.1,37.05,-218.5,-24.25,-220.86881,-24.425467],[-220.866567,-24.456219,-217.3,-24.2,-206.8,-170.9,-206.5,-172.2,-205.8,-173.4,-204.8,-174.3,-203.6,-174.9,-202.25,-175.1,-166.05,-171.35,-165.05,-180.85]],"1212":[[-182.35,-500.0,-182.8,-501.5,-183.15,-502.3,-182.5,-509.7,-184.15,-509.85,-181.45,-540.15,-181.956459,-540.194876]],"1213":[[-181.950987,-540.259895,-181.2,-540.2,-172.6,-648.3,-172.45,-649.2,-172.1,-650.05,-171.3,-651.15,-170.2,-651.95,-169.4,-652.3,-161.15,-654.65,-160.35,-654.8,-159.5,-654.8,-99.95,-649.5,-98.85,-649.75,-98.0,-649.75,-80.25,-647.9,-79.4,-647.7,-78.6,-647.4,-77.55,-646.6,-76.8,-645.55,-76.35,-644.35,-76.25,-643.05,-83.2,-554.65,-82.45,-554.6,-89.1,-492.8]],"1233":[[-154.5,-308.55,-154.3,-310.65,-199.9,-314.95,-201.15,-315.25,-202.3,-315.9,-203.2,-316.85,-203.6,-317.6,-203.95,-318.9,-203.95,-319.75,-202.85,-335.6,-202.7,-336.5,-202.15,-337.7,-201.6,-338.4,-200.9,-339.0,-200.15,-339.45,-199.3,-339.7,-198.4,-339.8,-197.8,-339.75,-194.45,-378.5,-199.269181,-378.925222],[-199.269057,-378.926676,-193.85,-378.45,-192.1,-398.7,-192.55,-399.8,-192.7,-401.15,-192.4,-402.5,-192.05,-403.3,-191.15,-404.3,-190.0,-405.05,-188.7,-405.4,-187.8,-405.4,-104.4,-398.55,-103.6,-398.6,-102.25,-398.35,-101.45,-397.95,-100.4,-397.05,-99.65,-395.95,-99.4,-395.05,-99.3,-393.7,-106.7,-308.65,-106.85,-307.8,-107.4,-306.6,-108.3,-305.6,-109.05,-305.1,-109.85,-304.75,-111.15,-304.55,-154.5,-308.55]],"1318":[[-312.15,-1388.6,-231.45,-1343.35,-197.1,-1325.1,-196.35,-1324.6,-195.7,-1324.0,-195.05,-1322.85,-194.8,-1322.0,-194.7,-1320.65,-194.9,-1319.8,-195.25,-1318.95,-243.1,-1232.35,-239.96185,-1230.633824],[-239.967388,-1230.623725,-245.45,-1233.6,-252.35,-1220.9]],"1339":[[-222.25,-306.85,-222.7,-301.75,-222.7,-300.6,-222.6,-299.45,-222.35,-298.3,-222.0,-297.15,-221.55,-296.1,-221.05,-295.15,-220.45,-294.3,-221.0,-286.2,-221.35,-286.2,-224.35,-243.35,-218.72764,-242.965312],[-218.728384,-242.954641,-224.75,-243.35,-225.7,-229.1,-223.760142,-228.971248],[-223.774772,-228.684813,-227.0,-228.8,-228.05,-199.3,-228.25,-198.5,-228.6,-197.7,-229.1,-197.0,-229.7,-196.4,-230.4,-195.95,-231.2,-195.6,-232.5,-195.4,-281.2,-199.8,-282.5,-200.15,-283.6,-200.8,-284.5,-201.75,-284.95,-202.5,-285.25,-203.8,-285.3,-204.65,-281.85,-248.7,-285.65,-249.0,-280.6,-305.6]],"1386":[[-311.2,-1114.25,-321.8,-1095.2,-314.944927,-1091.402585],[-314.946044,-1091.40055,-317.7,-1092.85,-334.6,-1061.75,-335.4,-1060.7,-336.5,-1059.9,-337.3,-1059.55,-338.65,-1059.4,-339.5,-1059.5,-340.75,-1059.95,-376.95,-1079.9]],"1439":[[-344.85,-1014.55,-343.75,-1012.1,-341.0,-1006.35,-332.85,-989.95,-327.486876,-992.620878],[-327.46719,-992.581613,-330.6,-991.0,-318.75,-967.6,-308.75,-944.45,-307.75,-943.9,-306.8,-942.95,-306.15,-941.8,-305.9,-940.95,-305.85,-940.1,-306.0,-939.2,-307.1,-935.85,-309.5,-929.55,-310.95,-923.0,-312.6,-913.15,-314.6,-899.7,-319.5,-864.3]]}};
        surf.asphalt.push(...fix.asphalt);
        for(const k of ['kerbs','kerb_tops'])surf[k]=surf[k].flatMap((r,i)=>fix[k][i]??[r]);
        if(pavement&&params.get('west')==='1'){
          const trim={"asphalt":[[[-317.362506,-856.688503,-317.3628,-856.685797,-317.366408,-856.652387,-316.05,-856.55,-317.356776,-856.740877]],[[-274.414045,-384.873054,-276.65,-385.05,-274.418303,-384.824005]]],"kerbs":{"1337":[[-271.2,-351.8,-272.05,-351.95,-272.9,-352.3,-273.65,-352.75,-274.25,-353.4,-274.95,-354.5,-275.2,-355.35,-275.3,-356.25,-272.7,-384.65,-274.418303,-384.824005],[-274.414045,-384.873054,-269.7,-384.5,-265.9,-433.75]],"1452":[[-320.45,-857.65,-320.5,-857.2,-317.356776,-856.740877],[-317.366408,-856.652387,-325.05,-857.25,-327.7,-823.8,-327.95,-822.95,-328.6,-821.8,-329.2,-821.2,-330.3,-820.5,-331.15,-820.2,-332.45,-820.1,-389.6,-823.85]],"1750":[[-539.373401,-1140.644753,-537.95,-1140.5,-537.9,-1140.5,-539.373133,-1140.647313]],"1793":[[-612.5,-830.85,-611.65,-830.85,-568.4,-827.25,-567.1,-826.95,-565.95,-826.25,-565.05,-825.3,-564.5,-824.05,-562.4,-813.4,-564.7,-785.9,-561.321884,-785.615859],[-561.322008,-785.614334,-563.55,-785.8,-573.0,-669.4,-581.449418,-574.206554],[-581.449418,-574.206554,-581.45,-574.2,-579.195481,-574.012123],[-579.195217,-574.01516,-581.449418,-574.206554],[-581.449418,-574.206554,-582.55,-574.3,-585.7,-537.55,-585.95,-536.7,-586.35,-535.95,-587.2,-534.95,-588.3,-534.25,-589.6,-533.9,-590.45,-533.9,-634.25,-537.15,-635.5,-537.55,-636.6,-538.3,-637.4,-539.4,-637.75,-540.2,-637.95,-541.05,-637.95,-541.95,-633.6,-592.45,-634.4,-593.25,-634.9,-594.05,-635.25,-595.4,-635.3,-596.3,-616.5,-826.75,-616.35,-827.6,-616.0,-828.45,-615.25,-829.5,-614.55,-830.1,-613.8,-830.5,-612.5,-830.85]]},"kerb_tops":{"1908":[[[-269.7,-384.5,-274.414045,-384.873054,-274.418303,-384.824005,-272.7,-384.65,-273.6,-375.0,-275.3,-356.7,-275.3,-355.8,-274.95,-354.5,-274.25,-353.4,-273.25,-352.5,-272.5,-352.1,-271.65,-351.85,-271.2,-351.8,-271.15,-351.95,-272.0,-352.1,-272.85,-352.45,-273.55,-352.85,-274.15,-353.5,-274.8,-354.55,-275.05,-355.4,-275.15,-356.25,-272.55,-384.6,-269.7,-384.35,-269.55,-384.5,-265.75,-433.55,-265.9,-433.55]]]}};
          surf.asphalt.push(...trim.asphalt);
          for(const k of ['kerbs','kerb_tops'])surf[k]=surf[k].flatMap((r,i)=>trim[k][i]??[r]);
        }
      }
      if(paths&&beds(params)){
        stats.wells=planted.length;
        for(const [x,z,r,h,v,lift,ring] of planted){
          // Recessed soil, standing seam edging and a compact root collar.
          const inside=ring.map((q,i)=>q*.889+.111*(i%2?z:x));
          const collar=Array.from({length:28},(_,i)=>(i%2?z:x)+.225*Math.cos(Math.floor(i/2)*Math.PI/7-(i%2)*Math.PI/2));
          const rim=collar.map((q,i)=>q*.752+.248*(i%2?z:x));
          poly('basin',[ring,inside],H+.011);
          poly('loam',[inside],H-.012);
          poly('basin',[collar,rim],H+.014);
        }
        if(surfOsm?.lanes)surfOsm.lanes=surfOsm.lanes.filter(row=>!omit.some(t=>t.length===row.length&&t.every((v,i)=>row[i]===v)));
      }
      await each(surf.asphalt, (r) => poly('asphalt', r, N.ASPHALT_Y_M));
      if(paths) paths.patio=paths.patio.filter(r=>r[0][0]!==-994.22||r[0][1]!==1013.82);   // House Park skate park: one smooth light concrete floor (the ground picture has it), no brown slabs
      if(paths) {
        const hardscape = async (kind, rows, height) => {
          for(const r of rows) {
            await step();
            poly(kind,r,height,true);
            if(height<.063)continue;
            for(const ring of r) {
              const pts=pairs(ring,0);
              if(pts.length>2)face('curbface',[...pts,pts[0]],0,.006,height,1);
            }
          }
        };
        await hardscape('boards',paths.boards,H+.036);
        await hardscape('patio',paths.patio,H-.006);
        await hardscape('patio',paths.court,H-.01);
        await hardscape('drive',paths.drive,.028);
        await each(paths.lane,(r)=>poly('laneSurface',r,.025));
        stats.surveyPaths=Object.values(paths).reduce((n,r)=>n+r.length,0);
      }
      await each(walkRows, (r) => poly('walk', r, walkHeight, SW));
      await each(surf.kerb_tops || [], (r) => poly('curb', r, H + N.CURB_TOP_LIFT_M));
      // Close the complete slab boundary, including driveway ends and courtyard holes. No walls on tile seams.
      if (surf.solid_edges) for (const [rows, height] of [[walkRows, walkHeight], [surf.kerb_tops || [], H + N.CURB_TOP_LIFT_M]]) {
        const edges = new Map();
        for (const polygon of rows) for (const ring of polygon) {
          await step();
          const pts = pairs(ring, 0);
          for (let i = 0; i < pts.length; i++) {
            const a = pts[i], b = pts[(i + 1) % pts.length], ka = a.join(','), kb = b.join(','), key = ka < kb ? ka + '|' + kb : kb + '|' + ka;
            const edge = edges.get(key); if (edge) edge.count++; else edges.set(key, { a, b, count: 1 });
          }
        }
        await each(edges.values(), (e) => { if (e.count === 1 || typeof height !== 'function') face(SW ? 'curbface' : 'curb', [e.a, e.b], 0, 0, height, 1); });
      }
      if (!NO_FRONT) for (const k of ['paving', 'lawn', 'mulch']) await each(surf[k] || [], (r) => poly(k, r, SW && SWL.FRONTAGE_AT_GRADE ? H - 0.004 : N.FRONT_Y_M));
      d.roads = []; d.fronts = []; d.walks = []; d.curbs = surf.kerbs; d.lanes = surf.lanes.concat((surfOsm && surfOsm.lanes) || []);
    } else if (dOsm && dOsm.lanes) d.lanes = d.lanes.concat(dOsm.lanes);
    if (lotPaint?.lanes) d.lanes = d.lanes.concat(lotPaint.lanes);   // stall lines read off the owner's photos (ground_near.py)
    if (paths?.stripes) d.lanes = d.lanes.concat(paths.stripes);
    if (ONGROUND) for (const k of ['roads', 'fronts', 'walks', 'curbs', 'lanes', 'arrows']) d[k] = [];
    if (STREET) d.lanes = await streetLanes(d.lanes);   // ?opus=1: no lane paint over yards and plazas
    // asphalt, kerb to kerb (the two kerbs are measured per side: street_near.py)
    for (const r of d.roads) { const pts = pairs(r, 3); if (pts.length >= 2) strip('asphalt', pts, r[0], r[1], N.ASPHALT_Y_M); }
    // the rest of the right-of-way to the building face: paving, lawn or mulch as the photograph shows, at sidewalk height
    const FRONT = ['paving', 'lawn', 'mulch', 'asphalt'];
    for (const f of NO_FRONT ? [] : d.fronts || []) {
      const pts = []; for (let i = 2; i + 2 < f.length; i += 3) pts.push([f[i], f[i + 1], f[i + 2]]);
      if (pts.length >= 2) stripVar(FRONT[f[0]] || 'paving', pts, f[1], f[0] === 3 ? N.ASPHALT_Y_M : H - 0.004);
    }
    // City of Austin pavement inventory. Pre-clipped against curbs, stops and the current lane plan.
    // Local +X is forward and +Z is the driver's right. Batch into the existing 250 m street
    // meshes so each arrow, word or bike doesn't need a draw call or an additional shader.
    const ink = await inkReady;
    if (ink?.stencils) {
      let count = 0;
      for (const [name, x, z, theta] of ink.marks) {
        if (!(count++ & 31)) await step();
        const [points, faces] = ink.stencils[name], green = name === 'pad' || name === 'box';
        const B = buf(green ? 'bikeGreen' : name.startsWith('gold') ? 'yellow' : 'white', x, z);
        const start = B.pos.length / 3, c = Math.cos(theta), s = Math.sin(theta);
        const y = N.PAINT_Y_M + (green ? -.002 : .002);
        for (let i = 0; i < points.length; i += 2) {
          const a = points[i], b = points[i + 1];
          B.pos.push(x + a*c - b*s, y, z + a*s + b*c);
          B.nrm.push(0, 1, 0); B.s.push(0);
        }
        for (const i of faces) B.idx.push(start + i);
      }
      stats.surveyMarks = count;
    }
    // lane lines (dashed: only the painted pieces)
    const painted = [];   // ?opus=1: the same pieces for the ground's far picture
    let turn = 0;   // (a row is a few strokes: 32 of them in one step. Each step waits in line with all other jobs of the city)
    for (const l of d.lanes) {
      if (!(turn++ & 31)) await step();
      const [colour, style, phase, s0] = l, pts = pairs(l, 4), kind = colour ? 'yellow' : 'white';
      if (pts.length < 2) continue;
      if (!style) { strip(kind, pts, -N.LANE_W_M / 2, N.LANE_W_M / 2, N.PAINT_Y_M); if (STREET) for (let i = 1; i < pts.length; i++) painted.push([colour ? 1 : 0, ...pts[i - 1], ...pts[i]]); continue; }
      const [on, off] = N.DASH_M, per = on + off;
      let s = s0;
      for (let i = 0; i < pts.length - 1; i++) {
        const p = pts[i], q = pts[i + 1], L = Math.hypot(q[0] - p[0], q[1] - p[1]);
        const first = Math.floor((s - phase) / per);
        const last = Math.floor((s + L - phase) / per);
        for (let dash = first; dash <= last; dash++) {
          const start = phase + dash * per - s;
          const lo = Math.max(0, start), hi = Math.min(L, start + on);
          if (hi - lo < .005) continue;
          const a = lo / L, b = hi / L;
          const A = [p[0] + (q[0] - p[0]) * a, p[1] + (q[1] - p[1]) * a];
          const B = [p[0] + (q[0] - p[0]) * b, p[1] + (q[1] - p[1]) * b];
          strip(kind, [A, B], -N.LANE_W_M / 2, N.LANE_W_M / 2, N.PAINT_Y_M);
          if (STREET) painted.push([colour ? 1 : 0, ...A, ...B]);
        }
        s += L;
      }
    }
    if (STREET) publishLanes(painted);
    // kerbs: the road lies toward (dz, -dx) = -n; gutter on the road side, the face, a top on the sidewalk side
    for (const c of d.curbs) {
      await step();
      const pts = pairs(c, 0); if (pts.length < 2) continue;
      strip('gutter', pts, -N.GUTTER_M, 0, N.GUTTER_Y_M);
      if (!surf?.solid_edges) {
        face(SW ? 'curbface' : 'curb', pts, 0, 0, H, -1);
        strip('curb', pts, 0, N.CURB_TOP_M, H);
      }
    }
    // sidewalk slabs (centre line, width) with joints, and their two side faces
    for (const w of d.walks) {
      await step(); const width = w[0], pts = pairs(w, 1); if (pts.length < 2) continue;
      strip('walk', pts, -width / 2, width / 2, H);
      face('curb', pts, width / 2, 0, H, 1); face('curb', pts, -width / 2, 0, H, -1);
    }
    const mats = {
      asphalt: nearMaterial(N.ASPHALT, { grain: N.ASPHALT_GRAIN, permanent: true }), white: nearMaterial(N.PAINT_WHITE, { stripe: true, shared: STREET && !phone }), yellow: nearMaterial(N.PAINT_YELLOW, { stripe: true, shared: STREET && !phone }),
      gutter: nearMaterial(SW ? SWL.GUTTER : N.GUTTER, { grain: N.CONCRETE_GRAIN }), curb: nearMaterial(SW ? SWL.CURB : N.CURB, { opaqueDepth: true }),
      curbface: nearMaterial(SWL.CURB, { opaqueDepth: true, faceColor: SWL.CURB_FACE, facePx: SWL.CURB_FACE_PX }),
      walk: SW ? nearMaterial(SWL.WALK, { grain: SWL.WALK_GRAIN, joints: true, opaqueDepth: true, jointM: SWL.JOINT_M, jointDark: SWL.JOINT_DARK,
        jointHalf: SWL.JOINT_HALF_M, jointFade: [1 / SWL.JOINT_FADE_PX[0], 1 / SWL.JOINT_FADE_PX[1]] })
        : nearMaterial(N.WALK, { grain: N.CONCRETE_GRAIN, joints: true, opaqueDepth: true }),
      paving: nearMaterial(SW ? SWL.FRONT_PAVING : N.FRONT_PAVING, { grain: N.CONCRETE_GRAIN }), lawn: nearMaterial(N.FRONT_LAWN, { grain: N.LAWN_GRAIN }),
      mulch: nearMaterial(N.FRONT_MULCH, { grain: N.LAWN_GRAIN }),
    };
    if (paths) {
      mats.boards=nearMaterial('#493326',{grain:N.CONCRETE_GRAIN,joints:true,opaqueDepth:true,jointM:.153,jointHalf:.005,jointDark:.48});
      mats.patio=nearMaterial('#463f37',{grain:N.CONCRETE_GRAIN,joints:true,opaqueDepth:true,jointM:1.216,jointHalf:.011,jointDark:.29});
      mats.drive=nearMaterial('#393632',{grain:N.CONCRETE_GRAIN,joints:true,opaqueDepth:true,jointM:3.046,jointHalf:.014,jointDark:.23});
      mats.laneSurface=nearMaterial('#282726',{grain:N.ASPHALT_GRAIN,opaqueDepth:true});
    }
    if(streetArt) {
      mats.orange=nearMaterial('#602c1b',{stripe:true});
      mats.outline=nearMaterial('#83796b',{stripe:true});
    }
    mats.curb.side = THREE.DoubleSide; mats.curbface.side = THREE.DoubleSide; mats.walk.side = THREE.DoubleSide;
    if(stats.wells){
      mats.loam=nearMaterial('#37271e',{grain:.41,opaqueDepth:true});
      mats.basin=nearMaterial('#292826',{grain:.09,roughness:.67,opaqueDepth:true});
    }
    if (ink?.stencils) mats.bikeGreen = nearMaterial('#324038', { stripe: true, shared: true });      // worn green: the City's air photo has small pads at 1.22 / 1.58 / 1.27 (red, green, blue) times the road beside them; the far twin in opus/ground-paint.js is stronger, it is drawn half through
    const ORDER = { bikeGreen:.948, basin:.981, loam:.98, orange:.943, outline:.943, boards:.976, patio:.977, laneSurface:.917, drive:.918, asphalt: 0.9, paving: 0.91, lawn: 0.91, mulch: 0.91, gutter: 0.92, white: 0.95, yellow: 0.95, curb: 0.97, curbface: 0.97, walk: 0.98 };
    let draws = 0, tris = 0; turn = 0;
    for (const b of buckets.values()) for (const [kind, B] of Object.entries(b)) {
      if (!B.idx.length || (STREET && REPLACED.has(kind)) || ONGROUND) continue;
      if (B.idx.length > 6000 || !(turn++ & 7)) await step();
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(B.pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(B.nrm, 3));
      g.setAttribute('aS', new THREE.Float32BufferAttribute(B.s, 1));
      g.setIndex(B.idx); g.computeBoundingSphere();
      if (kind === 'walk' && surf?.walk_ramps?.length) g.computeVertexNormals();
      const m = new THREE.Mesh(g, mats[kind]); m.renderOrder = ORDER[kind]; m.receiveShadow = true; m.name = 'near ' + kind;
      group.add(m); draws++; tris += B.idx.length / 3; b[kind] = null;   // (the plain lists are not needed again: 150 MB)
    }
    buckets.clear();

    if(params.get('panels')==='1')stats.inserts=inserts(THREE,group);
    // ── arrows (flat, instanced per kind) and signs (posts and panels, instanced per kind) ──
    const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1), UP = new THREE.Vector3(0, 1, 0);
    function inst(name, geo, mat, rows, order, shadow = false) {
      if (!rows.length) return;
      const im = new THREE.InstancedMesh(geo, mat, rows.length);
      rows.forEach(([x, y, z, a, sx = 1, sy = 1, sz = 1], i) => { Q.setFromAxisAngle(UP, -a); M4.compose(P.set(x, y, z), Q, S.set(sx, sy, sz)); im.setMatrixAt(i, M4); });
      im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere(); im.receiveShadow = true; im.name = name;
      if (order != null) im.renderOrder = order;
      im.castShadow = shadow;
      group.add(im); draws++; if (ONGROUND && /^sign/.test(name)) clipCopies(im, scene, FADE[1]);
    }
    const arrowShape = (kind) => {
      // drawn pointing +x, about 2.4 m long, in the ground plane (shape y = left of travel); kinds: 0 through, 1 left, 2 right,
      // 3 left+through, 4 right+through
      const shapes = [];
      const poly = (pts) => { const sh = new THREE.Shape(); sh.moveTo(...pts[0]); for (const p of pts.slice(1)) sh.lineTo(...p); sh.closePath(); shapes.push(sh); };
      const straight = kind === 0 || kind === 3 || kind === 4;
      poly([[-1.2, -0.09], [straight ? 0.6 : 0.09, -0.09], [straight ? 0.6 : 0.09, 0.09], [-1.2, 0.09]]);
      if (straight) poly([[0.6, -0.38], [1.2, 0], [0.6, 0.38]]);
      for (const side of [kind === 1 || kind === 3 ? 1 : 0, kind === 2 || kind === 4 ? -1 : 0]) {
        if (!side) continue;
        poly([[-0.09, 0.09 * side], [0.09, 0.09 * side], [0.09, 0.55 * side], [-0.09, 0.55 * side]].map(([x, y]) => [x - 0.3, y]));
        poly([[-0.68, 0.55 * side], [-0.3, 1.1 * side], [0.08, 0.55 * side]]);
      }
      return new THREE.ShapeGeometry(shapes).rotateX(-Math.PI / 2);   // shape y -> -z: left of travel stays left
    };
    const byKind = new Map();
    for (const [x, z, a, k] of d.arrows) { if (k < 0 || k > 4) continue; (byKind.get(k) || byKind.set(k, []).get(k)).push([x, N.PAINT_Y_M + 0.002, z, a]); }
    if (!ONGROUND) for (const [k, rows] of byKind) inst('arrows ' + k, arrowShape(k), nearMaterial(N.PAINT_WHITE, { stripe: true }), rows, 0.96);

    // signs: a post per location, panels stacked from the top; the face normal looks along the panel's angle
    const posts = [], panels = new Map(), inkBuckets = new Map(), names = await signNames(); let letters = names ? await fetch(new URL('./opus/street-letters.json', import.meta.url)).then(r => r.ok ? r.json() : null).catch(() => null) : null;   // (?names=0: thin name strips, none on the signal arms)
    const sheet = (u) => new Promise(resolve => new THREE.TextureLoader().load(new URL(u,import.meta.url).href,resolve,undefined,()=>resolve(null)));
    let atlas = signFaces ? await sheet(letters ? './opus/street-letters.png' : './data/street/sign_glyphs.png') : null;
    if (!atlas && letters && signFaces) { letters = null; atlas = await sheet('./data/street/sign_glyphs.png'); }      // (the new letters did not come: the old sheet of letters)
    const faceMap = new Map((atlas ? signFaces.records : []).map((r, i) => [JSON.stringify(r), signFaces.faces[i]]));
    const glyphs = new Map(Object.entries(letters?.glyphs || signFaces?.glyphs || {}));
    const inkColor = new THREE.Color();
    function inkPoly(points, triangles, x, z, a, yy, color, uv = null) {
      const key=Math.floor(x/SQ)+','+Math.floor(z/SQ);
      if (!inkBuckets.has(key)) inkBuckets.set(key,{pos:[],col:[],uv:[],idx:[]});
      const ink=inkBuckets.get(key);
      const start = ink.pos.length / 3, ca = Math.cos(a), sa = Math.sin(a); inkColor.set(color);
      points.forEach(([u, v], i) => {
        // Text right is -z when looking at a face whose normal is +x.
        ink.pos.push(x + ca * N.SIGN_INK_OFFSET_M + sa * u, yy + v, z + sa * N.SIGN_INK_OFFSET_M - ca * u);
        ink.col.push(inkColor.r, inkColor.g, inkColor.b); ink.uv.push(...(uv ? uv[i] : [-1,-1]));
      });
      ink.idx.push(...triangles.map(i => start + i));
    }
    function legend(text, spec, k, x, z, a, yy) {
      const white = k === 1 || k === 2 || k === 6;
      // White inset rim on stop/blade signs, red rim on the point-down yield sign.
      let rim;
      if (k === 1) rim = Array.from({length: 8}, (_,i) => { const q = (i + .5) * Math.PI / 4; return [Math.cos(q) * spec.w / 2, Math.sin(q) * spec.h / 2]; });
      else if (k === 3) rim = [[-spec.w / 2, spec.h / 2], [spec.w / 2, spec.h / 2], [0, -spec.h / 2]];
      else rim = [[-spec.w/2,-spec.h/2],[spec.w/2,-spec.h/2],[spec.w/2,spec.h/2],[-spec.w/2,spec.h/2]];
      const rimWidth = k === 3 ? N.SIGN_YIELD_BORDER_M : spec.cap ? spec.h * .035 : N.SIGN_BORDER_M, inset = spec.cap ? 1 : N.SIGN_BORDER_INSET;
      if (spec.cap) rim = rim.map(([u,v])=>[u-Math.sign(u)*spec.h*.045,v-Math.sign(v)*spec.h*.045]);      // name signs: the same margin on all four sides
      const sx = 1 - 2 * rimWidth / spec.w, sy = 1 - 2 * rimWidth / spec.h;
      const outer = rim.map(([u,v])=>[u*inset,v*inset]), inner = outer.map(([u,v])=>[u*sx,v*sy]);
      const points = outer.concat(inner), tris = [];
      for (let i=0;i<rim.length;i++) { const j=(i+1)%rim.length, n=rim.length; tris.push(i,j,n+i,j,n+j,n+i); }
      inkPoly(points,tris,x,z,a,yy,k===3?N.SIGN_RED:white?N.SIGN_WHITE:N.SIGN_INK);
      const widths = text.map(line => [...line].reduce((v,ch) => v+(glyphs.get(ch)?.advance || .5),0));
      const scale = spec.cap || Math.min(spec.w * (k===3?N.SIGN_YIELD_TEXT_FILL:N.SIGN_TEXT_FILL) / Math.max(...widths,1), spec.h * (k===3?N.SIGN_YIELD_TEXT_HEIGHT:N.SIGN_TEXT_FILL) / (text.length * N.SIGN_LINE_SPACING));
      text.forEach((line,i) => {
        let left = -widths[i]*scale/2;
        const baseline = (text.length-1)*N.SIGN_LINE_SPACING*scale/2 - i*N.SIGN_LINE_SPACING*scale - scale/2 + (k===3?spec.h*N.SIGN_YIELD_TEXT_RISE:0);
        for (const ch of line) {
          const g=glyphs.get(ch); if (!g) continue;
          if (ch !== ' ') {
            const [x0,y0,x1,y1]=g.bounds,[u0,v0,u1,v1]=g.uv;
            inkPoly([[x0,y0],[x1,y0],[x1,y1],[x0,y1]].map(([u,v])=>[left+u*scale,baseline+v*scale]),[0,1,2,0,2,3],x,z,a,yy,white?N.SIGN_WHITE:N.SIGN_INK,[[u0,v1],[u1,v1],[u1,v0],[u0,v0]]);
          }
          left+=g.advance*scale;
        }
      });
    }
    let drawnPanels = 0, omittedPanels = 0;
    // a name sign that can be read: capital height first, the letters in their own width set the length of the sign, both sides carry the name; k 2 green (City), 6 burnt orange (campus)
    const say = (t) => t.toLowerCase().replace(/(^|[^a-z0-9'])([a-z])/g, (m, p, c) => p + c.toUpperCase()).replace(/ Half\b/, ' 1/2').replace(/\b(Ih|Mlk|Nb|Sb|Ut)\b/g, (m) => m.toUpperCase());
    const nameSize = (text, cap, most) => { const em = [...text].reduce((v, ch) => v + (glyphs.get(ch)?.advance || .5), 0) + 1.5; return [Math.min(cap, most / em), Math.min(cap, most / em) * em]; };
    const nameSign = (name, x, z, a, yy, h, cap, most, camp) => {
      const text = letters ? say(name) : name, size = nameSize(text, cap, most), w = size[1], k = camp ? 6 : 2, spec = { w, h, cap: size[0] };
      (panels.get(k) || panels.set(k, []).get(k)).push([x, yy, z, a, 1, h / N.SIGNS[2].h, w / N.SIGNS[2].w]);
      for (const t of [a, a + Math.PI]) { const o = .016 - N.SIGN_INK_OFFSET_M; legend([text], spec, k, x + Math.cos(t) * o, z + Math.sin(t) * o, t, yy); } drawnPanels++; };
    // the back of a printed plate: bare dull aluminium, on the ink's own shape and program
    const plateBack = (spec, x, z, a, yy) => { const w = spec.w / 2, h = spec.h / 2, p = spec.shape === 'octagon' ? Array.from({ length: 8 }, (_, i) => [Math.cos((i + .5) * Math.PI / 4) * w, Math.sin((i + .5) * Math.PI / 4) * h]) : spec.shape === 'diamond' ? [[w, 0], [0, h], [-w, 0], [0, -h]] : spec.shape === 'triangle' ? [[-w, h], [0, -h], [w, h]] : [[-w, -h], [w, -h], [w, h], [-w, h]], t = [];
      for (let i = 1; i + 1 < p.length; i++) t.push(0, i, i + 1); const o = .057 + N.SIGN_INK_OFFSET_M; inkPoly(p, t, x + Math.cos(a) * o, z + Math.sin(a) * o, a + Math.PI, yy, '#3a3e41'); };
    const foot = (x, z, lift = 0) => { posts.push([x, lift + N.CURB_HEIGHT_M - .02, z, 0, 2.5, .035, 2.5], [x, lift + N.CURB_HEIGHT_M, z, 0, 1.5, .10, 1.5]); }, link = (x, z, y) => posts.push([x, y - .16, z, 0, .55, .05, .55]);      // base plate and collar; the piece between two name blades
    const thick = names ? [.066, .008] : [.06, .02];      // printed plates: distance from the post, thickness
    let number = -1; for (const s of d.signs) { number++;
      await step();
      let [x, z, n] = s; const faces = names && atlas ? signFaces.faces[number] : faceMap.get(JSON.stringify(s)), deck = STREET && onDeck(x, z), lift = deck?.[2] || 0; if (deck?.length > 3) [, , , x, z] = deck;
      if (!faces?.some(Boolean)) { omittedPanels += n; continue; }
      const stackHeight = faces.reduce((sum,face,i)=>sum+(face && s[3+i*2]!==2 ? (N.SIGNS[s[3+i*2]] || N.SIGNS[0]).h+N.SIGN_STACK_GAP_M : 0),0);
      const top = Math.max(N.SIGN_TOP_M,N.SIGN_CLEARANCE_M+stackHeight);
      const bladeY = Math.max(N.SIGN_BLADE_Y_M,top+N.SIGN_BLADE_GAP_M);
      const named = faces.some((f,i)=>f && s[3+i*2]===2), poleHeight = names && named ? bladeY-.11 : Math.max(N.SIGN_POST_M,named ? bladeY+.1 : top+.05); let blades = 0; const more = names?.posts[number];
      const low = names && named ? N.CURB_HEIGHT_M - .01 : -.1; posts.push([x, lift + low, z, 0, 1, poleHeight - low, 1]); if (names && named) foot(x, z, lift);      // (a pole with a base plate does not go on under the ground: it was seen through the kerb)
      let y = top + lift;
      for (let i = 0; i < n; i++) {
        const k = s[3 + i * 2], a = s[4 + i * 2], spec = N.SIGNS[k] || N.SIGNS[0];
        if (!faces[i]) { omittedPanels++; continue; }
        if (k === 2 && names) { if (blades) link(x, z, bladeY + lift + .27 * blades); nameSign(names.say[faces[i].join(' ')] || faces[i].join(' '), x, z, a, bladeY + lift + .27 * blades++, .24, .135, 1.7, more?.[0]); continue; }
        const yy = k === 2 ? bladeY + lift : (y -= spec.h + N.SIGN_STACK_GAP_M) + spec.h / 2;
        (panels.get(k) || panels.set(k, []).get(k)).push([x + Math.cos(a) * thick[0], yy, z + Math.sin(a) * thick[0], a]);
        legend(faces[i], spec, k, x, z, a, yy); if (names) plateBack(spec, x, z, a, yy); drawnPanels++;
      }
      if (more?.length > 1) { link(x, z, bladeY + lift + .27 * blades); nameSign(names.names[more[1]], x, z, more[2], bladeY + lift + .27 * blades, .24, .135, 1.7, more[3]); }      // the street that crosses here
    }
    if (names && atlas) for (const [x, z, n, p, m, q] of names.campus) { const y = N.SIGN_BLADE_Y_M; posts.push([x, N.CURB_HEIGHT_M - .01, z, 0, 1, y - .10 - N.CURB_HEIGHT_M, 1]); foot(x, z); link(x, z, y + .27); nameSign(names.names[n], x, z, p, y, .24, .135, 1.7, 1); nameSign(names.names[m], x, z, q, y + .27, .24, .135, 1.7, 1); }      // crossings on the campus
    // the large name signs that hang from the signal arms
    const hangers = []; if (names && atlas && safe?.signals) for (const i in names.arms) { const t = names.turns[i], [x, z, a, L] = t && params.get('arms') !== '0' ? [safe.signals[i * 4], safe.signals[i * 4 + 1], t[0], t[1]] : safe.signals.slice(i * 4, i * 4 + 4), [n, camp] = names.arms[i]; if (!(L > 3.5) || t && params.get('arms') === '0') continue;
      const most = L * .55 - .9, w = nameSize(letters ? say(names.names[n]) : names.names[n], .27, most)[1], at = .45 + w / 2, px = x + Math.cos(a) * at, pz = z + Math.sin(a) * at, y = 6 + N.CURB_HEIGHT_M - .40; nameSign(names.names[n], px, pz, a + Math.PI / 2, y, .46, .27, most, camp);
      for (const e of [-.34, .34]) hangers.push([px + Math.cos(a) * w * e, y + .22, pz + Math.sin(a) * w * e, 0, .6, .14, .6]); }
    const signMat = (c) => nearMaterial(c, { opaqueDepth: true, roughness: 0.6 });
    // a post's foot sits in the sidewalk slab (it starts below the slab's top), and it throws a shadow, so it reads as standing
    // in 250 m squares, so that only those near the lens are drawn (one shape, one material)
    { const geo = new THREE.CylinderGeometry(N.SIGN_POST_R_M, N.SIGN_POST_R_M, 1, 8).translate(0, 0.5, 0), mat = signMat(names ? '#44484b' : N.SIGN_POST), by = new Map(); for (const r of posts.concat(hangers)) { const k = Math.floor(r[0] / SQ) + ',' + Math.floor(r[2] / SQ); (by.get(k) || by.set(k, []).get(k)).push(r); } for (const rows of by.values()) inst('sign posts', geo, mat, rows, null, true); }
    for (const [k, rows] of panels) {
      await step();   // (from here to the last program it was one piece of 412 ms, felt as a stop some time after the first picture)
      const spec = k === 6 ? { ...N.SIGNS[2], color: '#5c2205' } : k === 2 && names ? { ...N.SIGNS[2], color: '#0e3d23' } : N.SIGNS[k] || N.SIGNS[0];
      let geo;
      if (spec.shape === 'octagon') geo = new THREE.CylinderGeometry(spec.w / 2, spec.w / 2, thick[1], 8).rotateZ(Math.PI / 2).rotateX(Math.PI / 8);
      else if (spec.shape === 'diamond') geo = new THREE.BoxGeometry(thick[1], spec.h / Math.SQRT2, spec.w / Math.SQRT2).rotateX(Math.PI / 4);
      else if (spec.shape === 'triangle') {
        const shape = new THREE.Shape();shape.moveTo(-spec.w/2,spec.h/2);shape.lineTo(spec.w/2,spec.h/2);shape.lineTo(0,-spec.h/2);shape.closePath();
        geo = new THREE.ShapeGeometry(shape).rotateY(Math.PI/2);
      }
      else geo = new THREE.BoxGeometry(k === 2 || k === 6 ? 0.02 : thick[1], spec.h, spec.w);
      inst('signs ' + k, geo, signMat(spec.color), rows, null, true);
    }
    // OSM highway=bus_stop supports a BUS marker; no invented route number or operator name.
    let busPanels = 0;
    const S2 = await stops(); for (let i=0;atlas && !S2 && i+5<=(safeOsm?.stops.length || 0);i+=5) {
      const [x,z,angle]=safeOsm.stops.slice(i,i+5), a=angle+Math.PI/2; if (stopGone(x,z)) continue;
      inkPoly([[-.225,-.225],[.225,-.225],[.225,.225],[-.225,.225]],[0,1,2,0,2,3],x-Math.cos(a)*.065,z-Math.sin(a)*.065,a,2.6,N.SIGNS[0].color);
      legend(['BUS'],{w:0.45,h:0.45},0,x-Math.cos(a)*0.06,z-Math.sin(a)*0.06,a,2.6); busPanels++;
    }
    if (inkBuckets.size) {
      const mat = signInk(atlas); if (letters) { atlas.generateMipmaps = true; atlas.minFilter = THREE.LinearMipmapLinearFilter; atlas.anisotropy = 4; }      // calm letters far away
      for (const ink of inkBuckets.values()) {
        await step();
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position',new THREE.Float32BufferAttribute(ink.pos,3));
        geo.setAttribute('color',new THREE.Uint8BufferAttribute(ink.col.map(v=>Math.round(v*255)),3,true));
        geo.setAttribute('aAtlas',new THREE.Int16BufferAttribute(ink.uv.map(v=>Math.round(v*32767)),2,true));
        geo.setIndex(ink.idx); await step(); geo.computeVertexNormals(); geo.computeBoundingSphere(); await step();
        geo.setAttribute('normal',new THREE.Int8BufferAttribute(Array.from(geo.attributes.normal.array,v=>Math.round(v*127)),3,true));
        const mesh = new THREE.Mesh(geo,mat);mesh.name='sign legends';mesh.renderOrder=1;group.add(mesh);draws++;
      }
      inkBuckets.clear();
    }
    Object.assign(stats, { ready: true, draws, triangles: tris, sign_panels: drawnPanels, bus_panels: busPanels, omitted_panels: omittedPanels, ...(d.counts || {}), sign_posts: posts.length, arrows: d.arrows.length });
    // the layer is hidden from the air, so its programs would be built the first time the camera comes down to the street (a hitch
    // on the first zoom in, ~6 programs); build them now. compile() prepares hidden meshes too. (?streetwarm=0: the old way)
    await step();
    if (renderer && camera && params.get('streetwarm') !== '0') {
      const t = performance.now();
      try { renderer.compile(group, camera, scene); } catch (e) { console.warn('[v2 near] warm', e.message); }
      stats.warmMs = +(performance.now() - t).toFixed(1);
      if (DRAW_WARM) startDrawWarm();
    }
    redraw();
  }
  build().catch((e) => { stats.error = e.message; console.warn('[v2 near]', e.message); });

  // DRAW WARM: compile() links the programs, but on a Mac (ANGLE over Metal) the GPU's own pipeline for a program and a vertex layout is
  // built at its first real draw. So for the first DRAW_WARM frames one mesh of each material and layout is drawn shrunk to a point
  // (scale 0: every triangle has no area, nothing is drawn on screen), in the main pass and into the shadow map.
  const DRAW_WARM = params.get('streetwarm') !== '0' ? +(params.get('drawwarm') ?? 45) : 0;
  let warmLeft = 0, warmSet = [], warmDrawn = new Set(), warmKeys = 0;
  function startDrawWarm() {
    if (low) return;   // (at street level they are drawn for real at once; a shrunk one would leave a hole)
    const keys = new Set();
    for (const m of group.children) {
      if (m.name === 'near asphalt') continue;   // (drawn from the air too)
      const k = (Array.isArray(m.material) ? m.material.map((x) => x.uuid).join() : m.material.uuid) + '|' + Object.keys(m.geometry.attributes).join() + '|' + !!m.geometry.index + '|' + m.isInstancedMesh;
      if (keys.has(k)) continue; keys.add(k);
      warmSet.push({ m, scale: m.scale.clone(), culled: m.frustumCulled, after: m.onAfterRender });
      m.onAfterRender = () => { if (warmLeft > 0) warmDrawn.add(m); };
      m.scale.setScalar(0); m.frustumCulled = false; m.updateMatrix(); m.updateMatrixWorld(true);
    }
    warmLeft = DRAW_WARM; warmKeys = warmSet.length;
  }
  function endDrawWarm() {
    for (const w of warmSet) { w.m.scale.copy(w.scale); w.m.frustumCulled = w.culled; w.m.onAfterRender = w.after; w.m.updateMatrix(); w.m.updateMatrixWorld(true); }
    warmSet = [];
  }

  // the near layer is street level: off when the camera is high (nothing of it would show, and it saves the draws)
  const prev = scene.onBeforeRender;
  let cam = null;
  // and a 250 m square whose nearest point is past the fade is not drawn at all (measured: 330 extra draws at street level without this)
  const cs = new THREE.Vector3();
  scene.onBeforeRender = function (r, s, c, t) {
    prev.call(this, r, s, c, t);
    if (t) return;
    // Only the children are switched here; callers own the group's visibility.
    cam = c; low = c.position.y < (surveyRoads ? 180 : N.MAX_CAMERA_Y_M);
    if (warmLeft > 0 && (--warmLeft === 0 || low)) { warmLeft = 0; endDrawWarm(); }
    for (const m of group.children) {
      if (m.name === 'near asphalt') { m.visible = true; continue; }
      if (!low) { m.visible = false; continue; }
      const bs = m.isInstancedMesh ? m.boundingSphere : m.geometry.boundingSphere; if (!bs) { m.visible = true; continue; }
      cs.copy(bs.center);
      m.visible = cs.distanceTo(c.position) - bs.radius < (m.material?.userData?.streetEnd || FADE[1]);
    }
    if (warmLeft > 0) for (const w of warmSet) w.m.visible = true;
  };
  let low = false;

  const api = { stats: () => ({ ...stats, low, warm: { frames: DRAW_WARM, left: warmLeft, drawn: warmDrawn.size, meshes: warmKeys } }), group };
  window.__v2near = api;
  return api;
}
