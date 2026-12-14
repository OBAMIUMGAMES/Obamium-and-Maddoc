// The diagnostic pace and the frozen rung (src/js/perf/perfManager.js setForcedPace, freezeAt; the Stage 0 plan,
// production/polish/ta-koro-stage0-engine-fixes-2026-12-14.md §3.2). The existing cases are perf-manager.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPerfManager } from '../../../src/js/perf/perfManager.js';
import { RUNGS } from '../../../src/js/perf/qualityLadder.js';
import { CONFIG } from '../../../src/js/config.js';

const cfg = CONFIG.perf;

/** A fake Android host (device.js createDeviceBridge's shape), as perf-manager.test.mjs's. */
function host({ rates = [60, 120], hz = 60, status = 0, headroom = 0.3 } = {}) {
  const h = { asked: [], status, headroom, hz };
  return Object.assign(h, {
    available: true,
    refreshRates: () => rates, refreshRate: () => h.hz,
    setFrameRate: (r) => { h.asked.push(r); h.hz = r; return true; },
    thermalStatus: () => h.status, thermalHeadroom: () => h.headroom, batteryTemp: () => 35,
  });
}
const lastAsked = (h) => h.asked[h.asked.length - 1];

test('a forced 20 paces every 3rd refresh of a 60 Hz display, and the last rung does not lower it', () => {
  const pm = createPerfManager({ cfg, bridge: host({ rates: [60], hz: 60 }), store: null });
  assert.equal(pm.setForcedPace(20), 20);
  assert.equal(pm.forcedPace, 20);
  assert.equal(pm.fps, 20);
  assert.equal(pm.pacer.every, 3);
  pm.freezeAt(RUNGS.length);
  assert.equal(pm.fps, 20, 'the owner asked for this pace');
});

test('a forced 20 on a 90 Hz display asks for 60 Hz where it is offered, and paces 18 where it is not', () => {
  const h = host({ rates: [60, 90], hz: 90 });
  const pm = createPerfManager({ cfg, bridge: h, store: null });
  pm.setForcedPace('max');
  assert.equal(lastAsked(h), 90, 'the display at its highest first');
  pm.setForcedPace(20);
  assert.equal(lastAsked(h), 60);
  assert.equal(pm.fps, 20);
  assert.equal(pm.pacer.every, 3);
  const only = host({ rates: [90], hz: 90 });
  const q = createPerfManager({ cfg, bridge: only, store: null });
  const asked = only.asked.length;
  q.setForcedPace(20);
  assert.equal(only.asked.length, asked, 'no rate to ask for');
  assert.equal(q.fps, 18);
  assert.equal(q.pacer.every, 5);
});

test('a forced max paces every refresh at the display\'s highest rate', () => {
  const h = host({ rates: [60, 120], hz: 60 });
  const pm = createPerfManager({ cfg, bridge: h, store: null });
  pm.setMode('performance');
  assert.equal(pm.setForcedPace('max'), 'max');
  assert.equal(lastAsked(h), 120);
  assert.equal(pm.pacer.want, 0);
  assert.equal(pm.fps, 120);
  assert.equal(pm.pacer.every, 1);
});

test('a thermal cap lower than the forced pace wins; a pace under the cap stands', () => {
  const pm = createPerfManager({ cfg, bridge: host({ rates: [60, 120], hz: 60 }), store: null });
  pm.setForcedPace(60);
  assert.equal(pm.fps, 60);
  assert.ok(pm.heat(cfg.thermal.severe, -1, 1));
  assert.equal(pm.fps, cfg.modes.battery.fps);
  pm.setForcedPace('max');
  assert.equal(pm.fps, cfg.modes.battery.fps);
  pm.setForcedPace(20);
  assert.equal(pm.fps, 20);
});

test('releasing the forced pace gives back exactly the pace, the target and the display request from before', () => {
  const h = host({ rates: [60, 120], hz: 60 });
  const pm = createPerfManager({ cfg, bridge: h, store: null });
  pm.setMode('balanced');
  const now = () => ({ fps: pm.fps, want: pm.pacer.want, every: pm.pacer.every, hz: lastAsked(h) });
  const before = now();
  assert.equal(before.hz, 120);
  pm.setForcedPace(20);
  assert.equal(lastAsked(h), 60);
  assert.equal(pm.setForcedPace(0), 0);
  assert.deepEqual(now(), before);
  assert.equal(pm.forcedPace, 0);
  pm.setForcedPace(20);
  pm.setBenchmark(true);
  assert.equal(pm.pacer.want, 0, 'the benchmark still paces every refresh');
  pm.setBenchmark(false);
  assert.equal(pm.fps, 20, 'and gives the forced pace back after');
});

