// The fixed-capacity object pool (src/js/perf/pool.js): everything made up front, drop or recycle when full, bad
// releases ignored and counted, the dense walk over what is in use.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Pool } from '../../../src/js/perf/pool.js';
import { CONFIG } from '../../../src/js/config.js';

/** A pool of `n` plain objects that record their resets and retirements. */
function make(n, full) {
  const log = [];
  const p = new Pool(n, (i) => ({ i, live: false }), {
    full,
    reset: (o) => { o.live = true; log.push(`reset ${o.i}`); },
    retire: (o) => { o.live = false; log.push(`retire ${o.i}`); },
  });
  return { p, log };
}

test('CONFIG.perf.sim.pools sizes are positive integers', () => {
  for (const [k, v] of Object.entries(CONFIG.perf.sim.pools)) assert.ok(Number.isInteger(v) && v > 0, k);
});

test('every object is made at construction and the same objects come back', () => {
  let made = 0;
  const p = new Pool(4, (i) => { made++; return { i }; });
  assert.equal(made, 4);
  const seen = new Set();
  for (let r = 0; r < 10; r++) { const o = p.acquire(); seen.add(o); p.release(o); }
  assert.equal(made, 4, 'nothing made after construction');
  assert.ok(seen.size <= 4);
  for (const o of seen) assert.ok(p.items.includes(o));
});

test("full: 'drop' refuses and counts the miss", () => {
  const { p } = make(2);
  const a = p.acquire(), b = p.acquire();
  assert.ok(a && b && a !== b);
  assert.equal(p.acquire(), null);
  assert.equal(p.stats.misses, 1);
  assert.equal(p.active, 2);
  assert.equal(p.stats.peak, 2);
});

test("full: 'recycle' takes back the one acquired longest ago and retires it first", () => {
  const { p, log } = make(3, 'recycle');
  const a = p.acquire(), b = p.acquire(), c = p.acquire();
  p.release(a);
  const d = p.acquire();                           // (a's slot, free again)
  assert.equal(d, a);
  log.length = 0;
  const e = p.acquire();                           // full: the oldest out now is b
  assert.equal(e, b);
  assert.deepEqual(log, [`retire ${b.i}`, `reset ${b.i}`]);
  assert.equal(p.stats.recycled, 1);
  assert.equal(p.active, 3);
  assert.ok(c.live);
});

test('releasing twice or a stranger is refused and counted, and changes nothing', () => {
  const { p } = make(2);
  const a = p.acquire();
  assert.equal(p.release(a), true);
  assert.equal(p.release(a), false);
  assert.equal(p.release({}), false);
  assert.equal(p.stats.badRelease, 2);
  assert.equal(p.active, 0);
  assert.equal(p.stats.released, 1);
});

test('forEachActive walks exactly the objects in use, after releases from the middle', () => {
  const { p } = make(5);
  const got = [p.acquire(), p.acquire(), p.acquire(), p.acquire()];
  p.release(got[1]);
  const seen = [];
  p.forEachActive((o) => seen.push(o));
  assert.equal(seen.length, 3);
  assert.deepEqual(new Set(seen), new Set([got[0], got[2], got[3]]));
});

test('releaseAll retires everything and the pool is whole again', () => {
  const { p, log } = make(3);
  p.acquire(); p.acquire();
  log.length = 0;
  p.releaseAll();
  assert.equal(p.active, 0);
  assert.equal(log.filter((l) => l.startsWith('retire')).length, 2);
  assert.ok(p.acquire() && p.acquire() && p.acquire());
  assert.equal(p.acquire(), null);
});
