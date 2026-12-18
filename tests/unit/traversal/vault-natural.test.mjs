// VAULT over what the island itself puts in the way (src/js/traversal/probes.js vaultProbe): nothing registered. A
// fallen log, a boulder, a stump - whatever rises more than a step, steeper than ground a body walks up,
// and falls back - is vaulted or jumped over by each fighter by his own size (the obstacle Toaku vaults, Dreadnought
// jumps over); the terrain's own bumps and a gentle hump are walked over, a shelf that does not fall back is no vault, a rock too tall for him is
// refused, one narrower than his body is walked round.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../../../src/js/config.js';
import { moundGrid } from '../../../src/js/world/propsData.js';
import { vaultProbe } from '../../../src/js/traversal/probes.js';
import { bench, groundOf, run } from './fixture.mjs';

const T = CONFIG.traversal, V = T.vault;
const FIGHTERS = ['toaku', 'tahu', 'dreadnought'];
const NORTH = Math.PI;                       // facing -z
const prof = (kind) => ({ ...T.characters.default, ...T.characters[kind] });
const size = (kind) => ({ H: CONFIG[kind].height, R: CONFIG[kind].radius });

/** A closed box (a kit part, parseKit's shape): x in [-hx, hx], z in [-hz, hz], y in [0, h]. */
function box(hx, hz, h) {
  const p = [[-hx, 0, -hz], [hx, 0, -hz], [hx, 0, hz], [-hx, 0, hz], [-hx, h, -hz], [hx, h, -hz], [hx, h, hz], [-hx, h, hz]];
  const t = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]];
  return [{ material: 'wood', position: Float32Array.from(p.flat()), index: Uint32Array.from(t.flat()) }];
}
/** A log lying across the way: `d` m thick (its height and depth), `w` m long, its near side `at` m north of z = 0. */
function logCourse(d, w = 5, at = 2) {
  const g = groundOf(() => 10);
  g.addMound({ x: 0, z: -at - d / 2, yaw: 0, s: 1, y: 10, g: moundGrid(box(w / 2, d / 2, d)) });
  return g;
}
/**
 * A trunk lying across the way (a kit part: a 12-sided prism along x, `r` m round, `len` m long, resting on the ground):
 * its drawn top is a round back rising from a sheer half-height at its sides.
 */
function trunk(r, len) {
  const n = 12, p = [], t = [];
  for (const x of [-len / 2, len / 2]) for (let i = 0; i < n; i++) { const a = (i / n) * 2 * Math.PI; p.push([x, r + r * Math.sin(a), r * Math.cos(a)]); }
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; t.push([i, j, n + j], [i, n + j, n + i]); }
  for (let i = 1; i < n - 1; i++) t.push([0, i + 1, i], [n, n + i, n + i + 1]);
  return [{ material: 'wood', position: Float32Array.from(p.flat()), index: Uint32Array.from(t.flat()) }];
}
const AT = { x: 0, y: 10, z: 0 };

test('a log across the way is vaulted by the fighter it comes to the waist of, and jumped over by a big one', () => {
  // 1.4 m: over Toaku's and Tahu's jump-over height, under Dreadnought's
  for (const kind of FIGHTERS) {
    const { H, R } = size(kind), P = prof(kind);
    const p = vaultProbe(logCourse(1.4), AT, NORTH, R, H, P, V);
    assert.ok(p && p.ok, `${kind}: ${p && p.reason}`);
    assert.equal(p.kind, 1.4 <= P.leapMax * H ? 'leap' : 'vault', kind);
    assert.ok(Math.abs(p.near - 2) < 0.15, `${kind}: its near side (${p.near.toFixed(2)})`);
    assert.ok(Math.abs(p.h - 1.4) < 0.05 && p.depth > 1.0 && p.depth < 1.8, `${kind}: its size (${p.h.toFixed(2)} x ${p.depth.toFixed(2)})`);
    assert.equal(p.o.shape, 'ground', `${kind}: found in the ground, registered nowhere`);
  }
  assert.equal(vaultProbe(logCourse(1.4), AT, NORTH, size('toaku').R, size('toaku').H, prof('toaku'), V).kind, 'vault');
  assert.equal(vaultProbe(logCourse(1.4), AT, NORTH, size('dreadnought').R, size('dreadnought').H, prof('dreadnought'), V).kind, 'leap');
});

