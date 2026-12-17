/**
 * v2-outer-roofs.mjs -- the plain blocks outside downtown (south bank, east, north/south/west frames) carry the roof colour measured
 * over each one in the City's 2025 aerial (data/outer/outer_roofs.json, scripts/outer_roofs.py), not one plain roof for all.
 *
 * 1. the city worker reads the file: city.stats.buildings.photoRoofs >= 90 % of the measured roofs whose block is drawn
 * 2. the drawn roof of 40 measured blocks (the 20 darkest and 20 brightest in the photo) is the photo's colour by the ground photo's
 *    own rule (street-look.js GROUND_LOOK: x GAIN x TINT, SATURATION; a roof darker than look.js OUTER_ROOFS.MIN_PHOTO raised to it)
 *    within 3 of 255 on every channel
 * 3. the drawn roofs of those 40 are not all one colour: the brightest 20's mean luminance is at least 3x the darkest 20's
 * 4. ?roofs=0: every one of the 40 is the plain roof again (look.js BUILDING_ROOF)
 * On the code before this branch 1, 2 and 3 fail (no photoRoofs stat; every roof is BUILDING_ROOF).
 *
 *   VERIFY_GL=hardware VERIFY_URL=http://127.0.0.1:8487 node scripts/verify/v2-outer-roofs.mjs
 */
import { chromium } from 'playwright-core';
import { readFile } from 'node:fs/promises';
import { launch, BASE } from './chrome.mjs';
import { GROUND_LOOK as G } from '../../v2/street-look.js';
import { LOOK } from '../../v2/look.js';

const roofs = JSON.parse(await readFile(new URL('../../data/outer/outer_roofs.json', import.meta.url), 'utf8')).roofs;
const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const want = (m) => { const k = Math.max(1, LOOK.OUTER_ROOFS.MIN_PHOTO / Math.max(1e-4, lum(m) / 1000)), c = m.map((v, i) => (v / 1000) * k * G.GAIN * G.TINT[i]), y = lum(c); return c.map((v) => Math.max(0, Math.min(255, Math.round((y + (v - y) * G.SATURATION) * 255)))); };
const sorted = Object.entries(roofs).sort((a, b) => lum(a[1]) - lum(b[1]));
const dark = sorted.slice(0, 20), bright = sorted.slice(-20);
const picks = [...dark, ...bright].map(([id, m]) => ({ id, want: want(m) }));
let ok = true;
const check = (c, msg) => { console.log((c ? 'PASS ' : '*FAIL ') + msg); ok &&= !!c; };

const browser = await launch(chromium, { maxMs: 600000 });
async function load(q) {
  const ctx = await browser.newContext({ viewport: { width: 900, height: 600 } });
  const page = await ctx.newPage();
  await page.goto(`${BASE.replace(/\/$/, '')}/v2/?intro=0${q}`, { waitUntil: 'load', timeout: 180000 });
  await page.waitForFunction(() => window.__v2 && window.__v2.city && window.__v2.city.stats, null, { timeout: 300000 });
  const res = await page.evaluate((ids) => {
    const city = window.__v2.city;
    // a roof vertex: its normal points straight up (the worker writes (0, 127, 0)); its colour is the block's roof colour
    const roofOf = (id) => {
      for (const [rec, k] of city.byId.get(id) || []) {
        const g = rec.mesh.geometry, n = g.attributes.normal.array, c = g.attributes.color.array;
        for (let v = rec.starts[k]; v < rec.starts[k] + rec.counts[k]; v++) if (n[v * 3 + 1] > 120) return [c[v * 3], c[v * 3 + 1], c[v * 3 + 2]];
      }
      return null;
    };
    return { stats: city.stats.buildings || {}, got: ids.map(roofOf) };
  }, picks.map((p) => p.id));
  await ctx.close();
  return res;
}

const on = await load('');
const off = await load('&roofs=0');
await browser.close();

const drawn = picks.filter((p, i) => on.got[i]);
check(drawn.length >= 30, `of the 40 picked measured blocks, drawn: ${drawn.length}`);
check((on.stats.photoRoofs || 0) >= 0.9 * Object.keys(roofs).length * (drawn.length / picks.length),
  `roofs coloured from the aerial: ${on.stats.photoRoofs || 0} (file: ${Object.keys(roofs).length})`);
const bad = picks.map((p, i) => [p, on.got[i]]).filter(([p, g]) => g && g.some((v, j) => Math.abs(v - p.want[j]) > 3));
check(bad.length === 0, `drawn roof = measured colour by the ground rule: ${drawn.length - bad.length} of ${drawn.length}` +
  (bad.length ? ` (e.g. ${bad[0][0].id}: drawn ${bad[0][1]}, want ${bad[0][0].want})` : ''));
const L = (arr) => { const v = arr.filter(Boolean).map(lum); return v.reduce((s, x) => s + x, 0) / Math.max(1, v.length); };
const ld = L(on.got.slice(0, 20)), lb = L(on.got.slice(20));
check(lb >= 3 * ld, `brightest 20 vs darkest 20 drawn roofs, mean luminance: ${lb.toFixed(1)} vs ${ld.toFixed(1)} (want >= 3x)`);
const plain = off.got.filter(Boolean);
check(plain.length && plain.every((c) => c.join() === plain[0].join()), `?roofs=0: all ${plain.length} roofs are one plain colour (${plain[0]})`);
console.log(ok ? 'v2-outer-roofs: PASS' : 'v2-outer-roofs: FAIL');
process.exit(ok ? 0 : 1);
