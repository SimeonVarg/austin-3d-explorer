/**
 * v2-sky-horizon.mjs - the sky of a ?moment= keeps its light down to the horizon, as real clear skies do.
 *
 *   VERIFY_URL=http://127.0.0.1:8099 node scripts/verify/v2-sky-horizon.mjs
 *
 * Before (2026-12-17): with ?moment=<a time> the model sky (v2/sky.js, single scattering) lost about half its light over the last
 * five degrees above the horizon, so at the Lady Bird Lake camera by day the sky turned a dull slate just above the skyline, darker
 * than the haze below it. Real clear skies stay level there. LOOK.MOMENT.MULTI_HORIZON adds the missing light (sky.js skyTable mh).
 *
 * The truth: two clear CC0 skies in the repo (v2/data/sky: clear_afternoon, sun 40.8 deg; golden_hour, sun 19.1 deg). In this page
 * each is decoded, and its luminance read along two columns (180 and 90 degrees of azimuth from the sun) at 1-80 degrees up, over
 * its value at 30 degrees. The app's sky.js draws the same profiles at the same sun elevations with the app's own LOOK. Asserts:
 *   1. the log-RMS error of the app's profiles against the photos' is <= MAX_LOG_ERR (single scattering alone: 0.34);
 *   2. at every sun and azimuth, the app's sky at 1 deg is at least MIN_LOW x its value at 6 deg (the photos: 0.87-1.10; single
 *      scattering: 0.51-0.60);
 *   3. the sky keeps its colour: blue / green and red / green at 10, 30 and 60 deg within MAX_TINT (log) of the photos' (a first
 *      try that added the sky's MEAN colour everywhere turned the sky at 30 deg grey-blue: blue / green 1.43 against 1.88);
 *   4. ...and at a low sun: the CC0 cirrus sky (sun 5.7 deg; its streaks are thin, so only its colour high up is used, at 60 and
 *      80 deg) against the app at that sun. The second form, which added the mean in proportion to the path's opacity, passed 1-3
 *      and turned this zenith grey (blue / green 1.19 against 1.72-1.86): an orange sky mean at a low sun.
 *   5. ...and after sunset: at 17:40 on 2026-12-17 (sun -2.2 deg) the sky toward the Lady Bird Lake camera's heading (north, 107 deg
 *      from the sun) is at 1 deg up at least MIN_DUSK x its value at 10 deg. Single scattering puts all the air near the ground in the
 *      earth's shadow and drew it black (0.001 x), a black band over the skyline at sunset; LOOK.MOMENT.SHADOW_FILL lights it from
 *      the sky above (0.3 x). No photo of that moment is in the repo: the bar is "not black", not a fit.
 *   6. the sky away from the sun is as bright, FOR ITS LIGHT, as a real one: radiance at 45-180 deg of azimuth from the sun and 3-85
 *      deg up, over the level sky's irradiance (cosine-weighted, upper half), against the same ratio in the two clear photos (their
 *      radiance; a ratio, so the WebP's scale cancels). Log-RMS error <= MAX_AWAY_ERR. Before (2026-12-17): 0.48, the model's halo
 *      round the sun twice too bright (ATM.G 0.8) and the sky away from it 1.6-2.3 x too dark, so the calibration to Light B's light
 *      left a dark slate sky looking north at any clock moment by day. ATM.G 0.75 + MULTI_SCATTER 0.2 + MULTI_HORIZON 1.5^8: 0.26.
 *   7. the city's lights (street lamps, lit windows) are on at that sunset: buildMoment's lightsK >= MIN_LIGHTS at 17:40 (sun -2.2 deg).
 *      On the sky's own night ramp (NIGHT.FROM_EL, full at -8 deg) they were 0 there; Austin's lamps switch on by photocell at sunset.
 *   8. at sundown on the visitor's slider (sun 0 deg at azimuth 245) the sky 0.5 deg over the skyline, toward the hero heading, keeps
 *      some blue: blue / green >= MIN_SUNDOWN_BG. Single scattering lights that air only with sunlight that crossed ~38 air masses
 *      (blue / green 0.01): a dark rust band over the skyline (2026-12-18); LOOK.MOMENT.SECOND_ORDER lights it from the whole sky (0.89).
 *      Again no photo of that moment: the bar is "not blue-less", not a fit.
 *   9. the sky at dusk has the colour of a real one: the CC0 blue_hour sky (Poly Haven qwantani_dusk_2, sun -4 deg) against the
 *      app's at sun -4, red / green and blue / green at 0-180 deg of azimuth from the sun and 3-85 deg up; log-RMS <= MAX_DUSK_TINT.
 *      With ozone at the reference's single wavelengths (680 / 550 / 440 nm) ozone took green and spared red, and the dusk sky was
 *      purple (zenith red / green 1.53 against the photo's 0.85, log-RMS 0.46): the slider's dusk lit the whole city plum
 *      (2026-12-18). LOOK.MOMENT.OZONE_RGB (red's ozone as a screen's red channel sees it, fitted): 0.28. VERIFY_OZONE=ref runs the old numbers
 *      (or a JSON list of three to try others).
 *      ...and its LIGHT has the shape of a real one: luminance at the same 25 points over its value at 90 deg / 30 deg up, log-RMS
 *      <= MAX_DUSK_SHAPE. A colour-only fit can pass by flooding the low sky: SHADOW_FILL 0.5 -> 2 fixed the blue missing toward the
 *      sun (3 deg up, blue / green 0.42 -> 0.81 against 0.96) and passed every colour test, but lit the earth's shadow away from the
 *      sun (3 deg up, 135-180 deg: 0.58 -> 1.10 against the photo's 0.46), the dark blue band a real dusk has over the opposite
 *      horizon (2026-12-18): shape 0.226 -> 0.384 (3: 0.443).
 *  10. no green sky on the visitor's slider: from sun 30 deg down to 1 deg (azimuth 245), at five headings and 0.5-15 deg up, green
 *      over the larger of red and blue <= MAX_GREEN. With LOOK.MOMENT.SECOND_ORDER only below 8 deg of sun, the slider's golden hour
 *      (sun 11) drew the sky over the skyline and the whole haze olive green (1.22; 2026-12-18). Steps 1-6 and 5 now draw the table
 *      with the app's own arguments (momentTableArgs): before, they left SECOND_ORDER out and measured a sky the app never drew.
 *      The fix (LOOK.MOMENT.SECOND_ORDER_DAY [1.75, 2] + MULTI_SCATTER 0.3 + MULTI_HORIZON 0 + OZONE_RGB green 2.1e-6, fitted jointly
 *      against steps 1-10): 1.09, and every step passes (the table before also failed step 4, the cirrus zenith 1.49 vs 1.86).
 * Loads no city: a blank page at the server with the app's import map. Runs on any renderer.
 */
