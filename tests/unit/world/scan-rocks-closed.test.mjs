// The scanned rock kit (assets/world/kits/scan_rocks.glb, tools/envassets/scan_rocks.py) ships every model as a closed
// solid at every level: a scan is a shell captured from one side, and up to the corrective pass the cliffs, the coastal
// shelves and the ground-patch boulders were drawn as that open shell - seen from behind or below, a hollow (the
// owner's "incomplete photogrammetry rock meshes with exposed hollow backs"). The kit writer splits a vertex wherever
// its uv or its normal changes, so the levels are read welded by position: an edge that one face alone has is a hole
// in the rock, an edge of three or more faces is a fin or a fold, and two faces that walk their shared edge the same
// way face opposite sides (an inverted patch, the previews' magenta).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseKit } from '../../../src/js/world/propsData.js';

// (SCAN_ROCKS_DIR: another kit directory to check, as a rebuilt kit is before it is installed; the shipped one otherwise)
const DIR = process.env.SCAN_ROCKS_DIR ? new URL(`file://${process.env.SCAN_ROCKS_DIR.replace(/\/?$/, '/')}`) : new URL('../../../assets/world/kits/', import.meta.url);
const KIT = () => parseKit(new Uint8Array(readFileSync(new URL('scan_rocks.glb', DIR))));
const TABLE = () => JSON.parse(readFileSync(new URL('rockdetail.json', DIR), 'utf8'));

/**
 * The edges of a level's parts, welded by exact position: how many are on one face only (open), on three or more
 * (non-manifold), and walked the same way by both of their two faces (inverted neighbours). Triangles whose corners
 * weld together (no area) are skipped.
 */
function edgeCounts(parts) {
  const ids = new Map();
  const id = (P, i) => {
    const key = `${P[i * 3]},${P[i * 3 + 1]},${P[i * 3 + 2]}`;
    let k = ids.get(key);
    if (k === undefined) { k = ids.size; ids.set(key, k); }
    return k;
  };
  const edges = new Map();
  for (const part of parts) {
    const P = part.position, I = part.index;
    for (let t = 0; t + 2 < I.length; t += 3) {
      const v = [id(P, I[t]), id(P, I[t + 1]), id(P, I[t + 2])];
      if (v[0] === v[1] || v[1] === v[2] || v[0] === v[2]) continue;
      for (let k = 0; k < 3; k++) {
        const a = v[k], b = v[(k + 1) % 3], key = a < b ? `${a},${b}` : `${b},${a}`;
        const e = edges.get(key) || { n: 0, forward: 0 };
        e.n++;
        if (a < b) e.forward++;
        edges.set(key, e);
      }
    }
  }
  let open = 0, nonManifold = 0, inverted = 0;
  for (const e of edges.values()) {
    if (e.n === 1) open++;
    else if (e.n > 2) nonManifold++;
    else if (e.forward !== 1) inverted++;
  }
  return { open, nonManifold, inverted, edges: edges.size };
}

test('every scanned rock is a closed solid at every level it ships: no open edge, no fin, no inverted neighbour', () => {
  // Arrange: the kit as the game reads it, and the models its table lists
  const kit = KIT(), table = TABLE();
  const bad = [];
  let levels = 0;
  // Act
  for (const [name, model] of kit) {
    model.lods.forEach((parts, level) => {
      if (!parts) return;
      levels++;
      const c = edgeCounts(parts);
      if (c.open || c.nonManifold || c.inverted) bad.push(`${name} lod${level}: ${c.open} open, ${c.nonManifold} non-manifold, ${c.inverted} inverted of ${c.edges} edges`);
    });
  }
  // Assert
  assert.deepEqual([...kit.keys()].sort(), Object.keys(table.models).sort(), 'the kit and its table list the same models');
  assert.ok(levels >= 4 * Object.keys(table.models).length - 2, `levels read: ${levels}`);
  assert.deepEqual(bad, []);
});

test('the open-edge count sees a hole: a closed box has none, the same box without its lid has four', () => {
  // Arrange: a unit box as one part (its corners repeated per face, as the kit writer splits them), and without its top
  const corners = [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1], [0, 1, 0], [1, 1, 0], [1, 1, 1], [0, 1, 1]];
  const quads = [[0, 1, 2, 3], [4, 7, 6, 5], [0, 4, 5, 1], [1, 5, 6, 2], [2, 6, 7, 3], [3, 7, 4, 0]];
  const make = (faces) => {
    const position = [], index = [];
    for (const q of faces) {
      const base = position.length / 3;
      for (const c of q) position.push(...corners[c]);
      index.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
    return [{ position: Float32Array.from(position), index: Uint32Array.from(index) }];
  };
  // Act
  const closed = edgeCounts(make(quads)), open = edgeCounts(make(quads.filter((_, i) => i !== 1)));
  const flipped = edgeCounts(make(quads.map((q, i) => (i === 3 ? [...q].reverse() : q))));
  // Assert
  assert.deepEqual([closed.open, closed.nonManifold, closed.inverted], [0, 0, 0]);
  assert.equal(open.open, 4);
  assert.equal(flipped.inverted, 4);
});
