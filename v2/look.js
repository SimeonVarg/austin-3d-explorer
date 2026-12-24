// EVERY taste value of v2 lives here (repo rule 11). Change a line, reload, compare.
// Colours are sRGB hex as you would pick them; three.js converts them to linear for the light maths.
//
// The light is the old app's (js/city-sky.js) under "Light B" (owner, 2026-10-15): sky light x1.5, ground bounce x2 (0.32), sun
// x0.84, a separate brighter sky (x1.6) for what glass mirrors. In v2 the sky light is a PMREM environment made from SKY_STOPS x
// SKY_GAIN x LIGHT_B.sky, the bounce is its lower half, the sun is one DirectionalLight, and glass gets its own mirror environment.

export const LOOK = {
  // ── tone and exposure ────────────────────────────────────────────────
  // The light below is in the old app's absolute units (a sun of ~20), in which the builders' standard WHITE PAINT has an albedo of
  // 0.17 (js/city-sky.js, the soft light's note). Every colour in this file is picked on that scale, so the Blender models and the
  // plain city sit under the same light at exposure 1.
  // 'none' = Blender's "Standard" view, which the Blender renders (and the old app's light, js/city-sky.js csDisplay) use: exposure,
  // then the sRGB curve, nothing else. NOT 'neutral': Khronos PBR Neutral subtracts the darkest channel from dark colours (up to
  // 0.04 linear), which took the red out of every shaded surface: shade under the blue sky came out navy, (34, 64, 96) on pale
  // concrete where the Blender render of the same light gives a grey-blue. Other choices: 'agx' | 'aces' | 'neutral'.
  // 'standard' = the same, with a soft shoulder above TONE_SHOULDER (linear) so sunlit whites roll off instead of clipping flat.
  TONE_MAPPING: 'standard',
  TONE_SHOULDER: 0.8,
  EXPOSURE: 1.0,

  // ── the light: the old app's day sky and Light B, in the same units (js/city-sky.js, TUNE.day / skyGain / sunStrength / LIGHTS.b) ──
  // The sky by the sine of the height above the level line: [sine, sRGB 0..255]. The first entry is the far land, the second the horizon.
  SKY_STOPS: [[-0.02, [108, 128, 138]], [0.004, [108, 128, 138]], [0.006, [190, 210, 226]], [0.045, [181, 203, 222]],
              [0.153, [119, 170, 224]], [0.26, [88, 139, 202]], [0.6, [55, 100, 180]]],
  SKY_GAIN: [6.226, 4.002, 2.449],  // what the sky is multiplied by when it LIGHTS a surface (the Blender scene's own gain)
  LIGHT_B: { sky: 1.5, ground: 0.32, sun: 0.84, mirror: 1.6 },   // owner, 2026-10-15: "B definitely"
  SUN_STRENGTH: [23.65, 21.64, 18.95],   // linear, measured on site photographs (before LIGHT_B.sun)
  GROUND_MIRROR: [0.024, 0.041, 0.058],  // what glass sees below the level line
  SKY_SUN_GLOW: 0.25,           // the sun's halo in the visible sky dome
  // fair-weather clouds in the default (Light B) sky dome (main.js skyMaterial, sky.js cloudShellGLSL); ?clouds=0.2 = COVER, 0 = none.
  // A layer ALT_M up on a round earth (so it closes to the horizon by itself, fixed in the world as the camera flies), features
  // SIZE_M across, the same value-noise fbm and lighting as a moment's clouds (MOMENT.CLOUDS: SUN, SILVER, G, AMBIENT, BASE_DARK).
  // LIT: a cloud's sunlit side as a share of a white lambert surface square to Light B's sun (sun / pi; the sky dome and the city are in
  // the same units, so a lit cloud stands as bright as a pale sunlit wall, not as a grey patch of sky), SILVER x the forward-scattering
  // halo toward the sun. SHADE: how dark the side away from the sun gets (the noise one STEP_M toward the sun is the cloud's thickness in
  // the sun's way). HAZE_M: clouds that far away are e^-1 of the way out of the haze (the horizon colour). Under a pixel a cloud's
  // detail becomes its mean (COVER), not a band (rule 15). Only the visible dome: the light, the shadows and what glass mirrors stay Light B's.
  DAY_CLOUDS: { COVER: 0, ALT_M: 1800, SIZE_M: 1400, SOFT: 0.12, OCTAVES: 6, OFFSET: [3100, -1700], LIT: 0.3, SILVER: 1.0, SHADE: 0.55,
                STEP_M: 260, HAZE_M: 45000, OPACITY: 1.0 },
  // a local reflection probe (exact-pilot.js) sees the sky at the mirror's scale (LIGHT_B.mirror), as the environment map does; false = the
  // visible dome's scale (the pilot's first probe, 1.6x darker sky in its glass than the Blender rig's mirrors). ?probemirror=0 = false
  PROBE_MIRROR_SKY: true,
  SKY_DOME_GAIN: 1.0,           // the visible sky (and the fog, which is its horizon) = the stops x this, then tone mapped like the city
  SUN_AZIMUTH_DEG: 215,         // compass bearing the light COMES FROM (215 = south-west, afternoon)
  SUN_ELEVATION_DEG: 48,

  // ── the sky of a moment (v2/sky.js; ONLY with ?moment=..., the default above is unchanged) ──
  MOMENT: {
    REF: { AZ: 215, EL: 48, HAZE: 1 },   // the calibration: at this sun and haze, with no clouds, the model's sky and sun ARE Light B's
    HAZE: 1,                     // aerosols, 1 = optical depth 0.1 at 550 nm
    MULTI_SCATTER: 0.0,          // share of the sky's mean added for light scattered more than once (0 = single scattering)
    // ...and the horizon's own light: each direction x (1 + MULTI_HORIZON x its path's opacity ^ MULTI_HORIZON_POW), in its own colour
    // (sky.js skyTable mh; &mh= overrides). Fitted 2026-12-17 to three CC0 skies in data/sky (clear_afternoon, sun 41 deg; golden_hour,
    // 19 deg; cirrus, 5.7 deg, its colour at 60-80 deg only): radiance at 1-80 deg up, away from and beside the sun, over its value at
    // 30 deg: log error 0.34 with 0 (the sky darkened by half over the last 5 degrees to the horizon; theirs stays level), 0.18 with
    // 1 and 24 (1 deg / 6 deg: 0.98, the photos 0.87-1.10); colour error 0.10 as with 0. (A first form added the sky's MEAN colour:
    // log error 0.17 but at sun 6 deg the zenith turned grey, blue / green 1.19 against the photo's 1.72-1.86.) The light on the city
    // is re-calibrated to Light B as before (calibration() includes it).
    MULTI_HORIZON: 1, MULTI_HORIZON_POW: 24,
    SKY_GLOW: 0.25,              // the sun's halo in the visible dome (as SKY_SUN_GLOW)
    // the cloud layer: a plane at ALT_M, features SIZE_M across, COVER = the share of the sky covered (0 = clear), SOFT = edge softness
    // in noise units, lit by the moment's sun (SUN, SILVER = forward-scattering halo toward the sun, G its sharpness) and sky (AMBIENT),
    // BASE_DARK = how much darker the thick parts are; HORIZON: the sines over which clouds fade into the haze near the horizon
    CLOUDS: { ALT_M: 1800, SIZE_M: 1100, COVER: 0, SOFT: 0.1, OCTAVES: 6, OFFSET: [0, 0], MIN_SIN: 0.03, HORIZON: [0.01, 0.07],
              SUN: 0.55, SILVER: 2.5, G: 0.6, AMBIENT: 0.9, BASE_DARK: 0.45, OPACITY: 1.0 },
    // after dusk: what single scattering leaves out (airglow + the city's light on the haze), dome units, faded in as the sun sinks
    // from FROM_EL[1] to FROM_EL[0] degrees; GLOW falls off with the sine of the height as e^(-sine / GLOW_SINE)
    // A moment with no exposure of its own (a clock time, ?moment=2026-12-17T19:30) exposes like a phone camera: the light on the
    // ground (green, Light B units) x exposure is kept at least AUTO_EXPOSURE, else exposure 1. The value is his dusk photo's own
    // light (ground >= 0.887, the sun above about +5 degrees) nothing changes. 0 = off (exposure 1, the old black night). ?autoexp=0
    AUTO_EXPOSURE: 0.887,
    // The sky SEEN after dusk darkens with the sun, while the light on walls and ground does not (at night that light is the city's:
    // lamps, windows, glow; docs/night-reference-package.md 4.8: "the unlit facade holds at Y .03-.07 in every night photo. Only the
    // sky moves"). [sun elevation (deg), factor on the visible dome and its haze] pairs, log-interpolated, 1 above the
    // the zenith) and 03:05 (25-30x). Without it the app's night held the dusk sky all night (wall 0.4x the zenith, 2026-12-17). [] = off
    NIGHT_SKY_SEEN: [[-10.5, 1], [-14.5, 0.08], [-18, 0.016]],
    NIGHT: { FROM_EL: [-8, -2], ZENITH: [2e-6, 3e-6, 8e-6], GLOW: [2.5e-5, 1.6e-5, 1.0e-5], GLOW_SINE: 0.12,
             // lit windows: radiance in the same units, the share of windows lit, and the Blender glass's cell (storey, bay, m).
             // WINDOWS fitted 2026-12-16 to the owner's night photographs (docs/night-reference-package.md: a lit window is warm
             // cream, median #a29671-#b09b78, about 4-6x the unlit wall beside it, and almost never clips): x the moment's white
             // no clipped pixel. The first pass (2e-4, 1.5e-4, 0.9e-4) drew every lit window white, 14 % of them clipped, and every
             // glass tower as one white block (?nightwin=2,1.5,0.9 brings it back)
             WINDOWS: [7.3e-5, 5.0e-5, 1.9e-5], LIT_SHARE: 0.45, CELL_M: [3.3, 3.0],
             // lit windows come in units, and floors differ (the same document: whole 3-window groups lit 9x as often as chance,
             // lit share per floor SD ~.26): UNIT_BAYS windows share one choice (2.5 = units of 2 and 3), and each floor's share is
             // LIT_SHARE +- FLOOR_BIAS, changing every FLOOR_RUN_BAYS bays along the wall (1, 0, any = one window at a time, as before)
             UNIT_BAYS: 2.5, FLOOR_BIAS: 0.25, FLOOR_RUN_BAYS: 12,
             // ...and the part of a glass storey that can be lit: [sill, height] as shares of CELL_M's storey (the rest is the slab
             // and the ceiling void behind the glass; [0, 1] = the whole storey, as before 2026-12-16)
             GLASS_VISION: [0.25, 0.6],
             // ...and only glass that faces sideways is a storey with rooms behind it: lit cells fade out as the face's normal turns up
             // over this range of its height (|n.y|), so a glass roof or skylight is not drawn with lit office windows (2026-12-16, the
             // sloped glass roof at Congress Ave by the river)
             GLASS_WALL_NY: [0.35, 0.65] },
    GROUND_SHADE: true,          // the ground a face looks at, in the shadow of the sun, gives no sun bounce (PR #550 cause 4)
    GROUND_ALBEDO: 0.32,         // = LIGHT_B.ground
    GROUND_MAX_M: 600,           // ...the ground point looked at is at most this far from the face
    GROUND_TAPS: 5,              // ...shadow taps per face: 1 along the look, the rest on a ring GROUND_SPREAD around it (1 = one tap)
    GROUND_SPREAD: 1.0,          // (1.0 = 45 degrees off the look)
    GROUND_LIT_DOWN: 4,          // ...the taps read a ground-lit map this many times smaller than the shadow map (each texel = the share of
                                 // DOWN x DOWN shadow-map texels whose ground is in sun; speed only: 1 = the shadow map's own texels)
    MIN_LIGHT_EL: 2,             // the sun light's direction (for its shadows) stays this many degrees up after sunset; its strength is 0
    // a real captured sky (v2/sky-real.js, ?sky=NAME or a moment's "sky"): FOG_SINE = the height (sine) at which the haze colour is read
    // all round; DISC_GLOW = the app's sun disc drawn on it (the HDRI keeps its own halo; its disc is painted out by sky_bake.py)
    // LIGHT_SAT: x Light B's own sky -> light saturation (main.js lightDesat); 1 = exactly Light B's relation
    // FIT_SLOPE_MAX: the most the colour fit of a library sky to his photo may change per radian of height (log units)
    REAL: { FOG_SINE: 0.02, DISC_GLOW: 0.25, LIGHT_SAT: 1, FIT_SLOPE_MAX: 3 },
  },

  // ── hemisphere fill (off by default: the environment carries sky and bounce) ──
  HEMI_SKY: '#dfe9f5',
  HEMI_GROUND: '#b8ae98',
  HEMI_INTENSITY: 0.0,

  // ── shadows ──────────────────────────────────────────────────────────
  SHADOW_MAP_SIZE: 4096,        // desktop
  SHADOW_MAP_SIZE_PHONE: 2048,
  // The square the sun's shadow covers is fitted to the view: half-width = FIT x the camera's distance to its target, rounded to the
  // nearest of a fixed ladder (MIN x STEP^k, up to MAX), so a shadow texel stays about the same size ON SCREEN at every distance
  // (close views get fine, clean edges; the opening view still has shadows to its horizon). The ladder means the texel size only
  // changes in whole steps, with HYSTERESIS, never continuously: a zoom changes it once, a pan or a turn never does.
  SHADOW_FIT: 0.8,
  // ...and centred on what the middle of the view looks at: the first building or ground the view's centre ray meets within MAX_M
  // (main.js shadowFocus) when that lies FARTHER than the flycam's focus (aerials looking down keep their box as before). Without it a street-level view of a tower left the tower outside the
  SHADOW_AIM: { ON: true, START_M: 2, STEP_M: 2, STEP_GROW: 0.04, MAX_M: 3000, TOP_M: 350 },   // TOP_M: above every building top
  SHADOW_EXTENT_MIN_M: 90,
  SHADOW_EXTENT_MAX_M: 1100,
  SHADOW_EXTENT_STEP: Math.SQRT2,
  SHADOW_EXTENT_HYSTERESIS: 0.2,
  SHADOW_STEP_TEXELS: 32,       // the shadow box moves in whole steps of this many shadow texels: it never slides, so it never shimmers
  SHADOW_STEP_TEXELS_MOVING: 32, // the same in motion (a multiple of SHADOW_STEP_TEXELS; bigger = fewer shadow redraws while moving)
  SHADOW_MOVING_MIN_MS: 250,    // while the camera moves the shadow map is drawn again at most once in this long (main.js; 0 = on every change)
  SHADOW_BIAS_M: 0.08,          // depth bias in metres along the sun (converted to the shadow camera's depth range)
  SHADOW_NORMAL_BIAS_TEXELS: 1.2,   // normal offset in shadow texels (so it shrinks with the texel: no light leaking under thin parts)
  SHADOW_RADIUS: 1.25,          // PCF softness, in texels
  SHADOW_VIEW_CULL_MARGIN_TEXELS: 8,   // a caster is kept in the shadow map if its shadow comes within this many texels of the view
  // Slope-scaled depth offset of the Blender models in the shadow map (glPolygonOffset factor; 0 = off). The models are drawn double-sided
  // (their faces are wound either way, tiles.js), so a lit face also stands in the map and is compared with ITSELF; a narrow lit part (a
  // band, a sill, a pillar) shares its shadow texels with its own top and sides and fell in its own shadow in diagonal stripes ("acne":
  // Jester's cream bands drawn as grey streaks, porch pillars striped as if see-through, 2026-10-20). 4 clears every view tried down to
  // the 0.35 m texel of a 720 m shadow box; 2 still streaks. ?light=old = 0.
  SHADOW_SLOPE_BIAS: 4,

  // ── ambient occlusion of the Blender models (baked per vertex by scripts/v2/ao_bake.mjs, attribute _AO) ──
  // It multiplies the INDIRECT light only (the sky and the ground's bounce, and what glass mirrors); the sun is the shadow map's.
  // Recesses, reveals, the inside of loggias and arcades, the joints of pilasters and cornices get their contact darkening. Baked into
  // the geometry, so it is the same in every frame (rule 15). ?ao=0 or ?light=old = off.
  // FAR_PX_M: from the 1st to the 2nd size of a pixel on the surface (metres), the AO of each face gives way to the far AO (_AO's second value:
  // the same AO box-filtered over 3 m); from the 3rd to the 4th the AO fades out. Per-face AO on fins and slots finer than a pixel
  // flickered in motion (DKR fins at 1800 m: shimmer 0.63 without AO, 0.80 with it; 0.75 with the far AO alone; rule 15).
  AO: { ON: true, STRENGTH: 1.0, FAR_PX_M: [0.06, 0.18, 0.35, 0.9] },

  // ── haze / distance ──────────────────────────────────────────────────
  // The old app's day haze (js/sky.js HAZE: DIST.day 3200, MAX.day 0.62): a surface d metres away is MAX x (1 - e^(-d/DIST)) of
  // the way to the haze colour. The haze colour is the sky's horizon stop (x SKY_DOME_GAIN), so far buildings fade into the sky
  // they stand against. Beyond the city (HAZE_EDGE_M) the haze closes to 1, so the bare ground's far edge melts into the
  // horizon, and the sky dome below the level line is that same haze colour: no band where the ground ends.
  HAZE_DIST_M: 3200,
  HAZE_MAX: 0.62,
  HAZE_EDGE_M: [8000, 15000],

  // ── ground ───────────────────────────────────────────────────────────
  GROUND: '#5c5a52',            // pavement and bare ground, linear ~0.10
  ROAD: { motorway: '#38393b', trunk: '#3a3b3d', primary: '#3c3d3f', secondary: '#3e3f41', tertiary: '#404143',
          residential: '#424345', service: '#48494a', unclassified: '#424345', living_street: '#4a4a49', default: '#414244' },
  ROAD_WIDTH_SCALE: 1.0,        // the data's widths are kerb-to-kerb metres
  CYCLE: '#4f4b45',
  CYCLE_WIDTH_M: 1.6,
  SIDEWALK: '#76726a',
  SIDEWALK_WIDTH_M: 2.2,
  // ── road bridges (city-worker.js buildBridges): every OSM bridge=yes road run at least MIN_RUN_M long (the Lady Bird Lake
  // crossings, I-35's upper deck) is a raised deck with a concrete edge, an underside and a shadow, instead of a flat strip on the
  // water. The ground is flat at y = 0 (no elevation model), so the deck stands DECK_M above it and comes down over RAMP_M of the
  // road that continues past each end (an approach embankment). Shorter bridges (creek crossings at street grade) stay flat.
  // TOP: the deck's top. Once the ground photograph is in, the flat road strips are hidden and the photo shows every road, and on
  // the decks it shows pale concrete; in the road's asphalt colour (#38393b) each I-35 overpass stood up from the Lady Bird Lake
  // camera as a dark slab in the pale highway. Fitted 2026-12-17 so a deck draws as the photo of the same road beside it does
  // (that camera, midday, scripts/verify/v2-bridges-screen.mjs: I-35 mean difference 2.5, 4.2, 1.7 of 255; asphalt -34, -30, -27).
  // null = the road's colour.
  BRIDGE: { ON: true, MIN_RUN_M: 100, DECK_M: 6, THICK_M: 1.8, RAMP_M: 70, SIDE: '#9a968d', UNDER: '#4a4844', TOP: '#5a5854' },

  // ── plain buildings (the extrusions the Blender models replace) ─────
  // linear ~0.15 / ~0.12: under the Standard view (#512) the old 0.20 / 0.16 (#7d7a73 / #6f6c66, picked under Neutral's highlight
  // compression) washed sunlit walls out to near white; these sit just under the builders' white paint (0.17), as a plain wall should
  BUILDING_WALL: '#6c6a65',
  BUILDING_ROOF: '#615f5a',
  BUILDING_TINT: 0.25,          // how much of the surveyed wall / roof HUE each extrusion takes (its brightness stays the plain one)
  BUILDING_ROUGHNESS: 0.92,
  // the south bank under the Lady Bird Lake camera (data/outer/southbank_massing.json): its hotels, offices and apartments stand up;
  // a house (lower than SMALL_BELOW_M AND smaller than SMALL_AREA_M2) stays the aerial photo, because a field of boxes with window
  // rows read worse than the photo's roofs and trees. ?southbank=0 none, ?southbank=all the houses too.
  SOUTH_BANK: { ON: true, SMALL_BELOW_M: 10, SMALL_AREA_M2: 400 },
  // east of I-35 (data/outer/east_massing.json, the City's 2017 footprints and heights; the bake leaves the houses out by the same
  // two dials): warehouses, apartments and churches stand up instead of lying flat in the photo. ?east=0 = none
  EAST: { ON: true, JOG_M: 0.15 },   // JOG_M: an east outline's corners closer than this to a straight wall are dropped (?jogs=1 keeps them)
  // the WALLS of those blocks: until Dec 17 every one was BUILDING_WALL, so from the Lady Bird Lake camera the ~7,000 blocks were one even grey-white.
  // Each now takes the hue of one of the campus buildings' wall colours (the curated palette in buildings.detailed.geojson 'wd', in its
  // own shares: tans, buff, brick, grey), picked by its id; TINT is how much of that hue (BUILDING_TINT is the campus's own). ?walls=0
  OUTER_WALLS: { ON: true, TINT: 0.5 },
  // the roofs of those blocks (south bank, east, north/south/west frames): the colour measured over each one in the City's 2025 aerial
  // (data/outer/outer_roofs.json, scripts/outer_roofs.py), turned into albedo by the ground photo's own rule (street-look.js
  // GROUND_LOOK: GAIN, TINT, SATURATION), so a block's roof matches the photo roofs beside it. STRENGTH 0 = the plain roof. ?roofs=0
  // MIN_PHOTO: a roof darker than this in the photo (linear luminance; the darkest ~20 are small roofs in the January shadow, which
  // would draw near black) is raised to it, hue kept
  OUTER_ROOFS: { ON: true, STRENGTH: 1.0, MIN_PHOTO: 0.05 },

  // ── facades on the plain buildings (the old app's look: windows, storeys) ──
  // Windows are drawn in the shader from each wall's [bay, storey] coordinates (city-worker.js). They are FILTERED, not faded:
  // each window's coverage is averaged exactly over the pixel's footprint on the wall (a box filter, from the screen derivatives),
  // so close up a window is a sharp rectangle and far away a wall becomes its true average of glass and wall, with nothing in
  // between that can flicker in motion (rule 15). Past FADE_PX the remaining ripple is faded to that average.
  FACADE: {
    ON: true,
    BAY_M: 3.4,                 // window bay width (a wall gets round(length / BAY_M) equal bays)
    MIN_WALL_M: 2.2,            // shorter walls (curved outlines' small steps) get no windows
    MIN_HEIGHT_M: 5,            // shorter buildings (sheds, canopies) get none
    // by the building's height: [height up to (m), storey height (m), window width (share of the bay, centred),
    // window height (share of the storey), sill (share of the storey)]: houses, mid-rises, towers (towers read as ribbon glazing)
    STOREYS: [[13, 3.2, 0.42, 0.45, 0.32], [40, 3.4, 0.55, 0.5, 0.3], [1e9, 3.8, 0.8, 0.62, 0.22],
      // a parking garage (outer rows tagged k: 'parking' by the bakes, from OpenStreetMap): open decks, a long low opening on every
      // level between thin columns over a parapet. Never chosen by height (-1); city-worker.js picks it by the tag (GARAGE_CLASS)
      [-1, 3.0, 0.92, 0.42, 0.38],
      // a shop or store (outer rows tagged k: 'retail' by the bakes, from OpenStreetMap): one tall storey (most are 5-10 m: one storey,
      // 14 m and up: two), a glass storefront about 3 m tall at its foot under a plain wall. Picked by the tag only (RETAIL_CLASS)
      [-1, 9.0, 0.86, 0.38, 0.04],
      // the blocks OpenStreetMap types as not homes (the bakes' k), picked by the tag only, like the two above:
      // a church (k: 'church'): one high storey up to about 15 m (two above; a 13 m nave drawn as two tiers read as a courthouse),
      // tall narrow windows
      [-1, 10.0, 0.24, 0.5, 0.2],
      // a warehouse (k: 'hall'): one high storey, a band of high windows under the roof edge
      [-1, 7.0, 0.7, 0.12, 0.72],
      // a school, office, hospital or public building (k: 'civic'): taller storeys than a home and wider windows
      [-1, 4.0, 0.72, 0.5, 0.3]],
    GARAGE_CLASS: 3,            // the STOREYS entry for garages; ?garages=0 draws them with the windows of their height
    RETAIL_CLASS: 4,            // the STOREYS entry for shops; ?shops=0 draws them with the windows of their height
    TYPE_CLASS: { church: 5, hall: 6, civic: 7 }, // the STOREYS entry for each OSM type tag; ?types=0 draws them with the windows of their height
    OSM_FLOORS: true,           // an outer block with a floor count in OpenStreetMap (the bakes' fl) draws that many window rows; ?floors=0 guesses from the height
    GLASS: '#28323c',           // window glass (linear ~0.02): dark, the sky's mirror adds the rest
    GLASS_ROUGHNESS: 0.25,
    BAND: 0.07,                 // a slab line at each floor, share of the storey (0 = none)
    BAND_SHADE: 0.82,           // the slab line's colour = the wall x this
    // The pattern is filtered exactly for the pixel it is drawn in, and fades to its average over this footprint (bays or
    // storeys per pixel): gone when a bay is about 1.2 pixels. Until 2026-11-11 this was [0.22, 0.45] (gone under 2.2 pixels) with a
    // box filter, whose fine harmonics beat with the pixel grid sooner. In motion the owner's Mac draws a quarter of the pixels, so
    // every plain building past about 1 km lost its windows while the camera moved and got them back at the stop. With the tent
    // filter below the windows stay to about twice the distance, in motion and at rest, and a slow turn of the camera changes the
    // picture no more than it changes the truth (frame-to-frame change x0.97 to x1.02 of the truth's at three flight moments).
    FADE_PX: [0.45, 0.85],
    NIGHT_FADE_PX: [0.22, 0.45], // the lit windows of a night moment, point-sampled (NIGHT_BOX off): random cells near a pixel in size sparkle
    // ...box filtered instead (main.js nightWindowsGLSL; 2026-12-16): each pixel holds the exact share of lit cells it covers, so the
    // pattern stays until a cell is about one pixel. With the old fade every tower past ~1.5 km at the Lady Bird Lake camera was one
    // even cream block at dusk.
    NIGHT_BOX: true,
    NIGHT_BOX_FADE_PX: [0.6, 1.0],
    TENT: 1,                    // the pattern's filter is a tent of this half width in pixels where the pattern is fine (main.js pulseF); 0 = the old box
    TENT_NEAR: 0.7,             // ...and of this half width where a bay is many pixels (as soft as the old one-pixel box, no softer)
    TENT_FROM: [0.08, 0.25],    // the tent widens from TENT_NEAR to TENT over this footprint (bays per pixel)
  },

  // ── campus clay tile roofs (v2/clay.js; 2026-10-26) ──────────────────
  // One material for every campus clay tile roof (v2/data/roof_glass.json says which surfaces), taken from the owner's clearest roof
  // photograph, de-lit, laid as barrels and courses at the measured spacing. ?clay=0 = the builders' plain colours as before.
  CLAY: {
    ON: true,
    TEXTURE: './data/materials/clay-tile.jpg',
    SOURCE: 'the low annex roof beside Biological Laboratories, rectified and de-lit',
    REPEAT_M: [2.0, 2.4],       // the texture's size on the roof: 8 barrels x 0.25 m along the eave, 8 courses x 0.30 m up the slope
    FACTOR: [0.301, 0.221, 0.160], // x the texture (linear): the albedo level, checked against his photographs under the matched sky
    MEAN: [0.078, 0.035, 0.026], // the texture's mean x FACTOR (linear; texture mean 0.2592, 0.1582, 0.1622): steep parts get this plain colour
    ROUGHNESS: 0.8,
    PITCH_NY: [0.3, 0.97],      // faces whose normal's height is in this range get the rows (steeper or flatter: the mean)
    ANISOTROPY: 8,
    // mip bias of the clay texture: plain trilinear filtering averaged the rows more than the supersampled truth does (v2-shimmer soft
    // +0.04 at Biological Labs 250 m); a small negative bias takes the mip level back to about a texel per pixel (as PMA's photo textures,
    // PR #562). ?claybias=B overrides it (an A/B).
    MIP_BIAS: -0.15,
  },

  // ── trees ────────────────────────────────────────────────────────────
  TREE_CROWN: '#33482a',
  TREE_CROWN_VARIATION: 0.12,   // random lightness spread per tree
  TREE_TRUNK: '#3a3027',
  TREE_CROWN_SHARE: 0.62,       // share of the tree height that is crown

  // ── the walking route ────────────────────────────────────────────────
  ROUTE: '#e0592a',
  ROUTE_WIDTH_M: 5,
  ROUTE_LIFT_M: 0.0,            // the route draws after the ground layers (render order), so it needs no lift
  DOOR_START: '#1f6fd6',
  DOOR_END: '#e0592a',
};

