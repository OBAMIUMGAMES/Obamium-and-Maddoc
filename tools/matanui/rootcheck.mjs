// MATA NUI - how the scanned rocks' roots lie in the ground (the geology overhaul, section 1: "substantial irregular
// geological roots concealed beneath the terrain", "no gaps or exposed extrusion caps").
//
//   node tools/matanui/rootcheck.mjs [--worst=20] [--json=out.json]
//
// Every scanned rock placed on the island is seated as the game seats it (propsData.js propSeat) and its finest level
// read point by point with what each point is (the kit's _ROOT: 0 the rock as scanned, up to 1 along the bend into its
// roots, 2 the closure behind the scan). A point is SHOWN where it stands more than `MARGIN` m over the ground there
// (or over the water that covers that ground).
// Reported per kind of rock and for the island: how many rocks show any of their closure or of their deep roots
// (share >= DEEP), how much of it, and the worst. A rock whose roots are in the ground shows only its scan and the
// start of the bend. Observations only.
import { readFileSync, writeFileSync } from 'node:fs';
import { parseKit, propSeat } from '../../src/js/world/propsData.js';
import { loadIsland } from './traversecheck.mjs';

export const DEEP = 0.8, MARGIN = 0.15;

/**
 * Each placed scanned rock's exposure: [{ name, cls, x, z, s, yaw, y, deep, deepShown, cap, capShown, high }] - how
 * many deep-root and closure points it has and how many are shown; `high`: the most any stands over the ground (m).
 * @param {object} isl loadIsland()
 * @param {Map} kit parseKit(scan_rocks.glb)
 */
export function rootExposure(isl, kit) {
  const MODELS = isl.meta.props.models, P = isl.props, W = isl.world, field = W.field, height = (x, z) => field.height(x, z);
  // what covers a point: the ground, or the water over it (the sea at 0, a lake or a river at its own level)
  const cover = (x, z) => {
    const g = field.height(x, z), q = field.index(x, z);
    return Math.max(g, g < 0 ? 0 : -Infinity, W.fluid[q] !== 0 ? W.fluidLevel[q] : -Infinity);
  };
  const rows = [];
  for (let i = 0; i < P.count; i++) {
    const def = MODELS[P.model(i)];
    if (def.kit !== 'scan_rocks') continue;
    const model = kit.get(def.name);
    if (!model) continue;
    const x = P.x(i), z = P.z(i), s = P.size(i), yaw = P.yaw(i), c = Math.cos(yaw), sn = Math.sin(yaw);
    const y = propSeat(def, x, z, s, yaw, height, field);
    let deep = 0, deepShown = 0, cap = 0, capShown = 0, high = 0;
    for (const part of model.lods[0]) {
      const A = part.position, R = part.root;
      for (let j = 0, v = 0; j < A.length; j += 3, v++) {
        // (a closed, unbent rock - the stylized kit, no _ROOT: what stands below its seat is what must lie in the ground)
        const r = R ? R[v] : A[j + 1] < -1e-4 ? 2 : 0;
        if (r < DEEP) continue;
        const wx = x + (A[j] * c + A[j + 2] * sn) * s, wz = z + (-A[j] * sn + A[j + 2] * c) * s;
        if (!field.inside(wx, wz)) continue;
        const over = y + A[j + 1] * s - cover(wx, wz);
        if (r > 1.5) { cap++; if (over > MARGIN) capShown++; } else { deep++; if (over > MARGIN) deepShown++; }
        if (over > high) high = over;
      }
    }
    rows.push({ name: def.name, cls: def.class, x, z, s, yaw, y, deep, deepShown, cap, capShown, high });
  }
  return rows;
}

/** The rows gathered by a key: { key: { rocks, showing (any shown), share (of the points), worst (m) } }. */
export function summary(rows, key = (r) => r.name.replace(/_[a-z]$/, '')) {
  const out = {};
  for (const r of rows) {
    const k = key(r), o = out[k] || (out[k] = { rocks: 0, showing: 0, points: 0, shown: 0, worst: 0 });
    o.rocks++; o.points += r.deep + r.cap; o.shown += r.deepShown + r.capShown;
    if (r.deepShown + r.capShown > 0.02 * (r.deep + r.cap)) o.showing++;
    if (r.high > o.worst) o.worst = r.high;
  }
  for (const o of Object.values(out)) { o.share = o.points ? +(o.shown / o.points).toFixed(4) : 0; o.worst = +o.worst.toFixed(2); }
  return out;
}

if (process.argv[1] && process.argv[1].endsWith('rootcheck.mjs')) {
  const flags = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')));
  const isl = loadIsland();
  const kit = parseKit(new Uint8Array(readFileSync(new URL('../../assets/world/kits/scan_rocks.glb', import.meta.url))));
  const rows = rootExposure(isl, kit);
  const by = summary(rows), all = summary(rows, () => 'all').all;
  console.log(`${rows.length} scanned rocks with roots or a closure; shown = more than ${MARGIN} m over the ground; a rock "shows" with over 2% of those points shown`);
  console.log('kind                 rocks  showing  share of points shown  worst (m)');
  for (const [k, o] of Object.entries(by).sort((a, b) => b[1].share - a[1].share)) console.log(`${k.padEnd(20)} ${String(o.rocks).padStart(5)}  ${String(o.showing).padStart(7)}  ${(o.share * 100).toFixed(2).padStart(8)}%            ${o.worst}`);
  console.log(`ALL                  ${String(all.rocks).padStart(5)}  ${String(all.showing).padStart(7)}  ${(all.share * 100).toFixed(2).padStart(8)}%            ${all.worst}`);
  const worst = [...rows].sort((a, b) => (b.deepShown + b.capShown) / Math.max(1, b.deep + b.cap) - (a.deepShown + a.capShown) / Math.max(1, a.deep + a.cap)).slice(0, Number(flags.worst || 12));
  for (const r of worst) console.log(`  ${r.name} at (${r.x.toFixed(1)}, ${r.z.toFixed(1)}) size ${r.s.toFixed(2)}: ${r.deepShown}/${r.deep} deep-root and ${r.capShown}/${r.cap} closure points shown, up to ${r.high.toFixed(2)} m`);
  if (flags.json) writeFileSync(flags.json, JSON.stringify({ all, by, rows }, null, 0));
}
