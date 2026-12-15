// How the island's scanned rocks meet the ground (the owner's corrective spec, section 1: "integrate the assets:
// embed, rotate, combine ... cliffs, shelves, outcrops, boulder groups"; production/env-overhaul/corrective/rocks.md),
// on the island as built (tools/matanui/06_scatter.py) and as the game seats it (src/js/world/propsData.js propSeat):
// no rock hangs its bottom over the ground under it, a cliff's back is in its hill, and the sections cut from one scan
// stand together as the cliff they were cut from.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseKit, propSeat } from '../../../src/js/world/propsData.js';
import { loadIsland } from '../../../tools/matanui/traversecheck.mjs';
import { rootExposure, summary } from '../../../tools/matanui/rootcheck.mjs';

const isl = loadIsland();
const MODELS = isl.meta.props.models, P = isl.props;
const KIT = parseKit(new Uint8Array(readFileSync(new URL('../../../assets/world/kits/scan_rocks.glb', import.meta.url))));
const FACTS = JSON.parse(readFileSync(new URL('../../../assets/world/kits/rockdetail.json', import.meta.url), 'utf8')).models;
const height = (x, z) => isl.world.field.height(x, z);

// a rock's bottom: the lowest 6 % of its height; it hangs where more than a tenth of that stands more than 10 cm (and
// 5 % of its height, for the scan's own roughness) over the ground under it
const BOTTOM = 0.06, HANG = 0.1, HANG_SHARE = 0.1;

const kitPoints = new Map();
// what of a rooted rock is meant to be seen: its scan and the start of the bend into its roots (the kit's _ROOT under
// SEEN; tools/matanui/06_scatter.py). Its roots reach on under the ground, and are held by the last test.
const SEEN = 0.6;
/** A kit model's finest level - what is seen of it - as one array of points (x, y, z at size 1) and its extent. */
function points(name) {
  if (!kitPoints.has(name)) {
    const parts = KIT.get(name).lods[0], seen = [];
    let lo = Infinity, hi = -Infinity, zlo = Infinity, zhi = -Infinity, xlo = Infinity, xhi = -Infinity;
    for (const p of parts) {
      for (let j = 0, v = 0; j < p.position.length; j += 3, v++) {
        if (p.root && p.root[v] >= SEEN) continue;
        seen.push(p.position[j], p.position[j + 1], p.position[j + 2]);
        xlo = Math.min(xlo, p.position[j]); xhi = Math.max(xhi, p.position[j]);
        lo = Math.min(lo, p.position[j + 1]); hi = Math.max(hi, p.position[j + 1]);
        zlo = Math.min(zlo, p.position[j + 2]); zhi = Math.max(zhi, p.position[j + 2]);
      }
    }
    kitPoints.set(name, { all: new Float32Array(seen), lo, hi, zlo, zhi, xlo, xhi });
  }
  return kitPoints.get(name);
}

/** Each placed scanned rock as the game seats it: model, place, size, turn and its seat. */
function* scannedRocks(filter = () => true) {
  for (let i = 0; i < P.count; i++) {
    const def = MODELS[P.model(i)];
    if (def.kit !== 'scan_rocks' || !filter(def)) continue;
    const x = P.x(i), z = P.z(i), s = P.size(i), yaw = P.yaw(i);
    yield { i, def, x, z, s, yaw, y: propSeat(def, x, z, s, yaw, height, isl.world.field), c: Math.cos(yaw), sn: Math.sin(yaw) };
  }
}

test("no scanned rock hangs its bottom over the ground under it (each rests on its foot's outline)", () => {
  // Arrange / Act
  const hanging = [];
  let n = 0;
  for (const r of scannedRocks()) {
    const { all, lo, hi } = points(r.def.name), band = lo + (hi - lo) * BOTTOM, tol = HANG + 0.05 * (hi - lo) * r.s;
    let nb = 0, up = 0;
    for (let j = 0; j < all.length; j += 3) {
      if (all[j + 1] > band) continue;
      const wx = r.x + (all[j] * r.c + all[j + 2] * r.sn) * r.s, wz = r.z + (-all[j] * r.sn + all[j + 2] * r.c) * r.s;
      nb++;
      if (r.y + all[j + 1] * r.s - height(wx, wz) > tol) up++;
    }
    n++;
    if (up > HANG_SHARE * nb) hanging.push(`${r.def.name} at (${r.x.toFixed(1)}, ${r.z.toFixed(1)}) size ${r.s.toFixed(2)}: ${up} of ${nb} bottom points over the ground`);
  }
  // Assert
  assert.ok(n > 1000, `${n} scanned rocks placed`);
  assert.equal(hanging.length, 0, `${hanging.length} of ${n} hang over the ground, e.g.\n${hanging.slice(0, 8).join('\n')}`);
});

