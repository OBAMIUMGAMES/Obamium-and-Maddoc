// The village import's collision columns (tools/villages/lib/columns.mjs): a model's triangles cast down a grid of
// columns into solid spans, the lowest one solid to the ground where it stands in it, the rest decks over open space.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { columnHits, columnWalls, columnSpans, columnLayers, groundTiles, overTiles } from '../../../tools/villages/lib/columns.mjs';
import { moundHeight } from '../../../src/js/world/ground.js';

/** A closed box's triangles (counter-clockwise seen from outside): x in [x0, x1], y in [y0, y1], z in [z0, z1]. */
function box([x0, y0, z0], [x1, y1, z1]) {
  const p = [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]];
  const t = [[0, 1, 2], [0, 2, 3], [4, 6, 5], [4, 7, 6], [0, 5, 1], [0, 4, 5], [1, 6, 2], [1, 5, 6], [2, 7, 3], [2, 6, 7], [3, 4, 0], [3, 7, 4]];
  return { position: Float32Array.from(p.flat()), index: Uint32Array.from(t.flat()) };
}
/** The same box with no face under it (as a model often leaves out a face it takes to be hidden). */
function openBox(a, b) { const m = box(a, b); return { position: m.position, index: m.index.slice(6) }; }
/** Several meshes as one (columnHits takes one), with a tag per triangle from each mesh's own. */
function join(list) {
  let nv = 0, ni = 0;
  for (const { m } of list) { nv += m.position.length; ni += m.index.length; }
  const position = new Float32Array(nv), index = new Uint32Array(ni), tags = new Uint8Array(ni / 3);
  let vo = 0, io = 0;
  for (const { m, tag = 0 } of list) {
    position.set(m.position, vo);
    for (let i = 0; i < m.index.length; i++) index[io + i] = m.index[i] + vo / 3;
    tags.fill(tag, io / 3, (io + m.index.length) / 3);
    vo += m.position.length; io += m.index.length;
  }
  return { position, index, tags };
}
const GRID = { x0: -4, z0: -4, cell: 1, nx: 9, nz: 9 };
const at = (i, k) => (k + 4) * GRID.nx + (i + 4);

test('a closed box seen from above is one span from its underside to its top', () => {
  // Arrange
  const { position, index } = box([-2, 1, -2], [2, 3, 2]);
  // Act
  const hits = columnHits(position, index, GRID);
  const ys = [], ups = [];
  for (let h = 0; h < hits.count; h++) if (hits.cell[h] === at(0, 0)) { ys.push(hits.y[h]); ups.push(hits.up[h]); }
  const spans = columnSpans(ys, ups, 0.3);
  // Assert
  assert.equal(spans.length, 1);
  assert.equal(spans[0][0], 1);
  assert.equal(spans[0][1], 3);
});

test('two solids nearer than the gap are one span, further apart they are two', () => {
  // Arrange: tops (up) and undersides (down) of a slab 2..3 over another 0..1.5 (gap 0.5)
  const ys = [3, 2, 1.5, 0], ups = [1, 0, 1, 0];
  // Act
  const merged = columnSpans(ys, ups, 0.6), apart = columnSpans(ys, ups, 0.4);
  // Assert
  assert.deepEqual(merged.map((s) => [s[0], s[1]]), [[0, 3]]);
  assert.deepEqual(apart.map((s) => [s[0], s[1]]), [[0, 1.5], [2, 3]]);
});

test('a span with no underside under it is solid to the ground (bottom -Infinity)', () => {
  // Arrange: an open-bottomed shell: only its top was hit
  const spans = columnSpans([4], [1], 0.3);
  // Assert
  assert.equal(spans.length, 1);
  assert.equal(spans[0][0], -Infinity);
  assert.equal(spans[0][1], 4);
});

test('a slab whose underside is over the floor is a deck, not ground: room under it stays open', () => {
  // Arrange: a pier standing from -10 (under the floor at -5) to 2, and an arch slab 1..2 beside it over open space
  const { position, index } = join([{ m: box([-4, -10, -1], [-2, 2, 1]) }, { m: box([-1, 1, -1], [3, 2, 1]) }]);
  const hits = columnHits(position, index, GRID);
  // Act
  const L = columnLayers(hits, GRID.nx * GRID.nz, { gap: 0.5, floor: -5 });
  // Assert: the pier's column is ground (a mound), the arch's is a deck with its underside, and no base
  assert.equal(L.base[at(-3, 0)], 2, 'the pier is solid to the ground');
  assert.ok(Number.isNaN(L.base[at(1, 0)]), 'nothing reaches the ground under the arch');
  const over = L.over.filter((o) => o[0] === at(1, 0));
  assert.deepEqual(over.map((o) => [o[1], o[2]]), [[1, 2]], 'the arch is a deck from its underside to its top');
});

test('without a floor the lowest span is always the ground (the old rule)', () => {
  // Arrange
  const { position, index } = box([-1, 1, -1], [3, 2, 1]);
  const hits = columnHits(position, index, GRID);
  // Act
  const L = columnLayers(hits, GRID.nx * GRID.nz, 0.5);
  // Assert
  assert.equal(L.base[at(1, 0)], 2);
  assert.equal(L.over.length, 0);
});

