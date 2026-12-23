// The landmarks are placed at fixed heights, the island's ground is made anew by its pipeline: each stands on the
// ground that ships (the shrine of Ko-Koro once hung 2.8 m over it and Po-Koro's 7.9 m, when the mountain and the
// desert round them were reshaped). Task: 0.48.0, owner's brief "double check everything else".
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CONFIG } from '../../../src/js/config.js';
import { loadIsland } from '../../../tools/matanui/traversecheck.mjs';
import { Ground } from '../../../src/js/world/ground.js';
import { parseLandmark, landmarkMound } from '../../../src/js/world/landmarksData.js';

const LIST = JSON.parse(readFileSync(new URL('../../../assets/world/landmarks/landmarks.json', import.meta.url))).landmarks;
const island = loadIsland(), field = island.world.field;
const at = (id) => LIST.find((l) => l.id === id).at;
/** What a Suva is seated on: the bare ground, and in Ta-Koro the paved terraces that stand on it, in Ko-Koro the plaza and its pool,
 * in Po-Koro the town's own skin of sand, that goes down into the hollow. */
const SEATS = /^lm\/(ta_middle|ko_low|ko_high|po_ground_\d+)$/;
const paved = new Ground(island.world, CONFIG.matanui.ground);
for (const s of island.meta.structures.sites) for (const p of s.pieces) if (SEATS.test(p.m)) {
  const g = landmarkMound(parseLandmark(new Uint8Array(readFileSync(new URL(`../../../assets/world/landmarks/${p.m.slice(3)}.glb`, import.meta.url)))), CONFIG.matanui.landmarks.moundCell, []);
  paved.addMound({ x: p.x, z: p.z, y: p.y, yaw: p.yaw || 0, s: p.s || 1, g, id: p.m });
}
/** The ground's lowest and highest within `r` m of (x, z). */
function round(x, z, r) {
  let lo = Infinity, hi = -Infinity;
  for (let k = 0; k < 16; k++) for (const q of [0, r / 2, r]) {
    const h = paved.height(x + Math.sin(k * Math.PI / 8) * q, z + Math.cos(k * Math.PI / 8) * q, Infinity);
    lo = Math.min(lo, h); hi = Math.max(hi, h);
  }
  return { lo, hi };
}

for (const id of ['suva_ta', 'suva_po', 'suva_ko']) {
  test(`${id} stands on its village's ground: neither hung over it nor sunk in it`, () => {
    const [x, y, z] = at(id), g = round(x, z, 3.5);
    assert.ok(y - g.lo < 0.25, `its foot at ${y} m over ground as low as ${g.lo.toFixed(2)} m`);
    assert.ok(g.hi - y < 0.25, `its foot at ${y} m under ground as high as ${g.hi.toFixed(2)} m`);
  });
}
test('Kini-Nui\'s temple stands bedded in its ground', () => {
  const [x, y, z] = at('kini_temple'), g = round(x, z, 10);
  assert.ok(g.lo > y - 0.1 && g.hi < y + 1.0, `its ground ${g.lo.toFixed(2)}..${g.hi.toFixed(2)} m, its foot ${y} m`);
});
for (const q of CONFIG.matanui.onuMouths) {
  test(`the tunnel mouth ${q.id}: the ground before its door meets its sill`, () => {
    const h = field.height(q.arrive[0], q.arrive[1]);
    assert.ok(Math.abs(h - q.y) < 0.8, `ground ${h.toFixed(2)} m, sill ${q.y} m`);
  });
}
