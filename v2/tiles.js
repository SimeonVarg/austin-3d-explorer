import {skyWindow} from './sky-window.js';
import {sanAntonio} from './san-antonio.js';
import {verge} from './verge.js';
import {onTheDrag} from './shop-windows.js';
import {nueces} from './terracotta.js';
import {rowling} from './court.js';
import {readingRoom} from './reading.js';
import {rooftops,openEdge} from './podium.js';
import {lunchroom} from './luncheon.js';
import {seton} from './seton.js';
import {riparian} from './creek-leaves.js';
import {hotel} from './hotel.js';
import {deckFinish} from './walkway.js';   // (the second word: opus/onetile.js)
import {creekCut, syncBed} from './creek-grade.js';
import { civicFinish } from './civic.js';
import {fitInteriors} from './interiors.js';
import { facadeFinish } from './finishes.js';
// Streams the Blender-model tiles listed in a manifest (the contract: v2/tiles/manifest.json, built on mac/v2-tiles).
//   - every tile draws its FULL model (lod0) at every distance: there is no swap to a lesser far copy (owner, 2026-10-18:
//     "get rid of the rule that converts buildings to bad lesser detailed ones when theyre at a distance"). The manifest's lod1
//     files and per-tile lod1_m are no longer read;
//   - the far copy (on with the fast mode, look.js FAST; ?far=0 turns it off): a tile far enough away draws its FAR COPY instead (FAR below, scripts/v2/far_coat.py): a tight shell of
//     what can be seen of each building from outside, with the full model's own colours laid on it as one picture. Every part
//     smaller than a texel (frames, rails, fins) is paint on the shell, so the GPU filters it like any texture (mip maps) and it
//     has nothing left to flicker with; and the tile costs about a tenth of the triangles. It takes over only where one texel is
//     already smaller than a screen pixel, and the full model comes back before that;
//   - the nearest tiles in view load first, then the nearest out of view; prominent skyline tiles get extra range;
//   - at most MAX_DECODES loads (fetch + meshopt decode + parse) run at once (RUSH_DECODES behind the loading screen);
//   - a load whose tile is no longer wanted is aborted, or thrown away the moment it finishes;
//   - a tile that arrives FADES in instead of popping (FADE): the plain extrusions it replaces first fade into the haze, then
//     the model takes their place and fades out of the haze (both opaque, no sorting, no dither: see setFade / the haze mix);
//   - tiles beyond their retention range are removed and their GPU memory freed; three.js frustum-culls every mesh.
// While a tile is on screen its buildings' map ids are hidden in the plain extrusions (onShow / onHide).
import { streetMirror } from './street-mirror.js';
import { towerGlass, towerWall, towerRange, towersData, towerAhead } from './opus/towers.js';
import { opened } from './opus/n1.js';
import { districtMirror } from './north-reflect.js';
import { rest as breathe, between, parts, LATE, waiting } from './opus/pace.js';
import { sheetsAhead } from './opus/sheets.js';
import { onePlan } from './opus/oneplan.js';
import { ONE_TILE, kindOf, PLAIN_ROOF, plainShade, whiteMaps } from './opus/onetile.js';
import { roomsOn } from './interiors.js';
import { stops } from './opus/street-stops.js';
import { displayOn } from './north-retail.js';
import { clayOn } from './clay.js';
import { districtIndex } from './north-grid.js';
import { housingDetails } from './north-homes.js';
import { wallsPrepare, WALLS, wallNone, paneNone, midNone } from './opus/walls.js';
import { fitGregory, fitWaterford, fitPresbyterian } from './north-gregory.js';
import { fitMoodyWalk } from './north-moody.js';
import { bindHorizon } from './north-horizon.js';
import { roofMap, roofFinish } from './north-roofs.js';
import { ROOFS, roofs, roofNone } from './opus/roofs.js';
import { retailGlass } from './north-retail.js';
import { surveyFinish, poolWater } from './north-finishes.js';
import { addShapes, cutting } from './opus/shapes.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { brickMipChain, BRICK_MIPS } from './brick-mips.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { LOOK, BRICK_MIPS_SLUGS, fastPart } from './look.js';
import { light, reachAll, everywhere } from './opus/light.js';
import { slim } from './opus/slim.js';
import { BAKE, blockFile, openBlock, finOf, finFile, finKeep, finDone, finFell } from './opus/bake.js';

const PQ = new URLSearchParams(typeof location !== 'undefined' ? location.search : '');
// Fronts, decks and pools drawn by hand over the OLD copy of a building (terracotta.js, court.js, podium.js, san-antonio.js): they stay away once that building has a new model (its number is cut out of the tile). ?oldfronts=1 = drawn again.
const remade = (def, ...names) => PQ.get('oldfronts') !== '1' && names.every((n) => def.shapeCut?.includes((def.buildings || []).indexOf(n)));
export const TILES = {
  MAX_DECODES: 2,
  // ...and this many while the loading screen is up (main.js sets rush): nothing is on screen that a slow frame could spoil.
  // Measured 2026-11-12 on the owner's Mac at his monitor's size (2560 x 1300, 1x): the opening flight starts 4.8 s after the
  // page opens instead of 7.5 s. ?rush=2: as before.
  RUSH_DECODES: PQ.has('rush') ? +PQ.get('rush') : BAKE.on ? 24 : 10,   // (opus/bake.js: the work is not on the page's thread, so more blocks at once)
  LOAD_DISTANCE_M: 2600,       // tiles nearer than this are wanted
  UNLOAD_DISTANCE_M: 3200,     // tiles beyond this are dropped (must be > LOAD_DISTANCE_M)
  TILE_TOP_M: 160,             // minimum bound when height is unavailable
  SKYLINE_RATIO: 0.085,        // extend only if height exceeds 8.5% of distance (about 12% of a 40-degree view)
  SKYLINE_MAX_M: 3700,         // upper bound on new requests even for the tallest towers
  UPDATE_EVERY_MS: 200,        // how often the load plan is made again (the fades run every frame)
  MAX_TRIES: 2,                // a tile that fails this many times is left out (the plain extrusions stay)
  FADE: {
    OUT_MS: 350,               // the plain extrusions a tile replaces fade into the haze over this
    IN_MS: 650,                // then the model fades out of the haze over this
  },
};

// A block that is no longer wanted is put aside, not thrown away (Claude Opus 5.6, 23 Dec; only with ?opus=1; ?park=0 = as before): on a flight back
// over the same streets it stands there again at once. To load and prepare it again costs about .1 s of work. The oldest goes when there are too many.
const PARK = PQ.get('opus') === '1' ? +(PQ.get('park') ?? 420) : 0, PARK_TRIS = 14e6;

const smooth = (k) => k * k * (3 - 2 * k);
// (23 Dec, only with ?opus=1) How much haze the swap passes through. All of it made a pale blue cut-out of every near building for half a second, right where the opening flight ends.
// A third is enough to soften the change from the plain block to the model. ?fadepeak=1 = as before.
const PEAK = PQ.get('opus') === '1' ? +(PQ.get('fadepeak') ?? .3) : 1; if (PEAK < 1) { TILES.FADE.OUT_MS = 160; TILES.FADE.IN_MS = 420; }
const SHOW_MOST = +(PQ.get('showmost') || 260), SHOW_END = +(PQ.get('showend') || 1.5);   // (the order of a slow start: sizes in pixels)
const LEVELS = ['far', 'lod0'];
const MORE_DECODES = +(PQ.get('latejobs') || 16), MORE_WAIT = 6, SMALL = 50;   // (28 Dec) after the loading screen: so many blocks at once, but no new one while so many steps wait for the page. SMALL: at rest a block under so many dots comes without a fade (each picture of a fade is the whole city again)