test('a column\'s ground keeps the tag of what is on top of it (a wall on natural rock is masonry)', () => {
  // Arrange: rock (tag 1) from -10 to 0 everywhere in x -4..4; a wall (tag 0) on it from 0 to 3 at x 1..3
  const { position, index, tags } = join([{ m: box([-4, -10, -4], [4, 0, 4]), tag: 1 }, { m: box([1, 0, -1], [3, 3, 1]), tag: 0 }]);
  const hits = columnHits(position, index, GRID, { tags });
  // Act
  const L = columnLayers(hits, GRID.nx * GRID.nz, { gap: 0.5, floor: -5 });
  // Assert
  assert.equal(L.base[at(-2, 0)], 0); assert.equal(L.baseTag[at(-2, 0)], 1, 'bare rock: a hand holds it');
  assert.equal(L.base[at(2, 0)], 3); assert.equal(L.baseTag[at(2, 0)], 0, 'the wall\'s top: masonry');
});

test('a wall whose foot is sunk into the terrace it stands on is one solid with it, down to the ground', () => {
  // Arrange: rock (tag 1) from -10 to 0; a wall (tag 0) from -0.5 (its foot inside the rock) to 3 at x 1..3
  const { position, index, tags } = join([{ m: box([-4, -10, -4], [4, 0, 4]), tag: 1 }, { m: box([1, -0.5, -1], [3, 3, 1]), tag: 0 }]);
  const hits = columnHits(position, index, GRID, { tags });
  // Act
  const L = columnLayers(hits, GRID.nx * GRID.nz, { gap: 0.3, floor: -5 });
  // Assert: no deck from the foot to the top with open space under it, and nothing over the ground
  assert.equal(L.base[at(2, 0)], 3, 'the wall stands on the ground');
  assert.equal(L.over.filter((o) => o[0] === at(2, 0)).length, 0, 'no span over the ground under the wall');
});

test('the spans over the ground are laid out in tiles, the n-th over a column in layer n', () => {
  // Arrange: column 0 has two spans over its ground, column 1 one
  const over = [[0, 2, 3], [0, 5, 6], [1, 2, 3]];
  // Act
  const tiles = overTiles(over, { nx: 4, nz: 4 }, 4);
  // Assert
  assert.equal(tiles.length, 2);
  const l0 = tiles.find((t) => t.layer === 0), l1 = tiles.find((t) => t.layer === 1);
  assert.equal(l0.top[0], 3); assert.equal(l0.bot[0], 2); assert.equal(l0.top[1], 3);
  assert.equal(l1.top[0], 6); assert.equal(l1.bot[0], 5); assert.ok(Number.isNaN(l1.top[1]));
});

test('an arch with more tops than undersides (a slab modelled without its own) leaves the passage under it open', () => {
  // Arrange: the new Ta-Koro's south gate at (22, 69) as cast from its model: the crossing's walk 11.06 and 10.40, two
  // faces at 10.12 and one at 10.03 that face up, and the arch's underside at 9.08 twice; the passage floor at 0.18
  const ys = [11.06, 10.40, 10.12, 10.12, 10.03, 9.08, 9.08, 0.18], ups = [1, 1, 1, 1, 1, 0, 0, 1];
  // Act
  const spans = columnSpans(ys, ups, 0.3);
  // Assert: the floor is solid to the ground and the crossing is a span over 8.9 m of open passage
  assert.deepEqual(spans.map((s) => [s[0], s[1]]), [[-Infinity, 0.18], [9.08, 11.06]]);
});

test('an underside with no floor a body could stand in under it closes only what it closes', () => {
  // Arrange: a wall from -0.5 to 3 sunk into the rock it stands on (rock open at the bottom, top 0): the wall's
  // underside is inside the rock, the next thing under it nothing at all
  const ys = [3, 0, -0.5], ups = [1, 1, 0];
  // Act
  const spans = columnSpans(ys, ups, 0.3);
  // Assert: still one solid down to the ground
  assert.deepEqual(spans.map((s) => [s[0], s[1]]), [[-Infinity, 3]]);
});

/**
 * What the tiles hold at (u, v) of the grid (1 m a point), read as the ground reads a village's tiles (ground.js
 * moundHeight: between the four points round it): the highest of `field` (top or bot) any tile has there, NaN if none.
 */
function tilesAt(tiles, u, v, field = 'top') {
  let h = NaN;
  for (const t of tiles) {
    const y = moundHeight({ x0: t.i0, z0: t.k0, cell: 1, nx: t.nx, nz: t.nz, h: t[field] }, u, v);
    if (y === y && !(y <= h)) h = y;
  }
  return h;
}

test('the ground is whole between one tile and the next: no crack where they meet, of either kind', () => {
  // Arrange: a level floor at 2 m over 10 x 10 points in tiles of 4, natural rock (a hand holds it) west of the
  // middle and masonry east of it
  const grid = { nx: 10, nz: 10 }, base = new Float32Array(100).fill(2), tag = new Uint8Array(100);
  for (let c = 0; c < 100; c++) tag[c] = c % 10 < 5 ? 1 : 0;
  // Act
  const tiles = groundTiles(base, tag, grid, 4);
  // Assert: every point between the grid's points has the floor under it
  for (let v = 0; v <= 9; v += 0.25) for (let u = 0; u <= 9; u += 0.25) assert.equal(tilesAt(tiles, u, v), 2, `ground at (${u}, ${v})`);
});

