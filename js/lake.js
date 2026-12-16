/**
 * lake.js — Lady Bird Lake (and every basemap water body) carries the sky.
 *
 * The basemap paints water one flat colour. Real water seen from the air is a
 * mirror whose strength depends on the angle: almost none straight down (you
 * see the water's own colour), most of the sky at a grazing angle (the far
 * lake goes light, the colour of the horizon). From the downtown-over-the-lake
 * camera that gradient is the difference between "a blue shape" and "a lake".
 *
 * HOW. One three.js mesh of the basemap's own water polygons
 * (querySourceFeatures on the `water` source layer, so the shoreline is the
 * fill's shoreline to the vertex), drawn as a custom layer placed DIRECTLY
 * AFTER the basemap water fill. Not inside js/slopes.js's scene: that layer
 * draws after the roads, and a mesh there would paint over every bridge deck.
 * Here the roads and bridges still draw on top of the water, exactly as they
 * did over the flat fill. No depth test, no depth write: it is a fill that
 * happens to know where the camera is.
 *
 * Colour = mix(deep water, what the mirror sees, Fresnel). The water colour is
 * read from the fill itself each frame (js/timeofday.js owns it, every hour)
 * and darkened (LAKE.deep), since the flat fill stood for water AND sky. The
 * mirror sees the sky the visitor sees (map.getSky) blended with the sky the
 * window glass reflects (js/city-lighting.js reflectedSky), and in front of it
 * the buildings: every building near the water (austin-buildings, austin-outer)
 * drawn upside down (z -> -z), flat-lit, into a half-size picture of its own
 * just before the lake, which the lake reads at its own pixel. That is a true
 * planar reflection, so the towers stand in the lake where they really would.
 * Nothing finer than a polygon: no ripple texture, so nothing here can shimmer
 * in motion (CLAUDE.md rule 15); the half-size picture is the water's blur.
 *
 * Reuses js/slopes.js's renderer, origin and uniforms; with ?slopes=0 or
 * before slopes has drawn once, the plain fill shows as before.
 *
 * ?lake=0 leaves it out. window.LAKE holds every taste value.
 */
