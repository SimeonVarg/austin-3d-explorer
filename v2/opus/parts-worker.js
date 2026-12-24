// opus/parts.js in a worker: the number lists of windows and walls (Claude Opus 5.6, 23 Dec)
import { work } from './parts.js';
onmessage = (ev) => { const { no, list } = ev.data; let out = null; try { out = work(list); } catch (e) { console.warn('[parts] worker', e.message); }
  const own = []; for (const r of out || []) for (const v of Object.values(r)) if (v?.buffer) own.push(v.buffer); postMessage({ no, out }, own); };