test('a deck is whole between one tile and the next: no crack where they meet', () => {
  // Arrange: a slab from 3 to 3.5 m over all of 10 x 10 points in tiles of 4
  const over = [];
  for (let c = 0; c < 100; c++) over.push([c, 3, 3.5]);
  // Act
  const tiles = overTiles(over, { nx: 10, nz: 10 }, 4);
  // Assert
  for (let v = 0; v <= 9; v += 0.25) for (let u = 0; u <= 9; u += 0.25) {
    assert.equal(tilesAt(tiles, u, v), 3.5, `top at (${u}, ${v})`);
    assert.equal(tilesAt(tiles, u, v, 'bot'), 3, `underside at (${u}, ${v})`);
  }
});

test('the tiles hold each point\'s ground once as its own: `count` sums to the points with ground', () => {
  // Arrange: ground at 23 of 10 x 10 points, rock and masonry mixed
  const base = new Float32Array(100).fill(NaN), tag = new Uint8Array(100);
  for (let c = 0; c < 100; c += 7) { base[c] = c / 10; tag[c] = c % 3 === 0 ? 1 : 0; }
  for (let c = 40; c < 50; c++) base[c] = 1;
  const expected = Array.from(base).filter((y) => y === y).length;
  // Act
  const tiles = groundTiles(base, tag, { nx: 10, nz: 10 }, 4);
  // Assert
  assert.equal(tiles.reduce((n, t) => n + t.count, 0), expected);
});

test('a roof slab overhanging the arch it caps (no underside of its own) leaves the passage under its lip open', () => {
  // Arrange: the new Ta-Koro's sanctum gatehouse as modelled: a floor (top 0), an arch block from 5 to 9.75 over the
  // passage to z 0.95, and its roof slab (9.5 to 10.25, no face under it) reaching 0.1 m further, to z 1.05: the grid
  // point at z 1 is under the slab's lip and nothing else
  const { position, index } = join([{ m: openBox([-4.5, -1, -4.5], [4.5, 0, 4.5]) }, { m: box([-2.5, 5, -3.5], [2.5, 9.75, 0.95]) },
    { m: openBox([-2.5, 9.5, -3.5], [2.5, 10.25, 1.05]) }]);
  const hits = columnHits(position, index, GRID);
  // Act
  const L = columnLayers(hits, GRID.nx * GRID.nz, { gap: 0.3, floor: -0.5, nx: GRID.nx });
  // Assert: the lip is the deck the arch is, over the floor, not a wall from the floor to the roof
  assert.equal(L.base[at(0, 1)], 0, 'the floor is the ground under the lip');
  assert.deepEqual(L.over.filter((o) => o[0] === at(0, 1)).map((o) => [o[1], o[2]]), [[5, 10.25]], 'the lip is a span from the arch\'s underside to the roof');
  assert.equal(L.base[at(0, 0)], 0, 'under the arch: the floor');
  assert.equal(L.base[at(0, 2)], 0, 'past the lip: the floor');
});

test('a wall beside a doorway, level with the lintel over it, stays solid to the ground', () => {
  // Arrange: a wall with no face under it along z 0 (x -4.5..-0.5 and 1.5..4.5, up to 10) and a lintel over the
  // doorway between (5 to 10): the wall's column at x -1 has the lintel's deck beside it, at the same top
  const { position, index } = join([{ m: openBox([-4.5, -1, -4.5], [4.5, 0, 4.5]) }, { m: openBox([-4.5, 0, -0.4], [-0.5, 10, 0.4]) },
    { m: openBox([1.5, 0, -0.4], [4.5, 10, 0.4]) }, { m: box([-0.5, 5, -0.4], [1.5, 10, 0.4]) }]);
  const hits = columnHits(position, index, GRID);
  // Act
  const L = columnLayers(hits, GRID.nx * GRID.nz, { gap: 0.3, floor: -0.5, nx: GRID.nx });
  // Assert
  assert.equal(L.base[at(-1, 0)], 10, 'the wall beside the doorway is solid to its top');
  assert.equal(L.base[at(2, 0)], 10, 'and on the other side');
  assert.equal(L.base[at(0, 0)], 0, 'the doorway\'s floor');
  assert.deepEqual(L.over.filter((o) => o[0] === at(0, 0)).map((o) => [o[1], o[2]]), [[5, 10]], 'the lintel');
});

test('a column that meets only an underside (a canopy modelled without its top) holds nothing and stops nothing', () => {
  // Arrange: a floor to x 2.5 and, past it, the face under a canopy and nothing over it: the columns at x 3 and 4 see
  // one underside and no top, so no span at all
  const canopy = box([2.5, 4, -4.5], [4.5, 5, 4.5]);
  const { position, index } = join([{ m: openBox([-4.5, -1, -4.5], [2.5, 0, 4.5]) }, { m: { position: canopy.position, index: canopy.index.slice(0, 6) } }]);
  const hits = columnHits(position, index, GRID);
  // Act
  const L = columnLayers(hits, GRID.nx * GRID.nz, { gap: 0.3, floor: -0.5, nx: GRID.nx });
  // Assert
  assert.ok(Number.isNaN(L.base[at(3, 0)]), 'no ground under the canopy');
  assert.equal(L.over.filter((o) => o[0] === at(3, 0)).length, 0, 'and nothing over it');
  assert.equal(L.base[at(2, 0)], 0, 'the floor beside it');
  assert.equal(L.lips, 0);
});

