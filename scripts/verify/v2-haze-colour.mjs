/**
 * v2-haze-colour.mjs - the haze is the sky's colour, encoded for the screen ONCE.
 *
 *   VERIFY_URL=http://127.0.0.1:8099 node scripts/verify/v2-haze-colour.mjs [out dir for pictures]
 *
 * Why: three.js (r186) hands a material's `fogColor` over already in the program's output colour space (sRGB on the screen,
 * linear in a render target), and main.js's fog_fragment encoded it a second time. On the screen path, i.e. the owner's monitor at
 * one canvas pixel per CSS pixel, every hazed thing came out paler than the sky it melts into, and the far ground drew a white line
 * above the horizon (measured 2026-12-16 at the Lady Bird Lake camera, 2560 x 1300: sky just above 190,210,226, ground just below
 * 221,231,239).
 *
 * At the Lady Bird Lake camera, on the canvas the page draws to the screen, a black card facing the camera at 15.5 km (where the
 * haze is exactly 1, so the card's pixel is the haze colour and nothing else):
 *   1. with the fog colour set to 0.5 grey the card must be the tone-mapped, once-encoded 0.5 (188 of 255), within TOL. The double
 *      encoding gives 223.
 *   2. with the app's own fog colour the card must be the sky just above the horizon (the dome's horizon stop), per channel, within
 *      SEAM: that is the colour the far city and ground fade into.
 *   3. step 2 again at a clock moment just after sunset (?moment=2026-12-17T17:40, sun -2 deg). There the camera's auto-exposure is
 *      about x17, and the double encoding drew a glowing pink line on the horizon under a dark sky (215 against 56, 2026-12-17);
 *      by day (exposure ~1) the same fault is only a pale band, so a day-only check passes far too easily.
 * Fails on the old shader: V2_QUERY=hazeenc=0 node scripts/verify/v2-haze-colour.mjs
 * Runs on any renderer (it reads colours, not speed).
 */
import fs from 'node:fs';
import { chromium } from 'playwright-core';
import { launch, BASE } from './chrome.mjs';

