// Ground impacts (src/js/groundImpact.js): CATACLYSM SLAM's shockwave deals damage by distance - full in its core,
// falling off by the metre to a floor at the edge, launching inside its launch band, throwing back beyond it, nothing
// past its radius; every map's ground has its own look (sand, stone), an unknown one falls back to sand.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../../../src/js/config.js';
import { shockwaveHit, shockwaveStrike, surfaceAt, surfaceLook } from '../../../src/js/groundImpact.js';

const S = CONFIG.dreadnought.sword.slam;

test('the shockwave deals full damage and launches in its core, less damage and a push-back further out, nothing beyond its radius', () => {
  const core = shockwaveHit(S, 0.5);
  assert.deepEqual([core.damage, core.launch, core.lift, core.knockback], [S.damage[0], true, S.launch.lift, S.launch.knockback]);
  const band = shockwaveHit(S, S.launchBand - 0.01);
  assert.ok(band.launch, 'still launched just inside the band');
  assert.equal(band.damage, Math.round(S.damage[0] - S.falloff * (S.launchBand - 0.01 - S.core)));
  const ring = shockwaveHit(S, S.launchBand + 1);
  assert.ok(!ring.launch && ring.lift === S.wave.lift, 'beyond the band: thrown back');
  assert.ok(ring.knockback < S.wave.knockback[0] && ring.knockback > S.wave.knockback[1], 'the push weakens outward');
  const edge = shockwaveHit(S, S.radius);
  assert.equal(edge.damage, S.damage[1], 'the edge: the floor damage');
  assert.equal(edge.knockback, S.wave.knockback[1]);
  assert.equal(shockwaveHit(S, S.radius + 0.01), null, 'past the radius: nothing');
});

test('a body is reached by its near side: a large one just outside the radius is still caught', () => {
  assert.equal(shockwaveHit(S, S.radius + 0.5, 0), null);
  assert.ok(shockwaveHit(S, S.radius + 0.5, 0.62), 'a Bohrok-sized body overlapping the edge');
});

test('the damage falls off monotonically with distance and never drops under the floor', () => {
  let prev = Infinity;
  for (let d = 0; d <= S.radius; d += 0.05) {
    const h = shockwaveHit(S, d);
    assert.ok(h.damage <= prev && h.damage >= S.damage[1], `at ${d.toFixed(2)} m: ${h.damage}`);
    prev = h.damage;
  }
});

test('the strike hits each body once, on the attacker\'s level only, times his damage multiplier, and forces a launch only in the core', () => {
  const hits = [];
  const body = (x, z, level = true) => ({ pos: { x, y: 0, z }, radius: 0.6, alive: true, targetable: true, level });
  const a = body(0, 0.5), b = body(3, 0), c = body(0, 3, false), d = body(9, 9);
  const world = {
    enemies: [a, b, c, d],
    map: { sameLevel: (p, q) => q === c.pos ? false : true },
    hitEnemy: (e, dmg, dx, dz, knock, lift, stun, heavy, opts) => hits.push({ e, dmg, launch: !!(opts && opts.forceLaunch), heavy }),
  };
  const self = { pos: { x: 0, y: 0, z: -4 }, facing: 0, dmgMul: 1.5 };
  const except = new Set();
  const n = shockwaveStrike(world, self, { x: 0, y: 0, z: 0 }, S, except);
  assert.equal(n, 2);
  assert.deepEqual(hits.map((h) => h.e), [a, b]);
  assert.equal(hits[0].dmg, Math.round(S.damage[0] * 1.5), 'WARLORD RAGE multiplies it');
  assert.ok(hits[0].launch && !hits[1].launch && hits.every((h) => h.heavy));
  assert.equal(shockwaveStrike(world, self, { x: 0, y: 0, z: 0 }, S, except), 0, 'once each');
});

test('each ground has its own impact look; a map without surfaces, or an unknown surface, is sand', () => {
  assert.equal(surfaceAt(null, 0, 0), 'sand');
  assert.equal(surfaceAt({}, 0, 0), 'sand');
  assert.equal(surfaceAt({ surfaceAt: () => 'stone' }, 0, 0), 'stone');
  assert.equal(surfaceAt({ surfaceAt: () => 'lava' }, 0, 0), 'sand');
  assert.notDeepEqual(surfaceLook('stone').dust.color, surfaceLook('sand').dust.color);
  assert.ok(surfaceLook('stone').sparks > 0 && surfaceLook('sand').sparks === 0, 'stone sparks, sand does not');
});

test('the shockwave strikes on the impact point\'s level and on the ground: not a body on another step, not one in the air', () => {
  const hits = [];
  const body = (x, y, z) => ({ pos: { x, y, z }, radius: 0.6, alive: true, targetable: true });
  const ground = body(1, 0, 0), air = body(-1, S.airHeight + 0.5, 0), step = body(0, 0, 2);
  const world = {
    enemies: [ground, air, step],
    // the impact landed on a lower step than his own: what counts is the impact's level (step's is another)
    map: { sameLevel: (a, b) => (a === step.pos || b === step.pos ? false : true) },
    hitEnemy: (e) => hits.push(e),
  };
  const self = { pos: { x: 0, y: 2.4, z: -4 }, facing: 0, dmgMul: 1 };
  shockwaveStrike(world, self, { x: 0, y: 0, z: 0 }, S, new Set());
  assert.deepEqual(hits, [ground], 'only the body on the ground at the impact\'s level');
});
