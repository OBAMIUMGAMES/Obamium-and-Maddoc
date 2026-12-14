// The benchmark route (src/js/perf/benchmark.js): its steps, what each frame counts towards, the A/B switches and the
// report. A fake host stands in for the game.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBenchmark, benchSteps, benchSeconds } from '../../../src/js/perf/benchmark.js';
import { CONFIG } from '../../../src/js/config.js';

/** A small route: two stops (one runs), two A/B switches. */
const ROUTE = {
  settle: 1, orbit: 2, run: 1, abSettle: 0.5, abMeasure: 1,
  stops: [{ place: 'a', name: 'A', run: true }, { place: 'b', name: 'B' }],
  abStop: { x: 1, z: 2, name: 'AB' },
  ab: ['base', 'cover', 'missing'],
};

/** The game, faked: records what the benchmark asked of it; `cost` ms per switch turned on changes the frame time. */
function fakeHost({ refuse = [], unplaceable = [] } = {}) {
  const h = { placed: [], views: [], on: new Set(), log: [], yawNow: 0.5 };
  return Object.assign(h, {
    place: (s) => { h.placed.push(s.name); return !unplaceable.includes(s.name); },
    yaw: () => h.yawNow,
    view: (y) => { h.views.push(y); },
    ab: (name, on) => { h.log.push(`${name}:${on ? 'on' : 'off'}`); if (refuse.includes(name)) return false; if (on) h.on.add(name); else h.on.delete(name); return true; },
    drew: () => ({ calls: 100, triangles: 200000, shadowCalls: 20, shadowTriangles: 50000 }),
    gpu: () => -1,
  });
}

/** Run the benchmark to its end at `ms` a frame; `msOf(host)` may vary the frame time. */
function runAll(b, h, ms = 20, msOf = null) {
  b.start();
  for (let n = 0; n < 100000 && b.running; n++) { const t = msOf ? msOf(h) : ms; b.frame(t, t / 2, false); }
}

test('the route has a place, settle and orbit step per stop, a run where asked, then the A/B views', () => {
  const kinds = benchSteps(ROUTE).map((s) => s.kind + (s.name ? `:${s.name}` : ''));
  assert.deepEqual(kinds.slice(0, 7), ['place', 'settle', 'orbit', 'run', 'place', 'settle', 'orbit']);
  assert.deepEqual(kinds.slice(7, 12), ['place', 'abOn:base', 'settle:base', 'measure:base', 'abOff:base']);
  assert.equal(benchSeconds(ROUTE), (1 + 2 + 1) + (1 + 2) + 3 * (0.5 + 1));
});

test('the game route in CONFIG starts at the five places the owner measured and is about four minutes long', () => {
  const B = CONFIG.perf.bench;
  assert.deepEqual(B.stops.slice(0, 5).map((s) => s.name), ['TA-WAHI BEACH', 'LAKE OF FIRE', 'GA-WAHI BEACH', 'NAHO FALLS POOL', 'NAHO MEADOW']);
  assert.ok(B.ab[0] === 'base', 'the A/B views start with the base view');
  const s = benchSeconds(B);
  assert.ok(s > 120 && s < 300, `${s} s`);
});

test('a run visits every stop, orbits the camera once round from its yaw, and fills a row per stop', () => {
  const h = fakeHost(), b = createBenchmark({ cfg: ROUTE, host: h });
  runAll(b, h);
  assert.equal(b.done, true);
  assert.deepEqual(h.placed, ['A', 'B', 'AB']);
  const r = b.results.stops;
  assert.equal(r.length, 2);
  assert.ok(r[0].arrive && r[0].orbit && r[0].run, 'A: arrive, orbit and run');
  assert.ok(r[1].orbit && !r[1].run, 'B: no run');
  // 50 frames of 20 ms in the 1 s settle, 100 in the 2 s orbit
  assert.equal(r[0].arrive.frames, 50);
  assert.equal(r[0].orbit.frames, 100);
  assert.equal(r[0].orbit.calls, 100);
  assert.equal(r[0].orbit.shadowCalls, 20);
  // the views of the first orbit go from its yaw to a full turn
  const orbit = h.views.slice(0, 101);
  assert.equal(orbit[0], 0.5);
  assert.ok(Math.abs(orbit[100] - (0.5 + Math.PI * 2)) < 1e-9);
});

test('the fighter runs forward only during a run step, and no other input reaches him', () => {
  const h = fakeHost(), b = createBenchmark({ cfg: ROUTE, host: h });
  const inp = { moveX: 0.7, moveY: -1, camDX: 5 };
  b.start();
  b.input(inp);
  assert.deepEqual(inp, { moveX: 0, moveY: 0, camDX: 0 }, 'settling: still');
  for (let n = 0; n < 150; n++) b.frame(20, 10, false);                 // through the settle and the orbit
  b.input(inp);
  assert.equal(inp.moveY, 1, 'running');
  for (let n = 0; n < 50; n++) b.frame(20, 10, false);
  b.input(inp);
  assert.equal(inp.moveY, 0, 'the next stop: still');
});

