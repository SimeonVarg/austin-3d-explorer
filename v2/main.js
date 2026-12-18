// Flyover v2: one three.js renderer for the whole city (no MapLibre).
//   ground + roads + sidewalks + trees + plain extrusions (built in city-worker.js from the repo's data)
//   + the Blender-model tiles (tiles.js, from v2/tiles/manifest.json; ?tiles=test loads the one-building test set)
//   + a walking route (route-worker.js, A* on data/walk_graph.json).
//
// GROUND NOTE: the repo has no elevation model, so the ground is flat at y = 0 (the old app's ground is flat too).
// Every height here is metres above that plane, as in the tile contract.
import * as THREE from 'three';
import { FlyControls, CollisionField, FLY } from './flycam.js';
import { LOOK, QUALITY, FAST, PHONE_QUERY } from './look.js';
import { installSteady, STEADY, PX } from './steady.js';
import { installRest, REST } from './rest.js';
import { ORIGIN, setOrigin, toLocal, toLonLat } from './geo.js';
import { TileStreamer, TILES, FAR, setAOPixelScale } from './tiles.js';
import { COVER, objectArrays, outlinesNear } from './covers.js';
import { MapLite, MarkerLayer, MercatorCoordinate } from './maplite.js';
import { MapLayers } from './map-layers.js';
import { Labels, blenderItems, homeItems, campusItems } from './labels.js';
import { installGround } from './ground.js';
import { exactPrepare, exactProbe, exactState } from './exact-pilot.js';
import { austinToUtc, sunPosition, buildMoment, momentTableArgs, momentSky, cloudGLSL, nightGLSL, SKY_TABLE, sunTransmittance, preTable, calibrationTableArgs } from './sky.js';
import { loadRealSky, placeRealSky, realAt, realSkyGLSL, realSkyUniforms, setAnisotropy } from './sky-real.js';
import { glassPrepare, glassState, setGlassReal, setGlassFootprintScale } from './glass.js';
import { clayPrepare, clayState, setRoofGlassData } from './clay.js';
import { installWires } from './wires.js';
import { installLamps } from './lamps.js';
import { installStreetLight } from './street-light.js';
import { FILM, filmFits, filmPlan, installFilm } from './film.js';
import { GLIDE, installGlide } from './glide.js';
import { GROUND_LOOK } from './street-look.js';

const params = new URLSearchParams(location.search);
// exact-photo pilot: put the sun where it stood in a photograph (?sunaz=242.4&sunel=20.2); absent = the app's own sun
if (params.get('sunaz')) LOOK.SUN_AZIMUTH_DEG = +params.get('sunaz');
if (params.get('sunel')) LOOK.SUN_ELEVATION_DEG = +params.get('sunel');
if (params.get('ozone') === '0') LOOK.MOMENT.OZONE_RGB = null;   // ?ozone=0: ozone at the reference's single wavelengths (before 2026-12-18)
// a night moment's lit-window radiance, in units of 1e-4 (?nightwin=2,1.5,0.9 = the first pass of 2026-10, before 2026-12-16)
{ const w = (params.get('nightwin') || '').split(',').map(Number); if (w.length === 3 && w.every((v) => isFinite(v) && v >= 0)) LOOK.MOMENT.NIGHT.WINDOWS = w.map((v) => v * 1e-4); }
// ...and how they group: ?nightunit=<windows per unit>,<floor bias> (?nightunit=1,0 = one window at a time, before 2026-12-16)
{ const u = (params.get('nightunit') || '').split(',').map(Number); if (u.length === 2 && u[0] >= 1 && u[1] >= 0 && u[1] <= 1) Object.assign(LOOK.MOMENT.NIGHT, { UNIT_BAYS: u[0], FLOOR_BIAS: u[1] }); }

// The sky of a moment (sky.js): ?moment=2026-10-24T17:07 (Austin's clock) or ?moment=IMG_1778 (v2/data/moments.json), with optional
// &haze= &cover= &exposure= &sun= overrides. Without ?moment nothing below runs and the light is Light B as before.
let MOMENT = null;
if (params.get('moment')) {
  try {
    const m = params.get('moment');
    let spec;
    if (/^\d{4}-\d\d-\d\d/.test(m)) spec = { time: m };
    else {
      const all = await (await fetch(new URL('./data/moments.json', import.meta.url))).json();
      if (!all.moments[m]) throw new Error('no moment named ' + m);
      spec = { name: m, ...all.moments[m] };
    }
    for (const k of ['haze', 'cover', 'exposure', 'sun', 'ms', 'sat', 'dm']) if (params.get(k)) spec[k] = +params.get(k);
    if (params.get('autoexp') === '0') LOOK.MOMENT.AUTO_EXPOSURE = 0;
    if (params.get('wb')) { const [r, b] = params.get('wb').split(',').map(Number); spec.wb = [r, 1, b]; }   // ?wb=1.1,0.9: the camera's white balance
    spec.utcMs = austinToUtc(spec.time);
    if (!Number.isFinite(spec.utcMs)) throw new Error('cannot read the time ' + spec.time);
    const p = sunPosition(spec.utcMs, ORIGIN.lat, ORIGIN.lon);
    spec.az = params.get('sunaz') ? LOOK.SUN_AZIMUTH_DEG : p.az;
    spec.el = params.get('sunel') ? LOOK.SUN_ELEVATION_DEG : p.el;
    // the light's direction (shadows) never goes below LOOK.MOMENT.MIN_LIGHT_EL: after sunset the sun's strength is 0 anyway (sky.js)
    LOOK.SUN_AZIMUTH_DEG = spec.az; LOOK.SUN_ELEVATION_DEG = Math.max(spec.el, LOOK.MOMENT.MIN_LIGHT_EL);
    if (params.get('mh')) spec.mh = +params.get('mh');   // the sky's horizon light (LOOK.MOMENT.MULTI_HORIZON)
    if (params.get('sf')) spec.sf = +params.get('sf');   // the air in the earth's shadow after sunset (LOOK.MOMENT.SHADOW_FILL)
    if (params.get('fogfollow')) LOOK.MOMENT.FOG_FOLLOW = +params.get('fogfollow');   // the haze follows the heading (0 = all round)
    MOMENT = spec;
  } catch (e) { console.warn('[v2 moment]', e.message); }
}
// A real captured sky (sky-real.js): ?sky=NAME (v2/data/sky/skies.json), or the sky a moment preset names ("sky", and "photo" for
// the owner's photo's own sky). ?sky=NAME without a moment: Light B's sun azimuth, the HDRI's own sun elevation (so the light
// agrees with the sky it shows). ?sky=param: the parametric sky of #551 for a moment preset that names a real one.
let REAL_SKY = null;
{
  const want = params.get('sky') || (MOMENT && MOMENT.sky) || null;
  if (want && want !== 'param') {
    try {
      const photo = MOMENT && MOMENT.photo && !params.get('sky') ? MOMENT.photo : (params.get('skyphoto') || null);
      REAL_SKY = await loadRealSky(want, photo, null);
      if (!MOMENT) {
        const s = REAL_SKY.S.sun || REAL_SKY.S.glow;
        MOMENT = { name: 'sky:' + want, az: LOOK.SUN_AZIMUTH_DEG, el: s ? (s.sun_el_deg ?? s.el_deg) : LOOK.SUN_ELEVATION_DEG };
        for (const k of ['haze', 'exposure', 'sun', 'ms', 'sat']) if (params.get(k)) MOMENT[k] = +params.get(k);
        LOOK.SUN_ELEVATION_DEG = Math.max(MOMENT.el, LOOK.MOMENT.MIN_LIGHT_EL);
      }
    } catch (e) { console.warn('[v2 sky-real]', e.message); REAL_SKY = null; }
  }
}
// PR #550's cause 4, with a moment (or ?groundshade=1): the ground's bounce assumed sunlit ground everywhere, so a face looking at ground
// in a building's own shadow (a tower's east side at 17:07, its shadow ~560 m long) got the sun's share of the bounce anyway. Shadow-map
// taps at the ground points the face looks at (one halfway between its normal and straight down, LOOK.MOMENT.GROUND_TAPS - 1 more on a
// ring around it: a face 150 m up sees a wide patch of ground) take the sun's share out where that ground is in shadow:
// irradiance -= (shadowed share) x ground albedo x the sun's irradiance on the ground x the ground's share of the face's view ((1 - n.y) / 2).
const GROUND_SHADE = (MOMENT && LOOK.MOMENT.GROUND_SHADE && params.get('groundshade') !== '0') || params.get('groundshade') === '1';
// Speed (2026-10-25): the taps read the GROUND-LIT map, not the shadow map. Five taps a pixel spread over hundreds of metres of a
// 4096 x 4096 depth map missed the cache on every one and cost 40 to 50 ms a frame on the Mac (+40 %). The ground-lit map is the same
// depth test done once per shadow-map redraw, at the ground's own depth for every texel (the ground point under a shadow-map texel is
// fixed), averaged over LOOK.MOMENT.GROUND_LIT_DOWN^2 texels of the shadow map into one texel of a map that many times smaller: the
// taps then read a small, cached map in the same coordinates. ?groundlit=0: the taps read the shadow map as before (A/B).
// The pixel that every pixel-size rule measures by (steady.js PX). In the steady picture's small frame a screen pixel is two
// full-size pixels wide; a rule that fades or filters by "how much of the world one pixel covers" (fwidth and its two parts), and
// every texture's mip level, must act as for the FULL-size pixel there, or the small frames hold no fine detail to add up
// (measured 2026-11-11: with the rules at the small pixel the kept picture reached a sharpness of 0.81 of the truth's and no
// window rows). v2PxD = (that scale) - 1, so a material that never gets the uniform set (0) is unchanged.
for (const id of Object.keys(THREE.ShaderLib)) if (THREE.ShaderLib[id].uniforms) THREE.ShaderLib[id].uniforms.v2PxD = { value: 0 };
THREE.ShaderChunk.common += `
uniform float v2PxD;
#define fwidth(x) (fwidth(x) * (1.0 + v2PxD))
#define dFdx(x) (dFdx(x) * (1.0 + v2PxD))
#define dFdy(x) (dFdy(x) * (1.0 + v2PxD))
#define v2LodBias log2(1.0 + v2PxD)
`;
THREE.ShaderChunk.map_fragment = THREE.ShaderChunk.map_fragment.replace('texture2D( map, vMapUv )', 'texture2D( map, vMapUv, v2LodBias )');
const GROUND_LIT = GROUND_SHADE && params.get('groundlit') !== '0';
const groundLit = { rt: null, white: null, bake: null, bakes: 0 };
if (GROUND_LIT) {
  groundLit.white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); groundLit.white.needsUpdate = true;
  // the uniform must be in every lit material's own uniforms when its program is made (three copies them from ShaderLib); each material
  // then gets the baked map just before it draws (Material.onBeforeRender, below)
  for (const id of ['standard', 'physical', 'lambert', 'phong', 'toon']) if (THREE.ShaderLib[id]) THREE.ShaderLib[id].uniforms.v2GroundLit = { value: groundLit.white };
}
// every material, just before it draws: the pixel scale of this frame, and the baked ground light
THREE.Material.prototype.onBeforeRender = function (r) {
  const u = r.properties.get(this).uniforms;
  if (!u) return;
  if (u.v2PxD) u.v2PxD.value = PX.d;
  if (groundLit.rt && u.v2GroundLit && u.v2GroundLit.value !== groundLit.rt.texture) u.v2GroundLit.value = groundLit.rt.texture;
};
if (GROUND_SHADE) {
  THREE.ShaderChunk.shadowmap_pars_fragment += `
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0 && defined( SHADOWMAP_TYPE_PCF )
uniform mat4 directionalShadowMatrix[ NUM_DIR_LIGHT_SHADOWS ];
#define V2_GROUND_SHADE 1
#define V2_DSM 1
${GROUND_LIT ? 'uniform sampler2D v2GroundLit;' : ''}
#endif`;
  // The same taps, cheaper (GROUND_LIT): unrolled, no normalize per tap (the ring's rays are v2d + SPREAD x a unit vector at right
  // angles to it, so every one is sqrt(1 + SPREAD^2) long: the tests and the 600 m clamp take that length as a constant), and the
  // ground point goes straight to the map's (orthographic, affine) coordinates. Same ground points, same weights as below.
  const GT = LOOK.MOMENT.GROUND_TAPS, GS = +LOOK.MOMENT.GROUND_SPREAD, GM = +LOOK.MOMENT.GROUND_MAX_M || 600, fx = (v) => (+v).toFixed(6);
  const tapsLit = Array.from({ length: GT }, (_, i) => {
    const c = i ? Math.cos((i - 1) * Math.PI / 2) : 0, s = i ? Math.sin((i - 1) * Math.PI / 2) : 0, L = i ? Math.hypot(1, GS) : 1;
    const r = i ? `v2d + ${fx(GS * c)} * v2t1 + ${fx(GS * s)} * v2t2` : 'v2d';
    return `
    { vec3 v2r = ${r};
      if ( v2r.y < ${fx(-0.05 * L)} ) {
        vec2 v2s = v2sp + min( v2p.y / -v2r.y, ${fx(GM / L)} ) * ( v2M[ 0 ].xy * v2r.x + v2M[ 2 ].xy * v2r.z );
        v2dark += 1.0 - ( ( v2s.x >= 0.0 && v2s.x <= 1.0 && v2s.y >= 0.0 && v2s.y <= 1.0 ) ? textureLod( v2GroundLit, v2s, 0.0 ).r : 1.0 ); v2n0 += 1.0;
      } }`;
  }).join('');
  THREE.ShaderChunk.lights_fragment_maps = GROUND_LIT ? `
#if defined( V2_GROUND_SHADE ) && defined( RE_IndirectDiffuse ) && NUM_DIR_LIGHTS > 0
{
  vec3 v2n = inverseTransformDirection( geometryNormal, viewMatrix );
  vec3 v2p = cameraPosition + ( vec4( geometryPosition, 0.0 ) * viewMatrix ).xyz;
  float v2w = 0.5 * ( 1.0 - v2n.y );
  if ( v2w > 0.02 && v2p.y > 0.2 ) {
    vec3 v2d = normalize( v2n - vec3( 0.0, 1.0, 0.0 ) );
    vec3 v2t1 = normalize( cross( v2d, abs( v2d.y ) > 0.9 ? vec3( 1.0, 0.0, 0.0 ) : vec3( 0.0, 1.0, 0.0 ) ) ), v2t2 = cross( v2d, v2t1 );
    mat4 v2M = directionalShadowMatrix[ 0 ];
    vec2 v2sp = v2M[ 0 ].xy * v2p.x + v2M[ 2 ].xy * v2p.z + v2M[ 3 ].xy;
    float v2dark = 0.0, v2n0 = 0.0;${tapsLit}
    v2dark /= max( v2n0, 1.0 );
    vec3 v2up = ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz;
    vec3 v2sunG = directionalLights[ 0 ].color * max( dot( directionalLights[ 0 ].direction, v2up ), 0.0 );
    irradiance = max( irradiance - v2dark * ${(+LOOK.MOMENT.GROUND_ALBEDO).toFixed(4)} * v2sunG * v2w, vec3( 0.0 ) );
  }
}
#endif
` + THREE.ShaderChunk.lights_fragment_maps : `
#if defined( V2_GROUND_SHADE ) && defined( RE_IndirectDiffuse ) && NUM_DIR_LIGHTS > 0
{
  vec3 v2n = inverseTransformDirection( geometryNormal, viewMatrix );
  vec3 v2p = cameraPosition + ( vec4( geometryPosition, 0.0 ) * viewMatrix ).xyz;
  float v2w = 0.5 * ( 1.0 - v2n.y );
  if ( v2w > 0.02 && v2p.y > 0.2 ) {
    vec3 v2d = normalize( v2n - vec3( 0.0, 1.0, 0.0 ) );
    vec3 v2t1 = normalize( cross( v2d, abs( v2d.y ) > 0.9 ? vec3( 1.0, 0.0, 0.0 ) : vec3( 0.0, 1.0, 0.0 ) ) ), v2t2 = cross( v2d, v2t1 );
    float v2dark = 0.0, v2n0 = 0.0;
    for ( int v2i = 0; v2i < ${LOOK.MOMENT.GROUND_TAPS}; v2i ++ ) {
      // the first tap looks along v2d; the others on a ring GROUND_SPREAD around it (the ground a high face sees is wide)
      float v2a = float( v2i - 1 ) * 1.5707963;
      vec3 v2r = v2i == 0 ? v2d : normalize( v2d + ${(+LOOK.MOMENT.GROUND_SPREAD).toFixed(3)} * ( cos( v2a ) * v2t1 + sin( v2a ) * v2t2 ) );
      if ( v2r.y > -0.05 ) continue;
      vec3 v2g = v2p + v2r * min( v2p.y / -v2r.y, ${(+LOOK.MOMENT.GROUND_MAX_M || 600).toFixed(1)} );
      v2g.y = 0.0;
      vec4 v2s = directionalShadowMatrix[ 0 ] * vec4( v2g, 1.0 );
      v2s.xyz /= v2s.w;
      float v2lit = 1.0;
      ${GROUND_LIT ? `if ( v2s.x >= 0.0 && v2s.x <= 1.0 && v2s.y >= 0.0 && v2s.y <= 1.0 )
        v2lit = texture( v2GroundLit, v2s.xy ).r;` : `if ( v2s.x >= 0.0 && v2s.x <= 1.0 && v2s.y >= 0.0 && v2s.y <= 1.0 && v2s.z <= 1.0 )
        v2lit = texture( directionalShadowMap[ 0 ], vec3( v2s.xy, v2s.z + directionalLightShadows[ 0 ].shadowBias ) );`}
      v2dark += 1.0 - v2lit; v2n0 += 1.0;
    }
    v2dark /= max( v2n0, 1.0 );
    vec3 v2up = ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz;
    vec3 v2sunG = directionalLights[ 0 ].color * max( dot( directionalLights[ 0 ].direction, v2up ), 0.0 );
    irradiance = max( irradiance - v2dark * ${(+LOOK.MOMENT.GROUND_ALBEDO).toFixed(4)} * v2sunG * v2w, vec3( 0.0 ) );
  }
}
#endif
` + THREE.ShaderChunk.lights_fragment_maps;
}

// The haze (LOOK.HAZE_*), for every lit material: the old app's exponential day haze instead of three.js's linear fog. three.js
// mixes fog into the colour AFTER tone mapping and the output encoding, so the haze colour gets the same tone map and encoding
// here, and the far city meets the sky dome (drawn through the same two steps) at exactly the dome's colour.
// BUT three.js (r186, refreshFogUniforms) hands `fogColor` over ALREADY in the program's output colour space: sRGB when it draws
// to the screen, linear into a render target. So on the screen path the haze was encoded twice: a 0.5 grey haze came out 223, not
// 188 (measured 2026-12-16, fog set to 0 / 0.5 / 1 at the Lady Bird Lake camera, 2560 x 1300 at ratio 1), every hazed thing was
// paler than the sky it melts into, and the far ground drew a white line above the horizon. The fog colour is taken back to
// linear first. `linearToOutputTexel(0.5) > 0.6` is true exactly when the output is sRGB, i.e. when three.js encoded it.
// ?hazeenc=0: the old double encoding (an A/B).
const HAZE_DECODE = params.get('hazeenc') !== '0';
THREE.ShaderChunk.fog_fragment = /* glsl */`
#ifdef USE_FOG
  float hazeK = ${LOOK.HAZE_MAX.toFixed(4)} * (1.0 - exp(-vFogDepth / ${LOOK.HAZE_DIST_M.toFixed(1)}));
  hazeK = mix(hazeK, 1.0, smoothstep(${LOOK.HAZE_EDGE_M[0].toFixed(1)}, ${LOOK.HAZE_EDGE_M[1].toFixed(1)}, vFogDepth));
  vec3 fogLin = fogColor;${HAZE_DECODE ? `
  if (linearToOutputTexel(vec4(0.5)).r > 0.6) fogLin = sRGBTransferEOTF(vec4(fogColor, 1.0)).rgb;` : ''}
  #ifdef TONE_MAPPING
    vec3 hazeC = toneMapping(fogLin);
  #else
    vec3 hazeC = fogLin;
  #endif
  hazeC = linearToOutputTexel(vec4(hazeC, 1.0)).rgb;
  gl_FragColor.rgb = mix(gl_FragColor.rgb, hazeC, hazeK);
#endif
`;
const PHONE = matchMedia(PHONE_QUERY).matches;

// ── camera and controls (not taste: limits that keep the city usable). The controls are v1's flycam (flycam.js, FLY). ──
export const VIEW = {
  FOV_DEG: 40,
  NEAR_M: 1.5,                 // the near plane at height; flycam.js lowers it with the eye (FLY.NEAR_PER_M)
  FAR_M: 16000,
  MIN_DISTANCE_M: 25,          // flyTo (the ?panel=1 planner) keeps at least 4x this from its target
  MAX_DISTANCE_M: 5200,
  BOUNDS: { minX: -2600, maxX: 2600, minZ: -2000, maxZ: 4200 },   // the camera's eye stays inside this (campus, West Campus, downtown)
  START: { target: [-260, 0, 60], distance: 1350, polarDeg: 56, azimuthDeg: 28 },   // ?intro=0 (the verify scripts), and where the flight stops if it is cut short
  FLY_MS: 1100,
};

// ── the opening: the old app's loading screen, then the old app's opening flight (js/app.js INTRO, same poses, same timings) ──
// Poses are MapLibre's (centre, zoom, pitch, bearing); maplite.js turns them into v2's camera with the same framing at the centre.
export const INTRO = {
  on: params.get('intro') !== '0',
  start: { center: [-97.7420, 30.2680], zoom: 16.2,  pitch: 78, bearing: 5 },
  crest: { center: [-97.7404, 30.2748], zoom: 15.45, pitch: 71, bearing: 3 },
  end:   { center: [-97.7365, 30.2900], zoom: 16.45, pitch: 74, bearing: 202 },
  leg1Ms: 6000,      // the rise out of downtown, decelerating into the crest
  leg2Ms: 6600,      // the run north into campus, the bank, and the long settle
  restWaitMs: 1500,  // the loading screen waits this much longer, at most, for the tiles that are wanted but not in view
  minVeilMs: 2500,   // the loading screen stays at least this long, so it is seen, not flashed (v2 loads in a few seconds)
  maxVeilMs: 30000,  // and lifts by this time whatever is still loading
  liftMs: 1150,      // the fade (style.css #veil transition)
};

