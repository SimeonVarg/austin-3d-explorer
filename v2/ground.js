import {pavementSky,setHorizon} from './open-sky.js';
import {creekCut, syncBed} from './creek-grade.js';
// The v2 ground: the City of Austin 2025 aerial (6 inch), streamed by distance and laid flat under the city.
//
//   near the camera  z17-z20 from the City's own tile server (live; 0.13 m a pixel at z20)
//   everywhere else  z13 / z15 / z16 baked into the repo (v2/data/aerial, scripts/v2/street_aerial.py), so the far ground and the
//                    demo never depend on the City's server; if even the baked files fail, the plain ground and the drawn roads stay.
//
// Placement: a Web Mercator tile's corners go through v2/geo.js toLocal(), the same function every other layer uses. Inside one
// tile the Mercator rows are spaced linearly (the error that leaves is under 0.2 m on a z13 tile and under 1 cm on z17+).
//
// Rule 15 (no shimmer, no blur): every tile has full mipmaps and anisotropic filtering, and the level is chosen so a texel is about
// one screen pixel where the tile is nearest (GROUND_LOOK.LOD_FACTOR): sharp near the camera, a coarser level far away.
//
// The photograph is January: long shadows and leaning roofs are in its pixels. The shader lifts the shadows where a baked mask
// (mask.png: R = the photograph's building shadows, G = round tall buildings) agrees, and only on dark pixels.
//
// Hook (main.js): installGround({ THREE, scene, camera, renderer, city, redraw, phone }); it also installs street.js (the furniture).
import { toLocal } from './geo.js';
import { GROUND_LOOK as G } from './street-look.js';
import { installStreet } from './street.js';
import { installTrees } from './trees.js';
import { installStreetNear } from './street_near.js';
import { installGroundNear, GN_DECL, GN_MIX } from './ground-near.js';
import { installSurface, OP_DECL, OP_MIX } from './opus/surface.js';   // ?opus=1 only
import { surveyNear, surveyDecl } from './opus/street-base.js';   // ?opus=1 only
import { hzGround, installHorizon } from './opus/horizon.js';   // ?opus=1 only: the land past the last trees

const params = new URLSearchParams(location.search), LITE = params.get('lite') === '1' && params.get('ownground') !== '0';   // (LITE: the phone's city, on the painted ground)
const DATA = new URL('./data/aerial/', import.meta.url).href;

