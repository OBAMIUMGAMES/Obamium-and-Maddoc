// Models nothing places are left out of the game's kits (tools/kitprune.mjs), and the rest come through whole.
// Task: #47 (the owner: "check for unused assets still in the game files that occupy unnecessary space").
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { namesIn, namesQuoted, pruneKit } from '../../../tools/kitprune.mjs';
import { parseKit } from '../../../src/js/world/propsData.js';

const kit = (id) => new Uint8Array(readFileSync(new URL(`../../../assets/world/kits/${id}.glb`, import.meta.url)));

test('names are found in a listing and in code', () => {
  const n = namesIn({ a: [{ kit: 'x', name: 'oak' }], cliffs: [{ m: 'crag' }] });
  assert.ok(n.has('oak') && n.has('cliff_crag') && !n.has('elm'));
  assert.ok(namesQuoted("get('elm') + `ash`").has('elm'));
});

test('what is kept is the same, vertex for vertex; what is not used is gone', () => {
  const src = kit('rocks'), whole = parseKit(src), names = [...whole.keys()], keep = new Set(names.filter((_, i) => i % 2));
  const { bytes, dropped } = pruneKit(src, keep), cut = parseKit(bytes);
  assert.deepEqual([...cut.keys()].sort(), [...keep].sort());
  assert.equal(dropped.length, names.length - keep.size);
  assert.ok(bytes.length < src.length);
  for (const n of keep) assert.deepEqual(cut.get(n), whole.get(n), n);
});

test('a kit used whole is left as it is', () => {
  const src = kit('rocks'), { bytes } = pruneKit(src, new Set(parseKit(src).keys()));
  assert.equal(bytes, src);
});

test('every model the island places, of every kit, is in what the game carries', () => {
  const island = JSON.parse(readFileSync(new URL('../../../assets/world/matanui/island.json', import.meta.url), 'utf8')), used = namesIn(island);
  const placed = new Map(), add = (k, n) => { if (!placed.has(k)) placed.set(k, new Set()); placed.get(k).add(n); };
  for (const m of island.props.models) add(m.kit, m.name);
  for (const c of island.cliffs) for (const p of c.pieces) add('cliffs', `cliff_${p.m}`);
  for (const s of island.structures.sites) for (const p of s.pieces) { const [k, n] = p.m.split('/'); if (k !== 'lm') add(k, n); }
  assert.ok(placed.size >= 4);                                        // (0.57.0: every village is landmarks' pieces: the rocks, the scans, the plants and the cliffs are left)
  for (const [id, names] of placed) {
    const cut = parseKit(pruneKit(kit(id), used, id).bytes);
    for (const n of names) assert.ok(cut.has(n), `${id}/${n}`);
  }
});
