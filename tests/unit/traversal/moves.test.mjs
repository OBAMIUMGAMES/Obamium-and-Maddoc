// VAULT and the slides (src/js/traversal/moves.js): VAULT goes over what the probe allows, by the move its height, its
// depth and his size ask for - and refuses what is too tall; at a run with nothing before him it is a ground slide;
// ground too steep to stand on is slid down in the slide's pose, no faster than its cap, into a run at the bottom.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../../../src/js/config.js';
import { buildRoutes } from '../../../src/js/traversal/routes.js';
import { bench, groundOf, run } from './fixture.mjs';

const S = CONFIG.traversal.slide;
const NORTH = Math.PI, EAST = Math.PI / 2;
const FIGHTERS = ['toaku', 'tahu', 'dreadnought'];
const prof = (kind) => ({ ...CONFIG.traversal.characters.default, ...CONFIG.traversal.characters[kind] });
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
  let top = -Infinity, kindOf = null, hands = null;
  run(tr, world, 3, 0.8, NORTH, { vault: true }, () => {
    top = Math.max(top, f.pos.y);
    if (tr.vault) kindOf = tr.vault.kind;
    if (tr.placed && tr.placed.plants.length) hands = tr.placed.plants.map((c) => c.X.y);
    if (modes[modes.length - 1] !== tr.mode) modes.push(tr.mode);
    return modes.includes('vault') && tr.mode === 'ground' && (kindOf === 'mantle' || f.pos.z < -d / 2 - f.radius);
  });
  return { f, tr, modes, top, kindOf, hands };
}

test('VAULT carries each fighter over a box he may vault, clearing its top, onto the ground beyond', () => {
  for (const kind of FIGHTERS) {
    const r = vaultAt(kind, 1.4, 1.2);
    assert.ok(r.modes.includes('vault'), `${kind}: ${r.modes.join('>')}`);
    assert.equal(r.tr.mode, 'ground', kind);
    assert.ok(r.f.pos.z < -0.6 - r.f.radius, `${kind}: beyond it (z ${r.f.pos.z.toFixed(2)})`);
    // (what bears him - his hands, a foot - set on its top; Dreadnought strides clean over it)
    if (r.kindOf === 'hurdle') assert.equal(kind, 'dreadnought'); else assert.ok(r.hands.every((y) => Math.abs(y - 11.4) < 0.02), `${kind}: borne on its top (${r.hands.map((y) => y.toFixed(2))})`);
  }
});

test('a narrow fence, a wall, a wide rock are each gone over by a move of their own', () => {
  const kinds = (kind, list) => list.map(([h, d]) => vaultAt(kind, h, d).kindOf);
  assert.deepEqual(kinds('toaku', [[0.8, 0.3], [1.4, 0.3], [1.4, 1.2], [1.8, 1.2], [1.4, 3.4]]), ['hurdle', 'speed', 'step', 'long', 'longer']);
  assert.deepEqual(kinds('dreadnought', [[1.4, 0.3], [2.2, 1.2], [1.4, 3.8]]), ['hurdle', 'step', 'longer']);
});

test('VAULT pulls him up onto what is too tall to go over but within his reach, and stands him on it', () => {
  for (const kind of FIGHTERS) {
    const h = 0.85 * CONFIG[kind].height;
    const r = vaultAt(kind, h, 5);
    assert.equal(r.kindOf, 'mantle', kind);
    assert.equal(r.tr.mode, 'ground', kind);
    assert.ok(Math.abs(r.f.pos.y - 10 - h) < 0.01, `${kind}: on its top (y ${r.f.pos.y.toFixed(2)})`);
  }
});

test('VAULT refuses a box too tall for the fighter: he stays before it', () => {
  for (const kind of FIGHTERS) {
    const tall = prof(kind).mantleMax * CONFIG[kind].height + 0.4;
    const r = vaultAt(kind, tall, 2.6);
    assert.equal(r.modes.includes('vault'), false, kind);
    assert.ok(r.f.pos.z > 1.3, `${kind}: still before it (z ${r.f.pos.z.toFixed(2)})`);
  }
});

