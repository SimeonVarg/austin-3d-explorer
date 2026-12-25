// The trees do not stand in the page's one line of jobs while the loading screen is up (Claude Opus 5.6, 24 Dec). There each of their some 200 small steps waited behind the steps of all blocks,
// and on a busy laptop the opening flight went over bare fields for twelve seconds. Now they work for .12 s at a time and let the others go on in between: each wait costs as much as the others need, half a second and more there. After the loading screen: the line, as before. ?treesfirst=0 = off.
import { rest } from './pace.js';
const ON = new URLSearchParams(globalThis.location?.search ?? '').get('treesfirst') !== '0', MS = 120; let from = 0;
export function turn() {
  const B = globalThis.__bake; if (!ON || !B?.on || B.seen) return rest();
  if (performance.now() - from < MS) return null;
  return new Promise((r) => setTimeout(() => { from = performance.now(); r(); }));
}