/** The rock a village stands on as modelled: a top slab (-1 to 0) on a hollow, its sides (cliffs) from -10 to 0 round
 *  it, every face closed; `door` cuts the east side open from z -1 to 1. */
function plateau(door) {
  const sides = [box([-4.5, -10, -4.5], [-3.5, 0, 4.5]), box([-3.5, -10, -4.5], [3.5, 0, -3.5]), box([-3.5, -10, 3.5], [3.5, 0, 4.5])];
  if (door) sides.push(box([3.5, -10, -4.5], [4.5, 0, -1]), box([3.5, -10, 1], [4.5, 0, 4.5]));
  else sides.push(box([3.5, -10, -4.5], [4.5, 0, 4.5]));
  return join([{ m: box([-3.5, -1, -3.5], [3.5, 0, 3.5]) }, ...sides.map((m) => ({ m }))]);
}
const groundAt = () => new Float32Array(GRID.nx * GRID.nz).fill(-10);

test('a slab over a hollow shut in by the rock round it (the plateau a village stands on) is solid to the ground', () => {
  // Arrange
  const { position, index } = plateau(false);
  const hits = columnHits(position, index, GRID);
  // Act
  const L = columnLayers(hits, GRID.nx * GRID.nz, { gap: 0.3, floor: -9, nx: GRID.nx, room: Infinity, open: groundAt() });
  // Assert
  assert.equal(L.base[at(0, 0)], 0, 'the slab is the ground, solid down');
  assert.equal(L.over.filter((o) => o[0] === at(0, 0)).length, 0, 'not a deck over a hollow');
  assert.ok(L.sealed > 0);
});

test('the same slab over a hollow a body can walk into stays a deck over it', () => {
  // Arrange: the east side has a way in, 2 m wide and as high as the hollow
  const { position, index } = plateau(true);
  const hits = columnHits(position, index, GRID);
  // Act
  const L = columnLayers(hits, GRID.nx * GRID.nz, { gap: 0.3, floor: -9, nx: GRID.nx, room: Infinity, open: groundAt() });
  // Assert
  assert.ok(Number.isNaN(L.base[at(0, 0)]), 'no ground of the village\'s under the slab');
  assert.deepEqual(L.over.filter((o) => o[0] === at(0, 0)).map((o) => [o[1], o[2]]), [[-1, 0]], 'the slab, a deck');
});

test('a bridge\'s span over the lava, open at its sides, stays a deck', () => {
  // Arrange: a span 2 m wide across the grid, nothing under it but the lava (its surface at -5)
  const { position, index } = join([{ m: box([-4.5, -1, -1], [4.5, 0, 1]) }]);
  const hits = columnHits(position, index, GRID);
  // Act
  const L = columnLayers(hits, GRID.nx * GRID.nz, { gap: 0.3, floor: -5, nx: GRID.nx, room: Infinity, open: new Float32Array(GRID.nx * GRID.nz).fill(-5) });
  // Assert
  assert.ok(Number.isNaN(L.base[at(0, 0)]));
  assert.deepEqual(L.over.filter((o) => o[0] === at(0, 0)).map((o) => [o[1], o[2]]), [[-1, 0]]);
  assert.equal(L.sealed, 0);
});

/** A room shut on every side (walls 1 m thick, -10 to 4 m), its floor at 0 and a roof slab 3 to 3.5 m that stops a cell
 *  (1 m) short of the east wall: the seam a model leaves between a roof and its parapet, which the columns cast down
 *  through to the floor. `door`: a doorway `door` cells wide through the north wall instead (floor to 4 m). */
function roomWithSeam(door = 0) {
  const parts = [
    { m: box([-3.5, -10, -3.5], [3.5, 0, 3.5]) },                         // the floor, solid to the ground
    { m: box([-4.5, -10, -4.5], [-3.5, 4, 4.5]) }, { m: box([3.5, -10, -4.5], [4.5, 4, 4.5]) },   // west, east walls
    { m: box([-3.5, -10, 3.5], [3.5, 4, 4.5]) },                          // south wall
    { m: box([-3.5, 3, -3.5], [2.5, 3.5, 3.5]) },                         // the roof, a cell short of the east wall
  ];
  if (door) parts.push({ m: box([-3.5, -10, -4.5], [-0.5, 4, -3.5]) }, { m: box([-0.5 + door, -10, -4.5], [3.5, 4, -3.5]) },
    { m: box([-0.5, -10, -4.5], [-0.5 + door, 0, -3.5]) });                // the doorway's threshold, level with the floor
  else parts.push({ m: box([-3.5, -10, -4.5], [3.5, 4, -3.5]) });
  return join(parts);
}

