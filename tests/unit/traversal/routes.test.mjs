// The registered routes (src/js/traversal/routes.js): only what is registered can be climbed. A block is measured on
// the ground it stands on and made solid; its face and ledge are found only by a body before them, facing them,
// within reach, between their ends; a ladder hangs from its rim to the ground under it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildRoutes, segment, local, pointOn, angleDelta, blockFront, ladderFromRim, Routes } from '../../../src/js/traversal/routes.js';
import { TRAVERSAL_ROUTES, TRAVERSAL_TEST_ROUTES } from '../../../src/js/traversal/routesData.js';
import { groundOf, makeWorld } from './fixture.mjs';
import { walk } from '../world/fixture.mjs';
import { Ground } from '../../../src/js/world/ground.js';

const near = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= eps, `${msg || ''} ${a} vs ${b} (+-${eps})`);
const R = 0.9, REACH = 1.1, TOL = 1.0;
/** One wall (12 x 5 x 9 m, its face looking +z) on ground rising 0.1 m per m toward +x. */
function course(extra = {}) {
  const g = groundOf((x) => 10 + x * 0.1);
  const routes = buildRoutes(g, { routes: [{ id: 't', blocks: [{ id: 'wall', x: 0, z: 0, yaw: 0, w: 12, d: 5, h: 9, climb: true, ledge: true, ...extra }] }] });
  return { g, routes };
}

test('a segment gives each point its distance along and in front of it, and back', () => {
  const s = segment(-6, 2.5, 6, 2.5, 0);
  const l = local(s, 1, 4);
  near(l.s, 7, 1e-9, 'along');
  near(l.d, 1.5, 1e-9, 'in front');
  const p = pointOn(s, l.s, l.d);
  near(p.x, 1, 1e-9); near(p.z, 4, 1e-9);
  near(s.facing - s.yaw, Math.PI, 1e-12, 'a climber faces it');
  near(angleDelta(0.1, 2 * Math.PI - 0.1), 0.2, 1e-12, 'angles wrap');
});

test('a block stands on the lowest ground under it, its top its height above that', () => {
  const { routes } = course();
  const b = routes.blocks[0];
  near(b.base, 10 - 6 * 0.1, 1e-4, 'the low end of the slope under it');
  near(b.top, b.base + 9, 1e-9);
});

test('a block is solid: a body walking at it stops at its face, and its top can be stood on', () => {
  const { g, routes } = course();
  const b = routes.blocks[0];
  const end = walk(g, { x: 0, z: 9 }, { x: 0, z: -1 }, 6, 3, R);
  near(end.z, 2.5 + R, 0.05, 'stopped against the face');
  near(g.height(0, 0, b.top + 0.1), b.top, 1e-6, 'its top is ground');
  assert.ok(g.standable(0, 0, R, b.top + 0.3), 'and a body fits on it');
});

test('a climbable face and its ledge are registered along the block front', () => {
  const { routes } = course();
  assert.equal(routes.faces.length, 1);
  assert.equal(routes.ledges.length, 1);
  const f = routes.faces[0], l = routes.ledges[0];
  const fr = blockFront(routes.blocks[0]);
  near(f.ax, fr.ax, 1e-9); near(f.bx, fr.bx, 1e-9); near(f.az, 2.5, 1e-9);
  assert.equal(f.ledge, l, 'the face knows the ledge at its top');
  near(l.y, routes.blocks[0].top, 1e-9);
});

test('a block without climb or ledge registers nothing to climb', () => {
  const { routes } = course({ climb: false, ledge: false });
  assert.equal(routes.faces.length + routes.ledges.length, 0);
});

test('a face is found only by a body in front of it, facing it, within reach and no farther than a step past its ends', () => {
  const { routes } = course();
  const y = routes.blocks[0].base;
  const before = 2.5 + R + 0.5;
  assert.ok(routes.faceAhead(0, before, y, Math.PI, R, REACH, TOL), 'before it, facing it');
  assert.equal(routes.faceAhead(0, before, y, 0, R, REACH, TOL), null, 'its back to it');
  assert.equal(routes.faceAhead(0, 2.5 + R + REACH + 0.3, y, Math.PI, R, REACH, TOL), null, 'out of reach');
  const len = routes.faceAhead(0, before, y, Math.PI, R, REACH, TOL).face.len, edge = routes.faceAhead(len / 2 + 0.6, before, y, Math.PI, R, REACH, TOL);
  assert.ok(edge && edge.s >= R * 0.5 - 1e-6 && edge.s <= len - R * 0.5 + 1e-6, 'a step past its end: held at the end, inside the face');
  assert.equal(routes.faceAhead(len / 2 + 2.5, before, y, Math.PI, R, REACH, TOL), null, 'well past its end');
  assert.equal(routes.faceAhead(0, before, y + 20, Math.PI, R, REACH, TOL), null, 'above its top');
});