test('a round trunk lying across the way is vaulted; the height field\'s own bumps (no steeper than its grid) are walked over', () => {
  const { H, R } = size('toaku'), P = prof('toaku');
  const g = groundOf(() => 10);
  g.addMound({ x: 0, z: -2.7, yaw: 0, s: 1, y: 10, g: moundGrid(trunk(0.7, 6)) });
  const p = vaultProbe(g, AT, NORTH, R, H, P, V);
  assert.ok(p && p.ok, p && p.reason);
  assert.equal(p.kind, 'vault');
  assert.ok(Math.abs(p.h - 1.4) < 0.08, `its height (${p.h.toFixed(2)})`);
  assert.ok(p.land.z < -3.4, `lands beyond it (${p.land.z.toFixed(2)})`);
  const ridge = groundOf((x, z) => 10 + (Math.abs(z + 4) < 1 ? 1.3 : 0));            // as steep as a 2 m grid draws it
  assert.equal(vaultProbe(ridge, AT, NORTH, R, H, P, V), null, 'a ridge of the terrain: walked over');
  const hump = groundOf((x, z) => 10 + Math.max(0, 1.2 - Math.abs(-z - 5) * 0.4));   // 0.4 rise over run
  assert.equal(vaultProbe(hump, AT, NORTH, R, H, P, V), null, 'a gentle hump: walked over');
});

test('a shelf that does not fall back is no vault (too deep), a rock too tall for him is refused, a narrow stump is walked round', () => {
  for (const kind of FIGHTERS) {
    const { H, R } = size(kind), P = prof(kind);
    const shelf = groundOf(() => 10);
    shelf.addMound({ x: 0, z: -7, yaw: 0, s: 1, y: 10, g: moundGrid(box(4, 5, 1.4)) });   // a rock shelf 10 m deep
    assert.equal(vaultProbe(shelf, AT, NORTH, R, H, P, V).reason, 'deep', kind);
    assert.equal(vaultProbe(logCourse(P.vaultMax * H + 0.3), AT, NORTH, R, H, P, V).reason, 'tall', kind);
    const g = groundOf(() => 10);
    g.addMound({ x: 0, z: -2.3, yaw: 0, s: 1, y: 10, g: moundGrid(box(0.15, 0.3, 1.2)) });
    assert.equal(vaultProbe(g, AT, NORTH, R, H, P, V).reason, 'narrow', kind);
  }
});

test('VAULT carries each fighter over a fallen log onto the ground beyond: Toaku vaults it, Dreadnought jumps it', () => {
  for (const kind of FIGHTERS) {
    const g = logCourse(1.4, 6, 3);
    const { f, tr, world } = bench(kind, g, { x: 0, z: 0, facing: NORTH });
    run(tr, world, 0.3, 0.5, NORTH);
    assert.equal(tr.avail.vault, true, `${kind}: VAULT lit before the log`);
    const modes = [];
    let top = -Infinity, chosen = null;
    run(tr, world, 4, 0.8, NORTH, { vault: true }, () => {
      top = Math.max(top, f.pos.y);
      if (modes[modes.length - 1] !== tr.mode) modes.push(tr.mode);
      // the plan it vaulted by (the probe is read again on the ground beyond: by then there is nothing ahead)
      if (!chosen && tr.mode === 'vault' && tr.dbg.vault) chosen = tr.dbg.vault.kind;
      return modes.includes('vault') && tr.mode === 'ground' && f.pos.z < -4.4 - f.radius;
    });
    assert.ok(modes.includes('vault'), `${kind}: ${modes.join('>')}`);
    assert.equal(tr.mode, 'ground', kind);
    assert.ok(f.pos.z < -4.4 - f.radius, `${kind}: beyond it (z ${f.pos.z.toFixed(2)})`);
    assert.ok(top >= 11.4, `${kind}: over its top (feet up to ${top.toFixed(2)})`);
    assert.equal(chosen, kind === 'dreadnought' ? 'leap' : 'vault', kind);
  }
});
