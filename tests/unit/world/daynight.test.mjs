// The island's day and night (src/js/world/daynight.js, horizon.js, atmosphere.js bendAir; the owner's specification,
// section 17; design/mata-nui/MATA_NUI_ENVIRONMENT_OVERHAUL.md, "Day and night"): where the sun and the moon stand,
// the phases, the look of each hour, the clock (pause, speed, events, keeping the hour), the horizon's shading.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sunPlace, moonPlace, wrapHour, phaseAt, lookAt, createDay } from '../../../src/js/world/daynight.js';
import { bearingWeights, createHorizon, horizonFallback } from '../../../src/js/world/horizon.js';
import { bendAir } from '../../../src/js/world/atmosphere.js';
import { CONFIG } from '../../../src/js/config.js';

const DN = CONFIG.matanui.daynight;
const near = (a, b, eps, what) => assert.ok(Math.abs(a - b) <= eps, `${what}: ${a} vs ${b}`);
/** A day's settings with test numbers (only what the test changes differs from the game's). */
const cfgWith = (o = {}) => ({ ...DN, ...o });
/** localStorage's shape, in memory. */
function memoryStore(init = {}) {
  const m = new Map(Object.entries(init));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); }, map: m };
}

test('the sun rises in the east at six, stands highest in the south at noon (90 - latitude up) and sets in the west at six', () => {
  const lat = 23;
  const rise = sunPlace(6, lat), noon = sunPlace(12, lat), set = sunPlace(18, lat), midnight = sunPlace(0, lat);
  near(rise.az, 90, 1e-6, 'east at 6:00'); near(rise.el, 0, 1e-6, 'on the horizon at 6:00');
  near(noon.az, 180, 1e-6, 'south at noon'); near(noon.el, 90 - lat, 1e-6, 'highest at noon');
  near(set.az, 270, 1e-6, 'west at 18:00'); near(set.el, 0, 1e-6, 'on the horizon at 18:00');
  near(midnight.el, -(90 - lat), 1e-6, 'as far below at midnight');
  // the island's frame: x east, y up, z south
  assert.ok(rise.dir[0] > 0.99, 'toward +x at sunrise');
  assert.ok(noon.dir[2] > 0 && noon.dir[1] > 0.9, 'up and toward +z (south) at noon');
  assert.ok(set.dir[0] < -0.99, 'toward -x at sunset');
  for (const h of [0, 3.3, 7.25, 12, 16.5, 21]) near(Math.hypot(...sunPlace(h, lat).dir), 1, 1e-9, `unit at ${h}`);
  // the afternoon sun climbs down the western half of the sky
  const four = sunPlace(16, lat);
  assert.ok(four.az > 180 && four.az < 270 && four.el > 0 && four.el < noon.el, 'south-west and lower in the afternoon');
});

test('the moon keeps the sun\'s path twelve hours behind; hours wrap round the day', () => {
  for (const h of [0, 5, 13.5, 22]) {
    const m = moonPlace(h, 23), s = sunPlace(h + 12, 23);
    near(m.az, s.az, 1e-9, `azimuth at ${h}`); near(m.el, s.el, 1e-9, `elevation at ${h}`);
  }
  near(moonPlace(0, 23).el, 67, 1e-6, 'the moon is highest at midnight');
  assert.equal(wrapHour(-1), 23); assert.equal(wrapHour(25), 1); assert.equal(wrapHour(24), 0); assert.equal(wrapHour(7.5), 7.5);
});

test('the phase of an hour is the last begun by then; before dawn it is still night', () => {
  const P = DN.phases;
  assert.deepEqual(P.map((p) => p[1]), ['dawn', 'morning', 'midday', 'afternoon', 'sunset', 'night'], 'the six phases, in order');
  assert.equal(phaseAt(2, P), 'night');
  assert.equal(phaseAt(P[0][0], P), 'dawn', 'a phase begins at its hour');
  assert.equal(phaseAt(P[0][0] - 1e-6, P), 'night');
  assert.equal(phaseAt(9, P), 'morning');
  assert.equal(phaseAt(12, P), 'midday');
  assert.equal(phaseAt(15, P), 'afternoon');
  assert.equal(phaseAt(18, P), 'sunset');
  assert.equal(phaseAt(23.9, P), 'night');
  assert.equal(phaseAt(-1, P), 'night', 'wraps');
});

/** Keys as daynight.js reads them (keyOf is private: build them through a clock and read its look instead). */
function lookOf(hour, keys) {
  const d = createDay(cfgWith({ keys, startHour: hour, save: false }));
  return d.state.look;
}