test('a ledge is found only within the height window asked for, nearest to the height wanted', () => {
  const { routes } = course();
  const L = routes.ledges[0], z = 2.5 + R;
  const hit = routes.ledgeAhead(0, z, L.y - 3, Math.PI, R, REACH, TOL, 2, 4);
  assert.ok(hit && hit.ledge === L, 'within the window');
  assert.equal(routes.ledgeAhead(0, z, L.y - 6, Math.PI, R, REACH, TOL, 2, 4), null, 'too high above the feet');
  assert.equal(routes.ledgeAhead(0, z, L.y - 1, Math.PI, R, REACH, TOL, 2, 4), null, 'too low');
});

test('standing on top at the edge, looking out over it, finds the ledge below the feet', () => {
  const { routes } = course();
  const L = routes.ledges[0];
  assert.ok(routes.ledgeBelowFeet(0, 2.5 - 0.4, L.y, 0, R, 0.9, TOL), 'at the edge, facing out');
  assert.equal(routes.ledgeBelowFeet(0, 2.5 - 0.4, L.y, Math.PI, R, 0.9, TOL), null, 'facing in');
});

test('a ladder hung from a rim reaches the ground under it, and is found at its foot and at its top', () => {
  const g = groundOf(() => 2);
  const lad = ladderFromRim(g, { rim: [0, 0], top: 12, facing: Math.PI, hang: 0.2, exitIn: 1.5 });
  near(lad.foot.y, 2, 1e-6, 'its foot on the ground');
  near(lad.foot.z, 0.2, 1e-9, 'hanging off the rim toward the climber');
  near(lad.exit.z, -1.5, 1e-9, 'the way out inside the rim');
  const r = new Routes();
  r.addLadder({ ...lad, id: 'l' });
  const foot = r.ladderAt(0, 1.2, 2, Math.PI, 1.4, 1.1);
  assert.ok(foot && foot.end === 'foot', 'at its foot, facing it');
  const top = r.ladderAt(0, -1.5, 12, 0, 1.4, 1.1);
  assert.ok(top && top.end === 'top', 'at its top, facing away from it');
  assert.equal(r.ladderAt(0, 1.2, 2, 0, 1.4, 1.1), null, 'its back to it');
  assert.equal(ladderFromRim(g, { rim: [0, 0], top: 3, facing: 0 }), null, 'a rim too low to need a ladder');
});

test('a question looks only at the cells around the body, never the whole island', () => {
  const r = new Routes(16);
  for (let i = 0; i < 50; i++) r.addLedge({ id: `l${i}`, a: [i * 100, 0], b: [i * 100 + 4, 0], y: 5, yaw: 0 });
  const seen = r.near(0, 0, 4);
  assert.equal(seen.length, 1);
  assert.equal(seen[0].id, 'l0');
});

test('the trial courses register only as the developer test area; Le-Koro\'s climb always', () => {
  // a flat island wide enough for every course: what is registered, not where the ground lies
  const g = new Ground(makeWorld(() => 5, { grid: { nx: 161, nz: 161, x0: -1000, z0: -1400, cell: 16 } }));
  const normal = buildRoutes(g, TRAVERSAL_ROUTES);
  assert.deepEqual(normal.faces.map((f) => f.id), ['le_climb:face'], 'nothing of the test area in normal play: only the great tree\'s climb');
  assert.equal(normal.ledges.length + normal.vaults.length + normal.ladders.length, 1, 'its landing\'s edge');
  const g2 = new Ground(makeWorld(() => 5, { grid: { nx: 161, nz: 161, x0: -1000, z0: -1400, cell: 16 } }));
  const test = buildRoutes(g2, { routes: [...TRAVERSAL_ROUTES.routes, ...TRAVERSAL_TEST_ROUTES.routes] });
  assert.deepEqual(test.faces.map((f) => f.id).sort(), ['ko_wall:face', 'le_climb:face', 'le_wall:face', 'po_wall:face']);
  assert.equal(test.ledges.length, 6, 'three walls, two steps and the great tree\'s landing');
  assert.deepEqual([...new Set(test.blocks.map((b) => b.route))].sort(), ['ko_wahi', 'le_koro', 'le_wahi', 'po_wahi']);
  assert.equal(test.vaults.length, 3);
});
