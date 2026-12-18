// js/drag.js ensureFiltered against the race of 2026-12-17: js/slopes-apartments.js hides a longer id list on buildings-3d
// that STARTS with some of Drag's own ids. When that clause landed first, Drag read "my first id is in the filter", skipped
// its own clause, and 2 of its 24 replaced blocks drew inside the new models. No browser: the real function in a vm.
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const source = fs.readFileSync(new URL('../../js/drag.js', import.meta.url), 'utf8');
const start = source.indexOf('  function ensureFiltered(map) {');
const end = source.indexOf('\n  }\n', start) + 4;
assert.ok(start >= 0 && end > start, 'ensureFiltered must exist in js/drag.js');
const gone = ['drag-a', 'drag-b', 'drag-c'];
function run(filter) {
  const filters = { 'buildings-3d': filter, 'buildings-roof': filter };
  const map = { getLayer: () => ({}), getFilter: (id) => structuredClone(filters[id] ?? null), setFilter: (id, f) => { filters[id] = f; } };
  const scope = vm.createContext({ _gone: gone, JSON });
  vm.runInContext(source.slice(start, end), scope);
  scope.ensureFiltered(map);
  scope.ensureFiltered(map);   // the re-assert timers: a second pass must not stack a second copy
  return filters['buildings-3d'];
}
const hidden = (f, id) => { const s = JSON.stringify(f); return s.includes(JSON.stringify(['!', ['in', ['get', 'id'], ['literal', gone]]])) && s.includes(id); };
const count = (f) => JSON.stringify(f).split(JSON.stringify(['literal', gone])).length - 1;
// 1. nothing there yet: Drag adds its clause once
let f = run(['!', ['has', 'has_parts']]);
assert.ok(hidden(f, 'drag-c') && count(f) === 1, 'Drag must add its clause to a plain filter, once');
// 2. the apartments clause got there first and shares Drag's FIRST id but not its last
const apartments = ['!', ['in', ['get', 'id'], ['literal', ['drag-a', 'other-1', 'other-2']]]];
f = run(['all', ['!', ['has', 'has_parts']], apartments]);
assert.ok(hidden(f, 'drag-c'), "Drag must still add its own clause when another pass's list happens to contain its first id");
assert.equal(count(f), 1, 'and only once');
// 3. its own clause is already there: nothing changes
const own = ['all', ['!', ['has', 'has_parts']], ['!', ['in', ['get', 'id'], ['literal', gone]]]];
f = run(own);
assert.deepEqual(f, own, 'an already-filtered layer must not be rewritten (a rewrite re-parses every tile)');
console.log('PASS: Drag adds its clause once, also beside a longer list that shares its first id, and leaves its own alone');
