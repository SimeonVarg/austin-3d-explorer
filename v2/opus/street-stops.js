// Bus stops (Claude Opus 5.6, 2026-12-30). ?opus=1, not on phones; ?stops=0 = the old tiles stop_* as before
// Where the shelters, stop poles, benches and bins stand: street-stops.json, Capital Metro's stops read out of the old tiles (zl/things/tools/stopbake.mjs). The shapes are
// in street-things.js (one shape for all, drawn in groups), the glass in street.js. When the list does not come, tiles.js keeps the old tiles.
import { STREET } from './street-base.js';
import { PHONE_QUERY } from '../look.js';
const on = STREET && new URLSearchParams(location.search).get('stops') !== '0' && new URLSearchParams(location.search).get('things') !== '0' && !matchMedia(PHONE_QUERY).matches;
const list = on ? fetch(new URL('./street-stops.json', import.meta.url)).then((r) => (r.ok ? r.json() : null)).catch(() => null) : Promise.resolve(null);
export const stops = () => list;
// one glass pane: [x, y, z, width along the kerb, height, depth] in the shape's own metres (x along the kerb, z away from the road)
export const PANES = [[-1.2, 1.26, .02, .76, 1.78, .012], [-.4, 1.26, .02, .76, 1.78, .012], [.4, 1.26, .02, .76, 1.78, .012], [1.2, 1.26, .02, .76, 1.78, .012], [1.61, 1.26, -.41, .012, 1.78, .70]];

// Names of the streets on the signs and the turned signal arms (street-names.json, zl/things/tools/names_bake.mjs), one loading for street.js and street_near.js. ?names=0 = as before
const told = STREET && new URLSearchParams(location.search).get('names') !== '0' && !matchMedia(PHONE_QUERY).matches
  ? fetch(new URL('./street-names.json', import.meta.url)).then((r) => (r.ok ? r.json() : null)).catch(() => null) : Promise.resolve(null);
export const signNames = () => told;