test('an hour on a key looks as the key says; between keys the look eases from one to the next', () => {
  const keys = [
    { h: 0, zenith: [0x000040, 1], ambient: 0.5, fog: 2, stars: 1 },
    { h: 12, zenith: [0x4000ff, 0.5], ambient: 1, fog: 1 },
  ];
  const a = lookOf(0, keys);
  near(a.zenith[2], 0x40 / 255, 1e-9, 'its colour'); near(a.zenith[3], 1, 1e-9, 'how far it bends');
  near(a.ambient, 0.5, 1e-9, 'ambient'); near(a.fog, 2, 1e-9, 'haze'); near(a.stars, 1, 1e-9, 'stars');
  const b = lookOf(12, keys);
  near(b.zenith[0], 0x40 / 255, 1e-9, 'the other key'); near(b.zenith[3], 0.5, 1e-9, 'the other key\'s bend');
  assert.equal(b.stars, 0, 'a number a key leaves out: stars 0');
  // halfway (eased: t = 0.5 is 0.5 eased) and a quarter of the way (eased: less than a quarter)
  const h = lookOf(6, keys), q = lookOf(3, keys);
  near(h.ambient, 0.75, 1e-9, 'halfway');
  assert.ok(q.ambient - 0.5 < 0.25 * 0.5, 'eased near a key');
  // it wraps: from the noon key back round to the midnight key
  near(lookOf(18, keys).ambient, 0.75, 1e-9, 'halfway from noon to midnight');
});

test('a key that bends nothing does not pull the colour toward black: it only lessens how far the colour bends', () => {
  const keys = [{ h: 0, light: [0xff8000, 1] }, { h: 12 }];
  const mid = lookOf(6, keys);
  near(mid.light[0], 1, 1e-9, 'red kept'); near(mid.light[1], 0x80 / 255, 1e-9, 'green kept');
  near(mid.light[3], 0.5, 1e-9, 'half as far');
  const none = lookOf(12, keys);
  near(none.light[3], 0, 1e-9, 'bends nothing at the neutral key');
});

test('the game\'s keys: by hour within the day, the afternoon as designed, the night dim but light enough to explore', () => {
  for (const k of DN.keys) assert.ok(k.h >= 0 && k.h < 24, `key at ${k.h}`);
  const at = (h) => lookOf(h, DN.keys);
  const designed = at(15);
  for (const b of ['zenith', 'horizon', 'cloudLit', 'cloudDark', 'skyLight', 'groundLight', 'light', 'twilight']) near(designed[b][3], 0, 1e-9, `15:00 bends ${b} not at all`);
  for (const n of ['ambient', 'fog', 'lightPower', 'water']) near(designed[n], 1, 1e-9, `15:00 ${n} as designed`);
  near(designed.stars, 0, 1e-9, 'no stars by day');
  const night = at(23);
  assert.ok(night.stars > 0.9, 'stars at night');
  assert.ok(night.glow > 0.9, 'the villages\' lights shine at night');
  // the night is darker than the day but never black (spec 17: "sufficiently visible for comfortable mobile
  // exploration"): the ambient light stays up, the moon still lights, the grade lifts the blacks and keeps some colour
  assert.ok(night.ambient >= 0.6 && night.ambient < designed.ambient, `ambient at night ${night.ambient}`);
  assert.ok(night.lightPower >= 0.15 && night.lightPower < designed.lightPower, `moonlight ${night.lightPower}`);
  assert.ok(night.lift > 0, `the blacks lift at night ${night.lift}`);
  assert.ok(night.grade > 0.3 && night.grade < 0.8, `colours toward moonlit blue, not to grey: ${night.grade}`);
  assert.ok(night.reflect < 0.5, `the fighters do not reflect a daytime sky at night: ${night.reflect}`);
  // the day is as designed: no grade, no lift, full reflections
  near(designed.grade, 0, 1e-9, 'no grade by day'); near(designed.lift, 0, 1e-9, 'no lift by day'); near(designed.reflect, 1, 1e-9, 'reflections by day');
  // the day lasts 48 real minutes (spec 17: 24 island hours in 48 minutes)
  assert.equal(DN.dayMinutes, 48);
});

test('the clock: 48 real minutes a day, paused it stands still, hurried it runs faster, past midnight it wraps', () => {
  const d = createDay(cfgWith({ startHour: 10, save: false }));
  assert.equal(d.hour, 10);
  d.update(120);                                      // two real minutes
  near(d.hour, 11, 1e-9, 'an island hour');
  d.pause();
  assert.equal(d.paused, true);
  assert.equal(d.update(600), false, 'nothing moves while paused');
  near(d.hour, 11, 1e-9, 'paused');
  d.pause(false);
  d.hurry(10);
  d.update(12);                                       // 12 real seconds at x10 = two real minutes
  near(d.hour, 12, 1e-9, 'hurried');
  d.hurry(1);
  d.setHour(23.5);
  d.update(120);
  near(d.hour, 0.5, 1e-9, 'wraps past midnight');
  assert.equal(d.clock(), '00:30');
  d.setHour(14.8);
  assert.equal(d.clock(), '14:48');
  d.shift(-3);
  assert.equal(d.clock(), '11:48');
});

