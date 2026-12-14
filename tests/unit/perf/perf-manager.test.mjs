// The performance manager (src/js/perf/perfManager.js) and the frame statistics (src/js/perf/frameStats.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPerfManager, MODES } from '../../../src/js/perf/perfManager.js';
import { RUNGS } from '../../../src/js/perf/qualityLadder.js';
import { FrameStats, boundBy, percentile } from '../../../src/js/perf/frameStats.js';
import { CONFIG } from '../../../src/js/config.js';
import { drawRatio, bufferAt } from '../../../src/js/perf/resolution.js';

const cfg = CONFIG.perf;

/** A fake Android host (device.js createDeviceBridge's shape). */
function host({ rates = [60, 120], hz = 60, status = 0, headroom = 0.3 } = {}) {
  const h = { asked: [], status, headroom, hz };
  return Object.assign(h, {
    available: true,
    refreshRates: () => rates, refreshRate: () => h.hz,
    setFrameRate: (r) => { h.asked.push(r); h.hz = r; return true; },
    thermalStatus: () => h.status, thermalHeadroom: () => h.headroom, batteryTemp: () => 35,
  });
}
const memStore = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) }; };

test('the three modes pace 30, 40 and 60 on a 120 Hz phone, asking the display for 60, 120 and 60 Hz', () => {
  const h = host();
  const pm = createPerfManager({ cfg, bridge: h, store: memStore() });
  assert.deepEqual(MODES, ['battery', 'balanced', 'performance']);
  pm.setMode('battery'); assert.equal(pm.fps, 30); assert.equal(h.hz, 60);
  pm.setMode('balanced'); assert.equal(pm.fps, 40); assert.equal(h.hz, 120);
  pm.setMode('performance'); assert.equal(pm.fps, 60); assert.equal(h.hz, 60);
});

test('balanced falls back to 30 where 40 cannot pace (a 60 Hz-only display or a browser)', () => {
  const pm = createPerfManager({ cfg, bridge: host({ rates: [60], hz: 60 }), store: null });
  pm.setMode('balanced');
  assert.equal(pm.fps, 30);
  const web = createPerfManager({ cfg, bridge: null, store: null });
  web.setMode('balanced');
  assert.equal(web.fps, 30, 'a browser at 60 Hz');
});

test('the chosen mode is remembered', () => {
  const st = memStore();
  createPerfManager({ cfg, bridge: null, store: st }).setMode('performance');
  assert.equal(createPerfManager({ cfg, bridge: null, store: st }).mode, 'performance');
  assert.equal(createPerfManager({ cfg, bridge: null, store: memStore() }).mode, cfg.defaultMode);
});

test('heat caps the frame rate: moderate to the balanced rate, severe to 30, lifted only after the release time', () => {
  const h = host();
  const pm = createPerfManager({ cfg, bridge: h, store: null });
  pm.setMode('performance');
  assert.ok(pm.heat(2, -1, 1));
  assert.equal(pm.effectiveMode, 'balanced'); assert.equal(pm.fps, 40);
  assert.ok(pm.heat(3, -1, 1));
  assert.equal(pm.fps, 30);
  for (let t = 0; t < cfg.thermal.release - 1; t++) pm.heat(0, -1, 1);
  assert.equal(pm.fps, 30, 'not lifted before the release time');
  pm.heat(0, -1, 1); pm.heat(0, -1, 1);
  assert.equal(pm.fps, 60);
  assert.ok(pm.heat(-1, 0.97, 1), 'the forecast headroom alone counts as severe');
  assert.equal(pm.fps, 30);
});

