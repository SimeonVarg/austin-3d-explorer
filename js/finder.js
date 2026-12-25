/**
 * finder.js — "Where should I live?" The apartment finder.
 *
 * The first thing a visitor meets once the opening flight lands: a panel (left
 * on desktop, a bottom sheet on a phone) that asks for a major — or imports the
 * student's own class schedule — and a commute mode, and answers with every
 * home the app knows ranked by minutes to that student's classes. The city
 * shows the same answer: the ground is coloured by minutes, the homes are
 * numbered pins, choosing one flies there and draws the way to the top class
 * buildings, and a tray holds up to three homes side by side.
 *
 * WHAT IT READS (all static, same-origin, fetched once when the panel first
 * opens — never on a visit that does not open it):
 *   data/finder/homes.json           scripts/bake_finder_homes.py
 *   data/finder/major-buildings.json scripts/bake_finder_majors.py
 *   data/finder/transit.json         scripts/bake_finder_transit.py
 *   data/walk_graph.json             scripts/bake_walk.py (the walking router's graph)
 * The arithmetic is js/finder-core.js; the header there is the formula.
 *
 * THE SCHEDULE NEVER LEAVES THE BROWSER. The import is js/wayfind.js's own
 * (Google / Apple / UT paste / photo), reused through its import-only door:
 * this file sets `window.__wayfindImportOnly` and loads wayfind.js a second
 * time, which installs the store and the egress guard (§12) exactly as the
 * walking feature does, but no router button, sheet or day view. WAYFIND.on
 * stays false. The finder reads only building codes and meeting-day counts off
 * the published schedule, keeps them in memory, and makes no network call of
 * its own except the four GETs above. scripts/verify/finder-static.mjs checks
 * that by reading this file.
 *
 * NOT live-here.js. That preview (?livehere=1) is a week planner for three
 * hard-coded homes and routes through wayfind's UI router, which needs the
 * walking feature switched on. This ranks every home, needs no router UI, and
 * stands down when ?livehere=1 is asked for so the two never share the screen.
 *
 * Every taste value — colours, sizes, copy, thresholds, first-visit behaviour —
 * is one line in FINDER below (CLAUDE.md rule 11); finder.css holds the rest.
 */
// finder-core.js (and through it walkgraph.js) are imported when the panel
// first loads its data (ensureLoaded), NOT with this file: a visit that never
// opens the panel, and every cold load before the flight lands, must not pay for
// the router's graph code (scripts/verify/img-import.mjs gate 1 asserts it).
let core = null, decodeWalkGraph = null;

const q = new URLSearchParams(location.search);

