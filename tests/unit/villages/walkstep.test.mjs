// One step of the village walk audit (tools/villages/lib/walkstep.mjs): a body is walked the way the game walks one -
// a move of a sub-step at most, each from where the body is, held in the step's direction - so a wall that pushes it
// back is never crossed by one long move. (The first audit aimed each sub-step at a fixed point of the step's line:
// once pushed back, its next move was up to 1.4 m, through a house's wall into a room behind a shut door.)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { walkStep, hopStep } from '../../../tools/villages/lib/walkstep.mjs';
import { Ground } from '../../../src/js/world/ground.js';
import { moundGrid } from '../../../src/js/world/propsData.js';
import { makeWorld, walk } from '../world/fixture.mjs';

const SUB = 0.17;                  // the audit's sub-step (m): a sprinting fighter's move in a frame of the game, about

test('a step never asks the ground to move the body further than a sub-step, however a wall pushes it back', () => {
  // Arrange: a stand-in for the ground with a wall the body's middle cannot pass (x <= 0), which records each move asked
  const asked = [];
  const ground = {
    height: () => 0,
    resolve: (px, pz, nx, nz) => { asked.push(Math.hypot(nx - px, nz - pz)); return [Math.min(nx, 0), nz]; },
  };
  // Act: steps of every length from a body against the wall, held toward points beyond it
  for (const L of [0.5, 0.71, 1.0, 1.36, 2.0]) {
    for (const deg of [0, 20, 45, 70]) {
      const a = (deg * Math.PI) / 180;
      walkStep(ground, 0.75, -0.02, 0, 0, -0.02 + L * Math.cos(a), L * Math.sin(a));
    }
  }
  // Assert
  assert.ok(asked.length > 40, `${asked.length} moves asked`);
  const most = Math.max(...asked);
  assert.ok(most <= SUB + 1e-9, `the longest move asked of the ground was ${most.toFixed(3)} m (a sub-step is ${SUB} m)`);
});

test('a step held toward a thin wall stops at it or slides along it, and never ends beyond it', () => {
  // Arrange: the island flat at 0, a wall 0.35 m thick and 3 m high (a house's, as the import's columns hold it) along
  // z, its middle on x = 0; the house's floor beyond it is the ground's own, so nothing but the wall stops a body
  const g = new Ground(makeWorld(() => 0));
  g.dt = SUB / 6;
  const hx = 0.175, hz = 8, h = 3;
  const p = [[-hx, 0, -hz], [hx, 0, -hz], [hx, 0, hz], [-hx, 0, hz], [-hx, h, -hz], [hx, h, -hz], [hx, h, hz], [-hx, h, hz]];
  const t = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]];
  const parts = [{ material: 'stone', position: Float32Array.from(p.flat()), index: Uint32Array.from(t.flat()) }];
  g.addMound({ x: 0, z: 0, yaw: 0, s: 1, y: 0, g: moundGrid(parts, { cell: [0.25, 0.25] }), climb: false });
  const radius = 0.75;
  // where a body run straight at the wall for two seconds, as the game runs one (fixture.mjs walk), comes to rest
  const rest = [walk(g, { x: -3, z: 0 }, { x: 1, z: 0 }, 6, 2, radius, 30).x];
  assert.ok(rest[0] < -hx && rest[0] > -hx - radius - 0.3, `a body run at the wall rests against it (x ${rest[0].toFixed(2)})`);
  // Act: from there and from along it, steps of the lengths the audit takes, held toward points on the wall's far side
  const ends = [];
  for (const z0 of [-2, -1.3, -0.4, 0, 0.7, 1.6]) {
    for (const L of [0.5, 0.71, 1.0, 1.25, 1.5, 2.0]) {
      for (let deg = -70; deg <= 70; deg += 5) {
        const a = (deg * Math.PI) / 180, x0 = rest[0];
        const e = walkStep(g, radius, x0, z0, 0, x0 + L * Math.cos(a), z0 + L * Math.sin(a));
        ends.push({ z0, L, deg, x: e[0], z: e[1] });
      }
    }
  }
  // Assert: no body ends with its middle past the wall's (the house's side), nor in the wall
  const through = ends.filter((e) => e.x > -hx);
  assert.equal(through.length, 0, `${through.length} of ${ends.length} steps ended in or past the wall, e.g. ${JSON.stringify(through.slice(0, 3))}`);
});

// A hop (lib/walkstep.mjs hopStep): the audit's stand-in for a fighter's jump - the body moved as the game moves one in
// the air, its feet held `rise` m over the floor it left, then landed on the highest floor under it it can reach.
/** A box on the flat island at 0 (its middle at x = cx, z = 0; half sizes hx, hz; h m high), as the import's columns hold it. */
function boxGround(cx, hx, hz, h) {
  const g = new Ground(makeWorld(() => 0));
  g.dt = SUB / 6;
  const p = [[-hx, 0, -hz], [hx, 0, -hz], [hx, 0, hz], [-hx, 0, hz], [-hx, h, -hz], [hx, h, -hz], [hx, h, hz], [-hx, h, hz]];
  const t = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]];
  const parts = [{ material: 'stone', position: Float32Array.from(p.flat()), index: Uint32Array.from(t.flat()) }];
  g.addMound({ x: cx, z: 0, yaw: 0, s: 1, y: 0, g: moundGrid(parts, { cell: [0.25, 0.25] }), climb: false });
  return g;
}
const RISE = 1.0;                  // the hop's feet over the floor it left (m): about half Dreadnought's jump

