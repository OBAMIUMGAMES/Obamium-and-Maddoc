// The village importer's edits (tools/villages/lib/edits.mjs): a part moved, stretched about a point or dropped.
import test from 'node:test';
import assert from 'node:assert/strict';
import { applyEdits } from '../../../tools/villages/lib/edits.mjs';

/** A part: a named triangle (the corners given) with an up normal at each corner. */
const part = (node, ...corners) => ({ node, position: Float32Array.from(corners.flat()), normal: Float32Array.from(corners.flatMap(() => [0, 1, 0])), index: Uint32Array.from([0, 1, 2]) });

test('a moved part is where the edit puts it and the others stay', () => {
  const parts = [part('Bridgehead', [0, 0, 150], [10, 0, 150], [0, 0, 160]), part('Bridge', [0, 0, 140], [1, 0, 140], [0, 0, 141])];
  applyEdits(parts, [{ match: '^Bridgehead$', move: [0, 0, -10] }]);
  assert.deepEqual([...parts[0].position], [0, 0, 140, 10, 0, 140, 0, 0, 150]);
  assert.deepEqual([...parts[1].position], [0, 0, 140, 1, 0, 140, 0, 0, 141]);
});

test('a stair stretched from its head keeps its head and lengthens its run, its slope flattened in the normals', () => {
  // a ramp rising 1 m a metre from its foot (z 0, y 0) to its head (z -4, y 4), its normal square to the slope
  const s = Math.SQRT1_2, ramp = part('Stair', [0, 0, 0], [2, 0, 0], [0, 4, -4]);
  ramp.normal.set([0, s, s, 0, s, s, 0, s, s]);
  applyEdits([ramp], [{ match: 'Stair', scale: [1, 1, 2], about: [0, 0, -4] }]);
  assert.deepEqual([...ramp.position], [0, 0, 4, 2, 0, 4, 0, 4, -4]);        // the head where it was, the foot 4 m further
  // the slope is now 1 in 2: the normal (0, 2, 1) made unit
  const n = [ramp.normal[0], ramp.normal[1], ramp.normal[2]];
  assert.ok(Math.abs(n[0]) < 1e-6 && Math.abs(n[1] - 2 / Math.sqrt(5)) < 1e-6 && Math.abs(n[2] - 1 / Math.sqrt(5)) < 1e-6, `normal ${n}`);
});

test('a removed part is gone and the edit says how many it took', () => {
  const parts = [part('Banded barrel · 068', [0, 0, 0], [1, 0, 0], [0, 0, 1]), part('Banded barrel · 069', [5, 0, 0], [6, 0, 0], [5, 0, 1])];
  const said = applyEdits(parts, [{ name: 'barrel inside the stair', match: '^Banded barrel · 068$', remove: true }]);
  assert.deepEqual(parts.map((p) => p.node), ['Banded barrel · 069']);
  assert.match(said[0], /barrel inside the stair.*1 primitives removed/);
});

test('an edit that matches nothing stops the import, and so does one that does nothing', () => {
  assert.throws(() => applyEdits([part('Bridge', [0, 0, 0], [1, 0, 0], [0, 0, 1])], [{ match: '^Bridgehead$', move: [0, 0, 1] }]), /matches no part/);
  assert.throws(() => applyEdits([part('Bridge', [0, 0, 0], [1, 0, 0], [0, 0, 1])], [{ match: 'Bridge' }]), /neither moves, scales, removes nor adds/);
  assert.throws(() => applyEdits([part('Bridge', [0, 0, 0], [1, 0, 0], [0, 0, 1])], [{ match: 'Bridge', scale: [1, 0, 1] }]), /each must be over 0/);
});

/** The corners' bounds of a part: [[x0, y0, z0], [x1, y1, z1]], to 3 places. */
const bounds = (p) => {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < p.position.length; i += 3) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], p.position[i + a]); hi[a] = Math.max(hi[a], p.position[i + a]); }
  return [lo, hi].map((v) => v.map((x) => Math.round(x * 1000) / 1000 + 0));
};

