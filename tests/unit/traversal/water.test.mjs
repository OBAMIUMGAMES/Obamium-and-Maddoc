// Water (src/js/traversal/swimming.js): deep water is swum, never a wall - the sword put away while he swims; a beach
// is waded out of; CLIMB pulls him out onto a pad or a bank a little over the surface, his head kept out of the
// water; running off an edge over deep water dives, automatically (there is no DIVE button).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../../../src/js/config.js';
import { FLUID } from '../../../src/js/world/worldData.js';
import { bench, groundOf, run } from './fixture.mjs';

const W = CONFIG.traversal.water;
const EAST = Math.PI / 2, WEST = -Math.PI / 2;
const FIGHTERS = ['toaku', 'tahu', 'dreadnought'];
/** A beach: the sand falling 1 m every 4 m toward +x into the sea (level 0). */
const beach = () => groundOf((x) => -x * 0.25, { fluid: (x, z, h) => (h < 0 ? { kind: FLUID.SEA, level: 0 } : null) });
/** Deep water (level 0 over a bed at -6) and a pad 0.6 m over it from x = 4 on (a deck, as Ga-Koro's are). */
function pond() {
  const g = groundOf(() => -6, { fluid: () => ({ kind: FLUID.WATER, level: 0 }) });
  g.addDeck({ shape: 'box', x: 10, z: 0, hx: 6, hz: 10, yaw: 0, top: 0.6 });
  return g;
}
/** A bank 3 m over deep water (x < 0), the water 8 m deep beyond it. */
const bank = () => groundOf((x) => (x < 0 ? 3 : -8), { fluid: (x, z, h) => (h < 0 ? { kind: FLUID.WATER, level: 0 } : null) });

test('walking into deep water he swims on - no wall at the wade depth - with the sword put away, and wades back out', () => {
  for (const kind of FIGHTERS) {
    const { f, tr, world } = bench(kind, beach(), { x: -8, z: 0, facing: EAST });
    f.weapon = { prop: { visible: true } };
    let hidden = true;
    run(tr, world, 8, 1, EAST, {}, () => { if (tr.mode === 'swim' && f.weapon.prop.visible) hidden = false; return tr.mode === 'swim' && f.pos.x > 14; });
    assert.equal(tr.mode, 'swim', kind);
    assert.ok(f.pos.x > CONFIG.matanui.ground.wade / 0.25 + 8, `${kind}: well past the wade depth (x ${f.pos.x.toFixed(2)})`);
    assert.ok(hidden, `${kind}: no sword in a swimmer's hands`);
    run(tr, world, 10, 1, WEST, {}, () => tr.mode === 'ground' && f.pos.x < 0);
    assert.equal(tr.mode, 'ground', `${kind}: on his feet again`);
    assert.ok(f.onGround && f.pos.x < 0, `${kind}: on the sand (x ${f.pos.x.toFixed(2)})`);
    assert.equal(f.weapon.prop.visible, true, `${kind}: the sword back in hand`);
  }
});

test('CLIMB is lit facing a pad within reach, and dark facing open water', () => {
  const { tr, world } = bench('toaku', pond(), { x: 2.2, z: 0, y: -0.4, facing: EAST });
  run(tr, world, 0.5);
  assert.equal(tr.mode, 'swim');
  assert.equal(tr.avail.climb, true, 'the pad ahead');
  run(tr, world, 2, 1, WEST, {}, () => Math.abs(tr.f.facing - WEST) < 0.05);
  run(tr, world, 0.3);
  assert.equal(tr.avail.climb, false, 'nothing ahead');
});

test('CLIMB pulls a swimmer out onto a low pad with his head kept out of the water, and stands him on it', () => {
  for (const kind of FIGHTERS) {
    const { f, tr, world } = bench(kind, pond(), { x: 0, z: 0, y: -0.4, facing: EAST });
    run(tr, world, 4, 1, EAST, {}, () => tr.avail.climb);
    assert.equal(tr.avail.climb, true, `${kind}: at the pad`);
    // his head stands exitHead H over his feet: they never go deeper than to keep it exitAir m over the surface
    const lowest = W.exitAir - W.exitHead * f.height;
    let deepest = Infinity, modes = [];
    run(tr, world, 5, 0, EAST, { climb: true }, () => {
      if (modes[modes.length - 1] !== tr.mode) modes.push(tr.mode);
      if (tr.mode === 'ease' || tr.mode === 'mantle') deepest = Math.min(deepest, f.pos.y);
      return modes.length > 2 && tr.mode === 'ground';
    });
    assert.deepEqual(modes, ['ease', 'mantle', 'ground'], kind);
    assert.ok(deepest >= lowest - 1e-6, `${kind}: his feet down to ${deepest.toFixed(2)}, never below ${lowest.toFixed(2)}`);
    assert.ok(Math.abs(f.pos.y - 0.6) < 1e-6 && f.pos.x > 4, `${kind}: standing on the pad (${f.pos.x.toFixed(2)}, ${f.pos.y.toFixed(2)})`);
  }
});

