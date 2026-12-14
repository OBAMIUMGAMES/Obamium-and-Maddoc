// The village import's closing of the faces a model leaves out under its shapes (tools/villages/lib/holes.mjs): a box
// with no face under it gets one, a basin's open top and a cloth's edge do not, a ring's inside stays open, and a room
// under a roof slab modelled without its underside is a room, not a solid block.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bottomCaps, closeHoles } from '../../../tools/villages/lib/holes.mjs';
import { columnHits, columnLayers } from '../../../tools/villages/lib/columns.mjs';

/** A closed box's triangles (counter-clockwise seen from outside); the first two are the face under it, the next two the face on top. */
function box([x0, y0, z0], [x1, y1, z1]) {
  const p = [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]];
  const t = [[0, 1, 2], [0, 2, 3], [4, 6, 5], [4, 7, 6], [0, 5, 1], [0, 4, 5], [1, 6, 2], [1, 5, 6], [2, 7, 3], [2, 6, 7], [3, 4, 0], [3, 7, 4]];
  return { position: Float32Array.from(p.flat()), index: Uint32Array.from(t.flat()) };
}
const withoutFaces = (m, ...tris) => ({ position: m.position, index: Uint32Array.from(Array.from(m.index).filter((_, i) => !tris.includes(Math.floor(i / 3)))) });
/** Quads (corners in order round them), each turned to face `n`, as one mesh. */
function quads(list) {
  const P = [], I = [];
  for (const { q, n } of list) {
    const o = P.length / 3;
    for (const v of q) P.push(...v);
    const [a, b, c] = q, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const f = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    I.push(...(f[0] * n[0] + f[1] * n[1] + f[2] * n[2] > 0 ? [o, o + 1, o + 2, o, o + 2, o + 3] : [o, o + 2, o + 1, o, o + 3, o + 2]));
  }
  return { position: Float32Array.from(P), index: Uint32Array.from(I) };
}
/** Every cap triangle's area and normal's y. */
function faces(c) {
  const out = [];
  for (let t = 0; t < c.index.length; t += 3) {
    const [a, b, d] = [0, 1, 2].map((k) => c.index[t + k] * 3), P = c.position;
    const u = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], w = [P[d] - P[a], P[d + 1] - P[a + 1], P[d + 2] - P[a + 2]];
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    out.push({ area: Math.hypot(...n) / 2, ny: n[1], y: [P[a + 1], P[b + 1], P[d + 1]] });
  }
  return out;
}
const sum = (list) => list.reduce((s, f) => s + f.area, 0);
/** A hollow square ring (outer half-size `R`, inner `r`, from y0 to y1), top and both walls modelled, nothing under it. */
function ring(R, r, y0, y1) {
  const list = [];
  const sq = (s, y) => [[-s, y, -s], [s, y, -s], [s, y, s], [-s, y, s]];
  const oT = sq(R, y1), iT = sq(r, y1), oB = sq(R, y0), iB = sq(r, y0);
  for (let k = 0; k < 4; k++) {
    const k2 = (k + 1) % 4, mid = [(oT[k][0] + oT[k2][0]) / 2, 0, (oT[k][2] + oT[k2][2]) / 2], len = Math.hypot(mid[0], mid[2]);
    const outN = [mid[0] / len, 0, mid[2] / len];
    list.push({ q: [oT[k], oT[k2], iT[k2], iT[k]], n: [0, 1, 0] });                       // the top
    list.push({ q: [oB[k], oB[k2], oT[k2], oT[k]], n: outN });                            // the outer wall
    list.push({ q: [iB[k], iB[k2], iT[k2], iT[k]], n: outN.map((v) => -v) });            // the inner wall, facing in
  }
  return quads(list);
}

test('a box with no face under it is closed by faces under it, facing down, as wide as the box', () => {
  // Arrange: a slab 4 x 2 from y 3 to 3.5, its face under it left out
  const slab = withoutFaces(box([0, 3, 0], [4, 3.5, 2]), 0, 1);
  // Act
  const c = bottomCaps(slab.position, slab.index);
  // Assert
  const f = faces(c);
  assert.equal(c.loops, 1);
  assert.ok(Math.abs(sum(f) - 8) < 1e-6, `the area closed: ${sum(f)}`);
  assert.ok(f.every((t) => t.ny < 0), 'every face faces down');
  assert.ok(f.every((t) => t.y.every((y) => Math.abs(y - 3) < 1e-6)), 'at the slab\'s underside');
});

test('a closed box and a flat cloth are left as they are; a basin open on top is closed from above, not below', () => {
  // Arrange
  const closed = box([0, 0, 0], [1, 1, 1]);
  const basin = withoutFaces(box([0, 0, 0], [2, 1, 2]), 2, 3);
  const cloth = quads([{ q: [[0, 2, 0], [3, 2, 0], [3, 2, 3], [0, 2, 3]], n: [0, 1, 0] }]);
  // Act / Assert
  for (const [name, m] of [['closed box', closed], ['cloth', cloth]]) {
    const c = closeHoles(m.position, m.index);
    assert.equal(c.under.index.length + c.over.index.length, 0, `${name}: nothing closed`);
  }
  const c = closeHoles(basin.position, basin.index), f = faces(c.over);
  assert.equal(c.under.index.length, 0, 'the basin: nothing under it');
  assert.ok(Math.abs(sum(f) - 4) < 1e-6 && f.every((t) => t.ny > 0 && t.y.every((y) => Math.abs(y - 1) < 1e-6)), 'its top closed, facing up, at its rim');
});

