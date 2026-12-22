/**
 * OCCLUSION CULLING (design/mata-nui/OPEN_WORLD_OPTIMISATION.md, "What is drawn"): what stands wholly behind the
 * island's own ground - a village behind Mount Ihu, the river on the far side of a ridge - is not sent to the GPU.
 *
 * The usual ways ask the GPU (occlusion queries) or draw the occluders small on the CPU. The island is a height field,
 * and a height field has a cheaper one, its SKYLINE: along each of `rays` directions from the camera, the steepest
 * angle up at which the ground stands, out to each distance. A thing whose top lies lower than the skyline in front of
 * it, all across its width, cannot be seen. (Horizon culling: Lloyd & Egbert, "Horizon Occlusion Culling for Real-time
 * Rendering of Hierarchical Terrains", 2002.) No GPU work, no frame of delay, nothing drawn to find out.
 *
 * It only ever errs toward drawing. The ground is read from grids of the LOWEST height round each place, wide enough
 * that neither the coarse triangles far ground is drawn with nor the gap between two rays can lie lower; ground nearer
 * than `near` hides nothing; the skyline is taken as `margin` lower than it is.
 *
 * Pure but for `apply` (three's objects): unit-tested, tests/unit/world/occlusion.test.mjs.
 */
import { Box3 } from 'three';

/**
 * The lowest height in and round each cell of a coarser grid: the least of every sample within `cell` m of the cell's
 * square. A triangle whose corners stand `cell` m apart or less nowhere passes under it.
 * @param {import('./heightfield.js').Heightfield} field
 * @param {number} cell m, a whole number of the field's own
 */
export function lowGrid(field, cell) {
  const n = Math.max(1, Math.round(cell / field.cell)), nx = Math.ceil((field.nx - 1) / n), nz = Math.ceil((field.nz - 1) / n);
  // (the least in each cell with its edges first, then the least of its nine)
  const own = new Float32Array(nx * nz).fill(Infinity), low = new Float32Array(nx * nz);
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
    let m = Infinity;
    const k1 = Math.min(field.nz - 1, (k + 1) * n), i1 = Math.min(field.nx - 1, (i + 1) * n);
    for (let b = k * n; b <= k1; b++) for (let a = i * n, p = b * field.nx + a; a <= i1; a++, p++) if (field.h[p] < m) m = field.h[p];
    own[k * nx + i] = m;
  }
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
    let m = Infinity;
    for (let b = k - 1; b <= k + 1; b++) for (let a = i - 1; a <= i + 1; a++) {
      const h = a < 0 || b < 0 || a >= nx || b >= nz ? field.outside : own[b * nx + a];
      if (h < m) m = h;
    }
    low[k * nx + i] = m;
  }
  return { nx, nz, inv: 1 / (n * field.cell), x0: field.x0, z0: field.z0, h: low };
}

/**
 * @param {import('./heightfield.js').Heightfield} field the ground
 * @param {object} cfg CONFIG.matanui.occlusion: `rays` round the camera; `near`, `far` m the ground hides between;
 *   `step` [m, share of the distance] between two readings along a ray; `fine` [cell m, out to m] and `coarse` cell m of
 *   the low grids; `margin` (a slope) taken off the skyline; `move` m the camera goes before it is read again
 */
