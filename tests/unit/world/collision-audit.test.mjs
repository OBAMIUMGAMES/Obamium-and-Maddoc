// The collision audit's measure of a placed prop (src/js/world/collisionAudit.js checkPlaced): its solid's outline
// against what is drawn at a body's height where it stands - seams between its pieces skipped, ground that rises to
// within stepOver of its top walked over, its model turned and sized as the instance is.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Drawn, checkPlaced } from '../../../src/js/world/collisionAudit.js';
import { propObstacles } from '../../../src/js/world/propsData.js';

/** A box from (-hx, 0, -hz) to (hx, h, hz) as triangles (nine numbers each), drawn in its own frame at size 1. */
function boxModel(hx, hz, h) {
  const c = [[-hx, 0, -hz], [hx, 0, -hz], [hx, 0, hz], [-hx, 0, hz], [-hx, h, -hz], [hx, h, -hz], [hx, h, hz], [-hx, h, hz]];
  const quads = [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]];
  const tri = [];
  for (const [a, b, d, e] of quads) for (const k of [a, b, d, a, d, e]) tri.push(...c[k]);
  const drawn = new Drawn(new Float32Array(tri), 1);
  drawn.top = h;
  return drawn;
}

const square = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
const FLAT = () => 0, NOWHERE = () => false;
const AT = { x: 0, z: 0, s: 1, yaw: 0, y: 0, top: 1.5, stepOver: 0.3 };

test('a solid that follows its drawn box has no open samples; one a metre wider stands off it all round', () => {
  // Arrange: a 2 x 2 m box 1.5 m tall on level ground
  const drawn = boxModel(1, 1, 1.5);
  // Act
  const fits = checkPlaced(drawn, [square(-1, -1, 1, 1)], AT, FLAT, NOWHERE);
  const wide = checkPlaced(drawn, [square(-2, -2, 2, 2)], AT, FLAT, NOWHERE);
  // Assert
  assert.ok(fits.n > 0);
  assert.equal(fits.open, 0);
  assert.equal(wide.open, wide.n, 'every sample a metre off the box');
  assert.ok(Math.abs(wide.max - Math.SQRT2) < 0.3, `the corners stand off by about 1.41 m (${wide.max.toFixed(2)})`);
});

test('the side two pieces share is a seam, not an edge: only the outline round both is sampled', () => {
  // Arrange: the same box, its solid in two halves
  const drawn = boxModel(1, 1, 1.5);
  // Act
  const whole = checkPlaced(drawn, [square(-1, -1, 1, 1)], AT, FLAT, NOWHERE);
  const halves = checkPlaced(drawn, [square(-1, -1, 0, 1), square(0, -1, 1, 1)], AT, FLAT, NOWHERE);
  // Assert
  assert.equal(halves.n, whole.n, 'as many samples as round the whole');
  assert.equal(halves.open, 0);
});

test('where the ground rises to within stepOver of its top no sample counts: a body walks over what is left of it', () => {
  // Arrange: the box's solid a metre too wide, the ground at 1.3 m (its top 1.5 m: feet stopped up to 1.2 m) or 1.0 m
  const drawn = boxModel(1, 1, 1.5), wide = [square(-2, -2, 2, 2)];
  // Act
  const buried = checkPlaced(drawn, wide, AT, () => 1.3, NOWHERE);
  const shoulder = checkPlaced(drawn, wide, AT, () => 1.0, NOWHERE);
  const nobody = checkPlaced(drawn, wide, AT, FLAT, () => true);
  // Assert
  assert.equal(buried.n, 0);
  assert.ok(shoulder.n > 0 && shoulder.open === shoulder.n, 'below that, the stand-off counts');
  assert.equal(nobody.n, 0, 'nor where no body stands');
});

test('a neighbour drawn beside the outline closes its gap', () => {
  // Arrange: the solid a metre too wide, something else drawn right there
  const drawn = boxModel(1, 1, 1.5);
  // Act
  const r = checkPlaced(drawn, [square(-2, -2, 2, 2)], AT, FLAT, NOWHERE, () => 0);
  // Assert
  assert.ok(r.n > 0);
  assert.equal(r.open, 0);
});

test('the model is turned and sized as the instance is: a long box turned 0.6 rad, twice its size, fits its own solid', () => {
  // Arrange: a 3 x 1 m box; its solid as props.js makes it for an instance at (10, 5), size 2, turned 0.6 rad
  const drawn = boxModel(1.5, 0.5, 1.5);
  const def = { collider: 1, parts: [square(-1.5, -0.5, 1.5, 0.5)] };
  const at = { x: 10, z: 5, s: 2, yaw: 0.6, y: 0, top: 1.5, stepOver: 0.3 };
  const pieces = propObstacles(def, at.x, at.z, at.s, at.yaw, 0, 1.5).map((o) => o.points);
  // Act
  const r = checkPlaced(drawn, pieces, at, FLAT, NOWHERE);
  const wrongTurn = checkPlaced(drawn, pieces, { ...at, yaw: -0.6 }, FLAT, NOWHERE);
  // Assert
  assert.ok(r.n > 0);
  assert.equal(r.open, 0);
  assert.ok(wrongTurn.open > 0, 'turned the other way, it would not fit');
});
