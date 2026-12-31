// Streets kerb to kerb (Claude Opus 5.6, 2026-12-21). ?opus=1
// The street layer near the camera, rebuilt from the City's 2025 impervious survey instead of offsets from a centre line: the
// carriageway ends where the asphalt really ends, every kerb is one continuous line with its driveways, lot mouths and corner ramps,
// and the sidewalk is the concrete that is really there. It replaces the old asphalt / gutter / curb / walk polygons of
// street_near.js (which floated beside the real road, ended in cut slabs and crossed carriageways); lane paint, arrows and signs stay.
//   street-base.bin   baked by lanes/street/work/bake.py: 512 m tiles, 2 cm units, gzip
// Levels as before: walk and yards at y = 0, carriageway one kerb (15 cm) lower. Every pattern fades by its own pixel size.
const DIR = new URL('./', import.meta.url).href, T = 512, DROP = .15;
const q = new URLSearchParams(location.search);
export const STREET = q.get('opus') === '1' && q.get('street') !== '0';
// bus stops whose bare pole goes away, because a new model stands there with its own sign (lanes/shapes/work/san-jacinto-stops)
const GONE = new Set(['5578_296', '5541_518', '5373_431', '6034_1047']);
export const stopGone = (x, z) => STREET && GONE.has(Math.round(x * 10) + '_' + Math.round(z * 10));
export const REPLACED = new Set(['asphalt', 'gutter', 'curb', 'curbface', 'walk']);      // the kinds of street_near.js this layer replaces
const LOOK = { REACH: 300, FADE: [205, 285], TOP: 175, ASPHALT: [.0293, .0296, .0307], WALK: [.110, .1065, .0985], KERB: [.140, .135, .124], GUTTER: [.096, .092, .085], FACE: [.104, .100, .091], PAD: [.40, .235, .028] };

// The ground beside the street, close up (ground-near.js): where its inventory names nothing it guessed from the photograph, and a
// sunlit car park or lawn became one beige slab. The survey knows: asphalt, concrete or living ground.
// Two sources: the first survey tiles (opTiles), or the ground lane's painter, which leaves the kind of ground in opKind.
const SURVEYED = /opTiles|opKind/;
const LITE = q.get('lite') === '1' && q.get('ownground') !== '0', NEAR = STREET || LITE;      // (the phone's city: the near ground knows the survey too)
export const surveyNear = (mix, decl) => !NEAR || !SURVEYED.test(decl) ? mix : mix.replace('// sharpen the coverage toward the mapped edge', /opKind/.test(decl) ? `
      float gnHard = 0.;
      if (opKind > .3) { float sa = 1. - smoothstep(.64, .74, opKind), slv = smoothstep(.84, .94, opKind), shd = max(0., 1. - sa - slv), bedK = wb / max(wb + wg + .15, 1e-3), pavK = step(.5, wp);
        wa = sa; wp = shd * pavK; wc = shd * (1. - pavK); wb = slv * bedK; wg = slv * (1. - bedK); wu = 0.; gnHard = 1.; }
      // sharpen the coverage toward the mapped edge` : `
      float gnHard = 0.;
      if (opOn > .5) { vec2 st = vGroundXZ / 512.; ivec2 sc = ivec2(floor(st)) + 32; float sl = sc.x >= 0 && sc.y >= 0 && sc.x < 64 && sc.y < 64 ? floor(texelFetch(opIndex, sc, 0).r * 255. + .5) : 0.;
        if (sl > .5) {
          vec4 sv = textureGrad(opTiles, vec3(fract(st), sl - 1.), gdx / 512., gdy / 512.);
          float sa = smoothstep(.34, .66, sv.r), shd = smoothstep(.34, .66, sv.g + sv.b) * (1. - sa), slv = max(0., 1. - sa - shd), bedK = wb / max(wb + wg + .15, 1e-3), pavK = step(.5, wp);
          wa = sa; wp = shd * pavK; wc = shd * (1. - pavK); wb = slv * bedK; wg = slv * (1. - bedK); wu = 0.; gnHard = 1.; } }
      // sharpen the coverage toward the mapped edge`)
  .replace('if (w5 > 0.0) g += w5 * gnSample(gnTex0, 0, xz, gdx, gdy);', 'if (w5 > 0.0) g += w5 * gnSample(gnTex0, 0, xz, gdx, gdy) * mix(vec3(1.), vec3(1.30, 1.42, 1.72)' + (PAVE ? ' * mix(vec3(1.), clamp(aer / vec3(.1035, .0993, .0910), .4, 1.5), .85)' : '') + ', gnHard);')
  .replace('if (w4.y > 0.0) g += w4.y * gnSample(gnTex2, 2, xz, gdx, gdy);', LAWN ? 'if (w4.y > 0.0) g += w4.y * (gnHard > .5 ? sLawn(gnTex2, 2, .8, xz, gdx, gdy, aer) : gnSample(gnTex2, 2, xz, gdx, gdy));' : (s) => s)
  .replace('if (w4.z > 0.0) g += w4.z * gnSample(gnTex3, 3, xz, gdx, gdy);', LAWN ? 'if (w4.z > 0.0) g += w4.z * (gnHard > .5 ? sLawn(gnTex3, 3, .65, xz, gdx, gdy, aer) : gnSample(gnTex3, 3, xz, gdx, gdy));' : (s) => s)
  .replace('if (w4.w > 0.0) g += w4.w * gnSample(gnTex0, 4, xz + 37.0, gdx, gdy);', 'if (w4.w > 0.0) g += w4.w * (gnHard > .5 ? sAsphalt(xz, max(length(gdx), length(gdy))) : gnSample(gnTex0, 4, xz + 37.0, gdx, gdy));');
const PAVE = q.get('edges') !== '0';      // paving close up is as light or dark as the painted ground below it: kerbs, old slabs, shade (28 Dec)
export const surveyDecl = (decl) => !NEAR || !SURVEYED.test(decl) ? '' : NOISE + ASPHALT_FN + (LAWN ? LAWN_FN : '');
// Grass close up: one 1 m photograph, laid again and again, showed as a carpet of squares on every open lawn. It is now read twice with an
// offset that changes from clump to clump (so no two metres repeat), and it takes its colour from the painted ground below it, so the lawn
// at your feet and the lawn 90 m away are one lawn. No new texture. ?lawnnear=0 = as before. (Dec 26)
const LAWN = new URLSearchParams(location.search).get('lawnnear') !== '0', LAWN_FN = `
  vec3 sLawn(sampler2D t, int k, float own, vec2 xz, vec2 dx, vec2 dy, vec3 under) {
    float l = gnNoise(xz * 1.7) * 6., i = floor(l), f = l - i; vec2 s = 1. / gnTile[k], o = fract(sin(vec2(3., 7.) * i) * 43.7), q = fract(sin(vec2(3., 7.) * (i + 1.)) * 43.7);
    vec3 a = textureGrad(t, xz * s + o, dx * s, dy * s).rgb, b = textureGrad(t, xz * s + q, dx * s, dy * s).rgb;
    vec3 c = mix(a, b, smoothstep(.2, .8, f - .6 * dot(a - b, vec3(1.)))) / gnMean[k];
    return mix(gnAlb[k], under, own) * mix(vec3(1.), c, gnContrast[k]);
  }`;