// ?light=old shows the light as it was before 2026-10-20 (no baked AO, no shadow slope offset), for a before/after in one app.
const Q = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams();
// Brick mip chain (v2/brick-mips.js) is OPT-IN per building: it is on only for the photo brick in tiles holding a slug listed
// here (measured to pass the shimmer/blur gates). Gregory Gym failed its 120 m blur gate with it, and the other live photo-brick
// buildings were not measured, so they stay on the GPU's own chain. ?brickmips=1 turns it on for every photo brick, 0 off.
export const BRICK_MIPS_SLUGS = new Set(['mccombs-school-of-business']);
export const LIGHT_OLD = Q.get('light') === 'old';
if (LIGHT_OLD) { LOOK.SHADOW_SLOPE_BIAS = 0; LOOK.AO.ON = false; }
if (Q.get('ao') === '0') LOOK.AO.ON = false;
if (Q.get('shadowaim') === '0') LOOK.SHADOW_AIM.ON = false;
if (Q.get('probemirror') === '0') LOOK.PROBE_MIRROR_SKY = false;
if (Q.get('southbank') === '0') LOOK.SOUTH_BANK.ON = false;
if (Q.get('east') === '0') LOOK.EAST.ON = false;
if (Q.get('jogs') === '1') LOOK.EAST.JOG_M = 0;
if (Q.get('roofs') === '0') LOOK.OUTER_ROOFS.ON = false;
if (Q.get('walls') === '0') LOOK.OUTER_WALLS.ON = false;
if (Q.get('walltint')) LOOK.OUTER_WALLS.TINT = +Q.get('walltint');
if (Q.get('garages') === '0') LOOK.FACADE.GARAGE_ON = false;
if (Q.get('shops') === '0') LOOK.FACADE.RETAIL_ON = false;
if (Q.get('types') === '0') LOOK.FACADE.TYPES_ON = false;
if (Q.get('floors') === '0') LOOK.FACADE.OSM_FLOORS = false;
if (Q.get('southbank') === 'all') LOOK.SOUTH_BANK.SMALL_BELOW_M = 0;
if (Q.get('ao') && Q.get('ao') !== '0') LOOK.AO.STRENGTH = +Q.get('ao');
if (Q.get('clay') === '0') LOOK.CLAY.ON = false;
if (Q.has('factent')) LOOK.FACADE.TENT = +Q.get('factent');                                     // (tests) ?factent=1 &facfade=0.45,0.85
if (Q.get('facfade')) LOOK.FACADE.FADE_PX = Q.get('facfade').split(',').map(Number);
if (Q.has('claybias')) LOOK.CLAY.MIP_BIAS = +Q.get('claybias');
if (Q.get('aofar')) LOOK.AO.FAR_PX_M = Q.get('aofar').split(',').map(Number);   // e.g. ?aofar=0.06,0.18,0.35,0.9

