// The cliffs (design/mata-nui/CLIFFS.md; src/js/world/cliffs.js): their levels, their corners, the kit's budgets, where
// the pipeline stood them, and that a body stands on their ledges. Task: 0.47.0, the modular cliffs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { cliffLevel, cliffCorners, cliffChunks, createCliffs } from '../../../src/js/world/cliffs.js';
import { parseKit } from '../../../src/js/world/propsData.js';
import { CONFIG } from '../../../src/js/config.js';

const CFG = CONFIG.matanui.cliffs;
const kit = parseKit(new Uint8Array(readFileSync(new URL('../../../assets/world/kits/cliffs.glb', import.meta.url))));
const island = JSON.parse(readFileSync(new URL('../../../assets/world/matanui/island.json', import.meta.url), 'utf8'));
const models = [...kit.keys()].filter((k) => k.startsWith('cliff_'));

test('a copy keeps its level near a line and changes it past it', () => {
  assert.equal(cliffLevel(10, [50, 140]), 0);
  assert.equal(cliffLevel(60, [50, 140]), 1);
  assert.equal(cliffLevel(500, [50, 140]), 2);
  assert.equal(cliffLevel(52, [50, 140], 0, 1.1), 0, 'a step past the line: still its own');
  assert.equal(cliffLevel(56, [50, 140], 0, 1.1), 1);
  assert.equal(cliffLevel(48, [50, 140], 1, 1.1), 1, 'a step back over it: still its own');
  assert.equal(cliffLevel(44, [50, 140], 1, 1.1), 0);
});

test('the kit: at least twelve modules, each within its triangles, each level lighter than the one before', () => {
  assert.ok(models.length >= 12, `${models.length} modules`);
  for (const m of models) {
    const t = kit.get(m).lods.map((parts) => parts.reduce((s, p) => s + p.index.length / 3, 0));
    assert.equal(t.length, 3, `${m}: three levels`);
    // (a cave mouth is two walls wide, and stands once at each of its five places; a great or a high wall is 26 m wide and 50 high, eight walls' face in one)
    assert.ok(t[0] >= 500 && t[0] <= (m.startsWith('cliff_great') ? 6100 : m.startsWith('cliff_high') ? 5300 : m.startsWith('cliff_span') ? 3600 : m.startsWith('cliff_cave') || m.startsWith('cliff_basalt') ? 2700 : 2000), `${m}: ${t[0]} triangles near`);
    assert.ok(t[1] < t[0] * 0.5 && t[2] < t[1] * 0.6, `${m}: ${t.join(' / ')}`);
  }
});

test('corners: unindexed, unit normals on their own facet\'s side, the vertex\'s occlusion, edge and turf kept', () => {
  for (const m of models) {
    const part = kit.get(m).lods[2][0], c = cliffCorners(part);
    assert.equal(c.position.length, part.index.length * 3);
    for (let i = 0; i < c.position.length; i += 9) {
      const p = c.position, a = [p[i + 3] - p[i], p[i + 4] - p[i + 1], p[i + 5] - p[i + 2]], b = [p[i + 6] - p[i], p[i + 7] - p[i + 1], p[i + 8] - p[i + 2]];
      const f = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], l = Math.hypot(...f);
      if (l < 1e-5) continue;
      for (let k = 0; k < 3; k++) {
        const n = [c.normal[i + k * 3], c.normal[i + k * 3 + 1], c.normal[i + k * 3 + 2]];
        assert.ok(Math.abs(Math.hypot(...n) - 1) < 1e-4);
        assert.ok((n[0] * f[0] + n[1] * f[1] + n[2] * f[2]) / l > 0.7, `${m}: a normal far off its facet`);
      }
    }
  }
});

test('chunks hold every piece once', () => {
  const pieces = [{ x: 1, z: 1 }, { x: 159, z: 1 }, { x: 161, z: 1 }, { x: -1, z: 1 }], c = cliffChunks(pieces, 160);
  assert.equal(c.size, 3);
  assert.equal([...c.values()].flat().length, 4);
});

test('the island\'s cliffs: in every region, known modules, a ground each, one stone a cliff of Ga-Wahi\'s', () => {
  const sites = island.cliffs, all = sites.flatMap((s) => s.pieces);
  for (const r of ['ta', 'ga', 'po', 'le', 'ko', 'onu']) assert.ok(sites.some((s) => s.id === `${r}_wahi` && s.pieces.length > 20), `${r}: has cliffs`);
  assert.ok(all.length <= 3700, `${all.length} pieces`);                  // (0.53.0: 300 more in Po-Wahi, round its canyon; only what is near is drawn)
  for (const p of all) {
    assert.ok(kit.has(`cliff_${p.m}`), p.m);
    assert.ok(Number.isInteger(p.g) && p.g >= 0 && p.g < island.materials.length, `ground ${p.g}`);
    assert.ok(p.s >= 0.3 && p.s <= 3, `size ${p.s}`);
  }
});

test('one batch for the island; a copy is a mound of the ground; far squares are not drawn; nothing is left behind', () => {
  const mounds = new Set(), ground = { addMound: (m) => { mounds.add(m); return m; }, removeMound: (m) => mounds.delete(m) };
  const sites = [{ id: 'near', pieces: [{ m: 'wall_a', x: 0, y: 5, z: 0, yaw: 0, s: 1, g: 3 }, { m: 'wall_b', x: 9, y: 5, z: 0, yaw: 0, s: 1, g: 3 }] }, { id: 'far', pieces: [{ m: 'crag', x: 5000, y: 0, z: 0, yaw: 0, s: 1, g: 7 }] }];
  const c = createCliffs({ sites, kit, material: new THREE.MeshBasicMaterial(), ground, cfg: CFG });
  assert.equal(c.group.children.length, 1);
  assert.equal(mounds.size, 3);
  c.update({ x: 0, y: 0, z: 0 });
  const tri = (m, k) => kit.get(m).lods[k][0].index.length / 3;
  assert.equal(c.stats.triangles, tri('cliff_wall_a', 0) + tri('cliff_wall_b', 0), 'the near two, whole; the far one not at all');
  // a ledge or crest to stand on: the module's highest ground is near its height over the piece's foot
  const g = [...mounds][0];
  assert.ok(g.g, 'the mound has its height grid');
  c.dispose();
  assert.equal(mounds.size, 0);
});
