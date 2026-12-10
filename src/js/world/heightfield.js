/**
 * The open world's ground as data (design/mata-nui/MATA_NUI_WORLD_BIBLE.md): a regular grid of heights
 * (metres, y up) over the world's x (east) / z (south) plane, with the per-sample layers that share its grid
 * (ground material, fluid). Pure: no three.js, so the collision and the tests use the very same sampling as
 * the tiles that are drawn (the same two triangles a cell: cellTriangle).
 */

/**
 * Decode height.bin (tools/matanui/03_export.py): row by row from the north-west, each row stored as int16
 * differences of uint16 quantised heights.
 * @param {Uint8Array} bytes
 * @returns {Float32Array} heights in metres, nz rows of nx
 */
export function decodeHeights(bytes, nx, nz, min, step) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const out = new Float32Array(nx * nz);
  for (let k = 0, p = 0; k < nz; k++) {
    let v = 0;
    for (let i = 0; i < nx; i++, p++) {
      v = (v + view.getInt16(p * 2, true)) & 0xffff;
      out[p] = min + v * step;
    }
  }
  return out;
}

/** Decode a uint16 layer with the heights' quantisation (fluidh.bin); 0 stays 0 ("none"). */
export function decodeLevels(bytes, n, min, step) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const out = new Float32Array(n);
  for (let p = 0; p < n; p++) { const q = view.getUint16(p * 2, true); out[p] = q ? min + q * step : 0; }
  return out;
}

/**
 * The height over a cell split into two flat triangles, as the terrain tiles draw it (terrainTiles.js buildTile): its
 * corners a (west, north), b (east), c (south), d (south-east); (tx, tz) 0..1 across it. `odd`: the diagonal runs a-d,
 * else b-c - the diagonals alternate with the parity of the cell's (i + k) on the grid, so they have no grain.
 */
export function cellTriangle(a, b, c, d, tx, tz, odd) {
  if (odd) return tx >= tz ? a + (b - a) * tx + (d - b) * tz : a + (c - a) * tz + (d - c) * tx;
  return tx + tz <= 1 ? a + (b - a) * tx + (c - a) * tz : d + (c - d) * (1 - tx) + (b - d) * (1 - tz);
}

export class Heightfield {
  /**
   * @param {{nx:number, nz:number, x0:number, z0:number, cell:number}} grid
   * @param {Float32Array} heights nz rows of nx samples
   * @param {number} [outside] the height reported beyond the grid (the open sea's floor)
   */
  constructor(grid, heights, outside = -40) {
    this.nx = grid.nx; this.nz = grid.nz;
    this.x0 = grid.x0; this.z0 = grid.z0;
    this.cell = grid.cell; this.inv = 1 / grid.cell;
    this.x1 = grid.x0 + (grid.nx - 1) * grid.cell;
    this.z1 = grid.z0 + (grid.nz - 1) * grid.cell;
    this.h = heights;
    this.outside = outside;
  }

  /** Height of sample (i, k); `outside` beyond the grid. */
  at(i, k) {
    if (i < 0 || k < 0 || i >= this.nx || k >= this.nz) return this.outside;
    return this.h[k * this.nx + i];
  }

  /**
   * Height (m) at world (x, z): on the two triangles the terrain tiles draw across the cell (terrainTiles.js
   * buildTile; cellTriangle), so that what stands on the ground and what walks on it meet the ground that is seen.
   */
  height(x, z) {
    const fx = (x - this.x0) * this.inv, fz = (z - this.z0) * this.inv;
    if (fx < 0 || fz < 0 || fx > this.nx - 1 || fz > this.nz - 1) return this.outside;
    const i = Math.min(this.nx - 2, Math.floor(fx)), k = Math.min(this.nz - 2, Math.floor(fz));
    const p = k * this.nx + i, h = this.h;
    return cellTriangle(h[p], h[p + 1], h[p + this.nx], h[p + this.nx + 1], fx - i, fz - k, (i + k) & 1);
  }

  /**
   * The ground's gradient at (x, z): metres of rise per metre east and per metre south, over `span` metres.
   * @param {{x:number, z:number}} out
   */
  gradient(x, z, out, span = this.cell) {
    out.x = (this.height(x + span, z) - this.height(x - span, z)) / (2 * span);
    out.z = (this.height(x, z + span) - this.height(x, z - span)) / (2 * span);
    return out;
  }

  /** Steepness at (x, z) as rise over run (1 = 45 degrees). */
  steepness(x, z, span = this.cell) {
    const gx = (this.height(x + span, z) - this.height(x - span, z)) / (2 * span);
    const gz = (this.height(x, z + span) - this.height(x, z - span)) / (2 * span);
    return Math.hypot(gx, gz);
  }

  /** The nearest sample's index into the per-sample layers (clamped to the grid). */
  index(x, z) {
    const i = Math.max(0, Math.min(this.nx - 1, Math.round((x - this.x0) * this.inv)));
    const k = Math.max(0, Math.min(this.nz - 1, Math.round((z - this.z0) * this.inv)));
    return k * this.nx + i;
  }

  /** Whether (x, z) lies on the grid. */
  inside(x, z) { return x >= this.x0 && z >= this.z0 && x <= this.x1 && z <= this.z1; }
}

/**
 * Bilinear sample of a coarse multi-channel byte grid (the region weights): channel `c` of `channels`,
 * each channel stored whole, one after the other.
 * @param {Uint8Array} bytes @param {{nx:number, nz:number, cell:number, x0:number, z0:number}} g
 * @returns {number} 0..1
 */
export function sampleChannel(bytes, g, c, x, z) {
  const fx = Math.max(0, Math.min(g.nx - 1.001, (x - g.x0) / g.cell)), fz = Math.max(0, Math.min(g.nz - 1.001, (z - g.z0) / g.cell));
  const i = Math.floor(fx), k = Math.floor(fz), tx = fx - i, tz = fz - k;
  const o = c * g.nx * g.nz + k * g.nx + i;
  const a = bytes[o], b = bytes[o + 1], cc = bytes[o + g.nx], d = bytes[o + g.nx + 1];
  return (a + (b - a) * tx + (cc - a) * tz + (a - b - cc + d) * tx * tz) / 255;
}
