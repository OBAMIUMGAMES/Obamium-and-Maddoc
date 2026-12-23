/**
 * The open world's ground, drawn: a quadtree of square tiles over the heightfield, every tile the same
 * 32 x 32 cells whatever its size, so near ground is fine (2 m cells) and far ground coarse (16 m) for the
 * same cost per tile. Tiles are built from the heightfield when the viewer comes near, a few per frame, and
 * given back when he leaves (design/mata-nui/MATA_NUI_WORLD_BIBLE.md, "Streaming").
 *
 * A tile's triangles are not indexed: each triangle carries the ground materials of its own three corners,
 * and the shader blends them across it (terrainMaterial.js). Skirts hang from every edge, so neighbours of
 * different detail never show a crack.
 *
 * selectTiles() and buildTile() are pure (unit-tested); TerrainTiles adds the three.js meshes.
 */
import * as THREE from 'three';
import { cellTriangle } from './heightfield.js';

export const TILE_CELLS = 32;
/** Vertices of one tile: its cells' two triangles, plus two per cell along each of the four edges. */
export const TILE_VERTS = TILE_CELLS * TILE_CELLS * 6 + 4 * TILE_CELLS * 6;

/**
 * The tile layout over a heightfield: `levels` deep, the finest tiles' cells as large as the grid's.
 * The root tiles cover the whole grid (and a margin of open sea where its size is not a multiple of theirs).
 * @param {{nx:number, nz:number, x0:number, z0:number, cell:number}} grid
 */
export function tileLayout(grid, levels = 4) {
  const rootSize = TILE_CELLS * grid.cell * (1 << (levels - 1));
  const w = (grid.nx - 1) * grid.cell, d = (grid.nz - 1) * grid.cell;
  const nx = Math.ceil(w / rootSize), nz = Math.ceil(d / rootSize);
  // centred over the grid, on whole cells
  const padX = Math.floor((nx * rootSize - w) / 2 / grid.cell) * grid.cell, padZ = Math.floor((nz * rootSize - d) / 2 / grid.cell) * grid.cell;
  return { levels, rootSize, nx, nz, x0: grid.x0 - padX, z0: grid.z0 - padZ, cell: grid.cell };
}

/** A tile's square: {x0, z0, size, step (metres between its vertices)}. */
export function tileRect(layout, level, ix, iz) {
  const size = layout.rootSize / (1 << level);
  return { x0: layout.x0 + ix * size, z0: layout.z0 + iz * size, size, step: size / TILE_CELLS };
}

/** Horizontal distance from (x, z) to a tile's square (0 inside it). */
export function tileDistance(layout, level, ix, iz, x, z) {
  const r = tileRect(layout, level, ix, iz);
  return Math.hypot(Math.max(r.x0 - x, 0, x - (r.x0 + r.size)), Math.max(r.z0 - z, 0, z - (r.z0 + r.size)));
}

/**
 * The lattice a level's tiles are drawn on: its origin and its cells' spacing (m) - the rows, columns and diagonals
 * along which its triangles meet (propsData.js seatOf).
 */
export const levelLattice = (layout, level) => ({ x0: layout.x0, z0: layout.z0, cell: layout.rootSize / (1 << level) / TILE_CELLS });

/**
 * The height (m) of the ground as a tile of `level` draws it at (x, z): its two triangles over its cell there, from the
 * field's samples at the tile's spacing (buildTile; at the finest level, Heightfield.height itself). A coarse level
 * cuts across the ground's ridges and hollows, metres off it on a steep slope: what stands on the ground and is drawn
 * that far follows it (props.js, the seat on each level).
 * @param {import('./heightfield.js').Heightfield} field
 */
export function drawnHeight(field, layout, level, x, z) {
  const N = TILE_CELLS, size = layout.rootSize / (1 << level), step = size / N, s = Math.round(step / field.cell);
  const rx = layout.x0 + Math.floor((x - layout.x0) / size) * size, rz = layout.z0 + Math.floor((z - layout.z0) / size) * size;
  const i0 = Math.round((rx - field.x0) / field.cell), k0 = Math.round((rz - field.z0) / field.cell);
  const fa = (x - rx) / step, fb = (z - rz) / step;
  const a = Math.max(0, Math.min(N - 1, Math.floor(fa))), b = Math.max(0, Math.min(N - 1, Math.floor(fb)));
  const i = i0 + a * s, k = k0 + b * s;
  return cellTriangle(field.at(i, k), field.at(i + s, k), field.at(i, k + s), field.at(i + s, k + s), fa - a, fb - b, (a + b + i0 + k0) & 1);
}