test('a seat\'s block modelled with neither its top (under its capstone) nor its bottom is solid from one to the other', () => {
  // Arrange: the new Ta-Koro's amphitheatre: the paving (6.15 to 6.31, closed), a seat's block from 6.2 to 8.05 with
  // only its sides, its capstone (8.05 to 8.12, closed) on it, on 1 m columns
  const block = withoutFaces(box([-3.5, 6.2, -3.5], [3.5, 8.05, 3.5]), 0, 1, 2, 3);
  const parts = [box([-4.5, 6.15, -4.5], [4.5, 6.31, 4.5]), block, box([-3.6, 8.05, -3.6], [3.6, 8.12, 3.6])];
  const all = [...parts];
  for (const m of parts) { const c = closeHoles(m.position, m.index); all.push(c.under, c.over); }
  let nv = 0, ni = 0;
  for (const m of all) { nv += m.position.length; ni += m.index.length; }
  const position = new Float32Array(nv), index = new Uint32Array(ni);
  let vo = 0, io = 0;
  for (const m of all) {
    position.set(m.position, vo);
    for (let i = 0; i < m.index.length; i++) index[io + i] = m.index[i] + vo / 3;
    vo += m.position.length; io += m.index.length;
  }
  const GRID = { x0: -4, z0: -4, cell: 1, nx: 9, nz: 9 }, at = (i, k) => (k + 4) * GRID.nx + (i + 4);
  // Act
  const L = columnLayers(columnHits(position, index, GRID), GRID.nx * GRID.nz, { gap: 0.05, floor: 0, nx: GRID.nx, room: Infinity });
  // Assert: one solid from the paving's underside to the capstone's top, no room under the capstone
  const spans = L.over.filter((o) => o[0] === at(0, 0)).map((o) => [Number(o[1].toFixed(2)), Number(o[2].toFixed(2))]);
  assert.deepEqual(spans, [[6.15, 8.12]]);
});

test('a ring with nothing under it is closed as a ring: its inside stays open', () => {
  // Arrange: outer 4 x 4, inner 2 x 2, from y 1 to 2
  const m = ring(2, 1, 1, 2);
  // Act
  const c = bottomCaps(m.position, m.index);
  // Assert
  const f = faces(c);
  assert.equal(c.loops, 2, 'the outer and the inner edge');
  assert.ok(Math.abs(sum(f) - 12) < 1e-6, `the ring's area: ${sum(f)}`);
  assert.ok(f.every((t) => t.ny < 0));
});

test('a room under a roof slab modelled without its underside is a room: the roof is a deck over its floor', () => {
  // Arrange: the new Ta-Koro's twin-bay hall as modelled: a floor slab (top 0), four walls 1 m thick with their tops
  // inside the roof slab (4.8 to 5.3), none with a face under it, on a grid of 1 m columns
  const parts = [box([-5, -1, -5], [5, 0, 5]), box([-4.5, 0, -4.5], [4.5, 5, -3.5]), box([-4.5, 0, 3.5], [4.5, 5, 4.5]),
    box([-4.5, 0, -3.5], [-3.5, 5, 3.5]), box([3.5, 0, -3.5], [4.5, 5, 3.5]), box([-4.7, 4.8, -4.7], [4.7, 5.3, 4.7])].map((m) => withoutFaces(m, 0, 1));
  const all = [...parts, ...parts.map((m) => bottomCaps(m.position, m.index))];
  let nv = 0, ni = 0;
  for (const m of all) { nv += m.position.length; ni += m.index.length; }
  const position = new Float32Array(nv), index = new Uint32Array(ni);
  let vo = 0, io = 0;
  for (const m of all) {
    position.set(m.position, vo);
    for (let i = 0; i < m.index.length; i++) index[io + i] = m.index[i] + vo / 3;
    vo += m.position.length; io += m.index.length;
  }
  const GRID = { x0: -4, z0: -4, cell: 1, nx: 9, nz: 9 }, at = (i, k) => (k + 4) * GRID.nx + (i + 4);
  // Act
  // (room: Infinity, as the import has it once the undersides are given back: a column's faces are counted as they are)
  const L = columnLayers(columnHits(position, index, GRID), GRID.nx * GRID.nz, { gap: 0.3, floor: -0.5, nx: GRID.nx, room: Infinity });
  // Assert
  assert.equal(L.base[at(0, 0)], 0, 'the room\'s floor is its ground');
  assert.deepEqual(L.over.filter((o) => o[0] === at(0, 0)).map((o) => [o[1], o[2]]), [[4.800000190734863, 5.300000190734863]], 'the roof over it');
  assert.ok(Math.abs(L.base[at(-4, 0)] - 5.3) < 1e-5, `a wall is solid from the floor to the roof over it: ${L.base[at(-4, 0)]}`);
  assert.equal(L.over.filter((o) => o[0] === at(-4, 0)).length, 0, 'and nothing over it');
});
