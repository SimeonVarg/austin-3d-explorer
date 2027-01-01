// The v3 loading screen (31 Dec 2026). The picture is the first view of the opening flight, from the same camera, at night. While the
// city loads its lights go on, a few blocks at a time, as far as the measured work is done. Then the screen fades to the living city at
// the same place, in the morning, and the flight starts. Nothing is invented: every number is counted (main.js __opening, warm.js, loaderData).
// It keeps the names the rest of the page calls: loaderData, loaderGraph, loaderSceneReady, loaderStage, loaderWatch, loaderWaiting, loaderDone,
// loaderWebglFailed, __loading. The old screen is ../js/loader.js (the old map still uses it).
(function () {
  'use strict';
  const COPY = {
    brand: 'Austin 3D Explorer',
    headline: ['Austin’s under construction.', 'As usual.'],
    sub: 'The real walk to class. Not the listing’s “5 min.”',
    credit: 'Built by Simeon Varghese',
    art: 'Downtown Austin at night behind the Capitol dome. Its lights go on while the city loads.',
    progress: 'City loading progress',
    stage: { streets: 'Drawing the streets', blocks: '{n} blocks standing', plain: 'Putting up the buildings', trees: 'Planting the trees', light: 'Polishing the windows', open: 'Good morning, Austin', night: 'Good evening, Austin' },
    joke: [[0, 'Beats sitting on I-35.'], [20, 'The first visit is the slow one.'], [45, 'Okay, now it’s I-35.']],   // from that second on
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
  const DATA_FAIL_S = 15, POLL_MS = 400;
  // how much of the whole each part is (measured on a first visit: the blocks and the card's programs take most of the time)
  const WEIGHT = { streets: 8, files: 7, programs: 30, blocks: 45, trees: 5, light: 5 };
  const here = (document.currentScript && document.currentScript.src) || location.href, pic = (name) => new URL('./opus/open/' + name, here).href;
  let stay = null; try { stay = JSON.parse(sessionStorage.getItem('v3-stay') || 'null'); if (!stay || !COPY.hour[stay.to] || !stay.pic || Date.now() - stay.t > 6e5 || stay.moment !== new URLSearchParams(location.search).get('moment')) stay = null; } catch (e) {}
  const tall = innerWidth / Math.max(1, innerHeight) < .9, kind = tall ? 'tall-' : 'wide-';
  const LAYERS = tall ? 5 : 7, at = (n) => 4 + (n - 1) * 90 / (LAYERS - 1);   // layer 1 = the street lamps, then the windows; each goes on at this percentage
  const hour = +(/T(\d\d)/.exec(new URLSearchParams(location.search).get('moment') || '') || [])[1], dark = hour < 7 || hour >= 19;
  const files = new Map(), state = window.__loading = { history: [], started: performance.now(), complete: false };
  let root = null, timer = 0, shown = 0, lit = -1, sceneReady = false, mapReady = false, failed = false, pendingFail = null, done = false, last = '';

  window.loaderData = (url, phase) => { files.set(url, phase); };
  window.loaderGraph = () => {}; window.loaderStage = () => update(); window.loaderWaiting = () => update();
  window.loaderSceneReady = () => { sceneReady = true; update(); };
  window.loaderWatch = (map) => { map.on('load', () => { mapReady = true; update(); }); mapReady = map.isStyleLoaded(); update(); };

  const part = (a) => (a && a[1] ? Math.min(1, a[0] / a[1]) : 0);
  const ENOUGH = .78;   // the screen lifts when the blocks in sight stand (main.js wayClear): that is about this part of the whole way; the rest comes during the flight
  function readings() {
    let o = null; try { o = window.__opening ? window.__opening() : null; } catch (e) {}
    const plain = [...files].filter(([k]) => !String(k).startsWith('card program')), ok = plain.filter(([, v]) => v === 'done').length, errors = plain.filter(([, v]) => v === 'error').length;
    const a = window.slopesApartments, total = a?.data?.buildings?.length || 0, built = a?.count?.names?.length || 0, light = !!window.CityLighting?.stats?.draws;
    const streets = o ? o.city : sceneReady || mapReady, blocks = o && o.blocks ? o.blocks : total ? [built, total] : null, programs = o && o.programs && o.programs[1] ? o.programs : null, trees = o ? o.trees : sceneReady;
    const w = WEIGHT, all = w.streets + w.files + w.blocks + w.trees + w.light + (programs ? w.programs : 0);
    const sum = w.streets * (streets ? 1 : 0) + w.files * (plain.length ? ok / plain.length : 0) + w.blocks * Math.min(1, part(blocks) / ENOUGH) + w.trees * (trees ? 1 : 0) + w.light * (light ? 1 : 0) + (programs ? w.programs * part(programs) : 0);
    return { streets, blocks, programs, trees, light, ok, files: plain.length, errors, percent: Math.min(99, Math.floor(100 * sum / all)) };
  }
  const say = (s, v) => s.replace(/\{(\w+)\}/g, (m, k) => v[k]);
  function stageOf(r) {
    const S = COPY.stage;
    if (done) return stay && stay.to === 'dusk' ? S.night : dark ? S.night : S.open; if (!r.streets) return S.streets;
    if (r.blocks && part(r.blocks) < 1) return r.blocks[1] > 1 ? say(S.blocks, { n: r.blocks[0].toLocaleString('en-US') }) : S.plain;
    return !r.trees ? S.trees : S.light;
  }
  const put = (id, text) => { const e = root.querySelector(id); if (e.textContent !== text) e.textContent = text; };
  function update() {
    if (!root || failed) return;
    const r = readings(), s = (performance.now() - state.started) / 1000;
    if (r.errors > 0 && r.ok === 0 && s > DATA_FAIL_S) { fail('data'); return; }
    shown = Math.max(shown, done ? 100 : r.percent); state.current = r;
    const now = shown + '|' + stageOf(r) + '|' + Math.floor(s / 5); if (now === last) return; last = now;
    state.history.push({ ms: Math.round(performance.now()), ...r, shown }); if (state.history.length > 600) state.history.shift();
    put('#o3-num', String(shown)); put('#o3-stage', stageOf(r)); put('#o3-joke', COPY.joke.filter(([t]) => s >= t).pop()[1]);
    const bar = root.querySelector('[role=progressbar]'); bar.setAttribute('aria-valuenow', shown); bar.firstElementChild.style.transform = 'scaleX(' + shown / 100 + ')';
    let n = 0; while (n < LAYERS && shown >= at(n + 1)) n++; if (n !== lit) { lit = n; root.dataset.lit = n; root.querySelectorAll('.o3-pic img[data-n]').forEach((i) => i.classList.toggle('on', +i.dataset.n <= n)); }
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
    const box = el('div', 'o3-pic'); box.setAttribute('role', 'img'); box.setAttribute('aria-label', stay ? COPY.hour.art : COPY.art);
    const img = (name, n, cls) => { const i = new Image(); i.alt = ''; i.decoding = 'async'; i.draggable = false; if (n) { i.dataset.n = n; i.fetchPriority = 'low'; } else i.fetchPriority = cls ? 'low' : 'high'; if (cls) i.className = cls; i.src = pic(kind + name); box.append(i); return i; };
    if (stay) { root.classList.add('stay', 'to-' + stay.to); const i = new Image(); i.alt = ''; i.draggable = false; i.src = stay.pic; box.append(i); for (let n = 1; n <= 4; n++) box.append(el('div', 'o3-sky s' + n)); }
    const first = stay ? null : veil.querySelector('img'); if (stay) { /* his own picture */ } else if (first) { first.removeAttribute('style'); first.id = ''; box.append(first); } else img('dark.webp');
    if (!stay) { for (let n = 1; n <= LAYERS; n++) img('lit' + n + '.webp', n); img('red.webp', 0, 'o3-red'); }
    const text = el('div', 'o3-text'), h = el('h1'); (stay ? COPY.hour[stay.to].slice(0, 2) : COPY.headline).forEach((t) => h.append(el('span', '', t), ' '));
    text.append(el('p', 'o3-brand', COPY.brand), h, el('p', 'o3-sub', stay ? COPY.hour[stay.to][2] : COPY.sub));
    const foot = el('div', 'o3-foot'), row = el('div', 'o3-row'), left = el('div', 'o3-left'), stage = el('span'), joke = el('span'), num = el('span'), big = el('div', 'o3-big');
    stage.id = 'o3-stage'; joke.id = 'o3-joke'; num.id = 'o3-num'; num.textContent = '0'; big.append(num, el('i', '', '%')); big.setAttribute('aria-hidden', 'true'); left.append(stage, joke); row.append(left, big);
    const bar = el('div', 'o3-rail'); bar.setAttribute('role', 'progressbar'); bar.setAttribute('aria-label', COPY.progress); bar.setAttribute('aria-valuemin', 0); bar.setAttribute('aria-valuemax', 100); bar.setAttribute('aria-valuenow', 0); bar.append(el('i'));
    const keys = el('ul', 'o3-keys'); for (const [k, v] of matchMedia('(pointer: coarse) and (hover: none)').matches ? COPY.touch : COPY.keys) { const li = el('li'); li.append(el('kbd', '', k), ' ' + v); keys.append(li); }
    const low = el('div', 'o3-low'); low.append(keys, el('p', 'o3-credit', COPY.credit));
    foot.append(row, bar, low); root.append(box, el('div', 'o3-shade'), text, foot);
    veil.replaceChildren(root); veil.classList.add('v3'); veil.removeAttribute('aria-hidden');
    update(); timer = setInterval(update, POLL_MS); if (pendingFail) fail(pendingFail);
  }
  build();   // (this script stands after #veil in the page)
})();