/**
 * The tiles to draw for a viewer at (x, z): a tile of level L is replaced by its four children while the
 * viewer is within split[L] metres of it.
 * @param {number[]} split one distance per level except the finest
 * @returns {{level:number, ix:number, iz:number}[]}
 */
export function selectTiles(layout, x, z, split) {
  const out = [];
  const visit = (level, ix, iz) => {
    if (level < layout.levels - 1 && tileDistance(layout, level, ix, iz, x, z) < split[level]) {
      for (let b = 0; b < 2; b++) for (let a = 0; a < 2; a++) visit(level + 1, ix * 2 + a, iz * 2 + b);
    } else out.push({ level, ix, iz });
  };
  for (let iz = 0; iz < layout.nz; iz++) for (let ix = 0; ix < layout.nx; ix++) visit(0, ix, iz);
  return out;
}

/**
 * Which level is drawn over each finest tile's square, from the tiles drawn (`leaves`: every tile not split, drawn or
 * open sea): `out` holds one byte a square, row by row from the north-west, (layout.nx x layout.nz) x 2^(levels-1)
 * a side. Pure.
 * @param {{level:number, ix:number, iz:number}[]} leaves
 * @returns {boolean} whether any square's level changed
 */
export function drawnLevels(layout, leaves, out) {
  const top = layout.levels - 1, nx = layout.nx << top;
  let changed = false;
  for (const t of leaves) {
    const k = 1 << (top - t.level), x0 = t.ix * k, z0 = t.iz * k;
    for (let z = z0; z < z0 + k; z++) for (let x = x0; x < x0 + k; x++) {
      const p = z * nx + x;
      if (out[p] !== t.level) { out[p] = t.level; changed = true; }
    }
  }
  return changed;
}

/**
 * Fill a tile's vertex arrays from the heightfield.
 * @param {import('./heightfield.js').Heightfield} field
 * @param {Uint8Array} mat ground material id per height sample
 * @param {{x0:number, z0:number, size:number, step:number}} rect
 * @param {{position:Float32Array, normal:Int8Array, mat:Uint8Array}} out arrays of TILE_VERTS vertices (3 values each)
 * @param {number} [seaMat] the material beyond the grid
 * @returns {{min:number, max:number}} the tile's lowest and highest ground
 */
