/**
 * An open world's data, decoded (design/mata-nui/MATA_NUI_WORLD_BIBLE.md): the files tools/matanui/03_export.py
 * writes to assets/world/<id>/ become the height field, the per-sample layers that share its grid (ground
 * material, fluid kind and level) and the coarse region weights. Pure: the game hands it the bundled bytes
 * (src/js/world/data/), the tests the files themselves.
 */
import { Heightfield, decodeHeights, decodeLevels, sampleChannel } from './heightfield.js';

/** Fluid kinds per height sample (fluid.bin). The sea is not stored: it is wherever the ground is below y = 0. */
export const FLUID = { NONE: 0, WATER: 1, LAVA: 2, SEA: 3 };

/**
 * @param {object} meta island.json
 * @param {{height:Uint8Array, mat:Uint8Array, fluid:Uint8Array, fluidh:Uint8Array, regions:Uint8Array, sky?:Uint8Array}} files
 *   `sky`: the horizon (sky.bin, meta.sky; src/js/world/horizon.js) - absent from data made before the day and night
 * @returns the decoded world: { meta, grid, field, mat, fluid, fluidLevel, regions, sky, landmark(id), regionWeights(x, z, out) }
 */
export function decodeWorld(meta, files) {
  const g = meta.grid, n = g.nx * g.nz;
  const want = { height: n * 2, mat: n, fluid: n, fluidh: n * 2, regions: meta.regions.nx * meta.regions.nz * (meta.regions.order.length + (meta.regions.extra ? meta.regions.extra.length : 0)) };
  if (meta.sky) want.sky = meta.sky.nx * meta.sky.nz * 4 * 2;     // (two layers of four bearings)
  for (const k of Object.keys(want)) {
    if (!files[k] || files[k].length !== want[k]) throw new Error(`world data: ${k} has ${files[k] ? files[k].length : 0} bytes, expected ${want[k]}`);
  }
  const heights = decodeHeights(files.height, g.nx, g.nz, meta.height.min, meta.height.step);
  const field = new Heightfield(g, heights, meta.height.min);
  const fluidLevel = decodeLevels(files.fluidh, n, meta.height.min, meta.height.step);
  const R = meta.regions;
  const regionGrid = { nx: R.nx, nz: R.nz, cell: R.cell, x0: g.x0, z0: g.z0 };
  const byId = new Map(meta.landmarks.map((m) => [m.id, m]));
  return {
    meta, grid: g, field,
    mat: files.mat, fluid: files.fluid, fluidLevel,
    sky: meta.sky ? files.sky : null,
    regions: { order: R.order, names: R.names, grid: regionGrid, bytes: files.regions },
    /** A landmark of the gazetteer by id ({ id, name, kind, region, at: [x, z], y, layer, ev }), or null. */
    landmark: (id) => byId.get(id) || null,
    /**
     * How much of each region (meta.regions.order) the point (x, z) is, 0..1 each, summing to about 1 on land.
     * @param {number[]} out one number per region
     */
    regionWeights(x, z, out) {
      for (let c = 0; c < R.order.length; c++) out[c] = sampleChannel(files.regions, regionGrid, c, x, z);
      return out;
    },
  };
}

/** The region with the largest share at (x, z): its index in meta.regions.order (-1 over open sea). */
export function regionAt(world, x, z, scratch = []) {
  const w = world.regionWeights(x, z, scratch);
  let best = -1, top = 0.08;
  for (let c = 0; c < w.length; c++) if (w[c] > top) { top = w[c]; best = c; }
  return best;
}
