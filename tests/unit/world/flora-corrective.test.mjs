// The corrective pass's flora (the owner's spec, sections 6 and 7; production/env-overhaul/corrective/flora.md), on the
// island as built (tools/matanui/06_scatter.py, tools/envassets/flora_kit.py): Ko-Wahi's mature conifers in place of the
// island's low-poly cones, Le-Wahi's tall canopy over clear trunks, and its ways kept clear for a body and the camera
// behind him.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseKit, parseProps, forEachNear } from '../../../src/js/world/propsData.js';
import { sampleChannel } from '../../../src/js/world/heightfield.js';

const file = (p) => new Uint8Array(readFileSync(new URL(`../../../${p}`, import.meta.url)));
const ISLAND = JSON.parse(new TextDecoder().decode(file('assets/world/matanui/island.json')));
const META = ISLAND.props;
const MODEL = new Map(META.models.map((m, i) => [m.name, m]));
const CONIFERS = ['spruce_a', 'spruce_b', 'spruce_c', 'fir_a', 'fir_b'];
const CANOPY = ['rain_a', 'rain_b', 'rain_c'];
// the owner's mature conifer (m, spec section 6) and how high a canopy tree's lowest leaf must stay at its smallest:
// over a body's head and the chase camera's (CONFIG.matanui.camera: 2 m over his feet, 5.2 at most)
const CONIFER_HEIGHT = [8, 22];
const CROWN_LEAST = 7;
const kitTris = (parts) => parts.reduce((t, p) => t + p.index.length / 3, 0);

test("Ko-Wahi's conifers are the flora kit's mature spruces and firs, 8-22 m: none of the island's low-poly cones stands", () => {
  for (const m of META.models) assert.ok(!/^conifer_/.test(m.name), `${m.name} is still placed`);
  for (const name of CONIFERS) {
    const m = MODEL.get(name);
    assert.ok(m && m.kit === 'flora' && m.class === 'tree', `${name} is a flora tree`);
    const lo = m.top * m.scale[0], hi = m.top * m.scale[1];
    assert.ok(lo >= CONIFER_HEIGHT[0] - 0.05 && hi <= CONIFER_HEIGHT[1] + 0.05, `${name} stands ${lo.toFixed(1)}-${hi.toFixed(1)} m`);
  }
});

test('every new conifer and canopy tree has two instanced levels, its masses and its far picture, each lighter than the last', () => {
  const kit = parseKit(file('assets/world/kits/flora.glb'));
  for (const name of [...CONIFERS, ...CANOPY]) {
    const lods = kit.get(name) ? kit.get(name).lods : [];
    assert.equal(lods.length, 4, `${name} has ${lods.length} levels`);
    const tris = lods.map(kitTris);
    for (let l = 1; l < 4; l++) assert.ok(tris[l] < tris[l - 1], `${name}: level ${l} (${tris[l]} triangles) is lighter than level ${l - 1} (${tris[l - 1]})`);
  }
});

// each conifer's own height (tools/envassets/flora_kit.py CONIFERS: H, m at size 1), where its leader's needles end
const CONIFER_TOP = { spruce_a: 21.0, spruce_b: 15.5, spruce_c: 11.0, fir_a: 17.0, fir_b: 12.0 };

test("a conifer's top is its leader's needles at its own height, at every level: no spire stands over the crown", () => {
  // (the leader was scaled by its limb alone, and its side shoots ran on 0.77 of its length past it: 1.3-1.7 m of bare
  // spray over each spruce's top, the kit's spruce_a 22.7 m tall for 21)
  const kit = parseKit(file('assets/world/kits/flora.glb'));
  for (const name of CONIFERS) {
    kit.get(name).lods.slice(0, 3).forEach((parts, level) => {
      let top = -Infinity;
      for (const p of parts) for (let v = 1; v < p.position.length; v += 3) top = Math.max(top, p.position[v]);
      const H = CONIFER_TOP[name];
      assert.ok(top <= H * 1.02 && top >= H * 0.9, `${name} level ${level}: its cards end ${top.toFixed(2)} m up for ${H}`);
    });
  }
});

test("a canopy tree's leaves begin high over a body's head even at its smallest: its trunk stands clear at eye level", () => {
  const kit = parseKit(file('assets/world/kits/flora.glb'));
  for (const name of CANOPY) {
    const m = MODEL.get(name);
    assert.ok(m.top * m.scale[0] >= 18, `${name} is ${(m.top * m.scale[0]).toFixed(1)} m tall at its smallest`);
    kit.get(name).lods.slice(0, 3).forEach((parts, level) => {
      let low = Infinity;
      for (const p of parts) if (p.material === 'card' || p.material === 'leaf') for (let v = 1; v < p.position.length; v += 3) low = Math.min(low, p.position[v]);
      assert.ok(low * m.scale[0] >= CROWN_LEAST, `${name} level ${level}: its lowest leaf ${(low * m.scale[0]).toFixed(1)} m up at its smallest`);
    });
  }
});

test("Le-Wahi's ways are kept clear: deep in its wood nothing bushy, young or fallen stands on a route's floor", () => {
  const store = parseProps(file('assets/world/matanui/props.bin'), META, ISLAND.grid);
  const R = ISLAND.regions, le = R.order.indexOf('le'), regions = file('assets/world/matanui/regions.bin');
  const grid = { nx: R.nx, nz: R.nz, cell: R.cell, x0: ISLAND.grid.x0, z0: ISLAND.grid.z0 };
  const deep = (x, z) => sampleChannel(regions, grid, le, x, z) >= 0.9;
  // the least distance from a route's line each keeps there (the scatter's corridor starts at 4 m for ferns, 6-6.5 for
  // bushes, broad leaves and logs, 8-9 for trees; less the 1.5 m its density grid's sampling may bring one nearer)
  const KEEP = [[/^fern_/, 2.5], [/^(shrub_|broadleaf_|log_)/, 4.5], [/^isle_tree_/, 6.5]];
  const keepOf = META.models.map((m) => (KEEP.find(([re]) => re.test(m.name)) || [null, 0])[1]);
  const near = [];
  let walked = 0;
  for (const [key, pts] of Object.entries(ISLAND.routes)) {
    for (let s = 0; s + 1 < pts.length; s++) {
      const [ax, az] = pts[s], [bx, bz] = pts[s + 1], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.5));
      for (let j = 0; j <= n; j++) {
        const qx = ax + (bx - ax) * j / n, qz = az + (bz - az) * j / n;
        if (!deep(qx, qz)) continue;
        walked++;
        forEachNear(store, qx, qz, 6.5, (p, dx, dz) => {
          const keep = keepOf[store.model(p)];
          if (keep && dx * dx + dz * dz < keep * keep && deep(store.x(p), store.z(p))) near.push(`${META.models[store.model(p)].name} ${Math.hypot(dx, dz).toFixed(1)} m from ${key}`);
        });
      }
    }
  }
  assert.ok(walked > 1000, `the routes cross Le-Wahi's wood (${walked} half-metre steps)`);
  assert.deepEqual(near.slice(0, 8), [], `${near.length} on a route's floor`);
});
