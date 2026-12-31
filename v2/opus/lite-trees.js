// The switches the trees read. On a phone (?lite=1) the address does not carry the big look's switches: the trees get theirs here. ?citytrees=0: the phone's old leafy balls
const s = new URLSearchParams(location.search), PHONE = s.get('lite') === '1' && s.get('citytrees') !== '0'
if (PHONE) for (const [k, v] of Object.entries({ trees: 'real', north: '1', opus: '1', library: '1', hotel: '1', seton: '1', boulevard: '1', boughs: '1', lens: '1', botany: '0', walkers: '0' })) if (!s.has(k)) s.set(k, v)
export const TREES = s, CITY_TREES = PHONE
// the light of the sky from straight above and from below, one colour each (opus/trees-city.js measures it in the city's own mirror): near and far leaves on a phone use it in place of the full look into the mirror. ?nearlight=0: near leaves with the full light
export const SKY = { uSkyTop: { value: null }, uSkyLow: { value: null } }, NEAR_LIGHT = PHONE && s.get('nearlight') !== '0'
