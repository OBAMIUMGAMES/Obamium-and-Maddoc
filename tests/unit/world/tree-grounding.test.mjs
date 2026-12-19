// How the island's trees, logs, shrubs and ferns meet the ground (the owner, on the 0.34.0 APK: "on sloping terrain
// many trees appear to be floating or not connected to the ground, fix it, do not put the trees parallel to the
// ground"), on the island as built (tools/matanui/06_scatter.py, HULLS for the flora kit) and as the game seats it
// (src/js/world/propsData.js propSeat): each stands at the lowest ground under its root flare - upright, its uphill
// roots in the hill - so no corner of its foot is left over the ground. (Before, a flora model had no foot and stood at
// the ground at its axis: a giant's 4 m flare on a 30-degree hillside hung 2 m clear of it.)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { propSeat, propFoot } from '../../../src/js/world/propsData.js';
import { loadIsland } from '../../../tools/matanui/traversecheck.mjs';

const isl = loadIsland();
const MODELS = isl.meta.props.models, P = isl.props;
const height = (x, z) => isl.world.field.height(x, z);
// what of the flora kit is too small to hang (06_scatter.py _FOOTED)
const SMALL = /^(grass|moss)/;
// a corner of a foot hangs where it stands more than this over the ground (m)
const HANG = 0.05;

test('every tree, log, shrub and fern of the flora kit has a foot outline', () => {
  // Arrange / Act
  const missing = MODELS.filter((m) => m.kit === 'flora' && !SMALL.test(m.name) && !propFoot(m)).map((m) => m.name);
  // Assert
  assert.ok(MODELS.some((m) => m.kit === 'flora' && m.class === 'tree'), 'the island has trees');
  assert.deepEqual(missing, [], `without a foot: ${missing.join(', ')}`);
});

test('no tree, log, shrub or fern hangs a corner of its foot over the ground, on slopes as on flat ground', () => {
  // Arrange / Act
  const hanging = [];
  let n = 0, steep = 0;
  for (let i = 0; i < P.count; i++) {
    const def = MODELS[P.model(i)];
    if (def.kit !== 'flora' || SMALL.test(def.name)) continue;
    const foot = propFoot(def);
    const x = P.x(i), z = P.z(i), s = P.size(i), yaw = P.yaw(i), c = Math.cos(yaw), sn = Math.sin(yaw);
    const y = propSeat(def, x, z, s, yaw, height, isl.world.field);
    let worst = 0, rise = 0;
    for (const [lx, lz] of foot) {
      const g = height(x + (lx * c + lz * sn) * s, z + (-lx * sn + lz * c) * s);
      worst = Math.max(worst, y - g);
      rise = Math.max(rise, g - y);
    }
    n++;
    if (rise > 0.25 * Math.max(...foot.map(([a, b]) => Math.hypot(a, b))) * s) steep++;
    if (worst > HANG) hanging.push(`${def.name} at (${x.toFixed(1)}, ${z.toFixed(1)}) size ${s.toFixed(2)}: ${worst.toFixed(2)} m over`);
  }
  // Assert
  assert.ok(n > 1000, `${n} flora placed`);
  assert.ok(steep > 50, `${steep} of them stand on a slope (the case the fix is for)`);
  assert.equal(hanging.length, 0, `${hanging.length} of ${n} hang over the ground, e.g.\n${hanging.slice(0, 8).join('\n')}`);
});