export function buildTile(field, mat, rect, out, seaMat = 0) {
  const N = TILE_CELLS, n1 = N + 1, step = rect.step;
  const s = Math.round(step / field.cell);                    // grid samples per tile vertex
  const i0 = Math.round((rect.x0 - field.x0) / field.cell), k0 = Math.round((rect.z0 - field.z0) / field.cell);
  const H = SCRATCH.h, M = SCRATCH.m, NX = SCRATCH.nx, NY = SCRATCH.ny, NZ = SCRATCH.nz;
  let min = Infinity, max = -Infinity;
  for (let b = 0; b < n1; b++) {
    for (let a = 0; a < n1; a++) {
      const i = i0 + a * s, k = k0 + b * s, p = b * n1 + a;
      const h = field.at(i, k);
      H[p] = h;
      if (h < min) min = h;
      if (h > max) max = h;
      const inGrid = i >= 0 && k >= 0 && i < field.nx && k < field.nz;
      M[p] = inGrid ? mat[k * field.nx + i] : seaMat;
      // the slope over this tile's own spacing (coarse tiles are lit as the smooth shapes they are)
      const gx = (field.at(i + s, k) - field.at(i - s, k)) / (2 * step), gz = (field.at(i, k + s) - field.at(i, k - s)) / (2 * step);
      const l = 127 / Math.hypot(gx, 1, gz);
      NX[p] = Math.round(-gx * l); NY[p] = Math.round(l); NZ[p] = Math.round(-gz * l);
    }
  }
  const P = out.position, Nn = out.normal, Mm = out.mat;
  let v = 0, hang = 1;
  const put = (p, a, b, drop, m0, m1, m2) => {
    const o = v * 3;
    P[o] = rect.x0 + a * step; P[o + 1] = H[p] - drop; P[o + 2] = rect.z0 + b * step;
    Nn[o] = NX[p] / hang; Nn[o + 1] = NY[p] / hang; Nn[o + 2] = NZ[p] / hang;
    Mm[o] = m0; Mm[o + 1] = m1; Mm[o + 2] = m2;
    v++;
  };
  const tri = (pa, aa, ab, pb, ba, bb, pc, ca, cb, da = 0, db = 0, dc = 0) => {
    const m0 = M[pa], m1 = M[pb], m2 = M[pc];
    put(pa, aa, ab, da, m0, m1, m2); put(pb, ba, bb, db, m0, m1, m2); put(pc, ca, cb, dc, m0, m1, m2);
  };
  for (let b = 0; b < N; b++) {
    for (let a = 0; a < N; a++) {
      const p00 = b * n1 + a, p10 = p00 + 1, p01 = p00 + n1, p11 = p01 + 1;
      // the diagonal alternates (no grain across the tile) by the grid's own parity, whatever the tile's origin, so that
      // a finest tile's triangles are Heightfield.height's (cellTriangle)
      if ((a + b + i0 + k0) & 1) {
        tri(p00, a, b, p01, a, b + 1, p11, a + 1, b + 1);
        tri(p00, a, b, p11, a + 1, b + 1, p10, a + 1, b);
      } else {
        tri(p00, a, b, p01, a, b + 1, p10, a + 1, b);
        tri(p10, a + 1, b, p01, a, b + 1, p11, a + 1, b + 1);
      }
    }
  }
  // skirts: a wall hanging from each edge, facing outward; its normals are half as long, by which the shader knows it and
  // draws it some metres behind the ground (terrainMaterial.js): where two tiles meet no dot of it shows between them
  hang = 2;
  const drop = step * 2.5 + 0.5;
  for (let a = 0; a < N; a++) {
    let p = a, q = a + 1;                                     // north edge (b = 0)
    tri(p, a, 0, q, a + 1, 0, p, a, 0, 0, 0, drop); tri(q, a + 1, 0, q, a + 1, 0, p, a, 0, 0, drop, drop);
    p = N * n1 + a; q = p + 1;                                // south edge (b = N)
    tri(q, a + 1, N, p, a, N, q, a + 1, N, 0, 0, drop); tri(p, a, N, p, a, N, q, a + 1, N, 0, drop, drop);
    p = a * n1; q = p + n1;                                   // west edge (a = 0)
    tri(q, 0, a + 1, p, 0, a, q, 0, a + 1, 0, 0, drop); tri(p, 0, a, p, 0, a, q, 0, a + 1, 0, drop, drop);
    p = a * n1 + N; q = p + n1;                               // east edge (a = N)
    tri(p, N, a, q, N, a + 1, p, N, a, 0, 0, drop); tri(q, N, a + 1, q, N, a + 1, p, N, a, 0, drop, drop);
  }
  return { min, max };
}
const SCRATCH = (() => {
  const n = (TILE_CELLS + 1) * (TILE_CELLS + 1);
  return { h: new Float32Array(n), m: new Uint8Array(n), nx: new Int8Array(n), ny: new Int8Array(n), nz: new Int8Array(n) };
})();

/** The meshes: builds, shows and frees tiles as the viewer moves. */
/** m the viewer may move before the tiles are walked again (a tile's split line is 12% wide: far more than this). */
const STILL = 0.05;