test('an added box stands in each matched node\'s own frame (moved, turned and sized with it), once a node, in the named material', () => {
  // two houses of one kind: one where its file put it (its own frame the file's), one moved 10 m along x, turned a
  // quarter about +y (+x to -z, +z to +x) and twice the size; the first is two primitives (stone, windows): one door
  const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], M = [0, 0, -2, 0, 0, 2, 0, 0, 2, 0, 0, 0, 10, 0, 0, 1];
  const a = { ...part('House · 1', [0, 0, 0], [1, 0, 0], [0, 0, 1]), matrix: I }, a2 = { ...part('House · 1', [0, 2, 0], [1, 2, 0], [0, 2, 1]), matrix: I };
  const b = { ...part('House · 2', [10, 0, 0], [11, 0, 0], [10, 0, 1]), matrix: M }, barrel = { ...part('Barrel', [5, 0, 5], [6, 0, 5], [5, 0, 6]), matrix: I };
  const parts = [a, a2, b, barrel];
  const said = applyEdits(parts, [{ name: 'doors, shut', match: '^House', add: { part: 'door', box: [2, 2, 0.2], at: [0, 1, 5], material: 'Timber', uv: 0.5 } }],
    [{ name: 'Stone' }, { name: 'Timber' }]);
  const doors = parts.filter((p) => / · door$/.test(p.node));
  assert.deepEqual(doors.map((p) => p.node), ['House · 1 · door', 'House · 2 · door']);
  assert.match(said[0], /doors, shut.*door added to 2 nodes/);
  for (const d of doors) assert.equal(d.material, 1);
  // the box in its own frame: x -1..1, y 0..2, z 4.9..5.1; the second house's, moved, turned and doubled
  assert.deepEqual(bounds(doors[0]), [[-1, 0, 4.9], [1, 2, 5.1]]);
  assert.deepEqual(bounds(doors[1]), [[19.8, 0, -2], [20.2, 4, 2]]);
  for (const d of doors) {
    assert.equal(d.index.length, 36);                                     // 6 faces, 2 triangles each
    // every triangle turns its front outward: its winding's normal agrees with its corners' normals (unit length)
    for (let t = 0; t < d.index.length; t += 3) {
      const [i, j, k] = [d.index[t], d.index[t + 1], d.index[t + 2]].map((v) => v * 3), P = d.position, N = d.normal;
      const e1 = [P[j] - P[i], P[j + 1] - P[i + 1], P[j + 2] - P[i + 2]], e2 = [P[k] - P[i], P[k + 1] - P[i + 1], P[k + 2] - P[i + 2]];
      const f = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
      assert.ok(f[0] * N[i] + f[1] * N[i + 1] + f[2] * N[i + 2] > 0, `${d.node}: triangle ${t / 3} faces inward`);
      assert.ok(Math.abs(Math.hypot(N[i], N[i + 1], N[i + 2]) - 1) < 1e-6);
    }
  }
  // its texture laid out in its own metres at `uv` a metre: the 2 x 2 m face spans 1 x 1
  const front = doors[0], us = [], vs = [];
  for (let v = 0; v < front.position.length / 3; v++) if (Math.abs(front.position[v * 3 + 2] - 5.1) < 1e-6 && front.normal[v * 3 + 2] > 0.5) { us.push(front.uv[v * 2]); vs.push(front.uv[v * 2 + 1]); }
  assert.equal(us.length, 4);
  assert.ok(Math.abs(Math.max(...us) - Math.min(...us) - 1) < 1e-6 && Math.abs(Math.max(...vs) - Math.min(...vs) - 1) < 1e-6, `u ${us} v ${vs}`);
  assert.deepEqual(parts.slice(0, 4), [a, a2, b, barrel]);                // (the source's own parts untouched)
});

test('an added box in a material the source has not, or on a part with no frame, stops the import', () => {
  const p = { ...part('House · 1', [0, 0, 0], [1, 0, 0], [0, 0, 1]), matrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] };
  assert.throws(() => applyEdits([p], [{ match: 'House', add: { part: 'door', box: [1, 1, 1], at: [0, 0, 0], material: 'Oak' } }], [{ name: 'Timber' }]), /material "Oak"/);
  assert.throws(() => applyEdits([part('House · 1', [0, 0, 0], [1, 0, 0], [0, 0, 1])], [{ match: 'House', add: { part: 'door', box: [1, 1, 1], at: [0, 0, 0], material: 'Timber' } }], [{ name: 'Timber' }]), /no frame/);
});

