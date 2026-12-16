// A new density is built BEHIND the authored buildings already drawn, never in
// their place. Runs the real js/slopes-apartments.js against a stub map with
// a build that the test finishes by hand: no browser, no renderer.
//
// Why: the graphics probe steps a slow desktop down to Performance ~11 s after
// the veil, which halves this file's density. The old path dropped the group
// first, so every authored building stood as its plain legacy box for the
// whole rebuild (measured: West Campus boxed from 18 to 33 s after the veil on
// a 2019 Intel MacBook Pro, 2560x1300).
//
//   node scripts/verify/apartment-rebuild-behind.mjs          PASS
//   node scripts/verify/apartment-rebuild-behind.mjs --break  the old drop-first path: FAIL
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

let source = fs.readFileSync(new URL('../../js/slopes-apartments.js', import.meta.url), 'utf8');
if (process.argv.includes('--break')) {
  const behind = 'if (rebuildBehind()) dropAreas(); else dropGroup();';
  assert.ok(source.includes(behind), 'the rebuild-behind branch is where this check expects it');
  source = source.replace(behind, 'dropGroup();');
}
const at = source.lastIndexOf('})();');

const noop = () => {};
const layers = { 'buildings-3d': { filter: ['has', 'id'] }, 'buildings-labels': { field: ['get', 'name'] } };
const map = {
  style: {},
  isStyleLoaded: () => true,
  getLayer: id => layers[id],
  getFilter: id => layers[id].filter,
  setFilter(id, value) { layers[id].filter = value; },
  getLayoutProperty: id => layers[id].field,
  setLayoutProperty(id, key, value) { layers[id].field = value; },
  getSource: () => null,
  triggerRepaint: noop,
  once: noop,
};
const scene = new Set();
let disposed = 0;
const group = name => ({ name, traverse(fn) { fn({ geometry: { dispose() { disposed++; } } }); } });
const location = { search: '?slopes=0' };   // the boot poll stays out; the test drives the file
const window = {
  location, __map: map, SLOPES: { on: true }, GFX: { preset: 'balanced' },
  slopes: { root: {}, frames: 100, onSwitch: noop, add: g => scene.add(g), remove: g => scene.delete(g) },
};
const quietConsole = { ...console, log: noop };
const scope = vm.createContext({ window, location, URLSearchParams, console: quietConsole,
  setTimeout: noop, clearTimeout: noop, setInterval: noop, clearInterval: noop });

// The real file, with build() swapped for one the test resolves by hand.
vm.runInContext(source.slice(0, at) + `window.test = {
  builds: [],
  setup(map, g) {
    _map = map; _group = g; window.slopes.add(g); _lastDetail = detailNow();
    _data = { buildings: [{ id: 'authored', name: 'Authored', labelOverride: true }],
      replacedBuildingIds: ['authored'], replacedNames: ['Authored'] };
    build = () => new Promise(resolve => window.test.builds.push(g2 => { _lastDetail = detailNow(); resolve(g2); }));
  },
  get group() { return _group; },
  get building() { return !!_building; },
};` + source.slice(at), scope);
const api = window.test;
const settle = () => new Promise(r => setImmediate(r));   // startBuild chains build() behind the area queue

async function run(lite) {
  window.LITE_PROFILE = lite ? { on: true } : undefined;
  window.GFX.preset = 'balanced';
  scene.clear(); api.builds.length = 0; disposed = 0;
  const old = group('balanced'), next = group('performance');
  api.setup(map, old);
  window.applySlopesApartments(map); await settle();
  assert.equal(api.builds.length, 0, 'no rebuild while the density is unchanged');

  window.GFX.preset = 'performance';           // what the probe's downgrade does
  window.applySlopesApartments(map); await settle();
  assert.equal(api.builds.length, 1, 'a new density starts one rebuild');
  window.applySlopesApartments(map); await settle();   // the hooks and the late poll re-apply while it runs
  assert.equal(api.builds.length, 1, 're-applying during the rebuild does not start a second one');
  return { old, next, during: { group: api.group, inScene: scene.has(old), disposed, filter: layers['buildings-3d'].filter } };
}

// Desktop: the old group stays drawn and keeps the legacy prisms hidden until the new one lands.
{
  const { old, next, during } = await run(false);
  assert.equal(during.group, old, 'DESKTOP: the authored buildings left the scene during the rebuild (the old drop-first path)');
  assert.ok(during.inScene && during.disposed === 0, 'the old group is still drawn, not disposed');
  assert.ok(JSON.stringify(during.filter).includes('authored'), 'the legacy prism stays hidden while the old group stands in');
  api.builds[0](next); await settle();
  assert.equal(api.group, next, 'the new group takes over when it lands');
  assert.ok(scene.has(next) && !scene.has(old), 'swapped in one step: the new group drawn, the old one gone');
  assert.equal(disposed, 1, 'the old group is disposed once');
}
// Phone profile: two groups at once is its memory peak, so it keeps drop-then-build.
{
  const { during } = await run(true);
  assert.equal(during.group, null, 'PHONE: the old group is dropped before the rebuild');
}
console.log('PASS: a density change builds behind the drawn authored buildings and swaps in one step; a phone still drops first; no second build while one runs');