test('a roof slab a seam short of the wall round its room is laid over the seam, and the room is no hole into it', () => {
  // Arrange
  const { position, index } = roomWithSeam();
  const hits = columnHits(position, index, GRID), o = { gap: 0.3, floor: -9, nx: GRID.nx, room: Infinity, open: groundAt() };
  // Act
  const before = columnLayers(hits, GRID.nx * GRID.nz, o);
  const after = columnLayers(hits, GRID.nx * GRID.nz, { ...o, seam: 1 });
  // Assert: before, the seam's column is the floor and nothing over it, and the room under the roof is open room; after,
  // the roof covers the seam, and the room - no way into it left - is solid up to the roof's top
  assert.equal(before.base[at(3, 0)], 0, 'the fixture: the seam is open down to the floor');
  assert.equal(before.over.filter((q) => q[0] === at(3, 0)).length, 0);
  assert.equal(before.base[at(0, 0)], 0, 'the fixture: the room is open under its roof');
  assert.equal(after.seams, 7, 'the seam closed along the east wall (z -3 to 3)');
  assert.equal(after.base[at(3, 0)], 3.5, 'the seam is roofed (and, the room shut, solid to the roof)');
  assert.equal(after.base[at(0, 0)], 3.5, 'the shut room under the roof is solid');
});

test('a doorway wider than a seam, and a crenel shallower than a fall, are left as they are', () => {
  // Arrange: a doorway 2 cells wide in the north wall (a seam is 1); a parapet 1 m high on a deck with crenels 0.5 m deep
  const room = roomWithSeam(2);
  const parapet = join([{ m: box([-4.5, -10, 2.5], [4.5, 1, 4.5]) },          // a wall walk, its top at 1
    ...[-4.5, -2.5, -0.5, 1.5, 3.5].map((x) => ({ m: box([x, 1, 3.5], [x + 1, 2, 4.5]) })),   // merlons 1 m high, 1 m apart
    ...[-3.5, -1.5, 0.5, 2.5].map((x) => ({ m: box([x, 1, 3.5], [x + 1, 1.5, 4.5]) }))]);    // the crenels' sills, 0.5 m under them
  const o = { gap: 0.3, floor: -9, nx: GRID.nx, room: Infinity, open: groundAt(), seam: 1 };
  // Act
  const L = columnLayers(columnHits(room.position, room.index, GRID), GRID.nx * GRID.nz, o);
  const P = columnLayers(columnHits(parapet.position, parapet.index, GRID), GRID.nx * GRID.nz, o);
  // Assert: the doorway's columns stay open down to the floor (the room, a way into it, is not sealed); the crenels too
  assert.equal(L.base[at(0, -4)], 0, 'the doorway is open');
  assert.equal(L.base[at(1, -4)], 0, 'the doorway is open');
  assert.equal(P.seams, 0, 'no crenel closed');
  assert.equal(P.base[at(-3, 4)], 1.5, 'a crenel\'s sill stays 0.5 m under the merlons beside it');
});

/**
 * What a body with its feet at `y` finds at (u, v) of a 1 m grid, read as the ground reads a village (ground.js height,
 * whyBarred): its floor - the mound (`base`, always), or a deck's top over it no more than a step (0.6) over the feet -
 * and whether it is barred there (the mound more than a step up: a wall; a deck too high to step onto and too low to
 * pass under, 1.6 m of head room: its side).
 */
function readAt(tiles, base, nx, nz, u, v, y) {
  let floor = moundHeight({ x0: 0, z0: 0, cell: 1, nx, nz, h: base }, u, v), side = false;
  for (const t of tiles) {
    const g = (h) => moundHeight({ x0: t.i0, z0: t.k0, cell: 1, nx: t.nx, nz: t.nz, h }, u, v), top = g(t.top);
    if (!(top === top)) continue;
    if (top <= y + 0.6) { if (top > floor) floor = top; } else if (g(t.bot) < y + 1.6) side = true;
  }
  return { floor, barred: side || floor > y + 0.6 };
}

/** Ten points by ten, west to east: a street (0.2) to x 2, a wall solid to 6.3 at x 3, a room (its floor 0.8) under a
 *  roof slab (5.0 to 5.6) from x 4 to 6, the roof's eave over the street at x 7, the street again from x 8. */
function roofByWall() {
  const nx = 10, nz = 10, base = new Float32Array(nx * nz), over = [];
  for (let c = 0; c < nx * nz; c++) {
    const i = c % nx;
    base[c] = i === 3 ? 6.3 : i >= 4 && i <= 6 ? 0.8 : 0.2;
    if (i >= 4 && i <= 7) over.push([c, 5.0, 5.6]);
  }
  return { nx, nz, base, over };
}

test('a roof\'s deck reaches into the wall beside it, so from the roof no corner of the junction reads the room under it', () => {
  // Arrange
  const { nx, nz, base, over } = roofByWall();
  // Act
  const before = overTiles(over, { nx, nz }, 4);
  const after = overTiles(over, { nx, nz }, 4, { base, step: 0.6 });
  // Assert: before, a body on the roof (feet 5.6) beside the wall finds the room's floor's slope under it in the quarter
  // of each cell nearest the wall - a drop into the slab and on into the room; after, every point between the wall and
  // the roof is a wall or a side to it, or has the roof (or the wall's top) under it
  const drops = (tiles) => {
    let n = 0;
    for (let v = 2; v <= 7; v += 0.25) for (let u = 3; u <= 4; u += 0.02) { const r = readAt(tiles, base, nx, nz, u, v, 5.6); if (!r.barred && r.floor < 5.6 - 1e-6) n++; }
    return n;
  };
  assert.ok(drops(before) > 0, 'the fixture: the junction reads the room\'s floor from the roof');
  assert.equal(drops(after), 0, 'no point of the junction lets a body down from the roof');
});