const $ = (id) => document.getElementById(id);
const statusEl = $('status');
const status = (msg, done = false) => { statusEl.textContent = msg; statusEl.classList.toggle('done', done); };

// ── renderer ───────────────────────────────────────────────────────────
const canvas = $('view');
let renderer;
const DPR = Math.min(devicePixelRatio || 1, PHONE ? QUALITY.MAX_PIXEL_RATIO_PHONE : QUALITY.MAX_PIXEL_RATIO);
// The steady picture (steady.js): a full-size picture is kept and small shifted frames are added into it. It smooths edges over
// frames, so the canvas has no multisampling of its own (on the owner's Mac that alone is 10 ms of a 32 ms motion frame), and the
// canvas never changes size. It is for a GPU that CANNOT hold the full size in motion: a device that learned a motion scale
// under 1 on an earlier visit (ADAPT_KEEP, below), or, on a first visit, a GPU of the kind the owner's Mac has (QUALITY.STEADY_GPU:
// graphics built into an Intel processor). A GPU that holds the full size draws every frame at full size with multisampling,
// which is better still, and stays on that path; so does a phone (fast mode is off there). ?steady=1 / ?steady=0 force it.
// It needs a colour target of half floats.
const steadyLearned = (() => { try { const v = localStorage.getItem('v2-motion-scale-' + DPR); return v == null ? null : +v > 0 && +v < 0.999; } catch (e) { return null; } })();
const steadyProbe = (() => { try { const g = document.createElement('canvas').getContext('webgl2'); if (!g) return { can: false, gpu: '' };
  const can = !!(g.getExtension('EXT_color_buffer_float') || g.getExtension('EXT_color_buffer_half_float')), dbg = g.getExtension('WEBGL_debug_renderer_info');
  const gpu = String(dbg ? g.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : g.getParameter(g.RENDERER) || ''); const l = g.getExtension('WEBGL_lose_context'); if (l) l.loseContext(); return { can, gpu }; } catch (e) { return { can: false, gpu: '' }; } })();
