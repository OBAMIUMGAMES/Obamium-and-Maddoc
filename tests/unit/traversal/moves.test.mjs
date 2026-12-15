// VAULT and the slope slide (src/js/traversal/moves.js): VAULT goes over what the probe allows - a vault for a
// waist-high box, a jump over a low one - and refuses what is too tall; ground too steep to stand on is slid down in
// the slide's pose, no faster than its cap, into a run at the bottom.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../../../src/js/config.js';
import { buildRoutes } from '../../../src/js/traversal/routes.js';
import { bench, groundOf, run } from './fixture.mjs';

const S = CONFIG.traversal.slide;
const NORTH = Math.PI, EAST = Math.PI / 2;
const FIGHTERS = ['toaku', 'tahu', 'dreadnought'];
/** A course's box (registered as a vault, solid) `h` m tall and `d` deep, its near side at z = d / 2, on flat ground. */
function box(h, d) {
  const g = groundOf(() => 10);
  const routes = buildRoutes(g, { routes: [{ id: 'v', vaults: [{ id: 'box', x: 0, z: 0, yaw: 0, w: 3, d, h }] }] });
  return { g, routes };
}
/** Walk at the box from 4.5 m off with VAULT pressed: the modes he goes through and the highest his feet went. */
function vaultAt(kind, h, d) {
  const { g, routes } = box(h, d);
  const { f, tr, world } = bench(kind, g, { x: 0, z: 4.5, facing: NORTH }, { routes });
  run(tr, world, 0.3, 0.5, NORTH);
  const modes = [];
  let top = -Infinity;
  run(tr, world, 3, 0.8, NORTH, { vault: true }, () => {
    top = Math.max(top, f.pos.y);
    if (modes[modes.length - 1] !== tr.mode) modes.push(tr.mode);
    return modes.includes('vault') && tr.mode === 'ground' && f.pos.z < -d / 2 - f.radius;
  });
  return { f, tr, modes, top };
}

test('VAULT carries each fighter over a box he may vault, clearing its top, onto the ground beyond', () => {
  for (const kind of FIGHTERS) {
    const r = vaultAt(kind, 1.4, 1.2);
    assert.ok(r.modes.includes('vault'), `${kind}: ${r.modes.join('>')}`);
    assert.equal(r.tr.mode, 'ground', kind);
    assert.ok(r.f.pos.z < -0.6 - r.f.radius, `${kind}: beyond it (z ${r.f.pos.z.toFixed(2)})`);
    assert.ok(r.top >= 11.4, `${kind}: over its top (feet up to ${r.top.toFixed(2)})`);
  }
});

test('a low box is jumped over rather than vaulted', () => {
  const r = vaultAt('toaku', 0.8, 2.4);
  assert.equal(r.tr.dbg.vault.kind, 'leap');
  assert.ok(r.f.pos.z < -1.2 - r.f.radius);
});

test('VAULT refuses a box too tall for the fighter: he stays before it', () => {
  for (const kind of FIGHTERS) {
    const tall = CONFIG.traversal.characters[kind].vaultMax * CONFIG[kind].height + 0.4;
    const r = vaultAt(kind, tall, 1.4);
    assert.equal(r.modes.includes('vault'), false, kind);
    assert.ok(r.f.pos.z > 0.7, `${kind}: still before it (z ${r.f.pos.z.toFixed(2)})`);
  }
});

test('ground too steep to stand on is slid down, never faster than the cap, into a run at the bottom', () => {
  for (const kind of FIGHTERS) {
    // rise over run 1.6 down toward +x, flat from x = 10
    const g = groundOf((x) => (x < 10 ? 10 + (10 - x) * 1.6 : 10));
    const { f, tr, world } = bench(kind, g, { x: -10, z: 0, facing: EAST });
    const modes = [];
    let fastest = 0;
    run(tr, world, 8, 0, 0, {}, () => {
      fastest = Math.max(fastest, Math.hypot(f.vel.x, f.vel.z));
      if (modes[modes.length - 1] !== tr.mode) modes.push(tr.mode);
      return modes.length > 1 && tr.mode === 'ground';
    });
    assert.deepEqual(modes, ['slide', 'ground'], kind);
    assert.ok(fastest <= S.maxSpeed + 1e-6, `${kind}: ${fastest.toFixed(2)} m/s at most`);
    assert.ok(f.pos.x > 10 && f.onGround, `${kind}: at the bottom (x ${f.pos.x.toFixed(2)})`);
  }
});

test('gentle ground is not slid down', () => {
  const g = groundOf((x) => 10 - x * (S.enter - 0.3));
  const { tr, world } = bench('toaku', g, { x: 0, z: 0 });
  const seen = new Set();
  run(tr, world, 2, 0, 0, {}, () => { seen.add(tr.mode); });
  assert.deepEqual([...seen], ['ground']);
});