test('a deck reaches into no column lower than it by more than a step: an eave over a street stays an edge', () => {
  // Arrange
  const { nx, nz, base, over } = roofByWall();
  // Act
  const before = overTiles(over, { nx, nz }, 4);
  const after = overTiles(over, { nx, nz }, 4, { base, step: 0.6 });
  // Assert: the street beyond the eave (x 8) holds no deck, and a body in the street (feet 0.2), or walking off the eave's
  // edge (feet 5.6), finds what it found before at every point from the wall's foot (x 2) to the eave and past it (x 9)
  for (const t of after) for (let k = 0; k < t.nz; k++) for (let i = 0; i < t.nx; i++) {
    if (t.i0 + i === 8) assert.ok(Number.isNaN(t.top[k * t.nx + i]), `no deck over the street at (8, ${t.k0 + k})`);
  }
  for (const y of [0.2, 5.6]) for (let v = 2; v <= 7; v += 0.25) for (let u = 7; u <= 9; u += 0.05) {
    assert.deepEqual(readAt(after, base, nx, nz, u, v, y), readAt(before, base, nx, nz, u, v, y), `(${u.toFixed(2)}, ${v}) from ${y}`);
  }
  for (let v = 2; v <= 7; v += 0.25) for (let u = 2; u <= 3; u += 0.05) {
    assert.deepEqual(readAt(after, base, nx, nz, u, v, 0.2), readAt(before, base, nx, nz, u, v, 0.2), `street side of the wall (${u.toFixed(2)}, ${v})`);
  }
});

/** A quad's two triangles (a, b, c, d counter-clockwise seen from its front) as a mesh. */
function quad(a, b, c, d) {
  return { position: Float32Array.from([...a, ...b, ...c, ...d]), index: Uint32Array.from([0, 1, 2, 0, 2, 3]) };
}
const FINE = { x0: -2, z0: -2, cell: 0.25, nx: 33, nz: 33 };
const fineAt = (x, z) => Math.round((z - FINE.z0) / FINE.cell) * FINE.nx + Math.round((x - FINE.x0) / FINE.cell);
/**
 * A house as Ta-Koro's are modelled: a room 4 m square (x and z 0 to 4) on a floor slab (top 0.8), under a roof slab
 * (5.0 to 5.5, its eaves 0.6 m out), its walls a single battered skin each - the outer face only, from its foot 0.07 m
 * outside the room at the floor to 0.2 m inside it at the roof, its inner face never modelled. The skin leans 0.27 m over
 * its 4.2 m: a column 0.25 m from the next finds it at 1.89 m and the next finds nothing, so the wall's upper part lies
 * between two columns. `door`: a doorway 2 m wide (z 1 to 3) and 2.2 m high through the west wall, under a lintel.
 */
function skinHouse(door = false) {
  const L = 0.8, H = 5.0, o = -0.07, i = 0.2, O = 4.07, I = 3.8;
  const west = (z0, z1, y0 = L) => { const x = o + (i - o) * (y0 - L) / (H - L); return quad([x, y0, z0], [x, y0, z1], [i, H, z1], [i, H, z0]); };
  const parts = [box([-0.5, 0, -0.5], [4.5, L, 4.5]), box([-0.6, H, -0.6], [4.6, 5.5, 4.6]),
    quad([O, L, O], [O, L, o], [I, H, o], [I, H, O]),                    // east
    quad([O, L, o], [o, L, o], [o, H, i], [O, H, i]),                    // north
    quad([o, L, O], [O, L, O], [O, H, I], [o, H, I])];                   // south
  if (door) parts.push(west(o, 1), west(3, O), west(1, 3, 3.0));          // the doorway's sides, and the lintel over it
  else parts.push(west(o, O));
  return join(parts.map((m) => ({ m })));
}
const openFine = () => new Float32Array(FINE.nx * FINE.nz);              // (the island's ground at 0 everywhere)
const layersOf = ({ position, index }, walls) => {
  const hits = columnHits(position, index, FINE, { minUp: 0.02 });
  return columnLayers(hits, FINE.nx * FINE.nz, { gap: 1.6, nx: FINE.nx, room: Infinity, floor: 1.0, open: openFine(), seal: 1.6,   // (floor: the ground and the import's `rest`)
    walls: walls ? columnWalls(position, index, FINE, { steep: 0.5 }) : null });
};

test('a battered wall thinner than a column apart is laid down column by column, and the room behind it is shut in', () => {
  // Arrange
  const house = skinHouse(false), mid = fineAt(2, 2);
  // Act
  const before = layersOf(house, false), after = layersOf(house, true);
  // Assert: before, the skin is found only as a top here and there, and the room under the roof is open to the street
  // past it under the eaves (its floor the ground, the roof a deck over it); laid down, the room is shut in and solid
  assert.ok(Math.abs(before.base[mid] - 0.8) < 1e-4, `the fixture: the room's floor is ground a body stands on (${before.base[mid]})`);
  assert.deepEqual(before.over.filter((q) => q[0] === mid).map((q) => [+q[1].toFixed(3), +q[2].toFixed(3)]), [[5, 5.5]], 'the fixture: the roof a deck over the room');
  assert.ok(Math.abs(after.base[mid] - 5.5) < 1e-4, `the room shut in: solid to the roof's top (${after.base[mid]})`);
  assert.equal(after.over.filter((q) => q[0] === mid).length, 0, 'no deck over a room no body can be in');
});

