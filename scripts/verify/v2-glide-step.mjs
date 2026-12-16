/**
 * v2-glide-step.mjs - glide (?glide=1) shows no tower twice in a turn. A real GPU only (quarantine in ci/checks.json).
 *
 *   VERIFY_URL=http://127.0.0.1:8442 VERIFY_GL=hardware node scripts/verify/v2-glide-step.mjs [out dir for pictures]
 *
 * Why (2026-12-16): mid-turn at the owner's Lady Bird Lake camera glide showed The Independent, The Republic and The
 * Austonian two or three times, 20-40 px apart. The show pass searches the held key picture for each screen pixel's point;
 * where the turn uncovers something the key picture never saw, the search did not settle and ended on the tower: a copy.
 * The fix reads the farthest point the search passed (the background) there (GLIDE.BG, GLIDE.BG_MISS, GLIDE.STEPS).
 *
 * ONE STEP, not a motion run (two motion runs never reach the same angle): at the hero camera, 2560 x 1300 at ratio 1 (the
 * owner's screen), a key picture is made and held (GLIDE.FREEZE), the camera turns STEP degrees, and the held picture shown
 * there is compared with a fresh key picture made there (the truth). Measured over the skyline only, per 12 x 12 pixel patch
 * (CLAUDE.md rule 10: a frame mean hides one doubled tower): a patch whose mean difference is over PATCH of 255 is bad.
 * The check runs the OLD way (BG 0, 3 steps) in the same load, so it proves each time that it can fail:
 *   1. THE FIX: bad skyline patches at 2 deg <= LIM2 and at 4 deg <= LIM4.
 *   2. SELF-TEST: the old way exceeds at least one of the two limits (else the limits are too loose to see a copy).
 * Measured on an Intel Iris Plus 655 (2026-12-16, two runs each): old 30-32 (2 deg) / 60-63 (4 deg); one search (the fill
 * alone) 13-14 / 32; fix (the fill and a second search from where the turn moved the middle, GLIDE.SEED 1) 12-13 / 24-25;
 * three searches (SEED 3) 10 / 26, so not the default. GLIDE_TRY='{"SEED":3,...}' scores a variant beside the others.
 * NOT checked here, and still bad at 4 deg: a few slender towers away from the middle still drop out for that one key
 * picture, and faint 1 px lines are left where the copies were. At 2 deg it is near the truth. Look at the pictures (out dir).
 */
import fs from 'node:fs';
import { chromium } from 'playwright-core';
import { launch, BASE, HW_ARGS } from './chrome.mjs';

const LIM = { 2: +(process.env.GLIDE_LIM2 || 20), 4: +(process.env.GLIDE_LIM4 || 45) }, PATCH = 45, P = 12;
const BOX = [450, 430, 1650, 830];   // x0 y0 x1 y1: the skyline at the hero camera, 2560 x 1300
const HERO = { center: [-97.74572, 30.26832], zoom: 15.57, pitch: 81.6, bearing: -9.2 };
const WAYS = { old: { BG: 0, STEPS: 3, SEED: 0 }, oneSearch: { BG: 1, STEPS: 4, SEED: 0 }, fix: { BG: 1, STEPS: 4, SEED: 1 } };
if (process.env.GLIDE_TRY) WAYS.try = JSON.parse(process.env.GLIDE_TRY);   // (a variant scored beside the others, not gated)
const OUT = process.argv[2] || ''; if (OUT) fs.mkdirSync(OUT, { recursive: true });
if (process.env.VERIFY_GL !== 'hardware') { console.log('SKIP v2-glide-step needs a real GPU (VERIFY_GL=hardware)'); process.exit(0); }

