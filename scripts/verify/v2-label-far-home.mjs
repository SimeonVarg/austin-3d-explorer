/**
 * v2-label-far-home.mjs - an apartment's name, or a low building's, does not float over the downtown skyline from kilometres away.
 *
 *   VERIFY_GL=hardware VERIFY_URL=http://127.0.0.1:8099 node scripts/verify/v2-label-far-home.mjs
 *   (EXTRA='&homefar=1' fails check 1, EXTRA='&landfar=0' fails check 3: the old ways)
 *
 * On the software renderer the far name can be hidden by the hidden-by-a-building test (it has a time budget a slow CPU runs
 * out of), so check 1 can pass there on the old rule too: run it on a GPU.
 *
 * 2026-12-16: at the owner's Lady Bird Lake camera "Union on San Antonio / 2011 San Antonio Street" (West Campus, 4 km away) was
 * drawn in orange in the middle of the skyline, because a tall apartment counted as a far landmark (labels.js HOME_LANDMARK).
 * Asserts, at 2560 x 1300 (the owner's screen):
 *   1. at the Lady Bird Lake camera no apartment name is shown farther than LABELS.FAR_M;
 *   2. over West Campus at least MIN_HOMES apartment names are still shown (so check 1 is not passed by hiding them all);
 *   3. at the Lady Bird Lake camera no name past FAR_M belongs to a building shorter than its distance / PER_M (labels.js
 *      FAR_LANDMARK_PER_M; the 65-71 m Barbara Jordan and Travis County courts buildings were named from 3.5-3.8 km);
 *   4. ...and at least MIN_SKYLINE names past 2,000 m are still shown there (the skyline towers keep their names).
 */
import { chromium } from 'playwright-core';
import { launch, BASE } from './chrome.mjs';

const FAR_M = 2600, MIN_HOMES = 3, PER_M = 40, MIN_SKYLINE = 6;
const HERO = { center: [-97.74572, 30.26832], zoom: 15.57, pitch: 81.6, bearing: -9.2 };
const WEST = { center: [-97.7470, 30.2870], zoom: 16, pitch: 70, bearing: 0 };
const browser = await launch(chromium, { maxMs: 900000, gl: process.env.VERIFY_GL || null });
const page = await (await browser.newContext({ viewport: { width: 2560, height: 1300 }, deviceScaleFactor: 1 })).newPage();
const errs = []; page.on('pageerror', (e) => errs.push(e.message));
await page.goto(`${BASE.replace(/\/$/, '')}/v2/?intro=0&steady=0&glide=0${process.env.EXTRA || ''}`, { waitUntil: 'load', timeout: 180000 });
await page.waitForFunction(() => window.__v2 && window.__v2.ready, null, { timeout: 300000 });
await page.evaluate(() => { window.cancelGraphicsAutoDetect?.(); window.__v2.skipIntro?.(); });
const homes = async (pose) => {
  await page.evaluate((p) => window.__v2.map.jumpTo(p), pose);
  await page.waitForFunction(() => window.__v2.labels().shown >= 4, null, { timeout: 300000 });
  await page.waitForTimeout(9000);   // the layout and the hidden-by-a-building test settle (software GL in CI is slow)
  return page.evaluate(() => [...document.querySelectorAll('#labels .v2-label.on')].map((e) => ({ kind: e.dataset.kind, name: e._it?.name, d: Math.round(e._d || 0), top: Math.round(e._it?.top || 0) })));
};
const heroAll = await homes(HERO), west = (await homes(WEST)).filter((h) => h.kind === 'home');
const hero = heroAll.filter((h) => h.kind === 'home');
await browser.close();
console.log('Lady Bird Lake camera, apartment names:', JSON.stringify(hero));
console.log('West Campus, apartment names:', west.map((h) => h.name).join(', '));
let ok = true;
const check = (c, msg) => { console.log((c ? 'PASS ' : '*FAIL ') + msg); ok &&= c; };
check(hero.every((h) => h.d <= FAR_M), `no apartment name past ${FAR_M} m at the Lady Bird Lake camera`);
check(west.length >= MIN_HOMES, `at least ${MIN_HOMES} apartment names over West Campus (${west.length})`);
const low = heroAll.filter((h) => h.d > FAR_M && h.top * PER_M < h.d * 0.98);
console.log('Lady Bird Lake camera, names past 2,000 m:', heroAll.filter((h) => h.d > 2000).map((h) => `${h.name} ${h.top} m @ ${h.d} m`).join(', '));
check(!low.length, `no low building named past ${FAR_M} m at the Lady Bird Lake camera${low.length ? ' (' + low.map((h) => h.name).join(', ') + ')' : ''}`);
check(heroAll.filter((h) => h.d > 2000).length >= MIN_SKYLINE, `at least ${MIN_SKYLINE} skyline names past 2,000 m still shown`);
if (errs.length) { console.log('page errors:', errs.slice(0, 3)); ok = false; }
process.exit(ok ? 0 : 1);
