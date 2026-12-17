/**
 * v2-names-gestures.mjs - a scroll or a drag that starts on a building's name or on a finder pin moves the camera, and a click on
 * either still does its own thing (a name opens its card, a pin is selected).
 *
 *   VERIFY_GL=hardware VERIFY_URL=http://127.0.0.1:8099 node scripts/verify/v2-names-gestures.mjs
 *
 * Needs a real GPU (laptop only): on the CPU renderer a frame takes seconds, past flycam.js DT_BAIL, so the camera never moves.
 *
 * 2026-12-17, a first-time visitor at a 1440 x 900 laptop view: the names are buttons over the canvas, so the mouse wheel over a
 * name did nothing, and neither did a drag pressed on one. From the default camera the names cover much of the middle of the
 * picture, where a visitor's pointer is.
 *
 * Asserts, with real mouse input (page.mouse), each on a shown name that is the top element at its own centre:
 *   1. three wheel notches over the name change the camera's height;
 *   2. a 150 px drag pressed on the name turns the camera;
 *   3. a click on a name (no move) opens the card with that name.
 *   4-6. the same three on a finder number pin ("Where should I live?"): wheel, drag, and a click selects the pin.
 * Fails on main before the fix (1, 2, 4 and 5: the camera does not move).
 */
import { chromium } from 'playwright-core';
import { launch, BASE } from './chrome.mjs';

const browser = await launch(chromium, { maxMs: 900000 });
const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
const errs = []; page.on('pageerror', (e) => errs.push(e.message));
await page.goto(`${BASE.replace(/\/$/, '')}/v2/?intro=0`, { waitUntil: 'load', timeout: 180000 });
await page.waitForFunction(() => window.__v2 && window.__v2.ready, null, { timeout: 300000 });
await page.evaluate(() => window.__v2.ready);
await page.evaluate(() => window.__v2.placeCamera({ target: [-150, 0, 120], distance: 900, polarDeg: 58, azimuthDeg: 20 }));

// a shown name, at rest (names let the pointer through while the camera moves), that is the top element at its centre
async function aName() {
  await page.waitForFunction(() => !document.body.classList.contains('moving') && window.__v2.labels().shown >= 2, null, { timeout: 300000 });
  await page.waitForTimeout(800);
  return page.evaluate(() => {
    for (const el of document.querySelectorAll('.v2-label.on')) {
      const b = el.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2;
      if (b.width > 20 && x > 100 && x < innerWidth - 300 && y > 120 && y < innerHeight - 120 && document.elementFromPoint(x, y)?.closest('.v2-label') === el)
        return { x, y, name: el._it?.name || el.textContent };
    }
    return null;
  });
}
const pose = () => page.evaluate(() => { const c = window.__v2.camera; return { y: c.position.y, q: c.quaternion.toArray() }; });
const turned = (a, b) => Math.max(...a.q.map((v, i) => Math.abs(v - b.q[i])));
let ok = true;
const check = (c, msg) => { console.log((c ? 'PASS ' : '*FAIL ') + msg); ok &&= c; };

let n = await aName();
check(!!n, `a shown name to press on${n ? `: "${n.name}" at ${n.x.toFixed(0)},${n.y.toFixed(0)}` : ''}`);
if (n) {
  const a = await pose();
  await page.mouse.move(n.x, n.y);
  for (let i = 0; i < 3; i++) { await page.mouse.wheel(0, 120); await page.waitForTimeout(80); }
  await page.waitForTimeout(2500);
  const b = await pose();
  console.log(`wheel over the name: camera height ${a.y.toFixed(1)} -> ${b.y.toFixed(1)} m`);
  check(Math.abs(b.y - a.y) > 1, 'the wheel over a name moves the camera');

  n = await aName();
  const c = await pose();
  await page.mouse.move(n.x, n.y); await page.mouse.down();
  for (let i = 1; i <= 15; i++) { await page.mouse.move(n.x + i * 10, n.y, { steps: 1 }); await page.waitForTimeout(30); }
  await page.mouse.up();
  await page.waitForTimeout(1500);
  const d = await pose();
  console.log(`drag from the name: camera turned by ${turned(c, d).toFixed(4)} (quaternion component)`);
  check(turned(c, d) > 0.005, 'a drag pressed on a name turns the camera');
  check(await page.evaluate(() => document.getElementById('card').hidden), 'the drag did not open a card');

  n = await aName();
  await page.mouse.click(n.x, n.y);
  await page.waitForTimeout(600);
  const card = await page.evaluate(() => { const c = document.getElementById('card'); return c.hidden ? null : c.querySelector('h2')?.textContent; });
  console.log(`click on "${n.name}": card ${card === null ? 'closed' : `"${card}"`}`);
  check(card === n.name, 'a click on a name opens its card');
}

