// root-opens-v2.mjs: a visitor who types the main address lands in the new app (/v2/); a link with settings (?...)
// or a place (#...), and a page under a test driver, stay on the old app. No GPU needed (it reads addresses only).
//   VERIFY_URL=http://127.0.0.1:8099 node scripts/verify/root-opens-v2.mjs
import { chromium } from 'playwright-core';
import { launch, BASE } from './chrome.mjs';
const base = BASE.replace(/\/$/, '');
const CASES = [
  // [address, a visitor (no driver flag)?, where it must end: 'v2' or 'v1']
  ['/', true, 'v2'],
  ['/index.html', true, 'v2'],
  ['/?intro=0', true, 'v1'],
  ['/?v1=1', true, 'v1'],
  ['/#lady-bird', true, 'v1'],
  ['/', false, 'v1'],          // the checks load '/' under a driver: they must keep testing the old app
  ['/?home=v2', false, 'v2'],
];
const browser = await launch(chromium, { gl: process.env.VERIFY_GL || 'swiftshader', maxMs: 120000 });
let bad = 0;
for (const [addr, visitor, want] of CASES) {
  const ctx = await browser.newContext({ viewport: { width: 800, height: 600 } });
  if (visitor) await ctx.addInitScript(() => Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false }));
  const page = await ctx.newPage();
  await page.route(/unpkg|maplibre|pmtiles|three/, (r) => r.abort());   // addresses only: the apps need not load
  try { await page.goto(base + addr, { waitUntil: 'commit', timeout: 30000 }); } catch (e) {}
  await page.waitForTimeout(1500);
  const p = new URL(page.url()).pathname;
  const got = p.startsWith('/v2/') ? 'v2' : 'v1';
  const ok = got === want;
  if (!ok) bad++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${addr.padEnd(14)} ${visitor ? 'visitor' : 'driver '}  -> ${p}  (want ${want})`);
  await ctx.close();
}
await browser.close();
console.log(bad ? `FAIL: ${bad} of ${CASES.length}` : `PASS: ${CASES.length} of ${CASES.length}`);
process.exit(bad ? 1 : 0);