// DUSK_SEAM: the haze is the sky at LOOK.MOMENT.REAL.FOG_SINE (1.15 deg up) and just after sunset the sky darkens steeply toward the
// horizon (in the earth's shadow: 0.0028 at 1 deg, 0.0024 at 0.2 deg), a smooth step of ~9 of 255 in red, not a line; the double
// encoding there is 161
const LIM = { TOL: +(process.env.HAZE_TOL || 3), SEAM: +(process.env.HAZE_SEAM || 3), DUSK_SEAM: +(process.env.HAZE_DUSK_SEAM || 12) };
const HERO = { center: [-97.74572, 30.26832], zoom: 15.57, pitch: 81.6, bearing: -9.2 };   // the Lady Bird Lake shot
const OUT = process.argv[2] || '';
if (OUT) fs.mkdirSync(OUT, { recursive: true });
const DUSK = '2026-12-17T17:40';
const browser = await launch(chromium, { maxMs: 1500000 });
const errs = [];
let fail = 0;
const check = (ok, msg) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${msg}`); if (!ok) fail++; };
for (const moment of ['', DUSK]) {
const page = await (await browser.newContext({ viewport: { width: 900, height: 560 }, deviceScaleFactor: 1 })).newPage();
page.on('pageerror', (e) => errs.push(e.message));
await page.goto(`${BASE.replace(/\/$/, '')}/v2/?intro=0&fade=0&adapt=0&steady=0${moment ? '&moment=' + moment : ''}${process.env.V2_QUERY ? '&' + process.env.V2_QUERY : ''}`, { waitUntil: 'load', timeout: 180000 });
await page.waitForFunction(() => window.__v2 && window.__v2.ready, null, { timeout: 600000 });
await page.evaluate(() => window.__v2.ready);
await page.evaluate((h) => window.__v2.map.jumpTo(h), HERO);
await page.waitForTimeout(1500);

const r = await page.evaluate(async (keep) => {
  const v = window.__v2, T = v.THREE, R = v.renderer, gl = R.getContext(), cam = v.camera, s = v.scene;
  const W = R.domElement.width, H = R.domElement.height, cw = R.domElement.clientWidth, ch = R.domElement.clientHeight;
  if (R.getRenderTarget()) return { error: 'the page draws into a render target, not the screen' };
  // a black card facing the camera at 15.5 km (past LOOK.HAZE_EDGE_M[1], so the haze is exactly 1 on it): its pixel IS the haze colour
  const card = new T.Mesh(new T.PlaneGeometry(6000, 6000), new T.MeshBasicMaterial({ color: 0x000000, depthTest: false, depthWrite: false }));
  card.position.copy(cam.position).add(cam.getWorldDirection(new T.Vector3()).multiplyScalar(15500)); card.quaternion.copy(cam.quaternion);
  card.renderOrder = 1e6; card.frustumCulled = false;
  // the sky just above the true horizon, centre column (the dome's horizon stop: the colour the haze must meet)
  let hz = 0; for (let y = 0; y < ch; y++) { const d = new T.Vector3(0, -(y / ch) * 2 + 1, 0.5).unproject(cam).sub(cam.position).normalize(); if (d.y < 0) { hz = y; break; } }
  const px = new Uint8Array(4);
  const at = (x, y) => { gl.readPixels(Math.round(x * W / cw), H - 1 - Math.round(y * H / ch), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return [px[0], px[1], px[2]]; };
  const was = s.fog.color.clone();
  R.render(s, cam); const sky = at(cw / 2, hz - 3);
  const shot = keep ? R.domElement.toDataURL('image/png') : null;
  s.add(card);
  R.render(s, cam); const own = at(cw / 2, ch / 2);
  s.fog.color.setRGB(0.5, 0.5, 0.5); R.render(s, cam); const grey = at(cw / 2, ch / 2);
  s.remove(card); card.geometry.dispose(); card.material.dispose(); s.fog.color.copy(was); R.render(s, cam);
  // the expected grey: 0.5 through the page's own tone map (LOOK 'standard' is the identity below its shoulder) and one sRGB encoding
  const enc = (a) => 255 * (a <= 0.0031308 ? a * 12.92 : 1.055 * Math.pow(a, 1 / 2.4) - 0.055);
  return { hz, sky, own, grey, expect: +enc(0.5 * R.toneMappingExposure).toFixed(1), shot, camY: +cam.position.y.toFixed(0) };
}, !!OUT);
if (r.error) { console.log('FAIL', r.error); process.exit(1); }
if (OUT && r.shot) fs.writeFileSync(`${OUT}/haze-hero${moment ? '-dusk' : ''}.png`, Buffer.from(r.shot.split(',')[1], 'base64'));
const greyErr = Math.max(...r.grey.map((c) => Math.abs(c - r.expect)));
const ref = r.sky;
const seam = Math.max(...r.own.map((c, i) => Math.abs(c - ref[i])));
console.log(JSON.stringify({ moment: moment || 'default', horizonRow: r.hz, camY: r.camY, sky: r.sky, haze: r.own, grey: r.grey, expect: r.expect }));
// (at dusk the 0.5 grey x the exposure is past the tone map's shoulder, so only the seam is checked there)
if (!moment) check(greyErr <= LIM.TOL, `a 0.5 grey haze draws as ${r.grey.join(',')} at 15.5 km, once-encoded is ${r.expect} (worst channel off by ${greyErr.toFixed(1)}, limit ${LIM.TOL})`);
const lim = moment ? LIM.DUSK_SEAM : LIM.SEAM;
check(seam <= lim, `${moment ? 'at ' + moment + ' ' : ''}the haze at 15.5 km ${r.own.join(',')} against the sky just above the horizon ${ref.join(',')}: step ${seam.toFixed(1)} (limit ${lim})`);
await page.context().close();
}
if (errs.length) console.log('page errors:', errs.slice(0, 3).join(' | '));
await browser.close();
process.exit(fail ? 1 : 0);
