// The ground cover on the island as shipped (assets/world/matanui/cover.bin, tools/matanui/06_scatter.py; the game's own
// layout, src/js/world/groundCover.js): the geology overhaul's distribution rules (MATA_NUI_GEOLOGY_OVERHAUL.md, "Where
// it grows"). Ferns fill Le-Wahi's wood and follow shaded fresh water in the green regions; none stand in Ko-Wahi's
// snow, Po-Wahi's desert, Ta-Wahi's burnt ground, in water or on what is built. Grass is thick on Ga-Wahi's damp
// ground, broken by clearings, dry in the dry regions, and never on rock, snow, ash, wet sand, paving or water.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import * as THREE from 'three';
import { loadIsland } from '../../../tools/matanui/traversecheck.mjs';
import { parseKit } from '../../../src/js/world/propsData.js';
import { createGroundCover } from '../../../src/js/world/groundCover.js';
import { sampleChannel } from '../../../src/js/world/heightfield.js';
import { CARD_STRIDE, FERN_STRIDE } from '../../../src/js/world/groundCoverData.js';
import { CONFIG } from '../../../src/js/config.js';

const KITS = new URL('../../../assets/world/kits/', import.meta.url), DATA = new URL('../../../assets/world/matanui/', import.meta.url);
const isl = loadIsland();
const { meta, world } = isl, g = world.grid, COVER = CONFIG.matanui.cover, P = COVER.patch;
const NAMES = meta.materials.map((m) => m.name);
const masks = { bytes: new Uint8Array(readFileSync(new URL('cover.bin', DATA))), grid: { nx: meta.cover.nx, nz: meta.cover.nz, x0: g.x0, z0: g.z0, cell: meta.cover.cell } };
const listing = JSON.parse(readFileSync(new URL('cover.json', KITS), 'utf8'));
const cover = createGroundCover({
  world, ground: null, masks, kit: parseKit(new Uint8Array(readFileSync(new URL('cover.glb', KITS)))), listing,
  atlas: new THREE.Texture(), surface: new THREE.Texture(), cfg: COVER, materials: NAMES,
});
const ORDER = world.regions.order, weights = (x, z) => Object.fromEntries(world.regionWeights(x, z, []).map((w, i) => [ORDER[i], w]));
const buffers = { cards: new Float32Array(Math.ceil((P / COVER.grass.spacing + 2) ** 2 + (P / COVER.fern.spacing + 2) ** 2) * CARD_STRIDE), ferns: new Float32Array(Math.ceil((P / COVER.fern.spacing + 2) ** 2) * FERN_STRIDE) };
/** The plants of the patches within `r` m of a place: { grass, ferns: [[x, y, z]], cards: [[x, y, z, near]] , area (m2) }. */
function plantsAround(x, z, r) {
  const out = { ferns: [], grass: [], area: 0 };
  for (let iz = Math.floor((z - r) / P); iz <= Math.floor((z + r) / P); iz++) for (let ix = Math.floor((x - r) / P); ix <= Math.floor((x + r) / P); ix++) {
    const n = cover.layPatch(ix, iz, buffers);
    out.area += P * P;
    for (let i = 0; i < n.ferns; i++) out.ferns.push([buffers.ferns[i * FERN_STRIDE], buffers.ferns[i * FERN_STRIDE + 1], buffers.ferns[i * FERN_STRIDE + 2]]);
    for (let i = 0; i < n.cards; i++) if (buffers.cards[i * CARD_STRIDE + 12] === 0) out.grass.push([buffers.cards[i * CARD_STRIDE], buffers.cards[i * CARD_STRIDE + 1], buffers.cards[i * CARD_STRIDE + 2]]);
  }
  return out;
}
const matAt = (x, z) => NAMES[world.mat[world.field.index(x, z)]];
/** Is a foot at (x, y, z) under fresh water or lava? (A sample's fluid flag reaches up a pool's banks: what counts is
 *  whether any of the four samples round the foot carries a fluid whose level stands over it.) */
function inFluid(x, y, z) {
  const i0 = Math.floor((x - g.x0) / g.cell), k0 = Math.floor((z - g.z0) / g.cell);
  for (let k = k0; k <= k0 + 1; k++) for (let i = i0; i <= i0 + 1; i++) {
    const q = k * g.nx + i;
    if (world.fluid[q] !== 0 && y < world.fluidLevel[q] + 0.05) return true;
  }
  return false;
}
const at = (id) => world.landmark(id).at;

