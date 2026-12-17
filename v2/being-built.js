// What is being built right now, from the City of Austin's open building-permit feed (live, read in the visitor's browser).
// The owner liked the idea of the page taking live data about the buildings; the site's own opening line is "Austin's under
// construction. As usual." So: every new building of BUILT.MIN_FLOORS floors or more that has an ACTIVE City building permit in
// and round the app's area gets a name over its site ("Being built · 30 floors"), and a click opens a card with what the permit
// says (floors, homes, use, when it was issued) and a link to the City's own record of it.
//
//   - Source: data.austintexas.gov "Issued Construction Permits" (dataset 3syk-w9eu), public, no key, open to any page (CORS *).
//     Only the fields below are asked for: never a contractor's or applicant's name, phone or address, never the free-text
//     description (it can carry people's names).
//   - One site, one name: a tower's permits come in several (the building, its garage, its shell) at the same point; permits
//     within BUILT.SAME_M of each other are one site, with the most floors, homes and cost of any of them.
//   - The answer is kept in the browser for BUILT.CACHE_H hours; a failed or slow fetch (BUILT.TIMEOUT_MS) shows nothing and
//     costs nothing else.
//   - ?built=0 turns it off.
// Every value is in BUILT (rule 11: one line to overrule).
import { toLocal, toLonLat } from './geo.js';

export const BUILT = {
  ON: true,
  URL: 'https://data.austintexas.gov/resource/3syk-w9eu.json',
  FIELDS: ['permit_location', 'permit_class', 'number_of_floors', 'housing_units', 'total_job_valuation', 'issue_date', 'status_current', 'latitude', 'longitude', 'link'],
  MIN_FLOORS: 4,                 // a site shows when one of its permits is for a new building this many floors high, or more
  SINCE_YEARS: 6,                // ...issued in the last this many years (an Active permit older than that is a stalled site)
  MARGIN_M: 1000,                // the app's camera bounds, grown by this, is the area asked for
  SAME_M: 70,                    // permits this close together are one site
  MIN_COST_USD: 1.5e6,           // a cost under this is a placeholder in the feed ($1, $1,000,000 for 66 homes), not shown
  CACHE_H: 12, CACHE_KEY: 'flyover-being-built-v1',
  TIMEOUT_MS: 8000,
  LABEL_Y_M: 14,                 // the name's height over the ground until the map outlines say what stands there now
  // the permit's class (the City's code) as a plain word; a class not here is "building"
  // (the City's commercial classes, "C- 105 Five or More Family Bldgs" and so on; 322 "Service Station" is left out: the one tall
  // one in the area, 9 floors, is plainly misfiled; 328 / 329 are "other" and say nothing)
  USE: { 103: 'homes', 104: 'homes', 105: 'apartments', 106: 'mixed use', 213: 'hotel', 318: 'entertainment', 319: 'church',
    320: 'industrial', 321: 'parking garage', 323: 'hospital', 324: 'offices', 326: 'school', 327: 'shops' },
  NAME: (s) => `Being built · ${s.floors} floors`,
};

const Q = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams();

function useOf(cls) { const m = /(\d{3})/.exec(cls || ''); return (m && BUILT.USE[+m[1]]) || 'building'; }
function titleCase(a) { return String(a || '').toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase()).replace(/\s*(\bUnit\b|\bBldg\b|--).*$/, '').trim(); }