export class TerrainTiles {
  /**
   * @param {object} o
   * @param {import('./heightfield.js').Heightfield} o.field
   * @param {Uint8Array} o.mat ground material per sample
   * @param {THREE.Material} o.material the shared terrain material
   * @param {number[]} [o.split] split distances per level (m)
   * @param {number} [o.levels]
   * @param {number} [o.seaFloor] tiles wholly below this height are open sea: never built
   * @param {number} [o.poolMax] how many freed tile geometries are kept for reuse (the rest are released)
   */
  constructor(o) {
    this.field = o.field;
    this.mat = o.mat;
    this.material = o.material;
    this.layout = tileLayout(o.field, o.levels || 4);
    this.split = o.split || [760, 340, 130];
    this.seaFloor = o.seaFloor ?? -9;
    this.group = new THREE.Group();
    this.group.name = 'terrain';
    this.tiles = new Map();        // key -> record
    this.pool = [];                // geometries to reuse
    this.poolMax = o.poolMax ?? 48;
    this.queue = [];
    this.stats = { built: 0, shown: 0, live: 0, buildMs: 0 };
    this.frame = 0;
    // the level drawn over each finest tile's square (drawnLevels), for the GPU: a thing drawn far off stands on the
    // coarse ground drawn there (props.js); `levelGrid` (x0, z0, 1 / a square's size, squares across)
    const top = this.layout.levels - 1, lx = this.layout.nx << top, lz = this.layout.nz << top;
    this.levelData = new Uint8Array(lx * lz);
    this.levelTexture = new THREE.DataTexture(this.levelData, lx, lz, THREE.RedFormat, THREE.UnsignedByteType);
    this.levelTexture.magFilter = this.levelTexture.minFilter = THREE.NearestFilter;
    this.levelTexture.generateMipmaps = false;
    this.levelTexture.needsUpdate = true;
    this.levelGrid = new THREE.Vector4(this.layout.x0, this.layout.z0, (1 << top) / this.layout.rootSize, lx);
    this.leaves = [];
    for (let iz = 0; iz < this.layout.nz; iz++) for (let ix = 0; ix < this.layout.nx; ix++) this.build(this.record(0, ix, iz));
  }

  key(level, ix, iz) { return (level << 24) | (iz << 12) | ix; }

  record(level, ix, iz) {
    const k = this.key(level, ix, iz);
    let t = this.tiles.get(k);
    if (!t) { t = { level, ix, iz, mesh: null, ready: false, empty: false, queued: false, split: false, used: 0 }; this.tiles.set(k, t); }
    return t;
  }