test('the cover masks ship with the island: three channels on a 6 m grid over the whole of it', () => {
  assert.deepEqual(meta.cover.channels, ['grass', 'dry', 'fern']);
  assert.equal(masks.bytes.length, meta.cover.nx * meta.cover.nz * 3);
  assert.equal(meta.cover.cell, 6);
  assert.ok(meta.cover.nx * meta.cover.cell >= (g.nx - 2) * g.cell && meta.cover.nz * meta.cover.cell >= (g.nz - 2) * g.cell, 'they reach the island\'s edges');
  assert.ok(existsSync(new URL('cover.webp', KITS)), 'the atlas');
});

test('no fern mask in Ko-Wahi\'s own country, in Po-Wahi or in Ta-Wahi; none in the sea', () => {
  const c = masks.grid;
  let n = 0;
  for (let k = 0; k < c.nz; k += 2) for (let i = 0; i < c.nx; i += 2) {
    const f = masks.bytes[2 * c.nx * c.nz + k * c.nx + i];
    if (f < 13) continue;                                      // (under 5%: a neighbour's bilinear spill)
    n++;
    const x = c.x0 + (i + 0.5) * c.cell, z = c.z0 + (k + 0.5) * c.cell, w = weights(x, z);
    assert.ok(w.ko < 0.72, `fern mask ${f} in Ko-Wahi (${w.ko.toFixed(2)}) at ${x}, ${z}`);
    assert.ok(w.po < 0.72 && w.ta < 0.72, `fern mask ${f} in Po-Wahi (${w.po.toFixed(2)}) or Ta-Wahi (${w.ta.toFixed(2)}) at ${x}, ${z}`);
    assert.ok(world.field.height(x, z) > -0.5, `fern mask ${f} under the sea at ${x}, ${z}`);
  }
  assert.ok(n > 2000, `the mask has ferns somewhere (${n} cells sampled)`);
});

test('ferns are thick in Le-Wahi\'s wood, present by Ga-Wahi\'s river and Naho\'s falls, absent from the desert, the snow and the lava field', () => {
  // ferns a hectare round a place; with `own`, only those standing in that region's own country (a place near a border
  // has the next region's wood in its square: by the lava falls, Le-Wahi's begins 150 m off)
  const per = (id, r = 120, own = null) => {
    const p = plantsAround(...at(id), r);
    return p.ferns.filter(([x, , z]) => !own || weights(x, z)[own] >= 0.6).length / p.area * 10000;
  };
  const le = per('le_koro', 160), fau = per('fau_swamp'), kini = per('kini_nui', 200);
  const hura = per('hura_mafa'), naho = per('naho_falls');
  assert.ok(Math.max(le, fau, kini) > 250, `Le-Wahi: ${le.toFixed(0)}, ${fau.toFixed(0)}, ${kini.toFixed(0)} ferns a hectare`);
  assert.ok(hura > 20 && naho > 20, `by the Hura-Mafa ${hura.toFixed(0)}, by Naho's falls ${naho.toFixed(0)} a hectare`);
  assert.ok(Math.max(le, fau, kini) > 2 * Math.max(hura, naho), 'the jungle is thicker than the river bank');
  const none = { motara: 'po', po_koro: 'po', drifts: 'ko', mount_ihu: 'ko', ko_koro: 'ko', lava_falls: 'ta', charred_forest: 'ta', ta_koro: 'ta', mangai: 'ta' };
  for (const [id, own] of Object.entries(none)) assert.equal(per(id, 120, own), 0, `${id}: ferns in ${own}-wahi's own country`);
  // and the dry places themselves, whatever region the map calls them: nothing within 60 m
  for (const id of ['motara', 'po_koro', 'drifts', 'mount_ihu', 'charred_forest', 'ta_koro']) assert.equal(per(id, 60), 0, `${id}: ferns within 60 m`);
});

test('every fern and every tuft stands on ground that grows it: never in water, on rock, snow, ash or paving', () => {
  let ferns = 0, grass = 0;
  for (const id of ['le_koro', 'kini_nui', 'fau_swamp', 'hura_mafa', 'naho_falls', 'ga_koro', 'ga_beach', 'ta_beach', 'ko_koro', 'po_koro', 'onu_tunnel_po', 'lake_kanae', 'lake_pala']) {
    const p = plantsAround(...at(id), 140);
    for (const [x, y, z] of p.ferns) {
      const m = matAt(x, z);
      assert.ok(COVER.fern.on[m] > 0, `a fern on ${m} at ${x.toFixed(1)}, ${z.toFixed(1)} (${id})`);
      assert.ok(!inFluid(x, y, z), `a fern in water or lava at ${x.toFixed(1)}, ${z.toFixed(1)} (${id})`);
      ferns++;
    }
    for (const [x, y, z] of p.grass) {
      const m = matAt(x, z);
      assert.ok(COVER.grass.on[m] > 0, `grass on ${m} at ${x.toFixed(1)}, ${z.toFixed(1)} (${id})`);
      assert.ok(!inFluid(x, y, z), `grass in water or lava at ${x.toFixed(1)}, ${z.toFixed(1)} (${id})`);
      assert.ok(y > COVER.minHeight, `grass at the sea's level at ${x.toFixed(1)}, ${z.toFixed(1)} (${id})`);
      grass++;
    }
  }
  assert.ok(ferns > 500 && grass > 20000, `${ferns} ferns and ${grass} tufts were checked`);
});