// ══════════════════════════════════════════════════════════════════════════
// TASTE BLOCK
// ══════════════════════════════════════════════════════════════════════════
const FINDER = {
  on: true,
  // Any of these URL flags = 1 means a capture or another feature owns the
  // screen, and the finder does not appear at all. `?finder=0` also turns it
  // off; `?finder=1` opens it at once (no waiting for the flight).
  standDownOn: ['clip', 'autopilot', 'timelapse', 'tour', 'sliderdemo', 'livehere'],

  // ── the first visit ──────────────────────────────────────────────────────
  // During the intro only a small "Where should I live?" pill is on screen, so
  // the flight is untouched. When the flight LANDS the panel opens by itself:
  // fully on a desktop, as a short sheet on a phone (the city stays visible).
  // A visitor who takes the controls mid-flight is exploring, so they keep the
  // pill; one who closed the finder last time is not re-opened.
  firstVisit: {
    // 2026-10-10: ships as the small pill. The owner's chosen design is the panel open on landing ('open', and 'peek'
    // on a phone), with the ground coloured by minutes: that changes the first screen of the site for every visitor,
    // so it waits for him to see it on the live site first (`?finder=1` shows it). One line each to switch.
    openWhenLanded: 'pill',       // desktop: 'open' | 'pill'
    openWhenLandedPhone: 'pill',  // phone:   'peek' | 'open' | 'pill'
    openIfIntroCancelled: false,
    landedDelayMs: 700,           // a beat after the flight settles
    noIntroDelayMs: 1200,         // no flight on this URL: after the veil is gone
    pollMs: 300,
    rememberClosed: true,
  },
  // The bottom-sheet layout (and the in-sheet compare table) applies when this media query matches: a narrow window,
  // or a touch screen up to a tablet's width. KEEP IN SYNC WITH the @media line above ".fd-handle" in finder.css.
  sheetQuery: '(max-width: 650px), (pointer: coarse) and (max-width: 1024px)',
  prefsKey: 'austin3d.finder.ui', // per-viewer prefs ONLY: major id, mode, heat, closed

  data: {
    homes: 'data/finder/homes.json',
    majors: 'data/finder/major-buildings.json',
    transit: 'data/finder/transit.json',
    graph: 'data/walk_graph.json',
  },

  // ── the answer ───────────────────────────────────────────────────────────
  defaultMode: 'either',          // 'walk' | 'bus' | 'either'
  defaultTargets: [['MAI', 1]],   // before a major is chosen: the Main Building
  showDorms: true,                // UT residence halls in the list
  // Pins further than this from the middle of the view are hidden (the chosen
  // and compared homes always show). From East Riverside, campus is 6 km off
  // and its 45 pins stacked up on the horizon behind the title bar (phase 2).
  pinMaxKm: 3.2,
  pins: {
    // MapLibre snaps a DOM marker to a whole pixel only when its last update was
    // not caused by a camera event (placed, or a move that just ended); after a
    // WebGL context restore it re-places them unsnapped, so every pin shifts by
    // up to half a pixel and context-restore.mjs saw 0.65% of the frame change.
    // true = always unsnapped: the same pixels before and after any restore.
    subpixel: true,
  },
  rowBuildings: 4,                // buildings listed under a selected row
  liveBus: q.get('livebus') !== '0',   // the live bus line under a selected home (js/finder-live.js)
  // The bus on the map and in the ranking (the pathfinder pass, 2026-10-10). Each is a switch with a URL override;
  // the numbers they use (the margin a bus must win by, the moment the ranking asks for) are in js/finder-bus.js's BUS.
  bus: {
    rank: q.get('busrank') !== '0',   // every home's bus trip by the TIMETABLE joins the ranking (not live)
  },
  trip: {
    on: q.get('tripmap') !== '0',     // draw the selected home's bus trip on the map
    routeColour: true,                // the bus leg in the route's own colour from the baked slice (false = route.busColour)
    stopRadiusPx: 5.5,                // board / change / alight stops
    stopFill: '#fff4d8',
    stopStrokePx: 3,
    labels: true,                     // a small tag at the board and the alight stop
  },
  liveBuses: {
    // "Show live buses": the buses of the routes in the selected trip, nothing else. OFF until the visitor ticks it
    // (`?livebuses=1` ticks it for a capture; `?livebuses=0` removes the switch).
    available: q.get('livebuses') !== '0',
    on: q.get('livebuses') === '1',
  },
  compareMax: 3,
  compareBuildings: 6,            // rows in a compare card

  // Minutes -> colour. Green is close, red is far, violet is a long bus
  // ride. Measured against the city: the first ramp ran pale gold -> amber,
  // the app's own accent, and on the warm tan ground a whole campus of 5-15
  // minute cells read as NO colour at all (phase 2, heat on vs off frames).
  // Pins, heat and legend all read this one ramp.
  ramp: [[4, '#1fb87a'], [10, '#8ccf4d'], [15, '#e9cf3c'], [22, '#f39237'],
         [30, '#e04e4e'], [45, '#b23a7a'], [60, '#5e3a8f']],
  legendTicks: [5, 15, 30, 45, 60],

  heat: {
    on: true,                     // default for the "colour the map" switch
    // 'slab': a thin fill-extrusion resting on the pavement slabs, depth-sorted
    //   under the buildings (js/ground.js's paths are extrusions that paint
    //   over any flat layer beneath them — wayfind.js §6 learned this).
    // 'wash': a flat fill drawn over everything, buildings included.
    render: 'slab',
    cellM: 90,                    // walking-area cell size
    baseM: 0.26,                  // just above GROUND.pathRaise (0.22 m)
    heightM: 0.30,
    opacity: 0.55,
    washOpacity: 0.3,
    overlap: 1.03,                // cells drawn 3% oversize: no hairline seams between them
    fadeZoom: [16.8, 17.8],       // gone by walking height
  },
  route: {
    topN: 3,                      // routes drawn to this many top class buildings
    walkColour: '#fff4d8',        // wayfind's day ribbon colour
    busColour: '#8fd3ff',         // wayfind's "via" blue: a different kind of leg
    widthPx: 4,
    casingPx: 2,
    casingColour: 'rgba(38,20,4,.6)',
    linkDash: [1.2, 1.4],         // straight connections we drew ourselves
    linkOpacity: 0.75,
  },
  fly: {
    durationMs: 1600,
    walkPitch: 50,
    pitchZoomLoss: 0.35,          // a pitched view sees less ground than the flat fit
    // NOT A TASTE VALUE. js/controls.js takes the camera back (and stops any
    // ease) the moment the eye is above its altitude ceiling, ALT_MAX = 900 m.
    // The first fly-to aimed at 1.5 km up, so it was stopped on its first frame
    // and the camera never moved (phase 2). Every target is raised in zoom
    // until the eye is under this, and flights use easeTo, not flyTo, whose
    // zoom-out arc climbs through the ceiling on any long hop.
    maxAltM: 760,
    maxZoom: 17.4,
    marginPx: 56,
    homeMarginPx: [90, 110],      // the selected home stays this far inside the free area (sideways; top and bottom: title, hint)
    busZoom: 16.0,
    busPitch: 58,
    busFaceCampus: [-97.7394, 30.2861], // bus homes look toward the UT Tower
    // A home whose trip is by bus is framed on the WHOLE trip (the home, both stops, the door). That needs the eye above the
    // controller's 900 m ceiling (see maxAltM), and an ease is stopped up there, so this view is reached by the finder's own
    // glide (a jump a frame at a time), which stops the moment the visitor moves the camera. `on: false` keeps the old view.
    tripFit: { on: true, pitch: 40, maxZoom: 16.2, minZoom: 12.5, ms: 1400 },
  },

  copy: {
    pill: 'Where should I live?',
    kicker: 'UT AUSTIN · APARTMENT FINDER',
    title: 'Where should I live?',
    lede: 'Tell us your major, or import your schedule. Every home on the map, ranked by minutes to your classes.',
    majorLabel: 'Your major',
    majorPlaceholder: (n) => 'Search ' + n + ' majors…',
    majorNone: 'No major matches. Try a shorter word.',
    or: 'or',
    importBtn: 'Import my class schedule',
    importNote: 'Your schedule stays in this browser and is never uploaded. Importing a calendar link contacts its provider.',
    importOff: 'Schedule import is turned off for this visit.',
    importUnavailable: 'The schedule import could not load. Reload to try again.',
    usingSchedule: (n, b) => 'Using your schedule: ' + n + (n === 1 ? ' class meeting' : ' class meetings') +
      ' a week in ' + b + (b === 1 ? ' building.' : ' buildings.'),
    useMajor: 'Use a major instead',
    useSchedule: 'Use my schedule',
    modeLabel: 'Getting to class',
    modes: { walk: 'Walk', bus: 'Bus', either: 'Either' },
    basisDefault: 'Pick your major to rank these by your classes. Until then: minutes to the Main Building.',
    basisSolid: (m) => 'Ranked by where ' + m + ' classes met in Fall 2026, across the first three years of the degree.',
    basisEstimated: (m, pct) => 'This one is an estimate: about ' + pct + '% of ' + m +
      '’s first three years are core and elective classes that meet all over campus, so these buildings are a best guess. Import your schedule for your real ones.',
    basisSchedule: 'Ranked by the buildings your own classes meet in, weighted by how often you go.',
    dropped: (pct, codes) => pct + '% of these classes meet where the walking map has no door (' + codes +
      '), so they are left out.',
    listTitle: (n) => n + (n === 1 ? ' home' : ' homes') + ', closest first',
    unavailable: {
      walk: (n) => n + (n === 1 ? ' home needs' : ' homes need') + ' the bus (East Riverside). Choose Bus or Either to see ' + (n === 1 ? 'it.' : 'them.'),
      bus: (n) => n + (n === 1 ? ' home is' : ' homes are') + ' a walk, not a bus ride. Choose Walk or Either to see ' + (n === 1 ? 'it.' : 'them.'),
      either: (n) => n + (n === 1 ? ' home has' : ' homes have') + ' no route to these buildings.',
    },
    minutes: (lo, hi) => lo + '–' + hi,
    minUnit: 'min',
    avgNote: 'average trip to your classes',
    how: { walk: 'walk', bus: 'bus', mixed: 'walk + bus' },
    dorm: 'UT residence hall',
    // One row: how the average trip to the classes is made, said as a range. A bus is "about": the timetable's range.
    via: { walk: (r) => 'walk ' + r + ' min', bus: (r) => 'bus about ' + r + ' min on class days', mixed: (r) => 'walk + bus about ' + r + ' min on class days' },
    tripBoard: (route, name) => 'Board ' + route + ' · ' + name.replace(/^\d+-/, ''),
    tripChange: (route, name) => 'Change to ' + route + ' · ' + name.replace(/^\d+-/, ''),
    tripAlight: (name) => 'Get off · ' + name.replace(/^\d+-/, ''),
    liveBusesToggle: 'Show live buses',
    liveBusesDown: 'Live bus data is not answering right now, so no buses are drawn.',
    liveBusesNone: 'Select a home that is reached by bus to see its buses.',
    liveBusesOn: (routes) => 'Live buses on ' + (routes.length === 1 ? 'route ' : 'routes ') + routes.join(', ') + '. Only these routes are shown.',
    busLeg: (route, name, kind) => kind + ' ' + route + ' · ' + name.replace(/^\d+-/, ''),
    busTimes: (dep, board) => 'bus leaves ' + board + ' at ' + dep,
    busNote: (arrive) => 'Bus times: weekday, arriving by ' + arrive + ', from the CapMetro timetable. UT shuttles run only when classes are in session, every 15–20 min, and not on Saturdays.',
    compareAdd: 'Compare',
    compareOn: 'In compare',
    compareFull: 'Compare holds three homes. Remove one first.',
    compareTitle: 'Side by side',
    compareRemove: (n) => 'Remove ' + n + ' from compare',
    compareClear: 'Clear',
    heatToggle: 'Colour the map by minutes',
    legendTitle: 'Minutes to your classes',
    hide: 'Hide the finder',
    expand: 'Show the list',
    collapse: 'Show more city',
    loading: 'Loading paths and homes…',
    loadFail: 'The finder could not load its data. Reload to try again.',
    sourcesTitle: 'Where these numbers come from',
    sources: (asOf) => 'Walking: OpenStreetMap paths (' + (asOf || 'snapshot') +
      '), at a brisk to slow pace, with traffic lights and stairs counted, to the bus stop too. Buses: CapMetro timetable. The list counts one ride, no transfers, on class days (weekday mornings), and only where the bus beats walking by 3 minutes; live times appear under a home you select. ' +
      'Majors: the 2026–27 catalog’s first three years, with the rooms those courses used in Fall 2026. ' +
      (/\/v[23]\//.test(location.pathname) ? '' : 'Riverside has no 3D buildings yet, but its pins and colours are accurate.'),   // (v2 has them)
    pinLabel: (n, name, t) => '#' + n + ' ' + name + ', ' + t + ' minutes',
  },
};
window.FINDER = FINDER;

// ══════════════════════════════════════════════════════════════════════════
// ON / OFF
// ══════════════════════════════════════════════════════════════════════════
const standDown = !FINDER.on || q.get('finder') === '0' ||
  FINDER.standDownOn.some(k => q.get(k) === '1') ||
  document.documentElement.classList.contains('clip');

if (!standDown) boot();

function boot() {
  const C = FINDER.copy;
  const S = {
    view: 'pill',           // 'pill' | 'peek' | 'open'
    loaded: false, loading: null, failed: false,
    G: null, homes: [], majors: [], transit: null, graphAsOf: null,
    majorId: null, mode: FINDER.defaultMode, heat: FINDER.heat.on,
    basis: 'default',       // 'default' | 'major' | 'schedule'
    schedule: null,         // [[code, meetings/week]] — codes and counts only
    preferMajor: false,     // the student chose "use a major instead"
    result: null, selected: null, hot: null, compare: [],
    markers: new Map(), destMarkers: [],
    importReady: false, importLoading: null,
    // the bus (js/finder-bus.js): the baked slice + a cache of timetable trips, the module, the trip on screen, the live buses
    slice: null, busData: null, busLoad: null, fb: null, busStats: null, trip: null,
    liveOn: FINDER.liveBuses.on && FINDER.liveBuses.available, liveH: null, glideId: 0,
  };
  const prefs = loadPrefs();
  S.preferMajor = !!prefs.preferMajor;   // "use a major instead" survives a reload (I12)
  S.restoredPref = true;
  if (prefs.mode && FINDER.copy.modes[prefs.mode]) S.mode = prefs.mode;
  if (typeof prefs.heat === 'boolean') S.heat = prefs.heat;
  if (prefs.major) S.majorId = prefs.major;
  if (q.get('major')) S.majorId = q.get('major');
  if (q.get('mode') && FINDER.copy.modes[q.get('mode')]) S.mode = q.get('mode');

  // ── DOM ──────────────────────────────────────────────────────────────────
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };
  const pill = el('button', null, C.pill); pill.id = 'fd-pill'; pill.type = 'button';
  pill.setAttribute('aria-controls', 'finder'); pill.setAttribute('aria-expanded', 'false');

  const root = el('aside'); root.id = 'finder'; root.hidden = true;
  root.setAttribute('aria-label', C.title);
  root.innerHTML = `
    <button class="fd-handle" type="button" aria-label="${C.expand}"><span></span></button>
    <header class="fd-head">
      <p class="fd-kicker"></p><h1 class="fd-title"></h1>
      <button class="fd-hide" type="button"></button>
      <p class="fd-lede"></p>
    </header>
    <section class="fd-ask">
      <label class="fd-lab" for="fd-major"></label>
      <div class="fd-combo">
        <input id="fd-major" type="text" autocomplete="off" spellcheck="false" role="combobox"
          aria-autocomplete="list" aria-expanded="false" aria-controls="fd-majors">
        <ul id="fd-majors" class="fd-majors" role="listbox" hidden></ul>
      </div>
      <div class="fd-import-row"><span class="fd-or"></span>
        <button class="fd-import" type="button"></button></div>
      <p class="fd-sched" hidden><span></span> <button class="fd-link fd-swap" type="button"></button></p>
      <div class="fd-lab fd-mode-lab"></div>
      <div class="fd-modes" role="radiogroup"></div>
      <p class="fd-basis"></p>
    </section>
    <section class="fd-results">
      <div class="fd-list-head"><h2 class="fd-list-title"></h2></div>
      <p class="fd-status" role="status"></p>
      <ol class="fd-list"></ol>
      <p class="fd-unav"></p>
      <div class="fd-priv"></div>
      <details class="fd-src"><summary></summary><p class="fd-src-text"></p><p class="fd-bus-note"></p></details>
    </section>
    <footer class="fd-foot">
      <label class="fd-heat"><input type="checkbox"> <span></span></label>
      <label class="fd-livebuses" hidden><input type="checkbox"> <span></span></label>
      <p class="fd-livebuses-note" hidden></p>
      <div class="fd-legend"><div class="fd-legend-title"></div><div class="fd-ramp"></div><div class="fd-ticks"></div></div>
    </footer>`;
  const tray = el('div'); tray.id = 'fd-tray'; tray.hidden = true;
  tray.setAttribute('aria-label', C.compareTitle);
  document.body.append(pill, root, tray);

  const $ = (s) => root.querySelector(s);
  $('.fd-kicker').textContent = C.kicker;
  $('.fd-title').textContent = C.title;
  $('.fd-hide').textContent = '×'; $('.fd-hide').setAttribute('aria-label', C.hide); $('.fd-hide').title = C.hide;
  $('.fd-lede').textContent = C.lede;
  $('.fd-lab').textContent = C.majorLabel;
  $('.fd-or').textContent = C.or;
  $('.fd-import').textContent = C.importBtn;
  $('.fd-import').title = C.importNote;
  // Said out loud under the button, not only as a hover tooltip a touch screen never shows (I11).
  { const note = el('p', 'fd-import-note', C.importNote); $('.fd-import-row').after(note); }
  $('.fd-mode-lab').textContent = C.modeLabel;
  $('.fd-heat span').textContent = C.heatToggle;
  $('.fd-heat input').checked = S.heat;
  $('.fd-livebuses span').textContent = C.liveBusesToggle;
  $('.fd-livebuses').hidden = !FINDER.liveBuses.available;
  $('.fd-livebuses input').checked = S.liveOn;
  $('.fd-legend-title').textContent = C.legendTitle;
  $('.fd-src summary').textContent = C.sourcesTitle;
  for (const m of ['walk', 'bus', 'either']) {
    const b = el('button', 'fd-mode', C.modes[m]); b.type = 'button'; b.dataset.mode = m;
    b.setAttribute('role', 'radio');
    b.onclick = () => { S.mode = m; savePrefs(); renderModes(); recompute(); };
    $('.fd-modes').append(b);
  }
  buildLegend();

  // The app flies on W A S D and friends; typing a major must not fly the
  // camera (controls.js ignores INPUT targets, this covers the buttons too).
  // (24 Dec) But a button does nothing with these letters: after a click on Bus the city must still fly.
  const steers = (e) => /^Key[WASDQE]$/.test(e.code) && !/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName);
  for (const n of [root, tray]) {
    n.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.preventDefault(); if (closeImport()) return e.stopPropagation(); if (S.selected) select(null); else setView('pill', true); }
      if (!steers(e)) e.stopPropagation();
    });
    n.addEventListener('keyup', (e) => { if (!steers(e)) e.stopPropagation(); });
  }

  // Walk / Bus / Either is a radio group: the arrow keys move between its buttons (I13).
  $('.fd-modes').addEventListener('keydown', (e) => {
    const k = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key]; if (!k) return;
    const bs = [...$('.fd-modes').querySelectorAll('.fd-mode')], i = bs.indexOf(document.activeElement); if (i < 0) return;
    e.preventDefault(); const n = bs[(i + k + bs.length) % bs.length]; n.focus(); n.click();
  });
  // The finder shares the screen with Explore and, on a sheet layout, with the Graphics and Recommendations sheets:
  // they take turns (I01, I02). Each of them announces itself with an event; the finder steps back to its pill.
  window.addEventListener('explore:opened', () => { if (S.view !== 'pill') setView('pill', false); });
  window.addEventListener('panel:opened', () => { if (isPhone() && S.view !== 'pill') setView('pill', false); });
  pill.onclick = () => setView(isPhone() ? 'peek' : 'open', true);
  $('.fd-hide').onclick = () => setView('pill', true);
  $('.fd-handle').onclick = () => setView(S.view === 'open' ? 'peek' : 'open', true);
  $('.fd-heat input').onchange = (e) => { S.heat = e.target.checked; savePrefs(); drawHeat(); };
  $('.fd-livebuses input').onchange = (e) => { S.liveOn = e.target.checked; syncLiveBuses(); };
  $('.fd-import').onclick = openImport;
  $('.fd-swap').onclick = () => { S.preferMajor = !S.preferMajor; savePrefs(); recompute(); };
  window.addEventListener('resize', () => { if (S.view === 'peek' && !isPhone()) setView('open'); else placeTray(); });
  // Desktop: the tray floats beside the panel. Phone: it sits inside the
  // sheet above the list (finder.css says why).
  function placeTray() {
    if (isPhone()) { if (tray.parentNode !== root) root.insertBefore(tray, $('.fd-results')); }
    else if (tray.parentNode !== document.body) document.body.append(tray);
  }

  // ── the major search ─────────────────────────────────────────────────────
  const input = $('#fd-major'), listbox = $('#fd-majors');
  let active = -1, matches = [];
  function majorName(m) { return m.name + (m.degree ? ' (' + m.degree + ')' : ''); }
  function renderMajors() {
    const t = input.value.trim().toLowerCase();
    matches = S.majors.filter(m => !t || (m.name + ' ' + m.degree + ' ' + m.college).toLowerCase().includes(t));
    listbox.replaceChildren();
    if (!matches.length) {
      const li = el('li', 'fd-none', C.majorNone); listbox.append(li);
    }
    matches.forEach((m, i) => {
      const li = el('li', 'fd-opt'); li.id = 'fd-opt-' + m.id; li.setAttribute('role', 'option');
      li.setAttribute('aria-selected', String(i === active));
      li.append(el('span', null, m.name), el('small', null, m.degree + ' · ' + m.college));
      li.onmousedown = (e) => { e.preventDefault(); chooseMajor(m.id); };
      listbox.append(li);
    });
    if (active >= 0 && matches[active]) input.setAttribute('aria-activedescendant', 'fd-opt-' + matches[active].id);
    else input.removeAttribute('aria-activedescendant');
  }
  function openList(on) {
    listbox.hidden = !on; input.setAttribute('aria-expanded', String(on));
    if (on) renderMajors();
  }
  input.addEventListener('focus', () => { input.select(); active = -1; openList(true); });
  input.addEventListener('input', () => { active = -1; openList(true); });
  input.addEventListener('blur', () => setTimeout(() => {
    openList(false);
    const m = S.majors.find(x => x.id === S.majorId);
    input.value = m ? majorName(m) : '';
  }, 120));
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (listbox.hidden) openList(true);
      active = Math.max(0, Math.min(matches.length - 1, active + (e.key === 'ArrowDown' ? 1 : -1)));
      renderMajors();
      const o = listbox.querySelector('[aria-selected=true]'); if (o) o.scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const m = matches[active >= 0 ? active : 0]; if (m) chooseMajor(m.id);
    } else if (e.key === 'Escape' && !listbox.hidden) {
      e.preventDefault(); e.stopPropagation(); openList(false); input.blur();
    }
  });
  function chooseMajor(id) {
    S.majorId = id; S.preferMajor = true; savePrefs();
    const m = S.majors.find(x => x.id === id);
    input.value = m ? majorName(m) : '';
    openList(false); input.blur();
    recompute();
  }

  // ══════════════════════════════════════════════════════════════════════════
  // VIEW STATE AND THE FIRST VISIT
  // ══════════════════════════════════════════════════════════════════════════
  function isPhone() { return matchMedia(FINDER.sheetQuery).matches; }
  function setView(v, byUser) {
    if (v === 'pill' && S.liveStop) { S.liveStop(); S.liveStop = null; }   // a hidden finder polls nothing
    if (v === 'pill') { S.trip = null; S.glideId++; stopLiveBuses(); }
    if (v === 'peek' && !isPhone()) v = 'open';
    S.view = v;
    const shown = v !== 'pill';
    root.hidden = !shown; pill.hidden = shown;
    pill.setAttribute('aria-expanded', String(shown));
    root.dataset.view = v;
    document.body.classList.toggle('fd-on', shown);
    document.body.classList.toggle('fd-tall', v === 'open');
    placeTray();
    $('.fd-handle').setAttribute('aria-label', v === 'open' ? C.collapse : C.expand);
    if (byUser && FINDER.firstVisit.rememberClosed) { prefs.closed = !shown; savePrefs(); }
    // Hiding the panel must not drop keyboard focus on the page: it goes to the pill that now stands in for it (I13).
    if (v === 'pill' && byUser) requestAnimationFrame(() => pill.focus());
    if (shown && isPhone()) window.dispatchEvent(new CustomEvent('menus:close-panels'));
    if (shown) { if (S.loaded) renderAll(); else ensureLoaded(); }
    else { clearCity(); tray.hidden = true; }
  }

  // ══════════════════════════════════════════════════════════════════════════
  // DATA
  // ══════════════════════════════════════════════════════════════════════════
  function getJSON(url) {
    return fetch(url, { credentials: 'same-origin' }).then(r => {
      if (!r.ok) throw new Error(url + ' ' + r.status);
      return r.json();
    });
  }
  // A part that did not arrive is asked for again, under a new address (v2/opus/again.js; the old map has none: as before). One lost file used to close the finder for the whole visit.
  const bring = (part, file) => (globalThis.__bring ? globalThis.__bring(part, '../js/' + file) : part());
  function ensureLoaded() {
    if (S.loading) return S.loading;
    status(C.loading);
    S.loading = Promise.all([getJSON(FINDER.data.homes), getJSON(FINDER.data.majors),
      getJSON(FINDER.data.transit), getJSON(FINDER.data.graph),
      bring(() => import('./finder-core.js'), 'finder-core.js'), bring(() => import('./walkgraph.js'), 'walkgraph.js')])
      .then(([homes, majors, transit, raw, coreMod, graphMod]) => {
        core = coreMod; decodeWalkGraph = graphMod.decodeWalkGraph;
        if (S.pendingSchedule) { const w = S.pendingSchedule; S.pendingSchedule = null; useSchedule(w.s); }
        const G = decodeWalkGraph(raw);
        G.wc = raw.wc || {};
        S.G = G; S.graphAsOf = raw.as_of || null;
        S.homes = homes.homes.filter(h => FINDER.showDorms || h.kind !== 'dorm');
        S.majors = majors.majors; S.transit = transit;
        input.placeholder = C.majorPlaceholder(S.majors.length);
        input.setAttribute('aria-label', C.majorLabel);
        const m = S.majors.find(x => x.id === S.majorId);
        if (m) input.value = majorName(m); else S.majorId = null;
        $('.fd-src-text').textContent = C.sources(S.graphAsOf);
        $('.fd-bus-note').textContent = C.busNote(transit.arrive_by || '09:00');
        S.loaded = true;
        status('');
        // A schedule saved on an earlier visit: bring the import (and with it
        // the egress guard) up now so the restored schedule can rank homes.
        if (hasSavedSchedule()) ensureImport();
        return recompute();
      })
      .catch((e) => { S.failed = true; status(C.loadFail, true); console.warn('[finder]', e); });
    return S.loading;
  }
  function hasSavedSchedule() {
    try { return !!localStorage.getItem('austin3d.schedule.v1'); } catch (e) { return false; }
  }
  function loadPrefs() {
    try { return JSON.parse(localStorage.getItem(FINDER.prefsKey) || '{}') || {}; } catch (e) { return {}; }
  }
  function savePrefs() {
    // Only the four UI choices. Never the schedule, never a building list.
    const p = { major: S.majorId || null, mode: S.mode, heat: S.heat, closed: !!prefs.closed, preferMajor: !!S.preferMajor };
    try { localStorage.setItem(FINDER.prefsKey, JSON.stringify(p)); } catch (e) {}
  }

  // ── the schedule import, reused ─────────────────────────────────────────
  function ensureImport() {
    if (typeof window.wayfindImportOpen === 'function') { onImportReady(); return Promise.resolve(true); }
    if (q.get('walk') === '0') return Promise.resolve(false);   // the walking feature's own veto
    if (S.importLoading) return S.importLoading;
    window.__wayfindImportOnly = true;
    S.importLoading = new Promise((resolve) => {
      const own = [...document.scripts].map(s => s.getAttribute('src'))
        .find(s => s && /(^|\/)js\/wayfind\.js(\?|$)/.test(s)) || 'js/wayfind.js';
      const s = document.createElement('script');
      s.src = own;
      s.onload = () => { const ok = typeof window.wayfindImportOpen === 'function'; if (ok) onImportReady(); resolve(ok); };
      s.onerror = () => resolve(false);
      document.body.append(s);
    });
    return S.importLoading;
  }
  function onImportReady() {
    if (S.importReady) return;
    S.importReady = true;
    // Only when WE brought the import up is the privacy panel ours to show;
    // with the walking feature on it belongs in the router sheet.
    if (window.WAYFIND && window.WAYFIND.importOnly && window.wayfindStore && window.wayfindStore.mount) {
      try { window.wayfindStore.mount($('.fd-priv')); } catch (e) {}
    }
    if (window.wayfindSchedule) useSchedule(window.wayfindSchedule);
  }
  // Esc with the schedule window open closes that window, not what lies under it.
  function closeImport() {
    const imp = document.getElementById('wf-imp'), x = document.getElementById('wf-imp-close');
    if (!imp || !x || imp.classList.contains('hidden')) return false;
    x.click(); return true;
  }
  async function openImport() {
    const ok = await ensureImport();
    if (!ok) { status(q.get('walk') === '0' ? C.importOff : C.importUnavailable, true); return; }
    window.wayfindImportOpen();
    // While the import screen is up, body.fd-importing lets finder.css move
    // the sheet out of its way on a phone (the two stacked, phase 2).
    const imp = document.getElementById('wf-imp');
    if (imp && !imp.__fdWatched) {
      imp.__fdWatched = true;
      const sync = () => document.body.classList.toggle('fd-importing', !imp.classList.contains('hidden'));
      addEventListener('keydown', (e) => { if (e.key === 'Escape' && !e.defaultPrevented && closeImport()) e.preventDefault(); });
      new MutationObserver(sync).observe(imp, { attributes: true, attributeFilter: ['class'] });
      sync();
    }
  }
  function useSchedule(s) {
    // finder-core.js loads with the panel's data (ensureLoaded); a schedule that
    // arrives first (the walking feature's own import, a saved one) waits for it.
    if (!core) { S.pendingSchedule = { s }; return; }
    const pairs = s ? core.scheduleTargets(s) : [];
    S.schedule = pairs.length ? pairs : null;
    if (S.schedule) { S.preferMajor = S.restoredPref ? !!prefs.preferMajor : false; S.restoredPref = false; }
    if (S.loaded) recompute();
  }
  window.addEventListener('wayfind:schedule', (e) => useSchedule(e.detail));

  // ══════════════════════════════════════════════════════════════════════════
  // THE ANSWER
  // ══════════════════════════════════════════════════════════════════════════
  const toMin = (s) => s ? { lo: s.lo / 60, hi: s.hi / 60, anchor: s.anchor } : null;
  const fmtRange = (lo, hi) => {
    let a = Math.floor(lo), b = Math.ceil(hi);
    if (b <= a) b = a + 1;
    return C.minutes(a, b);
  };
  const anchorCache = new Map();
  function anchorsOf(h) {
    if (!anchorCache.has(h.id)) anchorCache.set(h.id, core.homeAnchors(S.G, h));
    return anchorCache.get(h.id);
  }
  const stopAnchors = new Map();
  function stopAnchor(aid) {
    if (stopAnchors.has(aid)) return stopAnchors.get(aid);
    const a = (S.transit.anchors || []).find(x => x.id === aid);
    const st = a && S.transit.stops[a.stop];
    const s = st ? core.nearestNode(S.G, [st[0], st[1]]) : null;
    const out = s ? [{ node: s.node, c: s.m, m: s.m, from: [st[0], st[1]] }] : [];
    stopAnchors.set(aid, out);
    return out;
  }

  function currentTargets() {
    const ok = (c) => !!core.buildingTree(S.G, c);
    if (S.schedule && !S.preferMajor) {
      return { basis: 'schedule', ...core.normaliseTargets(S.schedule, ok) };
    }
    const m = S.majors.find(x => x.id === S.majorId);
    if (m) return { basis: 'major', major: m, ...core.normaliseTargets(m.b, ok) };
    return { basis: 'default', ...core.normaliseTargets(FINDER.defaultTargets, ok) };
  }

  // ── the bus in the ranking ──
  // The bus module and the baked slice load the first time the mode allows a bus (never in Walk), then the list is
  // ranked again with them. Until then the list is the walking list, so the first answer never waits for the buses.
  function doorPoint(code) {
    const ds = S.G.code && S.G.code[code], door = ds && ds.length && S.G.doors[ds[0]], n = door && door[2][0];
    return n === undefined || n === false || n === null ? null : [S.G.Y[n], S.G.X[n]];       // [lat, lon]
  }
  function ensureBus() {
    if (!FINDER.bus.rank || S.busLoad || S.mode === 'walk' || !S.loaded) return;
    S.busLoad = Promise.all([bring(() => import('./finder-bus.js'), 'finder-bus.js'), bring(() => import('./finder-live.js'), 'finder-live.js').then(m => m.loadBus())])
      .then(([fb, L]) => {
        if (!L) return;
        S.fb = fb; S.slice = L.slice; S.busData = { slice: L.slice, cache: new Map() };
        return recompute();
      }).catch(() => {});
  }
  function timetableBus(T, trees, items) {
    if (!S.busData || !S.fb || S.mode === 'walk') return null;
    const targets = T.targets.map(t => ({ code: t.code, to: doorPoint(t.code) }));
    const homes = items.map(it => ({ id: it.home.id, from: [it.home.p[1], it.home.p[0]] }));
    const cb = {
      skip: (hi) => !!S.transit.homes[items[hi].home.id],          // the East Riverside homes keep their baked table
      walkAll: (hi, ti) => { const w = items[hi].legs[ti].walk; return w ? [w.lo * 60, w.hi * 60] : null; },
      endWalk: (ti, p) => {
        const n = core.nearestNode(S.G, [p[1], p[0]]);
        const w = n && core.walkFrom(S.G, trees[ti], [{ node: n.node, c: n.m, m: n.m }]);
        return w ? [w.lo, w.hi] : null;
      },
      // The walk from the home to a stop is a lookup in that home's own tree; homes are asked one after another, so only one
      // tree is alive at a time.
      startWalk: (hi, p) => {
        if (held.hi !== hi) held = { hi, tree: core.homeTree(S.G, anchorsOf(items[hi].home)) };
        return core.walkToPoint(S.G, held.tree, [p[1], p[0]]);
      },
    };
    let held = { hi: -1, tree: null };
    const r = S.fb.busLegs(S.busData.slice, homes, targets, cb, S.busData.cache, () => performance.now());
    held = null;
    S.busStats = { searches: r.searches, cached: r.cached, ms: Math.round(r.ms), homes: homes.length, targets: targets.length };
    return r.legs;
  }

  // (24 Dec) Another subject asks for up to 12 walking trees and 540 bus trips: 1.4 s in one go, and the city stood still.
  // Now they are found between the pictures, one tree or one home at a time, and kept; answer() finds them all ready. A newer question stops the older one.
  let question = 0;
  async function recompute() {
    if (!S.loaded) return;
    const mine = ++question; let since = performance.now();
    const turn = async () => {
      if (performance.now() - since < 8) return false;
      await new Promise((go) => { const t = setTimeout(go, 300); requestAnimationFrame(() => setTimeout(() => { clearTimeout(t); go(); }, 0)); });
      since = performance.now(); return mine !== question;
    };
    const asked = S.schedule && !S.preferMajor ? S.schedule : (S.majors.find(x => x.id === S.majorId) || { b: FINDER.defaultTargets }).b;
    for (const t of core.normaliseTargets(asked, () => true).targets) { core.buildingTree(S.G, t.code); if (await turn()) return; }
    if (S.busData && S.fb && S.mode !== 'walk') {
      const T = currentTargets(), trees = T.targets.map(t => core.buildingTree(S.G, t.code));
      for (const home of S.homes) {
        const anchors = anchorsOf(home);
        timetableBus(T, trees, [{ home, legs: trees.map(tree => ({ walk: anchors.length ? toMin(core.walkFrom(S.G, tree, anchors)) : null })) }]);
        if (await turn()) return;
      }
    }
    answer();
  }
  function answer() {
    if (!S.loaded) return;
    const T = currentTargets();
    S.basis = T.basis;
    const trees = T.targets.map(t => core.buildingTree(S.G, t.code));
    const anchorIds = (S.transit.anchors || []).map(a => a.id);
    const walkFromAnchor = T.targets.map((t, i) => {
      const o = {};
      for (const aid of anchorIds) o[aid] = core.walkFrom(S.G, trees[i], stopAnchor(aid));
      return o;
    });
    const items = S.homes.map(home => {
      const anchors = anchorsOf(home);
      const row = S.transit.homes[home.id] || null;
      const legs = T.targets.map((t, i) => ({
        code: t.code, w: t.w,
        walk: anchors.length ? toMin(core.walkFrom(S.G, trees[i], anchors)) : null,
        bus: row ? core.busTo(row, walkFromAnchor[i]) : null,
      }));
      return { home, legs, score: null };
    });
    // Every other home gets its bus trip from the timetable, where a bus beats walking by a margin (js/finder-bus.js).
    const tt = timetableBus(T, trees, items);
    if (tt) items.forEach((it, hi) => it.legs.forEach((l, ti) => { if (!l.bus && tt[hi][ti]) l.bus = tt[hi][ti]; }));
    for (const it of items) it.score = core.scoreHome(it.legs, S.mode);
    ensureBus();
    const { ranked, unranked } = core.rankHomes(items);
    S.result = { T, trees, anchorIds, walkFromAnchor, ranked, unranked };
    if (S.selected && !ranked.some(r => r.home.id === S.selected)) S.selected = null;
    S.compare = S.compare.filter(id => ranked.some(r => r.home.id === id));
    let fly = false;
    if (q.get('home') && !S._homeFromUrl) {
      S._homeFromUrl = true;
      if (ranked.some(r => r.home.id === q.get('home'))) { S.selected = q.get('home'); fly = true; }
    }
    renderAll();
    if (fly) select(S.selected);
  }

  // ══════════════════════════════════════════════════════════════════════════
  // THE PANEL
  // ══════════════════════════════════════════════════════════════════════════
  function status(t, bad) {
    const s = $('.fd-status'); s.textContent = t || ''; s.classList.toggle('bad', !!bad);
  }
  function renderModes() {
    for (const b of root.querySelectorAll('.fd-mode')) {
      const on = b.dataset.mode === S.mode;
      b.setAttribute('aria-checked', String(on)); b.classList.toggle('on', on);
    }
  }
  function renderBasis() {
    const R = S.result; if (!R) return;
    const T = R.T, basis = $('.fd-basis');
    let t = C.basisDefault;
    if (T.basis === 'schedule') t = C.basisSchedule;
    else if (T.basis === 'major') {
      const m = T.major;
      t = m.conf === 'solid' ? C.basisSolid(m.name) : C.basisEstimated(m.name, Math.round((1 - m.spec) * 100));
    }
    if (T.droppedShare > 0.005) {
      t += ' ' + C.dropped(Math.round(T.droppedShare * 100), T.dropped.map(d => d.code).join(', '));
    }
    basis.textContent = t;
    basis.classList.toggle('est', T.basis === 'major' && T.major.conf !== 'solid');
    const sched = $('.fd-sched');
    sched.hidden = !S.schedule;
    if (S.schedule) {
      const n = S.schedule.reduce((a, p) => a + p[1], 0);
      sched.firstChild.textContent = C.usingSchedule(n, S.schedule.length);
      $('.fd-swap').textContent = S.preferMajor ? C.useSchedule : C.useMajor;
      sched.classList.toggle('off', S.preferMajor);
    }
  }
  function colourOf(m) { return core.rampColour(FINDER.ramp, m); }

  function renderList() {
    const R = S.result, list = $('.fd-list');
    list.replaceChildren();
    // The list is rebuilt, so the live line's box is gone: stop its poll NOW (a deselected home must not leave the bus feeds
    // polling until the next timer finds the box detached; the browser look saw one trip-feed request after "deselect").
    if (S.liveStop) { S.liveStop(); S.liveStop = null; }
    if (!R) return;
    $('.fd-list-title').textContent = C.listTitle(R.ranked.length);
    for (const r of R.ranked) {
      const h = r.home, sc = r.score;
      const li = el('li', 'fd-item'); li.dataset.id = h.id;
      const row = el('button', 'fd-row'); row.type = 'button';
      row.setAttribute('aria-pressed', String(S.selected === h.id));
      const n = el('span', 'fd-n', String(r.rank)); n.style.setProperty('--c', colourOf(sc.mid));
      const name = el('span', 'fd-name', h.name);
      const sub = el('span', 'fd-sub', (h.kind === 'dorm' ? C.dorm : h.area) + ' · ' + C.via[sc.how](fmtRange(sc.lo, sc.hi)));
      const min = el('span', 'fd-min'); min.append(fmtRange(sc.lo, sc.hi), el('small', null, ' ' + C.minUnit));
      row.append(n, name, sub, min);
      row.onclick = () => select(S.selected === h.id ? null : h.id);
      row.onmouseenter = () => setHot(h.id); row.onmouseleave = () => setHot(null);
      row.onfocus = () => setHot(h.id); row.onblur = () => setHot(null);
      const cmp = el('button', 'fd-cmp'); cmp.type = 'button';
      const inCmp = S.compare.includes(h.id);
      cmp.textContent = inCmp ? C.compareOn : C.compareAdd;
      cmp.setAttribute('aria-pressed', String(inCmp));
      cmp.onclick = () => toggleCompare(h.id);
      li.append(row, cmp);
      if (S.selected === h.id) li.append(detailOf(r));
      list.append(li);
    }
    const un = R.unranked.length;
    $('.fd-unav').textContent = un ? C.unavailable[S.mode](un) : '';
  }
  function detailOf(r) {
    const d = el('div', 'fd-detail');
    const legs = r.score.legs.slice().sort((a, b) => b.w - a.w).slice(0, FINDER.rowBuildings);
    const chips = el('div', 'fd-chips');
    for (const l of legs) {
      const c = el('span', 'fd-chip');
      c.append(el('b', null, l.code), ' ' + fmtRange(l.lo, l.hi) + ' ' + C.minUnit);
      c.title = C.how[l.how];
      chips.append(c);
    }
    d.append(el('p', 'fd-avg', C.avgNote), chips);
    const bus = legs.find(l => l.bus && l.bus.t);              // the baked table's line; a timetable trip is the live line below
    if (bus) {
      const t = bus.bus.t, route = S.transit.routes[t.route] || { name: t.route, kind: 'bus' };
      const board = S.transit.stops[t.board];
      d.append(el('p', 'fd-busline', C.busLeg(t.route, route.name, route.kind) + ' · ' +
        C.busTimes(t.bus_departs, board ? board[2] : '')));
    }
    // Only where the bus is the answer: the heaviest class building this home reaches BY BUS (or, in bus mode, the
    // heaviest one). A home that walks everywhere gets no bus line.
    // Searched among ALL the buildings, not just the few listed: the trip drawn on the map is the heaviest by-bus building too
    // (finder-bus.js drawLegs), and the line under the home must be about the same trip.
    const byWeight = r.score.legs.slice().sort((a, b) => b.w - a.w);
    const busLeg = S.mode === 'walk' ? null : (byWeight.find(l => l.how === 'bus') || (S.mode === 'bus' ? byWeight[0] : null));
    if (S.liveStop) { S.liveStop(); S.liveStop = null; }
    if (FINDER.liveBus && busLeg) { const lv = el('div', 'fd-live'); d.append(lv); liveBus(r, busLeg, lv); }
    return d;
  }
  // The live bus line (js/finder-live.js): from this home to the class building that weighs most, with the next
  // buses from CapMetro's public feed. Loaded on the first selected home, never before. `?livebus=0` turns it off.
  function liveBus(r, leg, box) {
    const to = doorPoint(leg.code);
    if (!to) return;
    const from = [r.home.p[1], r.home.p[0]], homeId = r.home.id, code = leg.code;
    Promise.all([bring(() => import('./finder-live.js'), 'finder-live.js'), bring(() => import('./finder-bus.js'), 'finder-bus.js')]).then(([m, fb]) => {
      if (S.liveStop) S.liveStop();
      S.fb = S.fb || fb;
      S.liveStop = box.isConnected ? m.watch(box, from, to, { code, el, onPlan: (o, slice) => onTrip(homeId, code, o, slice) }) : null;
    }).catch(() => {});
  }
  // The live search's answer for the selected home: draw it (replacing the timetable trip for the same building) when
  // its stops or routes changed, and tell the live buses which routes to show.
  const tripSigOf = (o) => (o && o.legs || []).filter(l => l.kind === 'bus').map(l => l.routeId + '/' + l.dir + ':' + l.board + '>' + l.alight).join('|');
  function onTrip(homeId, code, option, slice) {
    if (S.selected !== homeId) return;
    if (slice) S.slice = slice;
    const sig = tripSigOf(option), had = S.trip && S.trip.homeId === homeId && S.trip.code === code ? S.trip.sig : null;
    if (!option) { if (had !== null) { S.trip = null; drawRoute(); syncLiveBuses(); } return; }
    if (had === sig) { S.trip.option = option; return; }
    S.trip = { homeId, code, option, sig };
    drawRoute(); syncLiveBuses();
  }

  function buildLegend() {
    const stops = FINDER.ramp, lo = stops[0][0], hi = stops[stops.length - 1][0];
    const pct = (m) => ((m - lo) / (hi - lo) * 100).toFixed(1) + '%';
    $('.fd-ramp').style.background = 'linear-gradient(90deg,' + stops.map(([m, c]) => c + ' ' + pct(m)).join(',') + ')';
    const ticks = $('.fd-ticks');
    for (const t of FINDER.legendTicks) {
      const s = el('span', null, String(t)); s.style.left = pct(t); ticks.append(s);
    }
  }

  function renderAll() {
    if (!S.loaded) return;
    renderModes(); renderBasis(); renderList(); renderPins(); drawHeat(); drawRoute(); renderTray();
  }

  // ══════════════════════════════════════════════════════════════════════════
  // THE CITY: PINS, HEAT, ROUTES, CAMERA
  // ══════════════════════════════════════════════════════════════════════════
  const map = () => window.__map;
  const mapReady = () => { const m = map(); return !!(m && m.getStyle && m.getStyle() && m.getStyle().layers && m.getLayer('buildings-3d')); };
  function whenMap(fn) {
    if (mapReady()) return fn();
    setTimeout(() => whenMap(fn), 200);
  }

  function renderPins() {
    if (S.view === 'pill') return;
    whenMap(() => {
      const R = S.result; if (!R || S.view === 'pill') return;
      const want = new Set(R.ranked.map(r => r.home.id));
      for (const [id, mk] of S.markers) if (!want.has(id)) { mk.marker.remove(); S.markers.delete(id); }
      for (const r of R.ranked) {
        const h = r.home;
        let mk = S.markers.get(h.id);
        if (!mk) {
          const wrap = el('div', 'fd-pinwrap');
          const b = el('button', 'fd-pin'); b.type = 'button';
          wrap.append(b);
          b.onclick = (e) => { e.stopPropagation(); if (S.view === 'pill') setView(isPhone() ? 'peek' : 'open'); select(h.id); };
          b.onmouseenter = () => setHot(h.id); b.onmouseleave = () => setHot(null);
          wrap.append(el('i', 'fd-stem'));
          const marker = new maplibregl.Marker({ element: wrap, anchor: 'bottom', subpixelPositioning: FINDER.pins.subpixel }).setLngLat(h.p).addTo(map());
          mk = { marker, wrap, b };
          S.markers.set(h.id, mk);
        }
        mk.b.textContent = String(r.rank);
        mk.b.style.setProperty('--c', colourOf(r.score.mid));
        const t = fmtRange(r.score.lo, r.score.hi);
        mk.b.setAttribute('aria-label', C.pinLabel(r.rank, h.name, t));
        mk.b.title = h.name + ' · ' + t + ' ' + C.minUnit;
        mk.wrap.classList.toggle('sel', S.selected === h.id);
        mk.wrap.style.zIndex = String(S.selected === h.id ? 3 : S.hot === h.id ? 2 : 1);
      }
      hookCull(); cullPins();
    });
  }
  // Distance culling, once per animation frame while the camera moves.
  let cullQueued = false, cullHooked = false;
  function cullPins() {
    cullQueued = false;
    const m = map(); if (!m) return;
    const c = m.getCenter(), kx = 111.32 * Math.cos(c.lat * Math.PI / 180), max = FINDER.pinMaxKm;
    for (const r of (S.result ? S.result.ranked : [])) {
      const mk = S.markers.get(r.home.id); if (!mk) continue;
      const d = Math.hypot((r.home.p[0] - c.lng) * kx, (r.home.p[1] - c.lat) * 111.32);
      const keep = d <= max || S.selected === r.home.id || S.compare.includes(r.home.id);
      mk.wrap.style.visibility = keep ? '' : 'hidden';
    }
  }
  function hookCull() {
    if (cullHooked || !map()) return;
    cullHooked = true;
    map().on('move', () => { if (!cullQueued) { cullQueued = true; requestAnimationFrame(cullPins); } });
  }
  function setHot(id) {
    S.hot = id;
    for (const [hid, mk] of S.markers) {
      mk.wrap.classList.toggle('hot', hid === id);
      mk.wrap.style.zIndex = String(S.selected === hid ? 3 : hid === id ? 2 : 1);
    }
    for (const li of root.querySelectorAll('.fd-item')) li.classList.toggle('hot', li.dataset.id === id);
  }

  // ── layers ──
  const SRC_HEAT = 'finder-heat', SRC_ROUTE = 'finder-route';
  const L_HEAT = 'finder-heat', L_CASE = 'finder-route-casing', L_WALK = 'finder-route-walk',
    L_BUS = 'finder-route-bus', L_LINK = 'finder-route-link', L_STOP = 'finder-route-stop';
  const empty = () => ({ type: 'FeatureCollection', features: [] });
  function overOf(m) {
    // The first symbol layer above the buildings: over the city, under labels.
    const stack = m.getStyle().layers;
    const after = Math.max(0, stack.findIndex(l => l.id === 'buildings-3d'));
    const s = stack.slice(after + 1).find(l => l.type === 'symbol');
    return s ? s.id : undefined;
  }
  function ensureLayers() {
    const m = map();
    if (!mapReady()) return false;
    if (!m.getSource(SRC_HEAT)) m.addSource(SRC_HEAT, { type: 'geojson', data: empty() });
    if (!m.getSource(SRC_ROUTE)) m.addSource(SRC_ROUTE, { type: 'geojson', data: empty() });
    const H = FINDER.heat, Rt = FINDER.route;
    if (!m.getLayer(L_HEAT)) {
      if (H.render === 'wash') {
        m.addLayer({ id: L_HEAT, type: 'fill', source: SRC_HEAT, paint: {
          'fill-color': ['get', 'c'],
          'fill-opacity': ['interpolate', ['linear'], ['zoom'], H.fadeZoom[0], H.washOpacity, H.fadeZoom[1], 0],
        } }, overOf(m));
      } else {
        const before = ['buildings-ao', 'buildings-3d'].find(id => m.getLayer(id));
        m.addLayer({ id: L_HEAT, type: 'fill-extrusion', source: SRC_HEAT, paint: {
          'fill-extrusion-color': ['get', 'c'],
          'fill-extrusion-base': H.baseM,
          'fill-extrusion-height': H.baseM + H.heightM,
          'fill-extrusion-opacity': ['interpolate', ['linear'], ['zoom'], H.fadeZoom[0], H.opacity, H.fadeZoom[1], 0],
          'fill-extrusion-vertical-gradient': false,
        } }, before);
      }
    }
    const over = overOf(m);
    const line = (id, filter, paint, layout) => {
      if (!m.getLayer(id)) m.addLayer({ id, type: 'line', source: SRC_ROUTE, filter,
        layout: { 'line-cap': 'round', 'line-join': 'round', ...(layout || {}) }, paint }, over);
    };
    line(L_CASE, ['match', ['get', 'k'], ['walk', 'bus'], true, false],
      { 'line-color': Rt.casingColour, 'line-width': Rt.widthPx + 2 * Rt.casingPx });
    line(L_WALK, ['==', ['get', 'k'], 'walk'], { 'line-color': Rt.walkColour, 'line-width': Rt.widthPx });
    // The bus leg in the route's own colour when the feature carries one (a trip from the timetable does; the baked
    // East Riverside table does not), else the finder's bus blue. FINDER.trip.routeColour = false: always the blue.
    line(L_BUS, ['==', ['get', 'k'], 'bus'], { 'line-color': FINDER.trip.routeColour ? ['coalesce', ['get', 'c'], Rt.busColour] : Rt.busColour, 'line-width': Rt.widthPx });
    line(L_LINK, ['==', ['get', 'k'], 'link'], { 'line-color': Rt.walkColour, 'line-width': Rt.widthPx * 0.7,
      'line-opacity': Rt.linkOpacity, 'line-dasharray': Rt.linkDash }, { 'line-cap': 'butt' });
    if (!m.getLayer(L_STOP)) {
      const Tp = FINDER.trip;
      m.addLayer({ id: L_STOP, type: 'circle', source: SRC_ROUTE, filter: ['==', ['get', 'k'], 'stop'], paint: {
        'circle-radius': Tp.stopRadiusPx, 'circle-color': Tp.stopFill,
        'circle-stroke-width': Tp.stopStrokePx,
        'circle-stroke-color': Tp.routeColour ? ['coalesce', ['get', 'c'], Rt.busColour] : Rt.busColour } }, over);
    }
    return true;
  }
  // A graphics preset or a style recovery can rebuild the style; put ours back.
  let styleHooked = false;
  function hookStyle() {
    if (styleHooked || !map()) return;
    styleHooked = true;
    let t = 0;
    map().on('styledata', () => {
      clearTimeout(t);
      t = setTimeout(() => {
        if (S.view !== 'pill' && S.loaded && mapReady() && !map().getLayer(L_HEAT)) { drawHeat(); drawRoute(); if (S.liveH) S.liveH.reattach(); }
      }, 250);
    });
  }

  function square(c, hx, hy, m) {
    const [x, y] = c;
    hx *= FINDER.heat.overlap; hy *= FINDER.heat.overlap;
    return { type: 'Feature', properties: { m: Math.round(m * 10) / 10, c: colourOf(m) },
      geometry: { type: 'Polygon', coordinates: [[[x - hx, y - hy], [x + hx, y - hy], [x + hx, y + hy], [x - hx, y + hy], [x - hx, y - hy]]] } };
  }
  function heatFeatures() {
    const R = S.result; if (!R) return [];
    const feats = [], targets = R.T.targets;
    if (!targets.length) return feats;
    if (S.mode !== 'bus') {
      for (const c of core.walkCells(S.G, FINDER.heat.cellM)) {
        const m = core.walkMidAt(R.trees, targets, c.node);
        if (m != null) feats.push(square(c.c, c.hx, c.hy, m));
      }
    }
    if (S.mode !== 'walk' && S.transit.grid) {
      const walkMid = R.walkFromAnchor.map(o => {
        const out = {};
        for (const [aid, w] of Object.entries(o)) out[aid] = w ? (w.lo + w.hi) / 120 : null;
        return out;
      });
      const g = S.transit.grid, lat = (g.bbox[0] + g.bbox[2]) / 2;
      const hy = g.step_m / 2 / 111320, hx = g.step_m / 2 / (111320 * Math.cos(lat * Math.PI / 180));
      for (const cell of g.cells) {
        const m = core.busMidAt(cell, R.anchorIds, targets, walkMid);
        if (m != null) feats.push(square([cell[0], cell[1]], hx, hy, m));
      }
    }
    return feats;
  }
  function drawHeat() {
    if (S.view === 'pill' || !S.loaded) return;
    whenMap(() => {
      if (!ensureLayers()) return;
      hookStyle();
      const features = S.heat ? heatFeatures() : [];
      S.heatCount = features.length;
      map().getSource(SRC_HEAT).setData({ type: 'FeatureCollection', features });
    });
  }

  // ── selection: routes, labels, camera ──
  function routeOf(r) {
    const feats = [], ends = [], pts = [], stops = [], tripPts = [];
    const push = (k, coords) => { if (coords.length > 1) { feats.push({ type: 'Feature', properties: { k }, geometry: { type: 'LineString', coordinates: coords } }); pts.push(...coords); } };
    // treePath: [where we started (a door or the snapped centre), graph
    // nodes..., the class building's door]. The two ends are our own straight
    // connections, drawn dashed; the middle is the mapped path.
    const walkPath = (tree, anchor) => {
      const p = core.treePath(S.G, tree, anchor);
      push('link', p.slice(0, 2));
      push('walk', p.slice(1, -1));
      push('link', p.slice(-2));
      return p[p.length - 1];
    };
    const R = S.result;
    const all = r.score.legs.map((l, i) => ({ ...l, i: R.T.targets.findIndex(t => t.code === l.code) }));
    // The top few by weight, plus the heaviest building reached by bus when it is not one of them (finder-bus.js drawLegs).
    const legs = S.fb ? S.fb.drawLegs(all, FINDER.route.topN) : all.sort((a, b) => b.w - a.w).slice(0, FINDER.route.topN);
    for (const l of legs) {
      const tree = R.trees[l.i];
      if (!tree) continue;
      let end = null;
      if (l.how === 'walk') {
        const w = core.walkFrom(S.G, tree, anchorsOf(r.home));
        if (w) end = walkPath(tree, w.anchor);
      } else if (l.bus && l.bus.option) {
        // A trip from the timetable (js/finder-bus.js), or the live search's own answer for this building: the walk to the
        // stop, the bus along the route's real line, the walk from the stop to the door, and the stops.
        if (FINDER.trip.on && S.slice) {
          const live = S.trip && S.trip.homeId === r.home.id && S.trip.code === l.code ? S.trip.option : null;
          end = tripPart(r, l, live || l.bus.option, tree, feats, pts, stops, tripPts);
          if (end) ends.push({ code: l.code, p: end, t: fmtRange(l.lo, l.hi) + ' ' + C.minUnit, how: l.how });
        }
      } else if (l.bus && S.trip && S.trip.homeId === r.home.id && S.trip.code === l.code && FINDER.trip.on && S.slice) {
        end = tripPart(r, l, S.trip.option, tree, feats, pts, stops, tripPts);       // a baked home, drawn from the live search instead
      } else if (l.bus) {
        const t = l.bus.t, st = S.transit.stops;
        const board = st[t.board], alight = st[t.alight];
        const aStop = stopAnchor(l.bus.via)[0];
        if (board) push('link', [r.home.p, [board[0], board[1]]]);
        const shp = S.transit.shapes[t.shape];
        if (shp) push('bus', shp);
        if (alight && aStop) push('link', [[alight[0], alight[1]], aStop.from]);
        const w = aStop && core.walkFrom(S.G, tree, [aStop]);
        if (w) end = walkPath(tree, w.anchor);
      }
      // A bus home's class buildings are 6 km away, on the horizon behind the
      // title bar; their minutes are in the list, so no label there.
      if (end && l.how === 'walk') ends.push({ code: l.code, p: end, t: fmtRange(l.lo, l.hi) + ' ' + C.minUnit, how: l.how });
    }
    return { feats, ends, pts, stops, tripPts };
  }
  // One bus trip as map features (finder-bus.js tripFeatures). The last walk follows the walking graph's own path.
  function tripPart(r, l, option, tree, feats, pts, stops, tripPts) {
    const to = doorPoint(l.code);
    if (!to || !S.fb) return null;
    const endPath = (stop) => {
      const n = tree && core.nearestNode(S.G, stop);
      const w = n && core.walkFrom(S.G, tree, [{ node: n.node, c: n.m, m: n.m, from: stop }]);
      return w ? core.treePath(S.G, tree, w.anchor) : null;
    };
    // The first walk follows the walking graph too: the home's own tree, walked from the stop back to the home's door.
    let ht;
    const startPath = (stop) => {
      if (ht === undefined) ht = core.homeTree(S.G, anchorsOf(r.home));
      const n = ht && core.nearestNode(S.G, stop);
      if (!n || ht.cost[n.node] === Infinity) return null;
      return core.treePath(S.G, ht, { node: n.node, c: n.m, m: n.m, from: stop }).reverse();
    };
    const tf = S.fb.tripFeatures(S.slice, option, [r.home.p[1], r.home.p[0]], to, { endPath, startPath });
    feats.push(...tf.feats); pts.push(...tf.pts); stops.push(...tf.stops);
    if (!tripPts.length) tripPts.push(...tf.pts);                 // the camera frames the first trip drawn (the heaviest by bus)
    return tf.feats.length ? [to[1], to[0]] : null;
  }
  function drawRoute() {
    whenMap(() => {
      if (!ensureLayers()) return;
      for (const m of S.destMarkers) m.remove();
      S.destMarkers = [];
      const r = S.selected && S.result && S.result.ranked.find(x => x.home.id === S.selected);
      S.routeKinds = {};
      if (S.trip && (!r || S.trip.homeId !== r.home.id)) S.trip = null;
      if (!r || S.view === 'pill') { map().getSource(SRC_ROUTE).setData(empty()); return; }
      const { feats, ends, stops } = routeOf(r);
      for (const f of feats) S.routeKinds[f.properties.k] = (S.routeKinds[f.properties.k] || 0) + 1;
      map().getSource(SRC_ROUTE).setData({ type: 'FeatureCollection', features: feats });
      for (const e of ends) {
        const tag = el('div', 'fd-dest');
        tag.append(el('b', null, e.code), ' ' + e.t);
        S.destMarkers.push(new maplibregl.Marker({ element: tag, anchor: 'bottom', offset: [0, -6], subpixelPositioning: FINDER.pins.subpixel }).setLngLat(e.p).addTo(map()));
      }
      if (FINDER.trip.labels) for (const s of stops) {
        if (s.role === 'change') continue;
        const tag = el('div', 'fd-dest fd-stoptag', s.role === 'board' ? C.tripBoard(s.route, s.name) : C.tripAlight(s.name));
        if (s.c && FINDER.trip.routeColour) tag.style.borderColor = s.c;
        S.destMarkers.push(new maplibregl.Marker({ element: tag, anchor: 'top', offset: [0, 8], subpixelPositioning: FINDER.pins.subpixel }).setLngLat(s.p).addTo(map()));
      }
    });
  }
  function freeArea() {
    // The part of the screen the panel and the time-of-day slider leave
    // free, as a size and an offset of its middle from the screen's middle.
    const box = root.hidden ? null : root.getBoundingClientRect();
    const tod = document.getElementById('tod-panel');
    const tr = tod && getComputedStyle(tod).display !== 'none' ? tod.getBoundingClientRect() : null;
    let x0 = 0, x1 = innerWidth, y0 = 0, y1 = innerHeight;
    if (box && isPhone()) y1 = Math.max(120, box.top);
    else if (box) x0 = box.right;
    if (tr && tr.width && tr.left > innerWidth / 2) x1 = Math.min(x1, tr.left);
    return { w: x1 - x0, h: y1 - y0, dx: (x0 + x1 - innerWidth) / 2, dy: (y0 + y1 - innerHeight) / 2 };
  }
  function flyToHome(r) {
    const m = map(); if (!m) return;
    const F = FINDER.fly;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const fa = freeArea();
    const walk = r.score.how === 'walk';
    // A trip by bus is framed whole (F.tripFit); a walking home keeps its own framing.
    const tf = F.tripFit, tripPts = !walk && tf.on && FINDER.trip.on ? routeOf(r).tripPts : [];
    const trip = tripPts.length > 1;
    let bearing = m.getBearing();
    const pitch = walk ? F.walkPitch : trip ? tf.pitch : F.busPitch;
    if (!walk && F.busFaceCampus) {
      const [lon, lat] = r.home.p, [tl, tt] = F.busFaceCampus;
      bearing = Math.atan2((tl - lon) * Math.cos(lat * Math.PI / 180), tt - lat) * 180 / Math.PI;
    }
    // Work in a frame turned to the camera: x = screen right, y = screen down.
    const b = bearing * Math.PI / 180;
    const right = [Math.cos(b), Math.sin(b)], down = [-Math.sin(b), Math.cos(b)];
    const rot = (c) => [c.x * right[0] + c.y * right[1], c.x * down[0] + c.y * down[1]];
    const unrot = (p) => [p[0] * right[0] + p[1] * down[0], p[0] * right[1] + p[1] * down[1]];
    const home = rot(maplibregl.MercatorCoordinate.fromLngLat(r.home.p));
    // Under the controller's ceiling (see FINDER.fly.maxAltM).
    const zAlt = Math.log2(m.transform.cameraToCenterDistance * 40075016.686 * Math.cos(r.home.p[1] * Math.PI / 180) *
      Math.cos(pitch * Math.PI / 180) / (512 * F.maxAltM));
    let mid = home, zoom = F.busZoom;
    if (walk || trip) {
      // Fit the home and the routes to its top buildings (or the whole bus trip) into the free area...
      const pts = walk ? routeOf(r).pts : tripPts;
      const pr = pts.map(p => rot(maplibregl.MercatorCoordinate.fromLngLat(p))).concat([home]);
      const xs = pr.map(p => p[0]), ys = pr.map(p => p[1]);
      const w = Math.max(1e-9, Math.max(...xs) - Math.min(...xs)), h = Math.max(1e-9, Math.max(...ys) - Math.min(...ys));
      zoom = Math.min(Math.log2((fa.w - 2 * F.marginPx) / (512 * w)), Math.log2((fa.h - 2 * F.marginPx) / (512 * h)));
      zoom = Math.min(trip ? tf.maxZoom : F.maxZoom, zoom - F.pitchZoomLoss);
      mid = [(Math.max(...xs) + Math.min(...xs)) / 2, (Math.max(...ys) + Math.min(...ys)) / 2];
    }
    zoom = trip ? Math.max(zoom, tf.minZoom) : Math.max(zoom, zAlt);       // the trip view lifts the ceiling (F.tripFit)
    let scale = 512 * Math.pow(2, zoom);
    // ...and when the ceiling makes that impossible (a phone is narrow), the
    // HOME stays in frame and the routes run off toward campus. Measured: the
    // phone's first fit put The Standard 28 px off the left edge (phase 2).
    const mx = (fa.w / 2 - F.marginPx) / scale, my = (fa.h / 2 - F.marginPx) / scale;
    mid = [Math.min(home[0] + mx, Math.max(home[0] - mx, mid[0])), Math.min(home[1] + my, Math.max(home[1] - my, mid[1]))];
    // Put that point in the middle of the free area, not under the panel.
    // Done on the centre, not with MapLibre padding: the flight controller
    // derives its eye from an unpadded viewport (live-here.js).
    const kDown = 1 / Math.max(0.35, Math.cos(pitch * Math.PI / 180));
    let q = [mid[0] - fa.dx / scale, mid[1] - fa.dy / scale * kDown];
    // The fit above is flat, but a pitched camera spreads what is near it: homes north of 25th Street and the Riverside homes at
    // the end of a bus trip landed outside the window. So once more as the camera sees it: D = its distance to the centre, in pixels.
    const D = m.transform.cameraToCenterDistance, sin = Math.sin(pitch * Math.PI / 180), cos = Math.cos(pitch * Math.PI / 180);
    const hw = Math.max(0, fa.w / 2 - F.homeMarginPx[0]), hh = Math.max(0, fa.h / 2 - F.homeMarginPx[1]);
    if (trip) {                                            // the box around the trip on the screen: middle it, and back off until it fits
      const pr = tripPts.map(p => rot(maplibregl.MercatorCoordinate.fromLngLat(p))).concat([home]);
      for (;; zoom = Math.max(tf.minZoom, zoom - 0.1)) {
        scale = 512 * Math.pow(2, zoom);
        let x0, x1, y0, y1;
        for (let i = 0; i < 8; i++) {
          x0 = y0 = Infinity; x1 = y1 = -Infinity;
          for (const p of pr) {
            const Y = (p[1] - q[1]) * scale, k = D / Math.max(D * 0.15, D - Y * sin), x = (p[0] - q[0]) * scale * k, y = Y * cos * k;
            x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
          }
          q = [q[0] + ((x0 + x1) / 2 - fa.dx) / scale, q[1] + ((y0 + y1) / 2 - fa.dy) / (scale * cos)];
        }
        if ((x1 - x0 <= 2 * hw && y1 - y0 <= 2 * hh) || zoom <= tf.minZoom) break;
      }
    } else if (walk) {
      const lim = (v, mid, half) => Math.min(mid + half, Math.max(mid - half, v));
      let X = (home[0] - q[0]) * scale, Y = (home[1] - q[1]) * scale;
      const sy = lim(Y * cos * D / Math.max(D * 0.15, D - Y * sin), fa.dy, hh);
      Y = sy * D / (D * cos + sy * sin);
      const k = D / (D - Y * sin); X = lim(X * k, fa.dx, hw) / k;
      q = [home[0] - X / scale, home[1] - Y / scale];
    }
    const c = unrot(q);
    const target = { center: new maplibregl.MercatorCoordinate(c[0], c[1]).toLngLat(), zoom, pitch, bearing,
      padding: { left: 0, right: 0, top: 0, bottom: 0 } };
    m.stop();
    // v2's camera (v2/maplite.js) has no ceiling that stops an ease, and it moves the number pins only in an ease: after the glide
    // they stood where the last home had been. One frame (1 ms) when the visitor asked for less motion.
    if (typeof m.setPose === 'function') m.easeTo({ ...target, duration: reduce ? 1 : trip ? tf.ms : F.durationMs, essential: true });
    else if (trip) glide(m, target, reduce ? 0 : tf.ms);
    else if (reduce) m.jumpTo(target);
    else m.easeTo({ ...target, duration: F.durationMs, essential: true });
  }
  // The camera to a pose, a frame at a time (an ease would be stopped above the controller's ceiling). It happens ONCE per
  // selection and stops the moment anything else moves the camera: a visitor who has already panned is never pulled back, and
  // a live poll never calls it.
  function glide(m, target, ms) {
    const id = ++S.glideId;
    if (!ms) { m.jumpTo(target); return; }
    const c0 = m.getCenter(), z0 = m.getZoom(), p0 = m.getPitch(), b0 = m.getBearing();
    const db = ((target.bearing - b0 + 540) % 360) - 180, t0 = performance.now();
    let last = null;
    const step = (now) => {
      if (id !== S.glideId || S.view === 'pill') return;
      if (last) {
        const c = m.getCenter();
        if (Math.abs(c.lng - last.lng) > 1e-5 || Math.abs(c.lat - last.lat) > 1e-5 || Math.abs(m.getZoom() - last.zoom) > 0.01) return;
      }
      const k = Math.min(1, (now - t0) / ms), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      m.jumpTo({ center: [c0.lng + (target.center.lng - c0.lng) * e, c0.lat + (target.center.lat - c0.lat) * e],
        zoom: z0 + (target.zoom - z0) * e, pitch: p0 + (target.pitch - p0) * e, bearing: b0 + db * e, padding: target.padding });
      const c = m.getCenter(); last = { lng: c.lng, lat: c.lat, zoom: m.getZoom() };
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  function select(id, opt = {}) {
    S.selected = id; S.glideId++;
    if (id && isPhone() && S.view === 'open') setView('peek');
    renderList(); renderPins(); drawRoute(); syncLiveBuses();
    const r = id && S.result && S.result.ranked.find(x => x.home.id === id);
    if (r && opt.keepCamera !== true) whenMap(() => flyToHome(r));
    const li = id && root.querySelector('.fd-item[data-id="' + id + '"]');
    if (li) li.scrollIntoView({ block: 'nearest' });
  }

  // ── "Show live buses" (js/finder-live.js liveBuses) ──
  // The buses of the routes in the selected trip, nothing else on the map. It polls only while the switch is on, the
  // finder is open and a trip with a route is on screen; off, hidden or deselected, the poll and the layer are gone.
  function liveRoutes() {
    const r = S.selected && S.result && S.result.ranked.find(x => x.home.id === S.selected);
    if (!r || !S.fb) return [];
    if (S.trip && S.trip.homeId === r.home.id) return S.fb.tripRoutes(S.trip.option);
    const l = r.score.legs.slice().sort((a, b) => b.w - a.w).find(x => x.bus && x.bus.option);
    return l ? S.fb.tripRoutes(l.bus.option) : [];
  }
  function stopLiveBuses() { if (S.liveH) { S.liveH.stop(); S.liveH = null; } renderLiveNote([]); }
  function renderLiveNote(routes) {
    const n = $('.fd-livebuses-note'), on = S.liveOn && FINDER.liveBuses.available;
    n.hidden = !on;
    if (!on) { n.textContent = ''; return; }
    const T = window.TransitLive;
    if (T && !S.liveHeard) { S.liveHeard = true; T.on(() => { if (S.liveOn) renderLiveNote(liveRoutes()); }); }
    // "not answering" = no bus is drawn: the feed failed, or its last file is too old. A timetable past its last day is no reason to say so: the buses still come.
    const st = T && T.state(), down = !!st && !st.ok && !!(st.fetchedAt || (st.error && !/^timetable/.test(st.error)));
    n.textContent = !routes.length ? C.liveBusesNone : down ? C.liveBusesDown : C.liveBusesOn(routes) + ' ' + (S.credit || '');
  }
  function syncLiveBuses() {
    if (!S.liveOn || !FINDER.liveBuses.available || S.view === 'pill' || !S.loaded) { stopLiveBuses(); return; }
    const routes = liveRoutes();
    renderLiveNote(routes);
    if (!routes.length) { if (S.liveH) S.liveH.set([]); return; }
    whenMap(() => {
      if (!S.liveOn || S.view === 'pill') return;
      bring(() => import('./finder-live.js'), 'finder-live.js').then(m => {
        if (!S.liveOn || S.view === 'pill') return;
        if (!S.liveH) S.liveH = m.liveBuses(map());
        S.liveH.set(liveRoutes());
        if (window.TransitLive) { S.credit = window.TransitLive.credit; renderLiveNote(liveRoutes()); }
      }).catch(() => {});
    });
  }

  // ── the compare tray ──
  function toggleCompare(id) {
    const i = S.compare.indexOf(id);
    if (i >= 0) S.compare.splice(i, 1);
    else if (S.compare.length >= FINDER.compareMax) { status(C.compareFull, true); return; }
    else S.compare.push(id);
    status('');
    renderList(); renderTray();
  }
  function renderTray() {
    const R = S.result;
    const rows = R ? S.compare.map(id => R.ranked.find(r => r.home.id === id)).filter(Boolean) : [];
    tray.hidden = !rows.length || S.view === 'pill';
    tray.replaceChildren();
    if (!rows.length) return;
    const head = el('div', 'fd-tray-head');
    head.append(el('b', null, C.compareTitle));
    const clr = el('button', 'fd-link', C.compareClear); clr.type = 'button';
    clr.onclick = () => { S.compare = []; renderList(); renderTray(); };
    head.append(clr);
    tray.append(head);
    const codes = R.T.targets.slice(0, FINDER.compareBuildings).map(t => t.code);
    if (isPhone()) {
      // A 375 px screen has no room for three cards side by side, so the
      // phone gets the same numbers as one table: a column per home.
      const tbl = el('div', 'fd-ctable');
      tbl.style.gridTemplateColumns = 'var(--fd-ctable-code) repeat(' + rows.length + ', minmax(0, 1fr))';
      tbl.append(el('span'));
      for (const r of rows) {
        const h = el('div', 'fd-ch');
        const n = el('span', 'fd-n', String(r.rank)); n.style.setProperty('--c', colourOf(r.score.mid));
        const x = el('button', 'fd-x', '×'); x.type = 'button'; x.setAttribute('aria-label', C.compareRemove(r.home.name));
        x.onclick = () => toggleCompare(r.home.id);
        const nm = el('button', 'fd-card-name', r.home.name); nm.type = 'button'; nm.onclick = () => select(r.home.id);
        h.append(n, x, nm, el('div', 'fd-sub', C.how[r.score.how]));
        tbl.append(h);
      }
      tbl.append(el('b', 'fd-ct-lab', C.minUnit));
      for (const r of rows) tbl.append(el('span', 'fd-ct-avg', fmtRange(r.score.lo, r.score.hi)));
      for (const code of codes) {
        tbl.append(el('b', null, code));
        for (const r of rows) {
          const l = r.score.legs.find(x => x.code === code);
          tbl.append(el('span', null, l ? fmtRange(l.lo, l.hi) : '—'));
        }
      }
      tray.append(tbl);
      return;
    }
    const grid = el('div', 'fd-cards');
    for (const r of rows) {
      const card = el('div', 'fd-card');
      const x = el('button', 'fd-x', '×'); x.type = 'button'; x.setAttribute('aria-label', C.compareRemove(r.home.name));
      x.onclick = () => toggleCompare(r.home.id);
      const title = el('button', 'fd-card-name', r.home.name); title.type = 'button';
      title.onclick = () => select(r.home.id);
      const n = el('span', 'fd-n', String(r.rank)); n.style.setProperty('--c', colourOf(r.score.mid));
      card.append(x, n, title,
        el('div', 'fd-sub', (r.home.kind === 'dorm' ? C.dorm : r.home.area) + ' · ' + C.how[r.score.how]),
        el('div', 'fd-card-min', fmtRange(r.score.lo, r.score.hi) + ' ' + C.minUnit));
      const tbl = el('div', 'fd-card-legs');
      for (const code of codes) {
        const l = r.score.legs.find(x => x.code === code);
        const line = el('div', 'fd-card-leg');
        line.append(el('b', null, code), el('span', null, l ? fmtRange(l.lo, l.hi) + (l.how === 'bus' ? ' · ' + C.how.bus : '') : '—'));
        tbl.append(line);
      }
      card.append(tbl);
      grid.append(card);
    }
    tray.append(grid);
  }

  function clearCity() {
    for (const mk of S.markers.values()) mk.marker.remove();
    S.markers.clear();
    for (const m of S.destMarkers) m.remove();
    S.destMarkers = [];
    S.trip = null;
    const m = map();
    S.heatCount = 0;
    if (m && m.getSource && m.getSource(SRC_HEAT)) {
      m.getSource(SRC_HEAT).setData(empty());
      m.getSource(SRC_ROUTE).setData(empty());
    }
  }

  // ── read-only seam for the browser checks. Building codes are shown only
  //    for a major; for an imported schedule, only how many buildings. ──
  window.finderState = () => {
    const R = S.result;
    return {
      view: S.view, loaded: S.loaded, failed: S.failed, basis: S.basis, major: S.majorId, mode: S.mode,
      heat: S.heat, selected: S.selected, compare: S.compare.slice(),
      targets: R ? (R.T.basis === 'schedule' ? R.T.targets.length : R.T.targets.map(t => [t.code, +t.w.toFixed(3)])) : null,
      ranked: R ? R.ranked.map(r => ({ id: r.home.id, rank: r.rank, lo: +r.score.lo.toFixed(2), hi: +r.score.hi.toFixed(2), how: r.score.how })) : [],
      unranked: R ? R.unranked.map(r => r.home.id) : [],
      pins: S.markers.size,
      heatCells: S.heatCount == null ? null : S.heatCount,
      route: Object.assign({}, S.routeKinds || {}), labels: S.destMarkers.length,
      bus: { rank: !!S.busData, stats: S.busStats, trip: S.trip ? { home: S.trip.homeId, code: S.trip.code, sig: S.trip.sig } : null,
        timetableLegs: R ? R.ranked.reduce((n, r) => n + r.score.legs.filter(l => l.bus && l.bus.src === 'timetable').length, 0) : 0 },
      liveBuses: { on: S.liveOn, active: !!(S.liveH && S.liveH.active()) },
      importReady: S.importReady,
    };
  };
  window.finderOpen = (v) => setView(v || (isPhone() ? 'peek' : 'open'));
  // (v2's building card opens the finder and selects at once: on the first click the homes are still loading, and the flight was lost)
  window.finderSelect = (id) => { if (S.loaded) select(id); else ensureLoaded().then(() => { if (S.loaded && S.view !== 'pill') select(id); }); };
  window.finderChooseMajor = (id) => { if (S.loaded) chooseMajor(id); };

  // ── start: last, so every const above exists before anything runs ──
  setView('pill');

  // Landed = the veil is gone AND the opening flight is done (app.js
  // publishes it on window.__intro.flight: primed | flying | done | cancelled;
  // null when this URL has no flight).
  function whenLanded(fn) {
    const F = FINDER.firstVisit;
    let veilGoneAt = null;
    const later = () => setTimeout(tick, F.pollMs);
    const tick = () => {
      if (document.getElementById('veil')) return later();
      if (veilGoneAt == null) veilGoneAt = performance.now();
      const f = window.__intro && window.__intro.flight;
      if (f && (f.state === 'primed' || f.state === 'flying')) return later();
      if (f && f.state === 'cancelled' && !F.openIfIntroCancelled) return;
      if (!f && performance.now() - veilGoneAt < F.noIntroDelayMs) return later();
      setTimeout(fn, f ? F.landedDelayMs : 0);
    };
    tick();
  }
  if (q.get('finder') === '1') {
    setView(isPhone() ? 'peek' : 'open');
  } else if (!(FINDER.firstVisit.rememberClosed && prefs.closed)) {
    whenLanded(() => {
      if (S.view !== 'pill') return;
      const want = isPhone() ? FINDER.firstVisit.openWhenLandedPhone : FINDER.firstVisit.openWhenLanded;
      if (want !== 'pill') setView(want);
    });
  }
}
