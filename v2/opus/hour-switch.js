// Day, dusk, night (Jan 1, 2027): three buttons beside Explore. The light of an hour is built into the city when the page starts, so a new hour starts the page again.
// The visitor stays where he stands: the place of the camera and the picture he sees go into the tab's own store (sessionStorage), the loading screen (loader3.js) shows that
// picture while the new light comes, and main.js opens at that place without the opening flight. ?hourswitch=0 = without the buttons.
// After dark there is a fourth button, the lights of the UT Tower: white, white with an orange top, all orange (the University's own three settings).
import { HOURS, towerLight } from './hours.js';
const KEY = 'v3-stay', TOWER = 'v3-tower';
const AT = [['day', 'Day', '2026-08-12T10:10:00'], ['dusk', 'Dusk', '2026-08-12T20:40:00'], ['night', 'Night', '2026-08-12T22:30:00']];
const LIGHTS = ['white', 'white with an orange top', 'all orange'];
export function installHours({ map, canvas }) {
  const q = new URLSearchParams(location.search), h = +(/T(\d\d)/.exec(q.get('moment') || '') || [])[1], now = h >= 21 || h < 6 ? 'night' : h >= 20 ? 'dusk' : 'day';
  const css = document.createElement('style'); css.textContent = `#hour-set{display:inline-flex;vertical-align:top;margin-left:8px;border:1px solid var(--explore-edge);border-radius:var(--explore-radius);background:var(--explore-bg);backdrop-filter:blur(10px);overflow:hidden}
    #explore #hour-set button{border:0;border-radius:0;background:none;min-width:44px;padding:0 12px;min-height:42px} #explore #hour-set button+button{border-left:1px solid var(--explore-edge)}
    #explore #hour-set button[aria-pressed=true]{background:#f5a623;color:#1d1408;font-weight:600;cursor:default} #explore #hour-set button:focus-visible{outline-offset:-3px} #explore #hour-set[aria-busy=true] button{opacity:.6;cursor:progress}
    #explore #tower-light{margin-left:8px;width:44px;padding:0;vertical-align:top;backdrop-filter:blur(10px)} #tower-light svg{display:block;margin:0 auto} #tower-light path{fill:#f6ead2;transition:fill .6s} #tower-light[data-lit="2"] path,#tower-light[data-lit="1"] .top{fill:#ff6a1a}
    @media (max-width:400px){#explore #hour-set button{padding:0 9px}}`; document.head.append(css);
  const set = document.createElement('div'); set.id = 'hour-set'; set.setAttribute('role', 'group'); set.setAttribute('aria-label', 'Time of day');
  for (const [id, name, moment] of AT) { const b = document.createElement('button'); b.type = 'button'; b.textContent = name; b.setAttribute('aria-pressed', String(id === now)); b.title = 'See this place by ' + (id === 'dusk' ? 'dusk' : id); b.addEventListener('click', () => { b.blur(); if (id !== now) go(id, moment); }); set.append(b); }
  const all = [set]; let gone = false;
  async function go(id, moment) {
    if (gone) return; gone = true; set.setAttribute('aria-busy', 'true');
    for (const b of set.children) b.setAttribute('aria-pressed', String(b.textContent.toLowerCase() === id));
    map.stop(); const p = map.pose(), stay = { t: Date.now(), to: id, from: now, moment, pose: { center: [p.center.lng, p.center.lat], zoom: p.zoom, pitch: p.pitch, bearing: p.bearing } };
    try { stay.pic = await picture(); } catch (e) {}
    try { sessionStorage.setItem(KEY, JSON.stringify(stay)); } catch (e) { try { delete stay.pic; sessionStorage.setItem(KEY, JSON.stringify(stay)); } catch (e2) {} }
    q.set('moment', moment); q.delete('intro'); location.replace(location.pathname + '?' + q + location.hash);
  }
  // The card's picture can be read only in the moment it is drawn: ask for a new one and read it in the same turn (three tries)
  function picture(tries = 3) {
    return new Promise((ok, no) => { const look = () => requestAnimationFrame(() => {
      try { const w = Math.min(1280, canvas.width), c = document.createElement('canvas'); c.width = w; c.height = Math.round(canvas.height * w / canvas.width); const g = c.getContext('2d'); g.drawImage(canvas, 0, 0, c.width, c.height);
        const d = g.getImageData(c.width >> 1, 0, 1, c.height).data; let sum = 0; for (let i = 0; i < d.length; i += 16) sum += d[i] + d[i + 1] + d[i + 2];
        if (sum > 60) { ok(c.toDataURL('image/jpeg', .8)); return; } } catch (e) { no(e); return; }
      if (--tries > 0) { map.triggerRepaint(); look(); } else no(new Error('no picture')); });
      map.triggerRepaint(); look(); setTimeout(() => no(new Error('late')), 1500); });
  }
  if (HOURS && now !== 'day') {
    const b = document.createElement('button'); b.type = 'button'; b.id = 'tower-light'; b.innerHTML = '<svg width="16" height="26" viewBox="0 0 16 26" aria-hidden="true"><path class="top" d="M7.4 0h1.2v2h1.9v2h1.1v5.2H4.4V4h1.1V2h1.9z"/><path d="M3.4 10h9.2v13H16v3H0v-3h3.4z"/></svg>';
    let lit = Math.max(0, ['white', 'top', 'orange'].indexOf(q.get('tower'))); if (!q.has('tower')) try { lit = +sessionStorage.getItem(TOWER) || 0; } catch (e) {}
    const show = (ms) => { b.dataset.lit = lit; b.title = 'UT Tower lights: ' + LIGHTS[lit]; b.setAttribute('aria-label', b.title + '. Press for ' + LIGHTS[(lit + 1) % 3]); towerLight(lit, ms, () => map.triggerRepaint()); };
    b.addEventListener('click', () => { b.blur(); lit = (lit + 1) % 3; try { sessionStorage.setItem(TOWER, lit); } catch (e) {} show(900); }); show(0); all.push(b);
  }
  const place = (n = 0) => { const t = document.getElementById('explore-toggle'); if (t) { t.after(...all); t.parentElement.style.whiteSpace = 'nowrap'; document.getElementById('explore-panel')?.style.setProperty('white-space', 'normal'); } else if (n < 150) setTimeout(() => place(n + 1), 200); }; place();
}