// Signs, signals and stops which the old street data left standing in the real road, moved behind its kerb (lanes/street/work/fix.py).
let fixes = null;
export async function streetFix(name, d) {
  if (!STREET || !d) return d;
  fixes ??= fetch(DIR + 'street-fix.json').then((r) => (r.ok ? r.json() : null)).catch(() => null); const F = (await fixes)?.[name]; if (!F) return d;
  for (const k in F) for (const i in F[k]) { const at = F[k][i], a = d[k]; if (!a) continue; if (Array.isArray(a[i])) { a[i][0] = at[0]; a[i][1] = at[1]; } else { a[+i] = at[0]; a[+i + 1] = at[1]; } }
  return d;
}

// Lane paint ends where the road ends: street-lanes.json (lanes/street/work/lanecut.py) keeps the stretches of each line that lie on
// asphalt or on a concrete street in the survey; the rest ran over yards, islands and plazas.
export async function streetLanes(lanes) {
  if (!STREET) return lanes;
  const F = await fetch(DIR + 'street-lanes.json').then((r) => (r.ok ? r.json() : null)).catch(() => null); if (!F) return lanes;
  const out = [];
  for (const l of lanes) {
    const n = l.length, keep = F[[l[0], l[4], l[5], l[n - 2], l[n - 1], n].join(',')];
    if (!keep) { out.push(l); continue; }
    for (const [a, b] of keep) {
      const r = [l[0], l[1], l[2], (l[3] || 0) + a]; let s = 0;
      for (let i = 4; i + 3 < n; i += 2) {
        const dx = l[i + 2] - l[i], dz = l[i + 3] - l[i + 1], L = Math.hypot(dx, dz), t0 = Math.max(0, (a - s) / L), t1 = Math.min(1, (b - s) / L);
        if (L > 1e-6 && t0 < t1) { if (r.length === 4) r.push(l[i] + dx * t0, l[i + 1] + dz * t0); r.push(l[i] + dx * t1, l[i + 1] + dz * t1); }
        s += L; }
      if (r.length >= 8) out.push(r); } }
  if (F.add && new URLSearchParams(location.search).get('laneplan') !== '0') out.push(...F.add);      // the clean plan: lines between the lanes the cars drive in (opus-proof/road/lines.py)
  return out;
}

// ONE list for the paint of the street, near and far (round 2). The near layer draws it as sharp geometry on the new road; the ground
// painter (opus/surface.js) draws the SAME marks into its tiles, everywhere. The road is opaque to FADE[0] and hides the ground's copy;
// the near paint stays full until the road is gone (FADE[1]) and only then dissolves, on top of the same marks at the same place: at every
// distance exactly one is seen at full strength. (Fading it together with the road would let it dip to 75 % half way.)
//   street-marks.bin.gz   baked by lanes/street/work/round2/paintbake.py: crosswalk bars, stop lines and the lane lines of streets
//   without surveyed near lines; 12 bytes a mark like opus/ground/marks.bin.gz, only on road (never on a bed, a walk or a plaza)
export const paintRange = { value: [260, 380] }, laneRange = { value: [212, 353] };      // the old distances, until the ground has taken the list
let shared = false, marksFile = null, sayLanes = null; const lanesReady = new Promise((r) => { sayLanes = r; });
export const publishLanes = (pieces) => sayLanes(pieces);                                 // [colour, ax, az, bx, bz] of every painted piece (street_near.js)
function loadMarks() {
  return marksFile ??= fetch(DIR + 'street-marks.bin.gz').then((r) => { if (!r.ok) throw Error('HTTP ' + r.status); return r.arrayBuffer(); }).then(async (b) => {
    if (new Uint8Array(b, 0, 1)[0] === 31) b = await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    const n = new DataView(b).getUint32(0, true), at = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))); return { at, dv: new DataView(b, 4 + n) }; })
    .catch((e) => { console.warn('[street marks]', e.message); return null; });
}
// the bars of street.js: [x, z, angle, length, width] and the lane lines of the file: the same with a colour (0 white, 1 yellow)
export async function streetMarksNear() {
  const f = STREET ? await loadMarks() : null; if (!f) return null; const white = [], yellow = [];
  for (const k in f.at) { const [i, j] = k.split('_').map(Number), [from, count] = f.at[k];
    for (let a = 0; a < count; a++) { const o = (from + a) * 12, x = i * T - 256 + f.dv.getUint16(o, true) / 32, z = j * T - 256 + f.dv.getUint16(o + 2, true) / 32;
      if (f.dv.getUint8(o + 10) === 14) continue;    // aerial stencil proxies have vector counterparts in street_near.js
      if (Math.floor(x / T) !== i || Math.floor(z / T) !== j) continue;                    // a mark on a border is in both cells
      (f.dv.getUint8(o + 11) ? yellow : white).push([x, z, f.dv.getUint16(o + 4, true) / 1e4, f.dv.getUint16(o + 6, true) / 16, f.dv.getUint16(o + 8, true) / 64]); } }
  return { white, yellow };
}
// The ground's marks with the street's own paint (surface.js calls this once): in every cell of the street layer its lane lines,
// crosswalks and stop lines are taken out and this list is put in.
export async function streetMarks(marks) {
  if (!STREET) return marks;
  const [f, lanes] = await Promise.all([loadMarks(), lanesReady]); if (!f || !lanes) return marks;
  const add = new Map(), out = [], at = {}; let n = 0;
  const put = (x, z, a, L, w, c) => { const cs = Math.abs(Math.cos(a)), sn = Math.abs(Math.sin(a)), ex = (L * cs + w * sn) / 2 + 1, ez = (L * sn + w * cs) / 2 + 1;
    for (let i = Math.floor((x - ex) / T); i <= Math.floor((x + ex) / T); i++) for (let j = Math.floor((z - ez) / T); j <= Math.floor((z + ez) / T); j++) {
      const k = i + '_' + j; if (!f.at[k]) continue; const u = (x - i * T + 256) * 32, v = (z - j * T + 256) * 32; if (u < 0 || v < 0 || u > 65535 || v > 65535) continue;
      (add.get(k) || add.set(k, []).get(k)).push([u, v, ((a % 6.283185307) + 6.283185307) % 6.283185307 * 1e4, Math.min(65535, L * 16), w * 64, c]); } };
  for (const [c, ax, az, bx, bz] of lanes) { const L = Math.hypot(bx - ax, bz - az); if (L > .05) put((ax + bx) / 2, (az + bz) / 2, Math.atan2(bz - az, bx - ax), L, .12, c); }
  for (const k of new Set([...Object.keys(marks.at), ...Object.keys(f.at)])) { const [from, count] = marks.at[k] || [0, 0], own = f.at[k], start = n;
    for (let a = 0; a < count; a++) { const o = (from + a) * 12, ty = marks.dv.getUint8(o + 10); if (own && (ty === 0 || ty === 1 || ty === 3 || ty === 12)) continue; out.push([marks.dv, o]); n++; }
    if (own) { for (let a = 0; a < own[1]; a++) { out.push([f.dv, (own[0] + a) * 12]); n++; } for (const m of add.get(k) || []) { out.push([m]); n++; } }
    at[k] = [start, n - start]; }
  const b = new Uint8Array(n * 12), dv = new DataView(b.buffer);
  out.forEach(([s, o], i) => { const q = i * 12; if (o !== undefined) { b.set(new Uint8Array(s.buffer, s.byteOffset + o, 12), q); return; } for (let a = 0; a < 5; a++) dv.setUint16(q + a * 2, Math.round(s[a]), true); b[q + 11] = s[5]; });
  shared = true; return { dv, at };
}

