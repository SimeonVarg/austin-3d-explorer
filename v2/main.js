import {bring, helper} from './opus/again.js';   // (before everything else: a file that did not arrive is asked for again)
import {speed} from './opus/speed.js';   // (first: it must know the materials from the start)
import { clip } from './opus/clip.js';   // (the phone's city: only what the picture can show is drawn)
import {streetLens} from './street-lens.js';
import './opus/pictures.js';
import { FLOW, installFlow } from './opus/flow.js';
import { installOver } from './opus/cars-over.js';
import { shadowAsk, shadowSpare } from './opus/shadow-ask.js';
import {OPUS as OPUS_LOOK,GRADE as OPUS_GRADE,GRADE_UNIFORMS as OPUS_NUMBERS,LITE,gradeInline} from './opus/grade.js';
import {liteHaze} from './opus/lite-haze.js';
import * as HR from './opus/hours.js';
import {installCars} from './opus/cars.js';
import {traffic} from './flow.js';
import {streetLight} from './lamplight.js';
import {installCycles} from './cycles.js';
import {pavementSky,setHorizon,groundDay} from './open-sky.js';
import {deckGrain} from './opus/street-base.js';
import {creekCut, syncBed} from './creek-grade.js';
import {installVehicles} from './vehicles.js';
import {setInteriors} from './interiors.js';
import {installRapid} from './rapid.js';
import {towerFar,towerSkins} from './opus/towers.js';
import {installCampus} from './campus.js';
import { setPavement } from './pavement.js';
// Flyover v2: one three.js renderer for the whole city (no MapLibre).
//   ground + roads + sidewalks + trees + plain extrusions (built in city-worker.js from the repo's data)
//   + the Blender-model tiles (tiles.js, from v2/tiles/manifest.json; ?tiles=test loads the one-building test set)
//   + a walking route (route-worker.js, A* on data/walk_graph.json).
//
// GROUND NOTE: the repo has no elevation model, so the ground is flat at y = 0 (the old app's ground is flat too).
// Every height here is metres above that plane, as in the tile contract.
import * as THREE from 'three';
globalThis.__came = true;   // (all parts of the program are here: the guard in index.html may rest)
import {setStreetMirror} from './street-mirror.js';
import { rest as breathe, paceFrame, pace, room, parts as paceParts, LATE } from './opus/pace.js';
import { startWarm, warmBusy } from './opus/warm.js';
import { FlyControls, CollisionField, FLY } from './flycam.js';
import { LOOK, QUALITY, FAST, PHONE_QUERY } from './look.js';
import { installSteady, STEADY, PX } from './steady.js';
import { installRest, REST } from './rest.js';
import { ORIGIN, setOrigin, toLocal, toLonLat } from './geo.js';
import { TileStreamer, TILES, FAR, setAOPixelScale } from './tiles.js';
import { COVER, objectArrays, outlinesNear, coveredBy } from './covers.js';
import { BAKE, lend, away, listOf, finHas, finHeights } from './opus/bake.js';   // (?bake=1: work on a block's lists in a worker, without a copy)
import { MapLite, MarkerLayer, MercatorCoordinate, easePose } from './maplite.js';
import { MapLayers } from './map-layers.js';
import { Labels, blenderItems, homeItems, campusItems } from './labels.js';
import { installGround } from './ground.js';
import { exactPrepare, exactProbe, exactState } from './exact-pilot.js';
import { austinToUtc, sunPosition, buildMoment, momentSky, cloudGLSL, cloudShellGLSL, coverThreshold, nightGLSL, SKY_TABLE, sunTransmittance } from './sky.js';
import { loadRealSky, placeRealSky, realAt, realSkyGLSL, realSkyUniforms, setAnisotropy } from './sky-real.js';
import { glassPrepare, glassState, setGlassReal, setGlassFootprintScale } from './glass.js';
import { clayPrepare, clayState, setRoofGlassData } from './clay.js';
import { installWires } from './wires.js';
import { installLamps } from './lamps.js';
import { FILM, filmFits, filmPlan, installFilm } from './film.js';
import { GLIDE, installGlide } from './glide.js';
import { GROUND_LOOK } from './street-look.js';

