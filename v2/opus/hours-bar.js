// The time of day (Jan 2, 2027): one slider from morning to night beside Explore, and three buttons for the best-known hours. The light changes in the open page, nothing loads again.
// While it is high the city's own sun moves (main.js moveSun); when it goes behind the hills the new night takes over (night2.js: one pass over the finished picture), and going down its light comes bit by bit.
// The chosen hour stands in the address (?hour=22:30), so a copied link opens at the same light. Computers only; a phone keeps opus/hour-switch.js.
const DAY = 10 + 10 / 60, FROM = 7.5, TO = 23.5, AT = [['day', 'Day', DAY], ['dusk', 'Dusk', 20 + 40 / 60], ['night', 'Night', 22.5]], TOWER = 'v3-tower';
const LIGHTS = ['white', 'white with an orange top', 'all orange'], two = (n) => String(n).padStart(2, '0');
export const iso = (h) => { const m = Math.round(h * 60); return `2026-08-12T${two(Math.floor(m / 60))}:${two(m % 60)}:00`; };
export const read = (s) => { const m = /^(\d{1,2}):(\d\d)$/.exec(s || ''); return m ? Math.min(TO, +m[1] + +m[2] / 60) : s === 'night' ? 22.5 : s === 'dusk' ? 20 + 40 / 60 : null; };
const say = (h) => { const m = Math.round(h * 60), a = Math.floor(m / 60); return `${(a + 11) % 12 + 1}:${two(m % 60)} ${a < 12 ? 'AM' : 'PM'}`; };