test('a plant on the pad a little way in from its edge, clear of where the pull-up leaves him, does not stop it - Dreadnought too', () => {
  // (as on Ga-Koro's pads: small props stand a metre or two in from the rim, beside the way up)
  const post = { x: 6, z: 1.25, r: 0.4 };
  for (const kind of FIGHTERS) {
    const g = pond();
    g.addObstacle({ shape: 'circle', x: post.x, z: post.z, r: post.r, y0: 0.6, y1: 1.8 });
    const { f, tr, world } = bench(kind, g, { x: 0, z: 0, y: -0.4, facing: EAST });
    run(tr, world, 4, 1, EAST, {}, () => tr.avail.climb);
    assert.equal(tr.avail.climb, true, `${kind}: CLIMB lit at the pad`);
    const modes = [];
    run(tr, world, 5, 0, EAST, { climb: true }, () => { if (modes[modes.length - 1] !== tr.mode) modes.push(tr.mode); return modes.length > 2 && tr.mode === 'ground'; });
    assert.deepEqual(modes, ['ease', 'mantle', 'ground'], kind);
    assert.ok(Math.abs(f.pos.y - 0.6) < 1e-6 && f.pos.x > 4, `${kind}: standing on the pad (${f.pos.x.toFixed(2)}, ${f.pos.y.toFixed(2)})`);
    assert.ok(Math.hypot(f.pos.x - post.x, f.pos.z - post.z) >= tr.R + post.r - 1e-6, `${kind}: not inside the plant`);
  }
});

test('a post standing where the pull-up would leave him: he comes out beside it, where he fits, and stays on the pad - Dreadnought too', () => {
  // (as at Ga-Koro: a hut's post a little in from a pad's rim. Stood up against it, the ground would push him out of it
  // - back over the edge, into the water - so the way out is the nearest place along the edge where he fits)
  const post = { x: 5, z: 1, r: 0.3 };
  for (const kind of FIGHTERS) {
    const g = pond();
    g.addObstacle({ shape: 'circle', x: post.x, z: post.z, r: post.r, y0: -6, y1: 3.6 });
    const { f, tr, world } = bench(kind, g, { x: 0, z: 0, y: -0.4, facing: EAST });
    run(tr, world, 4, 1, EAST, {}, () => tr.avail.climb);
    assert.equal(tr.avail.climb, true, `${kind}: CLIMB lit at the pad`);
    const modes = [];
    const see = () => { if (modes[modes.length - 1] !== tr.mode) modes.push(tr.mode); };
    run(tr, world, 5, 0, EAST, { climb: true }, () => { see(); return modes.length > 2 && tr.mode === 'ground'; });
    run(tr, world, 1, 0, EAST, {}, see);
    assert.deepEqual(modes, ['ease', 'mantle', 'ground'], `${kind}: out, and still on the pad a second later`);
    assert.ok(Math.abs(f.pos.y - 0.6) < 1e-6 && f.pos.x > 4, `${kind}: standing on the pad (${f.pos.x.toFixed(2)}, ${f.pos.y.toFixed(2)})`);
    assert.ok(Math.hypot(f.pos.x - post.x, f.pos.z - post.z) >= tr.R + post.r - 1e-6, `${kind}: not inside the post`);
  }
});

test('running off a bank toward deep water dives in and swims up, unhurt', () => {
  for (const kind of FIGHTERS) {
    const { f, tr, world } = bench(kind, bank(), { x: -12, z: 0, facing: EAST });
    const modes = [];
    run(tr, world, 6, 1, EAST, {}, () => { if (modes[modes.length - 1] !== tr.mode) modes.push(tr.mode); return tr.mode === 'swim'; });
    assert.deepEqual(modes, ['ground', 'dive', 'swim'], kind);
    assert.equal(f.hp, f.maxHp, `${kind}: no fall damage`);
  }
});

test('walking slowly off the same bank does not dive: he drops in feet first', () => {
  const { tr, world } = bench('toaku', bank(), { x: -3, z: 0, facing: EAST });
  const modes = new Set();
  run(tr, world, 6, 0.3, EAST, {}, () => { modes.add(tr.mode); return tr.mode === 'swim'; });
  assert.equal(modes.has('dive'), false);
  assert.equal(tr.mode, 'swim');
});

test('in a fight, deep water still takes him: the fighter swims rather than walking on the bottom', () => {
  const { f, tr, world } = bench('dreadnought', pond(), { x: 0, z: 0, y: -0.4 });
  tr.explore = false;
  run(tr, world, 0.5);
  assert.equal(tr.active, true);
  assert.equal(tr.mode, 'swim');
  assert.equal(f.state, 'trav');
});