// The fade: every lit material of a tile mixes its final colour toward the haze colour (main.js fog_fragment's hazeC) by uFade.
// One uniform per tile, shared by the tile's materials; the program is shared by every tile (customProgramCacheKey).
// The baked ambient occlusion (vertex attribute _AO, scripts/v2/ao_bake.mjs; LOOK.AO): multiplies the indirect light only, as
// three.js's own aoMap does (diffuse sky + bounce, and the specular occlusion of what the surface mirrors). Tiles without the
// attribute draw as before.
const AO_STRENGTH = { value: LOOK.AO.STRENGTH };
const AO_FAR = { value: new THREE.Vector4(...LOOK.AO.FAR_PX_M) };
// the canvas's adaptive scale (main.js, in motion only): the AO steps are chosen by the FULL-resolution pixel, so they do not move when
// the canvas drops to fewer pixels in motion and comes back when it stops
const AO_SCALE = { value: 1 }, MOTION = { scale: 1 };
// s = the scale motion draws at (1 = standing still); shader = what the pixel-size rules below multiply their pixel by
export function setAOPixelScale(s, shader = s) { MOTION.scale = s; AO_SCALE.value = shader; }
const AO_SHOW = typeof location !== 'undefined' && new URLSearchParams(location.search).get('aoshow') === '1';   // diagnosis: draw the baked AO itself
function fadeable(material, uniform, ao) {
  if (!material || material.userData.v2Fade) return;
  material.userData.v2Fade = true;
  const prev = material.onBeforeCompile;
  material.onBeforeCompile = (sh, r) => {
    if (prev) prev(sh, r);
    sh.uniforms.uFade = uniform;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uFade;')
      .replace('#include <fog_fragment>', '#include <fog_fragment>\n#ifdef USE_FOG\n  gl_FragColor.rgb = mix(gl_FragColor.rgb, hazeC, uFade);\n#endif');
    if (ao) {
      sh.uniforms.uAOStrength = AO_STRENGTH;
      sh.uniforms.uAOFar = AO_FAR; sh.uniforms.uAOScale = AO_SCALE;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 _ao;\nvarying float vV2AO;\nvarying float vV2AOF;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvV2AO = _ao.x;\nvV2AOF = _ao.y;');
      if (AO_SHOW) sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\n  gl_FragColor = vec4(vec3(v2aoSeen), 1.0);');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vV2AO;\nvarying float vV2AOF;\nuniform float uAOStrength;\nuniform vec4 uAOFar;\nuniform float uAOScale;\nfloat v2aoSeen = 1.0;')
        .replace('#include <aomap_fragment>', `#include <aomap_fragment>
  {
    // near: the AO of each face; as a pixel grows (metres per pixel, uAOFar.xy) the far AO (the same box-filtered over a few metres),
    // and as it grows on (uAOFar.zw) none: far off, the city draws as it did before the AO
    float v2px = max(length(dFdx(vViewPosition)), length(dFdy(vViewPosition))) * uAOScale;
    float v2raw = mix(mix(vV2AO, vV2AOF, smoothstep(uAOFar.x, uAOFar.y, v2px)), 1.0, smoothstep(uAOFar.z, uAOFar.w, v2px));
    v2aoSeen = v2raw;
    float v2ao = clamp(mix(1.0, v2raw, uAOStrength), 0.0, 1.0);
    reflectedLight.indirectDiffuse *= v2ao;
    #if defined( USE_ENVMAP ) && defined( STANDARD )
      float v2dotNV = saturate( dot( geometryNormal, geometryViewDir ) );
      reflectedLight.indirectSpecular *= computeSpecularOcclusion( v2dotNV, v2ao, material.roughness );
    #endif
  }`);
    }
  };
  const key = material.customProgramCacheKey ? material.customProgramCacheKey.bind(material) : () => '';
  material.customProgramCacheKey = () => key() + '|v2-fade' + (ao ? '|v2-ao' : '');
  material.needsUpdate = true;
}
// Coverage fade (rule 15) for fine parts a build marks in scripts/v2/photo_materials.json ("fade": eave brackets, a trim line): as the
// pixel grows past the part's size (metres per pixel, as the AO above measures it), the part's colour goes over to the colour of the
// surface behind it, so a repeat finer than a pixel has nothing left to flicker with. Band-limited by the part's own size, not a blur.
// The tile build marks the material with extras v2_fade_to (rgb, linear) and v2_fade_m (the part's size, metres).
// Photo textures (scripts/v2/photo_materials.json): their sampling is set per building by the spec's "filter" (the tile build copies it into
// the material extras v2_photo_aniso / v2_photo_bias; absent = plain trilinear, as before). Why: on PMA at 250 m the brick and precast
// textures are far below a texel per pixel, and plain trilinear mip filtering averaged them more than the supersampled truth does, so the
// wall measured softer than the truth (v2-shimmer "soft" +0.02, PR #562). Anisotropy narrows the footprint on slanted walls; a small
// negative mip bias (-0.15) takes the mip level back to about a texel per pixel. Measured: soft <= 0 again, shimmer not above main's.
// ?photoaniso=N / ?photobias=B override both for every photo material (an A/B in one page load).
// The far copy. Why it exists: measured 2026-11-11 in the opening flight on the owner's Mac, a frame drew 6 M triangles, most of them
// smaller than a pixel, at 70 to 100 ms, so the canvas fell to a quarter of its pixels for the whole flight (the shimmer he sees).
export const FAR = {
  ON: fastPart('far') && !PQ.has('moment'),   // part of the fast mode (look.js FAST: on for a desktop; ?far=0 or ?fast=0 turns it off); a far copy has no lit windows, so night moments keep the full models
  MODEL: 3,                   // how a far copy holds its colours (bright part + dark share, below); a file of another model is not drawn
  INDEX: 'tiles/coats.json',  // { tile id: { file, texel_m, triangles } }, written by scripts/v2/far_coat.py
  PX: PQ.has('farpx') ? +PQ.get('farpx') : 1.5,   // the far copy draws where a pixel of the canvas, as it is now, is this many of its texels or more...
  BACK: 0.85,                 // ...and the full model draws again when the pixel is under this x that size (no flipping at the line)
  ANISOTROPY: PQ.has('faraniso') ? +PQ.get('faraniso') : 8,   // slanted walls stay sharp
  WALL_ROUGHNESS: PQ.has('farrough') ? +PQ.get('farrough') : 0.9,   // the rough part's roughness (the builds' walls and roofs are 0.85 to 1)
  MIP_BIAS: PQ.has('farbias') ? +PQ.get('farbias') : 0,
  FORCE: PQ.get('farforce') || '',   // 'far' / 'full': every tile draws that copy (a test at one camera)
  SCALE: 0,                   // (a test) not 0: draw as if the canvas's adaptive scale were this
  // In motion the line is set by ONE scale, not by the scale the canvas has at that moment: the two fed each other (a higher scale drew
  // more full models, which made frames slower, which lowered the scale again: measured 2026-11-11, 22 canvas resizes in one flight).
  MOTION_SCALE: 0.5,
};
// The far copy's material (model 3). Its one picture holds, per texel, the two things a far pixel is made of: rgb = the colour of the
// texel's BRIGHT part (wall, roof), and 1 - alpha = the share of the texel that is DARK (panes, dark panels). Both are plain averages,
// so the mip maps filter them exactly. The dark part's own colour and mirror are one value a face (vertex attributes _gloss: mirror
// strength rgb + mirror roughness; _gloss2: smooth share + the square root of the dark colour), from scripts/v2/far_coat.py.
function farMaterial(material) {
  if (!material || material.userData.v2Far) return;
  material.userData.v2Far = true;
  if (material.map) { material.map.anisotropy = FAR.ANISOTROPY; material.map.needsUpdate = true; }
  const prev = material.onBeforeCompile;
  material.onBeforeCompile = (sh, r) => {
    if (prev) prev(sh, r);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 _gloss;\nattribute vec4 _gloss2;\nvarying vec4 vFarGloss;\nvarying vec4 vFarDark;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFarGloss = _gloss;\nvFarDark = _gloss2;');
    if (FAR.MIP_BIAS) sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', THREE.ShaderChunk.map_fragment.replace('texture2D( map, vMapUv, v2LodBias )', 'texture2D( map, vMapUv, v2LodBias + ' + FAR.MIP_BIAS.toFixed(3) + ' )'));
    // A texel of the far copy holds two things at once: its BRIGHT part (wall, roof: the picture's colour) and its DARK part (panes,
    // dark panels: 1 - alpha is its share; its colour and its mirror are one value a face, _gloss / _gloss2). They go to the screen
    // APART and are mixed there. Why: the screen clips bright light (LOOK.TONE_MAPPING), and a white wall in the sun is over the clip. Lit
    // as one mixed colour, a texel that is half dark pane was still over the clip and drew white: the window rows washed out of every
    // pale tower (measured 2026-11-11 against the full models drawn with 9 samples a pixel). The full model's own pixels clip the wall
    // and the pane each by itself; so does this.
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vFarGloss;\nvarying vec4 vFarDark;')
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
  float v2d = 0.0; vec3 v2bright = vec3(0.0), v2mirror = vec3(0.0);
  #ifdef USE_MAP
    v2d = 1.0 - sampledDiffuseColor.a;                         // the dark share of this texel
    v2bright = diffuseColor.rgb;                               // the colour of its bright part
    material.diffuseContribution = vec3(1.0);                  // the light is gathered for a white surface; each part takes its own colour below
    material.metalness = 0.0;
    material.specularColor = vec3(0.04); material.specularColorBlended = material.specularColor; material.specularF90 = 1.0;
    material.roughness = min(${FAR.WALL_ROUGHNESS.toFixed(3)} + geometryRoughness, 1.0);   // the bright part's soft sheen of the sky
  #endif`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
  #if defined( USE_ENVMAP ) && defined( USE_MAP )
  if (v2d > 0.002 && vFarDark.x > 0.004) {                     // (most texels are plain wall or roof: no second look at the sky for them)
    float v2nv = saturate(dot(geometryNormal, geometryViewDir));
    vec3 v2F = vFarGloss.rgb + max(vec3(vFarDark.x) - vFarGloss.rgb, 0.0) * pow(1.0 - v2nv, 5.0);   // the dark part's mirror: its strength straight on, its smooth share at a low angle
    v2mirror = v2F * getIBLRadiance(geometryViewDir, geometryNormal, max(vFarGloss.a, 0.0525));
  }
  #endif`)
      .replace('#include <tonemapping_fragment>', `
  #ifdef USE_MAP
  { vec3 v2E = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;
    vec3 v2w = v2E * v2bright + reflectedLight.directSpecular + reflectedLight.indirectSpecular;
    vec3 v2p = v2E * vFarDark.yzw * vFarDark.yzw + v2mirror;   // (the dark colour is stored as its square root: fine steps near black)
    #if defined( TONE_MAPPING )
      if (toneMappingExposure < 0.) gl_FragColor.rgb = mix(v2w, v2p, v2d); else gl_FragColor.rgb = mix(clamp(toneMapping(v2w), 0.0, 1.0), clamp(toneMapping(v2p), 0.0, 1.0), v2d);
    #else
      gl_FragColor.rgb = mix(v2w, v2p, v2d);
    #endif
  }
  #else
  #include <tonemapping_fragment>
  #endif`);
  };
  const key = material.customProgramCacheKey ? material.customProgramCacheKey.bind(material) : () => '';
  material.customProgramCacheKey = () => key() + '|v2-far3' + FAR.MIP_BIAS;
  material.needsUpdate = true;
}
const PHOTO_ANISO_Q = PQ.has('photoaniso') ? +PQ.get('photoaniso') : null, PHOTO_BIAS_Q = PQ.has('photobias') ? +PQ.get('photobias') : null;
function photoTextures(material, all) {
  const u = material && material.userData;
  if (!u || !(u.photo_material || all) || u.v2Photo) return;
  u.v2Photo = true;
  const aniso = PHOTO_ANISO_Q ?? (+u.v2_photo_aniso || 1), bias = PHOTO_BIAS_Q ?? (+u.v2_photo_bias || 0);
  for (const t of [material.map, material.normalMap]) if (t && aniso > 1) { t.anisotropy = aniso; t.needsUpdate = true; }
  if (ONE_TILE) { const prev = material.onBeforeCompile, key = material.customProgramCacheKey ? material.customProgramCacheKey.bind(material) : () => ''; material.onBeforeCompile = (sh, r) => { if (prev) prev(sh, r); sh.uniforms.v2Bias = { value: material.map ? bias : 0 }; sh.fragmentShader = 'uniform float v2Bias;\n' + sh.fragmentShader.replace('#include <map_fragment>', THREE.ShaderChunk.map_fragment.replace('texture2D( map, vMapUv, v2LodBias )', 'texture2D( map, vMapUv, v2LodBias + v2Bias )')); }; material.customProgramCacheKey = () => key() + '|v2-pbias'; material.needsUpdate = true; return; }   // (a number in place of a text for each bias)
  if (!bias || !material.map) return;
  const prev = material.onBeforeCompile;
  material.onBeforeCompile = (sh, r) => {
    if (prev) prev(sh, r);
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>',
      THREE.ShaderChunk.map_fragment.replace('texture2D( map, vMapUv, v2LodBias )', 'texture2D( map, vMapUv, v2LodBias + ' + bias.toFixed(3) + ' )'));
  };
  const key = material.customProgramCacheKey ? material.customProgramCacheKey.bind(material) : () => '';
  material.customProgramCacheKey = () => key() + '|v2-pbias' + bias;
  material.needsUpdate = true;
}
// Brick mip chain (v2/brick-mips.js, rule 15): every photo brick texture (a photo material whose name says brick) gets its own
// mip levels in which the staggered head joints are removed before they are small enough to fold into a diagonal cross-hatch,
// then the courses, then one even tone. Made here from the texture the tile already carries: no extra download, no tile rebuild.
// The albedo's measured course is used for its normal map too. Opt-in per building: BRICK_MIPS_SLUGS in look.js.
const BRICK_MIPS_Q = PQ.has('brickmips') ? PQ.get('brickmips') !== '0' : null;   // null: the opt-in list decides (look.js)
// ?brickjoint=FULL,NONE / ?brickcourse=FULL,NONE override the thresholds of v2/brick-mips.js (texels at a level) for an A/B
const BRICK_P = { ...BRICK_MIPS };
for (const [q, a, b] of [['brickjoint', 'JOINT_FULL', 'JOINT_NONE'], ['brickcourse', 'COURSE_FULL', 'COURSE_NONE']]) if (PQ.has(q)) [BRICK_P[a], BRICK_P[b]] = PQ.get(q).split(',').map(Number);
const brickSeen = new WeakSet();
function brickMips(material, optedIn) {
  if (!(BRICK_MIPS_Q ?? optedIn) || !material || !material.userData || !material.userData.photo_material || !/brick/i.test(material.name || '')) return;
  let periods = null;
  for (const t of [material.map, material.normalMap]) {
    const img = t && t.image; if (!img || !img.width || brickSeen.has(t)) continue;
    brickSeen.add(t);
    try {
      const w = img.width, h = img.height, cv = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h });
      const cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(img, 0, 0);
      const chain = brickMipChain(cx.getImageData(0, 0, w, h).data, w, h, { linear: t !== material.map, periods, P: BRICK_P });
      if (!chain) continue;
      periods ||= chain.periods;
      t.mipmaps = chain.map((l) => new ImageData(l.data, l.width, l.height));
      t.generateMipmaps = false; t.needsUpdate = true;
    } catch (e) { console.warn('brick mips skipped', material.name, e); }
  }
}
const FADE_K = [0.25, 0.6];     // fade from size x K[0] to size x K[1] metres per pixel
function coverageFade(material, all) {   // all: the hook alone, it never fades (opus/onetile.js)
  const own = material && material.userData && material.userData.v2_fade_to, to = own || (all ? [0, 0, 0] : null);
  if (!to || material.userData.v2CoverageFade) return;
  material.userData.v2CoverageFade = true;
  const size = +material.userData.v2_fade_m || 0.3;
  const prev = material.onBeforeCompile;
  material.onBeforeCompile = (sh, r) => {
    if (prev) prev(sh, r);
    sh.uniforms.uV2FadeTo = { value: new THREE.Vector3(...to) }; sh.uniforms.uV2FadeM = { value: own ? new THREE.Vector2(size * FADE_K[0], size * FADE_K[1]) : new THREE.Vector2(1e8, 2e8) };
    sh.uniforms.uV2CScale = AO_SCALE;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uV2FadeTo;\nuniform vec2 uV2FadeM;\nuniform float uV2CScale;')
      .replace('#include <color_fragment>', `#include <color_fragment>
  {
    float v2cpx = max(length(dFdx(vViewPosition)), length(dFdy(vViewPosition))) * uV2CScale;
    diffuseColor.rgb = mix(diffuseColor.rgb, uV2FadeTo, smoothstep(uV2FadeM.x, uV2FadeM.y, v2cpx));
  }`);
  };
  const key = material.customProgramCacheKey ? material.customProgramCacheKey.bind(material) : () => '';
  material.customProgramCacheKey = () => key() + '|v2-cfade';
  material.needsUpdate = true;
}
// The models' shadow-map depth, pushed away from the sun by their slope (LOOK.SHADOW_SLOPE_BIAS): no self-shadow stripes on lit faces.
// (three.js flips the factor's sign itself under a reversed depth buffer.)
const shadowDepth = LOOK.SHADOW_SLOPE_BIAS > 0
  ? new THREE.MeshDepthMaterial({ polygonOffset: true, polygonOffsetFactor: LOOK.SHADOW_SLOPE_BIAS, polygonOffsetUnits: 0 }) : null;

