/**
 * v2-horizon-seam.mjs - the ground's far edge melts into the sky: no bright line where the ground meets the sky.
 *
 *   VERIFY_URL=http://127.0.0.1:8099 node scripts/verify/v2-horizon-seam.mjs
 *   (VERIFY_QUERY='?hazefix=0' = the old reading of the haze colour: it fails)
 *
 * 2026-12-17: at his dusk photo's moment (IMG_1855) the Lady Bird Lake camera showed a glowing white line where the ground meets the
 * sky (2560 x 1300: the sky 146,130,154 of 255, the ground's far edge 245,229,254). Cause: three.js hands every lit material the fog
 * colour already in the OUTPUT colour space (sRGB on the screen: getUnlitUniformColorSpace), and main.js's haze read it as light,
 * then tone mapped and encoded it a second time. A dusk haze of 2.2e-5 arrived as 2.9e-4 (x 12.9, the sRGB curve's slope near 0).
 * At noon the same fault drew the far ground paler than the dome (190,210,226 against 221,231,239). main.js now decodes it.
 *
 * Asserts, per moment (his dusk photo IMG_1855, and the default day), at the Lady Bird Lake camera, 640 x 360:
 *   with only the sky dome and the plain ground plane drawn, in 9 columns, the first row that differs from the dome drawn alone (the
 *   ground's far edge, fully hazed there; the rows below it are nearer ground) is within SEAM_MAX of the dome (median of the columns).
 */
import { chromium } from 'playwright-core';
import { launch, BASE } from './chrome.mjs';

const SEAM_MAX = 15;   // of 255, the largest channel difference; measured 6-7 with the fix, 93 at dusk and 31 at noon without (640 x 360)
const browser = await launch(chromium, { maxMs: 900000 });
const q = process.env.VERIFY_QUERY ? '&' + process.env.VERIFY_QUERY.replace(/^\?/, '') : '';
const HERO = { center: [-97.74572, 30.26832], zoom: 15.57, pitch: 81.6, bearing: -9.2 };
const run = async (extra) => {
  const ctx = await browser.newContext({ viewport: { width: 640, height: 360 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  await page.goto(`${BASE.replace(/\/$/, '')}/v2/?intro=0${extra}${q}`, { waitUntil: 'load', timeout: 300000 });
  await page.waitForFunction(() => window.__v2 && window.__v2.ready, null, { timeout: 600000 });
  await page.evaluate(() => window.__v2.ready);
  await page.evaluate(() => window.cancelGraphicsAutoDetect && window.cancelGraphicsAutoDetect());
  await page.evaluate((h) => window.__v2.map.jumpTo(h), HERO);
  await page.evaluate(() => new Promise((res) => { let k = 0; const f = () => (++k >= 20 ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); }));
  const r = await page.evaluate(() => {
    const V = window.__v2, R = V.renderer, gl = R.getContext(), S = V.scene, W = gl.drawingBufferWidth, H = gl.drawingBufferHeight;
    const grab = () => { R.setRenderTarget(null); R.render(S, V.camera); const b = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, b); return b; };
    // Only the sky dome and the plain ground plane (a lit material with the haze, as every lit surface): its far edge is then the
    // first row in every column that is not sky, with no tower or tile in front of it.
    const shown = S.children.map((o) => o.visible), dome = S.children.find((o) => o.material && /sky/.test(o.material.name || ''));
    const ground = S.children.find((o) => o.isMesh && o.geometry && o.geometry.parameters && o.geometry.parameters.width > 30000);
    S.children.forEach((o) => { if (o !== dome && o !== ground && !o.isLight) o.visible = false; });
    const full = grab();
    if (ground) ground.visible = false;
    const sky = grab();
    S.children.forEach((o, i) => { o.visible = shown[i]; });
    V.redraw();
    const at = (b, x, y) => { const i = ((H - 1 - y) * W + x) * 4; return [b[i], b[i + 1], b[i + 2]]; };
    const cols = [];
    for (let k = 1; k <= 9; k++) {
      const x = Math.round((k / 10) * W);
      let y = 0;
      while (y < H - 3 && Math.max(...at(full, x, y).map((v, c) => Math.abs(v - at(sky, x, y)[c]))) <= 2) y++;
      let d = 0;
      for (let j = y; j < y + 1; j++) d = Math.max(d, ...at(full, x, j).map((v, c) => Math.abs(v - at(sky, x, j)[c])));
      cols.push({ x, y, d, edge: at(full, x, y).join(','), sky: at(sky, x, y).join(',') });
    }
    return { dome: !!dome && !!ground, cols };
  });
  await ctx.close();
  const ds = r.cols.map((c) => c.d).sort((a, b) => a - b);
  return { dome: r.dome, median: ds[4], cols: r.cols, errs };
};
const dusk = await run('&moment=IMG_1855'), day = await run('');
for (const [n, r] of [['IMG_1855', dusk], ['day', day]]) console.log(n, 'median seam', r.median, 'of 255;', r.cols.map((c) => `x${c.x} y${c.y} ${c.edge} vs ${c.sky} (${c.d})`).join(' | '));
await browser.close();
const fails = [];
for (const [n, r] of [['IMG_1855', dusk], ['day', day]]) {
  if (!r.dome) fails.push(`${n}: no sky dome or ground plane found in the scene`);
  else if (!(r.median <= SEAM_MAX)) fails.push(`${n}: the ground's far edge differs from the sky behind it by ${r.median} of 255 (median of 9 columns; want <= ${SEAM_MAX})`);
  if (r.errs.length) fails.push(`${n}: page errors: ` + r.errs.slice(0, 2).join(' | '));
}
if (fails.length) { console.log('FAIL v2-horizon-seam\n  - ' + fails.join('\n  - ')); process.exit(1); }
console.log('PASS v2-horizon-seam');