test('a box added thinner in plan than the collision can see stops the import, its node\'s size counted; one just thick enough is a wall no point crosses', async () => {
  // the collision casts a point down every `cell` m (lib/columns.mjs): a leaf thinner than cell x √2 in plan is caught
  // only here and there, a dotted line a body walks through (Ta-Koro's first leaves, 0.12 m: TAKORO-CHECKPOINT, TK 6)
  const { columnHits } = await import('../../../tools/villages/lib/columns.mjs');
  const cell = 0.25, mats = [{ name: 'Timber' }];
  // a house's frame (column-major): sized s, turned `deg` about +y, standing at (3.1, 0, -2.7)
  const frame = (deg, s) => { const a = deg * Math.PI / 180, c = Math.cos(a) * s, n = Math.sin(a) * s; return [c, 0, -n, 0, 0, s, 0, 0, n, 0, c, 0, 3.1, 0, -2.7, 1]; };
  const house = (deg, s) => ({ ...part('House · 1', [0, 0, 0], [1, 0, 0], [0, 0, 1]), matrix: frame(deg, s) });
  const door = (d) => ({ name: 'doors, shut', match: '^House', add: { part: 'door', box: [1.94, 2.3, d], at: [0, 1.7, 4.2], material: 'Timber' } });

  // the first leaf, 0.12 m, on the smallest house (0.81): 0.10 m in plan; 0.4 m does at full size but not at 0.81
  assert.throws(() => applyEdits([house(8, 0.81)], [door(0.12)], mats, { cell }), /"doors, shut".*House · 1.*0\.10 m thick in plan.*0\.35 m/);
  assert.doesNotThrow(() => applyEdits([house(8, 1)], [door(0.4)], mats, { cell }));
  assert.throws(() => applyEdits([house(8, 0.81)], [door(0.4)], mats, { cell }), /0\.32 m thick in plan/);
  assert.doesNotThrow(() => applyEdits([house(8, 0.81)], [door(0.12)], mats));      // (no cell given: no collision to see it)

  // the least it lets through, cast down through the columns at any turn: from one side of it no step of a point
  // between columns (4 ways, inside its length) reaches the other side
  const least = cell * Math.SQRT2 / 0.81;
  for (const deg of [0, 8, 22.5, 45, 67, 90, 133]) {
    const parts = [house(deg, 0.81)];
    applyEdits(parts, [door(least)], mats, { cell });
    const leaf = parts[1], grid = { x0: -20.03, z0: -20.07, cell, nx: 200, nz: 200 };
    const hits = columnHits(leaf.position, leaf.index, grid, { minUp: 0.5 }), solid = new Set();
    for (let h = 0; h < hits.count; h++) if (hits.up[h]) solid.add(hits.cell[h]);
    // a column's place in the leaf's own plan: u along it, v across it (from its middle)
    const a = deg * Math.PI / 180, mx = 3.1 + Math.sin(a) * 4.2 * 0.81, mz = -2.7 + Math.cos(a) * 4.2 * 0.81;
    const uv = (c) => { const x = grid.x0 + (c % grid.nx) * cell - mx, z = grid.z0 + Math.floor(c / grid.nx) * cell - mz; return [x * Math.cos(a) - z * Math.sin(a), x * Math.sin(a) + z * Math.cos(a)]; };
    const inside = (c) => { const [u, v] = uv(c); return Math.abs(u) <= 0.97 * 0.81 - 0.1 && Math.abs(v) <= 1.5; };
    const seen = new Set(), todo = [];
    for (let c = 0; c < grid.nx * grid.nz; c++) if (inside(c) && !solid.has(c) && uv(c)[1] < -0.6) { seen.add(c); todo.push(c); }
    assert.ok(todo.length > 10, `${deg}°: the near side is there`);
    while (todo.length) {
      const c = todo.pop();
      assert.ok(uv(c)[1] < 0.6, `${deg}°: a point gets across the leaf at column ${c} (${uv(c).map((v) => v.toFixed(2))})`);
      for (const n of [c - 1, c + 1, c - grid.nx, c + grid.nx]) if (!seen.has(n) && !solid.has(n) && inside(n)) { seen.add(n); todo.push(n); }
    }
  }
});
