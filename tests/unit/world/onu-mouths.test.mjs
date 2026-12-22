// The Onu-Koro tunnels' surface mouths (design/mata-nui/ONU_KORO_UNDERWORLD.md, "The surface mouths"; landmarks
// `onu_mouth_<id>`, tools/landmarks/onu_mouths.py): each doorway's trigger (CONFIG.matanui.onuMouths) stands in its
// landmark's bore at its sill's height, the walker coming up stands before its door facing out of the hill, and the
// bore has headroom for the tallest fighter. Task: 0.38.0, surface mouths.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CONFIG } from '../../../src/js/config.js';
import { toLocal } from '../../../src/js/world/landmarksData.js';
import { cliffGrid } from '../../../src/js/world/cliffs.js';
import { parseKit } from '../../../src/js/world/propsData.js';
import { moundHeight } from '../../../src/js/world/ground.js';

const LIST = JSON.parse(readFileSync(new URL('../../../assets/world/landmarks/landmarks.json', import.meta.url))).landmarks;
const LANDMARK = { po: 'onu_mouth_po', ko: 'onu_mouth_ko', papa_nihu: 'onu_mouth_pn', ta: 'onu_mouth_ta', le: 'onu_mouth_le' };
const TALLEST = CONFIG.toaku ? CONFIG.toaku.height || 3.6 : 3.6;     // (Toaku: 3.6 m)

test('five surface mouths, one to each tunnel the lore names (no Ga-Wahi mouth)', () => {
  const ids = CONFIG.matanui.onuMouths.map((q) => q.id).sort();
  assert.deepEqual(ids, ['ko', 'le', 'papa_nihu', 'po', 'ta']);
  assert.equal(new Set(CONFIG.matanui.onuMouths.map((q) => q.to)).size, 5, 'each leads to its own mouth underground');
});

for (const q of CONFIG.matanui.onuMouths) {
  test(`${q.id}: the doorway's trigger is in its landmark's bore, the way out before its door`, () => {
    const L = LIST.find((l) => l.id === LANDMARK[q.id]);
    assert.ok(L, `landmark ${LANDMARK[q.id]} is exported`);
    // (the site's frame: glTF x across the door, z = -(Blender y): + into the hill)
    const [ax, az] = toLocal(L, q.at[0], q.at[1]);
    assert.ok(Math.abs(ax) < 0.3, `trigger ${ax.toFixed(2)} m off the door's middle`);
    assert.ok(az > 0.5 && az < 3.0, `trigger ${az.toFixed(2)} m inside the threshold`);
    assert.ok(Math.abs(q.y - L.at[1]) < 0.2, `trigger height ${q.y} at the sill ${L.at[1]}`);
    const c = L.clear && L.clear[0];
    assert.ok(c, 'the bore has a headroom clip');
    assert.ok(q.r <= (c.x[1] - c.x[0]) / 2 + 1.0, `trigger radius ${q.r} m fits the doorway`);
    assert.ok(c.head >= TALLEST + 0.3, `headroom ${c.head} m over the tallest fighter's ${TALLEST} m`);
    const [rx, rz] = toLocal(L, q.arrive[0], q.arrive[1]);
    assert.ok(Math.abs(rx) < 0.5 && rz < -5 && rz > -9, `arrival (${rx.toFixed(2)}, ${rz.toFixed(2)}) is before the door`);
    // facing: 0 is +z, pi/2 is +x; one metre that way is further out of the hill
    const [fx, fz] = toLocal(L, q.arrive[0] + Math.sin(q.facing), q.arrive[1] + Math.cos(q.facing));
    assert.ok(fz - rz < -0.95 && Math.abs(fx - rx) < 0.3, 'coming up, he faces out of the hill');
  });
}

test('the mouths\' tunnel dark and glow are drawn unlit; the rock they open in is the cliff kit\'s', () => {
  for (const id of Object.values(LANDMARK)) {
    const L = LIST.find((l) => l.id === id);
    const m = L.materials;
    assert.ok(!Object.keys(m).some((k) => /_(rock|vine)$/.test(k)), `${id}: no rock of its own (the owner: "the old look looks out of place")`);
    for (const [k, v] of Object.entries(m)) if (/_(void|glow)$/.test(k)) assert.equal(v.unlit, true, `${id}: ${k} unlit`);
    assert.ok(Object.keys(m).some((k) => k.endsWith('_void')), `${id}: the tunnel's dark`);
    assert.equal(L.rock[0].m, id === 'onu_mouth_le' ? 'cave_mouth' : 'cave_gate', `${id}: a module with a way in at its threshold`);
  }
});

test('the rock is stood where each mouth is, and a body walks in through it and stands on its top', () => {
  const kit = parseKit(new Uint8Array(readFileSync(new URL('../../../assets/world/kits/cliffs.glb', import.meta.url))));
  const stood = JSON.parse(readFileSync(new URL('../../../assets/world/matanui/island.json', import.meta.url))).cliffs.find((s) => s.id === 'onu_mouths').pieces;
  for (const id of Object.values(LANDMARK)) {
    const L = LIST.find((l) => l.id === id), r = L.rock[0];
    const p = stood.find((q) => q.m === r.m && Math.hypot(q.x - L.at[0], q.z - L.at[2]) < 0.1);
    assert.ok(p, `${id}: its rock is on the island`);
    assert.ok(Math.abs(p.y - L.at[1]) < 0.02 && Math.abs(p.yaw - L.yaw) < 0.001, `${id}: at its sill, turned as it is`);
    const g = cliffGrid(kit, r.m, CONFIG.matanui.cliffs);
    const at = (bx, by) => moundHeight(g, bx / r.s, -by / r.s) * r.s;
    // (the walker is taken down 1.2 m inside: CONFIG.matanui.onuMouths)
    const half = L.clear[0].x[1] - 0.3;
    for (const bx of [-half, 0, half]) for (let by = 5; by > -3.5; by -= 0.5) {
      const h = at(bx, by);
      assert.ok(!(h > 0.35), `${id}: nothing in the way at (${bx.toFixed(1)}, ${by}): ${h}`);
    }
    assert.ok(at(5.5, -3) > 3, `${id}: rock beside the door`);
  }
});
