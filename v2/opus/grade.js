// The finished picture's light and colour (Claude Opus 5.6). Only with ?opus=1.
// Astra's "print" step metered each frame and lifted its dark parts, so every place came out the same soft grey. This keeps the
// sun's own contrast: a fixed curve (no metering, so nothing pumps while flying), a little more colour in the middle, warm sun,
// cool shade. Works on the finished sRGB picture, before the vignette-free output. Live handle: window.__grade.
export const LITE = new URLSearchParams(location.search).get('lite') === '1';   // (the phone's city, opus/lite.js: the same light and the same final colours)
export const OPUS = LITE || new URLSearchParams(location.search).get('opus') === '1';
const q = new URLSearchParams(location.search), num = (k, d) => (q.has(k) ? +q.get(k) : d);
export const GRADE = {
  EXPOSURE: num('gexp', LITE ? 1.05 : 1.45),     // x the lens exposure (main.js applyMoment)
  SKY_FILL: num('skyfill', LITE ? 1.4 : 1.8),     // x the soft light the sky gives to walls, by day (main.js applyMoment)
  gLift: num('glift', LITE ? 1.2 : 1.5),        // gain on the finished picture (linear light)
  gContrast: num('gcon', .40),     // 0 = straight; the strength of the S curve round gPivot
  gOpen: num('gopen', 0),            // 1 = open shade (all dark parts light); 0 = the S curve also darkens the shade. Dec 22: 53 real air photos have their darkest 5 % at 23 of 255 (median); at 1 we had about 85, at .55 about 67, at 0 about 50. Walls in shade are still readable at 0
  gPivot: num('gpiv', .46),        // sRGB level the curve turns round
  gSat: num('gsat', 1.12),         // colour, everywhere
  gVib: num('gvib', .22),          // extra colour where there is little
  gWarm: num('gwarm', .008),       // sunlit parts toward warm (.020 until Dec 28: it turned white roofs and walls into cream)
  gCool: num('gcool', .014),       // shaded parts toward blue
  gBlue: num('gblue', 1),          // the blue-not-violet turn of the sky and glass (0 at dusk: a violet evening sky is right)
};
export const GRADE_UNIFORMS = Object.fromEntries(Object.keys(GRADE).filter((k) => k[0] === 'g').map((k) => [k, { value: GRADE[k] }]));
export const GRADE_GLSL = `
  uniform float gLift, gContrast, gOpen, gPivot, gSat, gVib, gWarm, gCool, gBlue;
  vec3 opusGrade(vec3 c, float land) {   // land: 0 = the open sky (keeps its .020 of warmth by day, hours.js brings both together at 8 degrees, and its white clouds)
    { vec3 l = c * c; float L = dot(l, vec3(.2126, .7152, .0722)); l *= gLift / (1. + (gLift - 1.) * L); c = sqrt(max(l, 0.)); }   // lifts the middle by brightness alone (the hue and the colour stay), keeps white at white
    float y = dot(c, vec3(.2126, .7152, .0722));
    // an S curve through (0,0), (pivot,pivot), (1,1): sun goes up, shade opens (gOpen) or goes down, ends stay
    float s = y < gPivot ? y - mix(gContrast, -.45, gOpen) * y * (gPivot - y) / gPivot : y + gContrast * (y - gPivot) * (1. - y) / (1. - gPivot) * .8;
    c *= s / max(y, 1e-4);
    float hi = max(c.r, max(c.g, c.b)), lo = min(c.r, min(c.g, c.b)), chroma = hi - lo;
    c = mix(vec3(s), c, gSat + gVib * (1. - smoothstep(.04, .34, chroma)) * smoothstep(.02, .06, chroma));
    float blueK = smoothstep(.05, .32, c.b - c.r) * smoothstep(-.02, .10, c.b - c.g); c += blueK * gBlue * vec3(-.055, .022, .004);   // sky and glass: a clean blue, not violet
    float sunK = smoothstep(.42, .82, s), shadeK = 1. - smoothstep(.10, .42, s);
    c += sunK * (gWarm + (1. - land) * ${q.has('gwarm') ? '0.' : '.012'} * clamp(gBlue * 2.667 - 1.667, 0., 1.)) * vec3(1., .35, -1.1) + shadeK * gCool * vec3(-.7, .05, 1.);
    // bring anything over 1 back along the grey line, so a bright colour keeps its hue
    float top = max(c.r, max(c.g, c.b));
    if (top > 1.) { float l = min(1., dot(c, vec3(.2126, .7152, .0722))); c = mix(vec3(l), c, clamp((1. - l) / max(top - l, 1e-4), 0., 1.)); }
${q.get('knee') === '0' ? '' : `    { float y1 = dot(c, vec3(.2126, .7152, .0722)), t = clamp((y1 - .76) / .24, 0., 1.); c *= 1. - gBlue * land * .2 * t * sqrt(t) * (1. - t) / max(y1, 1e-4); }   // sunny white keeps its shade: a slower climb from 194 on, white stays white. By day only (gBlue is 0 at dusk). ?knee=0 = before
`}    return clamp(c, 0., 1.);
  }
  vec3 opusGrade(vec3 c) { return opusGrade(c, 1.); }`;
// (a phone has no pass over the finished picture: every material ends with these colours by itself, the numbers of the hour written into the text)
export const gradeInline = () => GRADE_GLSL.replace(/\n  uniform float [^;]*;/, () => '\n' + Object.entries(GRADE_UNIFORMS).map(([k, u]) => `  const float ${k} = ${(+u.value).toFixed(5)};`).join('\n')).replace(/\bg(Lift|Contrast|Open|Pivot|Sat|Vib|Warm|Cool|Blue)\b/g, 'lg$1');   // (names of their own: the ground's program has a gWarm too)
if (OPUS) window.__grade = { ...GRADE_UNIFORMS, GRADE };