// (on a Mac headless Chrome draws on the CPU unless ANGLE is told to use Metal)
const browser = await launch(chromium, { maxMs: 600000, ...(process.platform === 'darwin' ? { args: [...HW_ARGS, '--use-angle=metal'] } : {}) });
const fails = [], ok = (c, m) => { console.log(`${c ? 'PASS' : '*FAIL'} ${m}`); if (!c) fails.push(m); };
const page = await (await browser.newContext({ viewport: { width: 2560, height: 1300 }, deviceScaleFactor: 1 })).newPage();
const errs = []; page.on('pageerror', (e) => errs.push(e.message));
await page.goto(`${BASE.replace(/\/$/, '')}/v2/?intro=0&fade=0&adapt=0&steady=0&glide=1`, { waitUntil: 'load', timeout: 180000 });
await page.waitForFunction(() => window.__v2 && window.__v2.ready, null, { timeout: 240000 });
await page.evaluate(() => window.cancelGraphicsAutoDetect && window.cancelGraphicsAutoDetect());
// labels and buttons are page elements with their own fades: hide everything but the canvas
await page.addStyleTag({ content: 'body > *:not(canvas) { visibility: hidden !important; } canvas { visibility: visible !important; }' });
const calm = async () => { for (let i = 0; i < 80; i++) { await page.evaluate(() => window.__v2.redraw()); await page.waitForTimeout(250);
  const s = await page.evaluate(() => { const t = window.__v2.tiles(), g = window.__v2.glide(); return (!t || (!t.loading && !t.wanting)) && !g.busy; });
  if (s && i > 3) return; } };
const set = (w) => page.evaluate((w) => { Object.assign(window.__v2.GLIDE, w); window.__v2.redraw(); }, w);
const shot = async () => { await page.waitForTimeout(600); await page.evaluate(() => window.__v2.redraw()); await page.waitForTimeout(600);
  return page.screenshot({ clip: { x: BOX[0], y: BOX[1], width: BOX[2] - BOX[0], height: BOX[3] - BOX[1] } }); };

// bad patches of a against t (two PNGs of the box), counted in a blank page
const cmp = await (await browser.newContext()).newPage();
const bad = (a, t) => cmp.evaluate(async ({ a, t, P, PATCH }) => {
  const px = async (b64) => { const im = await createImageBitmap(await (await fetch('data:image/png;base64,' + b64)).blob());
    const c = new OffscreenCanvas(im.width, im.height), g = c.getContext('2d'); g.drawImage(im, 0, 0); return g.getImageData(0, 0, im.width, im.height); };
  const A = await px(a), T = await px(t), w = A.width, h = A.height; let n = 0;
  for (let py = 0; py + P <= h; py += P) for (let qx = 0; qx + P <= w; qx += P) {
    let s = 0;
    for (let y = py; y < py + P; y++) for (let x = qx; x < qx + P; x++) { const i = (y * w + x) * 4;
      s += (Math.abs(A.data[i] - T.data[i]) + Math.abs(A.data[i + 1] - T.data[i + 1]) + Math.abs(A.data[i + 2] - T.data[i + 2])) / 3; }
    if (s / (P * P) > PATCH) n++;
  }
  return n;
}, { a: a.toString('base64'), t: t.toString('base64'), P, PATCH });

const res = {};
for (const d of [2, 4]) {
  await set({ FREEZE: false, ...WAYS.fix }); await page.evaluate((p) => window.__v2.map.jumpTo(p), HERO); await calm(); await page.waitForTimeout(1500); await calm();
  await page.evaluate((o) => { window.__v2.GLIDE.FREEZE = true; window.__v2.map.jumpTo({ ...o.p, bearing: o.p.bearing + o.d }); }, { p: HERO, d });
  const shown = {};
  for (const [k, w] of Object.entries(WAYS)) { await set(w); shown[k] = await shot(); }
  await set({ FREEZE: false, ...WAYS.fix }); await calm(); await page.waitForTimeout(800); await calm();
  const truth = await shot();
  for (const k of Object.keys(WAYS)) { res[`${k}${d}`] = await bad(shown[k], truth); if (OUT) fs.writeFileSync(`${OUT}/hero-d${d}-${k}.png`, shown[k]); }
  if (OUT) fs.writeFileSync(`${OUT}/hero-d${d}-truth.png`, truth);
  console.log(`  ${d} deg: bad skyline patches old ${res[`old${d}`]}, one search ${res[`oneSearch${d}`]}, fix ${res[`fix${d}`]}${WAYS.try ? `, try ${res[`try${d}`]}` : ''} (limit ${LIM[d]})`);
}
ok(res.fix2 <= LIM[2] && res.fix4 <= LIM[4], `1. no tower twice: bad skyline patches ${res.fix2} (2 deg, limit ${LIM[2]}) and ${res.fix4} (4 deg, limit ${LIM[4]})`);
ok(res.old2 > LIM[2] || res.old4 > LIM[4], `2. self-test: the old way fails the same limits (${res.old2} / ${res.old4})`);
ok(errs.length === 0, `no page error${errs.length ? ': ' + errs.slice(0, 2).join(' | ') : ''}`);
await browser.close();
process.exit(fails.length ? 1 : 0);