const WARM_JOBS = +(new URLSearchParams(globalThis.location?.search || '').get('warmjobs') || 1);   // blocks at once while the card still builds its programs and the flight has enough blocks (fill)
export class TileStreamer {
  constructor({ scene, camera, manifestUrl, onShow, onHide, onChange, onFade, onAnimate, prepare, standing }) {
    this.scene = scene; this.camera = camera; this.url = manifestUrl;
    this.prepare = prepare || (() => {});
    this.standing = standing || (() => {});      // (obj, def): before a block stands that came with the workers' answers (?final=1): what else needs its corners
    this.onShow = onShow || (() => {}); this.onHide = onHide || (() => {}); this.onChange = onChange || (() => {});
    this.onFade = onFade || (() => {});          // (mapIds, k): the plain extrusions of these ids at k of the way into the haze
    this.onAnimate = onAnimate || (() => {});    // a fade moved: draw a frame
    this.group = new THREE.Group(); this.group.name = 'blender-tiles';
    scene.add(this.group);
    this.tiles = new Map();          // id -> state
    this.fading = new Set();         // states with a fade running
    this.active = 0;
    this.loader = new GLTFLoader();
    try { MeshoptDecoder.useWorkers && MeshoptDecoder.useWorkers(2); } catch (e) {}
    this.loader.setMeshoptDecoder(MeshoptDecoder);
    this.last = 0;
    this.stats = { loaded: 0, aborted: 0, discarded: 0, disposed: 0, failed: 0, bytes: 0 };
    this.frustum = new THREE.Frustum(); this.m = new THREE.Matrix4(); this.box = new THREE.Box3();
    this.instant = false;            // true: tiles appear at once (pictures, the verify scripts' settled views)
    this.quick = false;              // true: no fade, because one drawn picture takes longer than the fade (main.js cityMs): it only showed the block pale for one whole picture
    this.parkMost = null;            // how many blocks out of sight stay on the card, when it is not PARK (main.js setCard: a slow card)
    this.far = FAR;                  // (the verify scripts turn FORCE inside the page: one load, both copies)
    this.rush = false;               // main.js: the loading screen is up (TILES.RUSH_DECODES)
  }