{ const q = new URLSearchParams(location.search); if (q.get('opus') === '1') TILES.MAX_DECODES = +(q.get('decodes') || 8); }   // more blocks on their way at once: the work on each waits between two pictures (opus/pace.js), so the city is full in half the time
const params = new URLSearchParams(location.search);
// exact-photo pilot: put the sun where it stood in a photograph (?sunaz=242.4&sunel=20.2); absent = the app's own sun
if (params.get('sunaz')) LOOK.SUN_AZIMUTH_DEG = +params.get('sunaz');
if (params.get('sunel')) LOOK.SUN_ELEVATION_DEG = +params.get('sunel');
// a night moment's lit-window radiance, in units of 1e-4 (?nightwin=2,1.5,0.9 = the first pass of 2026-10, before 2026-12-16)
{ const w = (params.get('nightwin') || '').split(',').map(Number); if (w.length === 3 && w.every((v) => isFinite(v) && v >= 0)) LOOK.MOMENT.NIGHT.WINDOWS = w.map((v) => v * 1e-4); }
// ...and how they group: ?nightunit=<windows per unit>,<floor bias> (?nightunit=1,0 = one window at a time, before 2026-12-16)
{ const u = (params.get('nightunit') || '').split(',').map(Number); if (u.length === 2 && u[0] >= 1 && u[1] >= 0 && u[1] <= 1) Object.assign(LOOK.MOMENT.NIGHT, { UNIT_BAYS: u[0], FLOOR_BIAS: u[1] }); }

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
    for (const k of ['haze', 'cover', 'exposure', 'sun', 'ms', 'sat']) if (params.get(k)) spec[k] = +params.get(k);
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
    MOMENT = spec;
  } catch (e) { console.warn('[v2 moment]', e.message); }
}
// A real captured sky (sky-real.js): ?sky=NAME (v2/data/sky/skies.json), or the sky a moment preset names ("sky", and "photo" for
// the owner's photo's own sky). ?sky=NAME without a moment: Light B's sun azimuth, the HDRI's own sun elevation (so the light
// agrees with the sky it shows). ?sky=param: the parametric sky of #551 for a moment preset that names a real one.
let REAL_SKY = null;
{
  const want = HR.hourSky(params.get('sky') || (MOMENT && MOMENT.sky) || null, MOMENT?.el);
  if (MOMENT) HR.hourPrepare(LOOK, MOMENT.el, MOMENT);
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
 // Live camera exposure for absolute sources in the local interiors.
 // HDR reflection probes are scene-referred and do not tone-map.
 #ifdef TONE_MAPPING
   #define v2NightRadiance (1.0/max(1.0,abs(toneMappingExposure)))
 #elif defined(V2_MIRROR_RADIANCE)
   #define v2NightRadiance V2_MIRROR_RADIANCE
 #else
   #define v2NightRadiance 1.0
 #endif
uniform float v2PxD;
#define fwidth(x) (fwidth(x) * (1.0 + v2PxD))
#define dFdx(x) (dFdx(x) * (1.0 + v2PxD))
#define dFdy(x) (dFdy(x) * (1.0 + v2PxD))
#define v2LodBias log2(1.0 + v2PxD)
`;
THREE.ShaderChunk.map_fragment = THREE.ShaderChunk.map_fragment.replace('texture2D( map, vMapUv )', 'texture2D( map, vMapUv, v2LodBias )');
const GROUND_LIT = GROUND_SHADE && params.get('groundlit') !== '0';
// Soft dusk is opt-in and independent of ambient occlusion. All
// incident and reflected light stays in scene units until the final draw.
const late=params.get('twilight')==='1' && MOMENT && !REAL_SKY && !matchMedia(PHONE_QUERY).matches;
const twilight=late?THREE.MathUtils.smoothstep(MOMENT.el,-12.9,-8.3)*(1.-THREE.MathUtils.smoothstep(MOMENT.el,-.4,4.4)):0;
if(twilight>.001){
 THREE.ShaderChunk.common+='\n#define UT_BLUE '+twilight.toFixed(4)+'\n';
 THREE.ShaderChunk.tonemapping_fragment=`
 #if defined(TONE_MAPPING) && defined(UT_BLUE) && (defined(STANDARD)||defined(LAMBERT)||defined(PHONG))
  {
   float lum=dot(gl_FragColor.rgb,vec3(.2126,.7152,.0722))*toneMappingExposure;
   float mid=toneMappingExposure<0.?0.:1.-smoothstep(.011,.21,lum);
   gl_FragColor.rgb*=1.+vec3(1.28,1.55,1.721)*UT_BLUE*mid;
  }
 #endif
 `+THREE.ShaderChunk.tonemapping_fragment;
}
HR.hourWindows(THREE, THREE.ShaderLib);
const streetPools=await streetLight(THREE,params,MOMENT?.el,matchMedia(PHONE_QUERY).matches);
const groundRadius=params.get('bounce')==='1';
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
  HR.hourBind(THREE, u);
  if(streetPools && u.v2Pools && u.v2PoolPower){
    u.v2Pools.value=streetPools.value;
    u.v2PoolPower.value=streetPools.power;
  }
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
        v2dark += 1.0 - ( ( v2s.x >= 0.0 && v2s.x <= 1.0 && v2s.y >= 0.0 && v2s.y <= 1.0 ) ? textureLod( v2GroundLit, v2s, ${groundRadius?'bounceLevel':'0.0'} ).r : 1.0 ); v2n0 += 1.0;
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
    // A pixel high over the street receives light from a broader area.
    // Project an approximately 0.55h patch into the map, accounting for
    // the sun camera's scale. Blend levels continuously during motion.
    ${groundRadius?`
    float surfaceRate = max(length(v2M[0].xy),length(v2M[2].xy)) * float(textureSize(v2GroundLit,0).x);
    float bounceLevel = log2(max(1., surfaceRate*.55*v2p.y));`:''}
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
const SHOW_ONCE = params.get('showonce') !== '0';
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
  BOUNDS: params.get('north') === '1'
    ? { minX: -11350, maxX: 11500, minZ: -13450, maxZ: 13750 }
    : { minX: -2600, maxX: 2600, minZ: -2000, maxZ: 4200 },
  START: { target: [-260, 0, 60], distance: 1350, polarDeg: 56, azimuthDeg: 28 },   // ?intro=0 (the verify scripts), and where the flight stops if it is cut short
  FLY_MS: 1100,
};

// ── the opening (v3, 31 Dec 2026): the loading screen (loader3.js) shows the first picture of this flight at night; then the flight itself, in one
// straight, calm pull back from behind the Capitol dome over the campus, with downtown in the picture all the time. Each picture of the way was looked at (opus-proof/open).
// Poses are MapLibre's (centre, zoom, pitch, bearing); maplite.js turns them into v2's camera. A zoom means metres per pixel, so the same zoom puts the camera
// farther away in a taller window. These zooms are for a window HIGH points high; asked for here they fit this window: the camera stands at the same place in each.
const WAY3 = { HIGH: 730, MS: 16000, HOLD: 900, UP: 6500, DOWN: 5200, LEG1: 4500,   // stands still while the screen fades, gathers speed, holds it, slows down
  start: { center: [-97.742116, 30.269902], zoom: 16.5359, pitch: 79.5, bearing: 198 },
  end: { center: [-97.736501, 30.289987], zoom: 16.4478, pitch: 74, bearing: 202 } };
const way3 = (() => {   // how much of the way lies behind the camera at a time, and its speed there
  const { MS, HOLD, UP, DOWN } = WAY3, run = MS - HOLD - UP - DOWN, all = UP / 2 + run + DOWN / 2, f = (u) => u / 2 - Math.sin(Math.PI * u) / (2 * Math.PI);
  return { at: (ms) => { const t = Math.max(0, Math.min(MS, ms) - HOLD); return (t < UP ? UP * f(t / UP) : t < UP + run ? UP / 2 + t - UP : all - DOWN * f((MS - HOLD - t) / DOWN)) / all; },
    speed: (ms) => { const t = ms - HOLD; return (t < 0 ? 0 : t < UP ? (1 - Math.cos(Math.PI * t / UP)) / 2 : t < UP + run ? 1 : (1 - Math.cos(Math.PI * (MS - ms) / DOWN)) / 2) / all; } };
})();
const fitted = (p) => ({ ...p, zoom: p.zoom + Math.log2(Math.max(200, canvas.clientHeight) / WAY3.HIGH) });
const between = (a, b, k) => { const m = (x, y) => x + (y - x) * k; return { center: [m(a.center[0], b.center[0]), m(a.center[1], b.center[1])], zoom: m(a.zoom, b.zoom), pitch: m(a.pitch, b.pitch), bearing: m(a.bearing, b.bearing) }; };
// The visitor changed the hour (opus/hour-switch.js): the page opens where he stood, without the flight. One time: loading the page again is a new visit
const STAY = (() => { try { const s = JSON.parse(sessionStorage.getItem('v3-stay') || 'null'), p = s && s.pose; sessionStorage.removeItem('v3-stay'); return p && s.moment === params.get('moment') && Date.now() - s.t < 6e5 && [...p.center, p.zoom, p.pitch, p.bearing].every(Number.isFinite) ? p : null; } catch (e) { return null; } })();
export const INTRO = {
  on: params.get('intro') !== '0',
  get start() { return STAY || fitted(WAY3.start); },
  get crest() { return STAY || fitted(between(WAY3.start, WAY3.end, way3.at(WAY3.LEG1))); },   // (a place on the way, no stop: the first part ends here, and a slow card may take the second part slower)
  get end() { return STAY || fitted(WAY3.end); },
  leg1Ms: STAY ? 1 : WAY3.LEG1,
  leg2Ms: STAY ? 1 : WAY3.MS - WAY3.LEG1,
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
// Dots of the canvas for each point of the page. resize() works it out again each time (23 Dec): it was read once, and at a browser zoom of 50 % the page is
// twice as wide and twice as high, so the canvas had four times the dots of the screen.
const screenDots = () => Math.min(devicePixelRatio || 1, PHONE ? QUALITY.MAX_PIXEL_RATIO_PHONE : QUALITY.MAX_PIXEL_RATIO);
let DPR = screenDots();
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
// (23 Dec) Never with the lens (?optics=1, street-lens.js): it has no lens and no smooth flight (opus/flow.js), so built-in Intel graphics on a screen with more
// than one dot for a point got another picture than everybody else, and a whole new city for each picture of a flight.
const LENS_LOOK = !PHONE && !GLIDE.ON && params.get('optics') === '1' && +params.get('contact') > 0;
const STEADY_ON = !GLIDE.ON && steadyProbe.can && (params.has('steady') ? params.get('steady') !== '0' : !LENS_LOOK && FAST && STEADY_SHRINKS && (steadyLearned == null ? QUALITY.STEADY_GPU.test(steadyProbe.gpu) : steadyLearned));
try {
  // (with the lens the city is smoothed in a picture of its own, and the canvas only gets that one as a whole: its own smoothing did nothing and cost 32 bytes for each dot. ?canvasaa=1 = as before)
  renderer = new THREE.WebGLRenderer({ canvas, antialias: QUALITY.MSAA && !STEADY_ON && !GLIDE.ON && (!LENS_LOOK || params.get('canvasaa') === '1'), powerPreference: 'high-performance',
    reversedDepthBuffer: params.get('revdepth') !== '0' });
  renderer.noisePicture = params.get('opus') === '1' && params.get('nz') !== '0';   // (22 Dec) one small picture for all noise patterns: tools/patch-waitless.mjs
  // The trees (trees.js, trees-real.js) ask the canvas whether the edges of their leaves are smoothed. With the lens they are, in its own picture: the answer stays yes.
  { const gl = renderer.getContext(); if (LENS_LOOK && !STEADY_ON && QUALITY.MSAA && !gl.getContextAttributes().antialias) { const ask = gl.getContextAttributes.bind(gl); gl.getContextAttributes = () => ({ ...ask(), antialias: true }); } }
  // (24 Dec) The first corner of a triangle gives its flat values, not the last one (?corner=0 = the last one, as before). Direct3D and Metal work that way by themselves; for the
  // other rule the browser puts a step of its own between the corners and the dots of each such triangle: a whole picture took 67 ms with it and 50 without it, and looked the same.
  // (30 Dec) A chip that cannot compare in a shadow picture gets a page that compares by itself (opus/shadow-ask.js): without it the whole city lies in shade.
  { const say = params.get('shadowspare'); if (say === '1' || (LITE || /Apple/.test(navigator.vendor)) && say !== '0' && !shadowAsk()) { shadowSpare(renderer.getContext(), renderer.capabilities.reversedDepthBuffer); window.__shadowSpare = true; } window.__shadowSaid = shadowAsk.said; }
  if ((LITE || params.get('opus') === '1') && params.get('corner') !== '0') { const x = renderer.getContext().getExtension('WEBGL_provoking_vertex'); if (x) x.provokingVertexWEBGL(x.FIRST_VERTEX_CONVENTION_WEBGL); }
} catch (e) {
  status('This map needs WebGL 2, which this browser does not offer.');
  try { window.loaderWebglFailed?.(); } catch (x) {}   // (js/loader.js says so on the loading screen, which stayed for ever)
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
  speed.nearFirst = zMode === 2;
  window.__v2setZSort = (m) => { zMode = m; zFrame += 2; renderer.setOpaqueSort(m ? nearFirst : null); };   // (a test handle: 0 = three.js's own order)
  zStamp = (cam) => { zFrame++; zc.setFromMatrixPosition(cam.matrixWorld); };
}
renderer.outputColorSpace = THREE.SRGBColorSpace;
const lens = params.get('lens')==='1' && MOMENT && (MOMENT.el>9 || HR.hourLens()) && !REAL_SKY?.photo;
// 'standard': Blender's Standard view (exposure, then the sRGB curve) below LOOK.TONE_SHOULDER, and above it the highlight
// roll-off of Khronos PBR Neutral, WITHOUT Neutral's dark offset (which subtracts the darkest channel from dark colours and turned
// every shade navy). Shade and mid-tones are exactly the Blender renders'; a sunlit white roof rolls off instead of clipping flat.
const WRITTEN = Object.fromEntries(Object.entries(OPUS_NUMBERS).map(([k, u]) => [k, +u.value]));   // the numbers that gradeInline writes into the text
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', `
${LITE && lens ? gradeInline() + '\nvec3 liteTone( vec3 color );\nvec3 CustomToneMapping( vec3 color ) { return pow( opusGrade( pow( max( liteTone( color ), 0. ), vec3( .4545 ) ) ), vec3( 2.2 ) ); }\nvec3 liteTone' : 'vec3 CustomToneMapping'}( vec3 color ) {
  const float S = ${(lens ? (OPUS_LOOK ? .52 : .39) : LOOK.TONE_SHOULDER).toFixed(4)};
  const float Desaturation = 0.15;
  color *= toneMappingExposure;${MOMENT && (MOMENT.sat ?? 1) !== 1 ? `
  color = max(mix(vec3(dot(color, vec3(0.2126, 0.7152, 0.0722))), color, ${(+MOMENT.sat).toFixed(4)}), 0.0);   // the photo camera's saturation (moment)` : ''}
  ${lens?`
  float y709=dot(color,vec3(.2126,.7152,.0722));
  color=mix(vec3(y709),color,.944);
  color*=mix(.84,1.026,smoothstep(.018,.31,y709));
  color+=vec3(.0021,.0027,.0032)*(1.-smoothstep(.005,.07,y709));
  `:''}
  float peak = max( color.r, max( color.g, color.b ) );
  if ( peak < S ) return color;
  float d = 1. - S;
  float newPeak = 1. - d * d / ( peak + d - S );
  color *= newPeak / peak;
  float g = 1. - 1. / ( Desaturation * ( peak - newPeak ) + 1. );
  return mix( color, vec3( newPeak ), g );
}${LITE && lens && SHOW_ONCE ? `
// graded colour (2.2) straight to the screen's code (sRGB) with one short fraction (largest error .7 of 255) in place of six powers
vec3 liteShow( vec3 color ) { vec3 c = opusGrade( pow( max( liteTone( color ), 0. ), vec3( .4545 ) ) ); return max( c * ( c * ( c * 2.24876509 + .50587169 ) - .01089611 ) / ( c * ( c * 2.34038804 + .37467138 ) + .02541023 ), 0. ); }` : ''}`);
if (LITE && lens && SHOW_ONCE) {
  THREE.ShaderChunk.tonemapping_fragment = '#if defined( TONE_MAPPING )\n\tgl_FragColor.rgb = liteShow( gl_FragColor.rgb );\n\t#define LITE_SHOWN\n#endif';
  THREE.ShaderChunk.colorspace_fragment = '#ifndef LITE_SHOWN\n\tgl_FragColor = linearToOutputTexel( gl_FragColor );\n#endif';
}
renderer.toneMapping = { standard: THREE.CustomToneMapping, agx: THREE.AgXToneMapping, aces: THREE.ACESFilmicToneMapping, neutral: THREE.NeutralToneMapping, none: THREE.NoToneMapping }[LOOK.TONE_MAPPING] ?? THREE.AgXToneMapping;
renderer.oneWayOut = params.get('oneform') !== '0' && params.get('opus') === '1' && renderer.toneMapping !== THREE.NoToneMapping;   // the river's mirror draws with the screen's own programs (vendor/three, tools/patch-oneout.mjs)
renderer.toneMappingExposure = LOOK.EXPOSURE;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

const scene = new THREE.Scene();
speed.scene = scene;   // (opus/speed.js)
// (22 Dec) never wait for a card program: a thing whose program is not built yet is left out, and drawn as soon as it is (tools/patch-waitless.mjs). ?waitless=0 = the old way
const waitless = params.get('opus') === '1' && params.get('waitless') !== '0' && renderer.extensions.has('KHR_parallel_shader_compile') ? {scene, pending: new Set(), budget: 1, at: 0, building: new Set(), most: 2, full: false, turn: 1, missed: 0, tick: 1, shade: false, force: false, heard: 0, heardAt: 0} : null;   // (tick: goes on when it makes sense to ask again for what waits)
renderer.waitless = waitless; globalThis.__waitless = waitless;
if (waitless) startWarm(renderer);   // (opus/warm.js: all the programs of the city, built behind the loading screen)
if (waitless) renderer.debug.checkShaderErrors = params.get('shcheck') === '1';   // to ask for the error text of each program makes the page wait for the card (8 s in all); only the tests need it
// The laptop has one power budget: with 6 programs built at once its processor fell to a quarter of its speed and a picture took 80 ms, with 1 it took 25.
// So: 4 at once behind the loading screen, 2 at rest, 1 while the camera moves. ?most=6: always so many.
const MOST = +params.get('most') || 0, CORES = navigator.hardwareConcurrency || 4;
// (23 Dec) What a visitor would see as a hole is never left out because others are being built: the photograph on the ground, the plain ground under it, the far land, water, sky, streets and
// walks (material.v2must: three.js getProgram, lateReady). In 5 of 14 visits the ground was missing for 3 to 15 s after the loading screen: one slow program that was not in the list held it back.
// (24 Dec) ... and the plain houses: beside a busy page a whole opening flight went over a city without one house
const MUST = /^(aerial |horizon land|water|ribbon |near |buildings |opus (street base|plazas|pools))/;
function mustShow() {
  const set = (m) => { for (const q of Array.isArray(m) ? m : [m]) if (q) q.v2must = true; }, all = (o, on) => { on = on || MUST.test(o.name); if (on && o.material) set(o.material); if (!tiles || o !== tiles.group) for (const c of o.children) all(c, on); };
  set(ground.material); set(dome.material); for (const o of scene.children) all(o, false);
}
const inUse = (m) => { const p = renderer.properties.get(m).currentProgram; return !!p && !!p.used && p.used() && !refused.has(p); };
// has the ground really been drawn? (the photograph; without its index, or without one picture of it, the plain ground)
function groundIn() {
  const g = window.__v2ground ? window.__v2ground.stats() : null, L = scene.getObjectByName('aerial ground')?.children || [];
  if (!g || g.failed || (!L.length && g.localFail > 0 && !g.localOk)) return inUse(ground.material);
  return L.some((m) => m.visible && m.count !== 0 && inUse(m.material));
}
let skyTry = 0;
// (24 Dec) A card refuses a program that asks for too much (more than 16 pictures, for one). three.js then draws nothing and says nothing: at sunset the whole ground was missing. So every program is
// looked at once, after its first use (the browser has the answer by then). A refused one is told in the console and does not count as drawn (inUse), and the ground goes on with its plain photograph
const refused = new Set(), looked = new WeakSet(); let lookAt = 0;
function lookPrograms(now) {
  if (now - lookAt < 250) return; lookAt = now; const gl = renderer.getContext(); if (gl.isContextLost()) return;
  for (const p of renderer.info.programs) {
    if (looked.has(p) || p.program === undefined || !p.used()) continue; looked.add(p); if (gl.getProgramParameter(p.program, gl.LINK_STATUS) || gl.isContextLost()) continue;
    refused.add(p); dirty = true; let why = ''; try { why = [gl.getProgramInfoLog(p.program), gl.getShaderInfoLog(p.vertexShader), gl.getShaderInfoLog(p.fragmentShader)].filter(Boolean).join(' | '); } catch (e) {}
    console.error('[v2] the card refuses the program "' + p.name + '" (' + String(p.cacheKey).slice(0, 60) + '): ' + why.replace(/\s+/g, ' ').slice(0, 300));
  }
  if (refused.size) for (const o of scene.getObjectByName('aerial ground')?.children || []) { const M = o.material; if (M && !M.userData.plain && refused.has(renderer.properties.get(M).currentProgram)) { M.userData.plain = true; M.needsUpdate = true; dirty = true; } }
}
globalThis.__refused = refused;
function waitlessStep(now) {
  lookPrograms(now);
  waitless.most = MOST || (warmBusy() ? 1 : veilUp ? Math.max(2, Math.min(4, CORES >> 2)) : wasMoving ? 1 : 2);
  if (skyDue !== null && now - skyTry > 150) { skyTry = now; skyIn(); }
  for (const p of waitless.building) if (p.program === undefined || p.used() || p.isReady()) waitless.building.delete(p);
  const got = globalThis.__warm ? globalThis.__warm.ready : 0;   // (one more of the list is ready: who had no room may ask again)
  if (waitless.full && (waitless.building.size < waitless.most || (got !== waitless.heard && now - waitless.heardAt > 300))) { waitless.heard = got; waitless.heardAt = now; waitless.full = false; waitless.turn++; again(); }
  if (waitless.budget < 1) again();   // (one was new in the last picture: the next one may come)
  waitless.budget = veilUp && VEIL_MS ? 8 : 1; if (!waitless.pending.size || now - waitless.at < 120) return; waitless.at = now; let any = false;
  for (const p of waitless.pending) { if (p.program === undefined || p.used()) waitless.pending.delete(p); else if (p.isReady()) { waitless.pending.delete(p); any = true; } }
  if (any) again();
  function again() { waitless.tick++; dirty = true; if (waitless.shade) { waitless.shade = false; sun.shadow.needsUpdate = true; } }
}
if (zStamp) scene.onBeforeRender = (r, sc, cam) => zStamp(cam);   // (the first hook in the chain; ground.js, trees.js and street.js add theirs over it)
const camera = new THREE.PerspectiveCamera(VIEW.FOV_DEG, 1, VIEW.NEAR_M, VIEW.FAR_M);

// The camera bumps into the buildings and trunks (flycam.js CollisionField: filled from the city worker, the Blender tops, the trees).
const field = new CollisionField();
const controls = new FlyControls(camera, canvas, {
  bounds: VIEW.BOUNDS, field,
  isEasing: () => !!(map && map.isEasing()) || !!flight,
  home: (ms) => map.easeTo({ ...fitted(WAY3.end), duration: ms, essential: true }),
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
// The default sky's clouds (LOOK.DAY_CLOUDS, ?clouds=COVER, ?cloudlit=LIT): the visible dome only. Lit by Light B's sun (its real
// strength, in the dome's own units) with a moment's cloud phase and ambient (LOOK.MOMENT.CLOUDS: G, AMBIENT, BASE_DARK) from the dome's sky.
const DAY_CLOUDS = { ...LOOK.DAY_CLOUDS, ...(params.get('clouds') != null ? { COVER: +params.get('clouds') } : {}),
  ...(params.get('cloudlit') != null ? { LIT: +params.get('cloudlit') } : {}) };
function cloudUniforms(stops) {
  const C = DAY_CLOUDS, K = LOOK.MOMENT.CLOUDS, T = coverThreshold({ COVER: C.COVER, SOFT: C.SOFT, OCTAVES: C.OCTAVES });
  const at = (z) => { let c = stops[0][1]; for (let i = 1; i < stops.length; i++) if (z > stops[i - 1][0]) { const t = Math.min(1, (z - stops[i - 1][0]) / (stops[i][0] - stops[i - 1][0])); c = stops[i - 1][1].map((v, k) => v + (stops[i][1][k] - v) * t); } return c; };
  const mean = [0, 0, 0];
  for (let i = 0; i < 64; i++) { const c = at((i + 0.5) / 64); for (let k = 0; k < 3; k++) mean[k] += c[k] / 64; }   // over the upper half, by solid angle
  return {
    sA: { value: new THREE.Vector4(C.ALT_M, C.SIZE_M, T, C.SOFT) }, sB: { value: new THREE.Vector4(C.OFFSET[0], C.OFFSET[1], C.OCTAVES, C.COVER) },
    sC: { value: new THREE.Vector4(C.SHADE, C.STEP_M, C.HAZE_M, C.OPACITY) }, cSun: { value: new THREE.Vector3(...sunRGB.map((v) => (v / Math.PI) * C.LIT)) },
    cK: { value: new THREE.Vector4(1, C.SILVER, K.G, K.AMBIENT) }, cBase: { value: K.BASE_DARK }, skyMean: { value: new THREE.Vector3(...mean) },
  };
}
function skyMaterial(scale, below, glow, stops = STOPS, clouds = false) {
  clouds = clouds && DAY_CLOUDS.COVER > 0;
  return new THREE.ShaderMaterial({
    name: 'v2-sky',
    uniforms: {
      sines: { value: stops.map((s) => s[0]) }, cols: { value: stops.map((s) => new THREE.Vector3(...s[1])) },
      scale: { value: new THREE.Vector3(...scale) }, below: { value: new THREE.Vector3(...(below || [0, 0, 0])) },
      sunDir: { value: sunDir }, sunColor: { value: new THREE.Vector3(...sunRGB.map((v) => v / sunMax)) }, glow: { value: glow },
      ...(clouds ? cloudUniforms(stops) : {}),
    },
    defines: { N: STOPS.length, HAS_BELOW: below ? 1 : 0, CLOUDS: clouds ? 1 : 0 },
    vertexShader: /* glsl */`
      varying vec3 vDir;
      void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */`
      uniform float sines[N]; uniform vec3 cols[N]; uniform vec3 scale, sunColor, sunDir, below; uniform float glow;
      #if CLOUDS
      uniform vec4 sA, sB, sC, cK; uniform vec3 cSun, skyMean; uniform float cBase;
      ${cloudGLSL}
      ${cloudShellGLSL}
      #endif
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        float z = d.y;
        vec3 c = cols[0];
        for (int i = 1; i < N; i++) {
          if (z > sines[i - 1]) c = mix(cols[i - 1], cols[i], clamp((z - sines[i - 1]) / (sines[i] - sines[i - 1]), 0.0, 1.0));
        }
        #if CLOUDS
        vec4 cl = v2cloudShell(d, cameraPosition, sA, sB, sC, normalize(sunDir), cSun, cK, cBase, skyMean);
        c = mix(c, cl.rgb, cl.a);
        #endif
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
// the sky shader's 5 ms a frame at full resolution (measured 2026-11-11). The picture is the same.
// (23 Dec) With ?opus=1 it is the whole ball again: .11 ms a picture on the laptop's card (opus-proof/bake/gf/dome-cost.js), and ground that is missing for any reason is haze and not a black hole. ?skyfull=0: cut.
const SKY_BELOW_DEG = 6;
const dome = new THREE.Mesh(new THREE.SphereGeometry(VIEW.FAR_M * 0.8, 48, 24, 0, Math.PI * 2, 0, (params.get('skyfull') ?? (params.get('opus') === '1' ? '1' : '0')) === '1' ? Math.PI : THREE.MathUtils.degToRad(90 + SKY_BELOW_DEG)), skyMaterial(domeScale, null, LOOK.SKY_SUN_GLOW * LOOK.SKY_DOME_GAIN, domeStops, true));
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
// (23 Dec) The environment light has a sharp level and rougher ones, each drawn from the one before by ONE program (PMREMGGXConvolution). three.js asks for it in the same moment as it needs it, so with
// waitless (22 Dec) it was never ready and the rough levels stayed empty: glass and matt walls mirror less sky. The whole look since then was judged and approved like that; with the levels drawn the
// tower glass is a bright blue (opus-proof/bake/gf/ab/c2.jpg). But a faster computer, or a browser that waits for its programs, would have drawn them. So with ?opus=1 they are left empty on purpose,
// the same everywhere, and the slow program is not built at all (it also held the ground back, see mustShow). ?skyrough=1: with all levels, and the loading screen waits for them (skyIn).
const SKY_ROUGH = params.get('skyrough') === '1' || params.get('opus') !== '1'; let skyDue = null;
if (!SKY_ROUGH) pmrem._applyPMREM = () => {};
function skyIn(wait = false) {
  if (skyDue === null) return true; if (skyDue.texture !== scene.environment) { skyDue = null; return true; }
  const rt = skyDue, old = renderer.getRenderTarget(), face = renderer.getActiveCubeFace(), lvl = renderer.getActiveMipmapLevel(), n = waitless.missed; pmrem._ggxMaterial.v2must = true;
  if (wait) renderer.waitless = null;
  pmrem._applyPMREM(rt); renderer.waitless = waitless; rt.scissorTest = false; rt.viewport.set(0, 0, rt.width, rt.height); rt.scissor.set(0, 0, rt.width, rt.height); renderer.setRenderTarget(old, face, lvl);
  if (waitless.missed === n) { skyDue = null; dirty = true; timings.sky = Math.round(performance.now()); }
  return skyDue === null;
}
let envRt = null;   // the target that holds the present one
function envFrom(mat) {
  const s = new THREE.Scene(); s.add(new THREE.Mesh(new THREE.SphereGeometry(100, 48, 24), mat));
  const n = waitless ? waitless.missed : 0, rt = pmrem.fromScene(s, 0, 1, 1000);
  if (waitless && SKY_ROUGH) skyDue = waitless.missed !== n ? rt : null;
  mat.dispose();
  envRt = rt;
  // (28 Dec: from now on it is only read. The depth that its six sides were drawn with goes back to the card)
  if (skyDue === null) { const gl = renderer.getContext(), p = renderer.properties.get(rt), now = renderer.getRenderTarget();
    if (now === null && p.__webglDepthbuffer) { renderer.state.bindFramebuffer(gl.FRAMEBUFFER, p.__webglFramebuffer); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, null); gl.deleteRenderbuffer(p.__webglDepthbuffer); p.__webglDepthbuffer = undefined; rt.depthBuffer = false; renderer.state.bindFramebuffer(gl.FRAMEBUFFER, null); } }
  return rt.texture;
}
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
let shadowSize = SHADOW_SIZE;   // (dots of the shadow picture now: a slow card gets half as many each way, setCard)
sun.shadow.mapSize.set(shadowSize, shadowSize);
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
  const texel = (2 * shadowExtent) / shadowSize;
  shadowStep = texel * LOOK.SHADOW_STEP_TEXELS;
  // a reversed depth buffer flips the sign of the shadow bias (measured: a negative bias self-shadows every Blender roof when reversed)
  sun.shadow.bias = -(LOOK.SHADOW_BIAS_M / depth) * (renderer.capabilities.reversedDepthBuffer ? -1 : 1);
  sun.shadow.normalBias = texel * LOOK.SHADOW_NORMAL_BIAS_TEXELS;
  shadowKey = '';
}
function setShadowSize(n) {   // (three.js gives the picture its new size when it is drawn the next time)
  if (n === shadowSize) return;
  shadowSize = n; sun.shadow.mapSize.set(n, n); if (shadowRung >= 0) setShadowExtent(shadowRung);
  sun.shadow.needsUpdate = true;
}
// The point the shadow box follows (LOOK.SHADOW_AIM). The flycam's focus is a GROUND point at most FOCUS_PITCH_DEG's lead ahead: at a
// person's eye height that is ~10 m in front of the feet, so the box (90 m at that distance) never reached a tower 200 m away, and the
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
let waterLight = [1, 1, 1];   // the light on level ground relative to Light B's, per channel (water.js: the lake's body follows it)
// Camera and environment take the same scattering field. The diffuse
// probe still integrates the parametric sky to avoid pumping the exposure.
async function fetchEveningClouds(){
 if(!MOMENT||REAL_SKY||MOMENT.el>=5||MOMENT.el<=-15||(params.get('afterglow')!=='1'&&!HR.HOURS))return null;
 try{
  const r=await fetch(new URL('./north/afterglow.bin.gz',import.meta.url));
  if(!r.ok)throw Error('missing evening clouds');
  let b=new Uint8Array(await r.arrayBuffer());
  if(b[0]===31&&b[1]===139)b=new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  if(b.byteLength!==4096*1024*4)throw Error('wrong size');
  const a=new THREE.DataTexture(b,4096,1024,THREE.RGBAFormat,THREE.UnsignedByteType);
  a.wrapS=THREE.RepeatWrapping;a.wrapT=THREE.ClampToEdgeWrapping;
  a.minFilter=THREE.LinearMipmapLinearFilter;a.magFilter=THREE.LinearFilter;
  a.generateMipmaps=true;a.needsUpdate=true;
  return a;
 }catch(e){console.warn('Dusk clouds unavailable',e);return null}
}
const eveningClouds=await fetchEveningClouds();
function momentMaterial(M, scale, below, glow) {
  const C = M.C, N = M.night, sMax = Math.max(...M.sunRGB, 1e-9);
  return new THREE.ShaderMaterial({
    name: 'v2-moment-sky',
    uniforms: {
      duskField: {value:eveningClouds}, solarAltitude:{value:M.el},
      tab: { value: momentTex }, scale: { value: new THREE.Vector3(...scale) }, below: { value: new THREE.Vector3(...(below || [0, 0, 0])) },
      sunDir: { value: new THREE.Vector3(...M.sunDir) }, sunXZ: { value: new THREE.Vector2(...M.sunXZ) }, glow: { value: glow },
      sunColor: { value: new THREE.Vector3(...M.sunRGB.map((v) => (sMax > 1e-6 ? v / sMax : 0))) },
      cA: { value: new THREE.Vector4(C.ALT_M / C.SIZE_M, C.T, C.SOFT, C.MIN_SIN) },
      cB: { value: new THREE.Vector4(C.OFFSET[0] / C.SIZE_M, C.OFFSET[1] / C.SIZE_M, C.OCTAVES, 0) }, cH: { value: new THREE.Vector2(...C.HORIZON) },
      cSun: { value: new THREE.Vector3(...M.sunCloud) }, cK: { value: new THREE.Vector4(C.SUN, C.SILVER, C.G, C.AMBIENT) },
      cK2: { value: new THREE.Vector2(C.BASE_DARK, C.OPACITY) }, skyMean: { value: new THREE.Vector3(...M.skyMean) },
      nightK: { value: M.nightK }, nZen: { value: new THREE.Vector3(...N.ZENITH) }, nGlow: { value: new THREE.Vector3(...N.GLOW) }, nGS: { value: N.GLOW_SINE },
    },
    defines: { DUSK_CLOUDS:eveningClouds?1:0, NPHI: SKY_TABLE.NPHI.toFixed(1), NEL: SKY_TABLE.NEL.toFixed(1), HAS_BELOW: below ? 1 : 0 },
    vertexShader: /* glsl */`
      varying vec3 vDir;
      void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */`
      #if DUSK_CLOUDS
      uniform sampler2D duskField;
      uniform float solarAltitude;
      #endif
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
        #if DUSK_CLOUDS
        {
          vec2 dir=d.xz/max(.00001,h);
          float az=atan(dot(dir,vec2(-sunXZ.y,sunXZ.x)),dot(dir,sunXZ));
          vec2 tc=vec2(.5+az/(2.*V2PI),asin(clamp(d.y,0.,1.))*(2./V2PI));
          // Avoid a blurred vertical stripe across the azimuth wrap.
          vec2 dx=dFdx(tc),dy=dFdy(tc);
          dx.x-=floor(dx.x+.5);dy.x-=floor(dy.x+.5);
          vec4 air=textureGrad(duskField,tc,dx,dy);
          float hzn=smoothstep(.014,.18,d.y);
          float direct=smoothstep(-10.,-2.1,solarAltitude);
          float towards=smoothstep(-.85,.93,cphi);
          float q=clamp(smoothstep(-15.,-10.,solarAltitude)*(1.-smoothstep(.25,5.,solarAltitude)),0.,1.);
          float cool=smoothstep(-11.,-7.5,solarAltitude)*(1.-smoothstep(-5.,-.9,solarAltitude));
          float y=max(0.,dot(c,vec3(.23,.67,.1)));
          vec3 blue=vec3(.218,.455,1.006);
          vec3 tint=mix(c,y*blue,cool*(.39+.39*hzn));
          vec3 bank=y*(vec3(.194,.218,.378)*air.r+vec3(.532,.588,.796)*air.b);
          vec3 fire=y*mix(vec3(.292,.337,.52),vec3(2.38,.824,.317),direct)*mix(.53,1.4,towards);
          vec3 clouds=tint*(1.-air.r)+bank+fire*air.g;
          vec3 veil=mix(vec3(.798,.845,1.172),vec3(1.64,1.022,.911),towards*direct);
          clouds=mix(clouds,y*veil,air.a*(1.-air.r)*.38);
          c=mix(c,clouds,q*smoothstep(.005,.119,d.y));
        }
        #endif
        c *= scale;
        #if HAS_BELOW
        if (d.y < -0.01) c = below;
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
// The library's clear-afternoon dome has a much darker blue response than
// the architecture photographs. Fit the visible aerial perspective independently
// of the irradiance and specular probes. This controls the display only.
const clearSky = {
  horizon:[2.82,3.49,4.25], upper:[1.21,2.92,4.48],
  between:[.025,.252], angle:[12,31], high:[.39,.86], highGain:[1.52,2.48,3.12],
};
const daylightAmount = {value:0};
let daytimeGain=params.get('daylight')==='1'?1:0, daylightGate=0, fogReference;
function setDaylightBalance(value){
  if(Number.isFinite(value))daytimeGain=THREE.MathUtils.clamp(value,0,1.1);
  const k=daytimeGain*daylightGate;
  daylightAmount.value=k;
  if(fogReference)scene.fog.color.setRGB(...fogReference.map((x,c)=>x*(1+k*(clearSky.horizon[c]-1))),THREE.LinearSRGBColorSpace);
  return {ready:!!fogReference,gain:k};
}
function applyMoment(spec) {
  const M = buildMoment(spec, LOOK, ORIGIN, lin255);
  momentNow = M;
  // the sky table -> a half-float texture (linear, so the dome interpolates it)
  const { NPHI, NEL } = SKY_TABLE, half = new Uint16Array(M.tab.length);
  for (let i = 0; i < half.length; i++) half[i] = THREE.DataUtils.toHalfFloat(Math.min(M.tab[i], 65000));
  if (momentTex) momentTex.dispose();
  momentTex = new THREE.DataTexture(half, NPHI, NEL, THREE.RGBAFormat, THREE.HalfFloatType);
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
    placeRealSky(R, M, sunAtEl, M.ref.LIGHT * HR.hourSkyCast(R.name), levelE(skyVals), M.exposure, LOOK.MOMENT.REAL.FIT_SLOPE_MAX);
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
  if (M.spec.exposure == null && !R && LOOK.MOMENT.AUTO_EXPOSURE > 0) M.exposure = Math.max(1, LOOK.MOMENT.AUTO_EXPOSURE / Math.max(groundE[1], 1e-9));
  M.exposure = HR.hourExposure(M.exposure, groundE[1], R && R.photo);
  const groundMirror = LOOK.GROUND_MIRROR.map((v, c) => v * groundE[c] / groundEB[c]);
  waterLight = groundE.map((e, c) => e / groundEB[c]);
  // the sky as SEEN (the dome and the haze, which is the sky's colour at a distance) darkens after dusk; the light it casts above does
  // not, nor the mirror image (in three.js the environment also lights a wall's diffuse: dimmed, the walls went dark with the sky)
  const skyBoost=lens?HR.hourBoost(2.05,skyAtM,.645*OPUS_GRADE.EXPOSURE):1.;
  const seen = R || params.get('nightsky') === '0' ? 1 : nightSkySeen(M.el);
  M.skySeen = seen;
  const fog = [0, 0, 0];
  for (let i = 0; i < 64; i++) { const a = (i / 64) * 2 * Math.PI, s = skyAtM([Math.cos(a) * 0.9998, LOOK.MOMENT.REAL.FOG_SINE, Math.sin(a) * 0.9998]); for (let c = 0; c < 3; c++) fog[c] += s[c] / 64; }
  scene.fog.color.setRGB(...fog.map((v) => v * LOOK.SKY_DOME_GAIN * seen), THREE.LinearSRGBColorSpace);
  fogReference=scene.fog.color.toArray().map(x=>x*(lens?1.34:1));
  daylightGate=R && !R.photo && R.name==='clear_afternoon' ?
    THREE.MathUtils.smoothstep(M.el,...clearSky.angle) : 0;
  setDaylightBalance();
  // the visible dome (its horizon below the level line = the fog), the mirror environment, the diffuse probe
  const old = dome.material;
  const mat = R ? (sc, below, glow) => realMaterial(R, M, sc, below, glow) : (sc, below, glow) => momentMaterial(M, sc, below, glow);
  dome.material = SKY_KEY ? skyKeyMaterial() : mat(domeScale.map((v) => v * seen * skyBoost), fog.map((v) => v * LOOK.SKY_DOME_GAIN * seen), (R ? LOOK.MOMENT.REAL.DISC_GLOW : LOOK.MOMENT.SKY_GLOW) * LOOK.SKY_DOME_GAIN);
  if(R && dome.material.uniforms.v2Day)dome.material.uniforms.v2Day=daylightAmount;
  HR.hourHaze(THREE, M, skyAtM, domeScale.map((v) => v * seen * skyBoost)); if (HR.HAZE_NUM) renderer.hazeNumbers = HR.hazeNumbers; HR.hourDome(dome.material);
  old.dispose();
  if (scene.environment) { scene.environment.dispose(); envRt?.dispose(); }   // (28 Dec: the picture belongs to a target; only the target gives it back to the card)
  scene.environment = envFrom(HR.hourMirror(mat(mirrorScale, groundMirror, 0), mirrorScale));
  const sh = new THREE.SphericalHarmonics3(), basis = new Array(9).fill(0), v = new THREE.Vector3(), add = new THREE.Vector3();
  dirs.forEach((d, k) => {
    const S = skyVals[k];
    const L = S ? lightVals[k] : bounceM, Mi = S ? S.map((x) => x * LOOK.LIGHT_B.mirror) : groundMirror;
    THREE.SphericalHarmonics3.getBasisAt(v.set(d[0], d[1], d[2]), basis);
    add.set(Math.max(0, L[0] - Mi[0]), Math.max(0, L[1] - Mi[1]), Math.max(0, L[2] - Mi[2]));
    for (let b = 0; b < 9; b++) sh.coefficients[b].addScaledVector(add, basis[b] * d[3]);
  });
  diffuseProbe.sh.copy(sh); if (lens && OPUS_LOOK) diffuseProbe.intensity = (1 + (OPUS_GRADE.SKY_FILL - 1) * THREE.MathUtils.smoothstep(M.el, 2, 14)) * HR.nightOpen(M.el);
  renderer.toneMappingExposure = LOOK.EXPOSURE * M.exposure * (lens ? .645 * (OPUS_LOOK ? OPUS_GRADE.EXPOSURE : 1.) : 1.); if (!LITE && OPUS_LOOK && HR.HOURS && HR.hour.night > .02) { const k = HR.hour.night * +(params.get('hup') ?? 1.15) / renderer.toneMappingExposure / Math.max(1e-6, diffuseProbe.intensity), c = diffuseProbe.sh.coefficients, W = new THREE.Vector3(1, .68, .4).multiplyScalar(k); c[0].addScaledVector(W, 1.7725); c[1].addScaledVector(W, -1.535); const S = new THREE.Vector3(.40, .60, 1).multiplyScalar(HR.hour.night * +(params.get('hover') ?? .8) / renderer.toneMappingExposure / Math.max(1e-6, diffuseProbe.intensity)); c[0].addScaledVector(S, 1.7725); c[1].addScaledVector(S, 1.535); }      // the streets light the walls from below: half for a wall, nothing for a roof. ?hup=0: off
  if (LITE && lens && SHOW_ONCE && HR.HOURS && params.get('hazeonce') !== '0') liteHaze(THREE, HR.hour, HR.horizonAt, { exposure: renderer.toneMappingExposure, sat: M.sat ?? 1, shoulder: OPUS_LOOK ? .52 : .39, grade: WRITTEN });   // the haze's colour worked out once, not in every pixel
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
      v2Day: { value: 0 }, ...realSkyUniforms(R), scale: { value: new THREE.Vector3(...scale) }, below: { value: new THREE.Vector3(...(below || [0, 0, 0])) },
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
      uniform float v2Day;
      ${realSkyGLSL}
      void main() {
        vec3 d = normalize(vDir);
        vec3 c = v2real(d) * scale;
        #if HAS_BELOW
        if (d.y < -0.01) c = below;
        #endif
        float s = max(dot(d, normalize(sunDir)), 0.0);
        if(v2Day>0.){
          vec3 horizon=vec3(${clearSky.horizon.join(',')});
          vec3 upper=vec3(${clearSky.upper.join(',')});
          vec3 mult=mix(horizon,upper,smoothstep(${clearSky.between.join(',')},d.y));
          mult=mix(mult,vec3(${clearSky.highGain.join(',')}),smoothstep(${clearSky.high.join(',')},d.y));
          float glowK=smoothstep(.51,.983,s)*smoothstep(.025,.38,d.y);
          // White scattering in the direction of the sun loses chroma first.
          mult=mix(mult,vec3(2.56,2.73,2.94),glowK);
          c*=mix(vec3(1.),mult,v2Day);
        }
        c += sunColor * glow * pow(s, 600.0) * 4.0;
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
  });
}
if (MOMENT) { applyMoment(MOMENT); HR.hourFloods(THREE); }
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
  if (speed.on) return speed.F.signature();   // (opus/speed.js: the same questions)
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
  const margin = (2 * shadowExtent / shadowSize) * LOOK.SHADOW_VIEW_CULL_MARGIN_TEXELS;
  if (speed.on) return speed.F.casters(viewFrustum, margin, sunDir, inMap, needed, notNeeded);   // (opus/speed.js)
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
    if (!sun.castShadow) return drawShadows.call(this, lights, s, cam);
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
    groundLit.rt = new THREE.WebGLRenderTarget(n, n, { format: THREE.RedFormat, depthBuffer: false, minFilter: groundRadius?THREE.LinearMipmapLinearFilter:THREE.LinearFilter,
      magFilter: THREE.LinearFilter, generateMipmaps: groundRadius });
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

// ── ground layers: flat, painted in order (no depth write, so nothing on the ground can z-fight) ──
const ORDER = { GROUND: 0, ROADS: 1, SIDEWALKS: 2, ROUTE: 3 };
// the ground reaches past the far plane in every direction the camera can look from inside VIEW.BOUNDS: its edge is never seen
const padX = Math.max(3000, -VIEW.BOUNDS.minX, VIEW.BOUNDS.maxX);
const padZ = Math.max(3000, 1000-VIEW.BOUNDS.minZ, VIEW.BOUNDS.maxZ-1000);
const ground = new THREE.Mesh(new THREE.PlaneGeometry((VIEW.FAR_M+padX)*2, (VIEW.FAR_M+padZ)*2).rotateX(-Math.PI / 2),
  new THREE.MeshStandardMaterial({ color: LOOK.GROUND, roughness: 1, metalness: 0, depthWrite: false }));
ground.position.set(0, 0, 1000);
ground.receiveShadow = true; ground.renderOrder = ORDER.GROUND;
creekCut(ground.material);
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
  if (FACADES) { facadeShader(sh); towerFar(sh); }   // opus/towers.js: each far box in its own building's colours and windows
};
buildingMaterial.customProgramCacheKey = () => 'v2-buildings' + (FACADES ? '-facades' : '');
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
function nightWindowsGLSL(pos, width, offset, cover, f) {
  if (HR.HOURS) return HR.hourWindowGLSL(pos, cover, 'vec2(cls * 37., cls * 11.)');
  const N = momentNow && momentNow.nightK > 0 ? momentNow.night : null;
  if (!N) return '';
  const k = momentNow.nightK, W = N.WINDOWS.map((v, c) => v * k * momentNow.wb[c]);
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
    totalEmissiveRadiance += vec3(${W.map((v) => v.toExponential(4)).join(', ')}) * ${cover} * v2lit;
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
  if (!(momentNow && momentNow.nightK > 0)) return;
  obj.traverse((o) => {
    if (!o.isMesh) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (!m || m.userData.v2Night || !(m.userData.v2_kind === 'glass' || /^glass/.test(m.name || '') || (NIGHT_DARKPANE && m.userData.v2_kind === 'darkpane'))) continue;
      m.userData.v2Night = true;
      if (HR.HOURS) { HR.hourGlass(THREE, m, momentNow.night, GLASS_VISION); continue; }
      const prev = m.onBeforeCompile, C = momentNow.night.CELL_M, f = (v) => v.toFixed(5);
      const [va, vb] = [GLASS_VISION[0], GLASS_VISION[0] + GLASS_VISION[1]], NF = LOOK.FACADE.NIGHT_FADE_PX, WNY = params.get('glasswall') === '0' ? [2, 3] : momentNow.night.GLASS_WALL_NY || [2, 3];   // ?glasswall=0: glass roofs lit too, as before
      m.onBeforeCompile = (sh, r) => {
        prev && prev.call(m, sh, r);
        if (NIGHT_BAND_TENT) sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${pulseGLSL()}`);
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
const cycles=(!PHONE && params.get('north')==='1' && params.get('cycles')==='1')
  ? installCycles(THREE,scene,camera,()=>{dirty=true;sun.shadow.needsUpdate=true;}) : null;