// permits (the feed's rows) -> sites. Pure: the check script runs it on a saved answer.
export function sitesOf(rows) {
  const sites = [];
  for (const r of rows) {
    const lat = +r.latitude, lon = +r.longitude, floors = +r.number_of_floors || 0;
    if (!isFinite(lat) || !isFinite(lon) || !lat) continue;
    const [x, z] = toLocal(lon, lat);
    let s = sites.find((t) => Math.hypot(t.x - x, t.z - z) < BUILT.SAME_M);
    if (!s) { s = { x, z, floors: 0, homes: 0, cost: 0, issued: '', addr: '', uses: new Set(), link: '', rank: -1 }; sites.push(s); }
    const use = useOf(r.permit_class);
    s.floors = Math.max(s.floors, floors);
    // the address and record shown: the building's own permit (not its garage's), the tallest one
    const rank = (use !== 'parking garage' ? 1000 : 0) + floors;
    if (rank > s.rank) { s.rank = rank; s.addr = titleCase(r.permit_location); s.link = r.link?.url || r.link || ''; }
    s.homes = Math.max(s.homes, +r.housing_units > 1 ? +r.housing_units : 0);
    if (+r.total_job_valuation >= BUILT.MIN_COST_USD) s.cost = Math.max(s.cost, +r.total_job_valuation);
    if (!s.issued || (r.issue_date || '') < s.issued) s.issued = (r.issue_date || '').slice(0, 10);
    s.uses.add(use);
  }
  for (const s of sites) {
    const u = [...s.uses].filter((x) => x !== 'parking garage' && x !== 'commercial' && x !== 'building');
    s.use = u[0] || (s.uses.has('parking garage') && s.uses.size === 1 ? 'parking garage' : 'building');
    delete s.uses; delete s.rank;
  }
  return sites.filter((s) => s.floors >= BUILT.MIN_FLOORS);
}

export function queryURL(bounds, now = new Date()) {
  const M = BUILT.MARGIN_M;
  const [w, n] = toLonLat(bounds.minX - M, bounds.minZ - M), [e, s] = toLonLat(bounds.maxX + M, bounds.maxZ + M);
  const since = new Date(now.getTime() - BUILT.SINCE_YEARS * 365.25 * 864e5).toISOString().slice(0, 10);
  const where = `latitude between ${s.toFixed(5)} and ${n.toFixed(5)} and longitude between ${w.toFixed(5)} and ${e.toFixed(5)}` +
    ` and permittype='BP' and work_class='New' and permit_class like 'C-%' and status_current='Active' and number_of_floors >= ${BUILT.MIN_FLOORS}` +
    ` and issue_date > '${since}'`;
  const q = new URLSearchParams({ $select: BUILT.FIELDS.join(','), $where: where, $limit: '500' });
  return `${BUILT.URL}?${q}`;
}

async function fetchRows(bounds) {
  try {
    const c = JSON.parse(localStorage.getItem(BUILT.CACHE_KEY) || 'null');
    if (c && Date.now() - c.at < BUILT.CACHE_H * 36e5 && Array.isArray(c.rows)) return c.rows;
  } catch (e) { /* no storage */ }
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), BUILT.TIMEOUT_MS);
  try {
    const r = await fetch(queryURL(bounds), { signal: ctl.signal, credentials: 'omit' });
    if (!r.ok) return [];
    const rows = await r.json();
    try { localStorage.setItem(BUILT.CACHE_KEY, JSON.stringify({ at: Date.now(), rows })); } catch (e) { /* full */ }
    return rows;
  } catch (e) { return []; } finally { clearTimeout(t); }
}

// label items for labels.js (kind 'build'); [] when off or when the feed does not answer
export async function builtItems(bounds) {
  if (!BUILT.ON || Q.get('built') === '0') return [];
  const sites = sitesOf(await fetchRows(bounds));
  return sites.map((s, i) => ({ id: 'built-' + i, kind: 'build', name: BUILT.NAME(s), x: s.x, z: s.z, y: BUILT.LABEL_Y_M, top: 0, ids: [], site: s }));
}

// the card's lines for a site
export function siteFacts(s) {
  const f = [`${s.floors} floors`];
  if (s.use !== 'building') f.push(s.use);
  if (s.homes) f.push(`${s.homes.toLocaleString('en-US')} homes`);
  if (s.cost) f.push(`$${s.cost >= 1e8 ? Math.round(s.cost / 1e6) : (s.cost / 1e6).toFixed(1)} million`);
  if (s.issued) f.push('permit ' + new Date(s.issued + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', year: 'numeric' }));
  return f;
}