  async load() {
    const r = await (globalThis.__soon || fetch)(this.url, { cache: 'no-cache' });
    if (!r.ok) throw new Error('manifest ' + r.status);
    this.manifest = await r.json();
    // Optional survey buildings share the main streamer's fade, collision, picking and disposal.
    if (PQ.get('north') === '1' && !PQ.has('manifest') && PQ.get('tiles') !== 'test') {
      try {
        const atlas = await (globalThis.__soon || fetch)(new URL('./north/coverage.json', import.meta.url), { cache: 'no-cache' });
        if (!atlas.ok) throw new Error('survey ' + atlas.status);
        const batch = await atlas.json();
        if (await stops()) batch.tiles = batch.tiles.filter((t) => !t.id.startsWith('stop_'));   // (the bus stops are shared shapes now, opus/street-stops.js)
        if(PQ.get('seton')==='1')batch.tiles.push({"id":"seton_podium","lod0":"north/seton_podium.glb","bounds":[-479,-279,-439,-215],"buildings":[],"bytes":[1124016,0],"tris":[60148,0],"localRange":157,"landscape":true});
        if (PQ.get('library') === '1') {
          const library = {"tile":{"id":"library_creek","lod0":"north/library_creek.glb","bounds":[-1252,2177,-1125,2287],"buildings":["austin-central-library"],"civic":true,"bytes":[1312416,0],"tris":[65747,0],"localRange":940},"slug":"austin-central-library","building":{"tile":"library_creek","map_ids":["w516271467"],"name":"Austin Central Library","model":"survey","x":-1193.39,"z":2231.46,"top":33.26}};
          if (!batch.buildings[library.slug]) {
            batch.tiles.push(library.tile);
            if(PQ.get("bank")!=="0") batch.tiles.push({"id":"library_bank","lod0":"north/library_bank.glb","bounds":[-1210,2188,-1066,2310],"buildings":[],"civic":true,"bytes":[489720,0],"tris":[24741,0],"localRange":385,"landscape":true});
            batch.buildings[library.slug]=library.building;
            if(PQ.get('bank')!=='0' && PQ.get('meadow')!=='0') batch.tiles.push({"id":"library_planting","lod0":"north/library_planting.glb","bounds":[-1210,2188,-1066,2310],"buildings":[],"civic":true,"bytes":[2587984,0],"tris":[122044,0],"localRange":116,"landscape":true});
          }
        }
        this.manifest.tiles.push(...batch.tiles.filter(t => !t.horizon || PQ.get('horizon') !== '0'));
        Object.assign(this.manifest.buildings, batch.buildings);
      } catch (error) { console.warn('[north]', error); }
    }
    if (PQ.get('lite') === '1') await (this.lite = await import('./opus/lite.js')).liteList(this.manifest);   // (the phone's city, 30 Dec: none of the old models, my buildings as light copies)
    await towersData();   // opus/towers.js: storeys and bays of the glass walls (nothing without ?opus=1)
    // tile paths in the manifest are relative to the APP (v2/), as in the contract: "lod0": "tiles/t_i_j.glb"
    this.base = new URL('./', import.meta.url).href;
    await addShapes(this.manifest, this.base, (ids) => this.onShow(ids));
    for (const t of this.manifest.tiles || []) {
      if (!t.lod0) continue;                                   // a tile with no full model is not drawn (the extrusions stay)
      const mapIds = [];
      if (!t.attachment && !t.landscape) for (const slug of t.buildings || []) { const b = this.manifest.buildings?.[slug]; if (b?.map_ids) mapIds.push(...b.map_ids.map(String)); }
      const top = Math.max(TILES.TILE_TOP_M, ...(t.buildings || []).map(slug => Number(this.manifest.buildings?.[slug]?.top) || 0));
      if (t.localRange) t.localRange = towerRange(t, Math.max(0, ...(t.buildings || []).map(slug => Number(this.manifest.buildings?.[slug]?.top) || 0)));   // opus/towers.js: real towers on the skyline
      const extra = Math.max(0, Math.min(TILES.SKYLINE_MAX_M, top / TILES.SKYLINE_RATIO) - TILES.LOAD_DISTANCE_M);
      this.tiles.set(t.id, { def: t, top, extra, mapIds, want: null, have: null, obj: null, full: null, far: null, jobs: { lod0: null, far: null }, fade: null, fadeU: { value: 0 }, coat: null, line: Infinity, d: 0 });
    }
    if (FAR.ON) {
      try {
        const c = await (globalThis.__soon || fetch)(new URL(FAR.INDEX, this.base).href, { cache: 'no-cache' }).then((x) => (x.ok ? x.json() : null));
        // a far copy is drawn only for the tile it was made from (the manifest's byte count of the full model): a tile rebuilt since
        // then draws its full model until scripts/v2/far_coat_all.py has run again
        // ...and only when it is not switched OFF in the index ("off": a far copy that does not look like its full model; the scan
        // of 2026-11-12 compared every one with its full model from both sides: 25 of 87 failed, with black shards on a roof, a green
        // field gone pale, a dark tower gone light. Its numbers are kept beside it as "scan": err, bright, over30).
        for (const [id, v] of Object.entries(c || {})) { const s = this.tiles.get(id); if (s && v && v.file && !v.off && v.model === FAR.MODEL && (!v.tile_bytes || !s.def.bytes || v.tile_bytes === s.def.bytes[0])) s.coat = v; else if (s && v) this.stats.staleCoats = (this.stats.staleCoats || 0) + 1; }
      } catch (e) { console.info('[v2 tiles] no far copies:', e.message); }
    }
    reachAll(this.manifest, this.camera);                      // (opus/light.js)
    if (PQ.get('north') === '1' && PQ.get('grid') !== '0')
      this.districts = everywhere(districtIndex, this.tiles);
    return this.manifest;
  }

  candidates() { return this.wayPool || this.districts?.current || this.tiles.values(); }