let vehicles=null;
if(!PHONE && params.get('north')==='1' && ['1','test'].includes(params.get('vehicles'))){
  vehicles=installVehicles({THREE,scene,camera,show:params.get('vehicles')==='1',
    redraw:()=>{dirty=true;sun.shadow.needsUpdate=true;}});
}
const movingCars=vehicles && params.get('traffic')==='1' && params.get('curb')==='1' && !(OPUS_LOOK && params.get('carnet')!=='0' && params.get('opustraffic')!=='0' && params.get('opuscars')!=='0')
  ? traffic({T:THREE,camera,scene,params,moment:()=>momentNow}) : null;
const opusCars=OPUS_LOOK&&!LITE&&!PHONE?installCars({scene,camera,sun,moment:()=>renderer.night2?.on?renderer.night2.moment(momentNow):momentNow,redraw:()=>{dirty=true;}}):null;
// ?drive=1: a car to drive through the city oneself (opus/drive.js; only the button is there until somebody presses it)
let drive=null;if(OPUS_LOOK&&!PHONE&&params.get('drive')==='1')bring(()=>import('./opus/drive.js'),'./opus/drive.js').then((m)=>{drive=m.installDrive({scene,camera,controls,field,canvas,sun,moment:()=>momentNow,cars:()=>opusCars,street:()=>movingCars,vehicles:()=>vehicles,water:()=>water,campus:()=>campus,redraw:()=>{dirty=true;}});}).catch((e)=>console.warn('[v2] drive',e.message));
function setVehicles(value){return vehicles?.set(value);}
let rapid=null;
if(!PHONE && params.get('north')==='1' && ['1','test'].includes(params.get('rapid'))) {
  rapid=installRapid({THREE,scene,camera,show:params.get('rapid')==='1',
    redraw:()=>{dirty=true;sun.shadow.needsUpdate=true;}});
}
function setRapid(value){return rapid?.set(value);}
let campus=null;
if(!PHONE && params.get('north')==='1' && ['1','test'].includes(params.get('campus'))) {
  campus=installCampus({THREE,scene,camera,show:params.get('campus')==='1',
    redraw:()=>{dirty=true;sun.shadow.needsUpdate=true;}});
}
function setCampus(value){return campus?.set(value);}
const lamps = installLamps({ scene, renderer, camera, phone: PHONE, redraw: () => { dirty = true; }, night: () => momentNow }).catch((e) => { console.warn('[v2 lamps]', e.message); return null; });
// the famous lights on downtown's towers and the blue of the evening sky (opus/night-lights.js)
// (their few small programs are in the start list: nothing of it is drawn before that list is ready, else the page would stand still behind the large ones)
const nightReady = () => new Promise((done) => { const t = setInterval(() => { const w = globalThis.__warm; if (!waitless || !w || (w.first > 0 && w.ready >= w.first) || performance.now() > 9e4) { clearInterval(t); done(); } }, 120); });
if (params.get('opus') === '1' && !LITE && MOMENT && HR.HOURS && HR.hour.night > .02) import('./opus/night-lights.js').then((m) => m.installNightLights({ THREE, scene, camera, renderer, night: () => HR.hour.night, exposure: () => HR.hour.exposure, redraw: () => { dirty = true; }, ready: nightReady() })).catch((e) => console.warn('[night lights]', e.message));
HR.hourCity({ THREE, scene, camera, renderer, redraw: () => { dirty = true; } }).catch((e) => console.warn('[opus hours]', e.message));
// the City's 2025 aerial on the ground, the street layers and the credits link (ground.js; it hooks scene.onBeforeRender itself)
installGround({ THREE, scene, camera, renderer, city, redraw: () => { dirty = true; }, phone: PHONE,
  lodHeight: () => Math.floor(innerHeight * DPR) });
