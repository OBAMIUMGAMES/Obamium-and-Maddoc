// tools/villages/lib/falls.mjs: a source's lava fall (a strip of quads on its texture) welded into its grid, made
// finer and thick, laid out in metres; and its foot where it crosses the lake.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fallGrid, refineFall, looseLayout, fallFoot } from '../../../tools/villages/lib/falls.mjs';

/**
 * A strip as a source models one: `cols` x `rows` quads, each with its own four vertices (nothing shared), u across
 * 0..1, v from 1 at the top down; a flat sheet hanging in the x-y plane at z = 0, `width` m wide, `drop` m tall.
 */
function strip(cols, rows, width, drop, top = 20) {
  const position = [], uv = [], index = [];
  const P = (a, b) => [(a / cols) * width, top - (b / rows) * drop, 0];
  const T = (a, b) => [a / cols, 1 - b / rows];
  for (let b = 0; b < rows; b++) for (let a = 0; a < cols; a++) {
    const v0 = position.length / 3;
    for (const [i, k] of [[a, b], [a + 1, b], [a + 1, b + 1], [a, b + 1]]) { position.push(...P(i, k)); uv.push(...T(i, k)); }
    index.push(v0, v0 + 1, v0 + 2, v0, v0 + 2, v0 + 3);
  }
  return { position: Float32Array.from(position), uv: Float32Array.from(uv), index: Uint32Array.from(index) };
}

test('a strip of separate quads is welded into the grid its texture coordinates make, the lip first', () => {
  const s = strip(4, 3, 8, 30);
  const g = fallGrid(s);
  assert.ok(g);
  assert.deepEqual(g.us.map((u) => +u.toFixed(3)), [0, 0.25, 0.5, 0.75, 1]);
  assert.deepEqual(g.vs.map((v) => +v.toFixed(3)), [1, 0.667, 0.333, 0]);
  // row 0 is the lip (y 20), row 3 the bottom (y -10); column 4 the far side (x 8)
  assert.equal(g.P[(0 * 5 + 4) * 3], 8);
  assert.equal(g.P[(0 * 5 + 4) * 3 + 1], 20);
  assert.equal(g.P[(3 * 5 + 0) * 3 + 1], -10);
});

test('a sheet whose texture coordinates make no grid is not welded', () => {
  const s = strip(2, 2, 4, 10);
  s.uv[0] = 0.37;               // one corner off the grid's columns: that column has a missing point now
  assert.equal(fallGrid(s), null);
  const t = strip(2, 2, 4, 10);
  t.position[2 * 3] += 1;       // the middle point (u 0.5, v 0.5: all four quads' corner) one of them puts a metre off
  assert.equal(fallGrid(t), null);
});

test('a refined fall is finer, its sides left on the rock and its middle bulged out the way it falls', () => {
  const s = strip(4, 3, 8, 30);
  const r = refineFall(s, { columns: 8, rows: 2, bulge: [0.1, 0.5], way: [0, 1], uvMetres: 4 });
  // 9 x 7 points, 8 x 6 cells of two triangles
  assert.equal(r.position.length / 3, 63);
  assert.equal(r.index.length / 3, 96);
  assert.equal(r.thick, 0.5);                   // min(0.5 m, 0.1 x 8 m)
  for (let b = 0; b < 7; b++) {
    const first = b * 9, middle = b * 9 + 4, last = b * 9 + 8;
    assert.equal(r.position[first * 3 + 2], 0, 'its near side stays where it was');
    assert.equal(r.position[last * 3 + 2], 0, 'its far side stays where it was');
    assert.ok(Math.abs(r.position[middle * 3 + 2] - 0.5) < 1e-6, 'its middle stands 0.5 m out, toward +z (its way)');
    assert.equal(r.side[first], 1); assert.equal(r.side[middle], 0);
  }
  // falling the other way, it bulges the other way
  const back = refineFall(s, { columns: 8, rows: 2, bulge: [0.1, 0.5], way: [0, -1], uvMetres: 4 });
  assert.ok(Math.abs(back.position[4 * 3 + 2] + 0.5) < 1e-6);
});

test('a refined fall is laid out in metres: across from its middle line, down its middle from its lip', () => {
  const s = strip(4, 3, 8, 30);
  const r = refineFall(s, { columns: 8, rows: 1, bulge: [0, 0], way: [0, 1], uvMetres: 4 });
  assert.equal(r.width, 8);
  assert.equal(r.length, 30);
  const last = r.position.length / 3 - 1;
  assert.equal(r.uv[0] * 4, -4);                // its lip's near corner: 4 m to one side of the middle, 0 m down
  assert.equal(r.uv[1] * 4, 0);
  assert.equal(r.uv[last * 2] * 4, 4);          // its foot's far corner: 4 m to the other side, 30 m down
  assert.equal(r.uv[last * 2 + 1] * 4, 30);
});

test('a fall\'s foot is where its surface crosses the lake, not its lowest point', () => {
  const s = strip(4, 3, 8, 30);                 // from y 20 down to y -10
  const f = fallFoot(s.position, s.index, 2.5);
  assert.equal(f.crossed, true);
  assert.equal(f.foot[1], 2.5);
  assert.ok(Math.abs(f.foot[0] - 4) < 1e-6, 'the middle of its crossing points across it');
  assert.ok(Math.abs(f.spread - 8) < 1e-6, 'as wide as the fall where it crosses');
  // a fall that ends above the lake lands where it ends
  const high = fallFoot(s.position, s.index, -50);
  assert.equal(high.crossed, false);
  assert.equal(high.foot[1], -10);
});

test('a sheet laid out loosely: across from its lip the way it falls, its drop as its length', () => {
  const s = strip(2, 1, 4, 10);
  const l = looseLayout(s, [2, 20, 0], [0, 1], 4, 4);
  // vertex 0: x 0, y 20 -> 2 m to the side (across = dx * -way.z + dz * way.x = -2 * -1 ... ) and 0 down
  assert.equal(Math.abs(l.uv[0] * 4), 2);
  assert.equal(l.uv[1] * 4, 0);
  assert.equal(l.side[0], 1);
  // its bottom corners are 10 m down
  assert.equal(l.uv[2 * 2 + 1] * 4, 10);
});
