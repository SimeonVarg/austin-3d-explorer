/**
 * v2-phone-chrome.mjs - on a phone, the building card and the Explore menu are whole and nothing sits on top of them.
 *
 *   VERIFY_URL=http://127.0.0.1:8099 node scripts/verify/v2-phone-chrome.mjs
 *
 * Found 2026-12-17 by tapping through /v2/ as a first-time visitor on a 390 x 844 phone:
 *   - a tapped name's card opened 44 px from the bottom, under the joystick, BOOST and the hint line: the stick's knob sat on
 *     the card's text and BOOST on its "Fly closer" button;
 *   - the Explore menu began 40 px off the left edge on every screen size ("d your next view", "T Tower"): ../explore.css pulls
 *     it 56 px left, under the old app's graphics button, and v2 moved the Explore button 56 px left without undoing the pull.
 *
 * Asserts:
 *   0. phone and desktop: no shown name lies under a page button or panel (the "Where should I live?" pill, Explore, the joystick...);
 *   1. phone (touch): the card of a shown name lies inside the screen and overlaps none of the joystick, BOOST, the hint line;
 *   2. phone and desktop: the open Explore menu lies inside the screen (left >= 0, right <= width);
 *   0b. phone (portrait and landscape): the joystick, BOOST and the finder pill are in the names' keep-off list;
 *   3. phone: a card left open closes when the "Where should I live?" sheet opens (it stuck out half-cut above the sheet).
 * 0b fails on this branch before 2026-12-18 ("phone: names are not kept off joystick-base"; the stick's holder is 0 px high).
 * Fails on main of 2026-12-17 (a name under BOOST 1729 px2; card over joystick 10000 px2, BOOST 4096 px2, hint 8234 px2; menu left -40 px).
 */
import { chromium } from 'playwright-core';
import { launch, BASE } from './chrome.mjs';