test('Ga-Wahi\'s grass is thick but not a carpet: its patches differ, and some ground is left bare', () => {
  // the meadows east of the Hura-Mafa: tufts a square metre, patch by patch
  const [hx, hz] = at('hura_mafa'), dens = [];
  for (let iz = Math.floor((hz - 150) / P); iz <= Math.floor((hz + 150) / P); iz++) for (let ix = Math.floor((hx + 20) / P); ix <= Math.floor((hx + 330) / P); ix++) {
    const n = cover.layPatch(ix, iz, buffers);
    let tufts = 0;
    for (let i = 0; i < n.cards; i++) if (buffers.cards[i * CARD_STRIDE + 12] === 0) tufts++;
    dens.push(tufts / (P * P));
  }
  const mean = dens.reduce((a, b) => a + b, 0) / dens.length, full = 1 / COVER.grass.spacing ** 2;
  const bare = dens.filter((d) => d < 0.1 * full).length / dens.length, thick = dens.filter((d) => d > 0.45 * full).length / dens.length;
  assert.ok(mean > 0.15 * full && mean < 0.75 * full, `mean ${mean.toFixed(2)} tufts a square metre of ${full.toFixed(2)} at most`);
  assert.ok(bare > 0.04, `${(bare * 100).toFixed(0)}% of the patches are all but bare (clearings, earth, water)`);
  assert.ok(thick > 0.08, `${(thick * 100).toFixed(0)}% of the patches are thick meadow`);
});

test('grass is dry where the land is: Po-Wahi\'s and the mountain\'s tufts are the dry cards, Ga-Wahi\'s riverside the green', () => {
  const c = masks.grid, dryAt = (x, z) => sampleChannel(masks.bytes, c, 1, x, z);
  assert.ok(dryAt(...at('po_koro')) > 0.8 && dryAt(...at('motara')) > 0.8, 'Po-Wahi is dry');
  assert.ok(dryAt(...at('onu_tunnel_po')) > 0.6, 'the Po-Wahi tunnel mouth stands on dry ground');
  assert.ok(dryAt(...at('hura_mafa')) < 0.3 && dryAt(...at('le_koro')) < 0.1, 'the riverside and the jungle are green');
});

test('the same place has the same plants on every visit', () => {
  const [x, z] = at('le_koro'), ix = Math.floor(x / P), iz = Math.floor(z / P);
  const a = cover.layPatch(ix, iz, buffers), first = Array.from(buffers.cards.subarray(0, a.cards * CARD_STRIDE)), ferns = Array.from(buffers.ferns.subarray(0, a.ferns * FERN_STRIDE));
  cover.layPatch(ix + 3, iz - 2, buffers);
  const b = cover.layPatch(ix, iz, buffers);
  assert.equal(a.cards, b.cards);
  assert.deepEqual(Array.from(buffers.cards.subarray(0, b.cards * CARD_STRIDE)), first);
  assert.deepEqual(Array.from(buffers.ferns.subarray(0, b.ferns * FERN_STRIDE)), ferns);
});

test('the cover kit is what the game was built for: every card the config names, the ferns of the pack in two levels within budget', () => {
  const names = new Set(listing.cards.map((c) => c.name));
  for (const k of Object.values(COVER.grass.kinds)) for (const n of k) assert.ok(names.has(n), `card ${n}`);
  assert.ok(listing.cards.some((c) => c.kind === 'dry'), 'a dry card');
  assert.ok(listing.ferns.length >= 2, 'more than one fern');
  for (const f of listing.ferns) {
    assert.equal(f.triangles.length, 2);
    assert.ok(f.triangles[0] <= 560 && f.triangles[1] <= 160, `${f.name}: ${f.triangles} triangles (the source: 780-2,400)`);
    assert.equal(listing.cards[f.card].kind, 'fern');
  }
  for (const c of listing.cards) assert.ok(c.cover > 0.03 && c.cover < 0.8, `${c.name} covers ${c.cover} of its cell`);
});