// Speed knobs that change the picture (kept here so a phone/desktop difference is visible in one file).
export const QUALITY = {
  MAX_PIXEL_RATIO: 2,           // desktop
  MAX_PIXEL_RATIO_PHONE: 2,
  MSAA: true,
  // A first visit takes the steady picture (main.js STEADY_ON, steady.js) when the GPU's name matches this: graphics built into an
  // Intel processor cannot hold the full size in motion on a screen with 2 canvas pixels per CSS pixel (measured on the owner's
  // Mac, Iris Plus 655, at 1440 x 900 and 2x). After a visit the measured motion scale decides. Never at 1x: see main.js.
  STEADY_GPU: /Intel/i,
  // The sun's shadow map is drawn again only when it can change: the light box moved a step, or a shadow caster was added,
  // removed, shown, hidden or reshaped (main.js casterSignature). Same picture; ?shadowcache=0 redraws it on every frame.
  SHADOW_CACHE: true,
  // ...and holds only the casters whose shadow can reach the view (main.js cullCasters; conservative). ?shadowcull=0 keeps all.
  SHADOW_VIEW_CULL: true,
  // Adaptive resolution, IN MOTION ONLY: while the camera moves and the measured frame time stays above the target, the canvas
  // draws fewer pixels (the browser scales it up); the moment the camera stops it is back at full sharpness. A GPU that holds the
  // target never leaves full resolution. ?adapt=0 turns it off; ?adaptfps=N sets the target.
  ADAPT: {
    ON: true,
    TARGET_FPS: 30,             // the floor it defends in motion
    DOWN_AT: 1.2,               // step down when the median motion frame is slower than this x the target's frame time
    UP_AT: 0.6,                 // step back up in motion when the median frame is faster than this x the target's frame time
    STEP: 0.84,                 // one step = this x the linear scale (about 0.7 x the pixels)
    // a step down must make the median frame this much faster, or it is undone (0 = off). OFF: measured 2026-10-19 in the opening
    // flight on the Mac, the view changes too fast for two windows to compare, and it undid steps that helped (66.6 -> 83.4 ms)
    MIN_GAIN: 0,
    RELEARN_MS: 8000,           // ...and not tried again for this long
    MIN_SCALE: 0.5,             // never below this x the full pixel ratio (linear)
    MIN_PIXEL_RATIO: 1,         // and never below one canvas pixel per CSS pixel
    WINDOW: 5,                  // motion frames measured after a change before the next decision (their median)
    STILL_MS: 200,              // the camera has not moved for this long: draw at full resolution again
  },
};