test('the ladder last rung lowers the frame rate one mode; its levels say what to give up', () => {
  const pm = createPerfManager({ cfg, bridge: host(), store: null });
  pm.setMode('performance');
  pm.ladder.grace(0);
  let lv = pm.levels();
  assert.deepEqual([lv.shadowEvery, lv.vegetation, lv.scale, lv.q], [1, 1, 1, 1]);
  const rungs = lv.rungs;
  for (let i = 0; i < rungs * 2 * 60 + 60; i++) pm.frameDone(40);   // 40 ms frames at a 60 FPS pace: all late
  lv = pm.levels();
  assert.equal(lv.level, rungs);
  assert.equal(lv.shadowEvery, cfg.levels.shadowEvery);
  assert.equal(lv.scale, cfg.levels.scale[cfg.levels.scale.length - 1]);
  assert.equal(lv.q, cfg.levels.qShader);
  assert.equal(pm.effectiveMode, 'balanced');
  assert.equal(pm.fps, 40);
});

test('the benchmark runs every refresh at full quality and restores the mode after', () => {
  const pm = createPerfManager({ cfg, bridge: host({ hz: 120 }), store: null });
  pm.setMode('balanced');
  pm.setBenchmark(true);
  assert.equal(pm.pacer.want, 0);
  assert.equal(pm.levels().level, 0);
  pm.setBenchmark(false);
  assert.equal(pm.fps, 40);
});

test('frame statistics: percentiles, stalls, late share, and a main-thread-bound frame read as cpu', () => {
  const s = new FrameStats(100, 50);
  for (let i = 0; i < 95; i++) s.add(16.7, 4, false);
  for (let i = 0; i < 5; i++) s.add(100, 4, true);
  const r = s.summary();
  assert.equal(r.frames, 100);
  assert.equal(r.p50, Math.fround(16.7));
  assert.equal(r.p99, 100);
  assert.equal(r.worst, 100);
  assert.equal(r.stalls, 5);
  assert.equal(r.late, 0.05);
  assert.equal(boundBy({ late: 0.3, cpu: 30, cpu95: 31 }, 33.3), 'cpu');
  assert.equal(boundBy({ late: 0.3, cpu: 6, cpu95: 8 }, 33.3), 'gpu');
  assert.equal(boundBy({ late: 0, cpu: 6, cpu95: 8 }, 33.3), 'ok');
  assert.equal(percentile(new Float32Array([5, 1, 3]), 3, 0.5), 3);
});

test('a thermal poll that reads nothing (-1) keeps the last reading instead of counting as cool', () => {
  const h = host({ status: 3, headroom: 0.97 });
  const pm = createPerfManager({ cfg, bridge: h, store: null });
  pm.setMode('performance');
  pm.pollThermal(cfg.thermal.poll);
  assert.equal(pm.effectiveMode, 'battery');
  h.status = -1; h.headroom = -1;                                   // Android's NaN headroom, a status it cannot read
  for (let t = 0; t <= cfg.thermal.release + cfg.thermal.poll; t += cfg.thermal.poll) pm.pollThermal(cfg.thermal.poll);
  assert.equal(pm.thermal.status, 3);
  assert.equal(pm.thermal.headroom, 0.97);
  assert.equal(pm.effectiveMode, 'battery', 'no reading never lifts the cap');
});

test('the benchmark measures at full quality in battery saver too: no floor rungs, no resolution cap', () => {
  // (the review of the fix: levels() applied the battery mode's floor and its 0.85 scale while the benchmark ran, so
  // a lab run in battery saver measured its base and views at a lowered quality, and the report said full quality)
  const pm = createPerfManager({ cfg, bridge: null, store: null });
  pm.setMode('battery');
  pm.setBenchmark(true);
  const b = pm.levels();
  assert.equal(b.scale, 1);
  assert.equal(b.shadowEvery, 1);
  assert.equal(b.vegetation, 1);
  assert.equal(b.q, 1);
  pm.setBenchmark(false);
  assert.equal(pm.levels().scale, cfg.modes.battery.scale, 'the mode\'s cap again after the benchmark');
});