// NOT on a screen with one canvas pixel per CSS pixel (the owner's monitor: 2560 x 1440 at 1x). There the canvas never shrinks in
// motion (QUALITY.ADAPT.MIN_PIXEL_RATIO), so the steady picture has nothing to give back: it only replaces a multisampled
// full-size frame by a jittered one mixed over frames. Measured 2026-11-12 at 2560 x 1300 and 1x, against a 16-sample truth
// (error / sharpness / shimmer): multisampled 1.63 / 1.07 / 1.61 in the slow part of the flight and 1.44 / 1.06 / 2.41 in the
// fast part; steady 2.03 / 0.93 / 1.78 and 2.16 / 0.93 / 3.47, with a smear on fast ground, for 10 % more frames a second.
// It had been on there since #674 (2026-11-11): every number for #674 was taken at 1440 x 900 and 2x, a screen he does not use.
const STEADY_SHRINKS = Math.max(QUALITY.ADAPT.MIN_SCALE, QUALITY.ADAPT.MIN_PIXEL_RATIO / DPR) < 0.999;
const STEADY_ON = !GLIDE.ON && steadyProbe.can && (params.has('steady') ? params.get('steady') !== '0' : FAST && STEADY_SHRINKS && (steadyLearned == null ? QUALITY.STEADY_GPU.test(steadyProbe.gpu) : steadyLearned));
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: QUALITY.MSAA && !STEADY_ON && !GLIDE.ON, powerPreference: 'high-performance',
    reversedDepthBuffer: params.get('revdepth') !== '0' });
} catch (e) {
  status('This map needs WebGL 2, which this browser does not offer.');
  throw e;
}
// THE ORDER OF THE OPAQUE DRAWS: nearest first (2026-11-11). three.js orders opaque draws by material, so that it changes state
// seldom; here nearly every draw has its own material anyway (a tile, a far copy), so that order is by the order of loading: a far
// wall can be shaded and then covered by a near one. The order matters on the owner's Mac: at four moments of the opening flight,
// motion state, farthest first cost 10 to 16 ms more than three.js's order; nearest first by the centre of the object's bounding
// sphere measured 0 to 2.5 ms less than three.js's order (the best of three interleaved rounds in one page; by the sphere's NEAR
// side it was no better: the big objects all come first). The picture is the same. ?zsort=0 is three.js's own order.
let zStamp = null;   // (called at the start of every render of the city: scene.onBeforeRender below)
if (params.get('zsort') !== '0') {
  const zc = new THREE.Vector3(), zs = new THREE.Sphere(); let zFrame = 0, zMode = +(params.get('zsort') || 2);   // 2 = by the centre of the bounding sphere (the default), 1 = by its near side
  const nearSide = (item) => {
    const o = item.object, u = o.userData;
    if (u.zFrame === zFrame) return u.zKey;
    const g = item.geometry, sp = o.isInstancedMesh ? (o.boundingSphere || (o.computeBoundingSphere(), o.boundingSphere)) : (g.boundingSphere || (g.computeBoundingSphere(), g.boundingSphere));
    zs.copy(sp).applyMatrix4(o.matrixWorld);
    u.zFrame = zFrame; u.zKey = zs.center.distanceTo(zc) - (zMode === 1 ? zs.radius : 0);
    return u.zKey;
  };
  const nearFirst = (a, b) => (a.groupOrder !== b.groupOrder ? a.groupOrder - b.groupOrder : a.renderOrder !== b.renderOrder ? a.renderOrder - b.renderOrder : (nearSide(a) - nearSide(b)) || a.id - b.id);
  renderer.setOpaqueSort(nearFirst);
  window.__v2setZSort = (m) => { zMode = m; zFrame += 2; renderer.setOpaqueSort(m ? nearFirst : null); };   // (a test handle: 0 = three.js's own order)
  zStamp = (cam) => { zFrame++; zc.setFromMatrixPosition(cam.matrixWorld); };
}
renderer.outputColorSpace = THREE.SRGBColorSpace;
// 'standard': Blender's Standard view (exposure, then the sRGB curve) below LOOK.TONE_SHOULDER, and above it the highlight
// roll-off of Khronos PBR Neutral, WITHOUT Neutral's dark offset (which subtracts the darkest channel from dark colours and turned
// every shade navy). Shade and mid-tones are exactly the Blender renders'; a sunlit white roof rolls off instead of clipping flat.
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', `
vec3 CustomToneMapping( vec3 color ) {
  const float S = ${LOOK.TONE_SHOULDER.toFixed(4)};
  const float Desaturation = 0.15;
  color *= toneMappingExposure;${MOMENT && (MOMENT.sat ?? 1) !== 1 ? `
  color = max(mix(vec3(dot(color, vec3(0.2126, 0.7152, 0.0722))), color, ${(+MOMENT.sat).toFixed(4)}), 0.0);   // the photo camera's saturation (moment)` : ''}
  float peak = max( color.r, max( color.g, color.b ) );
  if ( peak < S ) return color;
  float d = 1. - S;
  float newPeak = 1. - d * d / ( peak + d - S );
  color *= newPeak / peak;
  float g = 1. - 1. / ( Desaturation * ( peak - newPeak ) + 1. );
  return mix( color, vec3( newPeak ), g );
}`);
renderer.toneMapping = { standard: THREE.CustomToneMapping, agx: THREE.AgXToneMapping, aces: THREE.ACESFilmicToneMapping, neutral: THREE.NeutralToneMapping, none: THREE.NoToneMapping }[LOOK.TONE_MAPPING] ?? THREE.AgXToneMapping;
renderer.toneMappingExposure = LOOK.EXPOSURE;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

const scene = new THREE.Scene();
if (zStamp) scene.onBeforeRender = (r, sc, cam) => zStamp(cam);   // (the first hook in the chain; ground.js, trees.js and street.js add theirs over it)
const camera = new THREE.PerspectiveCamera(VIEW.FOV_DEG, 1, VIEW.NEAR_M, VIEW.FAR_M);

// The camera bumps into the buildings and trunks (flycam.js CollisionField: filled from the city worker, the Blender tops, the trees).
const field = new CollisionField();
const controls = new FlyControls(camera, canvas, {
  bounds: VIEW.BOUNDS, field,
  isEasing: () => !!(map && map.isEasing()) || !!flight,
  home: (ms) => map.easeTo({ ...INTRO.end, duration: ms, essential: true }),
  joystick: { zone: $('joystick-zone'), base: $('joystick-base'), knob: $('joystick-knob') },
});

function placeCamera({ target, distance, polarDeg, azimuthDeg }) {
  const p = THREE.MathUtils.degToRad(polarDeg), a = THREE.MathUtils.degToRad(azimuthDeg);
  camera.position.set(target[0] + distance * Math.sin(p) * Math.sin(a), target[1] + distance * Math.cos(p), target[2] + distance * Math.sin(p) * Math.cos(a));
  camera.lookAt(...target);
  camera.updateMatrixWorld();
  controls.syncFromCamera();
}

// The old app's modules talk to "the map" (window.__map, maplibregl.Marker): maplite.js answers for v2's camera.
// (the flights start from wherever the flycam is: its whole pitch range and down to its 1.7 m eye, so a flight never jumps first)
const map = new MapLite({ camera, controls, canvas, redraw: () => { dirty = true; },
  limits: { maxPitch: FLY.PITCH_MAX, minDistance: 1, maxDistance: VIEW.MAX_DISTANCE_M } });
placeCamera(VIEW.START);
const markers = new MarkerLayer(map, $('markers'));
window.__map = map;
window.maplibregl = Object.assign(window.maplibregl || {}, { Marker: markers.make(), MercatorCoordinate });
const mapLayers = new MapLayers({ map, scene, markers, redraw: () => { dirty = true; } });

controls.addEventListener('change', () => { dirty = true; });

// ── sky: one shader for the visible dome AND the environment light ─────
const sunDir = (() => {
  const az = THREE.MathUtils.degToRad(LOOK.SUN_AZIMUTH_DEG), el = THREE.MathUtils.degToRad(LOOK.SUN_ELEVATION_DEG);
  return new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)).normalize();
})();
// The sky as a ramp by the sine of the height above the level line (LOOK.SKY_STOPS), times a per-use scale:
//   the visible dome  x SKY_DOME_GAIN          (tone mapped like everything else)
//   the light         x SKY_GAIN x LIGHT_B.sky, with the ground's bounce below the level line
//   what glass sees   x LIGHT_B.mirror, with GROUND_MIRROR below the level line
const lin255 = (c) => { const k = new THREE.Color().setRGB(c[0] / 255, c[1] / 255, c[2] / 255, THREE.SRGBColorSpace); return [k.r, k.g, k.b]; };
const STOPS = LOOK.SKY_STOPS.map(([z, c]) => [z, lin255(c)]);
const sunRGB = LOOK.SUN_STRENGTH.map((v) => v * LOOK.LIGHT_B.sun);
const sunMax = Math.max(...sunRGB);
function skyMaterial(scale, below, glow, stops = STOPS) {
  return new THREE.ShaderMaterial({
    name: 'v2-sky',
    uniforms: {
      sines: { value: stops.map((s) => s[0]) }, cols: { value: stops.map((s) => new THREE.Vector3(...s[1])) },
      scale: { value: new THREE.Vector3(...scale) }, below: { value: new THREE.Vector3(...(below || [0, 0, 0])) },
      sunDir: { value: sunDir }, sunColor: { value: new THREE.Vector3(...sunRGB.map((v) => v / sunMax)) }, glow: { value: glow },
    },
    defines: { N: STOPS.length, HAS_BELOW: below ? 1 : 0 },
    vertexShader: /* glsl */`
      varying vec3 vDir;
      void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */`
      uniform float sines[N]; uniform vec3 cols[N]; uniform vec3 scale, sunColor, sunDir, below; uniform float glow;
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        float z = d.y;
        vec3 c = cols[0];
        for (int i = 1; i < N; i++) {
          if (z > sines[i - 1]) c = mix(cols[i - 1], cols[i], clamp((z - sines[i - 1]) / (sines[i] - sines[i - 1]), 0.0, 1.0));
        }
        c *= scale;
        #if HAS_BELOW
        if (z < -0.01) c = below;
        #endif
        float s = max(dot(d, normalize(sunDir)), 0.0);
        c += sunColor * glow * (pow(s, 24.0) * 0.5 + pow(s, 600.0) * 4.0);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
  });
}
const domeScale = [LOOK.SKY_DOME_GAIN, LOOK.SKY_DOME_GAIN, LOOK.SKY_DOME_GAIN];
// The visible dome: below the horizon stop it is the horizon (= the haze colour), not the far land the LIGHT sees there, so the hazed
// ground meets it without a band (the light keeps the far-land stops: walls still get the dark land's bounce).
const domeStops = STOPS.map((s, i) => (i < 2 ? [s[0], STOPS[2][1]] : s));
// Only the part of the dome that can show is drawn: from straight up down to SKY_BELOW_DEG under the level line. The dome is drawn first,
// over every pixel it covers, and the ground then covers all of it below the horizon: on the owner's Mac that hidden part was most of
// the sky shader's 5 ms a frame at full resolution (measured 2026-11-11). The picture is the same. ?skyfull=1: the whole ball (an A/B).
const SKY_BELOW_DEG = 6;
const dome = new THREE.Mesh(new THREE.SphereGeometry(VIEW.FAR_M * 0.8, 48, 24, 0, Math.PI * 2, 0, params.get('skyfull') === '1' ? Math.PI : THREE.MathUtils.degToRad(90 + SKY_BELOW_DEG)), skyMaterial(domeScale, null, LOOK.SKY_SUN_GLOW * LOOK.SKY_DOME_GAIN, domeStops));
dome.renderOrder = -10; dome.frustumCulled = false;
scene.add(dome);
// fog = the dome's horizon, in the same (pre tone map) units
scene.fog = new THREE.Fog(new THREE.Color().setRGB(...STOPS[2][1].map((v) => v * LOOK.SKY_DOME_GAIN), THREE.LinearSRGBColorSpace), 1, VIEW.FAR_M);   // near/far unused: see fog_fragment above

// the bounce: the ground (LIGHT_B.ground) lit by the sun and the sky, seen from a wall: radiance = albedo x irradiance / pi
const skyLightScale = LOOK.SKY_GAIN.map((g) => g * LOOK.LIGHT_B.sky);
const zenithAvg = STOPS[STOPS.length - 1][1].map((v, i) => v * skyLightScale[i]);
const groundIrr = sunRGB.map((v, i) => v * Math.sin(THREE.MathUtils.degToRad(LOOK.SUN_ELEVATION_DEG)) + Math.PI * 0.5 * (zenithAvg[i] + STOPS[3][1][i] * skyLightScale[i]));
const bounce = groundIrr.map((e) => (LOOK.LIGHT_B.ground * e) / Math.PI);

const pmrem = new THREE.PMREMGenerator(renderer);
// keep = the material is kept for the next call (the slider's moment sky, refreshed in place: momentRefresh) and the ball with it
let envBall = null;
function envFrom(mat, keep = false) {
  if (!envBall) envBall = new THREE.Mesh(new THREE.SphereGeometry(100, 48, 24));
  envBall.material = mat;
  const s = new THREE.Scene(); s.add(envBall);
  const rt = pmrem.fromScene(s, 0, 1, 1000);
  s.remove(envBall);
  if (!keep) mat.dispose();
  return rt.texture;
}
let envMoment = null;   // the moment sky the environment was last made from (kept: see envFrom)
let momentSpare = null;   // a dome material compiled ahead (precompileNight), taken by the first moment
// What lights a surface and what a surface MIRRORS are two different skies in the old app's light (city-sky.js: "two different
// numbers"). three.js has one environment map for both, so: the environment map is the MIRROR sky (every specular reflection and
// all glass see it), and a light probe adds the rest of the diffuse light: (the lighting sky + the ground's bounce) - the mirror sky.
const mirrorScale = [LOOK.LIGHT_B.mirror, LOOK.LIGHT_B.mirror, LOOK.LIGHT_B.mirror];
scene.environment = envFrom(skyMaterial(mirrorScale, LOOK.GROUND_MIRROR, 0));
scene.environmentIntensity = 1;
function skyAt(z, scale, below) {
  if (below && z < -0.01) return below;
  let c = STOPS[0][1];
  for (let i = 1; i < STOPS.length; i++) if (z > STOPS[i - 1][0]) { const t = THREE.MathUtils.clamp((z - STOPS[i - 1][0]) / (STOPS[i][0] - STOPS[i - 1][0]), 0, 1); c = STOPS[i - 1][1].map((v, k) => v + (STOPS[i][1][k] - v) * t); }
  return c.map((v, k) => v * scale[k]);
}
const diffuseProbe = (() => {
  // project (lighting sky - mirror sky) radiance onto 9 spherical harmonics by brute force over the sphere
  const sh = new THREE.SphericalHarmonics3(), basis = new Array(9).fill(0), d = new THREE.Vector3(), NU = 64, NV = 128;
  for (let i = 0; i < NU; i++) {
    const th = ((i + 0.5) / NU) * Math.PI, w = Math.sin(th) * (Math.PI / NU) * ((2 * Math.PI) / NV);
    for (let j = 0; j < NV; j++) {
      const ph = ((j + 0.5) / NV) * 2 * Math.PI;
      d.set(Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph));
      const L = skyAt(d.y, skyLightScale, bounce), M = skyAt(d.y, mirrorScale, LOOK.GROUND_MIRROR);
      THREE.SphericalHarmonics3.getBasisAt(d, basis);
      for (let k = 0; k < 9; k++) sh.coefficients[k].add(new THREE.Vector3(Math.max(0, L[0] - M[0]), Math.max(0, L[1] - M[1]), Math.max(0, L[2] - M[2])).multiplyScalar(basis[k] * w));
    }
  }
  return new THREE.LightProbe(sh, 1);
})();
scene.add(diffuseProbe);

// ── sun with a stable shadow box ───────────────────────────────────────
const sun = new THREE.DirectionalLight(new THREE.Color().setRGB(...sunRGB.map((v) => v / sunMax), THREE.LinearSRGBColorSpace), sunMax);
sun.castShadow = true;
const SHADOW_SIZE = PHONE ? LOOK.SHADOW_MAP_SIZE_PHONE : LOOK.SHADOW_MAP_SIZE;
sun.shadow.mapSize.set(SHADOW_SIZE, SHADOW_SIZE);
sun.shadow.radius = LOOK.SHADOW_RADIUS;
// The shadow box's size, fitted to the view (LOOK.SHADOW_FIT): one of a fixed ladder of sizes, chosen with hysteresis.
const SHADOW_LADDER = [];
for (let e = LOOK.SHADOW_EXTENT_MIN_M; e < LOOK.SHADOW_EXTENT_MAX_M * 1.001; e *= LOOK.SHADOW_EXTENT_STEP) SHADOW_LADDER.push(e);
let shadowRung = -1, shadowExtent = 0, shadowStep = 0;
function setShadowExtent(rung) {
  shadowRung = rung; shadowExtent = SHADOW_LADDER[rung];
  const c = sun.shadow.camera, depth = SUN_DISTANCE_M * 2;
  Object.assign(c, { left: -shadowExtent, right: shadowExtent, top: shadowExtent, bottom: -shadowExtent, near: 1, far: depth });
  c.updateProjectionMatrix();
  const texel = (2 * shadowExtent) / SHADOW_SIZE;
  shadowStep = texel * LOOK.SHADOW_STEP_TEXELS;
  // a reversed depth buffer flips the sign of the shadow bias (measured: a negative bias self-shadows every Blender roof when reversed)
  sun.shadow.bias = -(LOOK.SHADOW_BIAS_M / depth) * (renderer.capabilities.reversedDepthBuffer ? -1 : 1);
  sun.shadow.normalBias = texel * LOOK.SHADOW_NORMAL_BIAS_TEXELS;
  shadowKey = '';
}
// The point the shadow box follows (LOOK.SHADOW_AIM). The flycam's focus is a GROUND point at most FOCUS_PITCH_DEG's lead ahead: at a
// person's eye height that is ~10 m in front of the feet, so the box (90 m at that distance) never reached a tower 200 m away, and the
// tower drew with no sun shadow at all: lit loggias, lit undersides of its overhangs (measured at the owner's photo IMG_1778's
// camera, 2026-10-25: balcony recesses 127 grey in the app, 51 in Blender under the same light). With the aim, the box follows the
// first building (the collision field: plain extrusions and Blender tops) or ground that the middle of the view meets, and is sized by
// its distance, ONLY when that is farther than the flycam's focus: a view that looks down at the ground (every aerial) keeps its box
// exactly as before; a view that looks out over the city gets a box that reaches what it looks at. The box still moves only in whole
// texels and changes size only in whole rungs, with hysteresis (rule 15).
const shadowAim = { p: new THREE.Vector3(), dir: new THREE.Vector3(), q: new THREE.Vector3(), key: '', hit: false, ms: 0 };
function shadowFocus() {
  const A = LOOK.SHADOW_AIM;
  if (!A.ON || !field.ready) return controls.focus;
  const e = camera.matrixWorld.elements, key = e[12] + ',' + e[13] + ',' + e[14] + ',' + e[8] + ',' + e[9] + ',' + e[10];
  const pick = () => (shadowAim.hit && camera.position.distanceTo(shadowAim.p) > camera.position.distanceTo(controls.focus) ? shadowAim.p : controls.focus);
  if (key === shadowAim.key) return pick();
  const t0 = performance.now();
  shadowAim.key = key;
  const o = camera.position, d = camera.getWorldDirection(shadowAim.dir), q = shadowAim.q;
  // only a hit FARTHER than the focus is used, and every building stands on the ground: a ray that reaches the ground no farther than
  // the focus (every view looking down: all the aerials) needs no march at all; above the tallest top the march starts at that height
  const toGround = o.y > 0 && d.y < 0 ? o.y / -d.y : Infinity;
  let t = A.START_M, hit = false;
  if (toGround <= o.distanceTo(controls.focus) || (o.y > A.TOP_M && d.y >= 0)) t = Infinity;
  else if (o.y > A.TOP_M) t = Math.max(t, (o.y - A.TOP_M) / -d.y);
  while (t < A.MAX_M) {
    q.copy(o).addScaledVector(d, t);
    if (o.y > 0 && q.y <= 0) { q.copy(o).addScaledVector(d, o.y / Math.max(1e-6, -d.y)); hit = true; break; }
    const h = field.heightIn(q.x, q.z, 0);
    if (h > 0 && q.y < h) { hit = true; break; }
    t += Math.max(A.STEP_M, t * A.STEP_GROW);
  }
  shadowAim.hit = hit;
  if (hit) shadowAim.p.copy(q);
  shadowAim.ms = performance.now() - t0;
  return pick();
}
function fitShadow() {
  const want = LOOK.SHADOW_FIT * camera.position.distanceTo(shadowFocus());
  const H = LOOK.SHADOW_EXTENT_HYSTERESIS;
  if (shadowRung >= 0) {
    const e = SHADOW_LADDER[shadowRung];
    if (want <= e * (1 + H) && want >= e / LOOK.SHADOW_EXTENT_STEP * (1 - H)) return;   // still inside this rung, with the margin
  }
  let r = SHADOW_LADDER.findIndex((e) => e >= want);
  if (r < 0) r = SHADOW_LADDER.length - 1;
  if (r !== shadowRung) setShadowExtent(r);
}
scene.add(sun, sun.target);

// ── the sky of a moment (sky.js; only with ?moment) ─────────────────────
// It replaces, in the same units and the same roles: the visible dome (+ clouds + the sun's halo), the fog (the sky at the horizon),
// the mirror environment (x LIGHT_B.mirror), the diffuse light probe ((the lighting sky x SKY_GAIN x LIGHT_B.sky + the bounce) - the
// mirror sky), the ground's bounce (the moment's sun on the ground + its sky, x LIGHT_B.ground) and the sun's colour and strength.
let momentNow = null, momentTex = null;
// the city's lights at night (nightWindowsGLSL, below): compiled in once a moment lights the city; their radiance is a uniform
let nightLive = false, nightLiveHook = null;
// Light B's own sky and light, kept when the page opens without a moment, so the time of day can come back to it exactly (setTimeOfDay)
let LIGHT_B_SKY = null;
const NIGHT_W = { value: new THREE.Vector3() };
// the UT Tower's floodlights (floodTower, below): their radiance, and the config (null = off)
const FLOOD_K = { value: new THREE.Vector3() };
const TOWER_FLOOD = (() => {
  const F = LOOK.MOMENT.NIGHT.TOWER_FLOOD, cfg = params.get('towerlight') || (F && F.CONFIG);
  if (!F || cfg === 'off') return null;
  const col = (lv) => (cfg === 'white' || (cfg === 'white-orange-top' && lv === 'shaft') ? F.WHITE : F.ORANGE)[lv === 'cornice' ? 'shaft' : lv];
  return { F, col };
})();
let waterLight = [1, 1, 1];   // the light on level ground relative to Light B's, per channel (water.js: the lake's body follows it)
// The haze is the sky at the horizon seen through it, and that sky is not the same all round: after sunset the west glows and the
// north is grey-blue. One all-round mean as the haze's colour drew a bright pink line under a dark sky looking north at 17:40
// (2026-12-17). So with a moment the haze (and the dome below the level line) takes the horizon around where the camera looks,
// weighted cos^FOG_FOLLOW from its heading (LOOK.MOMENT.FOG_FOLLOW; 0 = the all-round mean). Updated when the heading changes.
let fogRing = null;
function followFog() {
  if (!fogRing) return false;
  const f = camera.getWorldDirection(new THREE.Vector3()), h = Math.hypot(f.x, f.z);
  if (h < 1e-4) return false;
  const x = f.x / h, z = f.z / h;
  if (Math.abs(x - fogRing.x) + Math.abs(z - fogRing.z) < 2e-3) return false;
  fogRing.x = x; fogRing.z = z;
  const c = [0, 0, 0], P = LOOK.MOMENT.FOG_FOLLOW;
  let W = 0;
  for (const [cx, cz, v] of fogRing.ring) { const w = Math.max(0, cx * x + cz * z) ** P; W += w; for (let k = 0; k < 3; k++) c[k] += v[k] * w; }
  const col = c.map((v) => (v / W) * fogRing.k);
  scene.fog.color.setRGB(...col, THREE.LinearSRGBColorSpace);
  const u = dome.material.uniforms && dome.material.uniforms.below;
  if (u) u.value.set(...col);
  return true;
}
// hz (the visible dome only): the sky's last hz (sine) above the horizon fades into the haze colour `below` (LOOK.MOMENT.HORIZON_MEET)
function momentUniforms(M, scale, below, glow) {
  const C = M.C, N = M.night, sMax = Math.max(...M.sunRGB, 1e-9);
  return {
    tab: { value: momentTex }, scale: { value: new THREE.Vector3(...scale) }, below: { value: new THREE.Vector3(...(below || [0, 0, 0])) },
    sunDir: { value: new THREE.Vector3(...M.sunDir) }, sunXZ: { value: new THREE.Vector2(...M.sunXZ) }, glow: { value: glow },
    sunColor: { value: new THREE.Vector3(...M.sunRGB.map((v) => (sMax > 1e-6 ? v / sMax : 0))) },
    cA: { value: new THREE.Vector4(C.ALT_M / C.SIZE_M, C.T, C.SOFT, C.MIN_SIN) },
    cB: { value: new THREE.Vector4(C.OFFSET[0] / C.SIZE_M, C.OFFSET[1] / C.SIZE_M, C.OCTAVES, 0) }, cH: { value: new THREE.Vector2(...C.HORIZON) },
    cSun: { value: new THREE.Vector3(...M.sunCloud) }, cK: { value: new THREE.Vector4(C.SUN, C.SILVER, C.G, C.AMBIENT) },
    cK2: { value: new THREE.Vector2(C.BASE_DARK, C.OPACITY) }, skyMean: { value: new THREE.Vector3(...M.skyMean) },
    nightK: { value: M.nightK }, nZen: { value: new THREE.Vector3(...N.ZENITH) }, nGlow: { value: new THREE.Vector3(...N.GLOW) }, nGS: { value: N.GLOW_SINE },
  };
}
const momentDefines = (below, hz) => ({ NPHI: SKY_TABLE.NPHI.toFixed(1), NEL: SKY_TABLE.NEL.toFixed(1), HAS_BELOW: below ? 1 : 0, ...(below && hz > 0 ? { HZ_MEET: hz.toFixed(5) } : {}) });
// A moment's sky material is REFRESHED in place when the slider moves (its uniforms take the new values): a new material each step,
// with the old one disposed, made three.js delete the program and compile it again, on the page's thread, at every step of a drag
// (2026-12-18: shader compiles were the largest part of a slider step). Returns false when the material cannot take the new moment.
function momentRefresh(mat, M, scale, below, glow, hz = 0) {
  if (!mat || mat.name !== 'v2-moment-sky' || JSON.stringify(mat.defines) !== JSON.stringify(momentDefines(below, hz))) return false;
  const u = momentUniforms(M, scale, below, glow);
  for (const k in u) { const d = mat.uniforms[k], v = u[k].value; if (v && typeof v === 'object' && !v.isTexture && d.value && d.value.copy) d.value.copy(v); else d.value = v; }
  return true;
}
function momentMaterial(M, scale, below, glow, hz = 0) {
  return new THREE.ShaderMaterial({
    name: 'v2-moment-sky',
    uniforms: momentUniforms(M, scale, below, glow),
    defines: momentDefines(below, hz),
    vertexShader: /* glsl */`
      varying vec3 vDir;
      void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */`
      uniform sampler2D tab; uniform vec3 scale, below, sunDir, sunColor, cSun, skyMean, nZen, nGlow; uniform vec2 sunXZ, cH, cK2;
      uniform vec4 cA, cB, cK; uniform float glow, nightK, nGS;
      varying vec3 vDir;
      const float V2PI = 3.141592653589793;
      ${cloudGLSL}
      ${nightGLSL}
      void main() {
        vec3 d = normalize(vDir);
        float h = length(d.xz);
        float cphi = h > 1e-5 ? clamp(dot(d.xz / h, sunXZ), -1.0, 1.0) : 1.0;
        vec2 uv = vec2(sqrt(acos(cphi) / V2PI), sqrt(asin(clamp(d.y, 0.0, 1.0)) / (0.5 * V2PI)));
        uv = uv * (vec2(NPHI, NEL) - 1.0) / vec2(NPHI, NEL) + 0.5 / vec2(NPHI, NEL);
        vec3 c = texture2D(tab, uv).rgb + v2night(d, nightK, nZen, nGlow, nGS);
        float den = v2cloud(d, cA, cB, cH);
        if (den > 0.0) {
          float mu = dot(d, sunDir), g = cK.z;
          float hg = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * mu, 1.5) / (4.0 * V2PI);
          vec3 cc = cSun * (cK.x + cK.y * hg) * (1.0 - cK2.x * den) + cK.w * skyMean;
          c = mix(c, cc, den * cK2.y);
        }
        c *= scale;
        #if HAS_BELOW
        if (d.y < -0.01) c = below;
        #endif
        #ifdef HZ_MEET
        c = mix(below, c, smoothstep(0.0, HZ_MEET, d.y));
        #endif
        float s = max(dot(d, normalize(sunDir)), 0.0);
        c += sunColor * glow * (pow(s, 24.0) * 0.5 + pow(s, 600.0) * 4.0);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
  });
}
// the sky in direction d, as one of the three uses sees it (JS, for the probe): 'light' | 'mirror'
// LOOK.MOMENT.NIGHT_SKY_SEEN at a sun elevation (deg): 1 above its first point, log-interpolated between points, its last value below
function nightSkySeen(el) {
  const T = LOOK.MOMENT.NIGHT_SKY_SEEN || [];
  if (!T.length || el >= T[0][0]) return 1;
  for (let i = 1; i < T.length; i++) if (el >= T[i][0]) { const t = (el - T[i - 1][0]) / (T[i][0] - T[i - 1][0]); return Math.exp(Math.log(T[i - 1][1]) * (1 - t) + Math.log(T[i][1]) * t); }
  return T[T.length - 1][1];
}
function applyMoment(spec, rawTab) {
  const M = buildMoment(spec, LOOK, ORIGIN, lin255, rawTab);
  M.tabFrom = rawTab ? 'worker' : 'page';
  momentNow = M;
  NIGHT_W.value.set(...M.night.WINDOWS.map((v, c) => v * M.lightsK * M.wb[c]));
  FLOOD_K.value.set(...M.wb.map((w) => w * M.lightsK * (TOWER_FLOOD ? TOWER_FLOOD.F.GAIN : 0)));
  if (M.lightsK > 0 && !nightLive) { nightLive = true; if (nightLiveHook) nightLiveHook(); }
  // the sky table -> a half-float texture (linear, so the dome interpolates it)
  const { NPHI, NEL } = SKY_TABLE, half = new Uint16Array(M.tab.length);
  for (let i = 0; i < half.length; i++) half[i] = THREE.DataUtils.toHalfFloat(Math.min(M.tab[i], 65000));
  if (momentTex && params.get('skyrefresh') !== '0' && momentTex.image.data.length === half.length) momentTex.image.data.set(half);   // (same texture: see momentRefresh)
  else {
    if (momentTex) momentTex.dispose();
    momentTex = new THREE.DataTexture(half, NPHI, NEL, THREE.RGBAFormat, THREE.HalfFloatType);
  }
  momentTex.minFilter = momentTex.magFilter = THREE.LinearFilter; momentTex.wrapS = momentTex.wrapT = THREE.ClampToEdgeWrapping;
  momentTex.needsUpdate = true;
  // the sun
  const sMax = Math.max(...M.sunRGB);
  if (sMax > 1e-6) sun.color.setRGB(...M.sunRGB.map((v) => v / sMax), THREE.LinearSRGBColorSpace);
  sun.intensity = sMax;
  sun.castShadow = sMax > 1e-6;
  // integrals over the sky (JS): the lighting sky's irradiance on a level surface, the fog colour (the sky just above the horizon, all round)
  const dirs = [], NT = 32, NP = 64;
  for (let j = 0; j < NT; j++) for (let i = 0; i < NP; i++) {
    const th = ((j + 0.5) / NT) * Math.PI, ph = ((i + 0.5) / NP) * 2 * Math.PI;
    dirs.push([Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph), Math.sin(th) * (Math.PI / NT) * ((2 * Math.PI) / NP)]);
  }
  let skyVals = dirs.map((d) => (d[1] >= -0.01 ? momentSky(M, [d[0], Math.max(d[1], 0), d[2]]) : null));
  const levelE = (vals) => { const E = [0, 0, 0]; dirs.forEach((d, k) => { if (d[1] > 0) for (let c = 0; c < 3; c++) E[c] += vals[k][c] * M.ref.LIGHT * d[1] * d[3]; }); return E; };
  // a real captured sky (sky-real.js) replaces the model sky in every use; the model only calibrates it (Light B's units)
  const R = REAL_SKY;
  if (R) {
    setAnisotropy(R, renderer);
    const sunAtEl = (el) => { const T = sunTransmittance(el, M.haze); return M.sunB.map((v, c) => (M.ref.T[c] > 0 ? (v * T[c]) / M.ref.T[c] : 0)); };
    placeRealSky(R, M, sunAtEl, M.ref.LIGHT, levelE(skyVals), M.exposure, LOOK.MOMENT.REAL.FIT_SLOPE_MAX);
    skyVals = dirs.map((d) => (d[1] >= -0.01 ? realAt(R, [d[0], Math.max(d[1], 0), d[2]]) : null));
  }
  // The LIGHT a real sky casts is the visible sky with Light B's own chroma relation: Light B lights with its sky stops x SKY_GAIN
  // (per channel), a much paler light than the deep blue it shows (a camera's sky is far more saturated than the sky's light). One
  // number s, fitted so that toward-grey(stops irradiance, s) has the colour of (stops x SKY_GAIN): the same s applied to a real sky
  // turns Light B's own sky into Light B's own light exactly, keeps white clouds white and a sunset's warm light warm.
  const sB = R ? lightDesat() : 1;
  const toLight = (v) => { if (sB === 1) return v.map((x) => x * M.ref.LIGHT); const l = 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; return v.map((x) => (l + LOOK.MOMENT.REAL.LIGHT_SAT * sB * (x - l)) * M.ref.LIGHT); };
  const lightVals = skyVals.map((v) => v && toLight(v));
  const skyAtM = R ? (d) => realAt(R, d) : (d) => momentSky(M, d);
  const Esky = levelE(lightVals.map((v) => v && v.map((x) => x / M.ref.LIGHT)));
  const sinEl = Math.max(0, Math.sin(THREE.MathUtils.degToRad(M.el)));
  const groundE = M.sunRGB.map((v, c) => v * sinEl + Esky[c]);
  const bounceM = groundE.map((e) => (LOOK.LIGHT_B.ground * e) / Math.PI);
  const groundEB = sunRGB.map((v, c) => v * Math.sin(THREE.MathUtils.degToRad(LOOK.MOMENT.REF.EL)) + Math.PI * 0.5 * (zenithAvg[c] + STOPS[3][1][c] * skyLightScale[c]));
  // a moment with no exposure of its own exposes like a phone camera (LOOK.MOMENT.AUTO_EXPOSURE; not with a real captured sky, whose
  // fit above has already used the exposure)
  if (M.spec.exposure == null && !R && LOOK.MOMENT.AUTO_EXPOSURE > 0) {
    const K = params.get('autoexpel') === '0' ? null : LOOK.MOMENT.AUTO_EXPOSURE_EL;   // ?autoexpel=0: the flat floor only (before 2026-12-18)
    let key = LOOK.MOMENT.AUTO_EXPOSURE;
    if (K && K.length && M.el > K[0][0]) {
      let rel = K[K.length - 1][1];
      for (let i = 1; i < K.length; i++) if (M.el <= K[i][0]) { const u = (M.el - K[i - 1][0]) / (K[i][0] - K[i - 1][0]); rel = Math.exp(Math.log(K[i - 1][1]) * (1 - u) + Math.log(K[i][1]) * u); break; }
      key = Math.max(key, rel * groundEB[1]);
    }
    M.exposure = Math.max(1, key / Math.max(groundE[1], 1e-9));
  }
  const groundMirror = LOOK.GROUND_MIRROR.map((v, c) => v * groundE[c] / groundEB[c]);
  waterLight = groundE.map((e, c) => e / groundEB[c]);
  // the sky as SEEN (the dome and the haze, which is the sky's colour at a distance) darkens after dusk; the light it casts above does
  // not, nor the mirror image (in three.js the environment also lights a wall's diffuse: dimmed, the walls went dark with the sky)
  // ...and by day the seen sky takes Light B's haze at REF (sky.js calibration SEEN, LOOK.MOMENT.DOME_HAZE_MATCH), faded out as the sun
  // goes down (DOME_HAZE_MATCH_EL)
  const dayK = THREE.MathUtils.smoothstep(M.el, ...LOOK.MOMENT.DOME_HAZE_MATCH_EL);
  const nightSeen = R || params.get('nightsky') === '0' ? 1 : nightSkySeen(M.el), seen = nightSeen * (R ? 1 : 1 + (M.ref.SEEN - 1) * dayK);
  M.skySeen = nightSeen; M.skyDay = seen / nightSeen;
  const fog = [0, 0, 0], ring = [];
  for (let i = 0; i < 64; i++) { const a = (i / 64) * 2 * Math.PI, s = skyAtM([Math.cos(a) * 0.9998, LOOK.MOMENT.REAL.FOG_SINE, Math.sin(a) * 0.9998]); ring.push([Math.cos(a), Math.sin(a), s]); for (let c = 0; c < 3; c++) fog[c] += s[c] / 64; }
  scene.fog.color.setRGB(...fog.map((v) => v * LOOK.SKY_DOME_GAIN * seen), THREE.LinearSRGBColorSpace);
  fogRing = LOOK.MOMENT.FOG_FOLLOW > 0 ? { ring, k: LOOK.SKY_DOME_GAIN * seen, x: NaN, z: NaN } : null;
  // the visible dome (its horizon below the level line = the fog), the mirror environment, the diffuse probe
  const old = dome.material, keep = (x) => LIGHT_B_SKY && (x === LIGHT_B_SKY.dome || x === LIGHT_B_SKY.env);
  const mat = R ? (sc, below, glow) => realMaterial(R, M, sc, below, glow) : (sc, below, glow, hz) => momentMaterial(M, sc, below, glow, hz);
  // the model sky's two materials are refreshed in place, not made anew (momentRefresh); ?skyrefresh=0 = new ones each time, as before
  const refresh = !R && !SKY_KEY && params.get('skyrefresh') !== '0';
  const domeArgs = [domeScale.map((v) => v * seen), fog.map((v) => v * LOOK.SKY_DOME_GAIN * seen), (R ? LOOK.MOMENT.REAL.DISC_GLOW : LOOK.MOMENT.SKY_GLOW) * LOOK.SKY_DOME_GAIN, +(params.get('hzmeet') ?? LOOK.MOMENT.HORIZON_MEET)];
  if (refresh && !keep(old) && momentRefresh(old, M, ...domeArgs)) dome.material = old;
  else if (refresh && keep(old) && momentRefresh(momentSpare, M, ...domeArgs)) { dome.material = momentSpare; momentSpare = null; }
  else {
    dome.material = SKY_KEY ? skyKeyMaterial() : mat(...domeArgs);
    if (!keep(old)) old.dispose();
  }
  if (scene.environment && !keep(scene.environment)) scene.environment.dispose();
  if (refresh) {
    if (!momentRefresh(envMoment, M, mirrorScale, groundMirror, 0)) { if (envMoment) envMoment.dispose(); envMoment = mat(mirrorScale, groundMirror, 0); }
    scene.environment = envFrom(envMoment, true);
  } else scene.environment = envFrom(mat(mirrorScale, groundMirror, 0));
  const sh = new THREE.SphericalHarmonics3(), basis = new Array(9).fill(0), v = new THREE.Vector3(), add = new THREE.Vector3();
  dirs.forEach((d, k) => {
    const S = skyVals[k];
    const L = S ? lightVals[k] : bounceM, Mi = S ? S.map((x) => x * LOOK.LIGHT_B.mirror) : groundMirror;
    THREE.SphericalHarmonics3.getBasisAt(v.set(d[0], d[1], d[2]), basis);
    add.set(Math.max(0, L[0] - Mi[0]), Math.max(0, L[1] - Mi[1]), Math.max(0, L[2] - Mi[2]));
    for (let b = 0; b < 9; b++) sh.coefficients[b].addScaledVector(add, basis[b] * d[3]);
  });
  diffuseProbe.sh.copy(sh);
  renderer.toneMappingExposure = LOOK.EXPOSURE * M.exposure;
  sun.shadow.needsUpdate = true;   // (the caller redraws: at load the frame loop is not set up yet)
  return { az: M.az, el: M.el, haze: M.haze, sunRGB: M.sunRGB, groundE, groundEB, bounce: bounceM, fog, cover: M.C.COVER, exposure: M.exposure, nightK: M.nightK,
    real: R ? { name: R.name, calib: R.calib, k: R.k, fit: R.fit, photo: !!R.photo, photoScale: R.photo ? R.photo.scale : null, Esky, lightSat: sB * LOOK.MOMENT.REAL.LIGHT_SAT } : null };
}
// Light B's sky -> light chroma relation (see applyMoment): s with grey(E) + s (E - grey(E)) ~ the colour of E x SKY_GAIN, over the stops' irradiance
let lightDesatS = null;
function lightDesat() {
  if (lightDesatS != null) return lightDesatS;
  const E = [0, 0, 0], Eg = [0, 0, 0], NT = 32, NP = 64;
  for (let j = 0; j < NT; j++) for (let i = 0; i < NP; i++) {
    const th = ((j + 0.5) / NT) * (Math.PI / 2), w = Math.cos(th) * Math.sin(th);
    const a = skyAt(Math.cos(th), [1, 1, 1]), b = skyAt(Math.cos(th), skyLightScale);
    for (let c = 0; c < 3; c++) { E[c] += a[c] * w; Eg[c] += b[c] * w; }
  }
  const lum = (v) => 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2], l = lum(E), t = Eg.map((v) => (v * l) / lum(Eg));
  let num = 0, den = 0; for (let c = 0; c < 3; c++) { num += (t[c] - l) * (E[c] - l); den += (E[c] - l) ** 2; }
  lightDesatS = den > 0 ? num / den : 1;
  return lightDesatS;
}
// ?skykey=1 (verification only): the visible dome drawn flat magenta, so a picture of the app shows exactly where it draws sky
const SKY_KEY = params.get('skykey') === '1';
function skyKeyMaterial() { return new THREE.MeshBasicMaterial({ color: 0xff00ff, side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false, toneMapped: false }); }
// the real sky (sky-real.js) as the dome / the mirror environment: the same roles and units as momentMaterial; glow = the sun's DISC
// only (the HDRI holds its own halo)
function realMaterial(R, M, scale, below, glow) {
  const sMax = Math.max(...M.sunRGB, 1e-9);
  return new THREE.ShaderMaterial({
    name: 'v2-real-sky',
    uniforms: {
      ...realSkyUniforms(R), scale: { value: new THREE.Vector3(...scale) }, below: { value: new THREE.Vector3(...(below || [0, 0, 0])) },
      sunDir: { value: new THREE.Vector3(...M.sunDir) }, glow: { value: M.el > 0 ? glow : 0 },
      sunColor: { value: new THREE.Vector3(...M.sunRGB.map((v) => (sMax > 1e-6 ? v / sMax : 0))) },
    },
    defines: { HAS_BELOW: below ? 1 : 0, ...(R.photo ? { R_PHOTO: 1 } : {}) },
    vertexShader: /* glsl */`
      varying vec3 vDir;
      void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */`
      uniform vec3 scale, below, sunDir, sunColor; uniform float glow;
      varying vec3 vDir;
      ${realSkyGLSL}
      void main() {
        vec3 d = normalize(vDir);
        vec3 c = v2real(d) * scale;
        #if HAS_BELOW
        if (d.y < -0.01) c = below;
        #endif
        float s = max(dot(d, normalize(sunDir)), 0.0);
        c += sunColor * glow * pow(s, 600.0) * 4.0;
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
  });
}
if (!MOMENT) LIGHT_B_SKY = { dome: dome.material, env: scene.environment, sh: diffuseProbe.sh.clone(), fog: scene.fog.color.clone(), sunColor: sun.color.clone(),
  sunI: sun.intensity, cast: sun.castShadow, exposure: renderer.toneMappingExposure, az: LOOK.SUN_AZIMUTH_DEG, el: LOOK.SUN_ELEVATION_DEG };
if (MOMENT) applyMoment(MOMENT);
if (params.get('sun') === '0') sun.intensity = 0;   // diagnosis: the indirect light alone

// The shadow map is drawn again only when it can change (QUALITY.SHADOW_CACHE). three.js's default redraws it on EVERY frame: every
// caster in the light's box (most of the city's triangles) drawn a second time into a 4096 x 4096 map, for a picture that is the
// same unless the light box moved (followShadow sets needsUpdate) or a caster changed. A caster change is caught generically, so a
// layer added later needs no hook: just before three.js would draw the shadow, a signature of every visible shadow-casting mesh
// (which mesh, its geometry and that geometry's version, its instance count and matrices, where it stands) is compared with the
// last one, and any difference redraws the map.
const SHADOW_CACHE = QUALITY.SHADOW_CACHE && params.get('shadowcache') !== '0';
sun.shadow.autoUpdate = !SHADOW_CACHE;
const shadowStats = { redraws: 0, frames: 0, sigMs: 0, waited: 0 };
// the wait between two redraws of the shadow map while the camera moves (the shadow-map wrapper below; ?shadowwait=0 turns it off)
const SHADOW_WAIT_MS = params.has('shadowwait') ? +params.get('shadowwait') : LOOK.SHADOW_MOVING_MIN_MS;
let shadowWaits = false, shadowMovingNow = false;
function casterSignature(root) {
  let a = 0x811c9dc5, b = 0;
  const mix = (v) => { a = Math.imul(a ^ (v | 0), 0x01000193); b = (b + Math.imul(v | 0, 0x9e3779b1)) | 0; };
  const visit = (o) => {
    if (!o.visible) return;
    if (o.castShadow && o.geometry) {
      const g = o.geometry, p = g.attributes.position, e = o.matrixWorld.elements;
      mix(o.id); mix(g.id); mix(p ? p.version : -1); mix(g.index ? g.index.version : -1); mix(g.drawRange.start); mix(Math.min(g.drawRange.count, 2e9));
      if (o.isInstancedMesh) { mix(o.count); mix(o.instanceMatrix.version); }
      mix(e[12] * 256); mix(e[13] * 256); mix(e[14] * 256); mix(e[0] * 4096); mix(e[5] * 4096); mix(e[10] * 4096);
    }
    const c = o.children;
    for (let i = 0; i < c.length; i++) visit(c[i]);
  };
  visit(root);
  return a + ':' + b;
}
// Casters whose shadow cannot reach anything on screen are left out of the shadow map (QUALITY.SHADOW_VIEW_CULL). A shadow on a
// visible point P comes from a caster point Q up the sun from P (P = Q - t * sunDir, P above the ground), so a caster whose
// bounding sphere, swept down the sun to the ground and widened by a margin for the shadow filter, misses the camera's view
// cannot shade any visible pixel. The test is conservative. It is one-sided, so turning the camera does not redraw the map on
// every frame: the map is redrawn when a caster the view NEEDS is not in it (or the box moved, or a caster changed); a caster in
// the map that the view no longer needs stays until the next redraw (it only shades what is off screen).
const SHADOW_VIEW_CULL = SHADOW_CACHE && (params.get('shadowcull') ? params.get('shadowcull') !== '0' : QUALITY.SHADOW_VIEW_CULL);
const viewFrustum = new THREE.Frustum(), viewPM = new THREE.Matrix4(), sweepBox = new THREE.Box3(), sweepS = new THREE.Sphere(), sweepEnd = new THREE.Vector3();
let inMap = new Set();            // the casters drawn into the map now
const needed = [], notNeeded = [];
// fills `needed` / `notNeeded` with the visible casters; true when a needed one is not in the map
function sortCasters(root, cam) {
  viewPM.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
  viewFrustum.setFromProjectionMatrix(viewPM, cam.coordinateSystem, cam.reversedDepth);
  const margin = (2 * shadowExtent / SHADOW_SIZE) * LOOK.SHADOW_VIEW_CULL_MARGIN_TEXELS;
  let missing = false;
  const visit = (o) => {
    if (!o.visible) return;
    if (o.castShadow && o.geometry) {
      let need = true;
      if (o.frustumCulled) {
        const g = o.geometry;
        if (o.isInstancedMesh) { if (!o.boundingSphere) o.computeBoundingSphere(); sweepS.copy(o.boundingSphere); }   // every instance
        else { if (!g.boundingSphere) g.computeBoundingSphere(); sweepS.copy(g.boundingSphere); }
        sweepS.applyMatrix4(o.matrixWorld);
        const r = sweepS.radius + margin, c = sweepS.center;
        const k = Math.max(0, c.y + r) / sunDir.y;              // down the sun until below the ground
        sweepEnd.copy(c).addScaledVector(sunDir, -k);
        sweepBox.min.set(Math.min(c.x, sweepEnd.x) - r, Math.min(c.y, sweepEnd.y) - r, Math.min(c.z, sweepEnd.z) - r);
        sweepBox.max.set(Math.max(c.x, sweepEnd.x) + r, Math.max(c.y, sweepEnd.y) + r, Math.max(c.z, sweepEnd.z) + r);
        need = viewFrustum.intersectsBox(sweepBox);
      }
      if (need) { needed.push(o); if (!inMap.has(o)) missing = true; } else notNeeded.push(o);
    }
    const ch = o.children;
    for (let i = 0; i < ch.length; i++) visit(ch[i]);
  };
  visit(root);
  return missing;
}
let shadowHold = false;
if (SHADOW_CACHE) {
  const drawShadows = renderer.shadowMap.render;
  let lastSig = '', lastShadowDraw = -1e9;
  renderer.shadowMap.render = function (lights, s, cam) {
    if (shadowHold) return;   // the water's mirror pass (water.js): the main pass's map is current
    if (s !== scene) return drawShadows.call(this, lights, s, cam);
    const t = performance.now();
    const sig = casterSignature(scene);
    if (sig !== lastSig) { lastSig = sig; sun.shadow.needsUpdate = true; }
    if (SHADOW_VIEW_CULL && sortCasters(scene, cam)) sun.shadow.needsUpdate = true;
    // IN MOTION the map is drawn again at most once in SHADOW_WAIT_MS. The sun and the buildings stand still, so a map that is a
    // quarter of a second old holds the same shadows; all a redraw adds is the strip the box moved over and a tile that came in or
    // changed its copy. Measured 2026-11-11 in the opening flight on the owner's Mac: the map was drawn again in about every second
    // frame (the box moves a step every 16 m, the tiles change copy along the way), and one redraw costs 5 to 28 ms of a 35 ms
    // frame. three.js keeps the old map's own matrix until the next redraw, so the old map stays in its place meanwhile. The
    // frame the camera stops on is drawn with a fresh map (frame(): shadowWaits).
    if (shadowWaits) sun.shadow.needsUpdate = true;
    shadowWaits = false;
    if (sun.shadow.needsUpdate && !sun.shadow.autoUpdate && shadowMovingNow && t - lastShadowDraw < SHADOW_WAIT_MS) { sun.shadow.needsUpdate = false; shadowWaits = true; shadowStats.waited++; }
    shadowStats.sigMs += performance.now() - t; shadowStats.frames++;
    const redraw = sun.shadow.needsUpdate || sun.shadow.autoUpdate;
    if (redraw) { shadowStats.redraws++; lastShadowDraw = t; }
    if (!redraw || !SHADOW_VIEW_CULL) { needed.length = 0; notNeeded.length = 0; drawShadows.call(this, lights, s, cam); if (redraw) bakeGroundLit(); return; }
    for (const o of notNeeded) o.castShadow = false;
    try { drawShadows.call(this, lights, s, cam); }
    finally {
      for (const o of notNeeded) o.castShadow = true;
      inMap = new Set(needed); shadowStats.culled = notNeeded.length; shadowStats.kept = needed.length;
      needed.length = 0; notNeeded.length = 0;
    }
    bakeGroundLit();
  };
} else if (GROUND_LIT) {
  const drawShadows = renderer.shadowMap.render;
  renderer.shadowMap.render = function (lights, s, cam) { drawShadows.call(this, lights, s, cam); if (s === scene) bakeGroundLit(); };
}
// The ground-lit map (GROUND_LIT, above): for each of its texels, the share of GROUND_LIT_DOWN^2 shadow-map texels whose ground point
// (y = 0) the sun reaches - the same depth test as the taps made (shadowBias included), at the ground's depth under each texel.
function bakeGroundLit() {
  if (!GROUND_LIT || !sun.shadow.map || !sun.shadow.map.depthTexture) return;
  const K = Math.max(1, LOOK.MOMENT.GROUND_LIT_DOWN | 0), n = Math.max(1, Math.round(SHADOW_SIZE / K));
  if (!groundLit.rt) {
    groundLit.rt = new THREE.WebGLRenderTarget(n, n, { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
    groundLit.rt.texture.name = 'v2 ground lit';
    const mat = new THREE.ShaderMaterial({
      name: 'v2-ground-lit-bake',
      uniforms: { uSM: { value: null }, uInv: { value: new THREE.Matrix4() }, uBias: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: /* glsl */`
        uniform sampler2DShadow uSM; uniform mat4 uInv; uniform float uBias; varying vec2 vUv;
        void main() {
          float lit = 0.0;
          for (int j = 0; j < ${K}; j++) for (int i = 0; i < ${K}; i++) {
            // a shadow-map texel's centre, and the depth (0..1) at which its light ray meets the ground
            vec2 st = vUv + (vec2(float(i), float(j)) + 0.5 - ${(K / 2).toFixed(1)}) / ${SHADOW_SIZE.toFixed(1)};
            float y0 = (uInv * vec4(st, 0.0, 1.0)).y, y1 = (uInv * vec4(st, 1.0, 1.0)).y, zg = y0 / (y0 - y1);
            lit += zg <= 1.0 ? texture(uSM, vec3(st, zg + uBias)) : 1.0;
          }
          lit /= ${(K * K).toFixed(1)};
          gl_FragColor = vec4(lit, lit, lit, 1.0);
        }`,
      depthTest: false, depthWrite: false,
    });
    groundLit.bake = { scene: new THREE.Scene(), cam: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), mat };
    const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); q.frustumCulled = false; groundLit.bake.scene.add(q);
  }
  const { scene: bs, cam: bc, mat } = groundLit.bake;
  mat.uniforms.uSM.value = sun.shadow.map.depthTexture;
  mat.uniforms.uInv.value.copy(sun.shadow.matrix).invert();   // shadow uv/depth -> world (orthographic: affine)
  mat.uniforms.uBias.value = sun.shadow.bias;
  const rt0 = renderer.getRenderTarget(), face0 = renderer.getActiveCubeFace(), mip0 = renderer.getActiveMipmapLevel(), auto = renderer.autoClear, sh = renderer.shadowMap.autoUpdate;
  renderer.shadowMap.autoUpdate = false; renderer.autoClear = false;
  renderer.setRenderTarget(groundLit.rt);
  const real = renderer.shadowMap.enabled; renderer.shadowMap.enabled = false;
  renderer.render(bs, bc);
  renderer.shadowMap.enabled = real;
  renderer.setRenderTarget(rt0, face0, mip0);   // (a cube camera draws its six faces through here: keep its face)
  renderer.autoClear = auto; renderer.shadowMap.autoUpdate = sh;
  groundLit.bakes++;
}
if (LOOK.HEMI_INTENSITY > 0) scene.add(new THREE.HemisphereLight(LOOK.HEMI_SKY, LOOK.HEMI_GROUND, LOOK.HEMI_INTENSITY));

const SUN_DISTANCE_M = 1500;   // the shadow camera stands this far up the sun from the target (covers the tallest tower in the largest box)
const lightF = sunDir.clone().negate(), lightR = new THREE.Vector3().crossVectors(lightF, new THREE.Vector3(0, 1, 0)).normalize();
const lightU = new THREE.Vector3().crossVectors(lightR, lightF).normalize();
let shadowKey = '';
// in motion the box may move in bigger steps (LOOK.SHADOW_STEP_TEXELS_MOVING, ?shadowmove=N texels): fewer redraws of the map while
// the camera travels; the moment it stops the box is placed on the still step again, so a still is the same picture
const SHADOW_MOVE_MULT = Math.max(1, Math.round((+params.get('shadowmove') || LOOK.SHADOW_STEP_TEXELS_MOVING) / LOOK.SHADOW_STEP_TEXELS));
function followShadow(moving = false) {
  fitShadow();
  // Move the shadow box in whole steps measured in the light's own axes, so every shadow texel stays where it was.
  const t = shadowFocus(), step = moving ? shadowStep * SHADOW_MOVE_MULT : shadowStep;
  const a = Math.round(t.dot(lightR) / step) * step, b = Math.round(t.dot(lightU) / step) * step;
  const key = a + ',' + b;
  if (key === shadowKey) return;
  shadowKey = key;
  const c = lightR.clone().multiplyScalar(a).addScaledVector(lightU, b);
  // put the centre back on the ground plane along the light's view direction
  const k = -c.y / lightF.y; c.addScaledVector(lightF, k);
  sun.target.position.copy(c);
  sun.position.copy(c).addScaledVector(sunDir, SUN_DISTANCE_M);
  sun.target.updateMatrixWorld();
  sun.shadow.needsUpdate = true;
}

// the sun's direction changed inside the page (setTimeOfDay): the sky's sunDir, the shadow box's axes, and the box placed again
function aimSun(az, el) {
  LOOK.SUN_AZIMUTH_DEG = az; LOOK.SUN_ELEVATION_DEG = el;
  const a = THREE.MathUtils.degToRad(az), e = THREE.MathUtils.degToRad(el);
  sunDir.set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)).normalize();
  lightF.copy(sunDir).negate(); lightR.crossVectors(lightF, new THREE.Vector3(0, 1, 0)).normalize(); lightU.crossVectors(lightR, lightF).normalize();
  shadowKey = ''; followShadow();
}

// ── ground layers: flat, painted in order (no depth write, so nothing on the ground can z-fight) ──
const ORDER = { GROUND: 0, ROADS: 1, SIDEWALKS: 2, ROUTE: 3 };
// the ground reaches past the far plane in every direction the camera can look from inside VIEW.BOUNDS: its edge is never seen
const ground = new THREE.Mesh(new THREE.PlaneGeometry(VIEW.FAR_M * 2 + 6000, VIEW.FAR_M * 2 + 6000).rotateX(-Math.PI / 2),
  new THREE.MeshStandardMaterial({ color: LOOK.GROUND, roughness: 1, metalness: 0, depthWrite: false }));
ground.position.set(0, 0, 1000);
ground.receiveShadow = true; ground.renderOrder = ORDER.GROUND;
scene.add(ground);

const flatMaterial = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, depthWrite: false });
const buildingMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: LOOK.BUILDING_ROUGHNESS, metalness: 0 });
// The plain buildings' facades (LOOK.FACADE): windows and slab lines from each wall's [bay, storey] coordinates, box-filtered
// over the pixel's footprint so they are sharp close up and their exact average far away (rule 15: no flicker, and not a blur).
// A plain building whose Blender model is arriving first fades into the haze (attribute hz, 0..1: tiles.js FADE), so the model
// that replaces it can come out of the haze instead of popping in.
const FACADES = LOOK.FACADE.ON && params.get('facades') !== '0';
buildingMaterial.onBeforeCompile = (sh) => {
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float hz;\nvarying float vHz;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHz = hz;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vHz;')
    .replace('#include <fog_fragment>', '#include <fog_fragment>\n#ifdef USE_FOG\n  gl_FragColor.rgb = mix(gl_FragColor.rgb, hazeC, vHz);\n#endif');
  if (FACADES) facadeShader(sh);
  if (nightLive) { sh.uniforms.v2NightW = NIGHT_W; sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 v2NightW;'); }
};
buildingMaterial.customProgramCacheKey = () => 'v2-buildings' + (FACADES ? '-facades' : '') + (nightLive ? '-night' : '');
// After dusk under a moment (first pass): a share of the windows lit (LOOK.MOMENT.NIGHT), one random choice per window cell, faded to
// the lit share as the cell nears the pixel's footprint (the facade's own FADE_PX), so far walls glow evenly instead of flickering.
// The lit/dark choice is BOX FILTERED over the pixel's footprint (LOOK.FACADE.NIGHT_BOX): the share of the footprint that falls in
// each of the (at most) 2 x 2 cells it touches, times that cell's choice. A pixel's value is then the true mean of what it covers, so
// the pattern can stay until a cell is about one pixel (NIGHT_BOX_FADE_PX) without sparkling. Point-sampled, as before, it had to fade
// to the mean share at 2-4 pixels a cell (NIGHT_FADE_PX), and at the Lady Bird Lake camera every tower past ~1.5 km then drew as one
// even cream block at dusk. ?nightbox=0 = the point-sampled cells and the old fade; ?nightboxfade=a,b overrides the fade.
const NIGHT_BOX = params.get('nightbox') !== '0' && LOOK.FACADE.NIGHT_BOX;
// the Blender glass's lit band of each storey takes the plain windows' filter (pulseF, LOOK.FACADE.FADE_PX); ?nightband=box = the old
// box with its early fade (NIGHT_FADE_PX), under which every far glass tower's lit floors ran together into blocks
const NIGHT_BAND_TENT = params.get('nightband') !== 'box';
const NIGHT_BOX_FADE = (() => {
  const q = (params.get('nightboxfade') || '').split(',').map(Number);
  return q.length === 2 && q.every((v) => isFinite(v) && v > 0) && q[0] < q[1] ? q : LOOK.FACADE.NIGHT_BOX_FADE_PX;
})();
// The windows' radiance is a uniform (NIGHT_W: NIGHT.WINDOWS x lightsK x the white balance, set by applyMoment), so the time of day
// can change inside the page without a new program. The code is compiled in only once a moment has lit the city (nightLive): by
// day, with no moment, the facades cost what they did.
function nightWindowsGLSL(pos, width, offset, cover, f) {
  if (!nightLive) return '';
  const N = momentNow ? momentNow.night : LOOK.MOMENT.NIGHT;
  // lit or dark is decided per unit of UNIT_BAYS windows (an apartment or an office bay, never one pane), at a share that each
  // floor shifts by up to +-FLOOR_BIAS over a run of FLOOR_RUN_BAYS (docs/night-reference-package.md, rule 1)
  const lit = (c) => `step(1.0 - clamp(${f(N.LIT_SHARE)} + ${f(N.FLOOR_BIAS)} * (2.0 * fract(sin(dot(vec2(floor(${c}.x / ${f(N.FLOOR_RUN_BAYS)}), ${c}.y), vec2(39.3468, 11.1351))) * 24634.6345) - 1.0), 0.0, 1.0), fract(sin(dot(vec2(floor(${c}.x / ${f(N.UNIT_BAYS)}), ${c}.y), vec2(12.9898, 78.233))) * 43758.5453))`;
  const fade = NIGHT_BOX ? NIGHT_BOX_FADE : LOOK.FACADE.NIGHT_FADE_PX;
  return `
  {
    vec2 v2p = ${pos}, v2fw = ${width}, v2o = ${offset};
    float v2lit;
    ${NIGHT_BOX ? `// the footprint [p - w/2, p + w/2] per axis (w <= 1: at most two cells), and the share of it in the lower cell
    vec2 v2bw = clamp(v2fw, 1e-4, 1.0), v2lo = v2p - 0.5 * v2bw, v2i = floor(v2lo);
    vec2 v2a = clamp((v2i + 1.0 - v2lo) / v2bw, 0.0, 1.0);
    vec2 v2c00 = v2i + v2o, v2c10 = v2c00 + vec2(1.0, 0.0), v2c01 = v2c00 + vec2(0.0, 1.0), v2c11 = v2c00 + vec2(1.0, 1.0);
    v2lit = mix(mix(${lit('v2c00')}, ${lit('v2c10')}, 1.0 - v2a.x), mix(${lit('v2c01')}, ${lit('v2c11')}, 1.0 - v2a.x), 1.0 - v2a.y);`
    : `vec2 v2c00 = floor(v2p) + v2o;
    v2lit = ${lit('v2c00')};`}
    v2lit = mix(v2lit, ${f(N.LIT_SHARE)}, smoothstep(${f(fade[0])}, ${f(fade[1])}, max(v2fw.x, v2fw.y)));
    totalEmissiveRadiance += v2NightW * ${cover} * v2lit;
  }`;
}
// ...and the Blender tiles' glass (material extras v2_kind "glass"): a cell of NIGHT.CELL_M (storey x bay) on the wall, from the
// world position (no per-pane ids in the merged tiles yet). Only the cell's vision band (NIGHT.GLASS_VISION: sill, height, as shares
// of the storey) can be lit: a curtain wall is glass over its floor slabs too, and with the whole cell lit every glass tower at dusk
// drew as one even white block (2026-12-16, The Independent and The Republic at the Lady Bird Lake camera). The band is filtered
// over the pixel as the plain windows are (pulseF) and fades to its share at about a pixel a storey, so it cannot flicker.
// ?nightvision=sill,height overrides it (?nightvision=0,1 = the whole cell, as before).
const GLASS_VISION = (() => {
  const q = (params.get('nightvision') || '').split(',').map(Number);
  return q.length === 2 && q.every((v) => isFinite(v) && v >= 0) && q[0] + q[1] <= 1 ? q : LOOK.MOMENT.NIGHT.GLASS_VISION;
})();
// The dark window glass (v2_kind "darkpane": panes near-black in the daytime photograph, CLAUDE.md "Light B") has rooms behind it
// as well: without it every tower glazed in dark glass (The Austonian and its neighbours) stayed black at dusk. ?nightdark=0 = glass only.
const NIGHT_DARKPANE = params.get('nightdark') !== '0';
function nightGlass(obj) {
  if (!nightLive) return;
  obj.traverse((o) => {
    if (!o.isMesh) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (!m || m.userData.v2Night || !(m.userData.v2_kind === 'glass' || /^glass/.test(m.name || '') || (NIGHT_DARKPANE && m.userData.v2_kind === 'darkpane'))) continue;
      m.userData.v2Night = true;
      const NN = momentNow ? momentNow.night : LOOK.MOMENT.NIGHT;
      const prev = m.onBeforeCompile, C = NN.CELL_M, f = (v) => v.toFixed(5);
      const [va, vb] = [GLASS_VISION[0], GLASS_VISION[0] + GLASS_VISION[1]], NF = LOOK.FACADE.NIGHT_FADE_PX, WNY = params.get('glasswall') === '0' ? [2, 3] : NN.GLASS_WALL_NY || [2, 3];   // ?glasswall=0: glass roofs lit too, as before
      m.onBeforeCompile = (sh, r) => {
        prev && prev.call(m, sh, r);
        sh.uniforms.v2NightW = NIGHT_W;
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nuniform vec3 v2NightW;${NIGHT_BAND_TENT ? '\n' + pulseGLSL() : ''}`);
        sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_begin>', `
  {
    vec3 v2wp = cameraPosition + ( vec4( -vViewPosition, 0.0 ) * viewMatrix ).xyz;
    vec2 v2c = vec2( ( v2wp.x + v2wp.z ) / ${f(C[1])}, v2wp.y / ${f(C[0])} );
    vec2 v2w = fwidth( v2c );
    ${NIGHT_BAND_TENT ? `// the vision band [${f(va)}, ${f(vb)}] of each storey, filtered as the plain buildings' windows are (pulseF): it stays until
    // a storey is about 1.2 pixels, so lit floors far away still read as floors with dark slabs between them
    float v2vis = pulseF(v2c.y, max(v2w.y, 1e-4), ${f(va)}, ${f(vb)});` : `// the vision band [${f(va)}, ${f(vb)}] of each storey, box filtered over the pixel's height: (I(y + w/2) - I(y - w/2)) / w with
    // I(x) = floor(x) (b - a) + clamp(fract(x), a, b) - a, faded to its share at 2-4 pixels a storey (?nightband=box, as before)
    float v2bw = max(v2w.y, 1e-4), v2y0 = v2c.y - 0.5 * v2bw, v2y1 = v2c.y + 0.5 * v2bw;
    float v2vis = (floor(v2y1) * ${f(vb - va)} + clamp(fract(v2y1), ${f(va)}, ${f(vb)}) - floor(v2y0) * ${f(vb - va)} - clamp(fract(v2y0), ${f(va)}, ${f(vb)})) / v2bw;
    v2vis = mix(v2vis, ${f(vb - va)}, smoothstep(${f(NF[0])}, ${f(NF[1])}, v2w.y));`}
    v2vis *= 1.0 - smoothstep(${f(WNY[0])}, ${f(WNY[1])}, abs(inverseTransformDirection(normal, viewMatrix).y));${nightWindowsGLSL('v2c', 'v2w', 'vec2(0.0)', 'v2vis', f)}
  }