test('each A/B switch is turned on for its view and off after it; one the game refuses is skipped', () => {
  const h = fakeHost({ refuse: ['missing'] }), b = createBenchmark({ cfg: ROUTE, host: h });
  const cost = { base: 0, cover: -4 };
  runAll(b, h, 20, (host) => 20 + (host.on.has('cover') ? cost.cover : 0));
  assert.deepEqual(h.log, ['base:on', 'base:off', 'cover:on', 'cover:off', 'missing:on', 'missing:off', 'missing:off']);
  assert.equal(h.on.size, 0, 'everything back on at the end');
  assert.deepEqual(b.results.ab.map((r) => r.name), ['base', 'cover']);
  assert.ok(Math.abs(b.results.ab[1].delta - -4) < 1e-9, 'the cover view is 4 ms cheaper');
  assert.equal(b.results.ab[0].delta, 0);
});

test('a stop that cannot be reached is reported, not measured', () => {
  const h = fakeHost({ unplaceable: ['B'] }), b = createBenchmark({ cfg: ROUTE, host: h });
  runAll(b, h);
  assert.equal(b.results.stops[1].placed, false);
  assert.equal(b.results.stops[1].orbit, null);
  assert.match(b.report(), /B\s+not reached/);
});

test('stopping part-way turns the A/B switch under way back off', () => {
  const h = fakeHost(), b = createBenchmark({ cfg: { ...ROUTE, stops: [] }, host: h });
  b.start();
  b.frame(20, 10, false);
  assert.ok(h.on.has('base'));
  b.stop();
  assert.equal(h.on.size, 0);
  assert.equal(b.running, false);
  assert.equal(b.done, false);
});

test('the report has the meta lines, a line per stretch, the slowest stretch and the stalls', () => {
  const h = fakeHost(), b = createBenchmark({ cfg: ROUTE, host: h });
  let n = 0;
  runAll(b, h, 20, () => (++n === 60 ? 80 : 20));                       // one 80 ms stall in A's orbit
  const text = b.report(['BENCH test', 'phone: fake']);
  const lines = text.split('\n');
  assert.equal(lines[0], 'BENCH test');
  assert.ok(lines.some((l) => /^A\s+arrive/.test(l)));
  assert.ok(lines.some((l) => /^\s+orbit/.test(l)));
  assert.ok(lines.some((l) => /^\s+run/.test(l)));
  assert.match(text, /slowest stretch: A .*stalls over 50 ms on the whole route: 1/);
  assert.match(text, /A\/B at AB/);
});

test('the report prints a cheaper A/B view with its minus sign and number', () => {
  const h = fakeHost(), b = createBenchmark({ cfg: ROUTE, host: h });
  runAll(b, h, 20, (host) => 20 + (host.on.has('cover') ? -4 : 0));
  const text = b.report();
  assert.match(text, /^cover\s+16\.0 ms .* -4\.0 ms /m, 'the cover row shows -4.0 ms');
  assert.match(text, /^base\s+20\.0 ms .* \+0\.0 ms /m);
});

/** The lab's shape: no route, two A/B stops, the arrival kept apart, the base view again at each stop's end. */
const LAB = {
  stops: [], abArrive: 1, abSettle: 0.5, abMeasure: 1, abRebase: true,
  abStops: [{ x: 1, z: 2, name: 'S1' }, { place: 'p2', name: 'S2' }],
  ab: ['base', 'cover', 'village'],
};

/** The fake host's frame time: `base` ms at each stop, `drift` ms more per second gone by (a phone warming), less with switches on. */
function labTimes(h, { base = { S1: 20, S2: 30 }, drift = 0, saves = { village: 10 } } = {}) {
  let t = 0;
  const place = h.place;
  h.place = (s) => { h.at = s.name; return place(s); };
  return () => {
    let ms = (base[h.at] || 20) + drift * t;
    for (const name of h.on) ms -= saves[name] || 0;
    t += ms / 1000;
    return ms;
  };
}

test('the lab has no route: at each A/B stop the arrival, then every view, then the base view again', () => {
  const kinds = benchSteps(LAB).map((s) => s.kind + (s.name ? `:${s.name}` : '') + (s.again ? '(again)' : ''));
  assert.deepEqual(kinds.slice(0, 3), ['place', 'settle', 'abOn:base']);
  assert.deepEqual(kinds.slice(-5), ['abOff:village', 'abOn:base', 'settle:base', 'measure:base(again)', 'abOff:base']);
  assert.equal(kinds.filter((k) => k === 'place').length, 2, 'two stops');
  assert.equal(kinds.filter((k) => k.startsWith('measure')).length, 2 * 4, 'three views and the base again at each');
  assert.equal(benchSeconds(LAB), 2 * (1 + 4 * (0.5 + 1)));
});