(function () {
  'use strict';
  const q = new URLSearchParams(location.search);
  const LAKE = window.LAKE = {
    on: q.get('lake') !== '0',
    layerId: 'lake-mirror',
    source: 'openmaptiles', sourceLayer: 'water',
    strength: 1.0,      // 0 = the flat fill, 1 = full Fresnel mirror
    f0: 0.02,           // reflectance looking straight down (water's own)
    deep: 0.72,         // the water's own colour under the mirror, as a share of the basemap fill (the fill is a mean of both)
    glint: 0.9,         // sun path brightness
    glintPower: 60,     // sun path width (higher = tighter)
    skyMix: 0.75,       // reflected sky: 1 = the sky the visitor sees (map.setSky), 0 = the window glass's sky model
    mirror: 1.0,        // the buildings seen in the water: 0 = none, 1 = as strong as the sky they stand in
    mirrorScale: 0.5,   // the mirror picture's size as a share of the canvas (water blurs a reflection anyway)
    mirrorReach: 450,
    mirrorCell: 50,     // grid size for that test (metres)   // metres beyond the water's bounding box whose buildings can appear in it
    mirrorShade: [0.62, 0.38],
    // where the reflected buildings come from: the campus/city footprints and the downtown + outer city (heights in metres)
    mirrorSources: [{ source: 'austin-buildings', h: 'final_height' }, { source: 'austin-outer', layer: 'outer', h: 'h', b: 'b' }],  // wall light in the mirror: shade + sun * this (walls facing the sun brighter)
    rebuildMs: 700,     // wait after tiles settle before re-reading the polygons
    // Night: the towers' lit windows in the water, stretched into the long vertical streaks ripples make of a light.
    windowCell: [3.0, 3.6],                 // one window bay: metres along the wall, metres per storey
    windowOpen: [0.55, 0.5],                // share of the bay that is glass (across, up)
    windowLitShare: 0.38,                   // share of windows lit after dark
    windowRun: 4,                           // storeys stacked in one bay column that are lit or dark together (keeps a lit patch bigger than a pixel)
    windowWarm: [1.0, 0.74, 0.42],          // a lit room (most windows)
    windowCool: [0.78, 0.86, 1.0],          // an office lit by tubes (the rest)
    windowCoolShare: 0.3,
    windowGlow: 2.5,                        // lit window brightness in the mirror
    nightReflect: 0.8,                      // least share of the mirror the water shows at night (lights outshine the dark water at any angle)
    streak: 0.035,                          // half length of a light's streak, as a share of the canvas height, at full night (0 = a still mirror)
    streakTaps: 8,                          // samples each side along the streak
  };

  let map = null, scene = null, camera = null, mesh = null, mat = null, key = '', timer = 0, frames = 0;
  let M4 = null, L4 = null, eye4 = null, lakeBox = null, lakeGrid = null;
  const waterRGB = [0.37, 0.44, 0.52];
  let lastFill = '';

  function waterColour() {
    // The basemap water fill is js/timeofday.js's colour for the hour; read it back so the two never disagree.
    const id = (waterFillIds()[0]);
    if (!id) return waterRGB;
    const v = map.getPaintProperty(id, 'fill-color');
    const s = typeof v === 'string' ? v : '';
    if (s && s !== lastFill) {
      lastFill = s;
      parseColour(s, waterRGB);
    }
    return waterRGB;
  }

  /** '#rgb', '#rrggbb' or 'rgb(a)(r,g,b…)' into out[0..2] in 0..1; anything else leaves out as it was. */
  function parseColour(s, out) {
    s = String(s).trim();
    let m = /^#([0-9a-f]{6})$/i.exec(s);
    if (m) { const n = parseInt(m[1], 16); out[0] = (n >> 16 & 255) / 255; out[1] = (n >> 8 & 255) / 255; out[2] = (n & 255) / 255; return out; }
    m = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(s);
    if (m) { for (let i = 0; i < 3; i++) out[i] = parseInt(m[i + 1] + m[i + 1], 16) / 255; return out; }
    m = /^rgba?\(([^)]+)\)$/i.exec(s);
    if (m) { const v = m[1].split(',').map(parseFloat); for (let i = 0; i < 3; i++) out[i] = v[i] / 255; }
    return out;
  }

  // The sky the visitor sees above the skyline (map.setSky, written by js/timeofday.js each hour).
  const skyTop = [0.4, 0.58, 0.78], skyLow = [0.77, 0.85, 0.9];
  let lastSky = '';
  function visibleSky() {
    const k = map.getSky && map.getSky();
    if (!k) return;
    const sig = k['sky-color'] + k['horizon-color'];
    if (sig === lastSky) return;
    lastSky = sig;
    parseColour(k['sky-color'], skyTop); parseColour(k['horizon-color'], skyLow);
  }

  function waterFillIds() {
    return map.getStyle().layers.filter(l => l.type === 'fill' && l['source-layer'] === LAKE.sourceLayer && l.source === LAKE.source).map(l => l.id);
  }

  function beforeId() {
    const layers = map.getStyle().layers, ids = waterFillIds();
    const last = layers.findIndex(l => l.id === ids[ids.length - 1]);
    const next = layers[last + 1];
    return next && next.id !== LAKE.layerId ? next.id : undefined;
  }

  const vert = `
    varying vec3 v_pos;
    void main(){ v_pos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
  const frag = `
    uniform vec3 u_eye, u_water, u_skyZenith, u_skyHorizon, u_sunsetColour, u_groundColour, u_sunDirection, u_sunColour;
    uniform vec4 u_reflectionSky, u_lake;
    uniform float u_deep;
    uniform vec2 u_sunPresence;
    uniform vec3 u_skyTop, u_skyLow;
    uniform float u_skyMix, u_mirrorAmt;
    uniform sampler2D u_mirror;
    uniform vec2 u_canvas;
    uniform vec3 u_night;   // x: night amount, y: least reflectance at night, z: streak half length (share of height)
    varying vec3 v_pos;
    #define TAPS __TAPS__
    vec4 mirrorAt(vec2 uv) {
      if (u_night.z <= 0.0) return texture2D(u_mirror, uv);
      // A light on rippled water is a vertical streak. The walls are averaged along screen-vertical (the water's
      // smear); a light keeps its brightness along the streak, fading to its ends (the brightest tap, tapered).
      vec4 s = vec4(0.0); vec3 hi = vec3(0.0); float w = 0.0;
      for (int i = -TAPS; i <= TAPS; i++) {
        float t = float(i) / float(TAPS);
        float k = 1.0 - abs(t);
        vec4 c = texture2D(u_mirror, uv + vec2(0.0, t * u_night.z));
        s += c * k; w += k;
        hi = max(hi, c.rgb * k);
      }
      s /= w;
      return vec4(max(s.rgb, hi), s.a);
    }
    vec3 reflectedSky(vec3 r) {   // js/city-lighting.js reflectedSky, the glass's sky
      float height=smoothstep(0.0,u_reflectionSky.x,max(r.z,0.0));
      vec3 sky=mix(u_skyHorizon,u_skyZenith,height);
      vec2 sunH=normalize(u_sunDirection.xy+vec2(.00001));
      vec2 rayH=normalize(r.xy+vec2(.00001));
      float azimuth=pow(max(dot(rayH,sunH),0.0),u_reflectionSky.y);
      float warmth=azimuth*(1.0-height)*u_sunPresence.y*u_reflectionSky.z;
      sky=mix(sky,u_sunsetColour,clamp(warmth,0.0,1.0));
      return mix(u_groundColour,sky,smoothstep(-u_reflectionSky.w,u_reflectionSky.w,r.z));
    }
    void main(){
      vec3 v = normalize(v_pos - u_eye);
      vec3 r = vec3(v.xy, -v.z);
      float c = clamp(r.z, 0.0, 1.0);
      float f = u_lake.y + (1.0 - u_lake.y) * pow(1.0 - c, 5.0);
      float day = u_sunPresence.x;
      float h = smoothstep(0.0, u_reflectionSky.x, r.z);
      vec3 seen = mix(u_skyLow, u_skyTop, h);              // the sky above the skyline, mirrored
      vec3 sky = mix(reflectedSky(r), seen, u_skyMix);
      sky = mix(seen, sky, day);                           // after sunset only the visible sky (the glass model stays day-blue)
      vec4 m = mirrorAt(gl_FragCoord.xy / u_canvas);   // the buildings, upside down (drawn just before)
      sky = mix(sky, m.rgb, m.a * u_mirrorAmt);
      f = max(f, u_night.y * u_night.x);                   // after dark the lights outshine the water's own colour at any angle
      vec3 col = mix(u_water * u_deep, sky, clamp(f * u_lake.x, 0.0, 1.0));
      float glint = pow(max(dot(r, normalize(u_sunDirection)), 0.0), u_lake.w) * u_lake.z * day;
      col += u_sunColour * glint * f;
      gl_FragColor = vec4(col, 1.0);
    }`;

  // The mirror: every building near the water drawn upside down (z -> -z), lit simply, into its own picture.
  const mirrorVert = `
    attribute vec3 cd, cg, cn;
    attribute float lit, wu;
    uniform float u_p;
    varying vec3 v_col;
    varying float v_lit;
    varying vec2 v_w;
    void main(){
      v_col = u_p <= 0.5 ? mix(cd, cg, u_p * 2.0) : mix(cg, cn, (u_p - 0.5) * 2.0);
      v_lit = lit;
      v_w = vec2(wu, -position.z);   // metres along the wall, metres above the ground
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`;
  // A lit window = one bay of a storey, on by a hash of its bay and storey. Where a bay is under a pixel of the
  // mirror picture the pattern gives way to its own mean (the wall glows evenly), so nothing far can flicker in motion.
  const mirrorFrag = `
    uniform vec2 u_sunPresence;
    uniform vec2 u_shade;
    uniform float u_night;
    uniform vec4 u_win;      // bay width, storey height, share lit, share cool
    uniform vec2 u_open;
    uniform vec3 u_warm, u_cool;
    uniform float u_glow, u_run;
    varying vec3 v_col;
    varying float v_lit;
    varying vec2 v_w;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    void main(){
      vec3 col = v_col * (u_shade.x + u_shade.y * v_lit * u_sunPresence.x);
      if (u_night > 0.0) {
        // Lit by RUNS of storeys in one bay column: a storey is about a pixel of this picture from the camera over the
        // lake, but a run of them is several, and the water draws each run out into a streak anyway.
        vec2 cell = v_w / u_win.xy, fc = fract(cell) - 0.5;
        vec2 id = vec2(floor(cell.x), floor(cell.y / u_run));
        float h = hash(id);
        float on = step(h, u_win.z) * step(0.6, cell.y);              // no lit room in the first half storey
        vec2 px = max(fwidth(cell), vec2(1e-4));
        vec2 open = clamp((0.5 * u_open - abs(fc)) / px + 0.5, 0.0, 1.0);
        open.y = mix(open.y, u_open.y, smoothstep(0.35, 0.9, px.y));  // storeys under a pixel: their mean, not a flicker
        float pat = on * open.x * open.y;
        float mean = u_win.z * u_open.x * u_open.y;
        float g = mix(pat, mean, smoothstep(0.35, 0.9, px.x));
        vec3 tone = mix(u_warm, u_cool, step(1.0 - u_win.w, fract(h * 7.13)));
        col += tone * g * u_glow * u_night;
      }
      gl_FragColor = vec4(col, 1.0);
    }`;

  let mirrorScene = null, mirrorMesh = null, mirrorMat = null, rt = null, mirrorKey = '';
  const COLOUR_KEYS = [['wd', 'wg', 'wn'], ['rd', 'rg', 'rn']];

  /** Cells (LAKE.mirrorCell metres) within mirrorReach of any water vertex: a building outside them cannot show in the water. */
  function shoreGrid(pos) {
    const c = LAKE.mirrorCell, r = Math.ceil(LAKE.mirrorReach / c), cells = new Set(), near = new Set();
    for (let i = 0; i < pos.length; i += 3) cells.add(Math.floor(pos[i] / c) + ',' + Math.floor(pos[i + 1] / c));
    for (const k of cells) {
      const [x, y] = k.split(',').map(Number);
      for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++) if (dx * dx + dy * dy <= r * r) near.add((x + dx) + ',' + (y + dy));
    }
    return near;
  }

  function buildMirror(T, S, box) {
    const feats = [];
    for (const m of LAKE.mirrorSources) {
      try { for (const f of map.querySourceFeatures(m.source, m.layer ? { sourceLayer: m.layer } : {})) feats.push([f, m]); } catch (e) {}
    }
    const R = LAKE.mirrorReach, x0 = box[0] - R, y0 = box[1] - R, x1 = box[2] + R, y1 = box[3] + R;
    const seen = new Set(), pos = [], cd = [], cg = [], cn = [], lit = [], wu = [];
    const sun = window.skyBodies ? window.skyBodies(0.5).sun : { az: 256 };   // walls lit by the evening sun read right at every hour
    const sx = Math.sin(sun.az * Math.PI / 180), sy = Math.cos(sun.az * Math.PI / 180);
    const rgb = v => { const o = [0.6, 0.6, 0.6]; if (v) parseColour(v, o); return o; };
    for (const [f, m] of feats) {
      const pr = f.properties || {}, h = +pr[m.h] || 0, b = m.b ? +pr[m.b] || 0 : 0;
      if (h <= b) continue;
      const g = f.geometry, polys = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
      if (!polys.length) continue;
      const id = m.source + (f.id != null ? f.id : JSON.stringify(polys[0][0] && polys[0][0][0]) + h);
      const keys = COLOUR_KEYS.find(k => pr[k[0]]) || null;
      const c = keys ? keys.map(k => rgb(pr[k])) : [rgb(), rgb(), [0.1, 0.1, 0.12]];
      for (const p of polys) {
        if (!p[0] || !p[0][0]) continue;
        const a0 = S.toLocal(p[0][0][0], p[0][0][1], 0);
        if (a0.x < x0 || a0.x > x1 || a0.y < y0 || a0.y > y1) continue;
        if (lakeGrid && !lakeGrid.has(Math.floor(a0.x / LAKE.mirrorCell) + ',' + Math.floor(a0.y / LAKE.mirrorCell))) continue;
        const sig = id + ':' + p[0].length + ':' + a0.x.toFixed(1);
        if (seen.has(sig)) continue; seen.add(sig);
        let along = Math.abs(a0.x * 7.31 + a0.y * 3.17) % 997;   // each building starts its bays somewhere of its own
        for (const r of p) {
          let prev = null;
          for (const ll of r) {
            const q = S.toLocal(ll[0], ll[1], 0);
            if (prev) {
              const ex = q.x - prev.x, ey = q.y - prev.y, L = Math.hypot(ex, ey) || 1;
              const l = Math.max(0, (ey * sx - ex * sy) / L);   // outward normal (ey, -ex) for a clockwise ring; either way a wall faces one side
              pos.push(prev.x, prev.y, -b, q.x, q.y, -b, q.x, q.y, -h, prev.x, prev.y, -b, q.x, q.y, -h, prev.x, prev.y, -h);
              for (let i = 0; i < 6; i++) { cd.push(...c[0]); cg.push(...c[1]); cn.push(...c[2]); lit.push(l); }
              wu.push(along, along + L, along + L, along, along + L, along);
              along += L;
            }
            prev = q;
          }
        }
      }
    }
    const k = pos.length + ':' + seen.size;
    if (k === mirrorKey) return;
    mirrorKey = k;
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    geo.setAttribute('cd', new T.Float32BufferAttribute(cd, 3));
    geo.setAttribute('cg', new T.Float32BufferAttribute(cg, 3));
    geo.setAttribute('cn', new T.Float32BufferAttribute(cn, 3));
    geo.setAttribute('lit', new T.Float32BufferAttribute(lit, 1));
    geo.setAttribute('wu', new T.Float32BufferAttribute(wu, 1));
    if (mirrorMesh) { mirrorMesh.geometry.dispose(); mirrorMesh.geometry = geo; }
    else { mirrorMesh = new T.Mesh(geo, mirrorMat); mirrorMesh.frustumCulled = false; mirrorScene.add(mirrorMesh); }
  }

  function build() {
    const T = window.THREE, S = window.slopes;
    if (!T || !S || !S.origin) return;
    let feats;
    try { feats = map.querySourceFeatures(LAKE.source, { sourceLayer: LAKE.sourceLayer }); } catch (e) { return; }
    const polys = [];
    for (const f of feats) {
      const g = f.geometry;
      if (g.type === 'Polygon') polys.push(g.coordinates);
      else if (g.type === 'MultiPolygon') for (const p of g.coordinates) polys.push(p);
    }
    const k = polys.length + ':' + polys.reduce((n, p) => n + p[0].length, 0);
    if (k === key) { if (lakeBox) buildMirror(T, S, lakeBox); map.triggerRepaint(); return; }
    key = k;
    const pos = [];
    const ring = r => {
      const out = [];
      for (let i = 0; i < r.length; i++) {
        if (i === r.length - 1 && r[i][0] === r[0][0] && r[i][1] === r[0][1]) break;
        const p = S.toLocal(r[i][0], r[i][1], 0);
        out.push(new T.Vector2(p.x, p.y));
      }
      return out;
    };
    const box = [Infinity, Infinity, -Infinity, -Infinity];
    for (const p of polys) {
      const outer = ring(p[0]); if (outer.length < 3) continue;
      for (const v of outer) { box[0] = Math.min(box[0], v.x); box[1] = Math.min(box[1], v.y); box[2] = Math.max(box[2], v.x); box[3] = Math.max(box[3], v.y); }
      const holes = p.slice(1).map(ring).filter(h => h.length >= 3);
      const tris = T.ShapeUtils.triangulateShape(outer, holes);
      const all = outer.concat(...holes);
      for (const t of tris) for (const i of t) pos.push(all[i].x, all[i].y, 0);
    }
    lakeBox = box;
    lakeGrid = shoreGrid(pos);
    buildMirror(T, S, box);
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    if (mesh) { mesh.geometry.dispose(); mesh.geometry = geo; }
    else {
      mesh = new T.Mesh(geo, mat); mesh.frustumCulled = false; scene.add(mesh);
    }
    map.triggerRepaint();
  }

  function schedule() { clearTimeout(timer); timer = setTimeout(build, LAKE.rebuildMs); }

  const layer = {
    id: LAKE.layerId, type: 'custom', renderingMode: '3d',
    onAdd() {},
    render(gl, args) {
      const S = window.slopes, R = S && S.renderer, U = S && S.uniforms && S.uniforms();
      if (!LAKE.on || !mesh || !R || !U || !U.u_eye || gl.isContextLost()) return;
      const Mm = args.defaultProjectionData && args.defaultProjectionData.mainMatrix;
      if (!Mm) return;
      const T = window.THREE, o = S.origin, s = S.scale;
      M4.fromArray(Mm);
      L4.makeTranslation(o.x, o.y, o.z).scale(new T.Vector3(s, -s, s));   // js/slopes.js contract point 3
      camera.projectionMatrix.copy(M4.multiply(L4));
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      eye4.set(0, 0, 1, 0).applyMatrix4(camera.projectionMatrixInverse);
      const u = mat.uniforms;
      u.u_eye.value.set(eye4.x / eye4.w, eye4.y / eye4.w, eye4.z / eye4.w);
      for (const n of ['u_skyZenith', 'u_skyHorizon', 'u_sunsetColour', 'u_groundColour', 'u_sunDirection', 'u_sunColour', 'u_reflectionSky', 'u_sunPresence']) u[n].value.copy(U[n].value);
      u.u_water.value.fromArray(waterColour());
      u.u_lake.value.set(LAKE.strength, LAKE.f0, LAKE.glint, LAKE.glintPower);
      visibleSky();
      u.u_skyTop.value.fromArray(skyTop); u.u_skyLow.value.fromArray(skyLow);
      u.u_skyMix.value = LAKE.skyMix; u.u_deep.value = LAKE.deep;
      const W = gl.drawingBufferWidth, Hh = gl.drawingBufferHeight;
      u.u_canvas.value.set(W, Hh);
      u.u_mirrorAmt.value = mirrorMesh && LAKE.mirror > 0 ? LAKE.mirror : 0;
      const night = U.u_cityNight ? Math.min(1, Math.max(0, U.u_cityNight.value.x)) : 0;   // js/city-lighting.js: the lamps' share, 0 by day
      u.u_night.value.set(night, LAKE.nightReflect, LAKE.streak * night * (u.u_mirrorAmt.value > 0 ? 1 : 0));
      R.resetState();
      if (u.u_mirrorAmt.value > 0) {
        const mw = Math.max(1, Math.round(W * LAKE.mirrorScale)), mh = Math.max(1, Math.round(Hh * LAKE.mirrorScale));
        if (!rt) rt = new T.WebGLRenderTarget(mw, mh, { depthBuffer: true });
        else if (rt.width !== mw || rt.height !== mh) rt.setSize(mw, mh);
        const mu = mirrorMat.uniforms;
        mu.u_p.value = U.u_p.value; mu.u_sunPresence.value.copy(U.u_sunPresence.value); mu.u_shade.value.set(LAKE.mirrorShade[0], LAKE.mirrorShade[1]);
        mu.u_night.value = night;
        mu.u_win.value.set(LAKE.windowCell[0], LAKE.windowCell[1], LAKE.windowLitShare, LAKE.windowCoolShare);
        mu.u_open.value.fromArray(LAKE.windowOpen); mu.u_warm.value.fromArray(LAKE.windowWarm); mu.u_cool.value.fromArray(LAKE.windowCool);
        mu.u_glow.value = LAKE.windowGlow; mu.u_run.value = Math.max(1, LAKE.windowRun);
        R.setRenderTarget(rt);
        R.setClearColor(0x000000, 0);
        R.clear(true, true, false);
        R.render(mirrorScene, camera);
        R.setRenderTarget(null);
        R.resetState();
        u.u_mirror.value = rt.texture;
      }
      R.render(scene, camera);
      frames++;
    },
  };

  function boot() {
    map = window.__map;
    const T = window.THREE, S = window.slopes;
    if (!map || !T || !S || !S.origin || !map.getSource(LAKE.source) || !waterFillIds().length) return false;
    scene = new T.Scene(); camera = new T.Camera();
    M4 = new T.Matrix4(); L4 = new T.Matrix4(); eye4 = new T.Vector4();
    const V3 = () => ({ value: new T.Vector3() });
    mat = new T.ShaderMaterial({
      vertexShader: vert, fragmentShader: frag.replace('__TAPS__', String(Math.max(1, LAKE.streakTaps | 0))), depthTest: false, depthWrite: false, side: T.DoubleSide,
      uniforms: {
        u_eye: V3(), u_water: V3(), u_skyZenith: V3(), u_skyHorizon: V3(), u_sunsetColour: V3(), u_groundColour: V3(),
        u_sunDirection: V3(), u_sunColour: V3(), u_reflectionSky: { value: new T.Vector4() }, u_lake: { value: new T.Vector4() },
        u_sunPresence: { value: new T.Vector2() }, u_skyTop: V3(), u_skyLow: V3(), u_skyMix: { value: LAKE.skyMix }, u_deep: { value: LAKE.deep },
        u_mirror: { value: null }, u_mirrorAmt: { value: 0 }, u_canvas: { value: new T.Vector2(1, 1) }, u_night: V3(),
      },
    });
    mirrorScene = new T.Scene();
    mirrorMat = new T.ShaderMaterial({
      vertexShader: mirrorVert, fragmentShader: mirrorFrag, side: T.DoubleSide,
      uniforms: {
        u_p: { value: 0.5 }, u_sunPresence: { value: new T.Vector2(1, 0) }, u_shade: { value: new T.Vector2() }, u_night: { value: 0 },
        u_win: { value: new T.Vector4() }, u_open: { value: new T.Vector2() }, u_warm: V3(), u_cool: V3(), u_glow: { value: 1 }, u_run: { value: 4 },
      },
    });
    const add = () => { if (!map.getLayer(LAKE.layerId) && waterFillIds().length) map.addLayer(layer, beforeId()); };
    add();
    map.on('styledata', add);
    map.on('sourcedata', e => { if (e.sourceId === LAKE.source || e.sourceId === 'austin-buildings') schedule(); });
    map.on('moveend', schedule);
    schedule();
    return true;
  }

  window.lake = { get frames() { return frames; }, get triangles() { return mesh ? mesh.geometry.attributes.position.count / 3 : 0; }, get rt() { return rt; }, get mirrorMesh() { return mirrorMesh; }, get mirrorTriangles() { return mirrorMesh ? mirrorMesh.geometry.attributes.position.count / 3 : 0; }, rebuild() { key = ''; build(); } };

  if (!LAKE.on || q.get('slopes') === '0') return;
  let n = 0;
  const t = setInterval(() => { let done = false; try { done = boot(); } catch (e) { console.error('[lake]', e); done = true; } if (done || ++n > 900) clearInterval(t); }, 200);
})();