// the water (water.js): Lady Bird Lake and the rest as a moving mirror. OFF unless ?water=1 until the owner accepts it.
let water = null;
if (params.get('water') === '1') {
  bring(() => import('./water.js'), './water.js').then((m) => m.installWater({ THREE, scene, camera, renderer, sun, dome, phone: PHONE, light: () => waterLight,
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
  if (t.fac) g.attributes.position.stays = g.attributes.hz.stays = true;   // (opus/lean.js: these two are rewritten whenever a block comes; to ask the card for them made the page wait until the card had done all its work. 12 MB)
  g.setIndex(new THREE.BufferAttribute(t.idx, 1));
  g.computeBoundingSphere(); g.computeBoundingBox();
  return g;
}
function addRibbons(list, order, into) {
  const mat = flatMaterial(); creekCut(mat);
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
const deckRoad = params.get('asphalt') !== '0' && params.get('near') !== '0' && !PHONE;      // (the picture of the road surface comes with the streets: without them the decks keep their old grain)
const bridgeMaterial = deckGrain(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 }), groundDay, deckRoad), bridgeFine = deckGrain(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 }), groundDay, deckRoad); bridgeFine.color.setScalar(.25);      // (fine: corner colours times 4, so that dark asphalt has shades; the same program)
function addBridges(list) {
  for (const t of list) {
    const m = new THREE.Mesh(geometryOf(t, true), t.key.startsWith('fine') ? bridgeFine : bridgeMaterial);
    m.castShadow = true; m.receiveShadow = !t.key.endsWith(':edge'); m.name = 'bridge ' + t.key; m.visible = !t.key.startsWith('foot sheet');      // (a sheet is only read: by the cars and the lamps)
    for (const a of [m.geometry.attributes.position, m.geometry.attributes.normal, m.geometry.index]) a.stays = true;   // (the cars and the deck lamps read the decks later)
    cityGroup.add(m); city.bridges.push(m); if (LITE && m.visible) clip(m);
  }
}
const idKeys = (id) => { id = String(id); return id.length > 8 && /^[0-9a-f]{8}-/.test(id) ? [id, id.slice(0, 8)] : [id]; };

// The plain extrusions arrive as one mesh a map tile (about 145 of them in view from above). On the owner's Mac a draw call costs about
// as much as 4,000 triangles (measured 2026-11-11: 144 calls for 0.14 M triangles = 6 ms a frame), so the tiles of one CITY_BLOCK_M
// square are joined into one mesh: the same triangles, about a tenth of the calls. Hiding and fading by map id work as before (each
// tile's record now points into the joined mesh). ?cityjoin=0: one mesh a tile, as before (an A/B).
const CITY_BLOCK_M = params.get('opus') === '1' ? +(params.get('cityblock') || 2200) : 900, CITY_JOIN = params.get('cityjoin') !== '0';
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
    cityGroup.add(m); if (LITE) clip(m, { cell: 150 });
  }
  if (FACADES) towerSkins(city);   // opus/towers.js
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
  // the page's query goes to the worker too: v2/look.js reads its switches (?east=0, ?southbank=0) from location.search there
  helper(new URL('./city-worker.js' + location.search, import.meta.url), { type: 'init', look: LOOK, origin: ORIGIN }, (ev, w) => {
    const m = ev.data;
    if (m.type === 'file') { try { window.loaderData?.(m.url, m.phase); } catch (e) {} return; }
    if (m.type === 'roads') { addRibbons(m.tiles, ORDER.ROADS, city.roads); timings.roads = performance.now() - timings.start; status('Roads in, raising buildings…'); }
    else if (m.type === 'sidewalks') { addRibbons(m.tiles, ORDER.SIDEWALKS, city.sidewalks); timings.sidewalks = performance.now() - timings.start; }
    else if (m.type === 'bridges') addBridges(m.tiles);
    else if (m.type === 'buildings') { addBuildings(m.tiles); timings.buildings = performance.now() - timings.start; status('Buildings in, planting trees…'); }
    else if (m.type === 'collide') { { const t = performance.now(); field.setFootprints(m.data); const u = performance.now(); applyBlenderTops(); coverStats.lists = [Math.round(t), Math.round(u - t), Math.round(performance.now() - u)]; } coverLate(); labels.dirty = true; labels.occGen = (labels.occGen || 0) + 1; }
    else if (m.type === 'trees') { addTrees(m.data); timings.trees = performance.now() - timings.start; }
    else if (m.type === 'log') console.info('[v2 city]', m.msg);
    else if (m.type === 'error') console.error('[v2 city]', m.msg);
    else if (m.type === 'done') { city.stats = m.stats; timings.city = performance.now() - timings.start; resolve(m.stats); w.terminate(); }
    dirty = true;
  }, (e) => { console.error('[v2 city] worker', e.message); resolve(null); });
});

