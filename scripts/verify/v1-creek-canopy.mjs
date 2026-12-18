// The v1 root's phone landing showed a flat olive box the size of a building among the trees on Waller Creek, by the
// Animal Resource Center: one creek-canopy prism (js/ground.js GROUND.canopy, a 27 m pecan from scripts/bake_ground.py's
// CANOPY block). The creek has real tree models now, so the prisms are off (2026-12-17).
// Asserts on a phone (390 x 664 at ratio 2, touch) once the veil is ready: (1) the canopy layer draws nothing, (2) the
// real tree crowns ('trees-canopy') are on, and data/trees.geojson has trunks within 60 m of where the box stood, so the creek is not left bare.
// The camera is NOT asserted on: the landing is a moving tour. On main before the change (1) fails (the layer is visible).
// Run: VERIFY_GL=hardware VERIFY_URL=http://127.0.0.1:8099 node scripts/verify/v1-creek-canopy.mjs
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { BASE, launch } from './chrome.mjs';
const BOX = [-97.73576, 30.29192];   // the 27 m pecan prism that drew the box
const browser = await launch(chromium, { maxMs: 240000 });
const ctx = await browser.newContext({ viewport: { width: 390, height: 664 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(BASE + '/', { waitUntil: 'commit' });
const t0 = Date.now();
while (!(await page.evaluate(() => !!window.__loading?.complete).catch(() => false))) {
  assert.ok(Date.now() - t0 < 180000, 'the veil never became ready in 180 s');
  await page.waitForTimeout(500);
}
await page.waitForTimeout(3000);
const r = await page.evaluate((box) => {
  const m = window.__map, id = 'ground-creek-canopy';
  const vis = m.getLayer(id) ? (m.getLayoutProperty(id, 'visibility') || 'visible') : 'absent';
  const crowns = m.getLayer(id) ? m.queryRenderedFeatures({ layers: [id] }).length : 0;
  const tv = m.getLayer('trees-canopy') ? (m.getLayoutProperty('trees-canopy', 'visibility') || 'visible') : 'absent';
  return { vis, crowns, tv };
}, BOX);
// The trees layer's source is data/trees.geojson; count its trunks by the old box (the page only holds the tiles in view).
const kx = 111320 * Math.cos(BOX[1] * Math.PI / 180), ky = 110950;
r.near = JSON.parse(fs.readFileSync(new URL('../../data/trees.geojson', import.meta.url), 'utf8')).features.filter((f) => {
  if (f.properties.kind !== 'trunk') return false;
  const c = f.geometry.coordinates[0][0];
  return Math.hypot((c[0] - BOX[0]) * kx, (c[1] - BOX[1]) * ky) < 60;
}).length;
console.log(JSON.stringify(r));
assert.ok(r.vis !== 'visible' && r.crowns === 0, `the creek-canopy prisms must draw nothing (visibility ${r.vis}, ${r.crowns} crowns on screen)`);
assert.equal(r.tv, 'visible', 'the real tree crowns must be on');
assert.ok(r.near > 0, `real trees must still stand by the creek where the box was (${r.near} trunks within 60 m)`);
assert.deepEqual(errors, [], 'no page errors');
console.log(`PASS: no creek-canopy prism drawn; real tree crowns on, ${r.near} tree trunks within 60 m of the old box`);
await browser.close();