import { chromium } from 'playwright-core';
import { launch, BASE } from './chrome.mjs';

// MAX_TINT: single scattering alone (mh 0) is off by up to 0.18 here (the photos are redder than the model at every sun, by ~0.1:
// their own white balance); the two greying faults recorded below were off by 0.27 and 0.41.
const MAX_AWAY_ERR = 0.3, MAX_LOG_ERR = 0.22, MIN_LOW = 0.8, MAX_TINT = 0.2, TINT_ELS = [10, 30, 60], MIN_DUSK = 0.15, MIN_LIGHTS = 0.5, MIN_SUNDOWN_BG = 0.3, MAX_DUSK_TINT = 0.38, MAX_DUSK_SHAPE = 0.3;
// MAX_GREEN: real clear skies hold green <= max(red, blue) (the CC0 skies here: <= 1.0). SECOND_ORDER only at sundown: 1.22 (the slider's
// golden hour an olive haze, 2026-12-18); at every sun height: 1.10. The rest (a faint band where the yellow low sky meets the blue one)
// is open: the limit stops it getting worse, it does not call it right.
const MAX_GREEN = 1.12;
const root = BASE.replace(/\/$/, '');
const browser = await launch(chromium, { maxMs: 300000 });
const page = await (await browser.newContext()).newPage();
const errs = []; page.on('pageerror', (e) => errs.push(e.message));
await page.route(`${root}/v2/__sky-horizon.html`, (r) => r.fulfill({ contentType: 'text/html', body:
  '<!doctype html><script type="importmap">{"imports":{"three":"./vendor/three/build/three.module.js"}}</script><body></body>' }));