export const NOISE = `
  float sH(vec2 p) { p = fract(p * vec2(.1031, .1130)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
  float sN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(sH(i), sH(i + vec2(1, 0)), f.x), mix(sH(i + vec2(0, 1)), sH(i + vec2(1, 1)), f.x), f.y); }
  float sLine(float x, float every, float half_) {              // share of the pixel a joint covers: exact box filter, no shimmer
    float w = max(fwidth(x), 1e-4), a = x - w * .5, b = x + w * .5, h = half_;
    float ia = floor(a / every + .5) * 2. * h + clamp(a - floor(a / every + .5) * every, -h, h);
    float ib = floor(b / every + .5) * 2. * h + clamp(b - floor(b / every + .5) * every, -h, h);
    return clamp((ib - ia) / w, 0., 1.); }`;


// Worn asphalt, the same on streets and in car parks: tone, patches, sealed cracks, aggregate.
// (28 Dec) stronger tones, patches that lie with the street grid (13.6 degrees, between downtown and the campus), and the streets take the pavement's age from the City's air photo (opus/surface.js hands the picture over: giveTone). ?roadwear=0 = as before
const WEAR = q.get('roadwear') !== '0', tone = { map: { value: null }, box: { value: [0, 0, 0, 0] } };
export const giveTone = (map, box) => { tone.map.value = map; tone.box.value = box; };
const ASPHALT_FN = `
  vec3 sAsphalt(vec2 p, float mpp) {
    float big = sN(p / 37.), mid = sN(p / 6.1 + 5.), fine = mix(sN(p * 2.3), .5, smoothstep(.2, .7, mpp)); vec2 pr = vec2(.80 * p.x - .60 * p.y, .60 * p.x + .80 * p.y); vec3 col;
    float grit = .5 + ((sN(pr * 47.) - .5) * .62 + (sN(p * 83. + 5.) - .5) * .5) * (1. - smoothstep(.008, .03, mpp)) + (sN(pr * 9.3) - .5) * .22 * (1. - smoothstep(.05, .18, mpp));
    col = vec3(${LOOK.ASPHALT.map((x) => x.toFixed(4)).join(',')}) * (${WEAR ? '.70 + .34 * big + .20 * mid + .10 * fine' : '.72 + .30 * big + .16 * mid + .10 * fine'});
    float cell = sH(floor(${WEAR ? 'vec2(.972 * p.x + .235 * p.y, .972 * p.y - .235 * p.x)' : 'p'} / vec2(7.3, 5.1)) + 11.), patchy = smoothstep(.62, .70, sN(p / 8.7 + 31.)) * step(.55, cell);
    col *= mix(1., ${WEAR ? '.86' : '.90'}, patchy * (1. - smoothstep(.6, 3., mpp)));
    // sealed cracks: across the lane every 9 to 20 m and a few wandering along it, each only a few metres long
    vec2 wob = vec2(sN(p / 1.7 + 3.) - .5, sN(p / 2.1 + 41.) - .5) * .55 + vec2(sN(p / 6. + 13.) - .5, sN(p / 7. + 23.) - .5) * 1.5, pc = p + wob;
    float cw = max(mpp * .7, .011), c1 = abs(fract(pr.x / 13. + wob.x * .06 + .3) - .5) * 13., c2 = abs(fract(pr.y / 17. + wob.y * .06) - .5) * 17.;
    float seal = max((1. - smoothstep(cw * .4, cw * 1.6, c1)) * smoothstep(.62, .70, sN(vec2(floor(pr.x / 13. + .3) * 7.7, pr.y / 5.3))), (1. - smoothstep(cw * .4, cw * 1.6, c2)) * smoothstep(.66, .74, sN(vec2(pr.x / 6.1, floor(pr.y / 17.) * 5.3))));
    col *= 1. - .26 * seal * min(1., .011 / cw) * (1. - smoothstep(.05, .22, mpp));
    col *= .62 + .76 * grit;
    return col; }`;

