/**
 * v2-tree-cones.mjs - the cone crowns (cedars, cypress: TREE_LOOK.GROUPS.conifer) are drawn past TREE_LOOK.CARDS.FROM_M when the round
 * crowns are cards, and a phone takes the cards too (TREE_LOOK.CARDS.PHONE).
 *
 *   VERIFY_GL=hardware VERIFY_URL=http://127.0.0.1:8099 node scripts/verify/v2-tree-cones.mjs "v2-ref-main|v2"
 *
 * Found 2026-12-16: the card path's "the card draws instead" cut was in the shader of EVERY crown mesh, cones too, and a cone has no
 * card; so on a desktop every cone past 140 m was gone (only its shadow stayed: the depth pass has no cut), e.g. the cypress row on the
 * north shore in the Lady Bird Lake view. The test, per folder, at that camera at 2560 x 1300 @1: the cone crowns' own pixels (frame
 * with the cones minus frame without them, cones casting no shadow in both) on the default path, against the same count on the old
 * ball path (?treecards=0). PASS when the default draws at least 0.8 of them. Then at phone size (390 x 844 @2, touch) the default
 * path must have cards. Needs a real GPU (the shaders); run on the Mac.
 */
import { chromium } from 'playwright-core';
import { launch, BASE, HW_ARGS } from './chrome.mjs';

const DIRS = String(process.argv[2] || 'v2').split('|');
const HERO = { center: [-97.74572, 30.26832], zoom: 15.57, pitch: 81.6, bearing: -9.2 };
const MIN_SHARE = 0.8;
const browser = await launch(chromium, { args: HW_ARGS, maxMs: 900000 });

async function open(dir, query, ctxOpts) {
  const ctx = await browser.newContext(ctxOpts); const page = await ctx.newPage();
  await page.goto(`${BASE.replace(/\/$/, '')}/${dir}/?intro=0&labels=0${query}`, { waitUntil: 'load', timeout: 150000 });
  await page.waitForFunction(() => window.__v2 && window.__v2.ready && window.__v2trees && window.__v2trees.stats().ready, null, { timeout: 200000 });
  await page.evaluate(() => window.cancelGraphicsAutoDetect && window.cancelGraphicsAutoDetect());
  return { ctx, page };
}
const settle = async (page) => { for (let i = 0; i < 8; i++) { await page.evaluate(() => window.__v2.redraw()); await page.waitForTimeout(250); } };

async function conePixels(dir, query) {
  const { ctx, page } = await open(dir, query, { viewport: { width: 2560, height: 1300 }, deviceScaleFactor: 1 });
  await page.evaluate((h) => window.__v2.map.jumpTo(h), HERO);
  for (let i = 0; i < 60; i++) { await page.waitForTimeout(500); if (i > 6 && await page.evaluate(() => { const t = window.__v2.tiles(); return !t || (!t.loading && !t.wanting); })) break; }
  const cones = await page.evaluate(() => { const m = window.__v2trees.group.getObjectByName('crowns conifer'); if (m) m.castShadow = false; return !!m; });
  if (!cones) { await ctx.close(); return null; }
  const shot = async (on) => { await page.evaluate((on) => { window.__v2trees.group.getObjectByName('crowns conifer').visible = on; }, on); await settle(page); await settle(page); return page.screenshot(); };
  const a = await shot(true), b = await shot(false);
  const n = await page.evaluate(async ([a, b]) => {
    const load = async (s) => { const im = new Image(); im.src = 'data:image/png;base64,' + s; await im.decode(); const c = new OffscreenCanvas(im.width, im.height), g = c.getContext('2d'); g.drawImage(im, 0, 0); return g.getImageData(0, 0, im.width, im.height).data; };
    const A = await load(a), B = await load(b); let n = 0;
    for (let i = 0; i < A.length; i += 4) if (Math.abs(A[i] - B[i]) + Math.abs(A[i + 1] - B[i + 1]) + Math.abs(A[i + 2] - B[i + 2]) > 30) n++;
    return n;
  }, [a.toString('base64'), b.toString('base64')]);
  await ctx.close();
  return n;
}

async function phoneCards(dir) {
  const { ctx, page } = await open(dir, '', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const s = await page.evaluate(() => window.__v2trees.stats());
  await ctx.close();
  return s.cards || 0;
}

let fail = false;
for (const dir of DIRS) {
  const ref = await conePixels(dir, '&treecards=0'), def = await conePixels(dir, '');
  const share = ref ? def / ref : 0, cards = await phoneCards(dir);
  const ok = ref > 0 && share >= MIN_SHARE && cards > 0;
  console.log(`${dir}: cone pixels default ${def} / ball path ${ref} = ${share.toFixed(2)} (need >= ${MIN_SHARE}); phone cards ${cards} -> ${ok ? 'PASS' : 'FAIL'}`);
  if (!ok) fail = true;
}
await browser.close();
process.exit(fail ? 1 : 0);