test('battery saver keeps its floor rungs and resolution cap; the other modes start at full quality', () => {
  const pm = createPerfManager({ cfg, bridge: null, store: null });
  pm.setMode('battery');
  const b = pm.levels();
  assert.equal(b.level, 0, 'the ladder itself has not stepped');
  assert.equal(b.shadowEvery, cfg.levels.shadowEvery);
  assert.equal(b.scale, cfg.modes.battery.scale);
  assert.equal(b.vegetation, 1);
  pm.setMode('balanced');
  const n = pm.levels();
  assert.equal(n.shadowEvery, 1);
  assert.equal(n.scale, 1);
});

test('every resolution rung the ladder takes really shrinks the drawing buffer, on the tablet of the report too', () => {
  // the regression (production/perf-regression/): the Tab S9 FE at ladder 9/9 still drew 1316x823, its CSS size
  const tab = { cssW: 1316, cssH: 823, dpr: 1.75 };
  const pm = createPerfManager({ cfg, bridge: host(), store: null });
  pm.setMode('performance');
  pm.ladder.grace(0);
  const seen = [];
  let lv = pm.levels();
  for (let i = 0; i < lv.rungs * 2 * 60 + 60 && lv.level < lv.rungs; i++) {
    pm.frameDone(30);   // late at a 60 FPS pace, under twice its interval: one rung a window, so every rung is seen
    lv = pm.levels();
    const b = bufferAt(tab, drawRatio(tab, cfg.resolution, lv.scale));
    if (!seen.length || seen[seen.length - 1].level !== lv.level) seen.push({ level: lv.level, mp: b.mp, h: b.h });
  }
  const res = seen.filter((s, i) => i && s.mp < seen[i - 1].mp - 1e-9);
  assert.equal(res.length, cfg.levels.scale.length, `the buffer shrank at ${res.length} rungs: ${JSON.stringify(seen)}`);
  const top = seen[seen.length - 1];
  assert.ok(top.mp < 0.3, `the top rung draws ${top.mp.toFixed(3)} MP`);
  assert.ok(top.h >= cfg.resolution.minHeight);
});

test('a device far too slow for full quality reaches the last rung in four windows, not ten (the ladder leaps)', () => {
  const pm = createPerfManager({ cfg, bridge: host(), store: null });
  pm.setMode('balanced');                          // 40 FPS on a 120 Hz display: 25 ms frames wanted
  assert.equal(pm.fps, 40);
  const top = pm.levels().rungs;
  let frames = 0;
  while (pm.levels().level < top && frames < 400) { pm.frameDone(140); frames++; }   // the report's tablet: 140 ms frames
  assert.equal(pm.levels().level, top);
  // 2 s of grace (15 frames), then four windows of 2.1 s (15 frames each): 3 + 3 + 3 + 1 rungs
  assert.ok(frames <= 15 + 4 * 15, `${frames} frames to the last rung`);
});

test('the shader rung caps anisotropic filtering at the configured level; full quality and the rungs before it do not', () => {
  // (the performance-regression report, section 8.4: on the software renderer the textures' anisotropic filtering was a
  // third to a half of a frame on the beach; Arm's guidance for Mali GPUs keeps anything over 2x to a few assets)
  assert.equal(cfg.levels.aniso, 2);
  const pm = createPerfManager({ cfg, bridge: host(), store: null });
  pm.setMode('performance');
  pm.ladder.grace(0);
  let lv = pm.levels();
  assert.equal(lv.aniso, 0, 'no cap at full quality');
  const at = RUNGS.indexOf('shader') + 1;   // (the level at which the shader rung is in force)
  const seen = new Map();
  for (let i = 0; i < lv.rungs * 2 * 60 + 60 && lv.level < lv.rungs; i++) {
    pm.frameDone(30);                        // late, under twice the interval: one rung a window, every level seen
    lv = pm.levels();
    seen.set(lv.level, lv.aniso);
  }
  for (const [level, aniso] of seen) assert.equal(aniso, level >= at ? cfg.levels.aniso : 0, `level ${level}`);
  assert.ok(seen.has(at - 1) && seen.has(at), `levels seen: ${[...seen.keys()]}`);
  pm.setBenchmark(true);
  assert.equal(pm.levels().aniso, 0, 'the benchmark measures at full quality');
});