#include <lights_fragment_begin>`);
      };
      const key = m.customProgramCacheKey ? m.customProgramCacheKey.bind(m) : () => '';
      m.customProgramCacheKey = () => key() + '|v2-night' + GLASS_VISION.join(',') + (NIGHT_BAND_TENT ? 't' : 'b');
      m.needsUpdate = true;
    }
  });
}
// The UT Tower's floodlights (LOOK.MOMENT.NIGHT.TOWER_FLOOD): every opaque surface of the tile that holds the Tower takes a wash by
// height inside R_M of its centre and above the Main Building's roof, in light of the level it is on; FLOOD_K = lightsK x GAIN x the
// white balance (applyMoment). Compiled in with the other night code (nightLive), on the full model and on the far copy.
// (FLOOD_K and TOWER_FLOOD are defined beside NIGHT_W: a page opened with ?moment= runs applyMoment before this point.)
let towerAt = null;   // the Tower's centre in the scene (x, z), from the tiles' manifest
// The scan for the Tower's box, a slice of TOWER_SCAN points a call; next() is true when it is done (towerAt.box set, or nothing that
// tall). It reads every point of the tile: ~35-55 ms on the desk, and in the night code it ran inside the first slider hover (s64).
// So it is run ahead, in the page's idle time once the Tower's tile is in the scene (towerAhead); the night code finds the box made.
// ?towerahead=0 = scanned in the night code, as before.
const TOWER_SCAN = 50000;
function towerScan(obj) {
  const F = TOWER_FLOOD.F, v = new THREE.Vector3(), lo = [1e9, 1e9], hi = [-1e9, -1e9], meshes = [];
  obj.updateMatrixWorld(true);
  obj.traverse((o) => { if (o.isMesh) meshes.push(o); });
  let m = 0, i = 0;
  return { next() {
    for (let n = 0; m < meshes.length && n < TOWER_SCAN; n++) {
      const o = meshes[m], a = o.geometry.attributes.position;
      if (i >= a.count) { m++; i = 0; continue; }
      v.fromBufferAttribute(a, i++).applyMatrix4(o.matrixWorld);
      if (v.y > F.FIND_M) { lo[0] = Math.min(lo[0], v.x); lo[1] = Math.min(lo[1], v.z); hi[0] = Math.max(hi[0], v.x); hi[1] = Math.max(hi[1], v.z); }
    }
    if (m < meshes.length) return false;
    if (hi[0] >= lo[0] && !towerAt.box) towerAt.box = [lo[0] - F.PAD_M, lo[1] - F.PAD_M, hi[0] + F.PAD_M, hi[1] + F.PAD_M];
    return true;
  } };
}
function towerAhead(def, s) {
  if (!TOWER_FLOOD || !towerAt || towerAt.box || towerAt.ahead || !def || def.id !== towerAt.tile || params.get('towerahead') === '0') return;
  towerAt.ahead = true;
  const idle = window.requestIdleCallback || ((f) => setTimeout(() => f({ timeRemaining: () => 8 }), 50));
  let scan = null, wait = 0;
  const go = (d) => {
    if (towerAt.box) return;
    // from the full model (the night code's choice, and the far copy's box is ~0.3 m off), once it is in the scene: its matrix is
    // final then. A tile seen only as a far copy stops after ~30 tries: the next prepare of the Tower's tile tries again.
    const obj = s && s.full;
    if (!obj || !obj.parent) { if (++wait > 30) towerAt.ahead = false; else idle(go, { timeout: 2000 }); return; }
    scan ||= towerScan(obj);
    while (d.timeRemaining() > 2) if (scan.next()) return;
    idle(go, { timeout: 2000 });
  };
  idle(go, { timeout: 2000 });
}
function floodTower(obj, def) {
  if (!nightLive || !TOWER_FLOOD || !towerAt || !def || def.id !== towerAt.tile) return;
  const { F, col } = TOWER_FLOOD, f = (v) => v.toFixed(5), lin = (c) => lin255(c).map(f).join(', ');
  // where the Tower stands: the box of the tile's geometry above FIND_M (only the Tower is that tall; the manifest's point is the
  // centre of the whole Main Building outline, 27 m off), + PAD_M
  if (!towerAt.box) { const scan = towerScan(obj); while (!scan.next()) ; }
  if (!towerAt.box) return;
  const B = towerAt.box;
  const order = ['shaft', 'cornice', 'deck', 'belfry', 'cap'];
  // the wash at height y on each level: floor + (1 - floor) x exp(-(y - from) / falloff), x gain, in that level's colour
  const glsl = order.map((lv, i) => {
    const [z0, L, fl, g] = F.LEVELS[lv], top = i + 1 < order.length ? F.LEVELS[order[i + 1]][0] : 1e4;
    return `if (v2fy >= ${f(z0)} && v2fy < ${f(top)}) v2fl = vec3(${lin(col(lv))}) * ${f(g)} * (${f(fl)} + ${f(1 - fl)} * exp(-(v2fy - ${f(z0)}) / ${f(L)}));`;
  }).join('\n    else ');
  obj.traverse((o) => {
    if (!o.isMesh) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (!m || m.userData.v2Flood || m.transparent || m.userData.v2_kind === 'glass' || /^glass/.test(m.name || '')) continue;
      m.userData.v2Flood = true;
      const prev = m.onBeforeCompile;
      m.onBeforeCompile = (sh, r) => {
        prev && prev.call(m, sh, r);
        sh.uniforms.v2FloodK = FLOOD_K;
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 v2FloodK;\n#define V2_FAR_EMIT')
          .replace('#include <lights_fragment_begin>', `
  {
    vec3 v2fp = cameraPosition + ( vec4( -vViewPosition, 0.0 ) * viewMatrix ).xyz;
    float v2fy = v2fp.y;
    vec3 v2fl = vec3(0.0);
    if (all(greaterThan(v2fp.xz, vec2(${f(B[0])}, ${f(B[1])}))) && all(lessThan(v2fp.xz, vec2(${f(B[2])}, ${f(B[3])}))) && v2fy > ${f(F.ROOF_M)}) {
    ${glsl}
    }
    totalEmissiveRadiance += diffuseColor.rgb * v2fl * v2FloodK;
  }
#include <lights_fragment_begin>`);
      };
      const key = m.customProgramCacheKey ? m.customProgramCacheKey.bind(m) : () => '';
      m.customProgramCacheKey = () => key() + '|v2-flood' + (params.get('towerlight') || F.CONFIG);
      m.needsUpdate = true;
    }
  });
}
// a moment that lights the city after load: the plain buildings' program and every loaded tile's glass take the lights in (once)
nightLiveHook = () => { buildingMaterial.needsUpdate = true; nightGlass(scene); if (tiles) for (const s of tiles.tiles.values()) for (const o of [s.full, s.far]) if (o) floodTower(o, s.def); dirty = true; };
// The evening's programs are built as soon as a visitor reaches for the time-of-day slider (pointer over it, a touch, the keyboard),
// not when the drag gets there. Two changes give every lit material in the city a new program: the lit windows (nightLive) and the
// sun going below the horizon (sun.castShadow off: three.js's program differs with and without the sun's shadow). Built on the way,
// they held the page for 0.5-1.6 s as a drag crossed sundown (2026-12-18). Here both are compiled in parallel by the driver
// (renderer.compileAsync, once with the sun's shadow and once without; three.js keeps both on each material) while the canvas keeps
// its last picture (nightHold). Until lightsK > 0 the windows add zero (NIGHT_W = 0): the picture is the same pixels.
// ?nightpre=0 = built on the way, as before.
// Only what is on screen is built ahead (2026-12-18, s60): renderer.compile walks EVERY mesh in the scene, shown or not, so the whole
// scene was ~90 programs (the loaded tiles off screen, the far copies hidden behind their full models, ...) where the view draws ~20.
// On a phone, where the touch and the drag come together, that froze the picture for 4-6 s here at the start of the drag. A mesh
// that comes on screen later builds its evening program when it is first drawn, as every program did before. ?nightpre=all = the
// whole scene, as before.
const preFrustum = new THREE.Frustum(), prePM = new THREE.Matrix4();
function onScreen(root, cam) {
  prePM.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
  preFrustum.setFromProjectionMatrix(prePM, cam.coordinateSystem, cam.reversedDepth);
  const list = [];
  // shown, or hidden by day and shown by the evening (userData.evening: the street lights). Not every hidden one: the far copies
  // hidden in view alone were ~70 programs.
  const visit = (o) => {
    if (!o.visible && !o.userData.evening) return;
    if ((o.isMesh || o.isPoints || o.isLine || o.isSprite) && o.material && (!o.frustumCulled || preFrustum.intersectsObject(o))) list.push(o);
    for (const c of o.children) visit(c);
  };
  visit(root);
  // renderer.compile(root, cam, scene) reads only these two from `root`; the lights come from `scene`
  return { traverse: (f) => list.forEach(f), traverseVisible: () => {} };
}
let nightHold = false;
function precompileNight() {
  const pre = params.get('nightpre');
  if (nightLive || pre === '0') return;
  nightLive = true; nightLiveHook();
  nightHold = true;
  const done = () => { nightHold = false; dirty = true; };
  // three steps, each its own task (one block of ~360 ms here before): the city with the sun's shadow, without it, and the moment
  // sky's two materials (the dome, the mirror environment; kept for applyMoment: momentSpare) with sky.js's one-time calibration
  const step = (f) => new Promise((ok) => setTimeout(() => { try { Promise.resolve(f()).then(ok, ok); } catch (e) { ok(); } }, 0));
  // The city in small pieces (2026-12-18, s62): one compileAsync over the ~50 on-screen materials of the desk view built every program's
  // source and handed it to the driver in ONE task, a 140-170 ms block of the page right as the mouse reached the slider (a phone:
  // 220 ms). Now PRE_CHUNK materials a task, each piece's promise collected, not waited for before the next piece, so the driver still
  // links them in parallel. Desk, longest block 140-170 -> 0-50 ms; the picture is held 1.1 s (all at once 0.8 s; pieces of 4: 2 s).
  // ?prechunk=0 = the whole list in one task, as before.
  const PRE_CHUNK = +(params.get('prechunk') ?? 8);
  const city = (c) => () => {
    if (pre === 'all' || !PRE_CHUNK) { const cast = sun.castShadow; sun.castShadow = c; scene.updateMatrixWorld();
      const j = pre === 'all' ? renderer.compileAsync(scene, camera) : renderer.compileAsync(onScreen(scene, camera), camera, scene); sun.castShadow = cast; return j; }
    scene.updateMatrixWorld();
    const pieces = [], seen = new Map();
    onScreen(scene, camera).traverse((o) => { for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (!seen.has(m)) { seen.set(m, seen.size); const k = Math.floor(seen.get(m) / PRE_CHUNK); (pieces[k] ||= new Set()).add(o); } else pieces[Math.floor(seen.get(m) / PRE_CHUNK)].add(o); } });
    const jobs = [];
    return pieces.reduce((q, set) => q.then(() => step(() => { const cast = sun.castShadow; sun.castShadow = c;
      const list = [...set]; jobs.push(renderer.compileAsync({ traverse: (f) => list.forEach(f), traverseVisible: () => {} }, camera, scene)); sun.castShadow = cast; })),
    Promise.resolve()).then(() => Promise.all(jobs));
  };
  const skies = () => {
    if (REAL_SKY || SKY_KEY || params.get('skyrefresh') === '0') return null;
    const Mw = buildMoment({ az: LOOK.SUN_AZIMUTH_DEG, el: 0 }, LOOK, ORIGIN, lin255, new Float32Array(SKY_TABLE.NPHI * SKY_TABLE.NEL * 4));
    const z = [0, 0, 0];
    // each where it is drawn (a program differs with the scene's fog and the target's tone mapping): the environment through envFrom
    // (its picture thrown away), the dome in the scene
    if (!envMoment) envMoment = momentMaterial(Mw, z, z, 0);
    envFrom(envMoment, true).dispose();
    momentSpare = momentMaterial(Mw, z, z, 0, +(params.get('hzmeet') ?? LOOK.MOMENT.HORIZON_MEET));
    const was = dome.material; dome.material = momentSpare;
    const j = pre === 'all' ? renderer.compileAsync(scene, camera) : renderer.compileAsync(dome, camera, scene);
    dome.material = was;
    return j;
  };
  // three.js reads a new program's uniform and attribute places from the driver the first time it is drawn: for the ~56 evening
  // programs that was one ~50 ms block in the first picture after the hold (desk, 2026-12-18, s63; a plain frame is ~10 ms). Read
  // here, PRE_CHUNK programs a task. ?pretouch=0 = left to the first draw, as before.
  const touch = () => {
    if (params.get('pretouch') === '0' || !PRE_CHUNK) return null;
    const progs = renderer.info.programs.slice();
    let q = Promise.resolve();
    for (let i = 0; i < progs.length; i += PRE_CHUNK) {
      const part = progs.slice(i, i + PRE_CHUNK);
      q = q.then(() => step(() => { for (const p of part) { p.getUniforms(); p.getAttributes(); } }));
    }
    return q;
  };
  step(city(sun.castShadow)).then(() => step(city(!sun.castShadow))).then(() => step(skies)).then(touch).then(done, done);
  setTimeout(done, 4000);   // (never hold the picture longer than this)
}
// The facade pattern's filter, shared by the plain buildings' windows and the Blender glass's lit storeys at night:
// pulseF(x, w, a, b) = the pulses [a, b] of a pattern with period 1, filtered over a footprint w and faded to their share b - a
// where the pattern nears a pixel (LOOK.FACADE.FADE_PX)
function pulseGLSL() {
  const F = LOOK.FACADE, f = (v) => v.toFixed(5);
  return `// the share of [x - w/2, x + w/2] that lies inside the pulses [a, b] of a pattern with period 1 (an exact box filter)
float pulseI(float x, float a, float b) { return floor(x) * (b - a) + clamp(fract(x), a, b) - a; }
${F.TENT ? `// ...and its integral, for a TENT filter (a box filtered once more): the pattern's fine harmonics, the ones that beat with the
// pixel grid, are cut far harder than by a box, so the windows can stay until a bay is nearly one pixel (LOOK.FACADE.TENT).
float pulseII(float x, float a, float b) {
  float n = floor(x), f = x - n, D = b - a;
  float g = f < a ? 0.0 : (f < b ? 0.5 * (f - a) * (f - a) : 0.5 * D * D + D * (f - b));
  return D * n * (n - 1.0) * 0.5 + n * (0.5 * D * D + D * (1.0 - b)) + n * D * f + g;
}
float pulseF(float x, float w, float a, float b) {
  // the tent's half width: ${f(F.TENT_NEAR)} pixel where a bay is many pixels (an edge as crisp as the box's), ${f(F.TENT)} pixel where the pattern is fine
  float h = clamp(w * mix(${f(F.TENT_NEAR)}, ${f(F.TENT)}, smoothstep(${f(F.TENT_FROM[0])}, ${f(F.TENT_FROM[1])}, w)), 1e-3, 1.0);
  float xm = fract(x) + 1.0;          // (one period up from zero: the integral's numbers stay small)
  float k = (pulseII(xm + h, a, b) - 2.0 * pulseII(xm, a, b) + pulseII(xm - h, a, b)) / (h * h);
  return mix(k, b - a, smoothstep(${f(F.FADE_PX[0])}, ${f(F.FADE_PX[1])}, w));
}` : `float pulseF(float x, float w, float a, float b) {
  w = max(w, 1e-4);
  float k = (pulseI(x + 0.5 * w, a, b) - pulseI(x - 0.5 * w, a, b)) / w;
  return mix(k, b - a, smoothstep(${f(F.FADE_PX[0])}, ${f(F.FADE_PX[1])}, w));
}`}`;
}
function facadeShader(sh) {
  const F = LOOK.FACADE, glass = new THREE.Color(F.GLASS);
  const f = (v) => v.toFixed(5);
  {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 fac;\nvarying vec2 vFac;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFac = fac;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec2 vFac;
${pulseGLSL()}`).replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
if (vFac.x >= 0.0) {
  float cls = floor(vFac.x / 1000.0);
  vec2 fc = vec2(vFac.x - cls * 1000.0, vFac.y);
  vec2 w = fwidth(fc);
  vec3 win3 = ${F.STOREYS.map((c, i) => `cls < ${i}.5 ? vec3(${f(c[2])}, ${f(c[3])}, ${f(c[4])}) :`).join(' ')} vec3(0.5);
  float wx = pulseF(fc.x, w.x, 0.5 - 0.5 * win3.x, 0.5 + 0.5 * win3.x);
  float wy = pulseF(fc.y, w.y, win3.z, win3.z + win3.y);
  float win = wx * wy;
  float band = ${F.BAND > 0 ? `pulseF(fc.y, w.y, 0.0, ${f(F.BAND)})` : '0.0'};
  diffuseColor.rgb *= mix(1.0, ${f(F.BAND_SHADE)}, band * (1.0 - win));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(${f(glass.r)}, ${f(glass.g)}, ${f(glass.b)}), win);
  roughnessFactor = mix(roughnessFactor, ${f(F.GLASS_ROUGHNESS)}, win);${nightWindowsGLSL('fc', 'w', 'vec2(cls * 7.13, 0.0)', 'win', f)}
}`);
  }
}

