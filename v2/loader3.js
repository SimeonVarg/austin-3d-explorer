// The v3 loading screen (2 Jan 2027): one morning over Austin. The picture is the first view of the opening flight, from the same camera, made with the
// city's own light (opus/night2.js and the day's sun). It starts at 5 AM; while the city loads the sky gets light, the windows go out and the sun comes
// up, as far as the measured work is done. At the end it is 10:10 AM, the hour the city opens in, and the picture turns into the living city at the same
// place. A link to an evening hour (?hour=22:30) gets the evening instead. The clock shows the true sun of August 12; every other number is counted.
// It keeps the names the rest of the page calls: loaderData, loaderGraph, loaderSceneReady, loaderStage, loaderWatch, loaderWaiting, loaderDone,
// loaderWebglFailed, __loading. The old screen is ../js/loader.js (the old map still uses it).
(function () {
  'use strict';
  const COPY = {
    brand: 'Austin 3D Explorer',
    headline: ['Austin’s under construction.', 'As usual.'],
    sub: 'The real walk to class. Not the listing’s “5 min.”',
    credit: 'Built by Simeon Varghese',
    art: 'Downtown Austin behind the Capitol dome. The night turns into morning while the city loads.',
    artEve: 'Downtown Austin behind the Capitol dome. The evening turns into night while the city loads.',
    progress: 'City loading progress',
    stage: { streets: 'Drawing the streets', blocks: '{n} blocks standing', plain: 'Putting up the buildings', trees: 'Planting the trees', light: 'Polishing the windows', open: 'Good morning, Austin', night: 'Good evening, Austin' },
    // what the city does at that hour
    am: [[0, 'Nobody is on I-35. Enjoy it.'], [6.1, 'First light. The bats are home.'], [6.8, 'Rowers on the lake. Cranes up.'], [7.2, 'Sun’s up. So is I-35.'], [8.2, 'Class at 9. You have time.'], [9.3, 'Okay. Coffee, then the city.']],
    pm: [[0, 'The sun sits on the hills.'], [19.9, 'The bats are going out.'], [20.45, 'Lights on, one window at a time.'], [21.2, 'The good part of the day.']],
    keys: [['W A S D', 'fly'], ['drag', 'look'], ['double-click', 'go there'], ['right-drag', 'circle'], ['wheel', 'up, down'], ['Shift', 'faster'], ['H', 'hide the buttons']],
    touch: [['left stick', 'fly'], ['swipe', 'look'], ['two fingers', 'up, down'], ['BOOST', 'faster']],
    // the visitor changed the hour: the same place, new light (opus/hour-switch.js)
    hour: {
      day: ['Good morning.', 'The sun is on its way.', 'Same spot, 10 AM light.'],
      dusk: ['Chasing the sunset.', 'Almost there.', 'Same spot, better sky.'],
      night: ['The sun goes down.', 'The lights come on.', 'Same spot, after dark.'],
      art: 'The place where you stood. The new light comes while the city loads.',
    },
    fail: {
      data: ['The city could not load', 'The map data did not arrive. Check your connection and try again.'],
      webgl: ['This map needs WebGL', 'Your browser or device has it switched off, so the 3D city cannot draw. Try another browser, or turn on hardware acceleration in this one.'],
      retry: 'Try again',
    },
  };
  const DATA_FAIL_S = 15, POLL_MS = 120;
  // how much of the whole each part is (measured on a first visit: the blocks and the card's programs take most of the time)
  const WEIGHT = { streets: 8, files: 7, programs: 30, blocks: 45, trees: 5, light: 5 };
  const here = (document.currentScript && document.currentScript.src) || location.href, pic = (name) => new URL('./opus/open/' + name, here).href;
  let stay = null; try { stay = JSON.parse(sessionStorage.getItem('v3-stay') || 'null'); if (!stay || !COPY.hour[stay.to] || !stay.pic || Date.now() - stay.t > 6e5 || stay.moment !== new URLSearchParams(location.search).get('moment')) stay = null; } catch (e) {}
  const tall = innerWidth / Math.max(1, innerHeight) < .9, kind = tall ? 'tall-' : 'wide-';
  // the pictures of the day: [from this percentage on, the hour in it, file]
  const AM = [[0, 5, 'm0'], [14, 6, 'm1'], [24, 6.25, 'm2'], [34, 6.5, 'm3'], [44, 6.75, 'm4'], [54, 7, 'm5'], [63, 7.25, 'm6'], [72, 7.45, 'm7'], [81, 8, 'm8'], [90, 9, 'm9'], [97, 61 / 6, 'm10']];
  const PM = [[0, 19, 'e0'], [20, 19.75, 'e1'], [37, 20.1, 'e2'], [54, 20.5, 'e3'], [68, 20 + 2 / 3, 'e4'], [82, 21, 'e5'], [95, 22.5, 'e6']];
  const Q = new URLSearchParams(location.search), ask = /(?:^|T)(\d\d):(\d\d)/.exec(Q.get('hour') || Q.get('moment') || ''), goal = ask ? (+ask[1] < 5 ? 23.5 : +ask[1] + ask[2] / 60) : 61 / 6, eve = goal >= 19.5;
  const FR = (() => { let f = eve ? PM : AM; if (tall) f = f.filter((x, i) => i % 2 === 0); if (eve) { const end = f.findIndex((x) => x[1] >= goal - .2); if (end > 0) { f = f.slice(0, end + 1); const k = 96 / f[end][0]; f = f.map((x) => [x[0] * k, x[1], x[2]]); } } return f; })();
  const timeAt = (p) => { let i = 0; while (i < FR.length - 1 && p >= FR[i + 1][0]) i++; const a = FR[i], b = FR[i + 1] || [100, eve ? goal : a[1]], k = Math.min(1, Math.max(0, (p - a[0]) / Math.max(1e-3, b[0] - a[0]))); return a[1] + (b[1] - a[1]) * k; };
  const hour = +(/T(\d\d)/.exec(new URLSearchParams(location.search).get('moment') || '') || [])[1], dark = eve || hour < 7 || hour >= 19;
  const files = new Map(), state = window.__loading = { history: [], started: performance.now(), complete: false };
  let root = null, timer = 0, shown = 0, soft = 0, then = 0, lit = -1, sceneReady = false, mapReady = false, failed = false, pendingFail = null, done = false, last = '';

  window.loaderData = (url, phase) => { files.set(url, phase); };
  window.loaderGraph = () => {}; window.loaderStage = () => update(); window.loaderWaiting = () => update();
  window.loaderSceneReady = () => { sceneReady = true; update(); };
  window.loaderWatch = (map) => { map.on('load', () => { mapReady = true; update(); }); mapReady = map.isStyleLoaded(); update(); };

  const part = (a) => (a && a[1] ? Math.min(1, a[0] / a[1]) : 0);
  const ENOUGH = .9;   // the screen lifts when the blocks in sight stand (main.js wayClear): that is about this part of the whole way; the rest comes during the flight
  let base = -1;       // the plain far blocks stand at once: the way is counted from there
  const way = (b) => { if (!b || !b[1]) return 0; if (base < 0) base = Math.min(b[0], b[1] * .6); return Math.min(1, Math.max(0, (b[0] - base) / (b[1] * ENOUGH - base))); };
  function readings() {
    let o = null; try { o = window.__opening ? window.__opening() : null; } catch (e) {}
    const plain = [...files].filter(([k]) => !String(k).startsWith('card program')), ok = plain.filter(([, v]) => v === 'done').length, errors = plain.filter(([, v]) => v === 'error').length;
    const a = window.slopesApartments, total = a?.data?.buildings?.length || 0, built = a?.count?.names?.length || 0, light = !!window.CityLighting?.stats?.draws;
    const streets = o ? o.city : sceneReady || mapReady, blocks = o && o.blocks ? o.blocks : total ? [built, total] : null, programs = o && o.programs && o.programs[1] ? o.programs : null, trees = o ? o.trees : sceneReady;
    const w = WEIGHT, all = w.streets + w.files + w.blocks + w.trees + w.light + (programs ? w.programs : 0);
    const sum = w.streets * (streets ? 1 : 0) + w.files * (plain.length ? ok / plain.length : 0) + w.blocks * way(blocks) + w.trees * (trees ? 1 : 0) + w.light * (light ? 1 : 0) + (programs ? w.programs * part(programs) : 0);
    return { streets, blocks, programs, trees, light, ok, files: plain.length, errors, percent: Math.min(99, Math.floor(100 * sum / all)) };
  }
  const say = (s, v) => s.replace(/\{(\w+)\}/g, (m, k) => v[k]);
  function stageOf(r) {
    const S = COPY.stage;
    if (done) return stay && stay.to === 'dusk' ? S.night : dark ? S.night : S.open; if (!r.streets) return S.streets;
    if (r.blocks && part(r.blocks) < 1) return r.blocks[1] > 1 ? say(S.blocks, { n: r.blocks[0].toLocaleString('en-US') }) : S.plain;
    return !r.trees ? S.trees : S.light;
  }
  // the pictures of the day, one over the other: the next two are fetched ahead, and those that lie fully under a newer one leave the card's memory
  const pics = [];
  function light(n) {
    if (stay) return; const box = root.querySelector('.o3-pic');
    const far = FR.length - 1; for (let k = 1; k <= far; k++) if (!pics[k] && (k <= n + 2 || (k === far && n > 0))) { const i = pics[k] = new Image(); i.alt = ''; i.decoding = 'async'; i.draggable = false; i.dataset.n = k; i.fetchPriority = 'low'; i.src = pic(kind + FR[k][2] + '.webp'); const next = pics.slice(k + 1).find(Boolean); next ? next.before(i) : box.append(i); }
    const top = pics[n]; if (!top) return; const on = () => { if (top.classList.contains('on')) return; top.getBoundingClientRect(); top.classList.add('on'); setTimeout(() => { box.querySelectorAll('img').forEach((i) => { if (+(i.dataset.n || 0) < n) i.remove(); }); }, 3800); };
    top.decode ? top.decode().then(on, on) : on();
  }
  const put = (id, text) => { const e = root.querySelector(id); if (e.textContent !== text) e.textContent = text; };
  function update() {
    if (!root || failed) return;
    const r = readings(), s = (performance.now() - state.started) / 1000;
    if (r.errors > 0 && r.ok === 0 && s > DATA_FAIL_S) { fail('data'); return; }
    shown = Math.max(shown, done ? 100 : r.percent); state.current = r;
    const now = shown + '|' + stageOf(r); if (now !== last) { last = now; state.history.push({ ms: Math.round(performance.now()), ...r, shown }); if (state.history.length > 600) state.history.shift(); put('#o3-stage', stageOf(r)); root.querySelector('[role=progressbar]').setAttribute('aria-valuenow', shown); }
    // the day never runs faster than it can be seen: 8 % a second at most, and it is over when the city is there
    const t = performance.now(), dt = Math.min(1, (t - then) / 1000); then = t; soft = done ? 100 : Math.min(shown, soft + 8 * dt);
    const h = timeAt(soft), m = Math.round(h * 60), H = Math.floor(m / 60); put('#o3-time', (H + 11) % 12 + 1 + ':' + String(m % 60).padStart(2, '0')); put('#o3-ap', H < 12 ? 'AM' : 'PM'); put('#o3-joke', (eve ? COPY.pm : COPY.am).filter(([x]) => h >= x).pop()[1]);
    root.style.setProperty('--go', soft / 100); const n = stay ? Math.min(4, 1 + Math.floor(soft / 25)) : FR.filter((x) => soft >= x[0]).length - 1;
    if (n !== lit) { lit = n; root.dataset.lit = n; light(n); root.classList.toggle('sun', !stay && FR[n][1] > 7.1 && FR[n][1] < 20.2); }
    if (done) root.classList.add('all');
  }
  window.loaderDone = (result) => {
    done = true; state.reveal = { ...result, ms: Math.round(performance.now()) }; state.complete = !result?.modelLate && !result?.missing?.length;
    update(); document.getElementById('veil')?.setAttribute('inert', ''); clearInterval(timer);
  };
  function fail(what) {
    if (!root) { pendingFail = what; return; } if (failed) return; failed = true; clearInterval(timer);
    const [title, body] = COPY.fail[what], box = root.querySelector('.o3-text'); root.classList.add('failed');
    box.querySelector('h1').textContent = title; box.querySelector('.o3-sub').textContent = body;
    if (what === 'data') { const b = document.createElement('button'); b.type = 'button'; b.className = 'o3-retry'; b.textContent = COPY.fail.retry; b.onclick = () => location.reload(); box.append(b); b.focus(); }
  }
  window.loaderWebglFailed = () => fail('webgl');
  const noGL = (m) => /requestedAttributes|Failed to initialize WebGL|webglcontextcreationerror/i.test(String(m || ''));
  addEventListener('error', (e) => { if (noGL(e.message) || noGL(e.error && e.error.message)) fail('webgl'); });
  addEventListener('unhandledrejection', (e) => { if (noGL(e.reason && (e.reason.message || e.reason))) fail('webgl'); });

  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  function build() {
    const veil = document.getElementById('veil'); if (!veil) return;
    root = el('section', tall ? 'o3 tall' : 'o3'); root.id = 'open3';
    const box = el('div', 'o3-pic'); box.setAttribute('role', 'img'); box.setAttribute('aria-label', stay ? COPY.hour.art : eve ? COPY.artEve : COPY.art);
    const img = (name, n, cls) => { const i = new Image(); i.alt = ''; i.decoding = 'async'; i.draggable = false; if (n) { i.dataset.n = n; i.fetchPriority = 'low'; } else i.fetchPriority = cls ? 'low' : 'high'; if (cls) i.className = cls; i.src = pic(kind + name); box.append(i); return i; };
    if (stay) { root.classList.add('stay', 'to-' + stay.to); const i = new Image(); i.alt = ''; i.draggable = false; i.src = stay.pic; box.append(i); for (let n = 1; n <= 4; n++) box.append(el('div', 'o3-sky s' + n)); }
    const first = stay ? null : veil.querySelector('img'); if (stay) { /* his own picture */ } else if (first) { first.removeAttribute('style'); first.id = ''; box.append(first); } else img(FR[0][2] + '.webp');
    const text = el('div', 'o3-text'), h = el('h1'), clock = el('div', 'o3-clock'), time = el('span'), ap = el('i'); time.id = 'o3-time'; ap.id = 'o3-ap'; clock.append(time, ap); clock.setAttribute('aria-hidden', 'true');
    (stay ? COPY.hour[stay.to].slice(0, 2) : COPY.headline).forEach((t) => h.append(el('span', '', t), ' ')); text.append(...(stay ? [] : [clock]), h, el('p', 'o3-sub', stay ? COPY.hour[stay.to][2] : COPY.sub)); if (stay) text.append(clock), clock.hidden = true;
    const foot = el('div', 'o3-foot'), row = el('div', 'o3-row'), stage = el('span'), joke = el('span'); stage.id = 'o3-stage'; joke.id = 'o3-joke'; row.append(stage, joke);
    const bar = el('div', 'o3-rail'); bar.setAttribute('role', 'progressbar'); bar.setAttribute('aria-label', COPY.progress); bar.setAttribute('aria-valuemin', 0); bar.setAttribute('aria-valuemax', 100); bar.setAttribute('aria-valuenow', 0); const sun = el('b'); sun.append(el('u')); bar.append(el('i'), sun);
    const keys = el('ul', 'o3-keys'); for (const [k, v] of matchMedia('(pointer: coarse) and (hover: none)').matches ? COPY.touch : COPY.keys) { const li = el('li'); li.append(el('kbd', '', k), ' ' + v); keys.append(li); }
    const low = el('div', 'o3-low'); low.append(keys, el('p', 'o3-credit', COPY.brand + '. ' + COPY.credit));
    foot.append(row, bar, low); root.append(box, el('div', 'o3-shade'), text, foot);
    veil.replaceChildren(root); veil.classList.add('v3'); veil.removeAttribute('aria-hidden');
    then = performance.now(); update(); timer = setInterval(update, POLL_MS); if (pendingFail) fail(pendingFail);
  }
  build();   // (this script stands after #veil in the page)
})();