test('a doorway through such a wall stays open: the room behind it is reached, its doorway free from the floor to the lintel', () => {
  // Arrange
  const house = skinHouse(true), mid = fineAt(2, 2);
  // Act
  const L = layersOf(house, true);
  // Assert: the room is not shut in, and a body walks through the doorway's columns (2.2 m from the floor to the lintel)
  assert.ok(Math.abs(L.base[mid] - 0.8) < 1e-4, `the room's floor stays ground (${L.base[mid]})`);
  assert.deepEqual(L.over.filter((q) => q[0] === mid).map((q) => [+q[1].toFixed(3), +q[2].toFixed(3)]), [[5, 5.5]], 'the roof a deck over the room');
  for (const z of [1.5, 2, 2.5]) for (const x of [-0.25, 0, 0.25]) {
    const c = fineAt(x, z), over = L.over.filter((q) => q[0] === c).map((q) => q[1]);
    assert.ok(Math.abs(L.base[c] - 0.8) < 1e-4, `the threshold at (${x}, ${z}) is the floor (${L.base[c]})`);
    assert.ok(Math.min(...over) - 0.8 >= 1.6, `(${x}, ${z}): ${(Math.min(...over) - 0.8).toFixed(2)} m of head room over the threshold`);
  }
});

/** A box's mesh turned `deg` degrees about the upright line through (cx, cz) (a turn keeps its faces' sides). */
function turned(m, deg, cx, cz) {
  const r = deg * Math.PI / 180, cs = Math.cos(r), sn = Math.sin(r), p = m.position.slice();
  for (let v = 0; v < p.length; v += 3) {
    const x = p[v] - cx, z = p[v + 2] - cz;
    p[v] = cx + x * cs - z * sn; p[v + 2] = cz + x * sn + z * cs;
  }
  return { position: p, index: m.index };
}

test('a wall modelled whole is laid down inside itself: every column, beside it or in it, is as it was', () => {
  // Arrange: walls 0.59 m thick on a floor, their faces just past a column's point (where a face laid down where it is
  // would claim the column outside it), square to the grid and on the slant
  const floor = box([-2, 0, -2], [6, 0.5, 6]);
  const cases = [
    ['square to the grid', join([{ m: floor }, { m: box([0.07, 0, -1], [0.66, 4, 3]) }])],
    ['on the slant', join([{ m: floor }, { m: turned(box([0.74, 0, -0.03], [1.33, 4, 3.97]), 45, 1.03, 1.97) }])],
  ];
  for (const [name, house] of cases) {
    // Act
    const without = layersOf(house, false), withWalls = layersOf(house, true);
    // Assert
    const r = (v) => (v === v ? +v.toFixed(4) : 'none');
    const changed = [];
    for (let c = 0; c < FINE.nx * FINE.nz; c++) if (r(without.base[c]) !== r(withWalls.base[c])) changed.push(c);
    const overOf = (L) => L.over.map((q) => `${q[0]}:${q[1].toFixed(4)}:${q[2].toFixed(4)}`).sort();
    assert.deepEqual(changed.map((c) => `(${FINE.x0 + (c % FINE.nx) * FINE.cell}, ${FINE.z0 + Math.floor(c / FINE.nx) * FINE.cell})`), [], `${name}: no column's ground changed`);
    assert.deepEqual(overOf(withWalls), overOf(without), `${name}: no deck changed`);
  }
});

/**
 * An octagonal house (as Ta-Koro's storehouses are), its eight walls battered skins as skinHouse's: their feet 2.07 m
 * from the room's middle (2, 2), their tops 1.8 m, four of them on the slant across the grid.
 */
function skinOctagon() {
  const L = 0.8, H = 5.0, at = (a, ap, y) => { const r = ap / Math.cos(Math.PI / 8); return [2 + r * Math.cos(a), y, 2 + r * Math.sin(a)]; };
  const parts = [box([-0.5, 0, -0.5], [4.5, L, 4.5]), box([-0.6, H, -0.6], [4.6, 5.5, 4.6])];
  for (let k = 0; k < 8; k++) {
    const lo = (k - 0.5) * Math.PI / 4, hi = (k + 0.5) * Math.PI / 4;
    parts.push(quad(at(hi, 2.07, L), at(lo, 2.07, L), at(lo, 1.8, H), at(hi, 1.8, H)));
  }
  return join(parts.map((m) => ({ m })));
}

test('an octagonal room of battered skins, half its walls on the slant, is shut in as a square one is', () => {
  // Arrange
  const house = skinOctagon(), mid = fineAt(2, 2);
  // Act
  const before = layersOf(house, false), after = layersOf(house, true);
  // Assert: open under its roof without the walls (the fixture is what it says), solid to the roof's top with them
  assert.ok(Math.abs(before.base[mid] - 0.8) < 1e-4, `the fixture: the room open on its floor (${before.base[mid]})`);
  assert.ok(Math.abs(after.base[mid] - 5.5) < 1e-4, `the room shut in: solid to the roof's top (${after.base[mid]})`);
  for (const [x, z] of [[1, 1], [3, 1], [1, 3], [3, 3], [0.5, 2], [3.5, 2]]) {
    assert.ok(Math.abs(after.base[fineAt(x, z)] - 5.5) < 1e-4, `(${x}, ${z}) shut in with the room (${after.base[fineAt(x, z)]})`);
  }
});