// lodHeight: the canvas height in pixels the aerial's detail is chosen for (main.js passes the FULL-resolution height, so the
// adaptive resolution's smaller canvas in motion does not swap the ground's tiles back and forth)
export function installGround({ THREE, scene, camera, renderer, city, redraw, phone = false, lodHeight = () => renderer.domElement.height }) {
  addCredits();
  // the street furniture (street.js) comes with the ground, so main.js keeps one hook
  try { installStreet({ THREE, scene, redraw, phone, renderer, camera }); } catch (e) { console.warn('[v2 street]', e.message); }
  try { installTrees({ THREE, scene, redraw, renderer, phone }); } catch (e) { console.warn('[v2 trees]', e.message); }
  try { installStreetNear({ THREE, scene, redraw, phone, renderer, camera }); } catch (e) { console.warn('[v2 near]', e.message); }
  if (!G.ON || params.get('aerial') === '0') return null;

  const LOD = +(params.get('aeriallod') || (phone ? G.LOD_FACTOR_PHONE : G.LOD_FACTOR));
  const MAXZ = Math.min(+(params.get('aerialmaxz') || (phone ? G.MAX_ZOOM_PHONE : G.MAX_ZOOM)), 20);
  const CACHE = phone ? G.CACHE_TILES_PHONE : G.CACHE_TILES;
  const ANISO = Math.min(G.ANISOTROPY, renderer.capabilities.getMaxAnisotropy());
  const LIVE_OFF = params.get('aeriallive') === '0';      // the "City server is down" case, on demand

  const state = {
    index: null, levels: [], roots: [], nodes: new Map(), selected: [], shown: new Set(),
    loading: 0, liveLoading: 0, localLoading: 0, queue: [], ready: [],
    liveOk: 0, liveFail: 0, localOk: 0, localFail: 0, failRun: 0, livePausedUntil: 0,
    lastKey: '', baseReady: false, failed: false, frame: 0,
  };

  // ── shared pieces ────────────────────────────────────────────────────
  // a unit quad on the ground: x east 0..1, z south 0..1; uv = (x, z) because the tiles are uploaded without a flip (row 0 = north)
  const quad = new THREE.BufferGeometry();
  quad.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 0, 1, 1, 0, 1], 3));
  quad.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  quad.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2));
  quad.setIndex([0, 2, 1, 1, 2, 3]);     // counter-clockwise seen from above: the face points up
  const lin = (hex) => new THREE.Color(hex);  // three converts sRGB hex to linear
  const sat = G.SATURATION, gain = G.GAIN;
  const U = {
    gGain: { value: new THREE.Vector3(...G.TINT.map((t) => t * gain)) },
    gSat: { value: sat },
    gSatNear: { value: G.SATURATION_NEAR },
    gMask: { value: null },
    gMaskBox: { value: new THREE.Vector4(0, 0, 0, 0) },
    gLift: { value: G.SHADOW_LIFT },
    gWarm: { value: new THREE.Vector3(...G.SHADOW_WARM) },
    gDark: { value: new THREE.Vector2(...G.SHADOW_DARK_LIN) },
    gPaving: { value: lin(G.LEAN_PAVING) },
    gLean: { value: G.LEAN_STRENGTH },
  };
  // the drawn ground near the camera (ground-near.js): its uniforms join the aerial's, its GLSL goes into the same shader
  let near = null, nearAll = null;
  try { near = nearAll = installGroundNear({ THREE, scene, camera, renderer, redraw, phone }); } catch (e) { console.warn('[v2 ground-near]', e.message); }
  if (near) Object.assign(U, near.uniforms);
  const surf = installSurface({ THREE, scene, camera, renderer, redraw });
  if (surf) Object.assign(U, surf.U);
  const hz = surf ? hzGround(U, THREE) : null; let landLost = false; installHorizon({ THREE, scene, camera, renderer, redraw }).then((h) => { if (!h) { landLost = true; redraw(); } }, (e) => { landLost = true; console.warn('[horizon]', e.message); redraw(); });
  const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); blank.needsUpdate = true;
  U.gMask.value = blank;
  // (24 Dec) A card lets one program read 16 pictures. With the sun still up and the lamps already on (sunset, sunrise) the ground asked for 18: the card refused the program, and the whole ground
  // was missing without a word. Two of the pictures say nothing here: the white stand-in for `map` (one texel), and three's table of reflection. The ground is always quite rough, so it needs only the
  // table's last column: 16 pairs of numbers, read the same way. Only at those hours: the prepared program lists of the others stay right. ?groundfew=1 | 0: always | never (tests)
  const FEW = new URLSearchParams(location.search).get('groundfew'), lampsOn = () => /v2Pools|v2Glow/.test(THREE.ShaderChunk.lights_fragment_end);
  function fewer(sh) {
    const C = THREE.ShaderChunk, own = `const vec2 dfgRough[16] = vec2[16](vec2(0.85986328, 0.03903198), vec2(0.75488281, 0.02697754), vec2(0.68359375, 0.01943970), vec2(0.62841797, 0.01419830), vec2(0.58398438, 0.01041412), vec2(0.54638672, 0.00763321), vec2(0.51416016, 0.00556564), vec2(0.48608398, 0.00402069), vec2(0.46142578, 0.00286293), vec2(0.43945312, 0.00200462), vec2(0.41967773, 0.00136566), vec2(0.40209961, 0.00089931), vec2(0.38598633, 0.00056505), vec2(0.37109375, 0.00033116), vec2(0.35766602, 0.00017202), vec2(0.34521484, 0.00007051));
vec2 dfgAt1(float v) { float y = clamp(v * 16. - .5, 0., 15.); int i = int(min(y, 14.)); return mix(dfgRough[i], dfgRough[i + 1], y - float(i)); }`;
    sh.fragmentShader = sh.fragmentShader.replace('vec3 lo = textureGrad(map, vMapUv, mdx, mdy).rgb;', 'vec3 lo = vec3(1.);')
      .replace('#include <lights_physical_pars_fragment>', () => C.lights_physical_pars_fragment.replace('uniform sampler2D dfgLUT;', () => own).replace(/texture2D\( dfgLUT, vec2\( roughness, dotNV \) \)\.rg/g, 'dfgAt1( dotNV )'))
      .replace('#include <lights_fragment_begin>', () => C.lights_fragment_begin.replace(/texture2D\( dfgLUT, vec2\( material\.roughness, dotNVms \) \)\.rg/g, 'dfgAt1( dotNVms )'));
  }
  function patch(shader, array = false, plain = false) {   // plain: without the drawn ground near the camera (main.js: the card refused the whole one)
    const near = plain ? null : nearAll;
    Object.assign(shader.uniforms, U);
    if (array) shader.uniforms.gAerial = { value: arr.tex };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vGroundXZ;' + (array ? '\nattribute float aLayer;\nvarying float vAerLayer;' : ''))
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (array
        ? 'vGroundXZ = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xz;\nvAerLayer = aLayer;'
        : 'vGroundXZ = (modelMatrix * vec4(transformed, 1.0)).xz;'));
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec2 vGroundXZ;
        uniform vec3 gGain, gWarm, gPaving; uniform float gSat, gSatNear, gLift, gLean; uniform vec2 gDark;
        uniform sampler2D gMask; uniform vec4 gMaskBox;${array ? '\n        uniform sampler2DArray gAerial; varying float vAerLayer;' : ''}${near ? GN_DECL : ''}${surf && array ? OP_DECL + (near ? surveyDecl(OP_DECL + OP_MIX) : '') : ''}${hz && array ? hz.decl : ''}`)
      .replace('#include <map_fragment>', `
        vec3 aer = ${array ? 'texture(gAerial, vec3(vMapUv, floor(vAerLayer + 0.5)), v2LodBias)' : 'texture2D(map, vMapUv, v2LodBias)'}.rgb;   // linear (the tiles are sRGB textures)
        vec2 muv = (vGroundXZ - gMaskBox.xy) * gMaskBox.zw;
        vec2 mk = (muv.x > 0.0 && muv.y > 0.0 && muv.x < 1.0 && muv.y < 1.0) ? texture2D(gMask, muv).rg : vec2(0.0);
        float lum = dot(aer, vec3(0.2126, 0.7152, 0.0722));
        float sh = mk.r * (1.0 - smoothstep(gDark.x, gDark.y, lum));
        aer *= mix(vec3(1.0), gWarm * gLift, sh);
        lum = dot(aer, vec3(0.2126, 0.7152, 0.0722));
        // close up a photograph pixel covers many screen pixels and its JPEG colour fringes show: take most colour out there
        float tpp = length(fwidth(vMapUv * 256.0));                // photograph pixels per screen pixel
        aer = mix(vec3(lum), aer, mix(gSatNear, gSat, smoothstep(0.12, 0.6, tpp))) * gGain;
        aer = mix(aer, gPaving, mk.g * gLean);${surf && array ? OP_MIX : ''}${near ? (surf && array ? surveyNear(GN_MIX, OP_DECL + OP_MIX) : GN_MIX) : ''}${hz && array ? hz.mix : ''}
        diffuseColor.rgb *= aer;`);
    if (hz && array) shader.fragmentShader = hz.light(shader.fragmentShader);
    if (array && FEW !== '0' && (FEW === '1' || (shader.numDirLightShadows > 0 && lampsOn()))) fewer(shader);
  }

  // ── tile maths ───────────────────────────────────────────────────────
  const lonOf = (x, z) => (x / 2 ** z) * 360 - 180;
  const latOf = (y, z) => { const n = Math.PI * (1 - (2 * y) / 2 ** z); return (180 / Math.PI) * Math.atan(Math.sinh(n)); };
  function nodeOf(z, x, y) {
    const key = z + '/' + x + '/' + y;
    let n = state.nodes.get(key);
    if (n) return n;
    const [x0, z0] = toLocal(lonOf(x, z), latOf(y, z));
    const [x1, z1] = toLocal(lonOf(x + 1, z), latOf(y + 1, z));
    n = { key, z, x, y, x0, x1, z0, z1, w: x1 - x0, state: 'none', mesh: null, used: 0, d: 0 };
    state.nodes.set(key, n);
    return n;
  }
  let localSurvey = null;
  const groundKey = (z,x,y) => z + '_' + x + '_' + y;
  const surveyBase = new URL('./north/base/', import.meta.url).href;
  const baked = (z, x, y) => {
    const r = state.index.levels[z];
    return (r && x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1)
      || (localSurvey && localSurvey.has(groundKey(z,x,y)));
  };
  // The live tiles. The City's CDN (Imperva) caches a tile WITHOUT its CORS header, so a tile someone else asked for recently cannot
  // be used by a browser (measured 2026-10-18: "0CNN" cached answers have no Access-Control-Allow-Origin, origin answers do). Two ways
  // round it: on the Vercel site, a same-origin rewrite in vercel.json (/v2/aerial-live/z/y/x, no CORS at all); anywhere else, or if
  // that rewrite answers nothing, the City's URL with a query that is new for every page load, which always reaches the origin.
  const TOKEN = Math.random().toString(36).slice(2, 10);
  // 2026-12: the City switched off that service's tile cache (no tileInfo; every /tile/ answers 404, the rewrite too). The same service
  // still draws any box on request (/export), aligned to the 256 px web mercator grid (checked against a baked z16 tile: mean
  // difference 6 of 255 in place, 18 one pixel off) and with the CORS header on origin answers. So by default a live tile is an
  // export of the tile's own box; ?aerialexport=0 asks for the old tiles (through the rewrite on Vercel, as before).
  const EXPORT = params.get('aerialexport') !== '0';
  const exportBase = () => state.index.liveExport || state.index.live.replace(/\/tile\/\{z\}\/\{y\}\/\{x\}$/, '/export');   // the index loads later
  const MERC = 2 * Math.PI * 6378137;
  const merc = (x, y, z) => [(x / 2 ** z) * MERC - MERC / 2, MERC / 2 - (y / 2 ** z) * MERC];
  function exportUrl(n) {
    const [x0, y1] = merc(n.x, n.y, n.z), [x1, y0] = merc(n.x + 1, n.y + 1, n.z);
    return `${exportBase()}?bbox=${x0},${y0},${x1},${y1}&bboxSR=3857&imageSR=3857&size=256,256&format=jpg&f=image&v2=${TOKEN}${(++asks).toString(36)}`;
  }
  let proxy = !EXPORT && /vercel\.app$/.test(location.hostname) && params.get('aerialproxy') !== '0';
  const liveUrl = (n) => (EXPORT ? exportUrl(n) : proxy ? new URL(`../../aerial-live/${n.z}/${n.y}/${n.x}`, DATA).href
    : state.index.live.replace('{z}', n.z).replace('{y}', n.y).replace('{x}', n.x) + '?v2=' + TOKEN + (++asks).toString(36));   // new for every ask: a second ask of the same URL would get the cached, header-less copy
  let asks = 0;
  const urlOf = (n) => {
    if (!baked(n.z, n.x, n.y)) return liveUrl(n);
    const key = groundKey(n.z,n.x,n.y);
    if (localSurvey?.has(key)) return surveyBase + key + '.jpg';
    return `${DATA}${n.z}/${n.y}/${n.x}.jpg`;
  };
  const nextLevel = (z) => state.levels.find((l) => l > z) ?? null;
  const prevLevel = (z) => [...state.levels].reverse().find((l) => l < z) ?? null;
  function children(n) {
    const c = nextLevel(n.z);
    if (c == null || c > MAXZ) return null;
    const k = 2 ** (c - n.z), out = [];
    for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) out.push(nodeOf(c, n.x * k + i, n.y * k + j));
    return out;
  }
  function parentOf(n) {
    const p = prevLevel(n.z);
    if (p == null) return null;
    const k = 2 ** (n.z - p);
    return nodeOf(p, Math.floor(n.x / k), Math.floor(n.y / k));
  }

  // ── loading ──────────────────────────────────────────────────────────
  // (?opus=1, 23 Dec) One worker fetches a picture, unpacks it and makes its smaller levels: the page only hands the finished lists to the card (opus/ground-worker.js, the same
  // numbers as uploadLayer). ?veilold=1 = on the page, as before
  const AWAY = params.get('opus') === '1' && params.get('veilold') !== '1' && !phone && typeof Worker === 'function' && typeof OffscreenCanvas === 'function';
  let away = null, awayNo = 0; const awayWait = new Map();
  function awayStop(why) { console.warn('[v2 ground] worker', why); away = false; for (const [url, ok, no] of awayWait.values()) decodeHere(url).then(ok, no); awayWait.clear(); }
  function decode(url) {
    if (!AWAY || away === false || !ARRAY) return decodeHere(url);
    if (away === null) {
      try { away = new Worker(new URL('./opus/ground-worker.js', import.meta.url), { type: 'module' }); } catch (e) { away = false; return decodeHere(url); }
      away.onmessage = ({ data: { id, all, error } }) => { const w = awayWait.get(id); if (!w) return; awayWait.delete(id); if (all) w[1](all); else w[2](new Error(error)); };
      away.onerror = (e) => { if (away) awayStop(e.message); };
    }
    const ask = (from) => away ? new Promise((ok, no) => { awayWait.set(++awayNo, [url, ok, no]); away.postMessage({ id: awayNo, url: from }); }) : decodeHere(url);
    if (globalThis.__northpack && url.startsWith(surveyBase)) return fetch(url).then(async (r) => { if (!r.ok) throw new Error('HTTP ' + r.status); const own = URL.createObjectURL(await r.blob()); return ask(own).finally(() => URL.revokeObjectURL(own)); });
    return ask(new URL(url, location.href).href);
  }
  async function decodeHere(url) {
    const r = await fetch(url, { mode: 'cors', credentials: 'omit' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const ct = r.headers.get('content-type') || '';
    if (!/image\//.test(ct)) throw new Error('not an image: ' + ct);
    const blob = await r.blob();
    if (typeof createImageBitmap === 'function') return createImageBitmap(blob);
    const img = new Image(); img.src = URL.createObjectURL(blob); await img.decode(); return img;
  }
  function pump() {
    const now = performance.now();
    state.queue.sort((a, b) => a.d - b.d || a.z - b.z);
    let i = 0;
    while (i < state.queue.length) {
      const n = state.queue[i];
      const live = !baked(n.z, n.x, n.y);
      if (live && (LIVE_OFF || now < state.livePausedUntil)) { n.state = 'fail-soft'; n.failAt = now; state.queue.splice(i, 1); continue; }
      if (live ? state.liveLoading >= G.LIVE_CONCURRENCY : state.localLoading >= G.LOCAL_CONCURRENCY) { i++; continue; }
      state.queue.splice(i, 1);
      n.state = 'loading';
      live ? state.liveLoading++ : state.localLoading++;
      decode(urlOf(n)).then((img) => {
        live ? state.liveOk++ : state.localOk++;
        if (live) state.failRun = 0;
        state.ready.push([n, img]);
      }, () => {
        n.state = live ? 'fail-soft' : 'fail'; n.failAt = performance.now();
        if (live && (n.tries = (n.tries || 0) + 1) < 3) { state.liveFail++; n.state = 'none'; return; }   // ask again soon, with a new URL
        if (live && proxy && state.liveOk === 0 && state.liveFail >= 2) { proxy = false; state.liveFail++; n.state = 'none'; return; }   // no rewrite here
        if (live) { state.liveFail++; if (++state.failRun >= G.LIVE_FAILS_TO_PAUSE) { state.livePausedUntil = performance.now() + G.LIVE_PAUSE_MS; state.failRun = 0; } }
        else state.localFail++;
      }).finally(() => { live ? state.liveLoading-- : state.localLoading--; state.lastKey = ''; redraw(); });
    }
  }
  // ── ONE DRAW FOR EVERY TILE (2026-11-11) ─────────────────────────────
  // Each tile used to be its own texture, its own material and its own draw: 80 to 145 draws a frame, and on the owner's Mac a draw
  // with a change of material costs about 40 us, so the photograph took about 5 ms of a 40 ms frame in the opening flight just in
  // draw calls. Now every tile is a LAYER of one array texture (256 x 256 x CACHE, the same memory as CACHE separate tiles) and the
  // tiles on screen are the instances of one quad: one draw. The layers' mip maps are made here (2 x 2 means of the light, as the
  // GPU made them). A phone keeps the old path until its memory is measured (the array is allocated whole, at the start).
  const gl = renderer.getContext();
  const ARRAY = (!phone || LITE) && params.get('aerialarray') !== '0' && !!THREE.ExternalTexture && gl.getParameter(gl.MAX_ARRAY_TEXTURE_LAYERS) >= CACHE + 16;
  let arr = null;
  // (28 Dec) The survey (opus/surface.js) covers this photograph in the whole mapped city, and past it, from 3.8 km on, the land of opus/horizon.js does (both with a share of exactly 1 in the
  // shader). So in most views nothing of the photograph is seen, and still up to 436 of its pictures were fetched and lay on the card (152 MB). A piece that is covered is drawn as before (its
  // quad carries the survey), but its picture is not fetched: it reads the coarse one, unseen. Only a piece that can be seen gets its own; near the rim of the survey the array grows once.
  // ?aerialall=1: every picture, as before
  const HIDE = !!surf && ARRAY && params.get('aerialall') !== '1', SMALL = 64, LARGE = 256, B = HIDE ? surf.box : null, LAND_M = 3850;
  // 0: what covers it is still on its way (behind the loading screen: only the coarse pictures) | 1: it is there | 2: it did not come: the photograph as before
  const cover = () => surf.cover();
  let covered = 2;
  const unseen = (n) => HIDE && covered !== 2 && (covered === 0 || (n.x0 >= B[0] && n.x1 <= B[2] && n.z0 >= B[1] && n.z1 <= B[3]) || (n.d > LAND_M && !landLost));
  function layersOf(glTex, layers, levels = 9) {
    const T = gl.TEXTURE_2D_ARRAY;
    renderer.state.bindTexture(T, glTex);
    gl.texStorage3D(T, levels, gl.SRGB8_ALPHA8, 256, 256, layers);
    gl.texParameteri(T, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(T, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(T, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(T, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const ext = renderer.extensions.get('EXT_texture_filter_anisotropic');
    if (ext && ANISO > 1) gl.texParameterf(T, ext.TEXTURE_MAX_ANISOTROPY_EXT, ANISO);
    return glTex;
  }
  function grow() {   // more of it is seen than there is place for: a larger array; the card copies what is in the small one (about 60 pictures, 20 MB, once in a visit)
    const from = arr.glTex, was = arr.layers, to = layersOf(gl.createTexture(), LARGE), S = renderer.state, f = gl.createFramebuffer(), bound = renderer.getRenderTarget();
    S.bindFramebuffer(gl.FRAMEBUFFER, f); S.bindTexture(gl.TEXTURE_2D_ARRAY, to);
    for (const n of state.nodes.values()) if (n.state === 'ready') for (let lv = 0, w = 256; w >= 1; lv++, w >>= 1) { gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, from, lv, n.layer); gl.copyTexSubImage3D(gl.TEXTURE_2D_ARRAY, lv, 0, 0, n.layer, 0, 0, w, w); }
    S.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(f); renderer.setRenderTarget(bound); S.unbindTexture(); gl.deleteTexture(from);
    arr.glTex = to; arr.tex.sourceTexture = to; arr.layers = LARGE; for (let i = LARGE - 1; i >= was; i--) arr.free.unshift(i);
  }
  function arrayInit() {
    const layers = HIDE && covered !== 2 ? SMALL : CACHE + 16, glTex = layersOf(gl.createTexture(), layers);
    const cv = document.createElement('canvas'); cv.width = cv.height = 256;
    const LIN = new Float32Array(256), ENC = new Uint8Array(4097);
    for (let i = 0; i < 256; i++) { const c = i / 255; LIN[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
    for (let i = 0; i <= 4096; i++) { const c = i / 4096; ENC[i] = Math.round(255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055)); }
    const dummy = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); dummy.needsUpdate = true;   // (so the material has its uv varying)
    arr = { glTex, layers, tex: new THREE.ExternalTexture(glTex), free: Array.from({ length: layers }, (_, i) => layers - 1 - i), cx: cv.getContext('2d', { willReadFrequently: true }), LIN, ENC };
    const m = new THREE.MeshStandardMaterial({ map: dummy, roughness: 1, metalness: 0, depthWrite: false });
    m.onBeforeCompile = (sh) => patch(sh, true, m.userData.plain);
    m.customProgramCacheKey = () => (near && !m.userData.plain ? 'v2-aerial-arr-gn' : 'v2-aerial-arr') + (surf ? '-op' : '') + (hz ? '-hz' : '');
    creekCut(m); pavementSky(m,true);
    const geo = quad.clone(); arr.layer = new THREE.InstancedBufferAttribute(new Float32Array(G.MAX_TILES + 64), 1); geo.setAttribute('aLayer', arr.layer);
    const mesh = new THREE.InstancedMesh(geo, m, G.MAX_TILES + 64);
    mesh.count = 0; mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.renderOrder = 0.5; mesh.name = 'aerial tiles';
    mesh.matrixAutoUpdate = false; mesh.updateMatrix();
    group.add(mesh); arr.mesh = mesh;
  }
  function uploadLayer(n, img) {
    if (!arr.free.length) evict(true);
    if (!arr.free.length) { n.state = 'none'; if (img.close) img.close(); return; }   // (every layer is on screen: asked for again later)
    const layer = arr.free.pop(), T = gl.TEXTURE_2D_ARRAY, { cx, LIN, ENC } = arr;
    if (img instanceof Uint8Array) {   // (all levels, one after the other, from the worker)
      renderer.state.bindTexture(T, arr.glTex); const px = renderer.state.pixelStorei; px(gl.UNPACK_FLIP_Y_WEBGL, false); px(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); px(gl.UNPACK_ALIGNMENT, 4);
      for (let lv = 0, w = 256, o = 0; w >= 1; lv++, o += w * w * 4, w >>= 1) gl.texSubImage3D(T, lv, 0, 0, layer, w, w, 1, gl.RGBA, gl.UNSIGNED_BYTE, img, o);
      n.layer = layer; n.mesh = null; n.img = null; n.state = 'ready'; return;
    }
    cx.drawImage(img, 0, 0, 256, 256);
    let src = new Uint8Array(cx.getImageData(0, 0, 256, 256).data.buffer), w = 256;
    renderer.state.bindTexture(T, arr.glTex);
    const px = /[?&]opus=1(&|$)/.test(location.search) ? renderer.state.pixelStorei : (a, b) => gl.pixelStorei(a, b); px(gl.UNPACK_FLIP_Y_WEBGL, false); px(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); px(gl.UNPACK_ALIGNMENT, 4);
    for (let lv = 0; ; lv++) {
      gl.texSubImage3D(T, lv, 0, 0, layer, w, w, 1, gl.RGBA, gl.UNSIGNED_BYTE, src);
      if (w === 1) break;
      const h = w >> 1, dst = new Uint8Array(h * h * 4);
      for (let y = 0; y < h; y++) for (let x = 0; x < h; x++) {
        const a = ((y * 2) * w + x * 2) * 4, b = a + 4, c = a + w * 4, d = c + 4, o = (y * h + x) * 4;
        for (let k = 0; k < 3; k++) dst[o + k] = ENC[((LIN[src[a + k]] + LIN[src[b + k]] + LIN[src[c + k]] + LIN[src[d + k]]) * 1024 + 0.5) | 0];
        dst[o + 3] = 255;
      }
      src = dst; w = h;
    }
    if (img.close) img.close();
    n.layer = layer; n.mesh = null; n.img = null; n.state = 'ready';
  }
  function upload(n, img) {
    if (ARRAY) { if (!arr) arrayInit(); return uploadLayer(n, img); }
    const t = new THREE.Texture(img);
    t.colorSpace = THREE.SRGBColorSpace;
    t.flipY = false;
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    t.anisotropy = ANISO;
    t.needsUpdate = true;
    const m = new THREE.MeshStandardMaterial({ map: t, roughness: 1, metalness: 0, depthWrite: false });
    m.onBeforeCompile = (sh) => patch(sh, false);   // (three.js passes the renderer as a second argument: it must not be read as `array`)
    m.customProgramCacheKey = () => (near ? 'v2-aerial-1-gn' : 'v2-aerial-1');
    creekCut(m); pavementSky(m,true);
    const mesh = new THREE.Mesh(quad, m);
    mesh.position.set(n.x0, 0, n.z0);
    mesh.scale.set(n.x1 - n.x0, 1, n.z1 - n.z0);
    mesh.renderOrder = 0.5 + n.z * 0.01;     // above the plain ground (0), finer levels over coarser, under the roads (1)
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false; mesh.updateMatrix();
    mesh.visible = false;
    mesh.name = 'aerial ' + n.key;
    group.add(mesh);
    n.mesh = mesh; n.img = img; n.state = 'ready';
  }
  function evict(one = false) {
    const ready = [...state.nodes.values()].filter((n) => n.state === 'ready' && !state.shown.has(n) && n.z !== state.levels[0]);
    let on = 0; for (const n of state.shown) if (n.state === 'ready') on++;
    const over = one ? Math.min(ready.length, 8) : ready.length + on - (ARRAY && arr ? arr.layers - 16 : CACHE);
    if (over <= 0) return;
    ready.sort((a, b) => a.used - b.used);
    for (const n of ready.slice(0, over)) {
      if (ARRAY) { arr.free.push(n.layer); n.layer = -1; n.state = 'none'; continue; }
      group.remove(n.mesh); n.mesh.material.map.dispose(); n.mesh.material.dispose();
      if (n.img && n.img.close) n.img.close();
      n.mesh = null; n.img = null; n.state = 'none';
    }
  }

  // ── choosing the tiles: split while a texel is bigger than LOD screen pixels at the tile's nearest point ──
  const frustum = new THREE.Frustum(), pm = new THREE.Matrix4(), box = new THREE.Box3();
  function select() {
    pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(pm, THREE.WebGLCoordinateSystem, camera.reversedDepth);
    const H = lodHeight() || 1;
    const pixAngle = (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)) / H;
    const c = camera.position;
    let lod = LOD, out;
    for (let tries = 0; tries < 4; tries++) {
      out = [];
      const stack = [...state.roots];
      while (stack.length) {
        const n = stack.pop();
        box.min.set(n.x0, -1, n.z0); box.max.set(n.x1, 2, n.z1);
        if (!frustum.intersectsBox(box)) continue;
        const dx = Math.max(n.x0 - c.x, 0, c.x - n.x1), dz = Math.max(n.z0 - c.z, 0, c.z - n.z1);
        n.d = Math.hypot(dx, c.y, dz);
        const texel = n.w / 256;
        // A distant district already has a 2025 aerial at 1 m per pixel.
        // Keep its cached image in flight, then request sharper live tiles
        // close to the camera. The core has locally cut sub-metre imagery.
        const farLocal = localSurvey && n.z >= 17 && n.d > 275
          && localSurvey.has(groundKey(n.z, n.x, n.y))
          && !localSurvey.has(groundKey(n.z+1, n.x*2, n.y*2));
        const kids = !farLocal && texel > lod * n.d * pixAngle ? children(n) : null;
        if (kids) stack.push(...kids); else out.push(n);
      }
      if (out.length <= G.MAX_TILES) break;
      lod *= 1.5;
    }
    state.selected = out;
  }
  function show() {
    const want = new Set(), keep = new Set();
    const now = performance.now();
    for (const n of state.selected) {
      if (n.unseen = unseen(n)) { want.add(n); continue; }   // (covered: its quad, without its picture)
      if (n.state === 'fail-soft' && !LIVE_OFF && now - n.failAt > G.LIVE_PAUSE_MS) n.state = 'none';   // the City's server gets another try
      if (n.state === 'none') { n.state = 'queued'; state.queue.push(n); }
      // draw it if it is in; otherwise its nearest ancestor that is (finer levels draw over coarser ones)
      let a = n;
      while (a && a.state !== 'ready') {
        // a baked ancestor (z16, z15) is asked for too: it covers the wait for the live tiles, and it is the picture when the City's
        // server is down (without this the floor was the z13 root, 16 m a pixel: measured with ?aeriallive=0, 2026-10-18)
        if (a !== n && baked(a.z, a.x, a.y) && (a.state === 'none' || a.state === 'queued')) {
          if (a.state === 'none') { a.state = 'queued'; state.queue.push(a); }
          a.d = Math.min(a.d || Infinity, n.d); keep.add(a);
        }
        a = parentOf(a);
      }
      if (a) want.add(a);
    }
    const t = performance.now();
    if (ARRAY) {
      if (arr) {             // the tiles on screen = the instances of the one quad, coarse levels first (a finer tile draws over its parent)
        const floor = state.roots.find((n) => n.state === 'ready'), list = [...want].sort((a, b) => a.z - b.z), im = arr.mesh, e = im.instanceMatrix.array, la = arr.layer.array, max = la.length;
        let i = 0;
        for (const n of list) {
          n.used = t; if (i >= max || (n.state !== 'ready' && !floor)) continue;
          const o = i * 16; e.fill(0, o, o + 16); e[o] = n.x1 - n.x0; e[o + 5] = 1; e[o + 10] = n.z1 - n.z0; e[o + 12] = n.x0; e[o + 14] = n.z0; e[o + 15] = 1;
          la[i++] = n.state === 'ready' ? n.layer : floor.layer;
        }
        im.count = i;
        im.instanceMatrix.clearUpdateRanges(); im.instanceMatrix.addUpdateRange(0, i * 16); im.instanceMatrix.needsUpdate = true;
        arr.layer.clearUpdateRanges(); arr.layer.addUpdateRange(0, i); arr.layer.needsUpdate = true;
      }
    } else {
      for (const n of state.shown) if (!want.has(n) && n.mesh) n.mesh.visible = false;
      for (const n of want) { n.mesh.visible = true; n.used = t; }
    }
    state.shown = want;
    // queued tiles no longer wanted are dropped from the queue (they are asked for again when they are)
    const sel = new Set(state.selected.filter((n) => !n.unseen));
    const root0 = state.levels[0];
    state.queue = state.queue.filter((n) => { if (sel.has(n) || keep.has(n) || n.z === root0) return true; n.state = 'none'; return false; });
  }

  // ── per frame: scene.onBeforeRender runs at the start of every render of the city, after the camera's matrices are updated and
  //    before three.js builds its draw list, so main.js needs no per-frame hook and what update() shows is drawn in the same frame ──
  const group = new THREE.Group(); group.name = 'aerial ground';
  scene.add(group);
  const prevHook = scene.onBeforeRender;
  scene.onBeforeRender = function (r, s, cam, target) { prevHook.call(this, r, s, cam, target); if (cam === camera && !target) update(); };

  function update() {
    if (!state.index) return;
    state.frame++;
    let up = 0;
    if (HIDE) { covered = cover(); if (covered === 2 && !masked) { masked = true; loadMask(); } if (arr && arr.layers < LARGE && covered !== 0 && state.selected.reduce((k, n) => k + (n.unseen ? 0 : 1), 0) + state.roots.length + 8 > arr.layers) grow(); }
    while (state.ready.length && up < G.UPLOADS_PER_FRAME) { const [n, img] = state.ready.shift(); if (n.state === 'loading') { upload(n, img); up++; } else if (img.close) img.close(); }
    const e = camera.matrixWorld.elements, key = e.map((v) => v.toFixed(2)).join(',') + '|' + lodHeight() + '|' + covered;
    if (up || key !== state.lastKey) { state.lastKey = key; select(); show(); }
    pump();
    if (!state.baseReady && state.roots.length && state.roots.every((n) => n.state === 'ready' || n.state === 'fail')) {
      state.baseReady = state.roots.some((n) => n.state === 'ready');
      if (state.baseReady && G.HIDE_RIBBONS) hideRibbons = true;
    }
    if (hideRibbons) for (const m of [...city.roads, ...city.sidewalks]) m.visible = false;
    if (up) evict();
    if (state.ready.length) redraw();      // more uploads wait: draw again next frame
  }
  let hideRibbons = false, masked = !HIDE;   // (the mask only darkens the photograph: under the survey it is never read)

  // ── start: the index of baked levels, the mask, the root tiles ───────
  (async () => {
    try {
      const r = await fetch(DATA + 'index.json');
      if (!r.ok) throw new Error('HTTP ' + r.status);
      state.index = await r.json();
      if (params.get('north') === '1') {
        try {
          const extra = await fetch(surveyBase + 'tiles.json');
          if (extra.ok) localSurvey = new Set(await extra.json());
        } catch (e) { console.warn('[v2 ground] district aerial unavailable', e.message); }
      }
    } catch (e) {
      state.failed = true;
      console.warn('[v2 ground] no aerial index, the plain ground stays:', e.message);
      return;
    }
    const baked = Object.keys(state.index.levels).map(Number);
    state.levels = [...new Set([...baked, 17, 18, 19, 20])].filter((z) => z <= MAXZ).sort((a, b) => a - b);
    const r0 = state.index.levels[state.levels[0]];
    for (let y = r0.y0; y <= r0.y1; y++) for (let x = r0.x0; x <= r0.x1; x++) state.roots.push(nodeOf(state.levels[0], x, y));
    // the roots load first and are never evicted: they are the floor under everything
    for (const n of state.roots) { n.state = 'queued'; n.d = 0; state.queue.push(n); }
    if (!HIDE) loadMask();
    redraw();
  })();
  async function loadMask() {
    try {
      const m = state.index.mask;           // { file, x0, z0, x1, z1 } in v2 metres (scripts/v2/street_mask.py)
      if (!m) return;
      const tex = await new THREE.TextureLoader().loadAsync(DATA + m.file);
      tex.colorSpace = THREE.NoColorSpace; tex.flipY = false;
      tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = true;
      U.gMask.value = tex;
      U.gMaskBox.value.set(m.x0, m.z0, 1 / (m.x1 - m.x0), 1 / (m.z1 - m.z0));
      redraw();
    } catch (e) { console.info('[v2 ground] no shadow mask:', e.message); }
  }

  const api = {
    step() { camera.updateMatrixWorld(); update(); },   // (main.js, behind the loading screen: goes on without a drawn picture)
    stats: () => ({
      index: !!state.index, failed: state.failed, baseReady: state.baseReady, levels: state.levels,
      selected: state.selected.length, shown: state.shown.size, queued: state.queue.length,
      loading: state.liveLoading + state.localLoading, waitingUpload: state.ready.length,
      missing: (HIDE && covered === 0 ? 1 : 0) + state.selected.filter((n) => !n.unseen && n.state !== 'ready' && n.state !== 'fail' && n.state !== 'fail-soft').length,
      byZoom: state.selected.reduce((o, n) => ((o[n.z] = (o[n.z] || 0) + 1), o), {}),
      liveOk: state.liveOk, liveFail: state.liveFail, localOk: state.localOk, localFail: state.localFail,
      livePaused: performance.now() < state.livePausedUntil, lod: LOD, maxZoom: MAXZ, anisotropy: ANISO,
      unseen: state.selected.filter((n) => n.unseen).length, covered, layers: arr ? arr.layers : 0,
      gpuTiles: [...state.nodes.values()].filter((n) => n.state === 'ready').length,
    }),
    uniforms: U,
    // what is drawn, nearest first: [key, state, distance m] (for the verify scripts)
    shownList: () => [...state.shown].sort((a, b) => a.d - b.d).map((n) => [n.key, n.state, +n.d.toFixed(1)]),
    selectedList: () => [...state.selected].sort((a, b) => a.d - b.d).map((n) => [n.key, n.state, +n.d.toFixed(1)]),
  };
  window.__v2ground = api;
  return api;
}

// ── credits: a corner link on the map (OSM's guideline: "in a corner of the map"), the long text on credits.html ──
// index.html carries the credits line (#credits); this only adds one if a page has none.
function addCredits() {
  if (document.getElementById('v2-credits') || document.getElementById('credits')) return;
  const css = document.createElement('style');
  css.textContent = `
    #v2-credits { position: fixed; right: 0; bottom: 0; z-index: 5; font: 11px/1.3 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
      color: #2a323c; background: rgba(255,255,255,0.72); padding: 2px 6px; border-top-left-radius: 6px; }
    #v2-credits a { color: inherit; text-decoration: none; }
    #v2-credits a:hover { text-decoration: underline; }
    @media (max-width: 600px) { #v2-credits { right: auto; left: 0; bottom: auto; top: env(safe-area-inset-top); border-radius: 0 0 6px 0; } }
    @media (prefers-color-scheme: dark) { #v2-credits { color: #e6ebf0; background: rgba(22,28,36,0.7); } }`;
  document.head.appendChild(css);
  const el = document.createElement('div');
  el.id = 'v2-credits';
  el.innerHTML = '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> · '
    + '<a href="./credits.html">City of Austin</a> · <a href="./credits.html">Credits</a>';
  document.body.appendChild(el);
}