  geometry() {
    const g = this.pool.pop();
    if (g) return g;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TILE_VERTS * 3), 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(TILE_VERTS * 3), 3, true));
    geo.setAttribute('aMat', new THREE.BufferAttribute(new Uint8Array(TILE_VERTS * 3), 3, false));
    geo.boundingSphere = new THREE.Sphere();
    geo.boundingBox = new THREE.Box3();
    return geo;
  }

  build(t) {
    const t0 = performance.now();
    const rect = tileRect(this.layout, t.level, t.ix, t.iz);
    const geo = this.geometry();
    const A = geo.attributes;
    const r = buildTile(this.field, this.mat, rect, { position: A.position.array, normal: A.normal.array, mat: A.aMat.array });
    t.queued = false;
    if (r.max < this.seaFloor) { this.pool.push(geo); t.empty = true; t.ready = true; return; }
    A.position.needsUpdate = true; A.normal.needsUpdate = true; A.aMat.needsUpdate = true;
    const drop = rect.step * 2.5 + 0.5, lo = r.min - drop;
    geo.boundingSphere.center.set(rect.x0 + rect.size / 2, (lo + r.max) / 2, rect.z0 + rect.size / 2);
    geo.boundingSphere.radius = Math.hypot(rect.size * 0.7072, (r.max - lo) / 2);
    // (both bounds are this tile's, not those of the tile the arrays last were: occlusion.js culls by the box)
    geo.boundingBox.min.set(rect.x0, lo, rect.z0);
    geo.boundingBox.max.set(rect.x0 + rect.size, r.max, rect.z0 + rect.size);
    const mesh = new THREE.Mesh(geo, this.material);
    mesh.matrixAutoUpdate = false;
    mesh.receiveShadow = true;
    mesh.visible = false;
    this.group.add(mesh);
    t.mesh = mesh; t.ready = true; t.min = r.min; t.max = r.max;
    this.stats.built++;
    this.stats.buildMs = performance.now() - t0;
  }

  /** Free every tile (never a root) not wanted for 180 frames and not waiting to be built. */
  freeUnused() {
    let any = false;
    for (const t of this.tiles.values()) if (t.level > 0 && t.used < this.frame - 180 && !t.queued) { this.free(t); any = true; }
    if (any) this._last = null;                // (freed tiles: walk again next frame)
  }

  free(t) {
    if (t.mesh) {
      this.group.remove(t.mesh);
      // (kept for the next tile, up to a point: after a long jump twice the usual number of tiles is live for a moment)
      if (this.pool.length < this.poolMax) this.pool.push(t.mesh.geometry); else t.mesh.geometry.dispose();
      t.mesh = null;
    }
    this.tiles.delete(this.key(t.level, t.ix, t.iz));
  }

  /**
   * Show the tiles for a viewer at (x, z); build what is missing, at most `budgetMs` of it this frame
   * (always at least one tile).
   */
  update(x, z, budgetMs = 3) {
    // (the viewer within `still` m of the last walk, nothing waiting to be built: the same tiles as last frame - the
    // walk, its distances, the visibility and the level texture are not redone; a fight in one place costs little here.
    // What the last walk went through is marked as used this frame, so the unused still age and are freed)
    if (this._last && this.queue.length === 0 && Math.abs(x - this._last.x) < STILL && Math.abs(z - this._last.z) < STILL) {
      const f = ++this.frame;
      for (const t of this._visited) t.used = f;
      if (f % 30 === 0) this.freeUnused();
      return this.stats.shown;
    }
    this._last = this._last || { x: 0, z: 0 };
    this._last.x = x; this._last.z = z;
    this.frame++;
    const L = this.layout, shown = this._shown || (this._shown = []), leaves = this.leaves;
    const visited = this._visited || (this._visited = []);
    shown.length = 0;
    visited.length = 0;
    leaves.length = 0;
    const kidsAt = this._kids || (this._kids = Array.from({ length: L.levels + 1 }, () => []));
    const visit = (t) => {
      t.used = this.frame;
      visited.push(t);
      const d = tileDistance(L, t.level, t.ix, t.iz, x, z);
      const S = this.split[t.level];
      // (a tile that has split stays split a little further out: no flicker on the line)
      t.split = t.level < L.levels - 1 && d < (t.split ? S * 1.12 : S);
      if (t.split) {
        let all = true;
        const kids = kidsAt[t.level];          // (one list per level: a tile's children are visited before its sibling's)
        kids.length = 0;
        for (let b = 0; b < 2; b++) for (let a = 0; a < 2; a++) {
          const c = this.record(t.level + 1, t.ix * 2 + a, t.iz * 2 + b);
          c.used = this.frame;
          kids.push(c);
          if (!c.ready) { all = false; if (!c.queued) { c.queued = true; c.d = d; this.queue.push(c); } }
        }
        if (all) { const k0 = kids[0], k1 = kids[1], k2 = kids[2], k3 = kids[3]; visit(k0); visit(k1); visit(k2); visit(k3); return; }
      }
      leaves.push(t);
      if (!t.empty) shown.push(t);
    };
    for (let iz = 0; iz < L.nz; iz++) for (let ix = 0; ix < L.nx; ix++) visit(this.record(0, ix, iz));

    // build: the nearest first (the queue is short; a sort per frame is cheap)
    if (this.queue.length) {
      for (const c of this.queue) c.d = tileDistance(L, c.level, c.ix, c.iz, x, z);
      this.queue.sort((a, b) => b.d - a.d);
      const t0 = performance.now();
      do {
        const c = this.queue.pop();
        if (c.used >= this.frame - 1) this.build(c); else c.queued = false;   // (no longer wanted: skip)
      } while (this.queue.length && performance.now() - t0 < budgetMs);
      this._last = null;                       // (built tiles: the next walk shows them, even standing still)
    }

    for (const t of this.tiles.values()) if (t.mesh) t.mesh.visible = false;
    for (const t of shown) if (t.mesh) t.mesh.visible = true;
    if (drawnLevels(L, leaves, this.levelData)) this.levelTexture.needsUpdate = true;
    // free what has not been wanted for a while (never the roots)
    if (this.frame % 30 === 0) this.freeUnused();
    this.stats.shown = shown.length;
    this.stats.live = this.tiles.size;
    return shown.length;
  }

  /** Whether everything wanted around (x, z) is built (the loading screen waits on this). */
  settled() { return this.queue.length === 0; }

  dispose() {
    for (const t of this.tiles.values()) if (t.mesh) { this.group.remove(t.mesh); t.mesh.geometry.dispose(); }
    for (const g of this.pool) g.dispose();
    this.tiles.clear(); this.pool.length = 0; this.queue.length = 0;
    this.levelTexture.dispose();
  }
}