test('the clock tells its listeners when a phase begins and on every new hour', () => {
  const d = createDay(cfgWith({ startHour: 4.9, save: false }));
  const phases = [], hours = [];
  const stop = d.on('phase', (now, was) => phases.push([now, was]));
  d.on('hour', (h) => hours.push(h));
  assert.equal(d.state.phase, 'night');
  d.update(0.1 * 120);                                // to 5.0: dawn begins
  d.update(60);                                       // to 5.5
  d.update(60);                                       // to 6.0: a new hour
  assert.deepEqual(phases, [['dawn', 'night']]);
  assert.deepEqual(hours, [5, 6]);
  stop();
  d.setHour(12);
  assert.equal(phases.length, 1, 'no longer heard once it stops listening');
  assert.equal(d.state.phase, 'midday');
});

test('the light is the sun by day and the moon by night, fading through nothing at the change (no jump)', () => {
  const d = createDay(cfgWith({ startHour: 12, save: false }));
  assert.equal(d.state.light, 'sun'); near(d.state.lightFade, 1, 1e-9, 'full at noon');
  near(d.state.lightEl, 67, 1e-6, 'where the sun is');
  d.setHour(0);
  assert.equal(d.state.light, 'moon'); near(d.state.lightFade, 1, 1e-9, 'the full moon at midnight');
  for (const h of [6, 18]) {
    d.setHour(h - 0.01); const before = d.state.lightFade;
    d.setHour(h + 0.01); const after = d.state.lightFade;
    assert.ok(before < 0.01 && after < 0.01, `faded at ${h}: ${before}, ${after}`);
  }
  d.setHour(6.5);
  assert.equal(d.state.light, 'sun');
  assert.ok(d.state.lightFade > 0 && d.state.lightFade < 1, 'the low sun is weak');
});

test('the hour is kept with the journey: saved, read back by the next clock, and a refused or broken store changes nothing', () => {
  const st = memoryStore();
  const a = createDay(cfgWith({ startHour: 8 }), st);
  a.setHour(21.25);
  a.pause(true);
  const b = createDay(cfgWith({ startHour: 8 }), st);
  near(b.hour, 21.25, 1e-9, 'the hour read back');
  assert.equal(b.paused, true, 'and whether it stood still');
  // saved as it runs, every `saveEvery` seconds
  const c = createDay(cfgWith({ startHour: 8, saveEvery: 10 }), memoryStore());
  c.update(5);
  // an unreadable record or a store that throws: the clock starts at its hour
  near(createDay(cfgWith({ startHour: 8 }), memoryStore({ [DN.saveKey]: '{oops' })).hour, 8, 1e-9, 'unreadable');
  const refusing = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } };
  const r = createDay(cfgWith({ startHour: 8 }), refusing);
  near(r.hour, 8, 1e-9, 'refused');
  assert.doesNotThrow(() => { r.setHour(9); r.update(30); r.save(); });
  // `save: false` keeps nothing
  const off = memoryStore();
  createDay(cfgWith({ save: false }), off).setHour(3);
  assert.equal(off.map.size, 0);
});

test('the first frame takes the light at once; a jump in time asks for it again, reading it clears it', () => {
  const d = createDay(cfgWith({ save: false }));
  assert.equal(d.takeSnap(), true);
  assert.equal(d.takeSnap(), false);
  d.update(1);
  assert.equal(d.takeSnap(), false, 'time running eases');
  d.setHour(3, true);
  assert.equal(d.takeSnap(), true, 'a jump');
  d.shift(1);
  assert.equal(d.takeSnap(), true, 'the developer\'s keys jump');
});

test('the horizon takes a light\'s bearing from the two nearest of its bearings', () => {
  const B = [90, 115.7, 141.4, 167.1, 192.9, 218.6, 244.3, 270];
  const w = bearingWeights(B, 60);
  assert.deepEqual(Array.from(w), [1, 0, 0, 0, 0, 0, 0, 0], 'before the first');
  assert.deepEqual(Array.from(bearingWeights(B, 300)), [0, 0, 0, 0, 0, 0, 0, 1], 'after the last');
  const mid = bearingWeights(B, (141.4 + 167.1) / 2);
  near(mid[2], 0.5, 1e-6, 'halfway'); near(mid[3], 0.5, 1e-6, 'halfway');
  for (const az of [95, 130, 180, 200, 250, 269]) {
    const ws = Array.from(bearingWeights(B, az));
    near(ws.reduce((s, v) => s + v, 0), 1, 1e-6, `weights sum to one at ${az}`);
    assert.ok(ws.filter((v) => v > 0).length <= 2, `at most two at ${az}`);
  }
  near(bearingWeights(B, 141.4)[2], 1, 1e-6, 'on a bearing');
});

