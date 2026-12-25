// The traversal's questions of the ground (src/js/traversal/probes.js): what VAULT finds ahead and whether it may vault
// it, jump over it or must refuse; where the automatic dive may happen (never off a beach, never into lava or
// shallows); whether a landing roll has room; the way out of the water ahead of a swimmer.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../../../src/js/config.js';
import { FLUID } from '../../../src/js/world/worldData.js';
import { vaultProbe, diveProbe, rollClear, edgeAhead, slopeAt, rayThrough } from '../../../src/js/traversal/probes.js';
import { groundOf } from './fixture.mjs';

const T = CONFIG.traversal, V = T.vault, D = T.water.dive, G = CONFIG.arena.gravity;
const H = CONFIG.toaku.height, R = CONFIG.toaku.radius;
const PROF = { ...T.characters.default, ...T.characters.toaku };
const near = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= eps, `${msg || ''} ${a} vs ${b} (+-${eps})`);
const NORTH = Math.PI;      // facing -z

/** Flat ground at 10 with one box obstacle 3 m wide, `d` deep, `h` tall, its near side 2 m north of the origin. */
function boxAhead(h, d, opts = {}) {
  const g = groundOf(() => 10, opts.fluid ? { fluid: opts.fluid } : {});
  g.addObstacle({ shape: 'box', x: 0, z: -2 - d / 2, hx: 1.5, hz: d / 2, yaw: 0, y0: 9, y1: 10 + h, top: 10 + h });
  return g;
}
const at = { x: 0, y: 10, z: 0 };

test('a ray finds where it enters and leaves a box, and misses one beside it', () => {
  const o = { shape: 'box', x: 0, z: -3, hx: 1, hz: 1, cos: 1, sin: 0 };
  const r = rayThrough(o, 0, 0, 0, -1);
  near(r.tIn, 2, 1e-9); near(r.tOut, 4, 1e-9); near(r.cos, 1, 1e-9, 'head on');
  assert.equal(rayThrough(o, 3, 0, 0, -1), null);
});

test('what stands ahead is measured - near side, height, depth - and named by the move it asks for', () => {
  const at0 = (h, d) => vaultProbe(boxAhead(h, d), at, NORTH, R, H, PROF, V);
  const p = at0(0.42 * H, 1.2);
  assert.ok(p.ok, p.reason);
  near(p.near, 2, 0.05, 'its near side');
  near(p.h, 0.42 * H, 0.02, 'its height');
  near(p.depth, 1.2, 0.1, 'its depth');
  assert.ok(p.land.z < -3.2, 'landing beyond it');
  assert.deepEqual([[0.22, 0.3], [0.4, 0.3], [0.4, 1.2], [0.5, 1.2], [0.4, 3.4], [0.8, 0.4]].map(([k, d]) => at0(k * H, d).kind), ['hurdle', 'speed', 'step', 'long', 'longer', 'over']);
});

test('VAULT refuses what is too tall or too deep, sees nothing in a step or out of reach', () => {
  assert.equal(vaultProbe(boxAhead((PROF.vaultMax + 0.05) * H, 2), at, NORTH, R, H, PROF, V).reason, 'tall');
  assert.equal(vaultProbe(boxAhead(0.42 * H, PROF.vaultDepth + 0.5), at, NORTH, R, H, PROF, V).reason, 'deep');
  assert.ok(!vaultProbe(boxAhead(0.3, 1.2), at, NORTH, R, H, PROF, V)?.ok, 'a step is walked onto');
  assert.equal(vaultProbe(boxAhead(0.42 * H, 1.2), { x: 0, y: 10, z: R + V.probe + 1 }, NORTH, R, H, PROF, V), null);
});

test('the same box is found from anywhere before it and at any angle a player comes at it by - never here yes, there no', () => {
  // the owner: the button lit and went out as he walked up to a thing
  const g = boxAhead(0.42 * H, 1.2), bad = [];
  for (let z = -1.0 + 0; z <= 0.4; z += 0.1) for (const x of [-0.9, -0.4, 0, 0.4, 0.9]) for (const a of [-0.35, -0.15, 0, 0.15, 0.35]) {
    const p = vaultProbe(g, { x, y: 10, z }, NORTH + a, R, H, PROF, V);
    if (!p || !p.ok) bad.push(`x ${x} z ${z.toFixed(1)} a ${a}: ${p ? p.reason : 'nothing'}`);
  }
  assert.deepEqual(bad, []);
});