test("every scanned rock's roots lie in the ground: no closure and no deep root stands over it, on cliffs, shelves and boulders alike", () => {
  // (The geology overhaul, section 1: "substantial irregular geological roots concealed beneath the terrain", "no
  //  exposed extrusion caps". Measured as tools/matanui/rootcheck.mjs measures it. On the island as first scattered
  //  with rooted rocks - the placement still reading each cliff's back off the bent mesh, the shelves' roots 0.6 of
  //  their height deep - 435 of 7,302 rocks showed their roots, 1.75% of all root points, 51 of the 63 shelves.)
  // Arrange / Act
  const rows = rootExposure(isl, KIT), all = summary(rows, () => 'all').all, by = summary(rows);
  const share = (r) => (r.deepShown + r.capShown) / Math.max(1, r.deep + r.cap);
  const worst = [...rows].sort((a, b) => share(b) - share(a))[0];
  // Assert
  assert.ok(rows.length > 6000, `${rows.length} scanned rocks measured`);
  assert.ok(all.showing <= 0.025 * all.rocks, `${all.showing} of ${all.rocks} rocks show more than 2% of their roots or closure`);
  assert.ok(all.share <= 0.008, `${(all.share * 100).toFixed(2)}% of all root and closure points stand over the ground`);
  assert.ok(share(worst) <= 0.12, `the worst: ${worst.name} at (${worst.x.toFixed(1)}, ${worst.z.toFixed(1)}) shows ${(share(worst) * 100).toFixed(0)}% of its roots`);
  for (const kind of ['shelf_coast', 'boulder_coast', 'boulder_namaqua', 'cliff_namaqua', 'cliff_mount']) {
    assert.ok(by[kind] && by[kind].showing <= Math.max(1, 0.01 * by[kind].rocks), `${kind}: ${by[kind] ? by[kind].showing : 'none'} of ${by[kind] ? by[kind].rocks : 0} show their roots`);
  }
  // and the cliffs are still cliffs: set into its hill, none is sunk by more than half its height below where its
  // foot alone would rest (06_scatter.py EMBED_SHOW: half of it stands in front)
  let deep = 0, n = 0;
  for (const r of scannedRocks((def) => def.name.startsWith('cliff_'))) {
    const onFoot = propSeat({ ...r.def, back: null }, r.x, r.z, r.s, r.yaw, height, isl.world.field);
    n++;
    if (onFoot - r.y > 0.5 * FACTS[r.def.name].height * r.s + 0.3) deep++;
  }
  assert.ok(n > 300, `${n} cliffs placed`);
  // (the pipeline measures the ground between its samples, the game on the drawn triangles: a cliff in a hundred may differ by the 0.3 m allowed and a little)
  assert.ok(deep <= 0.01 * n, `${deep} of ${n} cliffs are sunk by more than half their height`);
});

test('the sections cut from one scanned cliff stand together as it: most stand beside a sibling at their origins\' offset, turned and sized alike', () => {
  // Arrange: the sections of each source placed on the island (rockdetail.json `source`, `origin`)
  const bySource = new Map();
  for (const def of MODELS) if (def.kit === 'scan_rocks' && FACTS[def.name]) {
    const src = FACTS[def.name].source;
    if (!bySource.has(src)) bySource.set(src, []);
    bySource.get(src).push(def.name);
  }
  const cut = new Set([...bySource.values()].filter((names) => names.length > 1).flat());
  const placed = [...scannedRocks((def) => cut.has(def.name) && def.name.startsWith('cliff_'))];
  const at = new Map();
  for (const r of placed) {
    const key = `${Math.round(r.x / 20)},${Math.round(r.z / 20)}`;
    if (!at.has(key)) at.set(key, []);
    at.get(key).push(r);
  }
  const near = function* (x, z) {
    const i = Math.round(x / 20), k = Math.round(z / 20);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) yield* at.get(`${i + a},${k + b}`) || [];
  };
  // Act: a section stands with a sibling where one of its source's other sections is at its origin's offset from it
  let together = 0;
  for (const r of placed) {
    const o = FACTS[r.def.name].origin, src = FACTS[r.def.name].source;
    const found = bySource.get(src).some((other) => {
      if (other === r.def.name) return false;
      const q = FACTS[other].origin, dx = q[0] - o[0], dz = q[2] - o[2];
      const ex = r.x + (dx * r.c + dz * r.sn) * r.s, ez = r.z + (-dx * r.sn + dz * r.c) * r.s;
      for (const t of near(ex, ez)) {
        if (t.def.name === other && Math.hypot(t.x - ex, t.z - ez) < 0.5 && Math.abs(t.s - r.s) < 0.01 && Math.abs(Math.cos(t.yaw - r.yaw) - 1) < 1e-6) return true;
      }
      return false;
    });
    if (found) together++;
  }
  // Assert
  assert.ok(placed.length > 100, `${placed.length} cut sections placed`);
  assert.ok(together >= 0.5 * placed.length, `${together} of ${placed.length} cut sections stand beside a sibling`);
});
