// v2-being-built.mjs - the "being built now" names (v2/being-built.js): no browser, no GPU, no network.
//   node scripts/verify/v2-being-built.mjs
//
// The app reads the City of Austin's live permit feed in the visitor's browser. This check runs the app's own code on a fixed set
// of rows shaped like the feed's (taken from it on 2026-12-16, contractor and applicant fields left out) and asserts:
//   1. one site, one name: a tower's building permit and its garage permit at the same point are ONE site, with the most floors,
//      and the address and record of the building's permit, not the garage's;
//   2. a placeholder cost ($1, $1,000,000) is not shown, a real one is;
//   3. the query never asks for a person's details (contractor, applicant, description) and asks only for active, new,
//      commercial building permits of MIN_FLOORS floors or more;
//   4. main.js adds the sites to the names WITHOUT the name merge (two sites both "Being built · 6 floors" are two sites), and the
//      card's permit link is only ever a City address.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const { sitesOf, queryURL, siteFacts, BUILT } = await import(new URL('../../v2/being-built.js', import.meta.url));
let fails = 0;
const check = (name, fn) => { try { fn(); console.log('PASS', name); } catch (e) { fails++; console.log('FAIL', name, '-', e.message); } };

const L = (n) => ({ url: `https://abc.austintexas.gov/web/permit/public-search-other?t_detail=1&t_selected_folderrsn=${n}` });
const rows = [
  // one hotel tower: the building, then its garage 30 m away (the garage filed first, with the higher cost)
  { permit_location: '415 LAVACA ST', permit_class: 'C- 213 Hotels, Motels, & Tourist Cabins', number_of_floors: '30', housing_units: '1', total_job_valuation: '1', issue_date: '2026-01-21T00:00:00.000', latitude: '30.26763', longitude: '-97.74536', link: L(1) },
  { permit_location: '415 LAVACA ST UNIT GAR', permit_class: 'C- 321 Pkg Garage Bldg & Open Deck', number_of_floors: '8', housing_units: '0', total_job_valuation: '64000000', issue_date: '2025-11-02T00:00:00.000', latitude: '30.26740', longitude: '-97.74520', link: L(2) },
  // two apartment sites far apart, the same height (so the same name)
  { permit_location: '512 SABINE ST', permit_class: 'C- 105 Five or More Family Bldgs', number_of_floors: '6', housing_units: '232', total_job_valuation: '79500000', issue_date: '2026-07-01T00:00:00.000', latitude: '30.26594', longitude: '-97.73637', link: L(3) },
  { permit_location: '2300 E 2ND ST', permit_class: 'C- 105 Five or More Family Bldgs', number_of_floors: '6', housing_units: '66', total_job_valuation: '1000000', issue_date: '2026-12-01T00:00:00.000', latitude: '30.25612', longitude: '-97.71872', link: L(4) },
  // a row with no position is dropped
  { permit_location: 'NOWHERE', permit_class: 'C- 105 Five or More Family Bldgs', number_of_floors: '9', latitude: '', longitude: '' },
];
const sites = sitesOf(rows);

check('1. one site per tower, the building permit named', () => {
  assert.equal(sites.length, 3, `expected 3 sites, got ${sites.length}`);
  const h = sites.find((s) => /Lavaca/.test(s.addr));
  assert.ok(h, 'the Lavaca site is missing');
  assert.equal(h.floors, 30); assert.equal(h.addr, '415 Lavaca St'); assert.equal(h.use, 'hotel'); assert.match(h.link, /folderrsn=1$/);
  assert.equal(h.issued, '2025-11-02', 'the site started with its first permit');
});
check('2. placeholder costs hidden, real ones shown', () => {
  const f = (re) => siteFacts(sites.find((s) => re.test(s.addr))).join(' · ');
  assert.ok(!/\$/.test(f(/2nd/)), `$1,000,000 placeholder shown: ${f(/2nd/)}`);
  assert.match(f(/Sabine/), /\$79\.5 million/); assert.match(f(/Sabine/), /232 homes/);
  assert.match(f(/Lavaca/), /\$64\.0 million/, 'the garage permit carries the real cost of the site');
});
check('3. the query asks for no person and only for active new commercial buildings', () => {
  const q = new URL(queryURL({ minX: -2600, maxX: 2600, minZ: -2000, maxZ: 4200 }, new Date('2026-12-16'))).searchParams;
  const u = [...q].map(([k, v]) => `${k}=${v}`).join('&');
  for (const bad of ['contractor', 'applicant', 'description', 'phone']) assert.ok(!u.includes(bad), `the query names "${bad}"`);
  for (const need of ["status_current='Active'", "work_class='New'", "permit_class like 'C-%'", `number_of_floors >= ${BUILT.MIN_FLOORS}`, '$select=']) assert.ok(u.includes(need), `the query lacks ${need}`);
});
const main = await readFile(new URL('../../v2/main.js', import.meta.url), 'utf8');
check('4. sites skip the name merge; the permit link is a City address only', () => {
  assert.match(main, /builtItems\(VIEW\.BOUNDS\)\)\.then\(\(list\) => \{[^}]*labels\.items\.push\(\.\.\.list\)/, 'main.js no longer pushes the sites past mergeNames');
  assert.match(main, /austintexas\\\.gov/, 'the card no longer checks the link is the City\'s');
});
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
