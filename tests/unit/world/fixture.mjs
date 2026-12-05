// Small synthetic worlds for the open-world tests (src/js/world/): a height function sampled on a grid, with
// optional fluid, shaped like decodeWorld()'s result so Ground and the tiles take it as they take the island.
import { Heightfield } from '../../../src/js/world/heightfield.js';

export const GRID = { nx: 65, nz: 65, x0: -64, z0: -64, cell: 2 };

/**
 * @param {(x:number, z:number) => number} height metres at world (x, z)
 * @param {{grid?:object, fluid?:(x:number, z:number, h:number) => null|{kind:number, level:number}, mat?:(x:number, z:number, h:number) => number}} [o]
 */
export function makeWorld(height, o = {}) {
  const g = o.grid || GRID, n = g.nx * g.nz;
  const h = new Float32Array(n), fluid = new Uint8Array(n), fluidLevel = new Float32Array(n), mat = new Uint8Array(n);
  for (let k = 0; k < g.nz; k++) for (let i = 0; i < g.nx; i++) {
    const x = g.x0 + i * g.cell, z = g.z0 + k * g.cell, p = k * g.nx + i;
    h[p] = height(x, z);
    const f = o.fluid ? o.fluid(x, z, h[p]) : null;
    if (f) { fluid[p] = f.kind; fluidLevel[p] = f.level; }
    mat[p] = o.mat ? o.mat(x, z, h[p]) : 0;
  }
  return { grid: g, field: new Heightfield(g, h, -40), fluid, fluidLevel, mat };
}

/** height.bin's encoding (tools/matanui/03_export.py): uint16 of (h - min) / step, each row as int16 differences. */
export function encodeHeights(h, nx, nz, min, step) {
  const out = new Uint8Array(nx * nz * 2), view = new DataView(out.buffer);
  for (let k = 0, p = 0; k < nz; k++) {
    let prev = 0;
    for (let i = 0; i < nx; i++, p++) {
      const q = Math.max(0, Math.min(65535, Math.round((h[p] - min) / step)));
      let d = q - prev; d = ((d + 32768) % 65536 + 65536) % 65536 - 32768;
      view.setInt16(p * 2, d, true);
      prev = q;
    }
  }
  return out;
}

/** Walk a body over the ground for `seconds` at `speed` m/s toward heading (dx, dz); returns where it ends. */
export function walk(ground, from, dir, speed, seconds, radius = 0.9, fps = 60) {
  const l = Math.hypot(dir.x, dir.z) || 1, dt = 1 / fps;
  let x = from.x, z = from.z, y = ground.height(x, z, from.y ?? Infinity);
  ground.dt = dt;
  for (let t = 0; t < seconds - 1e-9; t += dt) {
    const g0 = ground.height(x, z, y);
    const [nx, nz] = ground.resolve(x, z, x + (dir.x / l) * speed * dt, z + (dir.z / l) * speed * dt, radius, y, g0);
    x = nx; z = nz;
    y = ground.height(x, z, y);     // (a walking body follows the ground: the game's physics snaps it down)
  }
  return { x, z, y };
}