  // (23 Dec) The opening flight ends 3 km from where it starts. Its last view was asked for only when the camera came near, so it stood full of plain
  // boxes. setWay gives the flight's views: every building block that will be seen larger than `least` pixels is loaded behind the loading screen, the
  // first seen first and the largest first, and stays until the flight is over (wayOn, main.js). views: [{ ms, eye, seen: Frustum }]; px = pixels per
  // metre at one metre.
  setWay(views, px, least) {
    const way = [], box = new THREE.Box3();
    for (const s of this.tiles.values()) {
      const t = s.def; if (t.landscape || t.horizon) continue;
      const [x0, z0, x1, z1] = t.bounds, high = Math.max(0, ...(t.buildings || []).map((k) => Number(this.manifest.buildings?.[k]?.top) || 0));
      if (!s.mapIds.length && high < 6) continue;   // (a court or a wall without a plain box: comes by distance, as before)
      const size = Math.max(high, Math.min(x1 - x0, z1 - z0, (t.buildings || []).length > 1 ? 18 : 30)), reach = t.localRange || s.extra + TILES.LOAD_DISTANCE_M;
      box.min.set(x0, 0, z0); box.max.set(x1, Math.max(high, 10), z1); let most = 0, first = -1, last = -1, show = 0;
      for (const v of views) {
        const flat = Math.hypot(Math.max(x0 - v.eye.x, 0, v.eye.x - x1), Math.max(z0 - v.eye.z, 0, v.eye.z - z1)); if (flat > reach) continue;
        const big = size * px / Math.max(20, Math.hypot(flat, Math.max(0, v.eye.y - high))); if (big < least || !v.seen.intersectsBox(box)) continue;
        if (first < 0) first = v.ms; last = v.ms; most = Math.max(most, big); show = Math.max(show, Math.min(SHOW_MOST, Math.hypot(x1 - x0, z1 - z0, 1.6 * high) * px / Math.max(20, Math.hypot(flat, Math.max(0, v.eye.y - high))) * (v === views[views.length - 1] ? SHOW_END : 1)));
      }
      if (first >= 0) { s.way = { first, last, px: most, show }; way.push(s); }
    }
    // Once the visible flight has its buildings, spend spare worker time
    // on the destination. Never hold the loading screen for this second set.
    if (BAKE.on && views.length && way.length) {
      const eye = views[views.length - 1].eye;
      for (const s of this.tiles.values()) {
        if (s.way) continue;
        const [x0,z0,x1,z1] = s.def.bounds;
        const d = Math.hypot(Math.max(x0-eye.x,0,eye.x-x1),Math.max(0,eye.y-s.top),Math.max(z0-eye.z,0,eye.z-z1));
        if (d > (s.def.localRange || TILES.LOAD_DISTANCE_M)) continue;
        box.min.set(x0, 0, z0); box.max.set(x1, s.top, z1);
        const visible = views[views.length - 1].seen.intersectsBox(box);
        s.way = { first: Infinity, last: Infinity, px: LATE ? (visible ? 1e6 : 0) + this.looks(s, d) : (visible ? 10000 : 0) - d, arrival: true };   // (LATE: the largest on the screen first)
        way.push(s);
      }
    }
    way.sort((a, b) => a.way.first === b.way.first ? b.way.px - a.way.px : a.way.first - b.way.first); way.forEach((s, i) => { s.way.no = i; });
    // (1 Jan) The order for a slow start (slowWay, main.js): what the flight sees in its first four seconds stays first, then the blocks by the largest size they ever have on the screen, the last view counts
    // more because the visitor stays there. Before, the stadium and the UT Tower stood there as plain boxes for half a minute while small far houses came first. ?bigfirst=0: as before
    [...way].sort((a, b) => { const p = a.way.first < 4000, q = b.way.first < 4000; return p !== q ? (p ? -1 : 1) : (p ? 0 : (b.way.show || 0) - (a.way.show || 0)) || a.way.no - b.way.no; }).forEach((s, i) => { s.way.slow = i; });
    this.way = way.length ? new Set(way) : null; this.wayOn = !!way.length; this.last = 0;
  }
  looks(s, d) { const [x0, z0, x1, z1] = s.def.bounds; return Math.max(s.top, Math.min(x1 - x0, z1 - z0, (s.def.buildings || []).length > 1 ? 18 : 30)) / Math.max(20, d) * 1000; }   // (28 Dec) how large a block looks from d metres
  // the blocks of the flight that do not stand yet, in the order they are needed
  // (a block that the flight has passed before it came: it is behind the camera. It comes after every block that is still to be seen)
  wayPast(s, t) { return !!this.wayFrom && !s.inView && s.way.last + 300 < t; }
  wayLeft() { const t = performance.now() - this.wayFrom; return this.way ? [...this.way].filter((s) => !s.way.arrival && !(s.full || s.far) && ((s.failed || {}).lod0 || 0) < TILES.MAX_TRIES && !this.wayPast(s, t)) : []; }