test('VAULT refuses a landing in lava or deep water beyond the obstacle', () => {
  for (const [kind, level] of [[FLUID.LAVA, 10.2], [FLUID.WATER, 12.5]]) {
    const pool = (x, z) => (z < -3.4 && z > -12 ? { kind, level } : null);
    const p = vaultProbe(boxAhead(0.42 * H, 1.2, { fluid: pool }), at, NORTH, R, H, PROF, V);
    assert.equal(p.ok, false, `kind ${kind}`);
    assert.equal(p.reason, 'danger', `kind ${kind}`);
  }
});

test('VAULT refuses a box met side-on beyond the turn allowed', () => {
  const p = vaultProbe(boxAhead(0.42 * H, 1.2), at, NORTH + V.face + 0.55, R, H, PROF, V);
  assert.ok(!p || !p.ok, 'not vaulted at a slant');
});

/** Ground at `bank` m for x < 0, then water of level 0 over a bed at `bed` m. */
const shore = (bank, bed, kind = FLUID.WATER) => groundOf((x) => (x < 0 ? bank : bed), { fluid: (x, z, h) => (h < 0 ? { kind, level: 0 } : null) });
const EAST = Math.PI / 2;

test('running off a bank over deep water plans a dive that enters the water beyond the edge', () => {
  const d = diveProbe(shore(3, -8), { x: -2, y: 3, z: 0 }, EAST, 7, R, PROF.diveDepth, D, G, D.hop);
  assert.ok(d, 'a dive');
  near(d.level, 0, 1e-9);
  near(d.drop, 3, 1e-9);
  assert.ok(d.edge.x > -2 && d.edge.x <= 0.5, `the edge ahead (${d.edge.x})`);
  assert.ok(d.entry.x > d.edge.x, 'entering beyond it');
});

test('no dive off a beach, into shallow water, into lava or at a walk', () => {
  assert.equal(diveProbe(shore(0.2, -8), { x: -2, y: 0.2, z: 0 }, EAST, 7, R, PROF.diveDepth, D, G, D.hop), null, 'a bank too low over the water');
  assert.equal(diveProbe(shore(3, -1), { x: -2, y: 3, z: 0 }, EAST, 7, R, PROF.diveDepth, D, G, D.hop), null, 'too shallow');
  assert.equal(diveProbe(shore(3, -8, FLUID.LAVA), { x: -2, y: 3, z: 0 }, EAST, 7, R, PROF.diveDepth, D, G, D.hop), null, 'lava');
  assert.equal(diveProbe(shore(3, -8), { x: -2, y: 3, z: 0 }, EAST, D.speed - 0.5, R, PROF.diveDepth, D, G, D.hop), null, 'too slow');
});

test('a roll needs level, dry ground ahead for its whole length', () => {
  const flat = groundOf(() => 10);
  assert.equal(rollClear(flat, 0, 0, 10, 0, -1, 4, R, R + 0.35), true);
  const edge = groundOf((x, z) => (z < -3 ? 4 : 10));
  assert.equal(rollClear(edge, 0, 0, 10, 0, -1, 4, R, R + 0.35), false, 'an edge within it');
  const lava = groundOf(() => 10, { fluid: (x, z) => (z < -2 ? { kind: FLUID.LAVA, level: 10.2 } : null) });
  assert.equal(rollClear(lava, 0, 0, 10, 0, -1, 4, R, R + 0.35), false, 'lava within it');
});

test('a swimmer finds a way out onto a pad a little over the water, not onto a wall', () => {
  const pad = (top) => { const g = groundOf(() => -6, { fluid: () => ({ kind: FLUID.WATER, level: 0 }) }); g.addDeck({ shape: 'box', x: 10, z: 0, hx: 6, hz: 10, yaw: 0, top }); return g; };
  const e = edgeAhead(pad(0.6), 3, 0, 0, EAST, R, 1.4, 0.2, 0.5 * H);
  assert.ok(e, 'the pad');
  near(e.x, 4, 0.05, 'its edge');
  near(e.y, 0.6, 1e-9);
  near(e.nx, -1, 1e-9, 'its normal toward the swimmer');
  assert.equal(edgeAhead(pad(0.5 * H + 0.5), 3, 0, 0, EAST, R, 1.4, 0.2, 0.5 * H), null, 'too high over the water');
  assert.equal(edgeAhead(pad(0.6), 3, 0, 0, -EAST, R, 1.4, 0.2, 0.5 * H), null, 'behind him');
});

test('the slope is its rise over run, pointing downhill', () => {
  const s = slopeAt(groundOf((x) => 10 - x * 0.8), 0, 0);
  near(s.s, 0.8, 1e-6);
  near(s.dx, 1, 1e-6, 'downhill: +x');
});
