/**
 * What the roaming check of the whole island found (tools/matanui/roam.mjs), each on a small ground of its own: nothing
 * a fighter does beside a rock, in a cleft or under a lavafall may put him somewhere else in one frame.
 * Story: PARKOUR-0.62. Design: docs/TRAVERSAL_SYSTEM.md, "Tried all over the island"
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FLUID } from '../../../src/js/world/worldData.js';
import { bench, groundOf, run, DT } from './fixture.mjs';

const FIGHTERS = ['toaku', 'tahu', 'dreadnought'];
/** The most he moves in a frame beyond what his speed carries him (m). */
const JUMP = 0.35;

/** Run him and give back the largest move of one frame that his speed does not account for, across and up. */
function largest(b, seconds, mag = 0, yaw = 0) {
  const { f, tr, world } = b, p = f.pos, out = { across: 0, up: 0 };
  let x = p.x, y = p.y, z = p.z, v = Math.hypot(f.vel.x, f.vel.z);
  run(tr, world, seconds, mag, yaw, {}, () => {
    const now = Math.hypot(f.vel.x, f.vel.z);
    out.across = Math.max(out.across, Math.hypot(p.x - x, p.z - z) - Math.max(v, now) * DT);
    out.up = Math.max(out.up, p.y - y - Math.max(0, f.vel.y) * DT);
    x = p.x; y = p.y; z = p.z; v = now;
  });
  return out;
}

test('come down half into the side of a rock, he slides off it: neither thrown aside nor stood on its top', () => {
  for (const kind of FIGHTERS) {
    // Arrange: a rock 6 m high whose side is beside him, closer than he is wide
    const g = groundOf(() => 10);
    g.addObstacle({ shape: 'box', x: 5, z: 0, hx: 4, hz: 6, yaw: 0, y0: 9, y1: 16 });
    const b = bench(kind, g, { x: 0.6, z: 0, y: 13 });
    // Act
    const m = largest(b, 2);
    // Assert
    assert.ok(m.across < JUMP, `${kind}: ${m.across.toFixed(2)} m aside in a frame`);
    assert.ok(m.up < JUMP && b.f.pos.y < 10.6, `${kind}: up ${m.up.toFixed(2)} m, ends at ${b.f.pos.y.toFixed(2)}`);
    assert.ok(b.f.onGround && b.tr.mode === 'ground', `${kind}: standing beside it (${b.tr.mode})`);
  }
});

test('in the pool at the foot of a lavafall he is in the pool, not at the top of the fall', () => {
  for (const kind of FIGHTERS) {
    // Arrange: a pool at 10 m; the fall behind it, its lava's level 40 m up
    const bed = () => 9, g = groundOf(bed, { fluid: (x, z) => ({ kind: FLUID.LAVA, level: z > 3 ? 50 : 10 }) });
    const b = bench(kind, g, { x: 0, z: 0, y: 10 });
    // Act: on under the fall
    let top = -Infinity;
    run(b.tr, b.world, 3, 1, 0, {}, () => { top = Math.max(top, b.f.pos.y); });
    // Assert
    assert.ok(top < 13, `${kind}: never higher than a step out of the pool (${top.toFixed(1)} m)`);
  }
});
