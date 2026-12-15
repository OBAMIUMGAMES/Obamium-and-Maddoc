// The cinematic timeline (src/js/ultimate/timeline.js): events fire once, on the cinematic's clock, on the
// attacker's animation clock (markers / progress), chained after one another, and never trap the sequence.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CinematicTimeline } from '../../../src/js/ultimate/timeline.js';

const dt = 1 / 60;
/** Run `frames` frames with the animation clock `clock(frame)`; returns {frame: [types started]}. */
function run(tl, frames, clock = (n) => ({ time: n * dt, active: true })) {
  const fired = {}, ended = {};
  for (let n = 1; n <= frames; n++) {
    const r = tl.step(dt, clock(n));
    if (r.started.length) fired[n] = r.started.map((e) => e.ev.id || e.ev.type);
    if (r.ended.length) ended[n] = r.ended.map((e) => e.ev.id || e.ev.type);
  }
  return { fired, ended };
}
const firstFrame = (fired, name) => Number(Object.keys(fired).find((k) => fired[k].includes(name)));
const count = (fired, name) => Object.values(fired).flat().filter((x) => x === name).length;

test('a timed event fires on the first frame its time has passed, exactly once', () => {
  const tl = new CinematicTimeline([{ id: 'a', at: 0.5, type: 'x' }, { id: 'b', at: 0, type: 'y' }]);
  const { fired } = run(tl, 120);
  assert.equal(firstFrame(fired, 'a'), 30); // 30 frames = 0.5 s
  assert.equal(firstFrame(fired, 'b'), 1);
  assert.equal(count(fired, 'a'), 1);
  assert.equal(count(fired, 'b'), 1);
  assert.ok(tl.done);
});

test('a marker event fires on the frame the animation clock crosses the marker, whatever the playback speed', () => {
  for (const speed of [1, 0.8, 0.5]) {
    const tl = new CinematicTimeline([{ id: 'impact', at: { marker: 'impact' }, type: 'x' }], { markers: { impact: 1.78, end: 3 } });
    const { fired } = run(tl, 600, (n) => ({ time: n * dt * speed, active: true }));
    const f = firstFrame(fired, 'impact');
    assert.ok(f * dt * speed >= 1.78 - 1e-9, `not before the marker (speed ${speed})`);
    assert.ok((f - 1) * dt * speed < 1.78, `on the crossing frame (speed ${speed})`);
  }
});

test('a marker offset delays the event by that many seconds of the cinematic clock', () => {
  const tl = new CinematicTimeline([{ id: 'late', at: { marker: 'impact', offset: 0.25 }, type: 'x' }], { markers: { impact: 1 } });
  const { fired } = run(tl, 200);
  assert.equal(firstFrame(fired, 'late'), 75); // 60 frames to the marker + 15 for 0.25 s
});

test('a progress event fires at that fraction of the animation end marker', () => {
  const tl = new CinematicTimeline([{ id: 'half', at: { progress: 0.5 }, type: 'x' }], { markers: { end: 2 } });
  const { fired } = run(tl, 200);
  assert.equal(firstFrame(fired, 'half'), 60);
});

test('chained events fire after their anchor (same frame with no offset), so scenes can follow the animation', () => {
  const tl = new CinematicTimeline([
    { id: 'a', at: { marker: 'impact' }, type: 'x' },
    { id: 'b', at: { after: 'a' }, type: 'x' },
    { id: 'c', at: { after: 'b', offset: 1 }, type: 'x' },
    { id: 'd', at: { animEnd: true, offset: 0.5 }, type: 'x' },
  ], { markers: { impact: 0.5 } });
  // the animation plays 1 s, then the attacker leaves the state
  const { fired } = run(tl, 300, (n) => ({ time: Math.min(1, n * dt), active: n * dt < 1 }));
  assert.equal(firstFrame(fired, 'a'), 30);
  assert.equal(firstFrame(fired, 'b'), 30, 'same frame as its anchor');
  assert.equal(firstFrame(fired, 'c'), 90);
  const animEndFrame = 60;
  assert.equal(firstFrame(fired, 'd'), animEndFrame + 30);
});

test('a duration event is updated with rising progress and ends exactly once at its end', () => {
  const tl = new CinematicTimeline([{ id: 'grow', at: 0.1, type: 'x', dur: 0.5 }]);
  const ks = [];
  let ends = 0;
  for (let n = 1; n <= 120; n++) {
    const r = tl.step(dt, { time: 0, active: true });
    for (const e of r.updated) ks.push(e.k);
    ends += r.ended.length;
  }
  assert.equal(ends, 1);
  assert.ok(ks.length >= 28 && ks.length <= 31, `updated through its half second (${ks.length} frames)`);
  for (let i = 1; i < ks.length; i++) assert.ok(ks[i] > ks[i - 1], 'progress only rises');
  assert.ok(ks[ks.length - 1] < 1);
  assert.ok(tl.done);
});

test('a stalled animation clock never traps the sequence: markers count as reached after the stall grace', () => {
  const tl = new CinematicTimeline([{ id: 'impact', at: { marker: 'impact' }, type: 'x' }], { markers: { impact: 1.78 }, stallAfter: 1.5 });
  // the clock moves for 0.5 s, then freezes (the move was interrupted but the state still reads active)
  const { fired } = run(tl, 400, (n) => ({ time: Math.min(0.5, n * dt), active: true }));
  const f = firstFrame(fired, 'impact');
  assert.ok(Number.isFinite(f), 'it fired');
  assert.ok(f * dt >= 0.5 + 1.5 - 1e-9 && f * dt < 0.5 + 1.5 + 2 * dt, `after the 1.5 s grace (${(f * dt).toFixed(2)} s)`);
});

test('an animation that ends early reaches its pending markers at once', () => {
  const tl = new CinematicTimeline([{ id: 'impact', at: { marker: 'impact' }, type: 'x' }], { markers: { impact: 1.78 } });
  const { fired } = run(tl, 200, (n) => ({ time: n * dt, active: n < 40 }));
  assert.equal(firstFrame(fired, 'impact'), 40);
});

test('a clock the cinematic holds on purpose is not a stall: its markers wait for it', () => {
  const tl = new CinematicTimeline([{ id: 'impact', at: { marker: 'impact' }, type: 'x' }], { markers: { impact: 1.0 }, stallAfter: 1.5 });
  // held at 0.2 s of the clip for 3 s (a pose held while enemies are pulled in), then played on
  const { fired } = run(tl, 400, (n) => ({ time: n < 12 ? n * dt : n < 192 ? 0.2 : 0.2 + (n - 192) * dt, active: true, held: n >= 12 && n < 192 }));
  const f = firstFrame(fired, 'impact');
  assert.ok(f >= 192 + 48 - 1 && f <= 192 + 48 + 1, `fired when the clip reached it after the hold (frame ${f})`);
});
