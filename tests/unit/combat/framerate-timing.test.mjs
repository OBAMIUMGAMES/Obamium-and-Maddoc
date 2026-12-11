// Timings that must last the same real time at 30, 40 and 60 FPS (src/js/timestep.js): the hit-stop (main.js, vsMode.js),
// the VS knockout's slow motion, the lock-on's line-of-sight scan (main.js updateHud) and the VS camera shake
// (vsMode.js fadeShake). The performance manager paces the game at 30, 40 or 60 FPS; these were per-frame rules
// written at 60 Hz, and at 60 FPS (a 1/60 s frame) they must give exactly what the per-frame rules gave.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { slowedTime, slowClock, everyPeriod, setFrameClock, resetFrameClock } from '../../../src/js/timestep.js';
import { fadeShake } from '../../../src/js/vsMode.js';
import { CONFIG } from '../../../src/js/config.js';

const RATES = [60, 40, 30];
const STOP = CONFIG.feel.hitStopScale, SLOW = CONFIG.vs.koSlowScale;

/**
 * Run `secs` of real time at `fps` under the countdowns in `st` (hit-stop, and the slow motion if `withSlow`), calling
 * `events(t, st)` at the start of each frame (real time t); returns the game time at each frame's end.
 */
function gameClock(fps, secs, st, withSlow = false, events = () => {}) {
  const dt = 1 / fps, sc = slowClock(), out = [];
  let game = 0;
  for (let k = 0; k < Math.round(secs * fps); k++) {
    events(k * dt, st);
    game += withSlow ? slowedTime(sc, st, dt, 'hitStop', STOP, 'slow', SLOW) : slowedTime(sc, st, dt, 'hitStop', STOP);
    out.push(game);
  }
  return out;
}
/** The game clock at the end of each 0.1 s of real time (a frame boundary at all three rates). */
const at10 = (clock, fps) => clock.filter((_, k) => (k + 1) % (fps / 10) === 0);

test('a hit-stop slows the game for the same real time at 30, 40 and 60 FPS', () => {
  for (const H of [0.05, 0.08, 0.12, 0.16]) {
    // Arrange / Act: a hit-stop of H s at the start, then 0.5 s of play
    const clocks = RATES.map((fps) => gameClock(fps, 0.5, { hitStop: H }));
    // Assert: the game clock agrees every 0.1 s, to the end
    const ref = at10(clocks[0], 60);
    clocks.forEach((c, i) => at10(c, RATES[i]).forEach((g, j) => assert.ok(Math.abs(g - ref[j]) < 1e-9,
      `hit-stop ${H} s at ${RATES[i]} FPS: game clock ${g.toFixed(5)} s at ${((j + 1) / 10).toFixed(1)} s real vs ${ref[j].toFixed(5)} at 60`)));
  }
});

test('the VS hit-stop and knockout slow motion run the game clock alike at 30, 40 and 60 FPS, a new blow mid-way included', () => {
  // Arrange: a knockout blow (hit-stop + slow motion) at the start, another hit-stop 0.3 s in
  const blows = (t, st) => { if (Math.abs(t - 0.3) < 1e-9) st.hitStop = Math.max(st.hitStop, 0.08); };
  // Act
  const clocks = RATES.map((fps) => gameClock(fps, 1.2, { hitStop: 0.16, slow: CONFIG.vs.koSlowMo }, true, blows));
  // Assert
  const ref = at10(clocks[0], 60);
  clocks.forEach((c, i) => at10(c, RATES[i]).forEach((g, j) => assert.ok(Math.abs(g - ref[j]) < 1e-9,
    `${RATES[i]} FPS: game clock ${g.toFixed(5)} s at ${((j + 1) / 10).toFixed(1)} s real vs ${ref[j].toFixed(5)} at 60`)));
});

test('at 60 FPS the slowed clock is the old per-frame rule exactly', () => {
  // Arrange: the rule stepGame and vsMode stepFight ran each frame before, side by side with slowedTime
  const dt = 1 / 60, sc = slowClock(), st = { hitStop: 0.16, slow: 0 }, old = { hitStop: 0.16, slow: 0 };
  for (let k = 0; k < 120; k++) {
    if (k === 20) { st.hitStop = old.hitStop = 0.08; st.slow = old.slow = CONFIG.vs.koSlowMo; }
    // Act
    const g = slowedTime(sc, st, dt, 'hitStop', STOP, 'slow', SLOW);
    let sdt = dt;
    if (old.hitStop > 0) { old.hitStop -= dt; sdt *= 0.05; }
    if (old.slow > 0) { old.slow -= dt; sdt *= 0.35; }
    // Assert
    assert.equal(g, sdt, `frame ${k}`);
    assert.equal(st.hitStop, old.hitStop);
    assert.equal(st.slow, old.slow);
  }
});

test('the lock-on scan runs every 0.25 s of real time at 30, 40 and 60 FPS; at 60 FPS on frames 15, 30, 45...', () => {
  resetFrameClock();
  for (const fps of RATES) {
    // Arrange
    const dt = 1 / fps, G = {}, fired = [];
    // Act: 2 s of frames with a lock on
    for (let k = 1; k <= 2 * fps; k++) if (everyPeriod(G, 'lockScan', dt, CONFIG.timestep.lockScan)) fired.push(k);
    // Assert: 8 scans, each on the first frame at or after a multiple of 0.25 s
    assert.equal(fired.length, 8, `${fps} FPS: ${fired.length} scans in 2 s`);
    fired.forEach((k, j) => assert.equal(k, Math.ceil(((j + 1) * 0.25 - 1e-9) * fps), `${fps} FPS: scan ${j + 1} on frame ${k}`));
    if (fps === 60) assert.deepEqual(fired, [15, 30, 45, 60, 75, 90, 105, 120]);
  }
});

test('the lock-on scan counts real frames through a hit-stop (as at 60 FPS before)', () => {
  // Arrange: every frame is a hit-stopped one (game time x 0.05), the frame clock named as stepGame names it
  const dt = 1 / 60, sdt = dt * STOP, G = {}, fired = [];
  setFrameClock(sdt, dt);
  // Act
  for (let k = 1; k <= 30; k++) if (everyPeriod(G, 'lockScan', sdt, CONFIG.timestep.lockScan)) fired.push(k);
  resetFrameClock();
  // Assert
  assert.deepEqual(fired, [15, 30]);
});

test('a camera shake fades out in the same real time at 30, 40 and 60 FPS, and as before at 60', () => {
  const rate = CONFIG.vs.shakeFade, full = 1.2;
  for (const fps of RATES) {
    // Arrange / Act: a full shake, faded once a frame until it is gone
    let s = full, frames = 0;
    while (s > 0 && frames < 1000) { s = fadeShake(s, 1 / fps, rate); frames++; }
    // Assert: gone after full / rate s (0.48 s), to within a frame
    const t = frames / fps;
    assert.ok(t >= full / rate - 1e-9 && t < full / rate + 1 / fps, `${fps} FPS: the shake lasted ${t.toFixed(3)} s (${(full / rate).toFixed(3)} s)`);
  }
  // the old per-frame rule at 60 FPS, value for value
  let s = full, old = full;
  for (let k = 0; k < 40; k++) { s = fadeShake(s, 1 / 60, rate); old = Math.max(0, old - 1 / 60 * 2.5); assert.equal(s, old); }
});