// the finder's number pins: the same habit (v2/maplite.js MarkerLayer, the same pass-gestures.js)
await page.getByText('Where should I live?').first().click();
await page.waitForFunction(() => document.querySelectorAll('.fd-pinwrap').length > 5, null, { timeout: 60000 }).catch(() => {});
async function aPin() {
  await page.waitForFunction(() => !document.body.classList.contains('moving'), null, { timeout: 300000 });
  await page.waitForTimeout(1500);
  return page.evaluate(() => {
    for (const w of document.querySelectorAll('.fd-pinwrap')) {
      const b = w.querySelector('.fd-pin'), r = b.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
      if (!w.classList.contains('sel') && r.width > 8 && x > 100 && x < innerWidth - 480 && y > 120 && y < innerHeight - 120 && document.elementFromPoint(x, y)?.closest('.fd-pin') === b)
        return { x, y, n: b.textContent };
    }
    return null;
  });
}
let p = await aPin();
check(!!p, `a shown finder pin to press on${p ? `: #${p.n} at ${p.x.toFixed(0)},${p.y.toFixed(0)}` : ''}`);
if (p) {
  const a = await pose();
  await page.mouse.move(p.x, p.y);
  for (let i = 0; i < 3; i++) { await page.mouse.wheel(0, 120); await page.waitForTimeout(80); }
  await page.waitForTimeout(2500);
  const b = await pose();
  console.log(`wheel over pin #${p.n}: camera height ${a.y.toFixed(1)} -> ${b.y.toFixed(1)} m`);
  check(Math.abs(b.y - a.y) > 1, 'the wheel over a pin moves the camera');

  p = await aPin();
  const c = await pose(), selBefore = await page.evaluate(() => document.querySelector('.fd-pinwrap.sel .fd-pin')?.textContent ?? null);
  await page.mouse.move(p.x, p.y); await page.mouse.down();
  for (let i = 1; i <= 15; i++) { await page.mouse.move(p.x + i * 10, p.y, { steps: 1 }); await page.waitForTimeout(30); }
  await page.mouse.up();
  await page.waitForTimeout(1500);
  const d = await pose();
  console.log(`drag from pin #${p.n}: camera turned by ${turned(c, d).toFixed(4)} (quaternion component)`);
  check(turned(c, d) > 0.005, 'a drag pressed on a pin turns the camera');
  check(await page.evaluate(() => document.querySelector('.fd-pinwrap.sel .fd-pin')?.textContent ?? null) === selBefore, 'the drag did not select a pin');

  p = await aPin();
  await page.mouse.click(p.x, p.y);
  await page.waitForTimeout(800);
  const sel = await page.evaluate(() => document.querySelector('.fd-pinwrap.sel .fd-pin')?.textContent ?? null);
  console.log(`click on pin #${p.n}: selected ${sel === null ? 'none' : '#' + sel}`);
  check(sel === p.n, 'a click on a pin selects it');
}
await browser.close();
if (errs.length) { console.log('page errors:', errs.slice(0, 3)); ok = false; }
process.exit(ok ? 0 : 1);