const city = { buildings: [], byId: new Map(), roads: [], sidewalks: [], bridges: [], trees: null, hidden: new Set(), stats: null };
const cityGroup = new THREE.Group(); cityGroup.name = 'city';
scene.add(cityGroup);
// thin round parts of Blender builds (cables, rails) as coverage-faded ribbons (v2/wires.js); ?wires=0 leaves them out
const wires = params.get('wires') === '0' ? Promise.resolve(null) : installWires(scene, renderer);
// street lamps (v2/lamps.js): the campus globe lamp and the cobra-head street light, one instanced draw each; ?lamps=0 leaves them out
// street light after dusk along every road (v2/street-light.js, LOOK.STREET_LIGHT); ?streetlight=0 = none (the worker then builds no strips)
if (params.get('streetlight') === '0') LOOK.STREET_LIGHT.ON = false;
if (params.get('lampheads') === '0') LOOK.STREET_LIGHT.HEAD.ON = false;
const streetLight = installStreetLight({ scene, look: LOOK, night: () => momentNow, haze: { MAX: LOOK.HAZE_MAX, DIST_M: LOOK.HAZE_DIST_M, EDGE_M: LOOK.HAZE_EDGE_M }, phone: PHONE });
const lamps = installLamps({ scene, renderer, camera, phone: PHONE, redraw: () => { dirty = true; }, night: () => momentNow }).catch((e) => { console.warn('[v2 lamps]', e.message); return null; });
// the City's 2025 aerial on the ground, the street layers and the credits link (ground.js; it hooks scene.onBeforeRender itself)
installGround({ THREE, scene, camera, renderer, city, redraw: () => { dirty = true; }, phone: PHONE,
  lodHeight: () => Math.floor(innerHeight * DPR) });