await page.goto(`${root}/v2/__sky-horizon.html`, { waitUntil: 'load', timeout: 120000 });
const r = await page.evaluate(async ([TINT_ELS, ozoneRef]) => {
  const { skyTable, tableAt, setOzone, momentTableArgs } = await import('./sky.js');
  const { LOOK } = await import('./look.js');
  if (ozoneRef) LOOK.MOMENT.OZONE_RGB = ozoneRef === 'ref' ? null : JSON.parse(ozoneRef);
  setOzone(LOOK.MOMENT.OZONE_RGB);   // (buildMoment does this; steps 1-6 call skyTable directly, with the app's own arguments)
  const skies = (await (await fetch('./data/sky/skies.json')).json()).skies;
  const D = Math.PI / 180, ELS = [1, 3, 6, 10, 20, 30, 45, 60, 80], AZS = [180, 90];
  const f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const lumLin = (r, g, b) => 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  const Y = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  const out = [];
  for (const name of ['clear_afternoon', 'golden_hour', 'cirrus']) {
    const tintOnly = name === 'cirrus', tintEls = tintOnly ? [60, 80] : TINT_ELS;
    const s = skies[name];
    const img = new Image(); img.src = './data/sky/' + s.file; await img.decode();
    const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height;
    const cx = cv.getContext('2d'); cx.drawImage(img, 0, 0); const px = cx.getImageData(0, 0, cv.width, cv.height).data;
    const W = cv.width, H = cv.height;
    // the photo: median over 41 columns x 5 rows around each point (the image: upper half, horizon at the bottom row)
    const photo = (az, el) => {
      const u = (s.sun.u + az / 360) % 1, row = Math.round((1 - el / 90) * (H - 1)), v = [];
      for (let dx = -20; dx <= 20; dx++) for (let dy = -2; dy <= 2; dy++) {
        const x = ((Math.floor(u * W) + dx) % W + W) % W, y = Math.min(H - 1, Math.max(0, row + dy)), k = (y * W + x) * 4;
        v.push(lumLin(px[k], px[k + 1], px[k + 2]));
      }
      v.sort((a, b) => a - b); return v[v.length >> 1];
    };
    const photoTint = (az, el) => {   // [red / green, blue / green] of the median-luminance pixel's neighbourhood, linear
      const u = (s.sun.u + az / 360) % 1, row = Math.round((1 - el / 90) * (H - 1)), c = [[], [], []];
      for (let dx = -20; dx <= 20; dx++) for (let dy = -2; dy <= 2; dy++) {
        const x = ((Math.floor(u * W) + dx) % W + W) % W, y = Math.min(H - 1, Math.max(0, row + dy)), k = (y * W + x) * 4;
        for (let i = 0; i < 3; i++) c[i].push(f(px[k + i]));
      }
      const m = c.map((a) => { a.sort((p, q) => p - q); return a[a.length >> 1]; });
      return [m[0] / m[1], m[2] / m[1]];
    };
    const tab = skyTable(...momentTableArgs({}, LOOK, s.sun.el_deg));
    const appC = (az, el) => tableAt(tab, [Math.cos(el * D) * Math.cos(az * D), Math.sin(el * D), Math.cos(el * D) * Math.sin(az * D)], [1, 0]);
    const app = (az, el) => Y(appC(az, el));
    const appTint = (az, el) => { const c = appC(az, el); return [c[0] / c[1], c[2] / c[1]]; };
    if (!tintOnly) {   // 6. radiance over the level sky's irradiance (the image's rows: horizon at the bottom, zenith at the top)
      let Ep = 0, Ea = 0;
      for (let y = 0; y < H; y++) {
        const e = (1 - (y + 0.5) / H) * 90, w = Math.sin(e * D) * Math.cos(e * D);
        let row = 0; for (let x = 0; x < W; x++) { const k = (y * W + x) * 4; row += lumLin(px[k], px[k + 1], px[k + 2]); }
        Ep += (row / W) * w * (90 / H) * D * 2 * Math.PI;
      }
      for (let j = 0; j < 48; j++) { const e = 90 - ((j + 0.5) / 48) * 90, w = Math.sin(e * D) * Math.cos(e * D) * (Math.PI / 2 / 48) * (2 * Math.PI / 96);
        for (let i = 0; i < 96; i++) Ea += app(((i + 0.5) / 96) * 360, e) * w; }
      const away = [];
      for (const az of [45, 90, 135, 180]) for (const e of [3, 10, 20, 35, 60, 85]) away.push({ az, e, photo: (photo(az, e) + photo(-az, e)) / 2 / Ep, app: app(az, e) / Ea });
      out.push({ name, away });
    }
    for (const az of AZS) {
      const p30 = photo(az, 30), a30 = app(az, 30);
      out.push({ name, az, sunEl: s.sun.el_deg, tintOnly, photo: ELS.map((e) => photo(az, e) / p30), app: ELS.map((e) => app(az, e) / a30),
        tint: tintEls.map((e) => ({ el: e, photo: photoTint(az, e), app: appTint(az, e) })) });
    }
  }
  // 5. after sunset, toward the hero camera's heading
  const { sunPosition, austinToUtc, buildMoment } = await import('./sky.js');
  const sp = sunPosition(austinToUtc('2026-12-17T17:40'), 30.26832, -97.74572), b = (360 - 9.2) * D;
  const dt = skyTable(...momentTableArgs({}, LOOK, sp.el));
  const sunXZ = [Math.sin(sp.az * D), -Math.cos(sp.az * D)];
  const dusk = (el) => Y(tableAt(dt, [Math.sin(b) * Math.cos(el * D), Math.sin(el * D), -Math.cos(b) * Math.cos(el * D)], sunXZ));
  // 7. the city's lights at that sunset
  const lin = (c) => c.map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  const lightsK = buildMoment({ utcMs: austinToUtc('2026-12-17T17:40') }, LOOK, { lat: 30.26832, lon: -97.74572 }, lin).lightsK ?? 0;
  // 8. the slider's sundown, toward the hero heading
  const sd = buildMoment({ az: 245, el: 0 }, LOOK, { lat: 30.26832, lon: -97.74572 }, lin);
  const sdc = (el) => tableAt(sd.tab, [Math.sin(b) * Math.cos(el * D), Math.sin(el * D), -Math.cos(b) * Math.cos(el * D)], sd.sunXZ);
  const sundown = { bg: sdc(0.5)[2] / sdc(0.5)[1], low: Y(sdc(0.5)) / Y(sdc(6)) };
  // 9. dusk against the CC0 blue hour (sun -4 deg; its sun is below the horizon: the glow's column is the sun's azimuth)
  const bh = skies.blue_hour, bm = buildMoment({ az: 0, el: bh.glow.sun_el_deg }, LOOK, { lat: 30.26832, lon: -97.74572 }, lin);
  const im = new Image(); im.src = './data/sky/' + bh.file; await im.decode();
  const cv = document.createElement('canvas'); cv.width = im.width; cv.height = im.height;
  const cx = cv.getContext('2d'); cx.drawImage(im, 0, 0); const px = cx.getImageData(0, 0, cv.width, cv.height).data;
  const tint = [];
  for (const az of [0, 45, 90, 135, 180]) for (const el of [3, 10, 30, 60, 85]) {
    const u = (bh.glow.u + az / 360) % 1, row = Math.round((1 - el / 90) * (cv.height - 1)), c = [[], [], []];
    for (let dx = -12; dx <= 12; dx++) for (let dy = -4; dy <= 4; dy++) {
      const x = ((Math.floor(u * cv.width) + dx) % cv.width + cv.width) % cv.width, y = Math.min(cv.height - 1, Math.max(0, row + dy)), k = (y * cv.width + x) * 4;
      for (let i = 0; i < 3; i++) c[i].push(f(px[k + i]));
    }
    const p = c.map((a) => { a.sort((x, y) => x - y); return a[a.length >> 1]; });
    const a = tableAt(bm.tab, [Math.sin(az * D) * Math.cos(el * D), Math.sin(el * D), -Math.cos(az * D) * Math.cos(el * D)], bm.sunXZ);
    tint.push({ az, el, py: Y(p), ay: Y(a), photo: [p[0] / p[1], p[2] / p[1]], app: [a[0] / a[1], a[2] / a[1]] });
  }
  // 10. no green sky on the slider's way down (sun 30 -> 1 deg at azimuth 245), any heading, 0.5-15 deg up
  let green = { g: 0 };
  for (const el0 of [30, 22, 16, 11, 8, 5, 3, 1]) {
    const m = buildMoment({ az: 245, el: el0 }, LOOK, { lat: 30.26832, lon: -97.74572 }, lin);
    for (const head of [-9.2, 30, 90, 150, 200]) for (const el of [0.5, 1, 3, 6, 10, 15]) {
      const c = tableAt(m.tab, [Math.sin(head * D) * Math.cos(el * D), Math.sin(el * D), -Math.cos(head * D) * Math.cos(el * D)], m.sunXZ);
      const g = c[1] / Math.max(c[0], c[2]); if (g > green.g) green = { g, sun: el0, head, el };
    }
  }
  return { out, ELS, mh: LOOK.MOMENT.MULTI_HORIZON, mhp: LOOK.MOMENT.MULTI_HORIZON_POW, dusk: { el: sp.el, r: dusk(1) / dusk(10) }, lightsK, sundown, tint, green, ozone: LOOK.MOMENT.OZONE_RGB };
}, [TINT_ELS, process.env.VERIFY_OZONE || null]);
await browser.close();