test('a frozen rung holds: the level, the ladder held, frames never move it, the levels are that rung\'s', () => {
  const pm = createPerfManager({ cfg, bridge: host(), store: null });
  pm.setMode('performance');
  assert.equal(pm.freezeAt(7), 7);
  assert.equal(pm.heldAt, 7);
  assert.equal(pm.ladder.level, 7);
  assert.equal(pm.ladder.frozen, true);
  for (let i = 0; i < 600; i++) pm.frameDone(5);       // quick frames: a free ladder would climb back up
  for (let i = 0; i < 600; i++) pm.frameDone(100);     // late frames: a free ladder would step down
  assert.equal(pm.ladder.level, 7);
  const ref = createPerfManager({ cfg, bridge: host(), store: null });
  ref.setMode('performance');
  ref.ladder.level = 7;
  assert.deepEqual(pm.levels(), ref.levels());
});

test('freezing at the last rung lowers the frame rate a mode at once', () => {
  const pm = createPerfManager({ cfg, bridge: host({ hz: 120 }), store: null });
  pm.setMode('performance');
  assert.equal(pm.effectiveMode, 'performance');
  pm.freezeAt(RUNGS.length);
  assert.equal(pm.effectiveMode, 'balanced');
  assert.equal(pm.fps, cfg.modes.balanced.fps);
});

test('releasing the freeze brings back the level from before it, free, after a grace', () => {
  const pm = createPerfManager({ cfg, bridge: host(), store: null });
  pm.setMode('performance');
  pm.ladder.level = 2;
  pm.freezeAt(8);
  pm.freezeAt(5);                                        // (a second freeze moves the hold; the level to come back to stays)
  pm.ladder._grace = 0;
  assert.equal(pm.freezeAt(null), null);
  assert.equal(pm.heldAt, null);
  assert.equal(pm.ladder.level, 2);
  assert.equal(pm.ladder.frozen, false);
  assert.ok(pm.ladder._grace > 0, 'the frames after the release are not judged');
  assert.equal(pm.effectiveMode, 'performance');
});

test('the benchmark measures at full quality during a freeze and gives the frozen rung back after', () => {
  const pm = createPerfManager({ cfg, bridge: host(), store: null });
  pm.freezeAt(5);
  pm.setBenchmark(true);
  assert.equal(pm.ladder.level, 0);
  assert.equal(pm.ladder.frozen, true);
  pm.setBenchmark(false);
  assert.equal(pm.ladder.level, 5);
  assert.equal(pm.ladder.frozen, true);
  assert.equal(pm.heldAt, 5);
  const q = createPerfManager({ cfg, bridge: host(), store: null });
  q.ladder.level = 3;
  q.setBenchmark(true); q.setBenchmark(false);
  assert.equal(q.ladder.level, 0, 'without a freeze: the level stays at 0, as before');
  assert.equal(q.ladder.frozen, false);
});

test('a mode change during a freeze keeps the held rung', () => {
  const pm = createPerfManager({ cfg, bridge: null, store: null });
  pm.ladder.level = 4;
  pm.freezeAt(6);
  pm.setMode('battery');
  assert.equal(pm.ladder.level, 6);
  assert.equal(pm.ladder.frozen, true);
  pm.freezeAt(null);
  assert.equal(pm.ladder.level, 0, 'the mode change started the ladder afresh: that is the level to come back to');
});

test('out-of-range values clamp, and nonsense changes nothing', () => {
  const pm = createPerfManager({ cfg, bridge: null, store: null });
  assert.equal(pm.freezeAt(99), RUNGS.length);
  assert.equal(pm.freezeAt(-4), 0);
  assert.equal(pm.freezeAt(NaN), 0, 'not a rung: the hold stays where it was');
  assert.equal(pm.freezeAt('7'), 0);
  assert.equal(pm.setForcedPace(-5), 0);
  assert.equal(pm.setForcedPace(NaN), 0);
  assert.equal(pm.setForcedPace('fast'), 0);
  assert.equal(pm.freezeAt(null), null);
  assert.equal(pm.freezeAt(null), null, 'releasing twice is harmless');
});
