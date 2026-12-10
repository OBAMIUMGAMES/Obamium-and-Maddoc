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

const isl = loadIsland();
const MODELS = isl.meta.props.models, P = isl.props;
const KIT = parseKit(new Uint8Array(readFileSync(new URL('../../../assets/world/kits/scan_rocks.glb', import.meta.url))));
const FACTS = JSON.parse(readFileSync(new URL('../../../assets/world/kits/rockdetail.json', import.meta.url), 'utf8')).models;
const height = (x, z) => isl.world.field.height(x, z);

// a rock's bottom: the lowest 6 % of its height; it hangs where more than a tenth of that stands more than 10 cm (and
// 5 % of its height, for the scan's own roughness) over the ground under it
const BOTTOM = 0.06, HANG = 0.1, HANG_SHARE = 0.1;
// a cliff's back: the top half of its rearmost fifth (of its depth); in its hill where, in each sixth of its width,
// that stands on average no more than a quarter of its height over the ground behind it (a slope running across a
// cliff buries one end and bares the other: the whole back's mean hides that)
const BACK_DEPTH = 0.2, BACK_HIGH = 0.5, BACK_OUT = 0.25, BACK_PARTS = 6;

const kitPoints = new Map();
/** A kit model's finest level as one array of points (x, y, z at size 1) and its extent. */
function points(name) {
  if (!kitPoints.has(name)) {
    const parts = KIT.get(name).lods[0];
    const n = parts.reduce((t, p) => t + p.position.length, 0), all = new Float32Array(n);
    let o = 0, lo = Infinity, hi = -Infinity, zlo = Infinity, zhi = -Infinity, xlo = Infinity, xhi = -Infinity;
    for (const p of parts) {
      all.set(p.position, o); o += p.position.length;
      for (let j = 0; j < p.position.length; j += 3) {
        xlo = Math.min(xlo, p.position[j]); xhi = Math.max(xhi, p.position[j]);
        lo = Math.min(lo, p.position[j + 1]); hi = Math.max(hi, p.position[j + 1]);
        zlo = Math.min(zlo, p.position[j + 2]); zhi = Math.max(zhi, p.position[j + 2]);
      }
    }
    kitPoints.set(name, { all, lo, hi, zlo, zhi, xlo, xhi });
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

test("the island's cliffs are set into their hills: no part of a cliff's back stands more than a quarter of its height over the ground behind it", () => {
  // Arrange / Act
  const proud = [];
  let n = 0;
  for (const r of scannedRocks((def) => def.name.startsWith('cliff_'))) {
    const { all, lo, hi, zlo, zhi, xlo, xhi } = points(r.def.name), H = hi - lo;
    const zBack = zlo + (zhi - zlo) * BACK_DEPTH, yHigh = lo + H * BACK_HIGH;
    const sum = new Array(BACK_PARTS).fill(0), k = new Array(BACK_PARTS).fill(0);
    for (let j = 0; j < all.length; j += 3) {
      if (all[j + 2] > zBack || all[j + 1] < yHigh) continue;
      const wx = r.x + (all[j] * r.c + all[j + 2] * r.sn) * r.s, wz = r.z + (-all[j] * r.sn + all[j + 2] * r.c) * r.s;
      const part = Math.min(BACK_PARTS - 1, Math.floor((all[j] - xlo) / (xhi - xlo) * BACK_PARTS));
      sum[part] += r.y + all[j + 1] * r.s - height(wx, wz); k[part]++;
    }
    n++;
    const out = Math.max(...sum.map((t, p) => (k[p] ? t / k[p] : -Infinity)));
    if (out > BACK_OUT * H * r.s) proud.push(`${r.def.name} at (${r.x.toFixed(1)}, ${r.z.toFixed(1)}): its back stands ${out.toFixed(1)} m out (${(out / (H * r.s)).toFixed(2)} of its height)`);
  }
  // Assert
  assert.ok(n > 300, `${n} cliffs placed`);
  assert.equal(proud.length, 0, `${proud.length} of ${n} cliffs stand their backs out of their hills, e.g.\n${proud.slice(0, 8).join('\n')}`);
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
