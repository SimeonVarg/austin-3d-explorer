/**
 * v2-street-warm.mjs - the street layers' shader programs are built at load, not the first time the camera comes down to them.
 *
 *   VERIFY_URL=http://127.0.0.1:8099 node scripts/verify/v2-street-warm.mjs
 *   (VERIFY_QUERY='?streetwarm=0' = the old way: it fails)
 *
 * 2026-12-17: every mesh of v2/street.js (signals, road paint, ramp pads, bus stops) starts empty and is filled only near the camera,
 * so its programs were built the first time the camera was close: in the opening flight about 10 s in, on the way down, four
 * programs (three colour, one shadow depth for an instanced caster) in the frames of the descent. Now street.js builds them when it
 * has made its meshes (renderer.compile, and one empty instance kept in the shadow map). Measured at 2560 x 1300 on the Mac, 4 reps
 * each: programs built in the flight 4 -> 0 in every rep. The near street (v2/street_near.js: curbs, gutters, walks, sign posts and
 * their legends) is hidden from the air the same way, and built six more programs on the first zoom in to a street: warmed alike.
 *
 * The check: open the app at its still start view (?intro=0, far above, nothing of the furniture near), wait until it is ready and
 * a few frames are drawn, then put the camera 150 m over Guadalupe Street (the Drag), where signals stand and paint lies. Asserts:
 *   1. both layers are drawn there (furniture instances near the camera; the near street switched on);
 *   2. no program built after the move belongs to a mesh of the 'street furniture' or 'street near' group, and no new shadow-depth
 *      program is built (an instanced caster's first draw into the shadow map);
 *   3. before the move, every furniture mesh and one near-street mesh of each material and layout was DRAWN once (?drawwarm=0: it
 *      fails). Building the programs was not enough on a Mac: ANGLE over Metal makes the GPU's pipeline at the first draw, and that
 *      left a 150-210 ms frame at ~10 s and ~11 s of the opening flight and 70-180 ms on the first zoom in (2560 x 1300, 2 and 3 reps
 *      interleaved: render CPU max 187/210 -> 20/17 ms in the flight, 71-182 -> 31-56 ms on the zoom). Counted, so right on a
 *      software renderer, which has no such pipeline cost.
 * (The full Blender tiles that load near the camera still build theirs on arrival: not this check's business.)
 * Program count, not time: right on a software renderer too.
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
await page.waitForFunction(() => window.__v2street?.stats().ready && window.__v2near?.stats().ready, null, { timeout: 300000 });
await page.evaluate(() => window.cancelGraphicsAutoDetect && window.cancelGraphicsAutoDetect());
const frames = (n) => page.evaluate((n) => new Promise((res) => { let k = 0; const f = () => (++k >= n ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
await frames(10);
const warm = await page.evaluate(() => ({ furniture: window.__v2street.stats().warm, near: window.__v2near.stats().warm }));
const before = await page.evaluate(() => (window.__v2.renderer.info.programs || []).map((p) => p.id));
await page.evaluate(() => window.__v2.placeCamera({ target: [-260, 0, 60], distance: 150, polarDeg: 60, azimuthDeg: 28 }));
await frames(20);
const r = await page.evaluate((before) => {
  const v = window.__v2, R = v.renderer, old = new Set(before);
  const fresh = (R.info.programs || []).filter((p) => !old.has(p.id));
  const mine = [];
  // a colour program is the mesh material's own; the shadow map's depth programs have no material of ours: any new one is counted
  const props = (m) => R.properties.get(m);
  for (const name of ['street furniture', 'street near']) {
    const g = v.scene.getObjectByName(name);
    if (!g) { mine.push(`(no '${name}' group)`); continue; }
    g.traverse((o) => { if (!o.isMesh) return; const p = props(o.material).currentProgram; if (p && fresh.includes(p)) { const k = `${name} / ${o.name}`; if (!mine.includes(k)) mine.push(k); } });
  }
  const group = v.scene.getObjectByName('street furniture');
  const near = group.children.filter((o) => o.isInstancedMesh && o.visible).reduce((s, o) => s + o.count, 0);
  return { near, nearStreetOn: !!window.__v2near.stats().low, fresh: fresh.map((p) => p.cacheKey.split(',')[0] + '#' + p.id), mine, depthNew: fresh.filter((p) => /^depth,/.test(p.cacheKey)).length };
}, before);
await browser.close();
const fails = [];
if (!(r.near > 20)) fails.push(`only ${r.near} furniture instances near the camera at 150 m over the Drag (the test view shows none)`);
if (!r.nearStreetOn) fails.push('the near street is not switched on at the test view');
if (r.mine.length) fails.push(`programs built when the camera came near: ${r.mine.join(', ')}`);
if (r.depthNew) fails.push(`${r.depthNew} shadow-depth program(s) built when the camera came near (an instanced caster's first draw into the shadow map)`);
for (const [k, w] of Object.entries(warm)) if (!(w && w.meshes > 0 && w.drawn === w.meshes)) fails.push(`${k}: ${w ? w.drawn : 0} of ${w ? w.meshes : '?'} meshes drawn while the page loaded (their first draw comes when the camera does)`);
console.log(JSON.stringify({ ...r, warm }));
if (errs.length) console.log('page errors:', errs.slice(0, 5).join(' | '));
if (fails.length) { console.log('FAIL\n  ' + fails.join('\n  ')); process.exit(1); }
console.log('PASS');
