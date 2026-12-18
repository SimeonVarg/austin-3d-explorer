// v2/sky-worker.js - the moment's sky table (sky.js skyTable, 80-490 ms on the owner's class of laptop) drawn off the page's thread, so
// dragging the time-of-day slider does not freeze the page. Message in: { id, args (momentTableArgs), ozone (LOOK.MOMENT.OZONE_RGB) };
// out: { id, tab } (the buffer is transferred).
import { skyTable, setOzone } from './sky.js';
self.onmessage = (e) => {
  const { id, args, ozone } = e.data;
  setOzone(ozone);
  const tab = skyTable(...args);
  self.postMessage({ id, tab }, [tab.buffer]);
};