const browser = await launch(chromium, { maxMs: 900000 });
const fails = [], out = {};
const errs = [];
const SIZES = [
  { name: 'phone', viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  { name: 'landscape', viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
  { name: 'desktop', viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 },
];
for (const S of SIZES) {
  const { name, ...opts } = S;
  const page = await (await browser.newContext(opts)).newPage();
  page.on('pageerror', (e) => errs.push(`${name}: ${e.message}`));
  await page.goto(`${BASE.replace(/\/$/, '')}/v2/?intro=0`, { waitUntil: 'load', timeout: 180000 });
  await page.waitForFunction(() => window.__v2 && window.__v2.ready, null, { timeout: 300000 });
  await page.evaluate(() => window.__v2.ready);
  await page.waitForFunction(() => window.__v2.labels().shown >= 1, null, { timeout: 300000 });
  const r = await page.evaluate(async () => {
    const vis = (e) => e && getComputedStyle(e).display !== 'none' && !e.hidden && e.getBoundingClientRect().height > 0;
    const box = (e) => { const q = e.getBoundingClientRect(); return { l: Math.round(q.left), t: Math.round(q.top), r: Math.round(q.right), b: Math.round(q.bottom) }; };
    const W = innerWidth, H = innerHeight, res = { W, H };
    // 0. no shown name under a page button or panel (main of 2026-12-17: "The Republic" and "The Austonian" under the
    //    "Where should I live?" pill on the phone's opening view)
    const ui = [...document.querySelectorAll('#explore, #explore-panel, #panel, #card, #hud, #controls-hint, #credits, #status, #joystick-base, #joy-boost, #fd-pill, #finder, #fd-tray, #tod-panel, button:not(.v2-label)')]
      .filter((e) => vis(e) && !e.closest('[hidden]') && getComputedStyle(e).visibility !== 'hidden' && +getComputedStyle(e).opacity > 0.05);
    // 0b. every drive control on screen is in the names' own keep-off list (2026-12-18: the stick was not, because its holder
    //     #joystick-zone is 0 px high; "100 Congress" sat under the stick on a landscape phone). The time slider too, when worker
    //     b's slider is in (2026-12-18: "Rambler" ran under it on a 1440 x 900 laptop with every ready branch merged)
    const keep = window.__v2.labels().ui || [];
    res.notKept = ['joystick-base', 'joy-boost', 'fd-pill', 'tod-panel'].filter((id) => { const e = document.getElementById(id); if (!vis(e)) return false;
      const q = e.getBoundingClientRect(); return !keep.some((k) => k[0] <= q.left + 1 && k[1] <= q.top + 1 && k[2] >= q.right - 1 && k[3] >= q.bottom - 1); });
    res.nameHits = [];
    for (const l of document.querySelectorAll('.v2-label.on')) {
      const a = l.getBoundingClientRect();
      for (const e of ui) { const q = e.getBoundingClientRect(); const ov = Math.max(0, Math.min(a.right, q.right) - Math.max(a.left, q.left)) * Math.max(0, Math.min(a.bottom, q.bottom) - Math.max(a.top, q.top)); if (ov > 4) res.nameHits.push(`"${l.firstChild?.textContent || l.textContent}" under #${e.id || e.className} ${Math.round(ov)} px2`); }
    }
    // 1. the card of a shown name (the name's own click handler)
    const lab = [...document.querySelectorAll('.v2-label.on')].find((e) => e._it);
    if (lab) {
      lab.click(); await new Promise((ok) => setTimeout(ok, 600));
      const card = document.getElementById('card');
      if (vis(card)) {
        const c = card.getBoundingClientRect(); res.card = box(card); res.cardHits = [];
        for (const id of ['joystick-base', 'joy-boost', 'controls-hint']) {
          const e = document.getElementById(id); if (!vis(e)) continue; const q = e.getBoundingClientRect();
          const a = Math.max(0, Math.min(c.right, q.right) - Math.max(c.left, q.left)) * Math.max(0, Math.min(c.bottom, q.bottom) - Math.max(c.top, q.top));
          if (a > 0) res.cardHits.push(`${id} ${Math.round(a)} px2`);
        }
        // 3. with the card still open, the finder's pill: the card must close (one sheet at a time on a phone)
        const pill = document.getElementById('fd-pill');
        if (vis(pill) && matchMedia('(max-width: 640px)').matches) {
          pill.click(); await new Promise((ok) => setTimeout(ok, 900));
          res.cardUnderFinder = vis(card) && vis(document.getElementById('finder')) ? box(card) : null;
          res.finderOpened = vis(document.getElementById('finder'));
          document.querySelector('#finder .fd-hide')?.click(); await new Promise((ok) => setTimeout(ok, 400));
        }
        if (vis(card)) { card.querySelector('.x')?.click(); await new Promise((ok) => setTimeout(ok, 300)); }
      }
    }
    // 2. the Explore menu, opened by its own button
    const btn = [...document.querySelectorAll('#explore button')].find((e) => /explore/i.test(e.innerText) && vis(e));
    if (btn) { btn.click(); await new Promise((ok) => setTimeout(ok, 400)); const p = document.getElementById('explore-panel'); if (vis(p)) res.explore = box(p); }
    return res;
  });
  out[name] = r;
  const inside = (b) => b && b.l >= 0 && b.t >= 0 && b.r <= r.W && b.b <= r.H;
  if (r.notKept.length) fails.push(`${name}: names are not kept off ${r.notKept.join(', ')}`);
  if (r.nameHits.length) fails.push(`${name}: names under page buttons: ${r.nameHits.join(', ')}`);
  if (name !== 'desktop') {
    if (!r.card) fails.push(`${name}: no card opened for a shown name`);
    else {
      if (!inside(r.card)) fails.push(`${name}: card not inside the screen ${JSON.stringify(r.card)}`);
      if (r.cardHits.length) fails.push(`${name}: card under the drive controls: ${r.cardHits.join(', ')}`);
      if (name === 'phone' && !r.finderOpened) fails.push('phone: the finder did not open from its pill');
      else if (r.cardUnderFinder) fails.push(`phone: the card stayed open behind the finder's sheet ${JSON.stringify(r.cardUnderFinder)}`);
    }
  }
  if (!r.explore) fails.push(`${name}: the Explore menu did not open`);
  else if (!inside(r.explore)) fails.push(`${name}: Explore menu not inside the screen ${JSON.stringify(r.explore)}`);
}
await browser.close();
console.log(JSON.stringify(out));
if (errs.length) console.log('page errors:', errs.slice(0, 5).join(' | '));
if (fails.length) { console.log('FAIL\n  ' + fails.join('\n  ')); process.exit(1); }
console.log('PASS v2-phone-chrome: names clear of the page buttons; card clear of the joystick/BOOST/hint on a phone; Explore menu on screen (phone, desktop); the card closes when the finder opens (phone)');