test('a place is lit when the light stands above its horizon, shaded behind it, with a soft edge between', () => {
  const nx = 4, nz = 3, bytes = new Uint8Array(nx * nz * 4 * 2);
  bytes.fill(128);                                    // a horizon 128/255 x 72 = 36.1 degrees up all round
  const world = { meta: { sky: { nx, nz, cell: 6, x0: 0, z0: 0, maxDeg: 72, bearings: [90, 115.7, 141.4, 167.1, 192.9, 218.6, 244.3, 270] } }, sky: bytes };
  const h = createHorizon(world, { penumbra: 2 });
  const hor = 128 / 255 * 72;
  h.setLight(180, hor + 5);
  near(h.visAt(6, 6), 1, 1e-9, 'lit above it');
  h.setLight(180, hor - 5);
  near(h.visAt(6, 6), 0, 1e-9, 'shaded below it');
  h.setLight(180, hor);
  near(h.visAt(6, 6), 0.5, 1e-6, 'half on the edge');
  // the shaders' uniforms follow the light: elevation and the soft edge in maxDeg; the bearing's weights
  near(h.uniforms.uSkyEl.value.x, hor / 72, 1e-9, 'elevation');
  near(h.uniforms.uSkyEl.value.y, 2 / 72, 1e-9, 'soft edge');
  near(h.uniforms.uSkyW0.value.w + h.uniforms.uSkyW1.value.x, 1, 1e-6, 'south: the middle two bearings');
  // a horizon lower toward the east only: lit in the morning, shaded in the afternoon at the same height
  bytes.fill(0, 0, nx * nz * 4);
  for (let i = 0; i < nx * nz; i++) bytes[i * 4] = 0;   // (bearing 0, east: open)
  h.setLight(90, 20);
  near(h.visAt(6, 6), 1, 1e-9, 'open to the east');
  h.setLight(270, 20);
  near(h.visAt(6, 6), 0, 1e-9, 'walled to the west');
  h.dispose();
  // an island without a horizon: the light reaches everywhere
  assert.equal(createHorizon({ meta: {}, sky: null }, { penumbra: 2 }), null);
  const f = horizonFallback();
  assert.equal(f.visAt(1, 2), 1);
  f.dispose();
});

test('the air as the hour shows it: colours bent as far as the hour says, the haze and the light by its numbers', () => {
  const air = { zenith: [0.2, 0.4, 0.8], horizon: [0.6, 0.7, 0.8], sun: [1, 1, 0.9], skyLight: [0.5, 0.6, 0.7],
    groundLight: [0.3, 0.3, 0.2], cloudLit: [1, 1, 1], cloudDark: [0.5, 0.5, 0.6], density: 0.001, sunPower: 3, ambientPower: 1.2, cover: 0.4 };
  const look = lookOf(23, DN.keys);
  const asIs = bendAir(air, look, 0, {});
  assert.deepEqual(asIs.zenith, air.zenith, 'amount 0 (under the ground): untouched');
  assert.equal(asIs.density, air.density); assert.equal(asIs.sunPower, air.sunPower); assert.equal(asIs.ambientPower, air.ambientPower);
  assert.equal(asIs.water, 1);
  const night = bendAir(air, look, 1, {});
  const z = look.zenith;
  for (let c = 0; c < 3; c++) near(night.zenith[c], air.zenith[c] + (z[c] - air.zenith[c]) * z[3], 1e-9, `zenith ${c}`);
  for (let c = 0; c < 3; c++) near(night.sun[c], air.sun[c] + (look.light[c] - air.sun[c]) * look.light[3], 1e-9, `the light is the hour's 'light' ${c}`);
  near(night.density, air.density * look.fog, 1e-12, 'haze');
  near(night.sunPower, air.sunPower * look.lightPower, 1e-9, 'light');
  near(night.ambientPower, air.ambientPower * look.ambient, 1e-9, 'ambient');
  assert.equal(night.cover, air.cover, 'the clouds\' cover stays the region\'s');
  near(night.water, look.water, 1e-9, 'water');
  // halfway (half underground): half of each change
  const half = bendAir(air, look, 0.5, {});
  near(half.ambientPower, air.ambientPower * (1 + (look.ambient - 1) * 0.5), 1e-9, 'half the ambient change');
});