// the water (water.js): Lady Bird Lake and the rest as a moving mirror. OFF unless ?water=1 until the owner accepts it.
let water = null;
if (params.get('water') === '1') {
  import('./water.js').then((m) => m.installWater({ THREE, scene, camera, renderer, sun, dome, phone: PHONE, light: () => waterLight,
    holdShadows: (on) => { shadowHold = on; }, redraw: () => { dirty = true; } }))
    .then((w) => { water = w; }).catch((e) => console.warn('[v2 water]', e.message));
}

function geometryOf(t, normals) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(t.pos, 3));
  if (normals) g.setAttribute('normal', new THREE.BufferAttribute(t.nrm, 3, true));
  g.setAttribute('color', new THREE.BufferAttribute(t.col, 3, true));
  if (t.fac) g.setAttribute('fac', new THREE.BufferAttribute(t.fac, 2));
  if (t.fac) g.setAttribute('hz', new THREE.BufferAttribute(new Uint8Array(t.pos.length / 3), 1, true));   // buildings: the haze fade
  g.setIndex(new THREE.BufferAttribute(t.idx, 1));
  g.computeBoundingSphere(); g.computeBoundingBox();
  return g;
}
function addRibbons(list, order, into) {
  const mat = flatMaterial();
  for (const t of list) {
    const m = new THREE.Mesh(geometryOf(t, false), mat);
    m.receiveShadow = true; m.renderOrder = order; m.name = 'ribbon ' + t.key;
    // a flat ribbon needs an up normal for lighting; one shared attribute value is enough
    const n = new Int8Array((t.pos.length / 3) * 3); for (let i = 1; i < n.length; i += 3) n[i] = 127;
    m.geometry.setAttribute('normal', new THREE.BufferAttribute(n, 3, true));
    cityGroup.add(m); into.push(m);
  }
}
// raised bridge decks (city-worker.js buildBridges, LOOK.BRIDGE): solid, lit by their own normals, cast shadows (the edges take none); not
// hidden with the flat ribbons when the ground photograph comes in. ?bridges=0 leaves them out.
if (params.get('bridges') === '0') LOOK.BRIDGE.ON = false;   // before the worker starts: it then draws the bridges as flat strips again
const bridgeMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 });
function addBridges(list) {
  for (const t of list) {
    const m = new THREE.Mesh(geometryOf(t, true), bridgeMaterial);
    m.castShadow = true; m.receiveShadow = !t.key.endsWith(':edge'); m.name = 'bridge ' + t.key;
    cityGroup.add(m); city.bridges.push(m);
  }
}
const idKeys = (id) => { id = String(id); return id.length > 8 && /^[0-9a-f]{8}-/.test(id) ? [id, id.slice(0, 8)] : [id]; };

// The plain extrusions arrive as one mesh a map tile (about 145 of them in view from above). On the owner's Mac a draw call costs about
// as much as 4,000 triangles (measured 2026-11-11: 144 calls for 0.14 M triangles = 6 ms a frame), so the tiles of one CITY_BLOCK_M
// square are joined into one mesh: the same triangles, about a tenth of the calls. Hiding and fading by map id work as before (each
// tile's record now points into the joined mesh). ?cityjoin=0: one mesh a tile, as before (an A/B).
const CITY_BLOCK_M = 900, CITY_JOIN = params.get('cityjoin') !== '0';
function addBuildings(list) {
  const groups = new Map();
  for (const t of list) {
    let k = t.key;
    if (CITY_JOIN) { let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (let i = 0; i < t.pos.length; i += 3) { const x = t.pos[i], z = t.pos[i + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; } k = Math.floor((x0 + x1) / 2 / CITY_BLOCK_M) + ',' + Math.floor((z0 + z1) / 2 / CITY_BLOCK_M); }
    (groups.get(k) || groups.set(k, []).get(k)).push(t);
  }
  for (const [key, tiles] of groups) {
    let t = tiles[0];
    const bases = [0];
    if (tiles.length > 1) {
      const nv = tiles.reduce((n, x) => n + x.pos.length / 3, 0), ni = tiles.reduce((n, x) => n + x.idx.length, 0);
      const J = { pos: new Float32Array(nv * 3), nrm: new tiles[0].nrm.constructor(nv * 3), col: new tiles[0].col.constructor(nv * 3), fac: tiles[0].fac ? new tiles[0].fac.constructor(nv * 2) : null, idx: new Uint32Array(ni) };
      let v = 0, i = 0; bases.length = 0;
      for (const x of tiles) {
        bases.push(v);
        J.pos.set(x.pos, v * 3); J.nrm.set(x.nrm, v * 3); J.col.set(x.col, v * 3); if (J.fac) J.fac.set(x.fac, v * 2);
        for (let k = 0; k < x.idx.length; k++) J.idx[i + k] = x.idx[k] + v;
        v += x.pos.length / 3; i += x.idx.length;
      }
      t = J;
    }
    const m = new THREE.Mesh(geometryOf(t, true), buildingMaterial);
    m.castShadow = true; m.receiveShadow = true; m.name = 'buildings ' + (tiles.length > 1 ? 'block ' + key : tiles[0].key);
    const orig = t.pos.slice(0);
    tiles.forEach((x, n) => {
      const rec = { mesh: m, orig, ids: x.ids, starts: bases[n] ? x.starts.map((s0) => s0 + bases[n]) : x.starts, counts: x.counts };
      x.ids.forEach((id, k) => { for (const key2 of idKeys(id)) { const l = city.byId.get(key2) || []; l.push([rec, k]); city.byId.set(key2, l); } });
      city.buildings.push(rec);
    });
    cityGroup.add(m);
  }
  if (city.hidden.size) setHidden([...city.hidden], true, true);
}

// Hide (collapse) or show (restore) the extrusions with these map ids. The geometry stays one merged mesh per tile.
function setHidden(ids, hide, force = false) {
  const touched = new Set();
  for (const raw of ids) {
    const id = String(raw);
    if (!force && hide === city.hidden.has(id)) continue;
    if (hide) city.hidden.add(id); else city.hidden.delete(id);
    for (const [rec, k] of city.byId.get(id) || []) {
      const P = rec.mesh.geometry.attributes.position.array, s = rec.starts[k] * 3, n = rec.counts[k] * 3;
      if (hide) for (let i = 0; i < n; i++) P[s + i] = rec.orig[s + (i % 3)]; else P.set(rec.orig.subarray(s, s + n), s);
      const attr = rec.mesh.geometry.attributes.position;
      attr.addUpdateRange(s, n); attr.needsUpdate = true;
      touched.add(rec);
    }
  }
  if (touched.size) { dirty = true; sun.shadow.needsUpdate = true; }
  return touched.size;
}

// Fade the extrusions with these map ids k (0..1) of the way into the haze (tiles.js: a Blender tile arriving over them).
function fadeBuildings(ids, k) {
  const v = Math.round(THREE.MathUtils.clamp(k, 0, 1) * 255);
  for (const raw of ids) for (const [rec, j] of city.byId.get(String(raw)) || []) {
    const a = rec.mesh.geometry.attributes.hz; if (!a) continue;
    const s = rec.starts[j], n = rec.counts[j];
    if (a.array[s] === v) continue;
    a.array.fill(v, s, s + n); a.addUpdateRange(s, n); a.needsUpdate = true;
  }
  dirty = true;
}

function addTrees(data) {
  const n = data.length / 5;
  if (!n) return;
  const crownGeo = new THREE.IcosahedronGeometry(1, 1);
  crownGeo.deleteAttribute('normal'); crownGeo.deleteAttribute('uv');
  const crown = mergeToSmooth(crownGeo);
  const trunkGeo = new THREE.CylinderGeometry(0.75, 1, 1, 6, 1, true).translate(0, 0.5, 0);
  const crowns = new THREE.InstancedMesh(crown, new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0 }), n);
  const trunks = new THREE.InstancedMesh(trunkGeo, new THREE.MeshStandardMaterial({ color: LOOK.TREE_TRUNK, roughness: 1 }), n);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3();
  const base = new THREE.Color(LOOK.TREE_CROWN), hsl = {}, c = new THREE.Color();
  base.getHSL(hsl);
  for (let i = 0; i < n; i++) {
    const x = data[i * 5], z = data[i * 5 + 1], r = data[i * 5 + 2], h = data[i * 5 + 3], v = data[i * 5 + 4];
    const ch = Math.max(r * 1.2, h * LOOK.TREE_CROWN_SHARE);
    M.compose(P.set(x, h - ch / 2, z), Q, S.set(r, ch / 2, r)); crowns.setMatrixAt(i, M);
    const tr = 0.12 + r * 0.025;
    M.compose(P.set(x, 0, z), Q, S.set(tr, Math.max(0.5, h - ch * 0.8), tr)); trunks.setMatrixAt(i, M);
    c.setHSL(hsl.h, hsl.s, THREE.MathUtils.clamp(hsl.l * (1 + (v - 0.5) * 2 * LOOK.TREE_CROWN_VARIATION), 0, 1)); crowns.setColorAt(i, c);
  }
  for (const m of [crowns, trunks]) { m.castShadow = true; m.receiveShadow = true; m.computeBoundingSphere(); cityGroup.add(m); }
  // the camera bumps into the trunks (flycam.js; v1 does the same below 12 m)
  const tr = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { const r = data[i * 5 + 2], h = data[i * 5 + 3], ch = Math.max(r * 1.2, h * LOOK.TREE_CROWN_SHARE); tr.set([data[i * 5], data[i * 5 + 1], 0.12 + r * 0.025, Math.max(0.5, h - ch * 0.8)], i * 4); }
  field.setTrunks(tr);
  city.trees = { crowns, trunks, n };
}
function mergeToSmooth(g) {
  // the icosahedron comes unindexed; weld it so its normals are smooth (a round crown, not facets that flicker)
  const p = g.attributes.position, map = new Map(), verts = [], idx = [];
  for (let i = 0; i < p.count; i++) {
    const k = p.getX(i).toFixed(4) + ',' + p.getY(i).toFixed(4) + ',' + p.getZ(i).toFixed(4);
    let j = map.get(k); if (j == null) { j = verts.length / 3; map.set(k, j); verts.push(p.getX(i), p.getY(i), p.getZ(i)); } idx.push(j);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3)); out.setIndex(idx); out.computeVertexNormals();
  return out;
}

// ── the city worker ────────────────────────────────────────────────────
const timings = { start: performance.now() };
const cityReady = new Promise((resolve) => {
  const w = new Worker(new URL('./city-worker.js', import.meta.url), { type: 'module' });
  w.onmessage = (ev) => {
    const m = ev.data;
    if (m.type === 'file') { try { window.loaderData?.(m.url, m.phase); } catch (e) {} return; }
    if (m.type === 'roads') { addRibbons(m.tiles, ORDER.ROADS, city.roads); timings.roads = performance.now() - timings.start; status('Roads in, raising buildings…'); }
    else if (m.type === 'sidewalks') { addRibbons(m.tiles, ORDER.SIDEWALKS, city.sidewalks); timings.sidewalks = performance.now() - timings.start; }
    else if (m.type === 'bridges') addBridges(m.tiles);
    else if (m.type === 'lights') { if (streetLight) streetLight.add(m.data); }
    else if (m.type === 'buildings') { addBuildings(m.tiles); timings.buildings = performance.now() - timings.start; status('Buildings in, planting trees…'); }
    else if (m.type === 'collide') { field.setFootprints(m.data); applyBlenderTops(); coverLate(); labels.dirty = true; labels.occGen = (labels.occGen || 0) + 1; }
    else if (m.type === 'trees') { addTrees(m.data); timings.trees = performance.now() - timings.start; }
    else if (m.type === 'log') console.info('[v2 city]', m.msg);
    else if (m.type === 'error') console.error('[v2 city]', m.msg);
    else if (m.type === 'done') { city.stats = m.stats; timings.city = performance.now() - timings.start; resolve(m.stats); w.terminate(); }
    dirty = true;
  };
  w.onerror = (e) => { console.error('[v2 city] worker', e.message); resolve(null); };
  w.postMessage({ type: 'init', look: LOOK, origin: ORIGIN });
});

// ── Blender tiles ──────────────────────────────────────────────────────
const manifestUrl = new URL(params.get('tiles') === 'test' ? './test-tiles/manifest.json' : (params.get('manifest') || './tiles/manifest.json'), import.meta.url).href;
let tiles = null;
const introFlight = window.__intro = { flight: null };   // (the opening flight, below: its state)
const tilesReady = (async () => {
  try {
    const t = new TileStreamer({ scene, camera, manifestUrl,
      onShow: (ids) => setHidden(ids, true), onHide: (ids) => setHidden(ids, false), onFade: fadeBuildings,
      // the camera's collision tops from the model (#529), and the plain blocks the model stands over (covers.js)
      prepare: (obj, def, s) => { exactPrepare(obj, def); glassPrepare(obj); clayPrepare(obj, def, renderer); nightGlass(obj); floodTower(obj, def); towerAhead(def, s); if (field.ready) field.addTile(obj, def, t.manifest.buildings || {}); coverOf(obj, def, s); },
      onChange: () => { dirty = true; sun.shadow.needsUpdate = true; labels.occGen = (labels.occGen || 0) + 1; labels.dirty = true; }, onAnimate: () => { dirty = true; } });
    if (params.get('fade') === '0') t.instant = true;
    // which colours of which campus buildings are clay tile roof (v2/clay.js); before the first tile
    if (LOOK.CLAY.ON) {
      const rg = await fetch(new URL('./data/roof_glass.json', import.meta.url).href).then((r) => (r.ok ? r.json() : null)).catch(() => null);
      if (rg) setRoofGlassData(rg);
    }
    const man = await t.load();
    if (man.origin && (Math.abs(man.origin.lat - ORIGIN.lat) > 1e-9 || Math.abs(man.origin.lon - ORIGIN.lon) > 1e-9)) {
      console.warn('[v2 tiles] manifest origin differs from v2/geo.js; using the manifest origin is not supported after the city is built', man.origin);
    }
    tiles = t;
    { const b = TOWER_FLOOD && man.buildings && man.buildings[TOWER_FLOOD.F.ID]; if (b) towerAt = { tile: b.tile, x: b.x, z: b.z }; }
    applyBlenderTops();
    return t.manifest;
  } catch (e) {
    console.info('[v2 tiles] no Blender tile manifest at', manifestUrl, '-', e.message);
    return null;
  }
})();

// A Blender model hides every plain extrusion it stands over, not only the ones its manifest entry lists (covers.js). Measured
// once when the tile arrives, in a worker (covers-worker.js): the answer usually comes back while the plain extrusions are still
// fading into the haze, so the extra ones fade and swap with the tile's own (tiles.js reads s.mapIds at every step); one that
// comes back after the swap hides them at once. A tile that arrives before the city's outlines waits in coverWait.
// Names whose building is hidden this way are lifted onto the model's top (coverTop, labels.js liftOf).
if (params.get('cover') === '0') COVER.ON = false;
const coverWait = new Set(), coverStats = { tiles: 0, ids: 0, workerMs: 0, mainMs: 0 }, coverJobs = new Map(), coverTop = new Map();
let coverWorker = null, coverSeq = 0;
function coverOf(obj, def, s) {
  if (!COVER.ON) return [];
  if (!field.ready) { coverWait.add(s); return []; }
  const t0 = performance.now();
  if (!coverWorker) {
    coverWorker = new Worker(new URL('./covers-worker.js', import.meta.url), { type: 'module' });
    coverWorker.onmessage = (ev) => coverDone(ev.data);
  }
  const job = ++coverSeq, meshes = objectArrays(obj);
  coverJobs.set(job, { s, obj });
  coverWorker.postMessage({ job, meshes, outlines: outlinesNear(field, def.bounds) }, meshes.flatMap((m) => [m.pos.buffer, ...(m.idx ? [m.idx.buffer] : [])]));
  coverStats.mainMs += performance.now() - t0;
  return [];
}
function coverDone({ job, covered, raster, ms, error }) {
  const J = coverJobs.get(job); coverJobs.delete(job);
  if (error) console.warn('[v2 covers]', error);
  if (!J || J.s.obj !== J.obj) return;                      // the tile was dropped (or loaded again) meanwhile
  const s = J.s, own = new Set(s.mapIds.flatMap((id) => idKeys(id)));
  const under = covered.filter((c) => c.share >= COVER.HIDE_SHARE);
  const extra = under.filter((c) => !idKeys(c.id).some((k) => own.has(k))).map((c) => c.id);
  coverStats.tiles++; coverStats.ids += extra.length; coverStats.workerMs += ms || 0;
  for (const c of under) for (const e of field.byId.get(c.id) || []) coverTop.set(e, { top: c.top, id: c.id });
  if (raster) {                                             // the model's heights, for the names (modelHeightAt)
    const R = { ...raster, s, obj: J.obj }, G = MODEL_GRID_M;
    for (let i = Math.floor(R.x0 / G); i <= Math.floor((R.x0 + R.nx * R.C) / G); i++) for (let j = Math.floor(R.z0 / G); j <= Math.floor((R.z0 + R.nz * R.C) / G); j++) {
      const k = i * 65536 + j, l = (modelGrid.get(k) || []).filter((r) => r.s.obj === r.obj); l.push(R);
      l.max = Math.max(...l.map((r) => r.top ??= r.h.reduce((m, v) => (v > m ? v : m), 0))); modelGrid.set(k, l);
    }
  }
  labels.dirty = true; labels.occGen = (labels.occGen || 0) + 1;   // the names ask again who hides them
  if (!extra.length) return;
  s.mapIds = [...new Set([...s.mapIds, ...extra])];
  if (J.obj.parent) setHidden(extra, true);                 // already swapped in: hide them now
}
const isHiddenId = (id) => idKeys(id).some((k) => city.hidden.has(k));
// The highest point of a Blender model on screen at (x, z) (0 = none): the names hide behind the models' real shapes, not behind
// the plain outlines the models replace (labels.js hiddenFrom).
const MODEL_GRID_M = 256, modelGrid = new Map();
function modelHeightAt(x, z, above = 0) {
  const l = modelGrid.get(Math.floor(x / MODEL_GRID_M) * 65536 + Math.floor(z / MODEL_GRID_M));
  if (!l || !(l.max > above)) return 0;                     // nothing in this 256 m square that tall: the cheap answer
  let top = 0;
  for (const R of l) {
    if (R.s.obj !== R.obj || !R.obj.parent) continue;       // dropped, or not swapped in yet
    const i = Math.floor((x - R.x0) / R.C), j = Math.floor((z - R.z0) / R.C);
    if (i >= 0 && j >= 0 && i < R.nx && j < R.nz && R.h[j * R.nx + i] > top) top = R.h[j * R.nx + i];
  }
  return top;
}
// a plain outline that a Blender model hides does not hide names (the model does, through modelHeightAt)
function outlineHidden(e) {
  if (e.mapId === undefined) {                              // tag every outline with its id once (the first key: the full id)
    for (const [id, list] of field.byId) for (const p of list) p.mapId ??= id;
    e.mapId ??= null;
  }
  return !!e.mapId && isHiddenId(e.mapId);
}
function coverLate() {
  for (const s of coverWait) { coverWait.delete(s); if (s.obj) coverOf(s.obj, s.def, s); }
}
// a name's point inside an outline that a Blender model hides: the model's top there (labels.js lifts the name onto it)
function coverLift(x, z) {
  if (!coverTop.size || !field.ready) return 0;
  const B = CollisionField.B;
  let top = 0;
  for (const e of field.buckets.get(Math.floor(x / B) * 65536 + Math.floor(z / B)) || []) {
    const c = coverTop.get(e);
    if (c && c.top > top && isHiddenId(c.id) && field.touches(e, x, z, 5)) top = c.top;   // only while the model hides it
  }
  return top;
}

// the camera bumps into the trunks of v2's trees (trees.js draws them: one instanced mesh, each matrix = position, radius, height)
const trunkWait = setInterval(() => {
  const T = window.__v2trees; if (!T) return;
  const st = T.stats(); if (st.error) { clearInterval(trunkWait); return; } if (!st.ready) return;
  clearInterval(trunkWait);
  const m = T.group.children.find((o) => o.name === 'trunks'); if (!m) return;
  const e = m.instanceMatrix.array, n = m.count, out = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { const o = i * 16; out.set([e[o + 12], e[o + 14], e[o], e[o + 5]], i * 4); }
  field.setTrunks(out);
}, 500);

// the camera bumps into a Blender model's own top where it replaces plain buildings (once both the footprints and the manifest are in)
let topsDone = false;
function applyBlenderTops() {
  if (topsDone || !field.ready || !tiles?.manifest) return;
  topsDone = true;
  for (const b of Object.values(tiles.manifest.buildings || {})) if (b.map_ids) field.setTop(b.map_ids, b.top);
  // Tiles may arrive before the worker's footprints. Cover those too, once the field is ready.
  for (const s of tiles.tiles.values()) if (s.obj) field.addTile(s.obj, s.def, tiles.manifest.buildings || {});
}