let e2 = 0, n = 0, a2 = 0, an = 0; const fails = [];
for (const o of r.out) {
  if (o.away) {
    for (const p of o.away) { const d = Math.log(p.app / p.photo); a2 += d * d; an++; }
    console.log(`${o.name}, the sky away from the sun over its light (135 deg; 3..85 deg up): photo ${o.away.filter((p) => p.az === 135).map((p) => p.photo.toFixed(3)).join(' ')} | app ${o.away.filter((p) => p.az === 135).map((p) => p.app.toFixed(3)).join(' ')}`);
    continue;
  }
  o.photo.forEach((p, i) => { if (r.ELS[i] === 30 || o.tintOnly) return; const d = Math.log(o.app[i] / p); e2 += d * d; n++; });
  const low = o.app[r.ELS.indexOf(1)] / o.app[r.ELS.indexOf(6)];
  console.log(`${o.name} (sun ${o.sunEl.toFixed(1)}), ${o.az} deg from the sun: photo ${o.photo.map((v) => v.toFixed(2)).join(' ')} | app ${o.app.map((v) => v.toFixed(2)).join(' ')} | app 1/6 deg ${low.toFixed(2)}`);
  for (const t of o.tint) for (let i = 0; i < 2; i++) {
    const d = Math.log(t.app[i] / t.photo[i]);
    if (!(Math.abs(d) <= MAX_TINT)) fails.push(`${o.name} ${o.az} deg, ${t.el} deg up: ${i ? 'blue' : 'red'} / green ${t.app[i].toFixed(2)} vs the photo's ${t.photo[i].toFixed(2)} (log ${d.toFixed(2)}, limit ${MAX_TINT})`);
  }
  console.log('   tint (r/g, b/g) photo vs app: ' + o.tint.map((t) => `${t.el}: ${t.photo.map((v) => v.toFixed(2)).join(',')} vs ${t.app.map((v) => v.toFixed(2)).join(',')}`).join('  '));
  if (!o.tintOnly && !(low >= MIN_LOW)) fails.push(`${o.name} ${o.az} deg: the app's sky at 1 deg is ${low.toFixed(2)} x its value at 6 deg (< ${MIN_LOW}): it darkens toward the horizon`);
}
console.log(`after sunset (sun ${r.dusk.el.toFixed(1)} deg), toward the hero heading: 1 deg / 10 deg = ${r.dusk.r.toFixed(3)}`);
if (!(r.dusk.r >= MIN_DUSK)) fails.push(`after sunset the sky at 1 deg is ${r.dusk.r.toFixed(3)} x its value at 10 deg (< ${MIN_DUSK}): a black band over the skyline`);
console.log(`the city's lights at 17:40 (sun ${r.dusk.el.toFixed(1)} deg): lightsK ${r.lightsK.toFixed(2)} (at least ${MIN_LIGHTS})`);
if (!(r.lightsK >= MIN_LIGHTS)) fails.push(`at sunset the street lamps and windows are ${r.lightsK.toFixed(2)} on (< ${MIN_LIGHTS}): the city dark at dusk`);
console.log(`sundown (sun 0 deg), 0.5 deg over the skyline toward the hero heading: blue / green ${r.sundown.bg.toFixed(2)} (at least ${MIN_SUNDOWN_BG}), 0.5 / 6 deg ${r.sundown.low.toFixed(2)}`);
if (!(r.sundown.bg >= MIN_SUNDOWN_BG)) fails.push(`at sundown the sky over the skyline has blue / green ${r.sundown.bg.toFixed(2)} (< ${MIN_SUNDOWN_BG}): a dark rust band`);
{
  let t2 = 0; for (const t of r.tint) for (let i = 0; i < 2; i++) t2 += Math.log(t.app[i] / t.photo[i]) ** 2;
  const tErr = Math.sqrt(t2 / (2 * r.tint.length)), z = r.tint.find((t) => t.az === 0 && t.el === 85);
  console.log(`dusk (sun -4 deg) against the CC0 blue hour: tint log-RMS ${tErr.toFixed(3)} (limit ${MAX_DUSK_TINT}); zenith r/g, b/g app ${z.app.map((v) => v.toFixed(2)).join(',')} photo ${z.photo.map((v) => v.toFixed(2)).join(',')}; ozone ${JSON.stringify(r.ozone)}`);
  const ref = r.tint.find((t) => t.az === 90 && t.el === 30);
  let s2 = 0; for (const t of r.tint) s2 += Math.log((t.ay / ref.ay) / (t.py / ref.py)) ** 2;
  const sErr = Math.sqrt(s2 / r.tint.length), away = r.tint.filter((t) => t.el === 3 && t.az >= 135);
  console.log(`dusk (sun -4 deg) against the CC0 blue hour: luminance shape log-RMS ${sErr.toFixed(3)} (limit ${MAX_DUSK_SHAPE}); 3 deg up, 135-180 deg from the sun: app ${away.map((t) => (t.ay / ref.ay).toFixed(2)).join(',')} photo ${away.map((t) => (t.py / ref.py).toFixed(2)).join(',')}`);
  if (!(sErr <= MAX_DUSK_SHAPE)) fails.push(`the dusk sky's light is off a real blue hour's shape: log-RMS ${sErr.toFixed(3)} > ${MAX_DUSK_SHAPE} (3 deg up away from the sun ${away.map((t) => (t.ay / ref.ay).toFixed(2)).join(',')} vs ${away.map((t) => (t.py / ref.py).toFixed(2)).join(',')}: the earth's shadow lit)`);
  if (!(tErr <= MAX_DUSK_TINT)) fails.push(`the dusk sky's colour is off a real blue hour: log-RMS ${tErr.toFixed(3)} > ${MAX_DUSK_TINT} (zenith r/g ${z.app[0].toFixed(2)} vs ${z.photo[0].toFixed(2)}: a purple dusk)`);
}
console.log(`the greenest sky on the slider's way down: green / max(red, blue) ${r.green.g.toFixed(3)} at sun ${r.green.sun} deg, heading ${r.green.head}, ${r.green.el} deg up (limit ${MAX_GREEN}; the CC0 skies <= 1.0)`);
if (!(r.green.g <= MAX_GREEN)) fails.push(`a green sky on the slider: green / max(red, blue) ${r.green.g.toFixed(3)} > ${MAX_GREEN} at sun ${r.green.sun} deg, heading ${r.green.head}, ${r.green.el} deg up (an olive golden hour)`);
const err = Math.sqrt(e2 / n), awayErr = Math.sqrt(a2 / an);
console.log(`the sky away from the sun, over its light: log-RMS error ${awayErr.toFixed(3)} over ${an} points (limit ${MAX_AWAY_ERR})`);
if (!(awayErr <= MAX_AWAY_ERR)) fails.push(`the sky away from the sun is off for its light: log-RMS ${awayErr.toFixed(3)} > ${MAX_AWAY_ERR} (a slate sky looking away from the sun at a clock moment)`);
if (!(err <= MAX_LOG_ERR)) fails.push(`log-RMS error against the photos ${err.toFixed(3)} > ${MAX_LOG_ERR}`);
if (errs.length) fails.push('page errors: ' + errs.slice(0, 3).join(' | '));
console.log(`MULTI_HORIZON ${r.mh} ^ ${r.mhp}: log-RMS error ${err.toFixed(3)} over ${n} points`);
console.log(fails.length ? 'FAIL\n  ' + fails.join('\n  ') : 'PASS');
process.exit(fails.length ? 1 : 0);