test('VAULT at a run with nothing before him is a ground slide: it keeps his speed, loses it to the ground, ends in a run', () => {
  for (const kind of FIGHTERS) {
    const { f, tr, world } = bench(kind, groundOf(() => 10), { x: 0, z: 0, facing: NORTH });
    run(tr, world, 1.5, 1, NORTH, { sprint: true });
    const v0 = tr.speed, z0 = f.pos.z;
    let slid = 0, last = Infinity, fastest = 0;
    run(tr, world, 3, 1, NORTH, { vault: true }, () => {
      if (tr.mode === 'slide') { slid = z0 - f.pos.z; fastest = Math.max(fastest, tr.speed); last = tr.speed; }
      return slid > 0 && tr.mode === 'ground';
    });
    assert.equal(tr.mode, 'ground', kind);
    assert.ok(slid > 0.6 * CONFIG[kind].height && slid < 3 * CONFIG[kind].height, `${kind}: ${slid.toFixed(1)} m`);
    assert.ok(fastest <= v0 * S.push + 1e-6 && last < fastest, `${kind}: from ${fastest.toFixed(1)} down to ${last.toFixed(1)} m/s (he ran at ${v0.toFixed(1)})`);
  }
  // from a walk: nothing
  const { tr, world } = bench('toaku', groundOf(() => 10), { x: 0, z: 0, facing: NORTH });
  run(tr, world, 1, 0.4, NORTH);
  run(tr, world, 0.3, 0.4, NORTH, { vault: true });
  assert.equal(tr.mode, 'ground');
});

test('a slide goes under what stands on legs, low over the ground; standing, he is stopped by it', () => {
  for (const kind of FIGHTERS) {
    const H = CONFIG[kind].height, make = () => { const g = groundOf(() => 10); g.addObstacle({ shape: 'box', x: 0, z: -9, hx: 6, hz: 0.6, yaw: 0, y0: 10 + 0.55 * H, f0: 9, y1: 10 + H + 2, top: 10 + H + 2 }); return g; };
    const a = bench(kind, make(), { x: 0, z: 0, facing: NORTH });
    run(a.tr, a.world, 4, 1, NORTH, { sprint: true });
    assert.ok(a.f.pos.z > -8.4, `${kind}: stopped (z ${a.f.pos.z.toFixed(2)})`);
    const b = bench(kind, make(), { x: 0, z: 0, facing: NORTH });
    run(b.tr, b.world, 4, 1, NORTH, { sprint: true }, () => b.f.pos.z < -8.4 + CONFIG[kind].radius + 1.8);
    run(b.tr, b.world, 4, 1, NORTH, { vault: true }, () => b.tr.mode === 'ground');
    assert.ok(b.f.pos.z < -9.6, `${kind}: through under it (z ${b.f.pos.z.toFixed(2)}, ${b.tr.dbg.plan})`);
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

test('VAULT pressed early at a run is the vault he is running to, from any distance he covers in under a second', () => {
  const near = 0.15, press = [2, 3, 4, 5, 6, 7];                                // m from the wall when it is pressed
  for (const kind of FIGHTERS) for (const at of press) {
    const { g, routes } = box(1.4, 2 * near);
    const { f, tr, world } = bench(kind, g, { x: 0, z: 14, facing: NORTH }, { routes });
    run(tr, world, 5, 1, NORTH, {}, () => f.pos.z < near + at);
    let kindOf = null;
    run(tr, world, 4, 1, NORTH, { vault: true }, () => { if (tr.vault) kindOf = tr.vault.kind; return f.pos.z < -near - f.radius - 0.5; });
    assert.ok(kindOf && f.pos.z < -near, `${kind}, pressed ${at} m before it: ${kindOf || tr.dbg.plan}`);
  }
});