// ── Blender tiles ──────────────────────────────────────────────────────
const manifestUrl = new URL(params.get('tiles') === 'test' ? './test-tiles/manifest.json' : (params.get('manifest') || './tiles/manifest.json'), import.meta.url).href;
let tiles = null;
let openingNow = false;
const introFlight = window.__intro = { flight: null };   // (the opening flight, below: its state)
const tilesReady = (async () => {
  try {
    const t = new TileStreamer({ scene, camera, manifestUrl,
      onShow: (ids) => setHidden(ids, true), onHide: (ids) => setHidden(ids, false), onFade: fadeBuildings,
      // the camera's collision tops from the model (#529), and the plain blocks the model stands over (covers.js)
      prepare: async (obj, def, s) => { exactPrepare(obj, def); glassPrepare(obj); { const w = breathe(); if (w) await w; } { const c = clayPrepare(obj, def, renderer); if (c) await c; } { const w = breathe(); if (w) await w; } nightGlass(obj); if (def.attachment || def.landscape) return; { const w = breathe(); if (w) await w; } if (field.ready && !finHas(obj)) field.addTile(obj, def, t.manifest.buildings || {}); { const w = breathe(); if (w) await w; } if (BAKE.on) await coverAway(obj, def, s); else coverOf(obj, def, s); },
      standing: (obj, def) => coverStanding(obj, def, t.manifest.buildings || {}),   // (?final=1: such a block has its corners only now)
      onChange: () => { dirty = true; sun.shadow.needsUpdate = true; labels.occGen = (labels.occGen || 0) + 1; labels.pendingLayout = true; }, onAnimate: () => { dirty = true; } });
    if (params.get('fade') === '0') t.instant = true;
    // which colours of which campus buildings are clay tile roof (v2/clay.js); before the first tile
    if (LOOK.CLAY.ON) {
      const rg = await (globalThis.__soon || fetch)(new URL('./data/roof_glass.json', import.meta.url).href).then((r) => (r.ok ? r.json() : null)).catch(() => null);
      if (rg) setRoofGlassData(rg);
    }
    const man = await t.load();
    if (man.origin && (Math.abs(man.origin.lat - ORIGIN.lat) > 1e-9 || Math.abs(man.origin.lon - ORIGIN.lon) > 1e-9)) {
      console.warn('[v2 tiles] manifest origin differs from v2/geo.js; using the manifest origin is not supported after the city is built', man.origin);
    }
    tiles = t;
    if (t.lite) t.lite.startLite({ scene, camera, renderer, sun, hide: (ids) => setHidden(ids, true), night: () => momentNow, redraw: () => { dirty = true; sun.shadow.needsUpdate = true; } });
    if (t.lite && params.get('litecars') !== '0') { const w = setInterval(() => { if (!window.__lite?.st.ready || document.getElementById('veil')) return; clearInterval(w); import('./opus/lite-cars.js').then((c) => c.startLiteCars({ scene, camera, redraw: () => { dirty = true; } })).catch((e) => console.warn('[lite cars]', e.message)); }, 500); }   // (after the houses: nobody waits for a car)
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
let coverWorker = null, coverSeq = 0, outlineNo = 0;
// The same list as covers.js outlinesNear (first name of each outline, same order), from the field's own 32 m squares: that one looked at all 30,000 outlines again for every block.
function outlinesHere([bx0, bz0, bx1, bz1], near = COVER.NEAR_M) {
  const B = CollisionField.B, C = field.coords, x0 = bx0 - near, x1 = bx1 + near, z0 = bz0 - near, z1 = bz1 + near, got = new Set(); let fresh = false;
  for (let i = Math.floor(x0 / B); i <= Math.floor(x1 / B); i++) for (let j = Math.floor(z0 / B); j <= Math.floor(z1 / B); j++) for (const e of field.buckets.get(i * 65536 + j) || []) if (!(e.maxX < x0 || e.minX > x1 || e.maxZ < z0 || e.minZ > z1)) { got.add(e); if (e.coverNo === undefined) fresh = true; }
  if (fresh) for (const [id, list] of field.byId) for (const e of list) if (e.coverNo === undefined) { e.coverNo = outlineNo++; e.coverId = id; }
  return [...got].filter((e) => e.coverNo !== undefined).sort((a, b) => a.coverNo - b.coverNo).map((e) => ({ id: e.coverId, rings: e.coverRings ||= e.rings.map(([a, b]) => new Float64Array(C.subarray(a * 2, b * 2))) }));
}
// ...and as a few lists of numbers, for the worker
function outlinesFlat(def) {
  const near = VEIL_MS ? outlinesHere(def.bounds) : outlinesNear(field, def.bounds), ids = [], ends = [], at = []; let n = 0;
  for (const o of near) { ids.push(o.id); for (const r of o.rings) at.push(n += r.length); ends.push(at.length); }
  const C = new Float64Array(n); { let q = 0; for (const o of near) for (const r of o.rings) { C.set(r, q); q += r.length; } }
  return { ids, ends, at, C };
}
// (?final=1) the model's heights came with its file: only the outlines under them are asked for, and the block does not wait. No answer: later, from the model that stands
function coverKnown(obj, def, s, raster) {
  const t0 = performance.now(), job = ++coverSeq, late = () => { coverJobs.delete(job); coverWait.add(s); coverLate(); }; coverJobs.set(job, { s, obj });
  if (!raster) coverDone({ job, covered: [], raster, ms: 0 });
  else if (!BAKE.on) late();
  else away('cover', { known: raster, ...outlinesFlat(def) }).then((r) => (r ? coverDone({ job, ...r }) : late()));
  coverStats.mainMs += performance.now() - t0;
}
// ...its corners are here, and it stands in a moment: the outline that the city does not have is made of them (flycam.js addTile). coverAway has asked without it, so it is asked for here (its name is lifted, coverLift)
const coverHad = new WeakMap();
async function coverStanding(obj, def, buildings) {
  if (!field.ready || def.attachment || def.landscape) return;
  const work = (def.buildings || []).some((k) => { const b = buildings[k]; return b?.map_ids?.length && b.top > 0 && !b.map_ids.some((id) => field.byId.has(String(id))); });   // (10 of 1328 models, up to .1 s: a step of its own, as in `prepare`)
  if (work) { const w = breathe(); if (w) await w; }
  const n = field.polys.length, h = coverHad.get(obj); coverHad.delete(obj); field.addTile(obj, def, buildings);
  if (h) for (const e of field.polys.slice(n)) {
    const id = (def.buildings || []).flatMap((k) => buildings[k]?.map_ids || []).map(String).find((k) => field.byId.get(k)?.includes(e)); if (!id) continue;
    for (const c of coveredBy(h, [{ id, rings: e.rings.map(([a, b]) => new Float64Array(field.coords.subarray(a * 2, b * 2))) }])) if (c.share >= COVER.HIDE_SHARE) coverTop.set(e, { top: c.top, id });
  }
  if (work) { const w = breathe(); if (w) await w; }
}
// (?bake=1) the same question with the block's own lists, lent to the worker (bake-worker.js cover). Only while the block is being made: nothing draws it yet.
async function coverAway(obj, def, s) {
  if (!COVER.ON || def.neighborhood) return; if (!field.ready) { coverWait.add(s); return; }
  { const h = finHeights(obj); if (h !== undefined) { if (h) coverHad.set(obj, h); coverKnown(obj, def, s, h); return; } }
  const t0 = performance.now(), meshes = []; obj.updateMatrixWorld(true);
  obj.traverse((o) => { const a = o.isMesh && o.geometry?.attributes?.position; if (!a) return; const l = listOf(a), S = l.S; meshes.push({ pos: S, offset: l.o, stride: l.w, count: l.n, k: !a.normalized ? 1 : S instanceof Int16Array ? 1 / 32767 : S instanceof Uint16Array ? 1 / 65535 : S instanceof Int8Array ? 1 / 127 : S instanceof Uint8Array ? 1 / 255 : 1, signed: a.normalized && (S instanceof Int16Array || S instanceof Int8Array), m: Float64Array.from(o.matrixWorld.elements), idx: o.geometry.index ? o.geometry.index.array : null }); });
  const { ids, ends, at, C } = outlinesFlat(def);
  coverStats.mainMs += performance.now() - t0; const r = await lend(obj, 'cover', { meshes, ids, ends, at, C });
  if (!r) { coverOf(obj, def, s); return; } const job = ++coverSeq; coverJobs.set(job, { s, obj }); coverDone({ job, ...r });
}
function coverOf(obj, def, s) {
  if (!COVER.ON || def.neighborhood) return [];
  if (!field.ready) { coverWait.add(s); return []; }
  const t0 = performance.now();
  if (!coverWorker) {
    coverWorker = new Worker(new URL('./covers-worker.js', import.meta.url), { type: 'module' });
    coverWorker.onmessage = (ev) => coverDone(ev.data);
  }
  const job = ++coverSeq, meshes = objectArrays(obj);
  coverJobs.set(job, { s, obj });
  coverWorker.postMessage({ job, meshes, outlines: VEIL_MS ? outlinesHere(def.bounds) : outlinesNear(field, def.bounds) }, meshes.flatMap((m) => [m.pos.buffer, ...(m.idx ? [m.idx.buffer] : [])]));
  coverStats.mainMs += performance.now() - t0;
  return [];
}
function coverDone(data) {
  const { job, covered, raster, ms, error } = data, J = coverJobs.get(job);
  if (J && J.s.obj !== J.obj && Object.values(J.s.jobs || {}).some(Boolean)) { setTimeout(() => coverDone(data), 120); return; }   // (the tile is not in its place yet: until Dec 22 such an answer was lost, and the plain block stayed inside the model)
  coverJobs.delete(job);
  if (error) console.warn('[v2 covers]', error);
  const aside = !!(J && J.s.parked && (J.s.parked.full === J.obj || J.s.parked.far === J.obj));   // (24 Dec: out of sight but still on the card. Its answer was thrown away too, and the plain block stood in the model when it came back)
  if (!J || (J.s.obj !== J.obj && !aside)) return;          // the tile was dropped (or loaded again) meanwhile
  const s = J.s, own = new Set(s.mapIds.flatMap((id) => idKeys(id)));
  const under = covered.filter((c) => c.share >= COVER.HIDE_SHARE);
  const extra = under.filter((c) => !idKeys(c.id).some((k) => own.has(k))).map((c) => c.id);
  coverStats.tiles++; coverStats.ids += extra.length; coverStats.workerMs += ms || 0;
  for (const c of under) for (const e of field.byId.get(c.id) || []) coverTop.set(e, { top: c.top, id: c.id });
  if (raster) {                                             // the model's heights, for the names (modelHeightAt)
    const R = { ...raster, s, uid: J.obj.uuid }, G = MODEL_GRID_M;   // (its number, not the model itself: a dropped model stayed in memory for as long as nothing new came into the same 256 m square)
    for (let i = Math.floor(R.x0 / G); i <= Math.floor((R.x0 + R.nx * R.C) / G); i++) for (let j = Math.floor(R.z0 / G); j <= Math.floor((R.z0 + R.nz * R.C) / G); j++) {
      const k = i * 65536 + j, l = (modelGrid.get(k) || []).filter((r) => r.s.obj?.uuid === r.uid); l.push(R);
      l.max = Math.max(...l.map((r) => r.top ??= r.h.reduce((m, v) => (v > m ? v : m), 0))); modelGrid.set(k, l);
    }
  }
  labels.pendingLayout = true; labels.occGen = (labels.occGen || 0) + 1;   // the names ask again who hides them
  if (!extra.length) return;
  s.mapIds = [...new Set([...s.mapIds, ...extra])];
  if (aside) coverStats.aside = (coverStats.aside || 0) + extra.length; else if (J.obj.parent) setHidden(extra, true);                 // already swapped in: hide them now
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
    if (R.s.obj?.uuid !== R.uid || !R.s.obj.parent) continue;       // dropped, or not swapped in yet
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
// (24 Dec: one block at a time, between two pictures. All of them in one go could stop the page, for their lists come back from the card, and a block that was still being made was forgotten)
let coverRuns = false;
async function coverLate() {
  if (coverRuns) return; coverRuns = true; const L = coverStats.late = { n: 0, ms: 0, most: 0, at: Math.round(performance.now()) };
  for (let k = 0; coverWait.size && k < 240; k++) {
    let open = 0;
    for (const s of [...coverWait]) {
      if (!s.obj && Object.values(s.jobs || {}).some(Boolean)) { open++; continue; }
      const w = breathe(); if (w) await w; const obj = s.obj, L0 = globalThis.__lean; if (!obj) { coverWait.delete(s); continue; }
      { const h = finHeights(obj); if (h !== undefined) { coverWait.delete(s); coverKnown(obj, s.def, s, h); continue; } }   // (?final=1)
      const far = []; if (L0?.soon) obj.traverse((o) => { const g = o.isMesh && o.geometry, p = g && g.attributes.position; if (!p) return; for (const [a, i] of [[p.isInterleavedBufferAttribute ? p.data : p, false], [g.index, true]]) { const v = a && L0.soon(a, i); if (v?.then) far.push(v.then((x) => { if (x) a.array = x; })); } });   // (lists the page has let go come back from the card without a wait: opus/lean.js)
      if (far.length) { L.back = (L.back || 0) + far.length; await Promise.all(far); } if (s.obj !== obj) { open++; continue; } coverWait.delete(s);
      const t = performance.now(); try { coverOf(s.obj, s.def, s); } catch (e) { console.warn('[v2 covers]', e.message); } const d = performance.now() - t; L.n++; L.ms += d; if (d > L.most) L.most = d;
    }
    if (open) await new Promise((r) => setTimeout(r, 250));
  }
  coverRuns = false;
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
async function stemsIn(all) {   // the same list, a few thousand trunks at a time
  if (BAKE.on) { const r = await away('stems', { all, TB: CollisionField.TB, PAD: FLY.TRUNK_PAD }); if (r && !r.n) return;   // (opus/bake-trees.js stems)
    if (r) { const { i0, i1, j0, j1, J, K, S, D, size, used } = r; field.trunks = { size, clear() { this.size = 0; S.fill(0); }, get(k) { const i = Math.round(k / 65536), j = k - i * 65536; if (i < i0 || i > i1 || j < j0 || j > j1) return undefined; const c = (i - i0) * J + j - j0; let a = 0, b = used - 1; while (a < b) { const m = a + b >> 1; if (K[m] < c) a = m + 1; else b = m; } return K[a] === c ? D.subarray(S[a] * 4, S[a + 1] * 4) : undefined; } }; return; } }
  // the same squares as flycam.js setTrunks, in three plain lists (its map of small lists took 86 MB)
  const TB = CollisionField.TB, PAD = FLY.TRUNK_PAD, n = all.length; let i0 = 1e9, i1 = -1e9, j0 = 1e9, j1 = -1e9;
  for (let k = 0; k < n; k += 4) { const r = all[k + 2] + PAD; i0 = Math.min(i0, Math.floor((all[k] - r) / TB)); i1 = Math.max(i1, Math.floor((all[k] + r) / TB)); j0 = Math.min(j0, Math.floor((all[k + 1] - r) / TB)); j1 = Math.max(j1, Math.floor((all[k + 1] + r) / TB)); }
  if (!n) return; const J = j1 - j0 + 1, at = new Uint32Array((i1 - i0 + 1) * J + 1); let D = null, size = 0;
  for (const count of [true, false]) {
    for (let k = 0; k < n; k += 4) {
      if (k % 32000 === 0) { const w = breathe(); if (w) await w; }
      const x = all[k], z = all[k + 1], r = all[k + 2] + PAD;
      for (let i = Math.floor((x - r) / TB); i <= Math.floor((x + r) / TB); i++) for (let j = Math.floor((z - r) / TB); j <= Math.floor((z + r) / TB); j++) {
        const c = (i - i0) * J + j - j0; if (count) { at[c]++; size++; } else { const o = --at[c] * 4; D[o] = x; D[o + 1] = z; D[o + 2] = r; D[o + 3] = all[k + 3]; }
      }
    }
    if (count) { D = new Float32Array(size * 4); let s = 0; for (let c = 0; c < at.length; c++) at[c] = s += at[c]; }
  }
  let used = 0; for (let c = 0; c + 1 < at.length; c++) if (at[c] !== at[c + 1]) used++;   // (most squares have no tree: keep the others, in order)
  let w = breathe(); if (w) await w;
  const K = new Uint32Array(used), S = new Uint32Array(used + 1); for (let c = 0, o = 0; c + 1 < at.length; c++) if (at[c] !== at[c + 1]) { K[o] = c; S[o++] = at[c]; } S[used] = size;
  field.trunks = { size, clear() { this.size = 0; S.fill(0); }, get(k) { const i = Math.round(k / 65536), j = k - i * 65536; if (i < i0 || i > i1 || j < j0 || j > j1) return undefined; const c = (i - i0) * J + j - j0; let a = 0, b = used - 1; while (a < b) { const m = a + b >> 1; if (K[m] < c) a = m + 1; else b = m; } return K[a] === c ? D.subarray(S[a] * 4, S[a + 1] * 4) : undefined; } };
}
const trunkWait = setInterval(() => {
  const T = window.__v2trees; if (!T) return;
  const st = T.stats(); if (st.error) { clearInterval(trunkWait); return; } if (!st.ready) return;
  clearInterval(trunkWait);
  const m = T.group.children.find((o) => o.name === 'trunks'); if (!m) return;
  if (m.userData.short) { stemsIn(m.userData.short); return; }
  const e = m.instanceMatrix.array, n = m.count, out = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { const o = i * 16; out.set([e[o + 12], e[o + 14], e[o], e[o + 5]+e[o+13]], i * 4); }
  field.setTrunks(out);
}, 500);

// the camera bumps into a Blender model's own top where it replaces plain buildings (once both the footprints and the manifest are in)
let topsDone = false;
function applyBlenderTops() {
  if (topsDone || !field.ready || !tiles?.manifest) return;
  topsDone = true;
  for (const b of Object.values(tiles.manifest.buildings || {})) if (b.map_ids) field.setTop(b.map_ids, b.top);
  // ...and some seconds later into its real roofs, place by place (the low wings of a tall building; ?roofs=0 = as before)
  if (params.get('opus') === '1' && params.get('roofs') !== '0') setTimeout(() => fetch(new URL('./opus/roofs.json', import.meta.url)).then((r) => r.ok ? r.json() : Promise.reject(new Error('roofs ' + r.status))).then((j) => { coverStats.roofs = field.setRoofs(j, tiles.manifest.buildings || {}); }).catch((e) => console.warn('[v2 roofs]', e.message)), 6000);
  // Tiles may arrive before the worker's footprints. Cover those too, once the field is ready.
  for (const s of tiles.tiles.values()) if (s.obj && !s.def.attachment && !s.def.landscape) field.addTile(s.obj, s.def, tiles.manifest.buildings || {});
}

// ── walking route ──────────────────────────────────────────────────────
let routeWorker = null;
const routeGroup = new THREE.Group(); routeGroup.name = 'route';
scene.add(routeGroup);
let routeSeq = 0;
const pending = new Map();
let catalog = null;
const routeReady = new Promise((resolve) => {
  helper(new URL('./route-worker.js', import.meta.url), { type: 'init', origin: ORIGIN }, (ev, w) => {
    routeWorker = w;
    const m = ev.data;
    if (m.type === 'ready') { catalog = m; resolve(m); }
    else if (m.type === 'route') { const p = pending.get(m.id); pending.delete(m.id); p && p(m); }
  }, (e) => console.warn('[v2 city] route worker', e.message));
});
try { window.loaderGraph?.('start'); } catch (e) {}
routeReady.then(() => { try { window.loaderGraph?.('done'); } catch (e) {} });
const requestRoute = (from, to) => new Promise((res) => { const id = ++routeSeq; pending.set(id, res); routeReady.then(() => routeWorker.postMessage({ type: 'route', id, from, to })); });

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
  DPR = card.set ? Math.min(screenDots(), Math.max(CARD.DPR, card.dpr), Math.sqrt(CARD.DOTS / Math.max(1, w * h))) : screenDots();
  adapt.floor = Math.min(1, Math.max(A.MIN_SCALE, A.MIN_PIXEL_RATIO / DPR)); adapt.scale = Math.max(adapt.scale, adapt.floor); adapt.motionScale = Math.max(adapt.motionScale, adapt.floor);
  renderer.setDrawingBufferSize(w, h, DPR * (steady ? 1 : adapt.scale));   // = setPixelRatio + setSize(w, h, false), with one canvas resize (the steady picture's canvas keeps its full size: the small frame is a target of its own)
  setAOPixelScale(adapt.scale, steady ? 1 : adapt.scale);   // (the AO's near/far steps follow the full-resolution pixel; in the steady picture every rule does, by v2PxD)
  camera.aspect = w / h; camera.updateProjectionMatrix();
  dirty = true; sized = true;   // (a new size empties the canvas: the next picture may not wait)
}
let sized = false;

// ── how long does this computer need for one picture of the city? (23 Dec: for laptops with built-in graphics) ──
// Two clocks. opus/flow.js measures the pictures it draws in motion (stats.keyMs, from the start to the end of one). Here the whole pictures are measured, behind the
// loading screen and at rest: a mark is put behind the last command of a picture, and each call of the browser asks whether the card has come to it. The best of the last
// five counts: a strong card that was busy with something else shows its real speed once, a weak one never does.
// Only the time decides, never the name of the card. A computer under SLOW_MS sees and does exactly what it did before.
const CARD = {
  ON: params.get('opus') === '1' && params.get('card') !== '0', SLOW: params.get('card') === 'slow',   // ?card=0 = nothing of this, ?card=slow = as on a slow card (tests)
  SLOW_MS: 250, FAST_MS: 150, MOVING_MS: 600,   // slow: a whole picture takes longer than the first number (an RTX 3050 Ti laptop card: 95 to 110), or a picture in motion longer than the third. Under the second: it was a mistake
  PIC_MS: 500, DPR: 1.25, DOTS: 5e6,            // the canvas of a slow card: as many dots as it draws in so many ms, but not fewer than DPR for a point of the page (or what the screen has), and never more than DOTS
  SHADOW: 2048, PARK: 60,                       // its shadow picture (4096), and how many blocks out of sight stay on the card (420)
  FAR_MS: 4000,                                 // ?speedrule=1 only: so slow that the visitor gets the lighter city (best.js)
  GAP_MS: 42, SHARE: .1,           // in motion: when the pictures of the screen come slower than the first number, the loading gets this share of the time, so many ms at most
};
const card = { slow: CARD.SLOW, set: false, dpr: 0, whole: 0, last: [], marks: [], done: 0, gap: 16.7, call: 0, backs: 0, best: Infinity };
// ms for one picture of the city, by the slower one of the two clocks
const cityMs = () => Math.max(flow !== null && flow.stats.keys > 2 ? flow.stats.keyMs : 0, card.whole);
function cardMark(t0) {
  if (!CARD.ON || card.marks.length > 5) return;
  const gl = renderer.getContext(), mark = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); if (mark) card.marks.push({ mark, t0 });
}
function cardDrop() { if (!card.marks.length) return; const gl = renderer.getContext(); for (const m of card.marks) gl.deleteSync(m.mark); card.marks.length = 0; }
function cardAsk() {
  const gl = renderer.getContext(); let n = 0, from = 0;
  while (card.marks.length && gl.getSyncParameter(card.marks[0].mark, gl.SYNC_STATUS) === gl.SIGNALED) { const m = card.marks.shift(); gl.deleteSync(m.mark); if (n++ === 0) from = Math.max(m.t0, card.done); }
  const now = performance.now();
  if (n > 0) { card.done = now; const L = card.last; L.push((now - from) / n); if (L.length > 5) L.shift(); if (L.length > 2) { card.whole = Math.min(...L); card.best = Math.min(card.best, card.whole); } }
  else if (card.marks.length && now - card.marks[0].t0 > 15000) cardDrop();   // (a card that forgot everything never answers)
  if (n > 0 || flow !== null) cardSays();
}
function cardSays() {
  if (CARD.SLOW || (veilUp && !veilLast) || warmBusy()) return;
  const moving = flow !== null && flow.stats.keys > 6 ? flow.stats.keyMs : 0;
  if (!card.slow) card.slow = card.whole > CARD.SLOW_MS || moving > CARD.MOVING_MS;
  // (one way back in a visit: the computer was busy with something else. As if the canvas had all its dots)
  else if (card.backs === 0 && !veilUp && card.last.length > 4 && moving < CARD.SLOW_MS && card.whole * (screenDots() / DPR) ** 2 < CARD.FAST_MS) { card.slow = false; card.backs++; }
}
// what a slow card gets; called just before a whole picture, never in motion (a new size empties the canvas)
function setCard() {
  card.set = card.slow; card.last.length = 0; card.dpr = DPR * Math.sqrt(CARD.PIC_MS / Math.max(CARD.PIC_MS / 9, card.whole));
  if (card.set && params.get('speedrule') === '1' && card.whole > CARD.FAR_MS) {   // (off, a last way out: the lighter city, now and for the next two weeks. best.js reads the date; ?look=best = the full city all the same)
    try { localStorage.setItem('v2-too-slow', String(Date.now())); location.replace(location.pathname + '?look=plain' + location.hash); } catch (e) {}
  }
  resize(); setShadowSize(card.set ? Math.min(SHADOW_SIZE, CARD.SHADOW) : SHADOW_SIZE);
  if (tiles) tiles.parkMost = card.set ? CARD.PARK : null;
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
const lensPass= !PHONE && !STEADY_ON && !GLIDE.ON && params.get('optics')==='1' ?
  streetLens(THREE,renderer,camera,scene,params,lens) : null;
// smooth flight (opus/flow.js): the city is drawn in parts, and every picture of the screen shows the last complete one, moved to the camera
let lightNo = 0, lightJob = null;   // the hour of the open page changed (opus/hours-bar.js): what was drawn in the old light is old; a change waits until the picture in work is finished
const flow = FLOW.ON && lensPass && !GLIDE.ON && speed.on ? installFlow({ THREE, renderer, scene, camera, main: lensPass, waterOf: () => water, content: () => tiles ? tiles.stats.loaded + tiles.stats.disposed + (tiles.fading.size ? .5 : 0) + lightNo * 1e6 : 0, dpr: () => DPR, lensOf: (own) => streetLens(THREE,renderer,camera,scene,params,lens,own) }) : null;
const carsOver = flow !== null && opusCars ? installOver({ renderer, scene, camera, flow, cars: opusCars, lens: lensPass, street: movingCars, people: () => campus?.walkers?.(), slow: () => card.slow }) : null;   // (opus/cars-over.js: the driving cars in every picture of the screen)
// During the opening flight the page still loads the city: the cars stay in the city's picture until the blocks are there, or 12 s after the flight (33 pictures a second instead of 39 in that flight, and 20 blocks late)
// (30 Dec) 12 s was too long for a quick card (a slow one builds the programs of the cars for 5 s, and no block comes in that time): until then each step of a car drew the whole city again, 10 pictures a second for 17 s after the landing. ?carsland=12000 = as before
const CARS_LAND = +(params.get('carsland') ?? 1200);
let carsGo = params.get('carsover') === '2', carsWait = 0, carsLook = 0;
const carsMay = (now) => { if (carsGo) return true; if (veilUp || /^(primed|flying)$/.test(introFlight.flight?.state)) { carsWait = now; return false; } if (now - carsWait > (card.slow ? 12000 : CARS_LAND)) return carsGo = true; if (now - carsLook < 1000) return false; carsLook = now; const t = tiles?.summary(); return carsGo = !t || (now - carsWait > 1000 && t.wanting === 0 && t.loading === 0); };
let inFlow = false; const REST_MS = 1000 / (+(params.get('resthz') ?? 15) || Infinity), REST_ALL_MS = params.has('resthz') ? REST_MS : 1000 / 30;
const REST_ON = !lensPass && !STEADY_ON && (params.has('rest') ? params.get('rest') !== '0' : FAST && !navigator.webdriver);
const rest = REST_ON ? installRest({ THREE, renderer, scene, camera }) : null;
let restFrom = 0;   // when the camera and the content last changed
// The screen never shows a raw frame (glide.js, ?glide=1): key pictures are drawn off screen in strips, and every display frame
// shows the last complete one moved to the present camera.
if (GLIDE.ON) GROUND_LOOK.UPLOADS_PER_FRAME = Math.round(GROUND_LOOK.UPLOADS_PER_FRAME * GLIDE.UPLOADS_X);   // (glide.js UPLOADS_X)
const glide = GLIDE.ON ? installGlide({ THREE, renderer, scene, camera, atKeyStart: (k) => { followShadow(true); dome.position.copy(k.position); } }) : null;
if (glide) speed.on = false;   // (it draws in slices and counts the draws: the old way)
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
let sizing = 0; addEventListener('resize', () => { clearTimeout(sizing); if (card.slow && flow !== null && !veilUp) sizing = setTimeout(resize, 200); else resize(); });
resize();
// (the window goes to a screen with other dots: the browser sends no "resize" for that when its size in points stays the same)
(function screenChange() { try { matchMedia('(resolution: ' + (devicePixelRatio || 1) + 'dppx)').addEventListener('change', () => { screenChange(); if (Math.abs(screenDots() - DPR) > 1e-3) resize(); }, { once: true }); } catch (e) {} })();

let veilUp = true, waitingForOpening = false;
// (23 Dec) Nobody sees the pictures behind the loading screen, but they took a fifth of the page's time there, and the buildings and the ground waited for it. So there is only
// one each VEIL_MS; the ground's pictures go on without one (ground.js step). The last few before the screen lifts are whole ones again (veilLast, see the gate), so that the
// flight starts with everything on the card. ?veilold=1 = as before
const VEIL_MS = params.get('opus') === '1' && params.get('veilold') !== '1' ? +(params.get('veilms') || 2000) : 0; let veilLast = 0, veilFrom = 0;
// ?cap=30: at most so many pictures a second while the camera moves (the laptop's power then lasts longer)
const CAP_MS = +params.get('cap') > 0 ? 1000 / +params.get('cap') : 0; let shownAt = 0;
// after sunset the finished picture goes through the night lens: lights glow, dark walls stay dark (opus/night-lens.js; not on a phone, and by day it is not even fetched)
let nightLens = null; if (params.get('opus') === '1' && !LITE && MOMENT && HR.HOURS && HR.hour.night > .02) import('./opus/night-lens.js').then((m) => { const L = m.installNightLens({ THREE, renderer, night: () => HR.hour.night }), on = L.on; L.on = false; nightLens = L; nightReady().then(() => { L.on = on; dirty = true; }); }).catch((e) => console.warn('[night lens]', e.message));
function frame(now) { try { frameOne(now); } finally { nightLens?.end(); } }
function frameOne(now) {
  // (31 Dec) The leaves' soft edges leave dots in the picture that are a little see-through: on an iPhone the page behind the canvas shone through them, white dots on all far land. After the picture
// every dot is made solid. (?seal=0 = as before)
function seal() { if (params.get('seal') === '0') return; const gl = renderer.getContext(), c = renderer.state.buffers.color; c.setMask(true); c.setClear(0, 0, 0, 1); gl.colorMask(false, false, false, true); gl.clear(gl.COLOR_BUFFER_BIT); gl.colorMask(true, true, true, true); }
requestAnimationFrame(frame);
  if (waitingForOpening) return;
  if (waitless) waitlessStep(now);
  if (CAP_MS && wasMoving && now - shownAt < CAP_MS - 5) return;
  const gap = Math.min(500, now - shownAt); shownAt = now;
  if (card.marks.length || flow !== null) cardAsk();
  if (flow !== null) flow.regain?.(now, map);   // (opus/follow.js: hand, keys and flights move the camera that is wanted; the one that is shown goes after it. A stop of the computer is taken out of the flight's clock here, before the map moves)
  // (24 Dec) opus/flow.js moves the clock of a flight on when the computer is late; the loader's clock (tiles.js wayPace) goes with it, or it takes every block for late and makes five at once
  { const E = map.ease; if (tiles && tiles.wayOn && tiles.wayFrom && E?.data?.introLeg) { const k = Math.max(0, Math.min(1, (now - E.t0) / E.ms)), c = E.data.part || 1; tiles.wayFrom = now - (E.data.introLeg === 2 ? INTRO.leg1Ms + c * k * INTRO.leg2Ms : k * INTRO.leg1Ms); } }
  const flying = stepFlight(now);
  const easing = map.step(now);
  const turned = drive !== null && drive.on ? drive.step(now) : controls.update();
  let moved = turned || flying || easing;
  if (veilUp) veilUp = !!$('veil') && !$('veil').classList.contains('lift');
  if (flow !== null) { if (veilUp || filmPlaying || frameLog.on) flow.away?.(); else if (flow.follow?.(now, moved, map)) moved = true; }
  const moving = moved || (frameLog.on && frameLog.orbit);   // the verify scripts' timed orbit is camera motion too
  inFlow = flow !== null && !veilUp && !filmPlaying && !frameLog.on && flow.wants(now);
  gather(now, moving);
  if (flow === null) adaptFrame(now, moving); else if (frames > 2) flow.warm();
  if (!moving && wasMoving && (steady || SHADOW_MOVE_MULT > 1 || shadowWaits)) { if (steady) steadySoft = true; else dirty = true; }   // the camera stopped: draw the still with the still's shadow box, and with a fresh shadow map
  wasMoving = moving; shadowMovingNow = moving;
  if (VEIL_MS && tiles && !!tiles.veiled !== veilUp && params.get('fade') !== '0') tiles.instant = tiles.veiled = veilUp;   // (behind the loading screen no block fades in)
  paceFrame(moving, veilUp);   // (opus/pace.js: how long the other jobs may work before the next picture)
  // On a slow page 6 ms for each picture is next to nothing, and the buildings did not come while the camera moved: there they get a share of the time.
  if (moving) card.gap += (gap - card.gap) * .1; const slowPage = CARD.ON && moving && !veilUp && card.gap > CARD.GAP_MS; if (slowPage) pace.ms = Math.min(pace.moving, card.gap * CARD.SHARE);
  // A slow card: the camera does not breathe after each touch (it never came to a sharp, still picture), a block comes without a fade (one drawn picture showed it pale)
  if (card.slow && FLY.TUNE.BOB_TIMEOUT > 0 && !(controls.bobGain > .01)) FLY.TUNE.BOB_TIMEOUT = 0;
  if (tiles) tiles.quick = CARD.ON && (cityMs() > 300 || LOAD_REST * restCost > 200 && !moving && !inFlow && !veilUp && now - flow.lastMove > 1500);   // (a fade needs some pictures)
  if (moved) { markers.update(); if (!easing) map.fire('move'); }
  if (frameLog.on && frameLog.orbit) { orbitStep(); }
  if (tiles) {
    // behind the loading screen the tiles load many at once (tiles.js RUSH_DECODES). Fast mode only: a phone keeps its small peak of memory
    tiles.rush = FAST && !!introFlight.flight && introFlight.flight.state === 'primed';
    { const on = /^(primed|flying)$/.test(introFlight.flight?.state); if (on !== openingNow) { openingNow = on; document.body.classList.toggle('opening', on); } }   // (v2.css: the opening flight shows the city without names; they come when it ends or when a hand takes the camera)
    { const F = introFlight.flight; if (F && F.state === 'flying' && !map.ease?.data?.introLeg) { F.state = 'cancelled'; F.cancelledBy = 'another flight'; } }   // (a place or a home chosen in the last half second of the first leg: the second leg began and was replaced at once, the state stayed 'flying' for ever, and the loader went on waiting for blocks of the flight)
    if (tiles.wayOn && !/^(primed|flying)$/.test(introFlight.flight?.state)) tiles.wayOn = false;   // (the opening flight is over or was cut short)
    if (inFlow) {} else if (!glide || !glide.drawing() || filmPlaying) tiles.update(now);   // (glide: a tile comes and goes between two key pictures, never inside one)
  }
  if (moved || mapLayers.dirty) { mapLayers.dirty = false; mapLayers.update(); }
  if (veilUp && VEIL_MS && frames > 2) {
    if (moved) dirty = true;
    if (veilLast) dirty = true; else if (!(dirty || steadySoft) || now - adapt.lastDraw < VEIL_MS) { window.__v2ground?.step?.(); return; }
  }
  if (!BAKE.on || !veilUp || veilLast) labels.update(now);   // (behind the screen nobody sees the names: only with the last pictures)
  const rests = carsOver !== null && !inFlow && !moving && !veilUp && !filmPlaying && !frameLog.on;
  if (carsOver !== null && carsOver.use((inFlow || rests) && carsMay(now))) dirty = true;
  if (!inFlow) newLight();
  if (inFlow) {   // (opus/flow.js: what changes in the city changes between two drawn pictures, never inside one)
    flow.frame(now, Object.assign(() => { newLight(); dirty = false; steadySoft = false; followShadow(true); dome.position.copy(camera.position); }, { pieces:
      [() => { if (tiles) tiles.update(now); }, () => { water?.update(now); campus?.update(); rapid?.update(); vehicles?.update(tiles); cycles?.update(); }, () => { if (!carsOver?.has('street')) movingCars?.update(now); if (!carsOver?.has('people')) campus?.step(now); }, () => { opusCars?.update(now); }, () => { rapid?.reflect?.(renderer); }] }));   // (one after the other between two drawn pictures: a slow computer gives each a picture of the screen of its own)
    pace.ms = LATE ? room(now) : Math.max(1.5, Math.min(pace.ms, (slowPage ? 6 : 9) - flow.stats.work));   // (a step of the drawn picture and the other jobs share the time)
    if (rest) { rest.reset(); restFrom = now; }
    dirty = true; restAt = -1e9; cardDrop();   // (the first picture of the rest is a whole one, at once)
    adapt.lastDraw = now; frames++; return;
  }
  if (rests && !sized) carsOver.still();   // (the kept picture of the city, with the cars of now)
  if (flow !== null && !moving && !veilUp && !frameLog.on && !filmPlaying && !inFlow && !sized && flow.idle?.(now)) return;   // (at rest: the picture of all around, for the next turn)
  if (flow !== null && REST_MS > 0 && !moving && !veilUp && !frameLog.on && frames > 60 && !sized && (card.slow ? restPause(now) : (now - flow.lastMove > 1500 || LOAD_REST > 0 && carsOver.state.on) && restWaits(now))) return;
  // water in view moves: keep drawing (water.js, ?water=1). With the camera at rest and the clean still on (rest.js), the still goes
  // on as a running mean instead: a plain frame each time would stop the still for good over any view with the lake in it
  const waterMoving = !!(water && water.update(now));
  if (waterMoving && (moving || !rest)) dirty = true;
  // While the film plays (film.js) the canvas is under it. The live city goes on LOADING (tiles.update above) but draws nothing:
  // on the owner's Mac each live frame under the film held the film up (measured 2026-11-12: 234 of 757 film frames dropped,
  // one gap of 1.3 s). What changed stays marked (`dirty`), and is drawn under the film's last frame when the film has ended.
  if (filmPlaying) return;
  campus?.update(); rapid?.update(); vehicles?.update(tiles);cycles?.update();
  if(!carsOver?.has('street') && movingCars?.update(now)) dirty=true;
  if(opusCars?.update(now)) dirty=true;
  if(!carsOver?.has('people') && campus?.step(now)) dirty=true;
  if(moved || dirty || steadySoft)rapid?.reflect?.(renderer);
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
  if (card.slow !== card.set && !moving) setCard();
  sized = false;
  dirty = false; steadySoft = false;
  followShadow(moving);
  dome.position.copy(camera.position);
  const t0 = performance.now();
  if (steady) { steady.render(adapt.scale, moving || adapt.scale < 1, changed); if (steady.more()) steadySoft = true; }
  else if(lensPass){if(rests&&carsOver.state.on){lensPass.render(false);carsOver.took()}else lensPass.render()}
  else renderer.render(scene, camera);
  if (LITE) seal();
  if (flow !== null && !moving && (!veilUp || veilLast)) cardMark(t0);
  if (!moving && !veilUp) restCost += (Math.min(400, performance.now() - t0) - restCost) * .3;
  adapt.lastDraw = restAt = now; adapt.movingDraw = moving;
  if (!frames) { try { window.loaderSceneReady?.(); } catch (e) {} }
  if (frameLog.on) { frameLog.cpu.push(performance.now() - t0); frameLog.scales.push(adapt.scale); if (frameLog.last) frameLog.dts.push(now - frameLog.last); frameLog.last = now; }
  frames++;
}
requestAnimationFrame(frame);
// (28 Dec) The camera stands and blocks still come (after the opening flight: hundreds). Each one had the whole city drawn again and again while it faded in, so the loading got a tenth of the time.
// Now those that are ready wait for each other and come in together: MOST at a time (30 at once were a stop of .3 s), after MS at the latest; while the last ones still fade in, FADE more with each picture. ?late=0 = as before
const GATHER = { MS: +(params.get('gather') || 250), MOST: +(params.get('gathermost') || 8), FADE: +(params.get('gatherfade') || 3) }; let gatherAt = 0, gatherPic = -1, gatherLet = 0;
function gather(now, moving) {
  const on = LATE && GATHER.MS > 1 && !moving && !inFlow && !veilUp && !filmPlaying && !frameLog.on && !!tiles && tiles.active + (tiles.queue?.length || 0) > 0;
  const few = () => { if (!paceParts.open && paceParts.line.length && (frames !== gatherPic || now - gatherLet > 120)) { gatherPic = frames; gatherLet = now; paceParts.end(GATHER.FADE); } };   // (a few with each picture)
  if (!on) { if (paceParts.hold) { few(); if (!paceParts.line.length) paceParts.hold = false; } return; }   // (a hand moves the camera: not all that wait in one picture)
  if (!paceParts.hold || tiles.fading.size) { paceParts.hold = true; gatherAt = now; few(); return; }   // (while some fade in, the city is drawn again anyway)
  const n = paceParts.line.length; if (!n || paceParts.open || n < GATHER.MOST && now - gatherAt < GATHER.MS) return;
  gatherAt = now; paceParts.end(GATHER.MOST);
}
// (24 Dec) A laptop's graphics card that gets nothing to do falls asleep, and the first move after it waited .86 s for it to wake up (2 of 3 rests of 60 s; with a small sign every 3 s: .06 s).
// So at rest the page gives the card one empty order every AWAKE_MS, up to AWAKE_LONG after the last touch (then it may sleep: power). A hand that comes back wakes it before its first real order. ?awake=0 = off
const AWAKE_MS = params.get('awake') === '0' ? 0 : +(params.get('awake') || 2500), AWAKE_LONG = 5 * 60000;
if (AWAKE_MS && renderer.getContext().fenceSync) {
  const gl = renderer.getContext(); let told = 0, touched = performance.now();
  const tell = () => { if (document.hidden || gl.isContextLost()) return; told = performance.now(); const s = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); if (s) gl.deleteSync(s); };
  setInterval(() => { if (performance.now() - touched < AWAKE_LONG) tell(); }, AWAKE_MS);
  const hand = () => { touched = performance.now(); if (touched - told > 2 * AWAKE_MS) tell(); };
  for (const e of ['pointermove', 'pointerdown', 'wheel', 'keydown', 'touchstart']) addEventListener(e, hand, { passive: true, capture: true });
}

// At rest only cars, people and water move: 15 pictures a second while blocks still come in, 30 when all of them stand (laptop, Sixth Street: card 43 | 79 %, 73 | 78 C).
// Where one picture takes the card too long for 30 (the longest time between two calls of the browser says it), it stays at 15: more would only be heat. ?resthz=15 = always 15, ?resthz=0 = as many as it can
// (30 Dec) While blocks come in, a whole picture is made only as often as the page can pay for it: a quarter of the time, the rest is for the loading and for smooth cars. ?loadrest=0 = as before
const LOAD_REST = carsOver !== null ? +(params.get('loadrest') ?? 4) : 0; let restCost = 0;
let restMs = REST_MS, restAsked = 0, restLong = 0, restNeeds = 0, restDrawn = 0;
function restWaits(now) {
  const d = now - restAsked; restAsked = now; if (d < 400) restLong = Math.max(restLong, d);
  if (now - adapt.lastDraw < restMs - 5) return true;
  if (adapt.lastDraw !== restDrawn) { restDrawn = adapt.lastDraw; restNeeds += (restLong - restNeeds) * .1; }
  restLong = 0; const all = !tiles || (tiles.active === 0 && !(tiles.queue && tiles.queue.length));
  restMs = all && restNeeds < (restMs < REST_MS ? 50 : 36) ? REST_ALL_MS : all ? REST_MS : Math.max(REST_MS, LOAD_REST * restCost);
  return false;
}

// A slow card at rest: the steps over 400 ms were thrown away above, so the slowest cards were asked for the most pictures, one behind the other, and
// a touch had to wait for all of them. Now the next one is begun when the card is done with the last one, and the card rests two thirds of the time (1.5 s at most).
// The first picture after a move, and the one after a click or a key, comes at once.
let restAt = -1e9; for (const k of ['pointerup', 'keyup']) addEventListener(k, () => { restAt = -1e9; }, { capture: true, passive: true });
const restPause = (now) => card.marks.length > 0 || now - restAt < Math.min(3 * card.whole, card.whole + 1500) - 5;

// (23 Dec) A first visit: while the card builds the programs the browser asks for no picture for up to 8 s at a time, and the loading, which goes on with
// each picture, stood still with it. So behind the screen a clock starts the blocks when no picture has come for a while (no work for the card in it).
if (VEIL_MS && FAST) { const beat = setInterval(() => {
  if (!veilUp) { clearInterval(beat); return; }
  const now = performance.now(); if (!tiles || frames < 1 || now - shownAt < 150 || introFlight.flight?.state !== 'primed') return;
  if (params.get('fade') !== '0') tiles.instant = tiles.veiled = true;
  tiles.rush = true; tiles.update(now);
}, 100); }

function orbitStep() {
  // a slow orbit around the target: the motion the frame-time number is taken in
  const off = camera.position.clone().sub(controls.target);
  off.applyAxisAngle(new THREE.Vector3(0, 1, 0), THREE.MathUtils.degToRad(frameLog.degPerFrame));
  camera.position.copy(controls.target).add(off); camera.lookAt(controls.target);
}

// ── the loading screen (loader3.js) and the opening flight ──────────────────────
// The loading card reads "the map" through these few names (loader.js readings()): the streets and plain city are in, the
// Blender buildings in view are standing (counted per building), the light is drawn. Every number is v2's own, measured.
const inViewTiles = () => tiles ? [...tiles.candidates()].filter((s) => s.want && s.inView) : [];
const tilesSettled = () => !!tiles && !!tiles.last && inViewTiles().every((s) => s.have);
let cityDone = false;
cityReady.then(() => { cityDone = true; });
map.tilesLoaded = () => cityDone && tilesSettled();
window.slopesApartments = {
  data: { get buildings() { return { length: inViewTiles().reduce((n, s) => n + (s.def.buildings || []).length, 0) }; } },
  count: { get names() { return { length: inViewTiles().reduce((n, s) => n + (s.have ? (s.def.buildings || []).length : 0), 0) }; } },
  readyToReveal: () => true,
};
// The v3 loading screen (loader3.js) asks these: the blocks the flight will see, the card's programs the screen waits for, the streets and the trees. Counted, not guessed.
window.__opening = () => {
  const w = globalThis.__warm, L = window.__lite?.st, all = tiles?.way?.size || 0;
  return { city: cityDone || city.buildings.length > 0, blocks: all && tiles.wayOn ? [all - tiles.wayLeft().length, all] : L && L.all ? [L.have || 0, L.all] : null,
    programs: w && w.first ? [Math.min(w.ready, w.first), w.first] : null, trees: !!window.__v2treesReal || params.get('trees') !== 'real' };
};
window.CityLighting = { get stats() { return { draws: frames > 0 && !warmBusy() ? 1 : 0, failures: [] }; } };

// The second part as one curve: it begins with the speed of the first part (from: share of this part in the whole time of it), gathers speed for the share A, holds it, slows down for the share B.
// (so the flight has no step in its speed, also where a slow card gets more time for the second part or a nearer goal)
function glideFrom(from, A = (WAY3.HOLD + WAY3.UP - WAY3.LEG1) / INTRO.leg2Ms, B = WAY3.DOWN / INTRO.leg2Ms) {
  let top = 1 / (1 - A / 2 - B / 2), p0 = 0;
  const area = () => A / 2 + A * Math.sin(p0) / (2 * (Math.PI - p0));
  for (let i = 0; i < 40; i++) { p0 = from < top ? Math.acos(1 - 2 * from / top) : Math.PI * .999; top = from < top ? 1 / (area() + 1 - A - B / 2) : Math.max(.2, (1 - A * from / 2) / (1 - A / 2 - B / 2)); }
  const fast = from >= top, w = (Math.PI - p0) / A, up = (t) => fast ? from * t + (top - from) * (t / 2 - A / (2 * Math.PI) * Math.sin(Math.PI * t / A)) : top * (t / 2 - (Math.sin(p0 + w * t) - Math.sin(p0)) / (2 * w)), sum = up(A) + top * (1 - A - B / 2);
  return (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t < A ? up(t) : t < 1 - B ? up(A) + top * (t - A) : sum - top * ((1 - t) / 2 - B / (2 * Math.PI) * Math.sin(Math.PI * (1 - t) / B))) / sum;
}
const PART1 = way3.at(WAY3.LEG1), INTRO_EASE = STAY ? [(t) => t, (t) => t] : [(t) => way3.at(t * WAY3.LEG1) / PART1, glideFrom(way3.speed(WAY3.LEG1) * INTRO.leg2Ms / (1 - PART1))];
// where a flight of the page will be at that time (for the next drawn picture)
if (flow !== null && params.get('flowahead') !== '0') {
  const target = new THREE.Vector3(), orient = new THREE.Matrix4()
  flow.ahead = (time, p, q) => {
    const E = map.ease
    if (!E) return false
    const u = Math.max(0, Math.min(1, (time - E.t0) / E.ms))
    map.positionOf(easePose(E, E.easing(u)), p, target)
    q.setFromRotationMatrix(orient.lookAt(p, target, camera.up))
    return true
  }
}

const bankRise = 0;   // (the old way climbed in its turn)
function introPoseAt() {
  const w = (d) => ((d % 360) + 540) % 360 - 180, ll = (c) => ({ lng: c[0], lat: c[1] }), keep = map.pose();
  map.setPose(INTRO.start); const f1 = map.pose();
  const t1 = { center: ll(INTRO.crest.center), zoom: INTRO.crest.zoom, pitch: INTRO.crest.pitch, bearing: f1.bearing + w(INTRO.crest.bearing - f1.bearing) };
  map.setPose({ ...t1, center: [t1.center.lng, t1.center.lat] }); const f2 = map.pose();
  const t2 = { center: ll(INTRO.end.center), zoom: INTRO.end.zoom, pitch: INTRO.end.pitch, bearing: f2.bearing + w(INTRO.end.bearing - f2.bearing) };
  map.setPose({ ...keep, center: [keep.center.lng, keep.center.lat] });
  const legs = [{ from: f1, to: t1, ms: INTRO.leg1Ms, ease: INTRO_EASE[0] }, { from: f2, to: t2, data: { rise: bankRise }, ms: INTRO.leg2Ms, ease: INTRO_EASE[1] }];
  return (ms) => { let L = legs[0], k = ms / L.ms; if (ms > L.ms) { L = legs[1]; k = Math.min(1, (ms - legs[0].ms) / L.ms); }
    return easePose(L, L.ease(Math.max(0, k))); };
}
const SLOW_LEG = { FIRST_MS: 11000, FLIGHT_MS: 23000, LEAST_MS: 7000, QUICK: 1.5, GOALS: [1, .75, .54, .25] };   // the opening flight on a slow card: its first leg takes this long at most, the whole flight this long, the second leg at least this long, and it may go this much quicker than the card would like. GOALS: how far along the second leg it may come to rest: the new way shows the skyline over the campus at each place of it
function primeIntro() {
  const F = introFlight.flight = { state: 'primed', leg: 0, cancelledBy: null };
  map.jumpTo(INTRO.start);
  const cancel = (why) => { if (F.state === 'done' || F.state === 'cancelled') return; F.state = 'cancelled'; F.cancelledBy = why; map.stop(); };
  controls.addEventListener('start', () => cancel('input'));
  const leg = (n) => {
    F.leg = n;
    if (n === 1) map.easeTo({ ...(F.crest = INTRO.crest), duration: INTRO.leg1Ms, essential: true, easing: INTRO_EASE[0] }, { introLeg: 1 });
    else {   // (a slow card, by its measured pictures: opus/flow.js way(). It gets more time for the way. Where the flight would take longer than FLIGHT_MS, its goal is nearer: the same way, but it comes to rest earlier on it. Never a jump: 24 Dec)
      const way = flow?.way?.() ?? 1; let to = INTRO.end, ms = INTRO.leg2Ms * way, part = 1;
      if (way > 1) {
        const been = performance.now() - F.from, left = Math.max(SLOW_LEG.LEAST_MS, SLOW_LEG.FLIGHT_MS - been), late = Math.max(1, (been - 400) / (F.firstMs || INTRO.leg1Ms));   // (late: flow.js holds the flight's clock while a picture is late. So much longer than planned the first leg was, and so will the second be)
        const full = ms; part = SLOW_LEG.GOALS.find((g) => g * full * late <= left * SLOW_LEG.QUICK) || SLOW_LEG.GOALS.at(-1); ms = Math.min(part * full, left / late); F.late = late;
        if (part < 1) { const a = map.pose(), b = INTRO.end, m = (x, y) => x + (y - x) * part, turn = ((b.bearing - a.bearing) % 360 + 540) % 360 - 180; to = { center: [m(a.center.lng, b.center[0]), m(a.center.lat, b.center[1])], zoom: m(a.zoom, b.zoom), pitch: m(a.pitch, b.pitch), bearing: a.bearing + turn * part }; }
      }
      F.goal = to; F.part = part; F.legMs = ms; F.wayAt = way;
      const from = way3.speed(WAY3.LEG1) * INTRO.leg1Ms / (F.firstMs || INTRO.leg1Ms) * ms / ((1 - PART1) * part);   // (the speed it has now, in parts of this leg)
      map.easeTo({ ...to, duration: ms, essential: true, easing: way > 1 ? glideFrom(from) : INTRO_EASE[1] }, { introLeg: 2, part, rise: bankRise * part });
    }
  };
  map.on('moveend', (e) => {
    if (F.state !== 'flying' || e.introLeg !== F.leg) return;
    const p = map.pose(), want = F.leg === 1 ? F.crest : F.goal;
    if (Math.abs(p.zoom - want.zoom) > 1e-3) { F.state = 'cancelled'; F.cancelledBy = 'camera moved'; return; }
    if (F.leg === 1) leg(2); else F.state = 'done';
  });
  return { fly: () => { if (F.state === 'primed' && STAY) F.state = 'done'; if (F.state === 'primed') { F.state = 'flying'; F.from = performance.now(); leg(1); } }, cancel };
}
let intro = null;
// The blocks that the opening flight will see, for the loader (tiles.js setWay). ?way=0 = as before, ?waypx= the smallest plain box that counts (at a window 900 high)
const WAY = { ON: VEIL_MS > 0 && FAST && params.get('way') !== '0', PX: +(params.get('waypx') || 25), LEAD_MS: 1500, LAST_MS: +(params.get('waylast') || 1000), PROGS_MS: +(params.get('wayprogs') || 75000), PER_S: +(params.get('wayrate') || (BAKE.on ? 16 : 12)), MAX_MS: +(params.get('waymax') || 45000), FIRST_MS: 4000, MORE_MS: 12000, TREES_MS: +(params.get('waytrees') || 12000), HOUSES_MS: +(params.get('wayhouses') || 45000) };
function askWay() {
  if (!WAY.ON || !tiles || introFlight.flight?.state !== 'primed') return;
  const t0 = performance.now(), poseAt = introPoseAt(), views = [], m = new THREE.Matrix4(), tan = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
  for (let ms = 0; ms <= INTRO.leg1Ms + INTRO.leg2Ms; ms += 300) {
    map.setPose(poseAt(ms)); camera.updateMatrixWorld();
    views.push({ ms, eye: camera.position.clone(), seen: new THREE.Frustum().setFromProjectionMatrix(m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)) });
  }
  map.setPose(INTRO.start);
  tiles.setWay(views, Math.max(canvas.clientHeight, 900) / 2 / tan, WAY.PX);
  timings.way = { blocks: tiles.way?.size || 0, ms: Math.round(performance.now() - t0) };
}
// may the screen lift? Every block that does not stand yet must have the time to come before the flight sees it (PER_S blocks a second in the flight)
// (opus/bake.js: a busy or slower computer makes fewer: in the flight it was half of what came behind the screen. So the best five seconds behind the screen say what the flight can count on)
const waySeen = []; let wayBest = 0;
function wayRate(ms) { const n = tiles?.stats.loaded || 0, L = waySeen; if (!BAKE.on || !tiles?.wayOn) return; L.push([ms, n]); while (ms - L[0][0] > 5000) L.shift(); const d = ms - L[0][0]; if (d > 4000) wayBest = Math.max(wayBest, (n - L[0][1]) / d * 1000); }
const wayClear = (soon = 0) => { const per = BAKE.on && wayBest ? Math.min(WAY.PER_S, Math.max(5, wayBest * .24)) : WAY.PER_S; return tiles.wayLeft().every((s, i) => s.way.first + soon >= WAY.LEAD_MS + (i + 1) * 1000 / per); };
// (a busy or slow computer: when the longest time is over, the screen still waits for the blocks of the flight's first seconds, MORE_MS at most. Without this half of the campus stood there as plain boxes)
// The trees come all at once. When the time is over and they are not there yet, the screen waits up to TREES_MS more for them: a flight over bare fields that turn green in one moment is worse (24 Dec)
let treesFrom = 0;
const treesIn = (ms) => { const t = window.__v2trees?.stats(); return !!window.__v2treesReal || params.get('trees') !== 'real' || !!(t && (t.error || t.realError)) || ms - (treesFrom ||= ms) >= WAY.TREES_MS; };
const firstStands = () => !tiles.wayLeft().some((s) => s.way.first < WAY.FIRST_MS);
// (24 Dec) Never a flight without houses. When the time is over the screen waits up to HOUSES_MS more for them. Two steps, in this order:
// boxesIn = the streets and every house of the city stand in the scene: the message 'buildings' of city-worker.js has come and addBuildings has joined the boxes (a house whose block is there already stands as its model).
// housesIn = and they can be seen: the program of the boxes has drawn a picture, and nothing of the streets and of the blocks on the first leg was left out of the last picture because its program was not built yet (waitless).
const boxesIn = (ms) => city.buildings.length > 0 || cityDone || ms >= WAY.MAX_MS + WAY.HOUSES_MS;
const leftOut = (m) => { const q = renderer.properties.get(m), p = q.currentProgram; return q.__version !== undefined && !(p && (p.used() || p.isReady())); };
function housesIn() {
  if (!waitless) return true; if (city.buildings.length && !inUse(buildingMaterial)) return false;
  for (const r of [...city.roads, ...city.sidewalks]) if (leftOut(r.material)) return false;
  for (const s of tiles?.way || []) if (s.way.first <= INTRO.leg1Ms) for (const o of [s.full, s.far]) if (o && o.visible) { let out = false; o.traverse((c) => { if (!out && c.material) out = Array.isArray(c.material) ? c.material.some(leftOut) : leftOut(c.material); }); if (out) return false; }
  return true;
}
// The five sides for the opening panorama are queued after the last readback.
// Let the GPU finish them while the loading UI is still interactive.
async function finishOpening() {
  const gl = renderer.getContext();
  if (!gl.fenceSync || gl.isContextLost()) return;
  const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  if (!fence) return;
  const start = performance.now();
  try {
    gl.flush();
    while (gl.clientWaitSync(fence, 0, 0) === gl.TIMEOUT_EXPIRED && performance.now() - start < 1500) {
      await new Promise(requestAnimationFrame);
    }
  } finally {
    gl.deleteSync(fence);
    timings.openingWait = Math.round(performance.now() - start);
  }
}
async function liftVeil(reason) {
  const veil = $('veil');
  if (waitingForOpening || !veil || veil.classList.contains('lift')) return;
  if (intro) intro.fly();
  if (flow !== null && flow.ahead !== null && introFlight.flight?.state === 'flying' && map.ease) try {   // (opus/flow.js: the flight's first drawn picture is ready before it starts)
    const E = map.ease, p = new THREE.Vector3(), q = new THREE.Quaternion(), LEAD = 350;
    if (flow.ahead(E.t0 + LEAD, p, q)) { flow.first(p, q, LEAD, () => { followShadow(true); dome.position.copy(camera.position); }); E.ms = Math.max(E.ms, Math.min(SLOW_LEG.FIRST_MS, E.ms * (flow.way?.() ?? 1))); introFlight.flight.firstMs = E.ms;
      if (flow.stats.roomMs > 0) {
        waitingForOpening = true;
        try { await finishOpening(); } finally { waitingForOpening = false; }
        if (!veil.isConnected) return;
      }
      if (E === map.ease) E.t0 = introFlight.flight.from = performance.now(); } } catch (e) { console.warn('[v2 flow]', e); }
  try { window.loaderDone?.({ reason }); } catch (e) {}
  timings.reveal = performance.now() - timings.start; timings.revealReason = reason;
  veil.classList.add('lift'); if (BAKE.on && tiles) tiles.wayFrom = performance.now();
  setTimeout(() => veil.remove(), INTRO.liftMs + 200);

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
// The time of day in the open page (opus/hours-bar.js, opus/night2.js): the sun moves, and after it is down the night lies over the finished picture. ?night2=0 and the phone: the buttons that start the page again.
const sunAt = (time) => { const utcMs = austinToUtc(time), p = sunPosition(utcMs, ORIGIN.lat, ORIGIN.lon); return { time, utcMs, az: p.az, el: p.el }; };
function newLight() { if (lightJob !== null) { const job = lightJob; lightJob = null; job(inFlow); } }
function moveSun(s) {
  if (!MOMENT || momentNow && momentNow.el === s.el && momentNow.az === s.az) return; Object.assign(MOMENT, s);
  const az = THREE.MathUtils.degToRad(s.az), el = THREE.MathUtils.degToRad(Math.max(s.el, LOOK.MOMENT.MIN_LIGHT_EL));
  sunDir.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)).normalize(); lightF.copy(sunDir).negate(); lightR.crossVectors(lightF, new THREE.Vector3(0, 1, 0)).normalize(); lightU.crossVectors(lightR, lightF).normalize();
  const el0 = HR.hour.el, x0 = HR.hour.exposure, m0 = HR.hour.skyMean; HR.hourPrepare(LOOK, Math.max(s.el, .5), MOMENT); HR.hour.night = 0; shadowKey = ''; try { applyMoment(MOMENT); } finally { HR.hour.el = el0; HR.hour.exposure = x0; HR.hour.skyMean = m0; } dirty = true;   // (what loads later is made for the hour of the start: its programs must stay the same)
}
const NIGHT2 = !LITE && OPUS_LOOK && !!MOMENT && !(HR.hour.night > .02) && lensPass !== null && params.get('night2') !== '0' && renderer.capabilities.reversedDepthBuffer !== undefined;
if (NIGHT2) import('./opus/hours-bar.js').then((m) => { window.__hourbar = m.installHours({ sunAt, moveSun, canvas, redraw: () => { dirty = true; }, when: (job) => { if (inFlow) lightJob = job; else { lightJob = null; job(false); } }, settled: () => { lightNo++; }, start: m.read(params.get('hour')),
  night: () => import('./opus/night2.js').then((n) => n.installNight2({ renderer, scene, camera, lamps: HR.cityLamps, redraw: () => { dirty = true; }, water: () => water })).then((n) => (renderer.night2 = n)) }); }).catch((e) => console.warn('[v2 hours]', e));
else if (params.get('hourswitch') !== '0') import('./opus/hour-switch.js').then((m) => m.installHours({ map, canvas })).catch((e) => console.warn('[v2 hours]', e));
if (INTRO.on) {
  intro = primeIntro();
  tilesReady.then(() => { if (tiles) { tiles.wayEnough = () => wayClear(-(+params.get('wayspare') || 2000)); if (globalThis.__warm) Object.assign(globalThis.__warm, { go: true, free: tiles.wayEnough }); } try { askWay(); } catch (e) { console.warn('[v2 way]', e); } });
  let filmOK = null, filmAsked = FILM.ON && FAST && !STAY && filmFits();
  if (filmAsked) {
    map.jumpTo(filmPose(INTRO.end));                          // the live city loads for the END of the flight from the first moment
    filmPlan().then((have) => { if (!filmAsked) return; if (!have || !filmFits()) { filmOK = false; return; }   // (is there a film of THIS city?)
      film = installFilm(); film.ready.then((ok) => { filmOK = ok; }); });
  }
  const noFilm = () => { filmAsked = false; if (film) { film.end(0, 'failed'); film = null; } map.jumpTo(INTRO.start); };   // back to the live flight
  const t0 = performance.now();
  let inViewAt = 0, forced = -1;
  const gate = setInterval(() => {
    const ms = performance.now() - t0; wayRate(ms); if (tiles && !tiles.slowWay && ms > 20000 && warmBusy() && params.get('bigfirst') !== '0') { tiles.slowWay = true; tiles.last = 0; }   // (a slow start: the largest blocks of the last view first, tiles.js setWay)
    if (!$('veil')) { clearInterval(gate); return; }
    if (waitless) mustShow();
    if (filmAsked) {
      // (the film element's own state counts too: on a page that was busy for long, this timer can run before the element's
      // "ready" event has been handed over, and a film that is ready must not be dropped for being late)
      const ready = film && (filmOK || (filmOK === null && film.el.readyState >= 4));
      if (ready && ms >= INTRO.minVeilMs) { clearInterval(gate); playFilm(); return; }
      if (filmOK === false || (!ready && ms >= FILM.WAIT_MS)) noFilm(); else return;
    }
    const inView = map.tilesLoaded() && frames > 0 && ms >= INTRO.minVeilMs && (params.get('lite') !== '1' || !!(window.__lite?.st.ready && (window.__lite.st.near || ms > 14000)));   // (the phone's city: every square stands, and the squares of this view in their right grade)
    if (inView && !inViewAt) inViewAt = ms;
    // ...and, for at most restWaitMs more, until the tiles around the view and the photograph on the ground are in too: what still
    // loads under the first second of the flight makes it stutter (52 to 57 ms a frame against 43, measured 2026-11-12)
    const g = window.__v2ground ? window.__v2ground.stats() : null;   // (the aerial photograph's tiles of this view: ground.js)
    const rest = ((!tiles || tiles.active === 0) && (!g || (g.missing === 0 && g.loading === 0 && g.waitingUpload === 0))) || ms - inViewAt >= INTRO.restWaitMs;
    const enough = params.get('opus') === '1' && !warmBusy() && tiles && tiles.stats.loaded >= 150 && (!g || (g.missing === 0 && g.loading === 0)) && ms >= 8000;   // (a second visit: the programs are there after 14 s; the first visit shows about 110 blocks when the screen lifts)
    const way = !!(tiles && tiles.wayOn), clear = way && !warmBusy() && frames > 0 && ms >= 8000 && wayClear(BAKE.on && !veilLast ? WAY.LAST_MS : 0) && (!g || (g.missing === 0 && g.loading === 0)) && (!!window.__v2treesReal || ms >= INTRO.maxVeilMs);   // (the blocks of the flight and the real trees)
    if (way ? clear || (ms >= WAY.MAX_MS && (firstStands() || ms >= WAY.MAX_MS + WAY.MORE_MS) && boxesIn(ms) && treesIn(ms) && (!warmBusy() || ms >= WAY.MAX_MS + WAY.PROGS_MS)) : enough || (inView && rest && !warmBusy()) || ms >= (warmBusy() ? 45000 : INTRO.maxVeilMs)) {
      if (VEIL_MS && !veilLast) { cardDrop(); card.last.length = 0; veilLast = ms; veilFrom = frames; timings.last = Math.round(performance.now()); return; }   // (some whole pictures first: every program used once, every ground picture on the card)
      // (the ground and the houses must have been drawn, in five whole pictures, also when the longest time is over. After 20 s more, for the ground and the houses HOUSES_MS after the longest time, one picture waits for them: waitless.force)
      const seen = !VEIL_MS || !waitless || (groundIn() && housesIn()); if (!seen && !timings.unseen) timings.unseen = Math.round(performance.now());
      if (VEIL_MS && waitless && (frames - veilFrom < 5 || !seen || !skyIn()) && !waitless.force) { if (ms - veilLast < 20000 || (!seen && ms < WAY.MAX_MS + WAY.HOUSES_MS)) return; waitless.force = true; forced = frames; skyIn(true); dirty = true; return; }
      if (forced === frames && ms - veilLast < 60000) return;
      if (waitless) waitless.force = false;
      if (VEIL_MS && ms - veilLast < 2500 && (frames - veilFrom < 5 || (waitless && waitless.pending.size))) return;
      if (card.slow && !card.set && ms - veilLast < 60000) { dirty = true; return; }   // (a slow card: the smaller canvas before the screen lifts)
      clearInterval(gate); if (way) { timings.wayLeft = tiles.wayLeft().length; timings.wayBest = Math.round(wayBest); } liftVeil(ms >= (way ? WAY.MAX_MS : INTRO.maxVeilMs) ? 'ceiling' : 'ready'); }
  }, 200);
} else {
  skipIntro();
  // Optional local review bookmarks. Order matches the capture sheet.
  if (params.get('north') === '1' && params.has('view')) {
    const v = params.get('view').split(',').map(Number);
    const [x,z,y,distance,polarDeg,azimuthDeg] = v;
    if (v.length === 6 && v.every(Number.isFinite) &&
        Math.max(Math.abs(x),Math.abs(z)) <= 14500 && y >= 0 && y <= 400 &&
        distance > 1 && distance <= 4000 && polarDeg >= 0 && polarDeg < 104) {
      placeCamera({ target:[x,y,z], distance, polarDeg, azimuthDeg });
      if (params.has('views')) {
        import('./north-views.js').then(({landmarks})=>landmarks(params.get('views'), pose=>{
          skipIntro();placeCamera(pose);dirty=true;
        })).catch(e=>console.warn('[views]',e));
      }
    }
  }
}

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
labels.protectSkyline = params.get('lake') === '1';
markers.onPins = () => { labels.dirty = true; };
map.unhurried = () => CARD.ON && flow !== null && (card.slow || cityMs() > 400);   // (maplite.js: a long way takes longer where the city is drawn slowly)
Promise.all([tilesReady, routeReady, setupDone]).then(([man, cat]) => {
  labels.add(blenderItems(man));
  labels.add(homeItems(homesList, man));
  labels.add(campusItems(cat.buildings, cat.doors));
});
const cardEl = $('card');
function showCard(it) {
  if (!it) { cardEl.hidden = true; return; }
  const kind = it.home ? (it.home.kind === 'dorm' ? 'Residence hall' : 'Apartment') : it.kind === 'campus' || it.code ? 'UT building' : 'Building';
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
    // (a tall tower: as far away as its top needs to be in the picture)
    const near = map.distanceFor(17.4, lat), need = it.top > 60 ? (1.12 * it.top + 10) / .345 : 0;
    map.easeTo({ center: [lng, lat], zoom: 17.4 - Math.max(0, Math.log2(need / near || 0)), pitch: 62, duration: 1400, essential: true });
  };
  const w = cardEl.querySelector('[data-a="walks"]');
  // (walks: with "Bus" chosen in the finder there was no way on foot to show, so it goes back to both)
  if (w) w.onclick = () => { labels.close(); window.finderOpen?.(); setTimeout(() => { if (window.finderState?.()?.mode === 'bus') document.querySelector('.fd-mode[data-mode="either"]')?.click(); window.finderSelect?.(it.home.id); }, 50); };
}
// a click (not a drag) on the city picks the building under it
let downAt = null, oneClick = 0, lastClick = 0, lastFree = false;
// (a double click flies there, flycam.js. On a busy page its second click can come after the 240 ms: then the card that the first one opened closes again)
canvas.addEventListener('dblclick', () => { if (params.get('newkeys') === '0') return; clearTimeout(oneClick); if (lastFree && !cardEl.hidden) labels.close(); });
canvas.addEventListener('pointerdown', (e) => { downAt = { x: e.clientX, y: e.clientY, t: e.timeStamp }; });   // (the time of the finger: on a busy page this line runs late)
canvas.addEventListener('pointerup', (e) => {
  if (!downAt) return;
  const moved = Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y), ms = e.timeStamp - downAt.t; downAt = null;
  if (moved >= 6 || ms >= 500 || e.button === 2) return;
  clearTimeout(oneClick); if (e.pointerType !== 'mouse' || params.get('newkeys') === '0') { labels.pick(e.clientX, e.clientY, true); return; }   // (true: without a stop of the page, opus/pick.js)
  if (e.timeStamp - lastClick < 400) { lastClick = 0; return; } lastClick = e.timeStamp;   // (the second click of a double click)
  lastFree = cardEl.hidden; oneClick = setTimeout(() => labels.pick(e.clientX, e.clientY, true), 240);
});
addEventListener('keydown', (e) => { if (e.key === 'Escape' && !cardEl.hidden) labels.close(); });
// (24 Dec) flycam.js takes the pointer for itself, so a click on the city left the last button (Bus in the finder) in use, and the finder kept W for itself: the city could not be flown any more
renderer.domElement.addEventListener('pointerdown', () => { const a = document.activeElement; if (a && a !== document.body && a !== renderer.domElement) a.blur(); }, true);