// The fast mode (2026-11-11). Three parts that make a moving camera cheaper on a weak GPU, each with its own switch:
//   far      a far copy of a Blender tile where the full model's detail is smaller than a pixel (tiles.js FAR; ?far=0)
//   treecards one card for each far round tree crown (trees.js, street-look.js TREE_LOOK.CARDS; ?treecards=0); a phone too (CARDS.PHONE)
//   adaptup  no step back UP in resolution inside one motion (main.js; ?adaptup=1 brings the step back)
// Measured in the opening flight on the owner's Mac, on the live site: 8.8 -> 21 to 24 frames a second, the same picture at rest
// to under 1 of 255 on average. ON for a desktop. OFF for a phone: the far copies are a second set of textures (about 190 MB on
// the GPU) and a phone's memory is not measured yet. ?fast=0 is the old path everywhere; ?fast=1 forces it on (a phone too).
export const PHONE_QUERY = '(max-width: 600px), (pointer: coarse)';
export const FAST = Q.has('fast') ? Q.get('fast') !== '0' : typeof matchMedia === 'function' && !matchMedia(PHONE_QUERY).matches;
export const fastPart = (name) => (Q.has(name) ? Q.get(name) !== '0' : FAST);

// Optional low winter sun for the creek approach. Keep the default shared daylight untouched.
if (Q.get('light') === 'creek' && !Q.has('moment')) {
  Object.assign(LOOK, {
    EXPOSURE: 0.90, SUN_AZIMUTH_DEG: 246, SUN_ELEVATION_DEG: 27,
    LIGHT_B: {sky:1.02,ground:0.22,sun:0.98,mirror:1.32},
    SUN_STRENGTH:[25,20.8,16.2], HAZE_DIST_M:4200, HAZE_MAX:0.51,
    SKY_STOPS:[[-0.02,[121,145,159]],[0.004,[152,175,191]],[0.006,[205,219,227]],[0.045,[168,198,226]],
               [0.153,[99,151,212]],[0.26,[73,125,191]],[0.6,[50,96,175]]]
  });
}