// ── walking route ──────────────────────────────────────────────────────
const routeWorker = new Worker(new URL('./route-worker.js', import.meta.url), { type: 'module' });
const routeGroup = new THREE.Group(); routeGroup.name = 'route';
scene.add(routeGroup);
let routeSeq = 0;
const pending = new Map();
let catalog = null;
const routeReady = new Promise((resolve) => {
  routeWorker.onmessage = (ev) => {
    const m = ev.data;
    if (m.type === 'ready') { catalog = m; resolve(m); }
    else if (m.type === 'route') { const p = pending.get(m.id); pending.delete(m.id); p && p(m); }
  };
});
routeWorker.postMessage({ type: 'init', origin: ORIGIN });
try { window.loaderGraph?.('start'); } catch (e) {}
routeReady.then(() => { try { window.loaderGraph?.('done'); } catch (e) {} });
const requestRoute = (from, to) => new Promise((res) => { const id = ++routeSeq; pending.set(id, res); routeWorker.postMessage({ type: 'route', id, from, to }); });

function ribbonGeometry(path, width) {
  const n = path.length / 2, pos = new Float32Array(n * 6), idx = [];
  for (let i = 0; i < n; i++) {
    const x = path[i * 2], z = path[i * 2 + 1];
    const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1);
    let dx = path[b * 2] - path[a * 2], dz = path[b * 2 + 1] - path[a * 2 + 1];
    const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
    pos.set([x - dz * width / 2, LOOK.ROUTE_LIFT_M, z + dx * width / 2, x + dz * width / 2, LOOK.ROUTE_LIFT_M, z - dx * width / 2], i * 6);
    if (i < n - 1) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx);
  return g;
}
function pin(x, z, color) {
  const g = new THREE.Group();
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 30, 8).translate(0, 15, 0), new THREE.MeshBasicMaterial({ color }));
  const head = new THREE.Mesh(new THREE.SphereGeometry(4, 16, 10).translate(0, 32, 0), new THREE.MeshBasicMaterial({ color }));
  g.add(stick, head); g.position.set(x, 0, z);
  return g;
}
function drawRoute(r) {
  for (const o of [...routeGroup.children]) { routeGroup.remove(o); o.traverse((c) => { c.geometry && c.geometry.dispose(); c.material && c.material.dispose(); }); }
  if (!r || !r.ok) return;
  const m = new THREE.Mesh(ribbonGeometry(r.path, LOOK.ROUTE_WIDTH_M),
    new THREE.MeshBasicMaterial({ color: LOOK.ROUTE, depthWrite: false, side: THREE.DoubleSide }));
  m.renderOrder = ORDER.ROUTE; m.frustumCulled = false;
  routeGroup.add(m);
  const P = r.path;
  routeGroup.add(pin(P[0], P[1], LOOK.DOOR_START), pin(P[P.length - 2], P[P.length - 1], LOOK.DOOR_END));
  dirty = true;
}

// ── camera flights ─────────────────────────────────────────────────────
let flight = null;
function flyTo(target, distance) {
  const from = { t: controls.target.clone(), off: camera.position.clone().sub(controls.target) };
  const dir = from.off.clone().normalize();
  const to = { t: new THREE.Vector3(target[0], 0, target[1]), off: dir.multiplyScalar(THREE.MathUtils.clamp(distance, VIEW.MIN_DISTANCE_M * 4, VIEW.MAX_DISTANCE_M)) };
  flight = { from, to, t0: performance.now() };
}
function stepFlight(now) {
  if (!flight) return false;
  const k = Math.min(1, (now - flight.t0) / VIEW.FLY_MS), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
  controls.target.lerpVectors(flight.from.t, flight.to.t, e);
  camera.position.copy(controls.target).add(flight.from.off.clone().lerp(flight.to.off, e));
  if (k >= 1) flight = null;
  return true;
}
controls.addEventListener('start', () => { flight = null; map.stop(); body.classList.add('moving'); clearTimeout(movingTimer); });
controls.addEventListener('end', () => { clearTimeout(movingTimer); movingTimer = setTimeout(() => body.classList.remove('moving'), 4000); });
const body = document.body;
let movingTimer = 0;

// ── the time of day (the old app's sun-to-moon slider, #tod-panel) ─────
// t = 0 is Light B exactly (the default picture); t > 0 is a moment whose sun comes down along LOOK.MOMENT.SLIDER_EL, so the evening
// and the night (the sky, the lit windows, the street lamps, their light in the lake) are one drag away, not only behind ?moment=.
// ?tod=0.85 opens at that time. A page opened with ?moment= keeps its moment and shows no slider (the verify tools use those).
let todNow = 0;
function sunAtTime(t) {
  const K = LOOK.MOMENT.SLIDER_EL;
  let el = K[K.length - 1][1];
  for (let i = 1; i < K.length; i++) if (t <= K[i][0]) { const u = (t - K[i - 1][0]) / (K[i][0] - K[i - 1][0]); el = K[i - 1][1] + (K[i][1] - K[i - 1][1]) * u; break; }
  const b = LIGHT_B_SKY || { az: LOOK.MOMENT.REF.AZ, el: LOOK.MOMENT.REF.EL };
  const az = b.az + (LOOK.MOMENT.SLIDER_SET_AZ - b.az) * (1 - THREE.MathUtils.smoothstep(el, 0, b.el));
  return { az, el };
}
function setTimeOfDay(t, rawTab) {   // rawTab: the moment's sky table, drawn by sky-worker.js (the slider); else drawn here
  if (!LIGHT_B_SKY) return null;   // a ?moment= page
  t = THREE.MathUtils.clamp(+t || 0, 0, 1);
  todNow = t;
  if (t <= 0) {
    const B = LIGHT_B_SKY;
    MOMENT = null; momentNow = null; fogRing = null; waterLight = [1, 1, 1];
    if (dome.material !== B.dome) { dome.material.dispose(); dome.material = B.dome; }
    if (scene.environment !== B.env) { scene.environment.dispose(); scene.environment = B.env; }
    diffuseProbe.sh.copy(B.sh); scene.fog.color.copy(B.fog);
    sun.color.copy(B.sunColor); sun.intensity = B.sunI; sun.castShadow = B.cast;
    renderer.toneMappingExposure = B.exposure;
    NIGHT_W.value.set(0, 0, 0); FLOOD_K.value.set(0, 0, 0);
    // the names' day ink (branch v2-night-names sets body.night-names in applyMoment, which this path skips: without this line the
    // names kept the night's light ink and dark halo in the day after a trip to night; seen by v2-time-slider step 3 on the merge)
    document.body.classList.remove('night-names');
    aimSun(B.az, B.el);
  } else {
    const { az, el } = sunAtTime(t);
    MOMENT = { name: 'tod:' + t.toFixed(2), az, el };
    applyMoment(MOMENT, rawTab);
    aimSun(az, Math.max(el, LOOK.MOMENT.MIN_LIGHT_EL));
  }
  if (water && water.rebakeSky) water.rebakeSky();
  dirty = true;
  return { t, az: LOOK.SUN_AZIMUTH_DEG, el: momentNow ? momentNow.el : LOOK.SUN_ELEVATION_DEG, lightsK: momentNow ? momentNow.lightsK : 0 };
}
{
  const panel = $('tod-panel'), slider = $('tod-slider');
  if (panel && slider) {
    if (!LIGHT_B_SKY) panel.hidden = true;
    else {
      // The sky table (80-490 ms here) is drawn by sky-worker.js while the page keeps drawing; one table in flight, the newest position
      // next. ?skyworker=0 (or no module workers): drawn on the page's thread, once per frame (before 2026-12-18).
      let want = null, busy = false, skyW = null;
      if (params.get('skyworker') !== '0') try { skyW = new Worker(new URL('./sky-worker.js', import.meta.url), { type: 'module' }); } catch (e) { skyW = null; }
      const send = () => {
        if (busy || want == null) return;
        const t = THREE.MathUtils.clamp(want, 0, 1); want = null;
        if (t <= 0) { setTimeOfDay(0); return; }
        busy = true;
        skyW.postMessage({ id: t, args: momentTableArgs({}, LOOK, sunAtTime(t).el), ozone: LOOK.MOMENT.OZONE_RGB });
      };
      if (skyW) {
        // first, the calibration's table (sky.js preTable): drawn here at the first touch it held the page 300-600 ms. ?precalib=0 = not
        const calib = calibrationTableArgs(LOOK);
        if (params.get('precalib') !== '0') skyW.postMessage({ id: 'calib', args: calib, ozone: LOOK.MOMENT.OZONE_RGB });
        skyW.onmessage = (e) => {
          if (e.data.id === 'calib') { preTable(calib, LOOK.MOMENT.OZONE_RGB, e.data.tab); return; }
          busy = false; setTimeOfDay(e.data.id, e.data.tab); send();
        };
        skyW.onerror = () => { skyW = null; busy = false; };   // falls back to the page's thread below
      }
      for (const ev of ['pointerenter', 'pointerdown', 'focusin']) panel.addEventListener(ev, precompileNight, { passive: true });
      const apply = () => { if (want != null) { setTimeOfDay(want); want = null; } };
      slider.addEventListener('input', () => {
        const first = want == null; want = +slider.value;
        if (skyW) send(); else if (first) requestAnimationFrame(apply);
      });
    }
  }
}

// ── UI ─────────────────────────────────────────────────────────────────
const aptSel = $('apt'), clsSel = $('cls'), resultEl = $('result');
const store = { get(k) { try { return localStorage.getItem('v2.' + k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem('v2.' + k, v); } catch (e) {} } };
$('fold').addEventListener('click', () => { const p = $('panel'); const f = p.classList.toggle('folded'); $('fold').setAttribute('aria-expanded', String(!f)); $('fold').innerHTML = f ? '+' : '&#8211;'; });

let apartments = [], buildings = [], homesList = [];
if (params.get('panel') === '1') $('panel').hidden = false;   // v2's first walk planner (the finder replaces it)
async function setupUI() {
  const cat = await routeReady;
  // apartments: the finder's home catalog (data/finder/homes.json: the 3D apartment models, the walking graph's homes and the East
  // Riverside complexes, de-duplicated). A home the graph has doors for routes from its doors; the rest from its point.
  const byName = new Map();
  try {
    const hu = new URL('../data/finder/homes.json', location.href).href;
    try { window.loaderData?.(hu, 'start'); } catch (e) {}
    const h = await (await fetch(hu)).json();
    homesList = h.homes || [];
    try { window.loaderData?.(hu, 'done'); } catch (e) {}
    const wc = new Map(cat.apartments.map((a) => [a.name, a.doors]));
    for (const home of h.homes || []) {
      const doors = home.wc && wc.get(home.wc);
      byName.set(home.name.toLowerCase(), doors ? { name: home.name, doors } : { name: home.name, point: toLocal(home.p[0], home.p[1]) });
    }
  } catch (e) { console.warn('[v2] homes.json', e.message); }
  for (const a of cat.apartments) if (!byName.has(a.name.toLowerCase())) byName.set(a.name.toLowerCase(), { name: a.name, doors: a.doors });
  apartments = [...byName.values()].sort((a, b) => a.name.localeCompare(b.name));
  buildings = cat.buildings.filter((b) => b.doors.length);
  aptSel.innerHTML = '<option value="">Choose an apartment</option>' + apartments.map((a, i) => `<option value="${i}">${esc(a.name)}</option>`).join('');
  clsSel.innerHTML = '<option value="">Choose a class building</option>' + buildings.map((b, i) => `<option value="${i}">${esc(b.name)} (${esc(b.code)})</option>`).join('');
  const sa = store.get('apt'), sc = store.get('cls');
  const ai = apartments.findIndex((a) => a.name === sa), ci = buildings.findIndex((b) => b.code === sc);
  if (ai >= 0) aptSel.value = String(ai);
  if (ci >= 0) clsSel.value = String(ci);
  aptSel.addEventListener('change', () => { const a = apartments[+aptSel.value]; if (a) store.set('apt', a.name); update(true); });
  clsSel.addEventListener('change', () => { const b = buildings[+clsSel.value]; if (b) store.set('cls', b.code); update(true); });
  if (ai >= 0 || ci >= 0) update(false);
}
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const endOf = (a) => (a.doors ? { doors: a.doors } : { x: a.point[0], z: a.point[1] });
const doorXZ = (a) => (a.doors ? catalog.doors[a.doors[0]] : a.point);

async function update(fly) {
  const a = apartments[+aptSel.value], b = aptSel.value === '' ? null : apartments[+aptSel.value];
  const c = clsSel.value === '' ? null : buildings[+clsSel.value];
  if (!b && !c) { drawRoute(null); resultEl.textContent = ''; return; }
  if (!b || !c) {
    drawRoute(null);
    const one = b || c, p = doorXZ(one);
    resultEl.innerHTML = `<span class="muted">${b ? 'Now pick a class building.' : 'Now pick an apartment.'}</span>`;
    if (fly && p) flyTo(p, 500);
    return;
  }
  resultEl.innerHTML = '<span class="muted">Finding the walk…</span>';
  const r = await requestRoute(endOf(a), endOf(c));
  drawRoute(r);
  if (!r.ok) { resultEl.innerHTML = `<span class="muted">No walk found: ${esc(r.reason)}.</span>`; return; }
  resultEl.innerHTML = `<span class="mins">${r.minutes} min</span> walk <span class="muted">· ${Math.round(r.metres)} m at 1.4 m/s</span>`;
  if (fly) {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let i = 0; i < r.path.length; i += 2) { x0 = Math.min(x0, r.path[i]); x1 = Math.max(x1, r.path[i]); z0 = Math.min(z0, r.path[i + 1]); z1 = Math.max(z1, r.path[i + 1]); }
    const span = Math.max(x1 - x0, z1 - z0, 150);
    flyTo([(x0 + x1) / 2, (z0 + z1) / 2 + (PHONE ? span * 0.5 : 0)], span * (PHONE ? 2.6 : 1.7));   // phone: the panel covers the lower third
  }
}
const setupDone = setupUI();

// ── frame loop (renders only when something moved) ────────────────────
let dirty = true, frames = 0, wasMoving = false;
const frameLog = { on: false, dts: [], cpu: [], scales: [], last: 0 };
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setDrawingBufferSize(w, h, DPR * (steady ? 1 : adapt.scale));   // = setPixelRatio + setSize(w, h, false), with one canvas resize (the steady picture's canvas keeps its full size: the small frame is a target of its own)
  setAOPixelScale(adapt.scale, steady ? 1 : adapt.scale);   // (the AO's near/far steps follow the full-resolution pixel; in the steady picture every rule does, by v2PxD)
  camera.aspect = w / h; camera.updateProjectionMatrix();
  dirty = true;
}

// ── adaptive resolution, in motion only (QUALITY.ADAPT) ────────────────
// While the camera moves, the rAF interval of frames drawn back to back is measured. When its median over A.WINDOW frames is slower
// than the target, the canvas steps down to fewer pixels; when it is well inside the target it steps back up. The moment the camera
// has been still for A.STILL_MS the canvas is back at the full pixel ratio and the still is drawn at full sharpness. The scale it
// settled on is kept for the next motion, so a weak GPU starts the next move already at its scale. On a GPU that holds the target the
// first decision is "stay", and the canvas never changes.
const A = QUALITY.ADAPT;
// Fast mode (look.js FAST) or ?adaptup=0: a step back UP waits for the next motion (a canvas resize costs 150 to 350 ms on the
// owner's Mac, measured 2026-11-11). ?adaptup=1 keeps the step inside a motion.
const ADAPT_UP_IN_MOTION = params.has('adaptup') ? params.get('adaptup') !== '0' : !FAST;
const adapt = {
  on: A.ON && params.get('adapt') !== '0',
  budgetMs: 1000 / (+params.get('adaptfps') || A.TARGET_FPS),
  floor: Math.min(1, Math.max(A.MIN_SCALE, A.MIN_PIXEL_RATIO / DPR)),
  scale: 1,            // the canvas's scale now
  motionScale: 1,      // the scale motion runs at (learned; kept on this device between visits, ADAPT_KEEP)
  samples: [], lastDraw: 0, lastMove: 0, changes: 0, movingDraw: false, lastDown: null, learnedFloor: 0, learnedAt: 0,
};
// The learned motion scale is kept on this device, so the first motion of a visit (the opening flight) starts at it in one step instead
// of finding it again in four canvas resizes (each 150 to 350 ms on the owner's Mac, measured 2026-11-11). ?adaptkeep=0: not kept.
const ADAPT_KEEP = params.get('adaptkeep') !== '0' && !ADAPT_UP_IN_MOTION;
const ADAPT_KEY = 'v2-motion-scale-' + DPR;
if (ADAPT_KEEP) { try { const v = +localStorage.getItem(ADAPT_KEY); if (v >= adapt.floor - 1e-3 && v <= 1) adapt.motionScale = v; } catch (e) {} }
let adaptKept = adapt.motionScale;
function keepScale() { if (!ADAPT_KEEP || adapt.motionScale === adaptKept) return; adaptKept = adapt.motionScale; try { localStorage.setItem(ADAPT_KEY, String(adaptKept)); } catch (e) {} }
// the steady picture (steady.js) and "draw one more frame of it" (a frame it asks for itself, or a change of the small frame's size)
const steady = STEADY_ON ? installSteady({ THREE, renderer, scene, camera }) : null;
// The clean still (rest.js): on the multisampled path, when the camera rests, shifted frames are added up into a mean of many
// samples a pixel. Fast mode only (a phone keeps its memory and its battery). Not under a test driver: the verify scripts read
// stills at moments of their own (?rest=1 turns it on there, ?rest=0 off everywhere).
const REST_ON = !STEADY_ON && (params.has('rest') ? params.get('rest') !== '0' : FAST && !navigator.webdriver);
const rest = REST_ON ? installRest({ THREE, renderer, scene, camera }) : null;
let restFrom = 0;   // when the camera and the content last changed
// The screen never shows a raw frame (glide.js, ?glide=1): key pictures are drawn off screen in strips, and every display frame
// shows the last complete one moved to the present camera.
if (GLIDE.ON) GROUND_LOOK.UPLOADS_PER_FRAME = Math.round(GROUND_LOOK.UPLOADS_PER_FRAME * GLIDE.UPLOADS_X);   // (glide.js UPLOADS_X)
const glide = GLIDE.ON ? installGlide({ THREE, renderer, scene, camera, atKeyStart: (k) => { followShadow(true); dome.position.copy(k.position); } }) : null;
let steadySoft = false;
function setScale(s) {
  s = THREE.MathUtils.clamp(s, adapt.floor, 1);
  if (Math.abs(s - adapt.scale) < 1e-3) return;
  adapt.scale = s; adapt.samples = []; adapt.changes++;
  if (steady) { setAOPixelScale(s, 1); steadySoft = true; return; }   // (no canvas resize: only the small frame's target changes)
  resize();
}
// at the top of every rAF: `moved` = the camera moves in this frame
function adaptFrame(now, moved) {
  const prevMovingDraw = adapt.movingDraw;
  adapt.movingDraw = false;
  if (!adapt.on || adapt.floor >= 1) return;
  if (moved) {
    if (adapt.nextUp && now - adapt.lastMove > A.STILL_MS) { adapt.motionScale = adapt.nextUp; adapt.nextUp = 0; }   // a new motion: the step up that waited
    keepScale();
    adapt.lastMove = now;
    if (adapt.scale !== adapt.motionScale) { setScale(adapt.motionScale); return; }
  } else {
    if (adapt.scale < 1 && now - adapt.lastMove > A.STILL_MS) setScale(1);
    return;
  }
  // the interval since the last drawn frame, when that frame was drawn in motion at this scale (it is that frame's cost)
  if (!prevMovingDraw || now - adapt.lastDraw > 1000) return;
  adapt.samples.push(now - adapt.lastDraw);
  if (adapt.samples.length < A.WINDOW) return;
  const s = [...adapt.samples].sort((x, y) => x - y), med = s[s.length >> 1];
  adapt.samples = [];
  // a step down that did not make frames faster (the frame is not bound by its pixels, e.g. the CPU is): undo it, and never go
  // below that scale for A.RELEARN_MS (softer for nothing is not a trade)
  const prev = adapt.lastDown; adapt.lastDown = null;
  if (prev && A.MIN_GAIN > 0 && med > prev.med * A.MIN_GAIN) { adapt.learnedFloor = prev.scale; adapt.learnedAt = now; adapt.motionScale = prev.scale; setScale(prev.scale); return; }
  if (now - adapt.learnedAt > A.RELEARN_MS) adapt.learnedFloor = 0;
  const floor = Math.max(adapt.floor, adapt.learnedFloor);
  if (med > adapt.budgetMs * A.DOWN_AT && adapt.scale > floor + 1e-3) { adapt.lastDown = { scale: adapt.scale, med }; adapt.motionScale = Math.max(floor, adapt.scale * A.STEP); }
  else if (med < adapt.budgetMs * A.UP_AT && adapt.scale < 1) {
    if (!ADAPT_UP_IN_MOTION) { adapt.nextUp = Math.min(1, adapt.scale / A.STEP); return; }   // (the next motion starts one step sharper; this one is not interrupted by a canvas resize)
    adapt.motionScale = Math.min(1, adapt.scale / A.STEP);
  } else return;
  setScale(adapt.motionScale);
}
addEventListener('resize', resize);
resize();

