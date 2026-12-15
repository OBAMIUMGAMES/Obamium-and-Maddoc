// What stands on the island's grounds, as built (tools/matanui/06_scatter.py) and shipped (assets/world/matanui): the
// terrain overhaul's biome palettes (design/mata-nui/MATA_NUI_TERRAIN_OVERHAUL.md). The owner saw ice crystals on
// Ga-Wahi's grass (the scatter gave ice a share of Ko-Wahi's weight wherever it reached, grass or not) and beige
// rock on Mount Ihu's Ga-Wahi side (a rock on grass took its region's stone, and Ga-Wahi's was the tan cliff stone).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadIsland } from '../../../tools/matanui/traversecheck.mjs';
import { regionAt } from '../../../src/js/world/worldData.js';
import { parseKit } from '../../../src/js/world/propsData.js';
import { existsSync, readFileSync } from 'node:fs';

const isl = loadIsland();
const { meta, world } = isl, P = isl.props, MODELS = meta.props.models, STONES = meta.props.stones;
const NAMES = meta.materials.map((m) => m.name);
const g = world.grid;
/** The ground material under (x, z): the nearest sample's. */
function groundAt(x, z) {
  const i = Math.max(0, Math.min(g.nx - 1, Math.round((x - g.x0) / g.cell))), k = Math.max(0, Math.min(g.nz - 1, Math.round((z - g.z0) / g.cell)));
  return NAMES[world.mat[k * g.nx + i]];
}
// cold ground: snow, ice, snow among rock, and the bare rock and scree of the snowfields
const COLD = new Set(['snow', 'ice', 'snow_rock', 'rock_alpine', 'scree']);
// the desert's stones (Po-Wahi's own)
const DESERT = new Set(['cliff_tan', 'sandstone', 'canyon_strata']);
const IHU = world.landmark('mount_ihu');

test('an ice crystal stands only on cold ground, never on grass, soil or sand', () => {
  // Arrange / Act
  const warm = new Map();
  let n = 0;
  for (let i = 0; i < P.count; i++) {
    if (!MODELS[P.model(i)].name.startsWith('ice_')) continue;
    n++;
    const under = groundAt(P.x(i), P.z(i));
    if (!COLD.has(under)) warm.set(under, (warm.get(under) || 0) + 1);
  }
  // Assert
  assert.ok(n > 50, `${n} ice crystals placed`);
  assert.equal([...warm.values()].reduce((a, b) => a + b, 0), 0, `ice on warm ground: ${JSON.stringify(Object.fromEntries(warm))} of ${n}`);
});

/** The models whose `hue` byte is a stone (props.json `stones`): those with a stone part (a charred log's is a tint). */
const STONY = (() => {
  const kits = new Map(), out = new Set();
  MODELS.forEach((def, m) => {
    if (!kits.has(def.kit)) { const p = `assets/world/kits/${def.kit}.glb`; kits.set(def.kit, existsSync(p) ? parseKit(new Uint8Array(readFileSync(p))) : null); }
    const src = kits.get(def.kit) && kits.get(def.kit).get(def.name);
    if (src && src.lods[0].some((part) => part.material === 'stone' || part.material === 'scan')) out.add(m);
  });
  return out;
})();
/**
 * On Mount Ihu: within 750 m of its summit (its slopes down to the foothills over the Hura-Mafa, where the owner saw
 * beige rock), or higher than 120 m within 900 m of it. (Po-Wahi's desert reaches 800 m of the summit at its foot,
 * under 100 m high.)
 */
const onIhu = (x, z, y) => { const d = Math.hypot(x - IHU.at[0], z - IHU.at[1]); return d < 750 || (d < 900 && y > 120); };

test('desert stone lies only in Po-Wahi: no beige rock on Mount Ihu, in Ga-Wahi or anywhere else', () => {
  // Arrange / Act
  const po = meta.regions.order.indexOf('po'), astray = [];
  let rocks = 0, ihuRocks = 0;
  for (let i = 0; i < P.count; i++) {
    if (!STONY.has(P.model(i))) continue;
    rocks++;
    const def = MODELS[P.model(i)], stone = STONES[P.hue(i)], x = P.x(i), z = P.z(i), y = world.field.height(x, z);
    const ihu = onIhu(x, z, y);
    if (ihu) ihuRocks++;
    if (!DESERT.has(stone)) continue;
    if (regionAt(world, x, z) !== po || ihu) astray.push(`${def.name} of ${stone} at (${x.toFixed(0)}, ${z.toFixed(0)}) ${y.toFixed(0)} m${ihu ? ' on Mount Ihu' : ''}, on ${groundAt(x, z)}`);
  }
  // Assert
  assert.ok(rocks > 1000, `${rocks} rocks`);
  assert.ok(ihuRocks > 100, `${ihuRocks} rocks on Mount Ihu`);
  assert.equal(astray.length, 0, `${astray.length} rocks of desert stone outside Po-Wahi, e.g.\n${astray.slice(0, 8).join('\n')}`);
});

test('no desert rock in the ground on Mount Ihu: none above Po-Wahi\'s own country within 900 m of its summit', () => {
  // Arrange: Po-Wahi's desert at the mountain's foot lies under 100 m; above that within 900 m of the summit is the
  // mountain (02_surface.py gave its gentle ground to the region's grounds, Po-Wahi's sandstone with them)
  const f = world.field, desert = new Set([...DESERT].map((n) => NAMES.indexOf(n))), astray = new Map();
  let cells = 0;
  // Act
  for (let k = 0; k < g.nz; k++) {
    const z = g.z0 + k * g.cell;
    for (let i = 0; i < g.nx; i++) {
      const x = g.x0 + i * g.cell, p = k * g.nx + i;
      if (Math.hypot(x - IHU.at[0], z - IHU.at[1]) >= 900 || f.h[p] <= 100) continue;
      cells++;
      if (desert.has(world.mat[p])) astray.set(NAMES[world.mat[p]], (astray.get(NAMES[world.mat[p]]) || 0) + 1);
    }
  }
  // Assert
  assert.ok(cells > 100000, `${cells} cells of Mount Ihu`);
  assert.equal([...astray.values()].reduce((a, b) => a + b, 0), 0, `desert rock on Mount Ihu: ${JSON.stringify(Object.fromEntries(astray))} of ${cells} cells`);
});