test('each A/B stop is measured against its own base, and the arrival is kept apart', () => {
  const h = fakeHost(), b = createBenchmark({ cfg: LAB, host: h });
  runAll(b, h, 20, labTimes(h));
  assert.equal(b.done, true);
  assert.deepEqual(h.placed, ['S1', 'S2']);
  const st = b.results.abStops;
  assert.deepEqual(st.map((s) => s.name), ['S1', 'S2']);
  assert.ok(st[0].arrive && st[0].arrive.frames > 0, 'S1: its arrival measured');
  const at = (stop, name) => b.results.ab.find((r) => r.stop === stop && r.name === name && !r.again);
  assert.ok(Math.abs(at('S1', 'base').mean - 20) < 1e-9);
  assert.ok(Math.abs(at('S2', 'base').mean - 30) < 1e-9);
  assert.ok(Math.abs(at('S1', 'village').delta - -10) < 1e-9, 'S1: village 10 ms cheaper');
  assert.ok(Math.abs(at('S2', 'village').delta - -10) < 1e-9, 'S2: against its own 30 ms base, not S1\'s');
  assert.equal(st[0].drift, 0);
  assert.equal(st.every((s) => s.placed), true);
});

test('the base view again at the stop\'s end takes a phone warming out of each view\'s delta', () => {
  // 2 ms slower every second: without the base again the village view (3 s after the base) would read -4 ms, not -10
  const h = fakeHost(), b = createBenchmark({ cfg: LAB, host: h });
  runAll(b, h, 20, labTimes(h, { drift: 2 }));
  const v = b.results.ab.find((r) => r.stop === 'S1' && r.name === 'village');
  assert.ok(Math.abs(v.delta - -10) < 0.3, `village ${v.delta.toFixed(2)} ms`);
  assert.ok(b.results.abStops[0].drift > 5, `the drift is reported: ${b.results.abStops[0].drift.toFixed(2)} ms`);
  // the same run without the base again: the warming lands on the village view
  const h2 = fakeHost(), b2 = createBenchmark({ cfg: { ...LAB, abRebase: false }, host: h2 });
  runAll(b2, h2, 20, labTimes(h2, { drift: 2 }));
  const v2 = b2.results.ab.find((r) => r.stop === 'S1' && r.name === 'village');
  assert.ok(v2.delta > -7, `without it: ${v2.delta.toFixed(2)} ms`);
  assert.equal(b2.results.abStops[0].drift, null);
});

test('an A/B stop that cannot be reached is reported and the others are still measured', () => {
  const h = fakeHost({ unplaceable: ['S1'] }), b = createBenchmark({ cfg: LAB, host: h });
  runAll(b, h, 20, labTimes(h));
  assert.equal(b.results.abStops[0].placed, false);
  assert.equal(b.results.ab.filter((r) => r.stop === 'S1').length, 0);
  assert.equal(b.results.ab.filter((r) => r.stop === 'S2').length, 4);
  assert.equal(h.on.size, 0, 'no switch left on');
  const text = b.report(['LAB test']);
  assert.match(text, /A\/B at S1: not reached/);
  assert.match(text, /A\/B at S2 \(fixed view/);
});

test('the lab\'s report has no route table, an arrival line and the base again per stop', () => {
  const h = fakeHost(), b = createBenchmark({ cfg: LAB, host: h });
  runAll(b, h, 20, labTimes(h, { drift: 2 }));
  const text = b.report(['LAB test']);
  assert.doesNotMatch(text, /^stop\s+phase/m, 'no route table');
  assert.equal((text.match(/^arrival\s+\d/gm) || []).length, 2);
  assert.equal((text.match(/^base again\s+\d/gm) || []).length, 2);
  assert.match(text, /A\/B at S1 \(fixed view; .*base again at the end \+\d+\.\d ms/);
  assert.match(text, /^village\s+\d+\.\d ms .* -10\.\d ms /m);
});

test('the Ta-Koro lab in CONFIG starts where fast travel puts him and measures the village\'s own switches', () => {
  const L = CONFIG.perf.bench.lab, arrive = CONFIG.matanui.travel.places.find((p) => p.id === 'ta_koro');
  const first = L.stops[0];
  assert.deepEqual([first.x, first.z, first.facing], [arrive.arrive[0], arrive.arrive[1], arrive.facing], 'the first stop is the fast travel arrival');
  assert.equal(L.ab[0], 'base');
  for (const name of ['village', 'villagefx', 'villagelod', 'terrain', 'terraindetail', 'aniso', 'shadowpass', 'res60']) assert.ok(L.ab.includes(name), name);
  const s = benchSeconds({ ...L, stops: [], abStops: L.stops });
  assert.ok(s > 60 && s < 360, `${s} s`);
});