// the old app's apartment finder (js/finder.js, unchanged), on maplite.js
bring(() => import('./finder-boot.js'), './finder-boot.js').catch((e) => console.warn('[v2] finder', e.message));

// ── hooks for the verify scripts (read-only, plus a timed orbit) ──────
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : null; };
const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * p))] : null; };
window.__v2 = {
  cycles:()=>cycles?.state,
  THREE, scene, camera, controls, renderer, city, LOOK, VIEW, TILES, FAR, STEADY, steady: () => steady, REST, rest: () => rest, FLY, fly: () => controls.state(), field, COVER, coverStats, tileStreamer: () => tiles,
  ready: Promise.all([cityReady, tilesReady, routeReady, wires, lamps]),
  tiles: () => tiles && tiles.summary(),
  exactProbe: () => {
    // what a local probe sees of the sky must be the MIRROR sky (LOOK.LIGHT_B.mirror x the stops), as the environment map every other
    // mirror sees: the visible dome is drawn x SKY_DOME_GAIN, so it is switched to the mirror's scale for the probe's six faces
    const u = dome.material.uniforms ? dome.material.uniforms.scale.value : new THREE.Vector3(), was = u.clone();   // (?skykey: no uniforms)
    if (LOOK.PROBE_MIRROR_SKY) u.set(...mirrorScale);
    const ms = exactProbe(renderer, scene); u.copy(was); dirty = true; return ms;
  }, flow: () => flow, walkers:t=>campus?.walk(t), twilight:()=>twilight, afterglow:()=>Boolean(eveningClouds), optics:()=>lensPass?.stats(), traffic:(t)=>movingCars?.state(t), setHorizon, setVehicles, setInteriors, setRapid, setCampus, setPavement, setDaylightBalance, setStreetMirror, groundLit: () => ({ on: GROUND_LIT, bakes: groundLit.bakes, size: groundLit.rt ? groundLit.rt.width : 0 }), glass: () => ({ ...glassState }), clay: () => ({ ...clayState }), glassReal: (k, fp) => { setGlassReal(k); if (fp) setGlassFootprintScale(fp); dirty = true; }, exact: () => ({ tiles: exactState.tiles.length, glass: exactState.tiles.map((t) => t.glass.length), hidden: exactState.hidden, probeMs: exactState.probeMs, probeYs: exactState.probeYs }),
  timings: () => ({ ...timings }),
  // the moment (sky.js): its numbers, and a change of its haze / clouds / exposure inside the page (the sun's direction stays)
  moment: () => (momentNow ? { name: MOMENT.name || null, az: momentNow.az, el: momentNow.el, haze: momentNow.haze, cover: momentNow.C.COVER,
    exposure: momentNow.exposure, skySeen: momentNow.skySeen, wb: momentNow.wb, ms: momentNow.ms, sunRGB: momentNow.sunRGB, nightK: momentNow.nightK, groundShade: GROUND_SHADE,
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
  setHidden, placeCamera: (p) => { skipIntro(); placeCamera(p); }, water: () => water, flyTo, map, INTRO, skipIntro,
  intro: () => introFlight.flight && { ...introFlight.flight }, FILM, film: () => film && { ...film.stats, t: film.timeMs() }, introPoseAt, filmPose, GLIDE, glide: () => glide && { ...glide.stats, busy: glide.busy() }, glideBench: (n) => glide && glide.bench(n),
  labels: () => ({ items: labels.items.length, shown: labels.shown, merged: labels.merged || 0, occluded: labels.occludedN || 0, selected: labels.selected?.name || null }),
  pick: (x, y) => labels.pick(x, y), openCard: (name) => { const it = labels.items.find((i) => i.name === name); if (it) labels.open(it); return !!it; }, requestRoute, drawRoute, redraw: () => { dirty = true; },
  pickApartment: (name) => { const i = apartments.findIndex((a) => a.name === name); if (i >= 0) { aptSel.value = String(i); return update(true); } },
  pickBuilding: (code) => { const i = buildings.findIndex((b) => b.code === code); if (i >= 0) { clsSel.value = String(i); return update(true); } },
  card: () => ({ slow: card.slow, set: card.set, whole: Math.round(card.whole), last: card.last.map(Math.round), best: Math.round(card.best), city: Math.round(cityMs()), gap: Math.round(card.gap), backs: card.backs, shadow: shadowSize, parkMost: tiles ? tiles.parkMost : null, parked: tiles && tiles.parked ? tiles.parked.size : 0, dpr: DPR, pace: pace.ms }),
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

if (params.get('lake') === '1') {
  bring(() => import('./lake.js'), './lake.js').then(({installLake}) => installLake(window.__v2));
}
