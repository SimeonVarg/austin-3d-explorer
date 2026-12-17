/**
 * v2-finder-open.mjs - opening "Where should I live?" builds no shader and does not lay the page out once per pin.
 *
 *   VERIFY_URL=http://127.0.0.1:8099 node scripts/verify/v2-finder-open.mjs
 *   (VERIFY_QUERY='?mapwarm=0' = the old shaders: part 1 fails)
 *
 * 2026-12-17, measured at 2560 x 1300 ratio 1 on the 2019 MacBook Pro (3 reps interleaved with main):
 *   - The finder's map overlay (v2/map-layers.js: the heat wash and the route lines) made its two materials the first time it drew,
 *     so opening the finder linked two shaders in one frame: 22-239 ms inside getProgramInfoLog. Now one zero-area triangle of each
 *     material is in the overlay group from the start, so both are linked and their Metal pipelines made under the loading screen.
 *     Programs built on opening: 2 -> 0 in every rep; worst frame on opening 333-483 -> 217-300 ms.
 *   - Every pin placed itself with map.project(), which read the canvas's clientWidth/clientHeight right after the pin before it
 *     had moved: one forced page layout per pin. The size is now kept (v2/maplite.js size(), a ResizeObserver). Layout passes in the
 *     3 s after the click 59 -> 10, style recalculations 74 -> 25 (Chrome trace).
 *   Still there, not this check's business: the bus ranking (js/finder.js recompute -> finder-bus.js, a walk tree from every home)
 *   is one 150-250 ms task about a second after the click.
 *
 * The check: open the app (?intro=0), wait until ready, then:
 *   1. before the click both warm meshes are in the scene, visible, and already drawn (three.js has a program for their material);
 *      after window.finderOpen() and the first ranking with pins, no program built since the click belongs to a mesh of the
 *      'map-layers' group (?mapwarm=0: fails, 2 programs);
 *   2. from the click until the pins stand (+20 frames), maplite.js reads the canvas's clientWidth/clientHeight fewer times than
 *      there are pins (main: 2 reads for every pin placed, 144 for 49 pins). Counted, not timed: right on a software renderer too.
 */
import { chromium } from 'playwright-core';
import { launch, BASE } from './chrome.mjs';

const browser = await launch(chromium, { maxMs: 900000 });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
const errs = []; page.on('pageerror', (e) => errs.push(e.message));
const q = process.env.VERIFY_QUERY ? '&' + process.env.VERIFY_QUERY.replace(/^\?/, '') : '';
await page.goto(`${BASE.replace(/\/$/, '')}/v2/?intro=0${q}`, { waitUntil: 'load', timeout: 300000 });
await page.waitForFunction(() => window.__v2 && window.__v2.ready, null, { timeout: 600000 });
await page.evaluate(() => window.__v2.ready);
await page.evaluate(() => window.cancelGraphicsAutoDetect && window.cancelGraphicsAutoDetect());
const frames = (n) => page.evaluate((n) => new Promise((res) => { let k = 0; const f = () => (++k >= n ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
await frames(10);

const pre = await page.evaluate(() => {
  const v = window.__v2, R = v.renderer, g = v.scene.getObjectByName('map-layers');
  const warm = g ? g.children.filter((o) => o.name === 'map-layers-warm') : [];
  return { group: !!g, warm: warm.length, drawn: warm.filter((o) => o.visible && R.properties.get(o.material).currentProgram).length,
    programs: (R.info.programs || []).map((p) => p.id) };
});
// part 2 is counted from the click until the pins stand: the canvas size reads made by maplite.js (pins, project/unproject), each
// one a forced page layout when a pin had just moved. (labels.js reads it once per update, not per pin: not counted.)
await page.evaluate(() => {
  const c = window.__v2.renderer.domElement; window.__sizeReads = 0;
  for (const k of ['clientWidth', 'clientHeight']) {
    const d = Object.getOwnPropertyDescriptor(Element.prototype, k);
    Object.defineProperty(c, k, { configurable: true, get() { if (/maplite\.js/.test(new Error().stack)) window.__sizeReads++; return d.get.call(this); } });
  }
});
await page.evaluate(() => window.finderOpen());
await page.waitForFunction(() => { const s = window.finderState && window.finderState(); return s && s.loaded && s.pins > 0; }, null, { timeout: 300000 });
await frames(20);
const reads = await page.evaluate(() => { const c = window.__v2.renderer.domElement; delete c.clientWidth; delete c.clientHeight; return window.__sizeReads; });
const after = await page.evaluate((before) => {
  const v = window.__v2, R = v.renderer, old = new Set(before), fresh = (R.info.programs || []).filter((p) => !old.has(p.id));
  const mine = new Set(); let drawnLayers = 0;
  v.scene.getObjectByName('map-layers').traverse((o) => {
    if (!o.isMesh) return;
    if (o.name !== 'map-layers-warm') drawnLayers++;
    const p = R.properties.get(o.material).currentProgram; if (p && fresh.includes(p)) mine.add(p.cacheKey.split(',')[0] + '#' + p.id);
  });
  return { fresh: fresh.length, mine: [...mine], layers: drawnLayers, pins: window.finderState().pins };
}, pre.programs);

const fails = [];
if (!pre.group) fails.push("no 'map-layers' group in the scene");
if (pre.warm !== 2 || pre.drawn !== 2) fails.push(`before the click: ${pre.warm} warm meshes, ${pre.drawn} of them drawn (want 2 and 2)`);
if (!after.layers) fails.push('the finder drew no overlay mesh (nothing was tested)');
if (after.mine.length) fails.push(`opening the finder built ${after.mine.length} overlay program(s): ${after.mine.join(' ')}`);
if (!(reads < after.pins)) fails.push(`opening the finder with ${after.pins} pins read the canvas size ${reads} times (want fewer than ${after.pins})`);
if (errs.length) fails.push('page errors: ' + errs.slice(0, 3).join(' | '));
console.log(JSON.stringify({ pre: { warm: pre.warm, drawn: pre.drawn }, after, reads }));
await browser.close();
if (fails.length) { console.log('FAIL v2-finder-open\n  - ' + fails.join('\n  - ')); process.exit(1); }
console.log('PASS v2-finder-open');