test('only the triangles marked as masonry are laid down as walls', () => {
  // Arrange
  const house = skinHouse(false), n = house.index.length / 3, none = new Uint8Array(n), all = new Uint8Array(n).fill(1);
  // Act
  const W0 = columnWalls(house.position, house.index, FINE, { steep: 0.5, only: none });
  const W1 = columnWalls(house.position, house.index, FINE, { steep: 0.5, only: all });
  const W = columnWalls(house.position, house.index, FINE, { steep: 0.5 });
  // Assert
  assert.equal(W0.count, 0, 'nothing marked, nothing laid down');
  assert.equal(W1.count, W.count, 'everything marked, all of it laid down');
  assert.ok(W.count > 0, 'the skins are laid down');
});

test('a wall laid down is kept whole where the column it is in reads as an overhang lip', () => {
  // Arrange: three columns in a row across a battered skin's foot - outside under the eaves, the column just inside
  // the skin, the room - cast as the model is (each with its floor, a roof slab over it) and the skin's pieces laid
  // down in the middle one. With the pieces it is solid from the floor to the roof's top (within a gap of each), and
  // beside it the room's roof slab, the skin's upper part laid down under it, is a span over open room with the same
  // top: an overhang lip, by the cast alone
  const hit = (cell, y, up) => ({ cell, y, up });
  const cast = [hit(0, 0.8, 1), hit(0, 6.0, 1), hit(0, 5.0, 0), hit(1, 0.8, 1), hit(1, 6.0, 1), hit(1, 5.0, 0),
    hit(2, 0.8, 1), hit(2, 6.0, 1), hit(2, 5.0, 0)];
  const laid = [hit(1, 3.5, 1), hit(1, 1.5, 0), hit(1, 5.0, 1), hit(1, 3.5, 0), hit(2, 5.0, 1), hit(2, 3.0, 0)];
  const pack = (list) => ({ cell: Int32Array.from(list.map((h) => h.cell)), y: Float32Array.from(list.map((h) => h.y)), up: Uint8Array.from(list.map((h) => h.up)), tag: new Uint8Array(list.length), count: list.length });
  // Act
  const L = columnLayers(pack(cast), 3, { gap: 1.6, nx: 3, room: Infinity, walls: pack(laid) });
  // Assert: the middle column is solid from the floor to the roof's top, its pieces whole (no room under them)
  assert.ok(Math.abs(L.base[1] - 6.0) < 1e-6, `the column inside the skin solid to the roof's top (${L.base[1]}; over it ${JSON.stringify(L.over.filter((q) => q[0] === 1))})`);
  assert.equal(L.over.filter((q) => q[0] === 1).length, 0, 'nothing over it: no room opened under the skin');
  assert.deepEqual(L.over.filter((q) => q[0] === 2).map((q) => [q[1], q[2]]), [[3, 6]], 'the room beside it: its roof over it, the skin laid down under the roof');
});

test('a seam closed in a stair walked as a ramp is lowered with the landing (`lower`), not put back across the ramp', () => {
  // Arrange: a row of columns across the gap a model leaves between a stair's head and the walkway it climbs to (Ta-Koro's
  // west neighbourhood linking stair): the stair's side wall (7 m), the gap (the ground, 0.2 m: a seam a column wide),
  // the walkway (a deck 5.9 to 6.24 m over the ground). The ramp's level stretch takes in the gap's column: what is put
  // there between 5.6 and 6.59 m is lowered to 5.6 m (lib/ramps.mjs lowered, as the model's faces there were)
  const hit = (cell, y, up) => ({ cell, y, up });
  const cast = [hit(0, 7.0, 1), hit(1, 0.2, 1), ...[2, 3, 4].flatMap((c) => [hit(c, 0.2, 1), hit(c, 6.24, 1), hit(c, 5.9, 0)])];
  const pack = (list) => ({ cell: Int32Array.from(list.map((h) => h.cell)), y: Float32Array.from(list.map((h) => h.y)), up: Uint8Array.from(list.map((h) => h.up)), tag: new Uint8Array(list.length), count: list.length });
  const lower = (c, y) => (c === 1 && y > 5.6 && y <= 6.59 ? 5.6 : y);
  const o = { gap: 0.3, nx: 5, room: Infinity, seam: 1, seamDepth: 1.0 };
  const overAt = (L, c) => L.over.filter((q) => q[0] === c).map((q) => [Number(q[1].toFixed(3)), Number(q[2].toFixed(3))]);
  // Act
  const as = columnLayers(pack(cast), 5, o), low = columnLayers(pack(cast), 5, { ...o, lower });
  // Assert
  assert.deepEqual(as.seamCells, [1], 'the fixture: the gap is a seam');
  assert.deepEqual(overAt(as, 1), [[5.9, 6.24]], 'the fixture: closed with the walkway as it is');
  assert.deepEqual(low.seamCells, [1], 'closed all the same');
  assert.deepEqual(overAt(low, 1), [[5.6, 5.6]], 'closed with the walkway lowered under the ramp, as the landing is');
  assert.ok(Math.abs(low.base[1] - 0.2) < 1e-6, 'its ground as it was');
  for (const c of [2, 3, 4]) assert.deepEqual(overAt(low, c), [[5.9, 6.24]], `the walkway itself (column ${c}): as it is`);
});