// (30 Dec) THE ROAD CLOSE UP. The grain above fades by the LONGEST side of what a pixel covers. A driver looks along the road, there a pixel is 2 cm wide but
// 60 cm long, so from 8 m on every grain was gone and the road was one grey smear. Now stones, blotches and sealed cracks are a picture (asphalt.jpg, tools/bake_asphalt.py)
// that the card filters along the road (16 reads long, 1 wide): what is wide enough to be seen stays, and nothing can flicker. Patches and cracks lie with
// the streets of their tile (parse: its main direction). ?asphalt=0 = as before, ?kerb=0 = kerbs and gutters as before
const ROAD = q.get('asphalt') !== '0', KERB = q.get('kerb') !== '0', grainMap = { value: null };
function loadGrain(THREE, redraw) {
  if (grainMap.value) return; const none = grainMap.value = new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1); none.needsUpdate = true;
  fetch(DIR + 'asphalt.jpg').then((r) => { if (!r.ok) throw Error('HTTP ' + r.status); return r.blob(); }).then((b) => createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })).then((b) => {
    const t = new THREE.Texture(b); t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 16; t.needsUpdate = true; t.onUpdate = () => { b.close?.(); t.onUpdate = null; };
    grainMap.value = t; none.dispose(); redraw(); }).catch((e) => console.warn('[asphalt]', e.message));
}
const ROAD_FN = !ROAD ? '' : `
  uniform sampler2D tRoad; float rGloss = 0.;
  // p metres, ang the street's direction, age 0 new 1 old, path the wheel tracks (+) and the oil in the middle of the lane (-), low 1 = seen from the height of a car
  vec3 sRoad(vec2 p, float ang, float age, float path, float low) {
    float c = cos(ang), s = sin(ang), big = sN(p / 37.); mat2 M = mat2(c, -s, s, c); vec2 q = M * p, qx = M * dFdx(p), qy = M * dFdy(p), fw = max(abs(qx) + abs(qy), vec2(1e-4)), pr = vec2(.80 * p.x - .60 * p.y, .60 * p.x + .80 * p.y);
    float stone = texture2D(tRoad, p / 1.6).r - .5, chip = texture2D(tRoad, pr / 6.3).r - .5, blot = texture2D(tRoad, p / 9.7).g - .5, slow = texture2D(tRoad, pr / 31.3 + .37).g - .5;
    vec3 col = vec3(${LOOK.ASPHALT.map((x) => x.toFixed(4)).join(',')}) * (.86 + .26 * big) * (1. + mix(.17, .34, low) * blot + mix(.13, .34, low) * slow);
    // wheels polish the stones and lay them bare, oil drips between them; a flat look along the road shows it two to three times stronger than a look from above
    float tr = path * mix(1.15, 2.7, low), oil = smoothstep(.010, .050, -path);
    col *= 1. + tr * (1. + 1.4 * blot); col *= 1. - oil * mix(.35, .62, low) * smoothstep(.10, .34, -blot - .25 * slow) * (.6 + .4 * low);
    // repairs: a piece of newer (dark) or older (pale) asphalt with a sealed edge, square to the street
    vec2 cs = vec2(9.3, 14.7), id = floor(q / cs); float r1 = sH(id + 3.), r2 = sH(id + 19.), r3 = sH(id + 37.), r4 = sH(id + 53.); vec2 h = vec2(.55 + 1.25 * r2, .9 + 2.9 * r3 * r3); if (r4 > .55) h = h.yx;
    vec2 v = abs(q - (id + .5) * cs - (vec2(r4, r2) - .5) * (cs - 2. * h - .5)) - h, in_ = clamp(.5 - v / fw, 0., 1.), ou = clamp(.5 - (v - .04) / fw, 0., 1.);
    float there = step(.66, r1), inside = in_.x * in_.y * there, rim = ou.x * ou.y * there - inside;
    col *= mix(1., r3 > .3 ? .80 : 1.13, inside); stone *= 1. - .35 * inside;
    // sealed cracks: every square of 33 m turns the picture its own way, and only some stretches of a street have them, old ones more
    vec2 g = q / 32.768, ce = floor(g), f = g - ce; qx /= 32.768; qy /= 32.768; float t = sH(ce + 7.);
    if (t > .5) { f.x = 1. - f.x; qx.x = -qx.x; qy.x = -qy.x; } if (fract(t * 2.) > .5) { f.y = 1. - f.y; qx.y = -qx.y; qy.y = -qy.y; } if (fract(t * 4.) > .5) { f = f.yx; qx = qx.yx; qy = qy.yx; }
    float e = textureGrad(tRoad, f, qx, qy).b * .14, w = clamp(fwidth(e), .002, .1), ln = mix(1. - smoothstep(.025 - w * .7, .025 + w * .7, e), .42 * (1. - e / .14), smoothstep(.012, .06, max(fw.x, fw.y)));
    float tar = max(ln * smoothstep(.47, .58, sN(p / 23. + 9.) + (age - .4) * .3) * (1. - inside), rim * .8);
    col *= 1. - .60 * tar;
    col *= 1. + (1.05 * stone + .42 * chip) * (1. - .6 * tar);
    rGloss = .16 * oil + .10 * clamp(tr * 8., 0., 1.) + .30 * tar + .10 * stone;
    return col; }`;

// (28 Dec) The roadway of a raised bridge had one flat colour from rail to rail. It gets the asphalt of the street it continues, with the same gloss and the same
// light in the shade (open-sky.js); its paths and lines get a little wear. Worked out, not read from a picture. ?deckgrain=0 = as before
export function deckGrain(m, day, road = ROAD) {
  if (!STREET || q.get('deckgrain') === '0') return m;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.groundDay = day; if (road) sh.uniforms.tRoad = grainMap;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec4 vDeck;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvDeck = vec4((modelMatrix * vec4(position, 1.)).xyz, normal.y);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec4 vDeck; uniform float groundDay;${NOISE}${road ? ROAD_FN : ASPHALT_FN}`).replace('#include <color_fragment>', `#include <color_fragment>
{ vec2 p = vDeck.xz; float mpp = max(length(dFdx(p)), length(dFdy(p)));
  float most = max(max(diffuseColor.r, diffuseColor.g), 1e-3), veg = smoothstep(.36, .52, 1. - min(diffuseColor.r, diffuseColor.b) / most) * step(.4, vDeck.w) * step(diffuseColor.r, diffuseColor.g);      // (31 Dec) the banks of the freeway are grass: no cracks and patches of a road on them, blades and dry spots
  if (vDeck.w > .955) { float pale = max(veg, smoothstep(.055, .085, diffuseColor.g));
${road ? `    // the concrete of the walks: joints every 1.52 m across, a wide one every 12.2 m, every slab its own shade (the lake's three street bridges run the same way)
    float al = .9516 * p.y - .3074 * p.x, slab = sH(vec2(floor(al / 1.524), floor((.9516 * p.x + .3074 * p.y) / 1.829))), jo = max(max(sLine(al, 1.524, .010), sLine(.9516 * p.x + .3074 * p.y, 1.829, .005)), sLine(al, 12.192, .02)), st = texture2D(tRoad, p / 1.6).r - .5, bl = texture2D(tRoad, p / 9.7).g - .5, wk = pale * step(diffuseColor.g, .104) * step(.09, diffuseColor.g);
    diffuseColor.rgb *= mix(vec3(1.), vec3(1.01, 1.055, 1.11) * (1. + (slab - .5) * .18 * (1. - smoothstep(.15, .7, mpp)) + .34 * st + .30 * bl) * (1. - .74 * jo), wk);
` : ''}    diffuseColor.rgb *= mix(${road ? `sRoad(p, .3124, .3, 0., smoothstep(.45, .92, 1. - (cameraPosition.y - vDeck.y) / distance(cameraPosition, vDeck.xyz)))` : 'sAsphalt(p, mpp)'} / vec3(${LOOK.ASPHALT.map((x) => x.toFixed(4)).join(',')}), vec3(1. + (.18 * (sN(p * .7) - .5) + .12 * (sN(p * 5.) - .5)) * (1. - smoothstep(.1, .4, mpp))), pale); } 
${road ? `  float wall = (1. - veg) * smoothstep(.4, .6, vDeck.w) * step(vDeck.w, .955); if (wall > 0.) diffuseColor.rgb *= 1. + wall * (.34 * (texture2D(tRoad, p / 1.6).r - .5) + .42 * (texture2D(tRoad, p / 9.7).g - .5) + .22 * (sN(p / 6.3) - .5)); if (veg > 0.) { float dry = smoothstep(.34, .66, .55 * sN(p / 11.) + .45 * sN(p / 3.1 + 9.)), g1 = texture2D(tRoad, p / 1.3).r - .5, g2 = texture2D(tRoad, p.yx / 5.3).g - .5;
    diffuseColor.rgb *= mix(vec3(1.), mix(vec3(.60, .90, .56), vec3(.95, .97, .80), dry) * (1. + .80 * g1 + .75 * g2), veg); }
` : ''}}`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
{ float pale = smoothstep(.035, .10, diffuseColor.g), fill = mix(1.45, 1., pale), shine = mix(1., .25, groundDay); reflectedLight.indirectDiffuse *= mix(vec3(1.), mix(vec3(1.07, 1., .86), vec3(1.03, 1., .945), pale) * fill, groundDay * smoothstep(.5, .8, vDeck.w));
  reflectedLight.indirectSpecular *= shine; reflectedLight.directSpecular *= shine; }`);
  };
  m.customProgramCacheKey = () => 'opus bridge deck 2' + road;
  return m;
}