export function createOcclusion(field, cfg) {
  const N = cfg.rays, TAU = Math.PI * 2, per = N / TAU;
  const fine = lowGrid(field, cfg.fine[0]), coarse = lowGrid(field, cfg.coarse);
  const dist = [];
  for (let d = cfg.near; d < cfg.far; d += Math.max(cfg.step[0], d * cfg.step[1])) dist.push(d);
  const R = dist.length, sky = new Float32Array(N * R), read = new Int32Array(N).fill(-1);
  const dx = new Float64Array(N), dz = new Float64Array(N);
  for (let a = 0; a < N; a++) { dx[a] = Math.cos(a / per); dz[a] = Math.sin(a / per); }
  const eye = { x: NaN, y: 0, z: 0 };
  let on = cfg.on !== false, open = false, version = 0;
  const stats = { tested: 0, hidden: 0 };

  /** Ray `a`'s skyline from the eye: at each reading, the steepest slope up to the ground so far. */
  function readRay(a) {
    read[a] = version;
    let best = -Infinity;
    for (let r = 0, o = a * R; r < R; r++, o++) {
      const d = dist[r], g = d < cfg.fine[1] ? fine : coarse;
      const i = Math.floor((eye.x + dx[a] * d - g.x0) * g.inv), k = Math.floor((eye.z + dz[a] * d - g.z0) * g.inv);
      if (i >= 0 && k >= 0 && i < g.nx && k < g.nz) {
        const s = (g.h[k * g.nx + i] - eye.y) / d;
        if (s > best) best = s;
      }
      sky[o] = best;
    }
  }

  /**
   * The camera this frame is drawn from. Its skyline is read again once it has moved `move` m.
   * @returns {number} a number that changes when the skyline does (what was tested against it is tested again)
   */
  function look(p) {
    if (Math.abs(p.x - eye.x) < cfg.move && Math.abs(p.y - eye.y) < cfg.move && Math.abs(p.z - eye.z) < cfg.move) return version;
    eye.x = p.x; eye.y = p.y; eye.z = p.z;
    // (a camera in the ground - a cave, a tunnel's mouth - is under the skyline itself: nothing is hidden from there)
    open = p.y > field.height(p.x, p.z) + 0.2;
    return ++version;
  }

  /** The last reading nearer than `d` m, or -1. */
  function before(d) {
    if (d <= dist[0]) return -1;
    let lo = 0, hi = R - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (dist[m] < d) lo = m; else hi = m - 1; }
    return lo;
  }

  /**
   * Whether what stands within `r` m of (x, z), nowhere higher than `top`, is behind the ground from the eye.
   */
  function hidden(x, z, r, top) {
    if (!on || !open) return false;
    const ex = x - eye.x, ez = z - eye.z, d = Math.hypot(ex, ez), front = d - r;
    const b = before(front - cfg.move);
    if (b < 0) return false;
    stats.tested++;
    const rise = top - eye.y, slope = (rise > 0 ? rise / front : rise / (d + r)) + cfg.margin;
    const mid = Math.atan2(ez, ex) * per, half = Math.asin(Math.min(1, r / d)) * per + 1;   // (a ray more to each side)
    for (let a = Math.floor(mid - half), e = Math.ceil(mid + half); a <= e; a++) {
      const q = ((a % N) + N) % N;
      if (read[q] !== version) readRay(q);
      if (sky[q * R + b] < slope) return false;
    }
    stats.hidden++;
    return true;
  }

  const box = new Box3();
  /** Hidden by its own bounds: a mesh (its geometry's box, in the world), `up` m taller than drawn at rest. */
  function meshHidden(m, up) {
    const g = m.geometry;
    if (!g.boundingBox) g.computeBoundingBox();
    if (m.matrixAutoUpdate) m.updateWorldMatrix(true, false);
    box.copy(g.boundingBox).applyMatrix4(m.matrixWorld);
    if (box.isEmpty()) return false;
    return hidden((box.min.x + box.max.x) / 2, (box.min.z + box.max.z) / 2, Math.hypot(box.max.x - box.min.x, box.max.z - box.min.z) / 2, box.max.y + up);
  }
  /**
   * Leave the hidden meshes of `group` out of the frame, and bring the others back: through their layers, so `visible`
   * stays their owner's. A mesh is tested when it is new and when the skyline has changed. One that is never culled by
   * the frustum (its instances are chosen elsewhere, or it is everywhere: the sea) is left alone.
   */
  function apply(group, up = 0) {
    for (const m of group.children) {
      if (m.children.length) apply(m, up);
      if (!m.isMesh || !m.frustumCulled || m.isInstancedMesh || !m.visible || m.userData.skyline === version) continue;
      m.userData.skyline = version;
      m.layers.mask = meshHidden(m, up) ? 0 : 1;
    }
  }

  return {
    look, hidden, apply, stats,
    get version() { return version; },
    get on() { return on; },
    /** On or off (the checks' and the benchmark's comparison). */
    enable(v) { on = !!v; version++; eye.x = NaN; },
  };
}
