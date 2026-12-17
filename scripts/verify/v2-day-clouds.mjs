/**
 * v2-day-clouds.mjs - the default sky's clouds (?clouds=COVER, LOOK.DAY_CLOUDS) show, and a lit cloud is white, not a grey patch.
 *
 *   VERIFY_URL=http://127.0.0.1:8099 node scripts/verify/v2-day-clouds.mjs [out dir for pictures]
 *
 * Why: v2's default sky (Light B) had no clouds, and the only cloud layer in the app (a moment's, ?moment=) drew, from the Lady Bird
 * Lake camera, upright bars where its plane was clamped near the horizon and clouds a little darker than the sky beside them (they are
 * lit in units of Light B's sun's GREEN = 1, while the dome and the city are drawn in the sun's real strength, ~18). 2026-12-16.
 *
 * At the Lady Bird Lake camera, the sky dome drawn alone (every other layer hidden) with ?clouds=COVER, in the top SKY_BAND of the
 * frame (all sky at that camera):
 *   1. the share of pixels where the clouds make the sky at least 20 brighter (cloud off -> on, same frame) is at least SHARE;
 *   2. the brightest tenth of those pixels is white: mean channel at least WHITE and max - min channel at most TINT.
 * Fails on main (no cloud layer: the share is 0). Fails on the clouds lit as a moment's are (about 0.1 of the white lambert level):
 *   V2_QUERY=cloudlit=0.1 node scripts/verify/v2-day-clouds.mjs
 * Runs on any renderer (it reads colours, not speed).
 */
import fs from 'node:fs';
import { chromium } from 'playwright-core';
import { launch, BASE } from './chrome.mjs';

const COVER = +(process.env.CLOUDS_COVER || 0.3);
const LIM = { SHARE: +(process.env.CLOUDS_SHARE || 0.1), WHITE: +(process.env.CLOUDS_WHITE || 225), TINT: +(process.env.CLOUDS_TINT || 30), SKY_BAND: 0.28 };
const HERO = { center: [-97.74572, 30.26832], zoom: 15.57, pitch: 81.6, bearing: -9.2 };   // the Lady Bird Lake shot
const OUT = process.argv[2] || '';
if (OUT) fs.mkdirSync(OUT, { recursive: true });
const W = 1280, H = 650;
const browser = await launch(chromium, { maxMs: 900000 });
const page = await (await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 })).newPage();
const errs = []; page.on('pageerror', (e) => errs.push(e.message));
await page.goto(`${BASE.replace(/\/$/, '')}/v2/?intro=0&fade=0&adapt=0&steady=0&clouds=${COVER}${process.env.V2_QUERY ? '&' + process.env.V2_QUERY : ''}`, { waitUntil: 'load', timeout: 180000 });
await page.waitForFunction(() => window.__v2 && window.__v2.ready, null, { timeout: 600000 });
await page.evaluate(() => window.__v2.ready);
await page.evaluate(() => window.cancelGraphicsAutoDetect && window.cancelGraphicsAutoDetect());
await page.evaluate((h) => window.__v2.map.jumpTo(h), HERO);
await page.waitForTimeout(1500);

const r = await page.evaluate(({ band }) => {
  const v = window.__v2, R = v.renderer, gl = R.getContext(), s = v.scene;
  const dome = s.children.find((o) => o.renderOrder === -10 && o.material && /sky/.test(o.material.name));
  if (!dome) return { error: 'no sky dome found' };
  const u = dome.material.uniforms.sB;
  if (!u) return { error: 'the default sky has no cloud layer (uniform sB)' };
  const vis = s.children.map((o) => o.visible);
  s.children.forEach((o) => { o.visible = o === dome; });
  const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, rows = Math.floor(h * band);
  const grab = () => { R.render(s, v.camera); const px = new Uint8Array(w * rows * 4); gl.readPixels(0, h - rows, w, rows, gl.RGBA, gl.UNSIGNED_BYTE, px); return px; };
  const cover = u.value.w;
  const on = grab(); u.value.w = 0; const off = grab(); u.value.w = cover;
  s.children.forEach((o, i) => { o.visible = vis[i]; });
  const lit = [];
  let n = 0;
  for (let i = 0; i < on.length; i += 4) {
    n++;
    const d = (on[i] + on[i + 1] + on[i + 2] - off[i] - off[i + 1] - off[i + 2]) / 3;
    if (d >= 20) lit.push([on[i], on[i + 1], on[i + 2]]);
  }
  lit.sort((a, b) => (b[0] + b[1] + b[2]) - (a[0] + a[1] + a[2]));
  const top = lit.slice(0, Math.max(1, Math.floor(lit.length / 10)));
  const mean = top.reduce((a, c) => a + (c[0] + c[1] + c[2]) / 3, 0) / top.length;
  const tint = top.reduce((a, c) => a + Math.max(...c) - Math.min(...c), 0) / top.length;
  return { share: lit.length / n, white: lit.length ? mean : 0, tint: lit.length ? tint : 255, cover };
}, { band: LIM.SKY_BAND });

if (OUT) await page.screenshot({ path: `${OUT}/v2-day-clouds-hero.png` });
await browser.close();
if (r.error) { console.log('FAIL', r.error); process.exit(1); }
const fails = [];
if (!(r.share >= LIM.SHARE)) fails.push(`cloud share ${r.share.toFixed(3)} < ${LIM.SHARE}`);
if (!(r.white >= LIM.WHITE)) fails.push(`brightest clouds ${r.white.toFixed(1)} < ${LIM.WHITE} (grey, not white)`);
if (!(r.tint <= LIM.TINT)) fails.push(`brightest clouds tinted ${r.tint.toFixed(1)} > ${LIM.TINT}`);
console.log(JSON.stringify({ ...r, share: +r.share.toFixed(3), white: +r.white.toFixed(1), tint: +r.tint.toFixed(1), errors: errs.slice(0, 3) }));
if (errs.length) fails.push('page errors: ' + errs.slice(0, 3).join(' | '));
console.log(fails.length ? 'FAIL ' + fails.join('; ') : 'PASS');
process.exit(fails.length ? 1 : 0);
