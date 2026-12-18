/**
 * v2-tower-flood.mjs - at night the UT Tower is floodlit burnt orange as in the photographs, and by day it is not.
 *
 *   VERIFY_GL=hardware VERIFY_URL=http://127.0.0.1:8099 node scripts/verify/v2-tower-flood.mjs   (SwiftShader takes over 10 minutes)
 *   (VERIFY_QUERY='towerlight=off' = no floodlights: step 1 fails)
 *
 * 2026-12-18: in v2 the Tower stood dark at night (the old app floodlit it: js/tower.js THE FLOODLIGHTING). The rule
 * (LOOK.MOMENT.NIGHT.TOWER_FLOOD, main.js floodTower) washes the Tower's own surfaces from each setback, by height. Its levels were
 * fitted to two Wikimedia Commons photographs (UT-Tower-BurntOrange.jpg, UT_tower_lit_entirely_in_orange.jpg): the shaft wall is a
 * near-pure red (screen G/R 0.03-0.2) that falls about 4x in screen red from the Main Building's roof to the cornice (251 -> 62 in
 * the wider photograph), the observation deck is orange-yellow (253, 93, 1), the belfry and cap red-orange (236, 19-45, 1-2).
 * This app's night light on stone (49, 48, 65) stays under the wash, so the top of the shaft cannot fall as far as the photograph's.
 * Measured the same day at this camera: shaft z 29 (221, 63, 71), z 66 (97, 54, 70), deck (228, 114, 66); the first cut, the old
 * app's levels unchanged, drew a pale peach shaft that fell only 1.3x (179, 103, 73 -> 135, 82, 71).
 *
 * Asserts (one page, ?intro=0&tod=1, the Tower's south face from 260 m, 960 x 675 at ratio 1 (the software renderer of a check)):
 *   1. night, shaft at z 30: red (R > 170, R > 2.5 G, R > 2 B);
 *   2. night, the shaft falls with height: R(z 30) >= 1.6 x R(z 62);
 *   3. night, the deck (z 73) is yellower than the shaft: G/R there > 1.5 x G/R at z 30;
 *   4. day (setTimeOfDay(0), same page): the shaft at z 30 is not red (R < 1.4 G);
 *   5. no page errors.
 */
import { chromium } from 'playwright-core';
import { launch, BASE } from './chrome.mjs';

const browser = await launch(chromium, { maxMs: 600000 });
const q = process.env.VERIFY_QUERY ? '&' + process.env.VERIFY_QUERY.replace(/^[?&]/, '') : '';
const ctx = await browser.newContext({ viewport: { width: 960, height: 675 }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
const errs = []; page.on('pageerror', (e) => errs.push(e.message));
await page.goto(`${BASE.replace(/\/$/, '')}/v2/?intro=0&tod=1${q}`, { waitUntil: 'load', timeout: 300000 });
console.log(await page.evaluate(() => location.search));
await page.waitForFunction(() => window.__v2 && window.__v2.ready, null, { timeout: 600000 });
await page.evaluate(() => window.__v2.ready);
await page.evaluate(() => window.cancelGraphicsAutoDetect && window.cancelGraphicsAutoDetect());
// bring the Tower's tile in (the campus camera), then wait for its box (found from the tile's geometry when it is lit)
await page.evaluate(() => window.__v2.map.jumpTo({ center: [-97.7394, 30.2858], zoom: 17.2, pitch: 70, bearing: 0 }));
for (let i = 0; i < 60; i++) {
  await page.waitForTimeout(500);
  const s = await page.evaluate(() => { const t = window.__v2.tiles(), w = window.__v2.tower(); return (!t || (!t.loading && !t.wanting)) && w && w.box; });
  if (s && i > 4) break;
}
const box = await page.evaluate(() => window.__v2.tower() && window.__v2.tower().box);
// with ?towerlight=off there is no box: stand where it would be (the Tower's centre, measured 2026-12-18)
const B = box || [-15.31, -38.12, 6.63, -16.16];
const cx = (B[0] + B[2]) / 2, cz = (B[1] + B[3]) / 2;
await page.evaluate(([cx, cz]) => window.__v2.placeCamera({ target: [cx, 58, cz], distance: 260, polarDeg: 84, azimuthDeg: 0 }), [cx, cz]);
const ZS = [30, 62, 73];
const read = async (tag) => {
  await page.evaluate(() => window.__v2.redraw());
  await page.evaluate(() => new Promise((res) => { let k = 0; const f = () => (++k >= 30 ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); }));
  const png = await page.screenshot({ type: 'png', timeout: 180000 });
  if (process.env.SHOT) (await import('node:fs')).writeFileSync(`${process.env.SHOT}-${tag}.png`, png);
  return page.evaluate(async ([b64, cx, z, ZS]) => {
    const V = window.__v2, img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d'); g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data;
    return ZS.map((y) => {
      const v = new V.THREE.Vector3(cx, y, z).project(V.camera), px = Math.round((v.x + 1) / 2 * c.width), py = Math.round((1 - v.y) / 2 * c.height);
      // the wall between the windows: of a band 5 rows x 80 columns on the face's centre line, the pixel at the 75th percentile of red
      const s = [];
      for (let yy = py - 2; yy <= py + 2; yy++) for (let xx = px - 40; xx < px + 40; xx++) { const i = (yy * c.width + xx) * 4; s.push([d[i], d[i + 1], d[i + 2]]); }
      s.sort((a, b) => a[0] - b[0]);
      return { z: y, px, py, rgb: s[Math.floor(s.length * 0.75)] };
    });
  }, [png.toString('base64'), cx, B[3] - 1, ZS]);
};
const night = await read('night');
await page.evaluate(() => window.__v2.setTimeOfDay(0));
await page.waitForTimeout(8000);
const day = await read('day');
await browser.close();
console.log(JSON.stringify({ box, night, day, errs }));
const fails = [], [n30, n62, n73] = night.map((p) => p.rgb), d30 = day[0].rgb;
if (!(n30[0] > 170 && n30[0] > 2.5 * n30[1] && n30[0] > 2 * n30[2])) fails.push(`1. night shaft z 30 ${n30} is not floodlit red (want R > 170, R > 2.5 G, R > 2 B)`);
if (!(n30[0] >= 1.6 * n62[0])) fails.push(`2. night shaft R z 30 ${n30[0]} vs z 62 ${n62[0]}: falls ${(n30[0] / n62[0]).toFixed(2)}x (want >= 1.6x)`);
if (!(n73[1] / n73[0] > 1.5 * n30[1] / n30[0])) fails.push(`3. night deck ${n73} not yellower than the shaft ${n30}`);
if (!(d30[0] < 1.4 * d30[1])) fails.push(`4. day shaft z 30 ${d30} is red (want R < 1.4 G)`);
if (errs.length) fails.push(`5. page errors: ${errs.slice(0, 3).join(' | ')}`);
console.log(fails.length ? 'FAIL\n  ' + fails.join('\n  ') : 'PASS v2-tower-flood');
process.exit(fails.length ? 1 : 0);