// One R8 field per resident road tile. Neutral grey away from pavement. The field
// follows the car lanes and curb survey, independently of the street grid.
function material(THREE, hooks, track = null) {
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .93, metalness: 0, transparent: true, depthWrite: true, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    if (track) sh.uniforms.sTrack = { value: track }; if (ROAD) sh.uniforms.tRoad = grainMap;
    if (WEAR) { sh.uniforms.tTone = tone.map; sh.uniforms.toneBox = tone.box; }
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aK; attribute vec3 aD; varying vec3 vSW; varying vec3 vSD; varying float vSK;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSW = (modelMatrix * vec4(position, 1.)).xyz; vSD = aD; vSK = aK;');
    const v = (a) => `vec3(${a.map((x) => x.toFixed(4)).join(',')})`;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vSW; varying vec3 vSD; varying float vSK; ${WEAR ? 'uniform sampler2D tTone; uniform vec4 toneBox;' : ''}${NOISE}${ROAD ? ROAD_FN : ASPHALT_FN}
${track ? 'uniform sampler2D sTrack;' : ''}
float sRough, sBump;`).replace('#include <color_fragment>', `#include <color_fragment>
{
  vec2 p = vSW.xz; float mpp = max(length(dFdx(p)), length(dFdy(p))), d = distance(cameraPosition, vSW);
  float s = dot(p, vSD.xy), t = dot(p, vec2(-vSD.y, vSD.x)) - vSD.z; vec3 col; sRough = .94; sBump = 0.;
${ROAD ? `  if (vSK < .5) {                                                     // asphalt: worn wheel tracks, repairs, sealed cracks, stones
    float age = ${WEAR ? 'clamp(textureLod(tTone, (p - toneBox.xy) * toneBox.zw, 0.).r * 2.2, 0., 1.)' : '.3'}, path = ${track ? 'texture2D(sTrack, (p - vSD.xy) / 512.).r - .50196' : '0.'};
    col = sRoad(p, vSD.z, age, path, smoothstep(.45, .92, 1. - (cameraPosition.y - vSW.y) / d)) * mix(.90, 1.22, age); sRough = .95 - rGloss;
  } else {
    float big = sN(p / 37.), st = texture2D(tRoad, p / 1.6).r - .5, bl = texture2D(tRoad, p / 9.7).g - .5, mid = .5 + 1.3 * (texture2D(tRoad, p.yx / 23.9).g - .5), fine = .5 + 1.1 * bl, grit = .5 + .95 * st + .25 * bl;
` : `  float big = sN(p / 37.), mid = sN(p / 6.1 + 5.), fine = mix(sN(p * 2.3), .5, smoothstep(.2, .7, mpp)); vec2 pr = vec2(.80 * p.x - .60 * p.y, .60 * p.x + .80 * p.y);
  float grit = .5 + ((sN(pr * 47.) - .5) * .62 + (sN(p * 83. + 5.) - .5) * .5) * (1. - smoothstep(.008, .03, mpp)) + (sN(pr * 9.3) - .5) * .22 * (1. - smoothstep(.05, .18, mpp));
  if (vSK < .5) {                                                     // asphalt: worn wheel tracks, patches, sealed cracks, aggregate
    col = sAsphalt(p, mpp)${WEAR ? ' * mix(.90, 1.22, clamp(textureLod(tTone, (p - toneBox.xy) * toneBox.zw, 0.).r * 2.2, 0., 1.))' : ''}; sRough = .94;
    ${track ? `
    // The map is local to this tile. Fade the fine detail as the asphalt gives way to the ground.
    vec2 trackUV = (p - vSD.xy) / 512.;
    float path = texture2D(sTrack, trackUV).r - .50196;
    float polish = (1. - smoothstep(.42, 1.7, mpp)) * (.77 + .50 * mid);
    col *= 1. + path * polish * 1.12;
    sRough -= max(0., path) * polish * .74;` : ''}
  } else {
`}    float j1 = 0., tone = 1., dirt = .86 + .14 * big + .14 * mid + .08 * fine;
    if (vSK < 1.5) {                                                  // sidewalk slabs: 1.52 m squares, their own age, tooled joints
      vec2 slab = floor(vec2(s, t) / 1.524 + .0001); float near = 1. - smoothstep(.10, .55, mpp), brick = step(1.15, vSK), row = floor(t / .1016), bs = s + .1016 * mod(row, 2.); if (brick > .5) slab = vec2(floor(bs / .2032), row);
      float age = sH(slab + 3.), old = sH(floor(slab / vec2(4., 8.)) + 17.); near = mix(near, 1. - smoothstep(.02, .09, mpp), brick);
      tone = 1. + near * ((age - .5) * .16 + (old > .82 ? .13 : old < .16 ? -.12 : 0.));
      float ex = sLine(s, 6.096, .010); j1 = brick > .5 ? .62 * max(sLine(t, .1016, .0022), sLine(bs, .2032, .0022)) : max(max(sLine(s, 1.524, .0055), sLine(t, 1.524, .0055)), ex);
      col = ${v(LOOK.WALK)} * dirt * tone; if (brick > .5) col = mix(vSK > 1.35 ? vec3(.0505, .0415, .0365) : vec3(.056, .040, .032), vSK > 1.35 ? vec3(.0755, .0625, .0555) : vec3(.080, .058, .047), clamp(.5 + (age - .5) * near + (mid - .5) * .5, 0., 1.)) * dirt;
      float gum = (1. - smoothstep(.030, .045, length(fract(p * 1.7 + sH(floor(p * 1.7))) - .5) / 1.7)) * step(.72, sH(floor(p * 1.7) + 5.));
      col *= 1. - .22 * gum * (1. - smoothstep(.01, .04, mpp));
      float hair = abs(sN(p / 1.9 + 51.) - .5); col *= 1. - .30 * (1. - smoothstep(.0015, .0015 + max(fwidth(hair), .002), hair)) * step(.86, age) * (1. - smoothstep(.006, .03, mpp));
    }${KERB ? `
    // gutter, kerb and its face: z tells how far the point lies from the kerb's front edge, toward the road (+) or the walk (-)
    else if (vSK < 2.5) { float z = vSD.z, wz = max(fwidth(z), 1e-4), own = step(z, .9), far = z + .022 * ${ROAD ? 'bl' : '0.'}, wet = (z - .11) / .10;
      col = ${v([.067, .0642, .0585])} * dirt * (.84 + .16 * fine) * (1. - own * .34 * exp(-wet * wet) * (.55 + .8 * mid));
      col *= 1. - own * (.74 * clamp((far - .436) / wz + .5, 0., 1.) + .45 * clamp((.022 - z) / wz + .5, 0., 1.)); j1 = sLine(s, 3.05, .008); }      // the open joint to the asphalt, the dirt in the corner below the kerb
    else if (vSK < 3.5) { float z = -vSD.z, wz = max(fwidth(z), 1e-4); col = ${v([.128, .1235, .114])} * dirt * (1. + .13 * clamp((.022 - z) / wz + .5, 0., 1.)); j1 = max(sLine(s, 3.05, .007), 1.2 * clamp((z - .141) / wz + .5, 0., 1.)); }
    else if (vSK < 4.5 && vSD.z < .3) { float h = (vSW.y + .15) / .15, wz = max(fwidth(h), 1e-3); col = ${v([.083, .0795, .072])} * dirt * mix(.46, 1., smoothstep(-.05, .42, h)) * (.86 + .28 * fine);
      col *= 1. + .50 * clamp((h - .89) / wz + .5, 0., 1.); col *= 1. - .30 * smoothstep(.56, .74, sN(vec2(s * 1.3, 7.))) * smoothstep(.15, .4, h) * (1. - smoothstep(.7, .9, h)); j1 = sLine(s, 3.05, .007); }      // worn bright along the top edge, black where tyres rub` : `
    else if (vSK < 2.5) { col = ${v(LOOK.GUTTER)} * dirt * (.80 + .20 * fine); j1 = sLine(s, 3.05, .006); }
    else if (vSK < 3.5) { col = ${v(LOOK.KERB)} * dirt; j1 = sLine(s, 3.05, .006); }`}
    else if (vSK < 4.5) { float up = smoothstep(.35, .85, vSD.z); col = mix(${v(LOOK.FACE)} * (.78 + .30 * smoothstep(-.15, 0., vSW.y)), ${v(LOOK.WALK)} * .96, up) * dirt; j1 = sLine(s, 3.05, .006) * (1. - up); }
    else {                                                            // tactile pad: rows of domes, yellow worn at the middle
      vec2 g = vec2(s, t) / .0597, c = fract(g) - .5; float r = length(c), sh2 = 1. - smoothstep(.006, .022, mpp);
      col = ${v(LOOK.PAD)} * (.80 + .22 * mid + .12 * fine) * mix(1., .80 + .34 * (1. - smoothstep(.16, .26, r)) - .16 * smoothstep(.26, .32, r) * (1. - smoothstep(.34, .42, r)), sh2);
      j1 = 0.; }
    col *= 1. - .52 * j1; col *= .88 + .24 * grit;
  }
  diffuseColor.rgb *= col; diffuseColor.a *= 1. - smoothstep(${LOOK.FADE[0]}., ${LOOK.FADE[1]}., d); if (diffuseColor.a < .01) discard;
}`).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = sRough;');
  };
  m.customProgramCacheKey = () => 'opus-street-base-5' + WEAR + ROAD + KERB + (track ? '-tread1' : '');
  for (const h of hooks) if (h) h(m);
  return m;
}

// Two triangles over the last four points, EACH wound to match the normal it was given: the material is two-sided, and a triangle wound the
// other way has its light turned round (that was the dark seam where a car park meets the road, and every second dark gutter). On the
// inside of a tight bend the two long sides of a strip cross and only one of the two would be right, so each one is tested by itself.
function wind(D, v) {
  const p = D.p, n = D.n;
  for (const [i, j, k] of [[v, v + 1, v + 2], [v + 2, v + 1, v + 3]]) {
    const a = i * 3, b = j * 3, c = k * 3, ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], wx = p[c] - p[a], wy = p[c + 1] - p[a + 1], wz = p[c + 2] - p[a + 2];
    const s = (uy * wz - uz * wy) * (n[a] + n[b] + n[c]) + (uz * wx - ux * wz) * (n[a + 1] + n[b + 1] + n[c + 1]) + (ux * wy - uy * wx) * (n[a + 2] + n[b + 2] + n[c + 2]);
    if (s >= 0) D.x.push(i, j, k); else D.x.push(i, k, j); }
}

async function parse(THREE, buf, i, j) {      // in bites (opus/pace.js): a block of streets took 45 ms in one go
  const dv = new DataView(buf), u8 = new Uint8Array(buf), nr = dv.getUint16(4, true), nw = dv.getUint16(6, true), nk = dv.getUint16(8, true), N = dv.getUint32(12, true);
  let o = 16 + N * 4, c = 0, qx = 0, qy = 0;                                               // points: differences, all x then all y, low bytes then high bytes
  const pt = () => { qx += ((u8[16 + c] | u8[16 + N * 2 + c] << 8) << 16) >> 16; qy += ((u8[16 + N + c] | u8[16 + N * 3 + c] << 8) << 16) >> 16; c++; };
  let w4x = 0, w4z = 0;      // the main direction of the streets of this tile, from its kerbs (a quarter turn is the same)
  const ox = i * T, oz = j * T, V2 = THREE.Vector2, road = { p: [], n: [], k: [], d: [], x: [] }, stone = { p: [], n: [], k: [], d: [], x: [] };
  const ring = () => { const n = dv.getUint16(o, true); o += 2; const r = []; qx = qy = 0; for (let a = 0; a < n; a++) { pt(); r.push(new V2(ox + qx * .02, oz + qy * .02)); } return r; };
  const flat = (B, rings, y, k, d) => { const outer = rings[0], holes = rings.slice(1); if (outer.length < 3) return;
    let f; try { f = THREE.ShapeUtils.triangulateShape(outer, holes); } catch { return; } const all = outer.concat(...holes), v = B.p.length / 3;
    for (const a of all) { B.p.push(a.x, y, a.y); B.n.push(0, 1, 0); B.k.push(k); B.d.push(...d); }
    for (const c of f) { const [a, b, e] = [all[c[0]], all[c[1]], all[c[2]]], cw = (b.x - a.x) * (e.y - a.y) - (b.y - a.y) * (e.x - a.x) > 0; B.x.push(v + c[0], v + (cw ? c[2] : c[1]), v + (cw ? c[1] : c[2])); } };
  for (let a = 0; a < nr; a++) { { const w = globalThis.__rest?.(); if (w) await w; } const n = dv.getUint16(o, true); o += 2; const r = []; for (let b = 0; b < n; b++) r.push(ring()); flat(road, r, -DROP, 0, [ox, oz, 0]); }
  for (let a = 0; a < nw; a++) { { const w = globalThis.__rest?.(); if (w) await w; } const n = dv.getUint16(o, true), t = dv.getFloat32(o + 2, true), ph = dv.getFloat32(o + 6, true); o += 10; const r = []; for (let b = 0; b < n; b++) r.push(ring());
    const brick = t > 50, u = t > 150 ? t - 200 : brick ? t - 100 : t, c = Math.cos(u), s = Math.sin(u); flat(stone, r, 0, t > 150 ? 1.4 : brick ? 1.3 : 1, [c, s, ph + (-s * ox + c * oz)]); }
  for (let a = 0; a < nk; a++) { { const w = globalThis.__rest?.(); if (w) await w; } 
    const n = dv.getUint16(o, true), flip = dv.getUint8(o + 2); o += 3; const X = [], Z = [], K = [], R = [], Y = [];
    qx = qy = 0; for (let b = 0; b < n; b++) { pt(); X.push(ox + qx * .02); Z.push(oz + qy * .02); }
    for (let b = 0; b < n; b++) { const v = dv.getUint8(o++); K.push(v & 7); R.push(v >> 3 & 15); Y.push(v >> 7); }
    for (let b = 1; b < n; b++) { const x = X[b] - X[b - 1], z = Z[b] - Z[b - 1], l = Math.hypot(x, z), a = 4 * Math.atan2(z, x); if (l > 3) { w4x += l * Math.cos(a); w4z += l * Math.sin(a); } }
    const shut = Math.hypot(X[0] - X[n - 1], Z[0] - Z[n - 1]) < .05, sec = [];
    for (let b = 0; b < n; b++) {
      const pa = b ? b - 1 : shut ? n - 2 : 0, pb = b < n - 1 ? b + 1 : shut ? 1 : n - 1;
      let ax = X[b] - X[pa], az = Z[b] - Z[pa], bx = X[pb] - X[b], bz = Z[pb] - Z[b]; const la = Math.hypot(ax, az), lb = Math.hypot(bx, bz);
      if (la > 1e-4) { ax /= la; az /= la; } if (lb > 1e-4) { bx /= lb; bz /= lb; } if (la <= 1e-4) { ax = bx; az = bz; } if (lb <= 1e-4) { bx = ax; bz = az; }
      let tx = ax + bx, tz = az + bz; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l; const mit = Math.min(1.35, 1 / Math.max(.5, tx * ax + tz * az));
      let rx = tz, rz = -tx; if (flip) { rx = -rx; rz = -rz; }                           // toward the road
      const k = K[b], g1 = k === 1 ? .015 : k === 2 ? 2.15 : .43, g0 = k === 2 ? 2.17 : .46, top = k === 2 ? 0 : .155;
      sec.push([X[b], Z[b], rx * mit, rz * mit, g0, g1, top, k, tx, tz, rx, rz]); }
    if (PAVE) for (let b = 0; b < n; b++) if (Y[b] && K[b] === 2) sec[b].band = 1;      // the mouth of a drive or an alley (marked by next/ground/tools/street_mend.py): the concrete gutter runs through it
    for (let b = 0; b + 1 < n; b++) { const A = sec[b], B = sec[b + 1], len = Math.hypot(B[0] - A[0], B[1] - A[1]); if (len < .02) continue;
      if (R[b] === 7) continue;                                                             // motorways have barriers and shoulders, not kerbs
      const open = A[7] === 2 && B[7] === 2, dx = (B[0] - A[0]) / len, dz = (B[1] - A[1]) / len;
      const quad = (D, k, a0, ya, a1, yb, c0, yc, c1, yd, ny, up) => { const v = D.p.length / 3, P = [[A, a0, ya], [A, a1, yb], [B, c0, yc], [B, c1, yd]], own = KERB && D === stone && (k === 2 || k === 3);
        for (const [S, off, y] of P) { D.p.push(S[0] + S[2] * off, y, S[1] + S[3] * off); D.n.push(S[10] * (1 - ny), ny || .02, S[11] * (1 - ny)); D.k.push(k); if (D === road) D.d.push(ox, oz, 0); else D.d.push(dx, dz, own ? off : up); } wind(D, v); };
      const yr = -DROP + .004;
if (A.band && B.band) { const y1 = .002 + (yr - .002) * .46 / A[5]; quad(road, 0, A[5], yr, .46, y1, B[5], yr, .46, y1, .985, 0); quad(stone, 2, .46, y1, 0, .002, .46, y1, 0, .002, .985, 0); continue; }
if (A[7] === 2 && B[7] === 2) { quad(road, 0, A[5], yr, 0, .002, B[5], yr, 0, .002, .985, 0); continue; }        // a lot mouth: a long low slope, too flat to be read as a step
      if (A[7] === 2 || B[7] === 2) {                                                     // the kerb ends: a short concrete flare, then the slope
        const u = Math.min(.7, len * .6) / len, f = A[7] === 2 ? 1 - u : u, M = A.map((q, n) => n === 6 || n === 7 ? q : q + (B[n] - q) * f), F = M; M[5] = .95; M[6] = 0;
        const [r0, r1] = A[7] === 2 ? [F, B] : [A, F]; if (A[7] === 2) quad(road, 0, A[5], yr, 0, .002, M[5], yr, 0, .002, .985, 0); else quad(road, 0, M[5], yr, 0, .002, B[5], yr, 0, .002, .985, 0);
        const up0 = r0 === F ? .93 : .35, up1 = r1 === F ? .93 : .35, v = stone.p.length / 3, P = [[r0, r0[5], yr, up0], [r0, 0, .004, up0], [r1, r1[5], yr, up1], [r1, 0, .004, up1]];
        for (const [S, off, y, ny] of P) { stone.p.push(S[0] + S[2] * off, y, S[1] + S[3] * off); stone.n.push(S[10] * (1 - ny), ny, S[11] * (1 - ny)); stone.k.push(2); stone.d.push(dx, dz, 1); } wind(stone, v);
        quad(stone, 3, 0, .004, -r0[6], .004, 0, .004, -r1[6], .004, 1, 0); continue; }
      const seg = (A, B) => { quad(stone, 2, A[4], yr, A[5], yr, B[4], yr, B[5], yr, 1, 0);
      const flatA = A[7] !== 1, flatB = B[7] !== 1; quad(stone, 4, A[5], yr, 0, .003, B[5], yr, 0, .003, flatA && flatB ? .95 : flatA || flatB ? .5 : 0, flatA && flatB ? 1 : flatA || flatB ? .55 : 0);
      if (A[6] || B[6]) quad(stone, 3, 0, .003, -A[6], .003, 0, .003, -B[6], .003, 1, 0); };
      // a kerb goes down to a drive or a ramp within 90 cm; the old one took the whole way to the next point, up to 20 m, and looked like a wedge
      if (KERB && (A[7] === 1) !== (B[7] === 1) && len > 1.3) { const up = A[7] === 1, f = up ? 1 - .9 / len : .9 / len, M = A.map((q, n) => n > 3 && n < 8 ? (up ? A : B)[n] : q + (B[n] - q) * f); seg(A, M); seg(M, B); } else seg(A, B);
    }
    for (let b = 0; b < n; b++) if (K[b] === 4 && (b === 0 || K[b - 1] !== 4)) { let e = b; while (e + 1 < n && K[e + 1] === 4) e++; if (e === b) continue;
      const L = Math.hypot(X[e] - X[b], Z[e] - Z[b]); if (L < .8 || L > 3) continue; const dx = (X[e] - X[b]) / L, dz = (Z[e] - Z[b]) / L, S = sec[b], sg = Math.sign(S[10] * dz - S[11] * dx) || 1, nx = -dz * sg, nz = dx * sg;   // away from the road
      const cx = (X[b] + X[e]) / 2, cz = (Z[b] + Z[e]) / 2, v = stone.p.length / 3, hw = .61;
      for (const [u, w] of [[-hw, .17], [hw, .17], [-hw, .78], [hw, .78]]) { stone.p.push(cx + dx * u + nx * w, .008, cz + dz * u + nz * w); stone.n.push(0, 1, 0); stone.k.push(5); stone.d.push(dx, dz, 0); } wind(stone, v); b = e; }
  }
  const way = Math.atan2(w4z, w4x) / 4; for (let a = 2; a < road.d.length; a += 3) road.d[a] = way;
  const geo = (B) => { if (!B.x.length) return null; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(B.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(B.n, 3)); g.setAttribute('aK', new THREE.Float32BufferAttribute(B.k, 1)); g.setAttribute('aD', new THREE.Float32BufferAttribute(B.d, 3)); g.setIndex(B.x); g.computeBoundingSphere(); return g; };
  const first = geo(road); { const w = globalThis.__rest?.(); if (w) await w; } return [first, geo(stone)];
}

export function installStreetBase({ THREE, scene, camera, redraw, hooks = [] }) {
  if (!STREET) return null;
  const group = new THREE.Group(); group.name = 'opus street base'; group.matrixAutoUpdate = false; scene.add(group);
  if (ROAD) loadGrain(THREE, redraw);
  const mat = material(THREE, hooks), cells = new Map(); let index = null, blob = null, busy = 0, last = '';
  fetch(DIR + 'street-base.bin').then((r) => { if (!r.ok) throw Error('HTTP ' + r.status); return r.arrayBuffer(); }).then((b) => { const n = new DataView(b).getUint32(0, true); index = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))); blob = new Uint8Array(b, 4 + n); last = ''; redraw(); }).catch((e) => console.warn('[opus street]', e.message));
  const unzip = async (u) => new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  // Download once. Only inflate the handful of visible cells. Missing data uses the normal asphalt.
  const tread = WEAR && q.get('tread') !== '0' ? fetch(DIR + 'street-wear.bin').then(async r => {
    if (!r.ok) return null;
    const b = await r.arrayBuffer(), n = new DataView(b).getUint32(0, true);
    return { at: JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), data: new Uint8Array(b, n + 4) };
  }).catch(() => null) : null;
  async function roadMaterial(k) {
    const file = await tread, row = file?.at[k];
    if (!row) return mat;
    const [off, len] = row;
    const pixels = new Uint8Array(await unzip(file.data.subarray(off, off + len)));
    if (pixels.length !== 1024 * 1024) return mat;
    const field = new THREE.DataTexture(pixels, 1024, 1024, THREE.RedFormat);
    field.magFilter = THREE.LinearFilter; field.minFilter = THREE.LinearMipmapLinearFilter;
    field.generateMipmaps = true; if (ROAD) field.anisotropy = 8; field.needsUpdate = true;      // (without it a flat look along the road took the tracks from a picture of 4 m a point: gone from 15 m on)
    const roadMat = material(THREE, hooks, field);
    roadMat.addEventListener('dispose', () => field.dispose());
    return roadMat;
  }
  function update() {
    const c = camera.position, on = c.y < LOOK.TOP; group.visible = on; if (shared && index) { const r = on ? [LOOK.FADE[1], LOOK.FADE[1] + 40] : [-2, -1]; paintRange.value = r; laneRange.value = r; } if (!on || !index) return;
    const key = Math.round(c.x / 12) + ',' + Math.round(c.z / 12); if (key === last && !busy) return; last = key;
    for (const s of cells.values()) s.seen = false;
    for (let i = Math.floor((c.x - LOOK.REACH) / T); i <= Math.floor((c.x + LOOK.REACH) / T); i++) for (let j = Math.floor((c.z - LOOK.REACH) / T); j <= Math.floor((c.z + LOOK.REACH) / T); j++) {
      const k = i + '_' + j, at = index[k]; if (!at) continue; let s = cells.get(k); if (s) { s.seen = true; continue; }
      if (busy > 1) continue; busy++; s = { seen: true, m: [] }; cells.set(k, s);
      unzip(blob.subarray(at[0], at[0] + at[1])).then(async (b) => { const g = await parse(THREE, b, i, j);
        const roadMat = g[0] && tread ? await roadMaterial(k).catch(() => mat) : mat;
        g.forEach((q, n) => { if (!q) return; const m = new THREE.Mesh(q, n ? mat : roadMat); m.name = n ? 'opus stone' : 'opus road'; m.renderOrder = n ? .972 : .9; m.receiveShadow = true; m.matrixAutoUpdate = false; group.add(m); s.m.push(m); }); }).catch((e) => console.warn('[opus street]', k, e.message)).finally(() => { busy--; last = ''; redraw(); });
    }
    for (const [k, s] of cells) { for (const m of s.m) m.visible = s.seen; if (!s.seen && cells.size > 9 && s.m.length) { for (const m of s.m) { group.remove(m); m.geometry.dispose(); if (m.material !== mat) m.material.dispose(); } cells.delete(k); } }
  }
  const prev = scene.onBeforeRender; scene.onBeforeRender = function (r, s, cam, target) { prev.call(this, r, s, cam, target); if (!target && cam === camera) update(); };
  return { group, stats: () => ({ tiles: cells.size, busy }) };
}