test('a hop carries a body over a wall lower than its rise and a step, which a walk stops at', () => {
  // Arrange: a parapet's end 0.9 m high and 0.4 m thick across the way (higher than a step of 0.6 m)
  const g = boxGround(0, 0.2, 8, 0.9), radius = 0.9;
  // Act
  const walked = walkStep(g, radius, -1.5, 0, 0, 1.5, 0);
  const hopped = hopStep(g, radius, -1.5, 0, 0, RISE, 1.5, 0);
  // Assert: walked, the body stops short of the wall; hopped, it lands beyond it on the ground
  assert.ok(walked[0] < -0.2, `the walk ended at x ${walked[0].toFixed(2)}, in or past the wall`);
  assert.ok(hopped[0] > 0.2 + radius - 0.05, `the hop ended at x ${hopped[0].toFixed(2)}, not beyond the wall`);
  assert.ok(Math.abs(hopped[2]) < 0.05, `the hop landed at y ${hopped[2].toFixed(2)}, not on the ground`);
});

test('a hop lands on a ledge within its rise and a step, and its feet end on the ledge', () => {
  // Arrange: a ledge 1.4 m high from x = 0 to 6
  const g = boxGround(3, 3, 8, 1.4), radius = 0.9;
  // Act
  const hopped = hopStep(g, radius, -1.2, 0, 0, RISE, 1.0, 0);
  // Assert
  assert.ok(hopped[0] > 0.5, `the hop ended at x ${hopped[0].toFixed(2)}, short of the ledge`);
  assert.ok(Math.abs(hopped[2] - 1.4) < 0.05, `the hop landed at y ${hopped[2].toFixed(2)}, not on the ledge (1.4)`);
});

test('a hop held toward a wall higher than its rise and a step stops at it, and never ends in or beyond it', () => {
  // Arrange: a house's wall 2.0 m high and 0.35 m thick
  const hx = 0.175, g = boxGround(0, hx, 8, 2.0), radius = 0.75;
  // Act: hops of every length the audit takes, from beside the wall, toward points on its far side
  const ends = [];
  for (const z0 of [-1.3, 0, 0.7]) {
    for (const L of [0.5, 0.71, 1.0, 1.5]) {
      for (let deg = -60; deg <= 60; deg += 10) {
        const a = (deg * Math.PI) / 180, x0 = -hx - radius - 0.05;
        const e = hopStep(g, radius, x0, z0, 0, RISE, x0 + L * Math.cos(a), z0 + L * Math.sin(a));
        ends.push({ z0, L, deg, x: e[0], y: e[2] });
      }
    }
  }
  // Assert
  const through = ends.filter((e) => e.x > -hx || e.y > 0.05);
  assert.equal(through.length, 0, `${through.length} of ${ends.length} hops ended on, in or past the wall, e.g. ${JSON.stringify(through.slice(0, 3))}`);
});

test('a hop off a terrace comes down beside a wall pushed clear of it, never standing in it', () => {
  // Arrange: a terrace 3 m high (x -6 to -2) and, 2.5 m off its edge (room for the body between), a house's wall 2.5 m
  // high and 0.35 m thick: lower than a hop off the terrace clears, so the body passes over its top and comes down
  // beside it or beyond it
  const g = boxGround(-4, 2, 8, 3);
  const hx = 0.175, wx = 0.7, h = 2.5;
  const p = [[-hx, 0, -8], [hx, 0, -8], [hx, 0, 8], [-hx, 0, 8], [-hx, h, -8], [hx, h, -8], [hx, h, 8], [-hx, h, 8]];
  const t = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]];
  g.addMound({ x: wx, z: 0, yaw: 0, s: 1, y: 0, g: moundGrid([{ material: 'stone', position: Float32Array.from(p.flat()), index: Uint32Array.from(t.flat()) }], { cell: [0.25, 0.25] }), climb: false });
  const radius = 0.75;
  // Act: hops of many lengths off the terrace's edge toward the wall
  const bad = [];
  for (let L = 0.5; L <= 4.01; L += 0.1) {
    const e = hopStep(g, radius, -2.3, 0, 3, RISE, -2.3 + L, 0);
    // the ground's own push at its feet where it landed: a body standing clear of every wall is not moved
    const r = g.resolve(e[0], e[1], e[0], e[1], radius, e[2], e[2]);
    const moved = Math.hypot(r[0] - e[0], r[1] - e[1]);
    if (moved > 0.05) bad.push({ L: Number(L.toFixed(1)), x: Number(e[0].toFixed(2)), y: Number(e[2].toFixed(2)), pushed: Number(moved.toFixed(2)) });
  }
  // Assert
  assert.equal(bad.length, 0, `${bad.length} hops came down in a wall (the ground then pushes the body out, maybe through it): ${JSON.stringify(bad.slice(0, 4))}`);
});