  // Which copies of which tiles should be in memory now, from the camera position.
  //   want = 'lod0': the full model (and its far copy too, when it has one: in motion the far copy draws wherever its texel is
  //                  already smaller than the canvas's coarser pixel); 'far': the far copy only; null: nothing.
  plan() {
    const cam = this.camera.position;
    // metres per FULL-resolution screen pixel, per metre of distance
    const mpp = FAR.ON ? 2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2) / (innerHeight * Math.min(devicePixelRatio || 1, 2)) : 0;
    this.camera.updateMatrixWorld();
    this.m.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.m);
    const order = [];
    let pool = this.districts?.at(cam) || this.tiles.values(); this.wayPool = null;
    if (this.way) {
      pool = new Set([...pool, ...this.way]);
      // Release speculative work immediately on arrival or early cancellation.
      // Let the normal distance check below keep only nearby blocks.
      if (!this.wayOn) for (const s of this.way) {
        if (!s.way.arrival) continue;
        this.way.delete(s);
        s.way = null;
      }
      if (!this.wayOn) { let n = 0; for (const s of this.way) { if (++n > 8) break; this.way.delete(s); s.way = null; } if (!this.way.size) this.way = null; }   // (the flight is over: a few at a time go back to the plan by distance)
      if (this.way) this.wayPool = new Set([...(this.districts?.current || this.tiles.values()), ...this.way]);
    }
    for (const s of pool) {
      const [x0, z0, x1, z1] = s.def.bounds;
      const dx = Math.max(x0 - cam.x, 0, cam.x - x1), dz = Math.max(z0 - cam.z, 0, cam.z - z1);
      const d = Math.hypot(dx, dz, Math.max(0, cam.y - s.top));
      const cur = s.full || s.far || s.want;
      this.box.min.set(x0, 0, z0); this.box.max.set(x1, s.top, z1);
      const inView = this.frustum.intersectsBox(this.box);
      // A tile already loaded keeps the same hysteresis on a pan, including just outside the frame.
      const extra = cur || inView ? s.extra : 0;
      const reach = s.def.localRange ? s.def.localRange + (cur ? 140 : 0)
        : extra + (cur ? TILES.UNLOAD_DISTANCE_M : TILES.LOAD_DISTANCE_M);
      let want = d <= reach || (s.way && (this.wayOn || cur)) ? 'lod0' : null;
      if (want && s.coat) {
        s.line = s.coat.texel_m * FAR.PX / mpp;                // standing still (full resolution), the far copy draws beyond this
        // the full model is in memory out to the line (and stays until a little past it, so it is not loaded and dropped at the line)
        if (FAR.FORCE ? FAR.FORCE === 'far' : d > s.line * (s.full || s.jobs.lod0 ? 1 / FAR.BACK : 1)) want = 'far';
      }
      s.want = want; s.d = d; s.inView = inView;
      this.note(s);
      order.push(s);
    }
    return order;
  }
  // have = what main.js's loading screen reads: the copy this tile wants is in ('lod0' / 'far'), or null while it is not
  note(s) {
    s.have = s.want === 'lod0' ? (s.full ? 'lod0' : null) : s.want === 'far' ? (s.far ? 'far' : s.full ? 'lod0' : null) : (s.full ? 'lod0' : s.far ? 'far' : null);
    s.obj = s.full || s.far || null;                           // (main.js: the object its covers and the camera's collision are made from)
  }
  wanted(s, level) { return level === 'far' ? !!(s.want && s.coat) : s.want === 'lod0'; }

  // Which copy of each tile DRAWS, every frame (no loading: both are in memory). The far copy draws when the full model is not
  // there, or when one texel of it is smaller than a pixel of the canvas AS IT IS NOW (FAR.PX): the canvas has fewer pixels in
  // motion (main.js adaptive resolution, AO_SCALE), so in motion the far copy reaches nearer; standing still the full model is back.
  show() {
    let changed = false;
    for (const s of this.candidates()) {
      if (s.woken && s.fade && s.fade.phase === 'out') continue;   // (put aside before: it comes back when the plain houses have faded)
      if (s.def.horizon && s.full?.syncOutlines?.()) changed = true;
      if (s.def.attachment) {
        const owner = this.tiles.get(s.def.attachment)?.full;
        const visible = !!(owner?.parent && owner.visible);
        if (s.full && s.full.visible !== visible) { s.full.visible = visible; changed = true; }
        continue;
      }
      if (!s.far) { if (s.full && !s.full.visible) { s.full.visible = true; changed = true; } continue; }
      const far = !s.full || (FAR.FORCE ? FAR.FORCE === 'far' : s.d > s.line * (FAR.SCALE || (MOTION.scale < 0.999 ? FAR.MOTION_SCALE : 1)) * (s.far.visible && s.full.visible === false ? FAR.BACK : 1));
      if (s.far.visible !== far) { s.far.visible = far; changed = true; }
      if (s.full && s.full.visible === far) { s.full.visible = !far; changed = true; }
    }
    syncBed(this.tiles);
    if (changed) this.onChange(this);
  }

  update(now = performance.now()) {
    if (this.fading.size) this.stepFades(now);
    if ((FAR.ON || PQ.get("north") === "1") && this.manifest) this.show();
    if (!this.manifest || now - this.last < TILES.UPDATE_EVERY_MS) return;
    this.last = now;
    if (this.parkMost !== null && this.parked && this.parked.size > this.parkMost) this.unpark(6);
    const all = this.plan();
    this.plannedFor = this.camera.matrixWorld.elements.join(',');
    for (const s of all) {
      // cancel loads that are no longer wanted, drop copies that are no longer wanted
      for (const level of LEVELS) if (s.jobs[level] && !this.wanted(s, level)) { const j = s.jobs[level]; j.ctrl.abort(); j.stale = true; s.jobs[level] = null; if (!j.free) this.active--; this.stats.aborted++; }
      if (!s.want) { if (s.full || s.far) this.drop(s); continue; }
      if (s.full && s.far && !this.wanted(s, 'lod0')) this.dropFull(s);     // past the line: the far copy alone
    }
    // queue: in view first, a tile with nothing on screen before one that only adds a copy, then nearest; the far copy (small) before the full model
    const queue = [];
    for (const s of all) for (const level of LEVELS) if (this.wanted(s, level) && !(level === 'far' ? s.far : s.full) && !s.jobs[level] && ((s.failed || {})[level] || 0) < TILES.MAX_TRIES) queue.push({ s, level });
    const flightTime = performance.now() - this.wayFrom;
    const turn = (q) => this.wayOn && q.s.way && !(q.s.full || q.s.far) && !this.wayPast(q.s, flightTime) ? (this.slowWay ? q.s.way.slow : q.s.way.no) : Infinity;
    if (LATE) for (const q of queue) { q.big = this.looks(q.s, q.s.d); q.turn = turn(q); }   // (asked once for each, not in every comparison)
    const turnOf = LATE ? (q) => q.turn : turn;
    queue.sort((a, b) => (this.wayOn && turnOf(a) !== turnOf(b) ? turnOf(a) - turnOf(b) : 0) || (b.s.inView - a.s.inView) || (!!(a.s.full || a.s.far) - !!(b.s.full || b.s.far)) || ((a.level === 'far' ? 0 : 1) - (b.level === 'far' ? 0 : 1)) || (LATE ? b.big - a.big : a.s.d - b.s.d));
    this.wakes = 0;
    this.queue = queue; this.fill();
  }
  // (the next block starts as soon as one is ready, not at the next plan: with 200 ms between two plans a third of the places stood empty)
  fill() {
    const queue = this.queue; let most = this.rush ? TILES.RUSH_DECODES : TILES.MAX_DECODES;
    // Keep making progress on the destination when the first leg is covered.
    // Leave most of the processor available to the shader compiler.
    if (BAKE.on && this.rush && globalThis.__warm?.on && this.wayOn && this.enough()) most = WARM_JOBS;   // (a first visit: enough blocks of the flight stand, the card still builds its programs: the processor is for those. The other blocks go on as soon as the programs are ready)
    if (BAKE.on) {
      BAKE.seen = !this.rush;
      // Use the normal worker limit along the flight and at its destination.
      // Keep spare capacity for rendering when only unrelated tiles remain.
      if (BAKE.seen && this.wayOn && queue?.length && !queue[0].s.way) most = 2;
      else if (LATE && BAKE.seen && !PQ.has('decodes')) most = Math.max(most, Math.min(MORE_DECODES, this.active + MORE_WAIT - waiting()));   // (28 Dec) more blocks at once as long as the workers are the slow part, not the page
    }
    while (queue && this.active < most && queue.length) { const { s, level } = queue.shift(); if (this.wanted(s, level) && !(level === 'far' ? s.far : s.full) && !s.jobs[level] && ((s.failed || {})[level] || 0) < TILES.MAX_TRIES) this.start(s, level); }
  }

  enough() {   // (28 Dec) asked again at every block that is ready, each time over all blocks of the flight: now four times a second at most
    const now = performance.now(); if (LATE && now - this.enoughAt < 250) return this.enoughWas;
    this.enoughAt = now; return this.enoughWas = this.wayEnough ? this.wayEnough() : !this.wayLeft().length;
  }

  start(s, level) {
    if (s.parked) {
      if (this.wakes++ >= 8) return;                           // (the next plan takes more)
      const P = s.parked; s.parked = null; this.parked.delete(s); this.parkedTris -= P.tris; s.full = P.full; s.far = P.far; s.woken = true;
      this.note(s); this.stats.woken = (this.stats.woken || 0) + 1; this.appear(s, performance.now()); return;
    }
    const ctrl = new AbortController();
    const job = { ctrl, stale: false, level };
    s.jobs[level] = job; this.active++;
    const step = async () => { const w = breathe(); if (w) await w; return job.stale; };   // (opus/pace.js: a picture may come between two steps)
    const url = new URL(level === 'far' ? s.coat.file : s.def.lod0, this.base).href, mark = [['', performance.now()]], at = (n) => mark.push([n, performance.now()]);   // (stats.stages: where the time of a block goes)
    const fin = finOf(s, level); let half = null, again = false;   // (?final=1, opus/bake.js: the file with the workers' answers, in place of the model)
    (async () => {
      try {
        const own = fin ? await finFile(fin, ctrl.signal) : BAKE.on ? await blockFile(url, !!s.def.shape, ctrl.signal) : null, r = own || await fetch(url, { signal: ctrl.signal });   // (opus/bake.js: read and unpacked in a worker)
        if (!own && !r.ok) throw new Error(url + ' ' + r.status);
        let buf = own ? null : await r.arrayBuffer(); if (!own && s.def.shape && new Uint8Array(buf, 0, 1)[0] === 31) buf = opened(await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());   // (opus/shapes/*.glb.gz)
        if (job.stale) return; at('file');
        const roof = s.def.membrane && PQ.get('membrane')!=='0' && PQ.get('finish')!=='0'
          ? roofMap(s.def, ctrl.signal) : null;
        const gltf = own ? await openBlock(this.loader, own, url.replace(/[^/]*$/, '')) : await this.loader.parseAsync(buf, url.replace(/[^/]*$/, ''));
        const mapping = roof ? await roof : null;
        this.stats.bytes += own ? own.bytes : buf.byteLength;
        if (job.stale) { disposeObject(gltf.scene); this.stats.discarded++; return; }
        const obj = gltf.scene; at('parse');
        if (fin) finKeep(half = obj, own);
        if (await step()) { disposeObject(obj); this.stats.discarded++; return; }
        if (LATE && s.def.shape) { await sheetsAhead(obj, s.def, THREE); if (job.stale) { disposeObject(obj); this.stats.discarded++; return; } }   // (flat roofs and pools, in a worker)
        for (const _ of cutting(obj, s.def, THREE)) if (await step()) { disposeObject(obj); this.stats.discarded++; return; }
        const dining=PQ.get('patio')==='1'&&s.def.id==='vHy_-1_-3'?await lunchroom(THREE):null;
        if(job.stale){if(dining)disposeObject(dining);disposeObject(obj);this.stats.discarded++;return;}
        // Triangular patio north of Dirty Martin's. The original front
        // and the back-of-block mesh retain their surveyed geometry.
        if(PQ.get('patio')==='1'){
          if(dining){
            obj.traverse(o=>{if(o.isMesh)o.visible=false});
          }else if(s.def.id==='bg_-1_-1'){
            obj.traverse(o=>{
              if(!o.isMesh)return;
              const g=o.geometry,id=g.attributes._building,ix=g.index;
              if(!ix||!id)return;
              const kept=[];
              for(let j=0;j<ix.count;j+=3){
                const a=ix.getX(j),b=ix.getX(j+1),c=ix.getX(j+2);
                if(id.getX(a)!==14||id.getX(b)!==14||id.getX(c)!==14)kept.push(a,b,c);
              }
              if(kept.length!==ix.count)g.setIndex(kept);
            });
          }
        }
        const leafMap=s.def.id==='library_planting'?await riparian(THREE):null;
        if(job.stale){ leafMap?.dispose(); disposeObject(obj); this.stats.discarded++; return; }
        if (PQ.get('north') === '1' && s.def.id === 't_3_2') fitMoodyWalk(THREE, obj, s.def);
        if (PQ.get('north') === '1' && s.def.id === 't_1_0') fitGregory(THREE, obj, s.def);
        if (PQ.get('north') === '1' && s.def.id === 't_-4_-2') fitWaterford(THREE, obj, s.def);
        if (PQ.get('north') === '1' && s.def.id === 't_-2_0') fitPresbyterian(THREE, obj, s.def);
        obj.name = s.def.id + (level === 'far' ? ' far' : '');
        const fade = s.fadeU, brickOptIn = (s.def.buildings || []).some((b) => BRICK_MIPS_SLUGS.has(b));
        if (await step()) { disposeObject(obj); this.stats.discarded++; return; }
        const dressOne = (o) => {
          if (!o.isMesh) return;
          o.castShadow = true; o.receiveShadow = true; o.frustumCulled = true;
          if(o.material.name==='creek-spray'){
            if(!leafMap)o.visible=false;
            else{
              o.material.map=leafMap;
              o.material.alphaTest=.325;
              o.material.alphaToCoverage=true;
              o.material.metalness=0;
              o.material.needsUpdate=true;
            }
          }else if (shadowDepth) o.customDepthMaterial = shadowDepth;
          if (s.def.localRange && PQ.get('display') !== '0' && !s.def.landscape) retailGlass(THREE,o,s.def);
          const kind = kindOf(o, s.def, level); if (kind) o.userData.kind = kind; if (kind === 'pane' && PQ.get('display') !== '0') displayOn(o.material);   // opus/onetile.js: every piece of a kind has all parts of its kind
          if (o.geometry.attributes._finish && PQ.get('cladding') !== '0') {
            for (const m of Array.isArray(o.material) ? o.material : [o.material]) facadeFinish(m);
          }
          if (s.def.swim) {
            for (const m of Array.isArray(o.material) ? o.material : [o.material]) poolWater(m);
          }
          // Draw the sunken trail and the lower level after the city's flat aerial.
          if(s.def.civic)o.renderOrder=4;
          if(s.def.id==='seton_podium'){
            o.renderOrder=2;
            if(o.material.name==='ribbon'){
              const m=o.material,prev=m.onBeforeCompile,key=m.customProgramCacheKey.bind(m);
              m.emissive.setRGB(.67,.41,.17);
              m.onBeforeCompile=(sh,r)=>{
                prev.call(m,sh,r);
                sh.fragmentShader=sh.fragmentShader.replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n totalEmissiveRadiance*=v2NightRadiance;');
              };
              m.customProgramCacheKey=()=>key()+'|seton-light';
            }
          }
          if(s.def.id==='t_-5_8' && PQ.get('library')==='1' && PQ.get('bank')!=='0' && PQ.get('masonry')!=='0'){
            for(const m of Array.isArray(o.material)?o.material:[o.material]) if (kind !== 'window') { if (kind === 'hand') deckFinish(m, false); else deckFinish(m); }
          } else if (kind === 'hand') deckFinish(o.material, true);
          if (s.def.civic && PQ.get('masonry') !== '0') civicFinish(o.material);
          if (!s.def.civic && s.def.localRange && !s.def.landscape && !s.def.attachment && PQ.get('finish') !== '0') {
            for (const material of Array.isArray(o.material) ? o.material : [o.material]) {
              if (ONE_TILE && s.def.shape) surveyFinish(material, 1); else surveyFinish(material);
              if(mapping)roofFinish(material,s.def,mapping); else if (kind === 'wall') roofFinish(material, { membrane: [0, 0, 1, 1] }, PLAIN_ROOF);
            }
          } else if (ONE_TILE && s.def.shape && !s.def.civic && o.material.name === 'opaque' && PQ.get('finish') !== '0') surveyFinish(o.material, 0);
          if (PQ.get('north') === '1' && PQ.get('mirrorcity') === '2' && !s.def.landscape && !s.def.exact && level !== 'far') {
            for (const m of Array.isArray(o.material) ? o.material : [o.material]) streetMirror(m,s.def);
          }
          if (kind === 'window' && PQ.get('north') === '1' && PQ.get('mirrorcity') === '2') streetMirror(o.material, s.def, true);
          if (level !== 'far' && !towerGlass(o, s.def)) towerWall(o, s.def, this.manifest.buildings, kind);   // opus/towers.js
          if (PQ.get('north') === '1' && PQ.get('mirrorcity') === '1' && !s.def.landscape && !s.def.exact && level !== 'far') {
            for (const m of Array.isArray(o.material) ? o.material : [o.material]) districtMirror(m);
          }
          if (level!=='far' && !s.def.landscape && !s.def.exact && PQ.get('north')==='1') fitInteriors(o,s.def);
          if (kind === 'pane' || kind === 'window') roomsOn(o.material);
          if(level!=='far')hotel(o,s.def);
          if(level!=='far' && !(ONE_TILE && s.def.shapeCut?.length))seton(o,s.def);   // (that building has a new model now)
          if(+PQ.get('wallsky')>0 && !s.def.landscape && !s.def.exact && !s.def.horizon){
            for(const m of Array.isArray(o.material)?o.material:[o.material])skyWindow(THREE,m);
          }
          if (kind === 'window' && +PQ.get('wallsky') > 0) skyWindow(THREE, o.material, true);
          if (kind && LOOK.AO.ON) plainShade(o.geometry);
          const ao = LOOK.AO.ON && !!o.geometry.attributes._ao && o.geometry.attributes._ao.itemSize === 2;
          if (!ao && o.geometry.attributes._ao) o.geometry.deleteAttribute('_ao');
          for (const m of Array.isArray(o.material) ? o.material : [o.material]) { if (level === 'far') farMaterial(m); photoTextures(m, kind === 'photo'); brickMips(m, brickOptIn); coverageFade(m, kind === 'window' || kind === 'photo'); fadeable(m, fade, ao); if (kind === 'window' || kind === 'photo') whiteMaps(m, kind === 'window'); onePlan(m); }
        };
        if (level !== 'far') { await towerAhead(obj, s.def, this.manifest.buildings); if (job.stale) { disposeObject(obj); this.stats.discarded++; return; } }   // (the lists of windows and walls, in a worker)
        // (the same order as obj.traverse)
        const walkOver = async (o) => { const w = breathe(); if (w) await w; dressOne(o); for (let i = 0, c = o.children, l = c.length; i < l; i++) await walkOver(c[i]); };
        await walkOver(obj);
        if (await step()) { disposeObject(obj); this.stats.discarded++; return; }
        if (WALLS && s.def.horizon) await wallsPrepare(THREE, obj, s.def, this);   // (before bindHorizon puts the triangles in its own order)
        if (s.def.horizon) {
          obj.syncOutlines = bindHorizon(obj, s.def, this.tiles);
          obj.syncOutlines();
        }
        obj.userData.fade = fade;
        await this.prepare(obj, s.def, s); if (await step()) { disposeObject(obj); this.stats.discarded++; return; }   // (s: main.js adds to s.mapIds the plain extrusions this model stands over, covers.js)
        if (ONE_TILE) obj.traverse((o) => { if (o.isMesh && o.userData.kind === 'hand') clayOn(o.material, null); });
        if (PQ.get('north')==='1' && PQ.get('sash')!=='0') housingDetails(THREE,obj,ONE_TILE && level !== 'far' && !s.def.shape && s.def.localRange && !s.def.neighborhood && !s.def.homes ? { homes: {} } : s.def);
        if (WALLS && !s.def.horizon && !s.def.shape) { await wallsPrepare(THREE, obj, s.def, this); if (job.stale) { disposeObject(obj); this.stats.discarded++; return; } }
        const kinds = []; if (ONE_TILE) obj.traverse((o) => { if (o.isMesh && o.userData.kind) kinds.push(o); });
        for (const o of kinds) { const k = o.userData.kind; if (k === 'wall') wallNone(o); else if (k === 'pane') paneNone(o); else if (k === 'hand') midNone(o); }
        if(dining)obj.add(dining);
        if(level!=='far' && PQ.get('decks')==='1' && s.def.id==='t_-2_0' && !remade(s.def,'the-callaway-house','ion-austin')){
          const garden=await rooftops(THREE,obj);
          if(garden){openEdge(THREE,obj);obj.add(garden);}
          if(job.stale){disposeObject(obj);this.stats.discarded++;return;}
        }
        if(level!=='far' && PQ.get('courts')==='1'){
          if(s.def.id==='t_-1_0' && !remade(s.def,'harry-ransom-center')){
            const lobby=readingRoom(THREE,obj);
            if(lobby)obj.add(lobby);
          }
        }
        if(level!=='far' && PQ.get('hall')==='1' && s.def.id==='t_-1_1' && !remade(s.def,'rowling-hall')){
          const courtyard=await rowling(THREE,obj);
          if(courtyard)obj.add(courtyard);
          if(job.stale){disposeObject(obj);this.stats.discarded++;return;}
        }
        if(level!=='far' && PQ.get('terracotta')==='1' && s.def.id==='t_-2_-1' && !remade(s.def,'2400-nueces')){
          const south=await nueces(THREE,s.def);
          if(south)obj.add(south);
          if(job.stale){disposeObject(obj);this.stats.discarded++;return;}
        }
        if(level!=='far' && PQ.get('shops')==='1' && !s.def.shapeCut?.length && ['n_-1_-1','n_-1_-2'].includes(s.def.id)){   // the new shop models (opus/shapes) replace these old overlay fronts
          const shop=await onTheDrag(THREE,obj,s.def);
          if(shop)obj.add(shop);
          if(job.stale){disposeObject(obj);this.stats.discarded++;return;}
        }
        if(s.def.landscape && s.def.id.startsWith('bed_') && PQ.get('prairie')==='1'){
          await verge(THREE,obj,s.def);
          if(job.stale){disposeObject(obj);this.stats.discarded++;return;}
        }
        if(level!=='far' && s.def.id==='t_-2_1' && PQ.get('sanantonio')==='1' && !remade(s.def,'union-on-san-antonio')){
          obj.add(await sanAntonio(THREE,obj));
          if(job.stale){disposeObject(obj);this.stats.discarded++;return;}
        }
        if (ROOFS && level !== 'far' && !s.def.shape) { await roofs(obj, s.def, mapping); if (job.stale) { disposeObject(obj); this.stats.discarded++; return; } for (const o of kinds) if (/wall|hand/.test(o.userData.kind)) roofNone(o, o.userData.kind === 'hand'); }   // (Opus: real roofs, opus/roofs.js)
        if (await step()) { disposeObject(obj); this.stats.discarded++; return; }
        await light(THREE, obj, s.def); if (job.stale) { disposeObject(obj); this.stats.discarded++; return; }   // the photo-made buildings, small on the graphics card; the shorter lists of the others (opus/light.js)
        if (fin) finDone(obj);   // (an error if any piece was not answered from the file)
        await slim(obj); if (job.stale) { disposeObject(obj); this.stats.discarded++; return; }   // (opus/slim.js: shorter lists for the card)
        if (fin) { await this.standing(obj, s.def); if (job.stale) { disposeObject(obj); this.stats.discarded++; return; } }   // (before the wait for the arrival: it can be long work)
        at('page'); const g = between(); if (g) { if (LATE && s.jobs[level] === job) { job.free = true; this.active--; if (globalThis.__v2speed) this.fill(); } await g; if (job.stale) { disposeObject(obj); this.stats.discarded++; return; } }
        at('gap'); this.stats.loaded++;
        const first = !s.full && !s.far;
        if (level === 'far') s.far = obj; else s.full = obj;
        this.note(s);
        if (first) { this.appear(s, performance.now()); return; }
        // the other copy of a tile that is already there: no fade of its own (in the middle of the tile's arrival fade it joins it)
        obj.visible = false;
        if (!(s.fade && s.fade.phase === 'out')) { this.group.add(obj); this.show(); this.onAnimate(); }
      } catch (e) {
        if (fin && e.name !== 'AbortError' && !(half && s.full === half)) { again = s.nofin = true; finFell(s.def.id, e); if (half) disposeObject(half); }   // (the model itself, at once: below)
        else if (e.name !== 'AbortError') { this.stats.failed++; console.warn('[v2 tiles]', s.def.id, level, e.message); (s.failed ||= {})[level] = (s.failed[level] || 0) + 1;
          // (24 Dec) the file itself did not arrive (not: is not there): after two tries the block was missing for the whole visit. Now it is asked for again after 1, 3 and 8 s, then every 20 s
          if (mark.length === 1 && !/ 4\d\d$/.test(e.message)) { const n = (s.lost ||= {})[level] = (s.lost[level] || 0) + 1; s.failed[level] = TILES.MAX_TRIES;
            const ask = () => { if (n > 3 && document.hidden) { setTimeout(ask, 20000); return; } // Send failed requests through the ordinary priority queue. After a
              // network interruption hundreds of timers can fire on the same tick.
              s.failed[level] = 0
              if (this.wanted(s, level) && !s.jobs[level] && !s.parked) this.last = 0
             }; setTimeout(ask, [1000, 3000, 8000][n - 1] || 20000); } }
      } finally {
        half = null;
        if (s.jobs[level] === job) { s.jobs[level] = null; if (!job.free) this.active--; if (again && this.wanted(s, level)) this.start(s, level); if (globalThis.__v2speed) this.fill(); }
        const Z = this.stats.stages ||= {}; for (let i = 1; i < mark.length; i++) { const z = Z[mark[i][0]] ||= [0, 0]; z[0]++; z[1] += mark[i][1] - mark[i - 1][1]; }
      }
    })();
  }
  add(s) { for (const o of [s.full, s.far]) if (o && !o.parent) this.group.add(o); if (s.woken) { s.woken = false; if (!(s.full && s.far)) (s.full || s.far).visible = true; } if (FAR.ON || PQ.get('north') === '1') this.show(); }

  // A tile has arrived: its extrusions fade out into the haze (OUT_MS), then the model replaces them and fades in (IN_MS).
  appear(s, now) {
    if (this.instant || this.quick || s.woken || LATE && (!s.inView || parts.hold && this.looks(s, s.d) < SMALL) || !(TILES.FADE.OUT_MS + TILES.FADE.IN_MS > 0)) {
      s.fadeU.value = 0;
      this.add(s); this.onShow(s.mapIds, s.def); this.onChange(this);
      return;
    }
    s.fade = { phase: 'out', t0: now };
    this.fading.add(s);
    this.stepFades(now);
  }

  stepFades(now) {
    for (const s of this.fading) {
      const F = s.fade;
      if (!F || !(s.full || s.far)) { this.fading.delete(s); continue; }
      if (F.phase === 'out') {
        const k = TILES.FADE.OUT_MS > 0 && !this.quick ? Math.min(1, (now - F.t0) / TILES.FADE.OUT_MS) : 1;
        this.onFade(s.mapIds, PEAK * smooth(k));
        if (k < 1 && !this.instant) continue;
        // swap: the extrusions are fully in the haze; the model takes their place, fully in the haze, and comes out of it
        s.fadeU.value = this.quick ? 0 : PEAK;
        this.add(s);
        this.onShow(s.mapIds, s.def);
        this.onFade(s.mapIds, 0);                 // (hidden now; reset so they come back unfaded if the tile is dropped)
        this.onChange(this);
        F.phase = 'in'; F.t0 = now;
      } else {
        const k = TILES.FADE.IN_MS > 0 && !this.quick ? Math.min(1, (now - F.t0) / TILES.FADE.IN_MS) : 1;
        s.fadeU.value = this.instant ? 0 : PEAK * (1 - smooth(k));
        if (k >= 1 || this.instant) { s.fadeU.value = 0; s.fade = null; this.fading.delete(s); }
      }
    }
    this.onAnimate();
  }

  // Finish every running fade at once (a settled picture, or the loading screen lifting with everything in place).
  settle() {
    const was = this.instant; this.instant = true;
    this.stepFades(performance.now()); this.stepFades(performance.now());
    this.instant = was;
  }

  // the full model of a tile whose far copy stays (the camera went past the line): out of memory
  dropFull(s) {
    if (s.fade && s.fade.phase === 'out') return;              // (still arriving: leave it, the next plan sees it again)
    this.group.remove(s.full); disposeObject(s.full); s.full = null;
    this.stats.disposed++;
    this.note(s); this.show(); this.onChange(this);
  }
  drop(s) {
    const shown = !(s.fade && s.fade.phase === 'out');
    if (s.fade) { if (!shown) this.onFade(s.mapIds, 0); s.fade = null; this.fading.delete(s); }
    if (PARK && shown && (s.full || s.far)) {
      const tris = (s.def.tris && s.def.tris[0]) || 20000; for (const o of [s.full, s.far]) if (o) o.visible = false;
      s.parked = { full: s.full, far: s.far, tris }; (this.parked ||= new Set()).add(s); this.parkedTris = (this.parkedTris || 0) + tris;
      this.unpark();
    } else for (const o of [s.full, s.far]) if (o) { this.group.remove(o); disposeObject(o); this.stats.disposed++; }
    s.full = s.far = null; this.note(s);
    // (24 Dec) a plain box that another standing model covers too stays hidden: until now it came back when the first of the two models went, and stood in the other one
    if (shown) { const kept = new Set(); for (const o of this.tiles.values()) if (o !== s && o.obj && !(o.fade && o.fade.phase === 'out')) for (const id of o.mapIds) kept.add(id); const ids = s.mapIds.filter((id) => !kept.has(id)); this.stats.kept = (this.stats.kept || 0) + s.mapIds.length - ids.length; this.onHide(ids, s.def); this.onChange(this); }
  }

  // the oldest ones put aside go for good while there are too many (`most` of them at a time)
  unpark(most = Infinity) {
    const N = this.parkMost ?? PARK;
    for (const p of this.parked) { if ((this.parked.size <= N && this.parkedTris <= PARK_TRIS) || most-- <= 0) break; this.parked.delete(p); this.parkedTris -= p.parked.tris; for (const o of [p.parked.full, p.parked.far]) if (o) { this.group.remove(o); disposeObject(o); this.stats.disposed++; } p.parked = null; }
  }

  summary() {
    let lod0 = 0, lod1 = 0, loading = 0, fading = 0, wanting = 0;
    for (const s of this.candidates()) {
      if ((s.full || s.far) && !(s.fade && s.fade.phase === 'out')) { if (s.far && s.far.visible && s.far.parent) lod1++; else lod0++; }
      for (const level of LEVELS) { if (s.jobs[level]) loading++; if (this.wanted(s, level) && !(level === 'far' ? s.far : s.full) && ((s.failed || {})[level] || 0) < TILES.MAX_TRIES) wanting++; }
      if (s.fade) fading++;
    }
    // lod1 = tiles drawing their far copy now (0 with ?far=0); planned = the plan ran since the camera last moved
    const cam = this.camera.matrixWorld.elements.join(',');
    return { tiles: this.tiles.size, lod0, lod1, loading, fading, wanting, planned: this.plannedFor === cam, ...this.stats };
  }
}

export function disposeObject(root) {
  root.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    const mats = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
    for (const m of mats) {
      for (const k in m) { const v = m[k]; if (v && v.isTexture) v.dispose(); }
      m.dispose();
    }
  });
}