function frame(now) {
  requestAnimationFrame(frame);
  const flying = stepFlight(now);
  const easing = map.step(now);
  const turned = controls.update();
  const moved = turned || flying || easing;
  const moving = moved || (frameLog.on && frameLog.orbit);   // the verify scripts' timed orbit is camera motion too
  adaptFrame(now, moving);
  if (!moving && wasMoving && (steady || SHADOW_MOVE_MULT > 1 || shadowWaits)) { if (steady) steadySoft = true; else dirty = true; }   // the camera stopped: draw the still with the still's shadow box, and with a fresh shadow map
  wasMoving = moving; shadowMovingNow = moving;
  if (moved) { markers.update(); if (!easing) map.fire('move'); }
  if ((!glide || !glide.drawing()) && followFog() && !moving) dirty = true;   // (glide: not inside a key picture)
  if (frameLog.on && frameLog.orbit) { orbitStep(); }
  if (tiles) {
    // behind the loading screen the tiles load many at once (tiles.js RUSH_DECODES). Fast mode only: a phone keeps its small peak of memory
    tiles.rush = FAST && !!introFlight.flight && introFlight.flight.state === 'primed';
    if (!glide || !glide.drawing() || filmPlaying) tiles.update(now);   // (glide: a tile comes and goes between two key pictures, never inside one)
  }
  if (moved || mapLayers.dirty) { mapLayers.dirty = false; mapLayers.update(); }
  labels.update(now);
  // water in view moves: keep drawing (water.js, ?water=1). With the camera at rest and the clean still on (rest.js), the still goes
  // on as a running mean instead: a plain frame each time would stop the still for good over any view with the lake in it
  const waterMoving = !!(water && water.update(now));
  if (waterMoving && (moving || !rest)) dirty = true;
  // While the film plays (film.js) the canvas is under it. The live city goes on LOADING (tiles.update above) but draws nothing:
  // on the owner's Mac each live frame under the film held the film up (measured 2026-11-12: 234 of 757 film frames dropped,
  // one gap of 1.3 s). What changed stays marked (`dirty`), and is drawn under the film's last frame when the film has ended.
  if (filmPlaying) return;
  if (nightHold) return;   // the night programs are compiling (precompileNight): the canvas keeps its last picture, what changed stays marked
  if (glide) {
    if (!(moved || dirty || glide.busy() || frameLog.on)) {
      if (rest && (rest.more() || waterMoving) && now - restFrom >= REST.WAIT_MS) { rest.render(); frames++; }
      return;
    }
    if (rest) { rest.reset(); restFrom = now; }
    const stale = moved || dirty; dirty = false;
    const t0 = performance.now();
    glide.frame(stale, moved, now);
    adapt.lastDraw = now; adapt.movingDraw = moving;
    if (!frames) { try { window.loaderSceneReady?.(); } catch (e) {} }
    if (frameLog.on) { frameLog.cpu.push(performance.now() - t0); frameLog.scales.push(adapt.scale); if (frameLog.last) frameLog.dts.push(now - frameLog.last); frameLog.last = now; }
    frames++;
    return;
  }
  if (!(moved || dirty || steadySoft || frameLog.on)) {
    // nothing changed: one more frame of the clean still, until it is complete
    if (rest && (rest.more() || waterMoving) && now - restFrom >= REST.WAIT_MS) { rest.render(); frames++; }
    return;
  }
  if (rest) { rest.reset(); restFrom = now; }
  const changed = dirty && !moving;   // (the content changed with the camera at rest: the steady picture starts its still again)
  dirty = false; steadySoft = false;
  followShadow(moving);
  dome.position.copy(camera.position);
  const t0 = performance.now();
  if (steady) { steady.render(adapt.scale, moving || adapt.scale < 1, changed); if (steady.more()) steadySoft = true; }
  else renderer.render(scene, camera);
  adapt.lastDraw = now; adapt.movingDraw = moving;
  if (!frames) { try { window.loaderSceneReady?.(); } catch (e) {} }
  if (frameLog.on) { frameLog.cpu.push(performance.now() - t0); frameLog.scales.push(adapt.scale); if (frameLog.last) frameLog.dts.push(now - frameLog.last); frameLog.last = now; }
  frames++;
}
requestAnimationFrame(frame);

function orbitStep() {
  // a slow orbit around the target: the motion the frame-time number is taken in
  const off = camera.position.clone().sub(controls.target);
  off.applyAxisAngle(new THREE.Vector3(0, 1, 0), THREE.MathUtils.degToRad(frameLog.degPerFrame));
  camera.position.copy(controls.target).add(off); camera.lookAt(controls.target);
}

// ── the loading screen (js/loader.js, the old app's, unchanged) and the opening flight ──────────────────────
// The loading card reads "the map" through these few names (loader.js readings()): the streets and plain city are in, the
// Blender buildings in view are standing (counted per building), the light is drawn. Every number is v2's own, measured.
const inViewTiles = () => tiles ? [...tiles.tiles.values()].filter((s) => s.want && s.inView) : [];
const tilesSettled = () => !!tiles && !!tiles.last && inViewTiles().every((s) => s.have);
let cityDone = false;
cityReady.then(() => { cityDone = true; });
map.tilesLoaded = () => cityDone && tilesSettled();
window.slopesApartments = {
  data: { get buildings() { return { length: inViewTiles().reduce((n, s) => n + (s.def.buildings || []).length, 0) }; } },
  count: { get names() { return { length: inViewTiles().reduce((n, s) => n + (s.have ? (s.def.buildings || []).length : 0), 0) }; } },
  readyToReveal: () => true,
};
window.CityLighting = { get stats() { return { draws: frames > 0 ? 1 : 0, failures: [] }; } };

const INTRO_EASE = [(t) => 0.5 - 0.5 * Math.cos(Math.PI * t), (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)];
// The flight's pose at a time (ms from its start): the same poses, lengths and easings as the live legs below, worked out
// the way maplite's easeTo does it (each leg starts from the camera's own reading of the pose before it). The film (film.js)
// is drawn at these poses, and a person who takes the camera during the film gets the live camera at the film's pose.
function introPoseAt() {
  const w = (d) => ((d % 360) + 540) % 360 - 180, ll = (c) => ({ lng: c[0], lat: c[1] }), keep = map.pose();
  map.setPose(INTRO.start); const f1 = map.pose();
  const t1 = { center: ll(INTRO.crest.center), zoom: INTRO.crest.zoom, pitch: INTRO.crest.pitch, bearing: f1.bearing + w(INTRO.crest.bearing - f1.bearing) };
  map.setPose({ ...t1, center: [t1.center.lng, t1.center.lat] }); const f2 = map.pose();
  const t2 = { center: ll(INTRO.end.center), zoom: INTRO.end.zoom, pitch: INTRO.end.pitch, bearing: f2.bearing + w(INTRO.end.bearing - f2.bearing) };
  map.setPose({ ...keep, center: [keep.center.lng, keep.center.lat] });
  const legs = [{ from: f1, to: t1, ms: INTRO.leg1Ms, ease: INTRO_EASE[0] }, { from: f2, to: t2, ms: INTRO.leg2Ms, ease: INTRO_EASE[1] }];
  return (ms) => { let L = legs[0], k = ms / L.ms; if (ms > L.ms) { L = legs[1]; k = Math.min(1, (ms - legs[0].ms) / L.ms); }
    const e = L.ease(Math.max(0, k)), lerp = (a, b) => a + (b - a) * e;
    return { center: [lerp(L.from.center.lng, L.to.center.lng), lerp(L.from.center.lat, L.to.center.lat)], zoom: lerp(L.from.zoom, L.to.zoom), pitch: lerp(L.from.pitch, L.to.pitch), bearing: lerp(L.from.bearing, L.to.bearing) }; };
}
function primeIntro() {
  const F = introFlight.flight = { state: 'primed', leg: 0, cancelledBy: null };
  map.jumpTo(INTRO.start);
  const cancel = (why) => { if (F.state === 'done' || F.state === 'cancelled') return; F.state = 'cancelled'; F.cancelledBy = why; map.stop(); };
  controls.addEventListener('start', () => cancel('input'));
  const leg = (n) => {
    F.leg = n;
    if (n === 1) map.easeTo({ ...INTRO.crest, duration: INTRO.leg1Ms, essential: true, easing: INTRO_EASE[0] }, { introLeg: 1 });
    else map.easeTo({ ...INTRO.end, duration: INTRO.leg2Ms, essential: true, easing: INTRO_EASE[1] }, { introLeg: 2 });
  };
  map.on('moveend', (e) => {
    if (F.state !== 'flying' || e.introLeg !== F.leg) return;
    const p = map.pose(), want = F.leg === 1 ? INTRO.crest : INTRO.end;
    if (Math.abs(p.zoom - want.zoom) > 1e-3) { F.state = 'cancelled'; F.cancelledBy = 'camera moved'; return; }
    if (F.leg === 1) leg(2); else F.state = 'done';
  });
  return { fly: () => { if (F.state === 'primed') { F.state = 'flying'; leg(1); } }, cancel };
}
let intro = null;
function liftVeil(reason) {
  const veil = $('veil');
  if (!veil || veil.classList.contains('lift')) return;
  try { window.loaderDone?.({ reason }); } catch (e) {}
  timings.reveal = performance.now() - timings.start; timings.revealReason = reason;
  veil.classList.add('lift');
  setTimeout(() => veil.remove(), INTRO.liftMs + 200);
  if (intro) intro.fly();
}
function skipIntro() {
  if (intro) intro.cancel('skipped');
  const veil = $('veil'); if (veil) veil.remove();
}
// The opening flight as a film (film.js): the film plays over the canvas, the live city loads for the flight's END under it,
// and the film fades out when it has ended and the live picture under its last frame is complete.
let film = null, filmPlaying = false;
// The film's camera in THIS window. A pose's zoom means metres per pixel at the centre, so maplite puts the camera farther
// away in a taller window. The film was drawn in a window FILM.H high and is shown at this window's height: the same camera
// here is the pose with a lower zoom, by log2(FILM.H / this height). (Without it the live city under the film's last frame was
// 10 % nearer than the film in a 1300 px window: seen 2026-11-12.)
const filmPose = (p) => ({ ...p, zoom: p.zoom - Math.log2(FILM.H / Math.max(1, canvas.clientHeight)) });
function playFilm() {
  const F = introFlight.flight, poseAt = introPoseAt();
  F.state = 'film';
  liftVeil('film');                                           // (the live flight does not start: its state is not 'primed')
  filmPlaying = true; if (glide) glide.drop();                // (glide: no key picture is half drawn while the film plays)
  film.play().catch(() => { filmPlaying = false; film.end(0, 'failed'); F.state = 'done'; dirty = true; });   // (a browser that will not play it: the live city at the flight's end)
  let over = false;
  const done = (ms, state) => { if (over) return; over = true; filmPlaying = false; film.end(ms, state); dirty = true; };
  controls.addEventListener('start', () => {                  // a person takes the camera: the live camera at the film's pose, now
    if (over) return;
    map.jumpTo(filmPose(poseAt(Math.min(film.timeMs(), INTRO.leg1Ms + INTRO.leg2Ms))));
    F.state = 'cancelled'; F.cancelledBy = 'input'; done(FILM.CUT_MS, 'cancelled');
  });
  film.el.addEventListener('ended', () => {
    const t0 = performance.now(); filmPlaying = false; dirty = true;   // the live city draws again, under the film's last frame
    const wait = setInterval(() => {
      if (over) { clearInterval(wait); return; }
      const g = window.__v2ground ? window.__v2ground.stats() : null;
      const live = map.tilesLoaded() && (!tiles || tiles.active === 0) && (!g || (g.missing === 0 && g.loading === 0 && g.waitingUpload === 0)) && (!rest || !rest.more());
      if (live || performance.now() - t0 >= FILM.HOLD_MS) { clearInterval(wait); if (F.state === 'film') F.state = 'done'; film.stats.heldMs = Math.round(performance.now() - t0); done(FILM.FADE_MS, 'done'); }
    }, 100);
  });
}
if (INTRO.on) {
  intro = primeIntro();
  let filmOK = null, filmAsked = FILM.ON && FAST && filmFits();
  if (filmAsked) {
    map.jumpTo(filmPose(INTRO.end));                          // the live city loads for the END of the flight from the first moment
    filmPlan().then((have) => { if (!filmAsked) return; if (!have || !filmFits()) { filmOK = false; return; }   // (is there a film of THIS city?)
      film = installFilm(); film.ready.then((ok) => { filmOK = ok; }); });
  }
  const noFilm = () => { filmAsked = false; if (film) { film.end(0, 'failed'); film = null; } map.jumpTo(INTRO.start); };   // back to the live flight
  const t0 = performance.now();
  let inViewAt = 0;
  const gate = setInterval(() => {
    const ms = performance.now() - t0;
    if (!$('veil')) { clearInterval(gate); return; }
    if (filmAsked) {
      // (the film element's own state counts too: on a page that was busy for long, this timer can run before the element's
      // "ready" event has been handed over, and a film that is ready must not be dropped for being late)
      const ready = film && (filmOK || (filmOK === null && film.el.readyState >= 4));
      if (ready && ms >= INTRO.minVeilMs) { clearInterval(gate); playFilm(); return; }
      if (filmOK === false || (!ready && ms >= FILM.WAIT_MS)) noFilm(); else return;
    }
    const inView = map.tilesLoaded() && frames > 0 && ms >= INTRO.minVeilMs;
    if (inView && !inViewAt) inViewAt = ms;
    // ...and, for at most restWaitMs more, until the tiles around the view and the photograph on the ground are in too: what still
    // loads under the first second of the flight makes it stutter (52 to 57 ms a frame against 43, measured 2026-11-12)
    const g = window.__v2ground ? window.__v2ground.stats() : null;   // (the aerial photograph's tiles of this view: ground.js)
    const rest = ((!tiles || tiles.active === 0) && (!g || (g.missing === 0 && g.loading === 0 && g.waitingUpload === 0))) || ms - inViewAt >= INTRO.restWaitMs;
    if ((inView && rest) || ms >= INTRO.maxVeilMs) { clearInterval(gate); liftVeil(ms >= INTRO.maxVeilMs ? 'ceiling' : 'ready'); }
  }, 200);
} else skipIntro();

Promise.all([cityReady, tilesReady, routeReady]).then(([stats, man]) => {
  timings.ready = performance.now() - timings.start;
  const n = man ? (man.tiles || []).length : 0;
  status(n ? `Ready · ${n} Blender tile${n > 1 ? 's' : ''}` : 'Ready', true);
  dirty = true;
});

// ── names over the city, picking a building, its card ─────────────────────────────────────────────
const labels = new Labels({ camera, canvas, container: $('markers'), scene, phone: PHONE,
  pickRoots: () => [cityGroup, ...(tiles ? [tiles.group] : [])], onCard: showCard,
  field, obstacles: () => markers.pinRects(), liftOf: coverLift, modelHeightAt, outlineHidden });   // names hide behind buildings, keep off the finder's pins
markers.onPins = () => { labels.dirty = true; };
Promise.all([tilesReady, routeReady, setupDone]).then(([man, cat]) => {
  labels.add(blenderItems(man));
  labels.add(homeItems(homesList, man));
  labels.add(campusItems(cat.buildings, cat.doors));
});
const cardEl = $('card');
function showCard(it) {
  if (!it) { cardEl.hidden = true; return; }
  const kind = it.home ? 'Apartment' : it.kind === 'campus' || it.code ? 'UT building' : 'Building';
  const facts = [];
  if (it.code) facts.push(it.code);
  if (it.home?.addr) facts.push(it.home.addr);
  if (it.top > 3) facts.push(Math.round(it.top) + ' m tall');
  cardEl.innerHTML = `<p class="k">${kind}</p><h2>${esc(it.name)}</h2>${facts.length ? `<p>${facts.map(esc).join(' · ')}</p>` : ''}` +
    `<button class="x" type="button" aria-label="Close">×</button><div class="acts">` +
    (it.home ? `<button class="go" type="button" data-a="walks">Walks to class</button>` : '') +
    `<button type="button" data-a="fly">Fly closer</button></div>`;
  cardEl.hidden = false;
  cardEl.querySelector('.x').onclick = () => labels.close();
  cardEl.querySelector('[data-a="fly"]').onclick = () => {
    const [lng, lat] = toLonLat(it.x, it.z);
    map.easeTo({ center: [lng, lat], zoom: 17.4, pitch: 62, duration: 1400, essential: true });
  };
  const w = cardEl.querySelector('[data-a="walks"]');
  if (w) w.onclick = () => { labels.close(); window.finderOpen?.(); setTimeout(() => window.finderSelect?.(it.home.id), 50); };
}
// a click (not a drag) on the city picks the building under it
let downAt = null;
canvas.addEventListener('pointerdown', (e) => { downAt = { x: e.clientX, y: e.clientY, t: performance.now() }; });
canvas.addEventListener('pointerup', (e) => {
  if (!downAt) return;
  const moved = Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y), ms = performance.now() - downAt.t; downAt = null;
  if (moved < 6 && ms < 500) labels.pick(e.clientX, e.clientY);
});
addEventListener('keydown', (e) => { if (e.key === 'Escape' && !cardEl.hidden) labels.close(); });

// the old app's apartment finder (js/finder.js, unchanged), on maplite.js
import('./finder-boot.js').catch((e) => console.warn('[v2] finder', e.message));

// ── hooks for the verify scripts (read-only, plus a timed orbit) ──────
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : null; };
const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * p))] : null; };
{ const p0 = params.get('tod'), s = $('tod-slider'); if (p0 != null && isFinite(+p0) && LIGHT_B_SKY) { if (s) s.value = p0; setTimeOfDay(+p0); } }
window.__v2 = {
  // the visitor's time of day (0 = Light B, 1 = night); returns the sun it set
  setTimeOfDay: (t) => { const s = $('tod-slider'); if (s) s.value = t; return setTimeOfDay(t); }, timeOfDay: () => todNow,
  THREE, scene, camera, controls, renderer, city, LOOK, VIEW, TILES, FAR, STEADY, steady: () => steady, REST, rest: () => rest, FLY, fly: () => controls.state(), field, COVER, coverStats, tileStreamer: () => tiles,
  ready: Promise.all([cityReady, tilesReady, routeReady, wires, lamps]),
  tiles: () => tiles && tiles.summary(),
  exactProbe: () => {
    // what a local probe sees of the sky must be the MIRROR sky (LOOK.LIGHT_B.mirror x the stops), as the environment map every other
    // mirror sees: the visible dome is drawn x SKY_DOME_GAIN, so it is switched to the mirror's scale for the probe's six faces
    const u = dome.material.uniforms ? dome.material.uniforms.scale.value : new THREE.Vector3(), was = u.clone();   // (?skykey: no uniforms)
    if (LOOK.PROBE_MIRROR_SKY) u.set(...mirrorScale);
    const ms = exactProbe(renderer, scene); u.copy(was); dirty = true; return ms;
  }, groundLit: () => ({ on: GROUND_LIT, bakes: groundLit.bakes, size: groundLit.rt ? groundLit.rt.width : 0 }), glass: () => ({ ...glassState }), clay: () => ({ ...clayState }), glassReal: (k, fp) => { setGlassReal(k); if (fp) setGlassFootprintScale(fp); dirty = true; }, exact: () => ({ tiles: exactState.tiles.length, glass: exactState.tiles.map((t) => t.glass.length), hidden: exactState.hidden, probeMs: exactState.probeMs, probeYs: exactState.probeYs }),
  timings: () => ({ ...timings }),
  // the moment (sky.js): its numbers, and a change of its haze / clouds / exposure inside the page (the sun's direction stays)
  moment: () => (momentNow ? { name: MOMENT.name || null, az: momentNow.az, el: momentNow.el, haze: momentNow.haze, cover: momentNow.C.COVER,
    exposure: momentNow.exposure, skySeen: momentNow.skySeen, wb: momentNow.wb, ms: momentNow.ms, sunRGB: momentNow.sunRGB, nightK: momentNow.nightK, lightsK: momentNow.lightsK, tabFrom: momentNow.tabFrom, groundShade: GROUND_SHADE,
    real: REAL_SKY ? { name: REAL_SKY.name, calib: REAL_SKY.calib, k: REAL_SKY.k, fit: REAL_SKY.fit, photo: !!REAL_SKY.photo } : null } : null),
  setMoment: (o = {}) => {
    if (!MOMENT) return null;
    Object.assign(MOMENT, o, { clouds: { ...(MOMENT.clouds || {}), ...(o.clouds || {}) } });
    const r = applyMoment(MOMENT); dirty = true; return r;
  },
  // swap the real sky inside the page (rule 13: load once, test many); keeps the moment's photo sky. 'param' = the parametric sky
  setSky: async (name, photo) => {
    if (!MOMENT) return null;
    const ph = photo === undefined || photo === '__keep' ? (REAL_SKY && REAL_SKY.photo ? MOMENT.photo : null) : photo;
    REAL_SKY = name && name !== 'param' ? await loadRealSky(name, ph, renderer) : null;
    const r = applyMoment(MOMENT); dirty = true; return r;
  },
  tower: () => towerAt && { ...towerAt }, setHidden, placeCamera: (p) => { skipIntro(); placeCamera(p); }, water: () => water, flyTo, map, INTRO, skipIntro,
  intro: () => introFlight.flight && { ...introFlight.flight }, FILM, film: () => film && { ...film.stats, t: film.timeMs() }, introPoseAt, filmPose, GLIDE, glide: () => glide && { ...glide.stats, busy: glide.busy() }, glideBench: (n) => glide && glide.bench(n),
  labels: () => ({ items: labels.items.length, shown: labels.shown, merged: labels.merged || 0, occluded: labels.occludedN || 0, selected: labels.selected?.name || null }),
  pick: (x, y) => labels.pick(x, y), openCard: (name) => { const it = labels.items.find((i) => i.name === name); if (it) labels.open(it); return !!it; }, requestRoute, drawRoute, redraw: () => { dirty = true; },
  pickApartment: (name) => { const i = apartments.findIndex((a) => a.name === name); if (i >= 0) { aptSel.value = String(i); return update(true); } },
  pickBuilding: (code) => { const i = buildings.findIndex((b) => b.code === code); if (i >= 0) { clsSel.value = String(i); return update(true); } },
  info: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures,
    dpr: renderer.getPixelRatio(), size: [renderer.domElement.width, renderer.domElement.height], reversedDepth: renderer.capabilities.reversedDepthBuffer, frames, steady: steady ? { ...steady.stats } : null,
    shadow: { cache: SHADOW_CACHE, ...shadowStats, extent: shadowExtent, aim: LOOK.SHADOW_AIM.ON && shadowFocus() === shadowAim.p, aimMs: +shadowAim.ms.toFixed(3) }, adapt: { on: adapt.on, floor: adapt.floor, learnedFloor: adapt.learnedFloor, scale: adapt.scale, motionScale: adapt.motionScale, changes: adapt.changes } }),
  async measure(ms = 4000, degPerFrame = 0.15) {
    Object.assign(frameLog, { on: true, orbit: degPerFrame > 0, degPerFrame, dts: [], cpu: [], scales: [], last: 0 });
    await new Promise((r) => setTimeout(r, ms));
    frameLog.on = false;
    return { frames: frameLog.dts.length, medianFrameMs: median(frameLog.dts), p95FrameMs: pct(frameLog.dts, 0.95), medianRenderCallMs: median(frameLog.cpu), medianScale: median(frameLog.scales), ...this.info() };
  },
};