// sky: { sunAt(iso) -> {az, el, …}, moveSun(sun), night() -> promise of the night, canvas, redraw, when(job) -> between two pictures (a flying camera draws one in parts), settled() -> pictures made ahead are old now }
export function installHours({ sunAt, moveSun, night, canvas, redraw, when = (job) => job(false), settled = () => {}, start = null }) {
  const q = new URLSearchParams(location.search), HORIZON = 6; let now = start ?? DAY, N = null, asked = null, shown = null, anim = 0, last = 0;
  const load = () => (asked ||= night().then((n) => (N = n)).catch((e) => { console.warn('[v2 night]', e); asked = null; return null; }));
  // the light of an hour, before the next picture. (While the camera flies the old picture stays until the new one is there; at rest the old one fades out)
  const light = (h) => when((flies) => lightNow(h, flies));
  function lightNow(h, flies) {
    const s = sunAt(iso(h));
    if (s.el > HORIZON) { if (N?.on) { if (!flies) veil(); N.set(false); settled(); } moveSun(s); shown = h; return; }
    if (!N) { load().then((n) => { if (n && now === h) light(h); }); return; }
    if (!N.on) { if (!flies) veil(); moveSun(sunAt(iso(DAY))); N.hour(s.el, s.az); N.set(true); settled(); } else N.hour(s.el, s.az); shown = h;
  }
  // over the one step between the city's own light and the night lies the picture of before, for half a second
  function veil() {
    try { const c = document.createElement('canvas'), w = Math.min(1600, canvas.width); c.width = w; c.height = Math.round(canvas.height * w / canvas.width); const g = c.getContext('2d'); g.drawImage(canvas, 0, 0, c.width, c.height); const d = g.getImageData(w >> 1, c.height >> 1, 1, 1).data; if (!d[3]) return;
      const b = canvas.getBoundingClientRect(); c.style.cssText = `position:fixed;left:${b.left}px;top:${b.top}px;width:${b.width}px;height:${b.height}px;pointer-events:none;z-index:1;transition:opacity .55s ease-out`; canvas.after(c); requestAnimationFrame(() => requestAnimationFrame(() => { c.style.opacity = 0; setTimeout(() => c.remove(), 700); })); } catch (e) {}
  }
  const css = document.createElement('style'); css.textContent = `#hour-set{display:inline-flex;align-items:center;vertical-align:top;margin-left:8px;height:44px;box-sizing:border-box;border:1px solid var(--explore-edge);border-radius:var(--explore-radius);background:var(--explore-bg);backdrop-filter:blur(10px);overflow:hidden}
    #explore #hour-set button{border:0;border-radius:0;background:none;min-width:44px;padding:0 12px;min-height:42px;backdrop-filter:none} #explore #hour-set button+button{border-left:1px solid var(--explore-edge)}
    #explore #hour-set button[aria-pressed=true]{background:#f5a623;color:#1d1408;font-weight:600} #explore #hour-set button:focus-visible,#hour-set input:focus-visible{outline:2px solid #f5a623;outline-offset:-3px}
    #hour-set label{display:flex;align-items:center;gap:10px;height:42px;padding:0 14px;border-left:1px solid var(--explore-edge);color:inherit;font:inherit;font-size:13px} #hour-set output{min-width:62px;text-align:right;font-variant-numeric:tabular-nums}
    #hour-set input{-webkit-appearance:none;appearance:none;width:170px;height:42px;margin:0;background:none;cursor:pointer}
    #hour-set input::-webkit-slider-runnable-track{height:6px;border-radius:3px;background:linear-gradient(90deg,#f3c98b 0,#9fc6ea 12%,#8fbfee 62%,#f2b36a 74%,#d9705a 79%,#44508f 84%,#161c38 92%)} #hour-set input::-moz-range-track{height:6px;border-radius:3px;background:linear-gradient(90deg,#f3c98b 0,#9fc6ea 12%,#8fbfee 62%,#f2b36a 74%,#d9705a 79%,#44508f 84%,#161c38 92%)}
    #hour-set input::-webkit-slider-thumb{-webkit-appearance:none;width:18px;height:18px;margin-top:-6px;border-radius:50%;background:#fff;border:0;box-shadow:0 0 0 1px rgba(0,0,0,.35),0 1px 4px rgba(0,0,0,.4)} #hour-set input::-moz-range-thumb{width:18px;height:18px;border-radius:50%;background:#fff;border:0;box-shadow:0 0 0 1px rgba(0,0,0,.35),0 1px 4px rgba(0,0,0,.4)}
    #explore #tower-light{margin-left:8px;width:44px;padding:0;vertical-align:top;backdrop-filter:blur(10px)} #tower-light[hidden]{display:none} #tower-light svg{display:block;margin:0 auto} #tower-light path{fill:#f6ead2;transition:fill .6s} #tower-light[data-lit="2"] path,#tower-light[data-lit="1"] .top{fill:#ff6a1a}
    @media (max-width:1000px){#hour-set input{width:110px}} @media (max-width:860px){#hour-set label{display:none}}`; document.head.append(css);
  const set = document.createElement('div'); set.id = 'hour-set'; set.setAttribute('role', 'group'); set.setAttribute('aria-label', 'Time of day');
  const bs = AT.map(([id, name, h]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = name; b.title = 'See the city at ' + say(h); b.addEventListener('click', () => { b.blur(); go(h); }); set.append(b); return b; });
  const label = document.createElement('label'), slide = document.createElement('input'), out = document.createElement('output'); Object.assign(slide, { type: 'range', min: FROM * 60, max: TO * 60, step: 5 }); slide.setAttribute('aria-label', 'Time of day'); label.append(slide, out); set.append(label);
  const tower = document.createElement('button'); tower.type = 'button'; tower.id = 'tower-light'; tower.innerHTML = '<svg width="16" height="26" viewBox="0 0 16 26" aria-hidden="true"><path class="top" d="M7.4 0h1.2v2h1.9v2h1.1v5.2H4.4V4h1.1V2h1.9z"/><path d="M3.4 10h9.2v13H16v3H0v-3h3.4z"/></svg>';
  let lit = Math.max(0, ['white', 'top', 'orange'].indexOf(q.get('tower'))); if (!q.has('tower')) try { lit = +sessionStorage.getItem(TOWER) || 0; } catch (e) {}
  const towers = () => { tower.dataset.lit = lit; tower.title = 'UT Tower lights: ' + LIGHTS[lit]; tower.setAttribute('aria-label', tower.title + '. Press for ' + LIGHTS[(lit + 1) % 3]); N?.tower(lit); };
  tower.addEventListener('click', () => { tower.blur(); lit = (lit + 1) % 3; try { sessionStorage.setItem(TOWER, lit); } catch (e) {} towers(); }); towers();
  function paint() { slide.value = Math.round(now * 60); out.textContent = say(now); slide.setAttribute('aria-valuetext', say(now)); AT.forEach(([, , h], i) => bs[i].setAttribute('aria-pressed', String(Math.abs(h - now) < .02))); tower.hidden = sunAt(iso(now)).el > -3; clear(); }
  // the name of the page stands in the middle: it makes room for the slider
  function clear() { const t = document.getElementById('hud'); if (!t || !set.isConnected) return; t.style.left = ''; const a = t.getBoundingClientRect(), d = (tower.hidden ? set : tower).getBoundingClientRect().right + 12 - a.left; if (a.width) { t.style.left = d > 0 ? `calc(50% + ${Math.ceil(d)}px)` : ''; t.style.visibility = d > 0 && a.right + d > innerWidth - 8 ? 'hidden' : ''; } }
  addEventListener('resize', clear);
  let keep = 0; const note = () => { clearTimeout(keep); keep = setTimeout(() => { const p = new URLSearchParams(location.search); if (Math.abs(now - DAY) < .02) p.delete('hour'); else { const m = Math.round(now * 60); p.set('hour', `${two(Math.floor(m / 60))}:${two(m % 60)}`); } history.replaceState(history.state, '', location.pathname + '?' + p + location.hash); settled(); }, 400); };
  // the slider: the newest place wins, one change of light a picture
  let want = null; const step = () => { const h = want; want = null; if (h != null) { light(h); if (N) towers(); } last = 0; };
  slide.addEventListener('input', () => { cancelAnimationFrame(anim); anim = 0; now = slide.value / 60; if (Math.abs(now - DAY) < .05) now = DAY; paint(); note(); want = now; if (!last) last = requestAnimationFrame(step); }); slide.addEventListener('pointerenter', load, { once: true }); set.addEventListener('pointerenter', load, { once: true }); slide.addEventListener('keydown', (e) => e.stopPropagation());
  // a button: the evening runs by in a second or two (only the light of the pass changes, that costs little), the day comes back at once
  async function go(h) {
    cancelAnimationFrame(anim); anim = 0; const el = (x) => sunAt(iso(x)).el, was = shown ?? now; now = h; paint(); note();
    if (el(h) > HORIZON) { light(h); return; } set.setAttribute('aria-busy', 'true'); await load(); set.removeAttribute('aria-busy'); if (!N || now !== h) return; towers();
    let a = was; if (el(was) > HORIZON) { for (a = 19.5; el(a) > HORIZON - .1; a += 1 / 30); } const t0 = performance.now(), ms = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 500 + 700 * Math.min(2.5, Math.abs(h - a));
    const run = (t) => { const k = ms ? Math.min(1, Math.max(0, (t - t0) / ms)) : 1, e = k * k * (3 - 2 * k), x = a + (h - a) * e; light(k < 1 ? x : h); slide.value = Math.round(x * 60); out.textContent = say(x); if (k < 1) anim = requestAnimationFrame(run); else { anim = 0; paint(); redraw(); } }; anim = requestAnimationFrame(run);
  }
  paint(); if (start != null) load().then((n) => { if (n) { light(now); towers(); } });
  const place = (n = 0) => { const t = document.getElementById('explore-toggle'); if (t) { t.after(set, tower); t.parentElement.style.whiteSpace = 'nowrap'; document.getElementById('explore-panel')?.style.setProperty('white-space', 'normal'); clear(); } else if (n < 150) setTimeout(() => place(n + 1), 200); }; place();
  return { go, light, get now() { return now; }, get night() { return N; } };
}
