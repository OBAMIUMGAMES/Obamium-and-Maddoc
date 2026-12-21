/**
 * THE ROUTES DRAWN: Le-Koro's vine ladder (the other ladders are their sites' own) and - only when the developer's
 * test area is on (CONFIG.traversal.network.testCourses) - the old trial courses: plain walls, steps and boxes that
 * test the mechanics on exact geometry. Nothing else: the island's climbs and vaults are its own ground (its steep
 * rock, its rocks, logs and stumps: surface.js, probes.js), drawn as the terrain and the props they are - no module,
 * no block is added for them in normal play.
 *
 * What is drawn matches what stops a body: every block is built on its registered box (routes.js solidify), its faces
 * within a few centimetres of the box's. Draw calls: everything within `chunk` m (CONFIG.traversal.network) is one
 * merged mesh with one shared material (a MeshLambertMaterial with vertex colours, lit like the rest of the island),
 * judged from the nearest point of what it draws (BoxLOD): in full within `farFrom[0]` m, beyond each `farFrom[i]` by
 * a far level clustered on a grid of `farCell[i]` m (propsData.js clusterLevel), not at all beyond `drawDistance` m.
 */
import * as THREE from 'three';
import { clusterLevel } from '../world/propsData.js';

/** sRGB hex as the renderer's linear working colour. */
const lin = (h) => { const c = new THREE.Color().setHex(h); return [c.r, c.g, c.b]; };
const L = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'number' && k !== 'strata' && k !== 'hold' ? lin(v) : v]));

/** The test area's stone: its body, its worn lips, the grooves and cracks, its top; the strata's height (m), the holds' share. */
const TEST = L({ body: 0x8c7253, lip: 0xc9ae80, groove: 0x6b553b, top: 0xa48a61, strata: 0.62, hold: 0.24 });

// ---------------------------------------------------------------- noise (fixed, from the position)
function hash3(x, y, z) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 1440662683);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const fade = (t) => t * t * (3 - 2 * t);
/** Value noise in [-1, 1]. */
function vnoise(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const tx = fade(x - xi), ty = fade(y - yi), tz = fade(z - zi);
  const c = (i, j, k) => hash3(xi + i, yi + j, zi + k);
  const a = c(0, 0, 0) + (c(1, 0, 0) - c(0, 0, 0)) * tx, b = c(0, 1, 0) + (c(1, 1, 0) - c(0, 1, 0)) * tx;
  const e = c(0, 0, 1) + (c(1, 0, 1) - c(0, 0, 1)) * tx, f = c(0, 1, 1) + (c(1, 1, 1) - c(0, 1, 1)) * tx;
  const m = a + (b - a) * ty, n = e + (f - e) * ty;
  return (m + (n - m) * tz) * 2 - 1;
}
const fbm = (x, y, z) => vnoise(x, y, z) * 0.62 + vnoise(x * 2.13, y * 2.13, z * 2.13) * 0.28 + vnoise(x * 4.37, y * 4.37, z * 4.37) * 0.1;
const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ---------------------------------------------------------------- the geometry sink (one per chunk)
class Sink {
  constructor(ox, oz) { this.ox = ox; this.oz = oz; this.p = []; this.n = []; this.c = []; this.i = []; }
  get count() { return this.p.length / 3; }
  /**
   * A patch of (nu + 1) x (nv + 1) points, `at(i, j)` giving [x, y, z, r, g, b] in world space; its triangles turned
   * so they face away from `inside` (a point within the shape), its normals from its own neighbours.
   */
  grid(nu, nv, at, inside) {
    const base = this.count, P = [], C = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const q = at(i, j); P.push(q); C.push(q); }
    const W = nu + 1, idx = (i, j) => clamp(j, 0, nv) * W + clamp(i, 0, nu);
    let flip = 0;
    const N = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const a = P[idx(i + 1, j)], b = P[idx(i - 1, j)], c = P[idx(i, j + 1)], d = P[idx(i, j - 1)];
      const ux = a[0] - b[0], uy = a[1] - b[1], uz = a[2] - b[2], vx = c[0] - d[0], vy = c[1] - d[1], vz = c[2] - d[2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const l = Math.hypot(nx, ny, nz) || 1;
      nx /= l; ny /= l; nz /= l;
      N.push([nx, ny, nz]);
      if (i === nu >> 1 && j === nv >> 1) { const q = P[idx(i, j)]; flip = (q[0] - inside[0]) * nx + (q[1] - inside[1]) * ny + (q[2] - inside[2]) * nz < 0 ? 1 : 0; }
    }
    for (let k = 0; k < P.length; k++) {
      const q = P[k], nn = N[k], s = flip ? -1 : 1;
      this.p.push(q[0] - this.ox, q[1], q[2] - this.oz);
      this.n.push(nn[0] * s, nn[1] * s, nn[2] * s);
      this.c.push(C[k][3], C[k][4], C[k][5]);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = base + j * W + i, b = a + 1, c = a + W + 1, d = a + W;
      if (flip) this.i.push(a, c, b, a, d, c); else this.i.push(a, b, c, a, c, d);
    }
  }
  /** A flat quad (a, b, c, d counter-clockwise seen from outside), normal n, colour col. */
  quad(a, b, c, d, n, col) {
    const base = this.count;
    for (const v of [a, b, c, d]) { this.p.push(v[0] - this.ox, v[1], v[2] - this.oz); this.n.push(n[0], n[1], n[2]); this.c.push(col[0], col[1], col[2]); }
    this.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  /** A beam between two points `t` m thick, its sides turned to `yaw` (a vine, a rope, a rung). */
  beam(a, b, t, yaw, colour) {
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
    const ux = Math.cos(yaw), uz = -Math.sin(yaw), nx = Math.sin(yaw), nz = Math.cos(yaw), h = t / 2;
    const C = (su, sn, k) => [a.x + dx * k + ux * h * su + nx * h * sn, a.y + dy * k, a.z + dz * k + uz * h * su + nz * h * sn];
    this.quad(C(-1, 1, 0), C(1, 1, 0), C(1, 1, 1), C(-1, 1, 1), [nx, 0, nz], colour);
    this.quad(C(1, -1, 0), C(-1, -1, 0), C(-1, -1, 1), C(1, -1, 1), [-nx, 0, -nz], colour);
    this.quad(C(1, 1, 0), C(1, -1, 0), C(1, -1, 1), C(1, 1, 1), [ux, 0, uz], colour);
    this.quad(C(-1, -1, 0), C(-1, 1, 0), C(-1, 1, 1), C(-1, -1, 1), [-ux, 0, -uz], colour);
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.count > 65535 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1));
    g.computeBoundingSphere();
    return g;
  }
}

// ---------------------------------------------------------------- rock: a rounded, displaced block
/**
 * A block of rock on box `b` (centre x, z; yaw; w x d; from `y0` to `top`): its four sides and its top, the edges
 * rounded by `round` m, the surface pushed along its normal by `disp(P, N, front)` (P the point on the box, N the
 * rounded box's normal there, `front` 0..1 how much it is the front face) and coloured by `paint(P, N, front, k)`.
 * Boundaries are shared between faces (the same point gives the same answer), so the block has no seams.
 */
function rockBox(S, b, y0, top, opts) {
  const nx = Math.sin(b.yaw), nz = Math.cos(b.yaw), rx = Math.cos(b.yaw), rz = -Math.sin(b.yaw);
  const hw = b.w / 2, hd = b.d / 2, c = Math.min(opts.round, hw * 0.4, hd * 0.4);
  const H = top - y0;
  const world = (s, t, y) => [b.x + rx * s + nx * t, y, b.z + rz * s + nz * t];
  const inside = [b.x, (y0 + top) / 2, b.z];
  // a point on the box in its frame (s along r, t along n, y up) to the drawn point and its colour
  const at = (s, t, y) => {
    const cs = clamp(s, -hw + c, hw - c), ct = clamp(t, -hd + c, hd - c), cy = Math.min(y, top - c);
    let ex = s - cs, ez = t - ct, ey = y - cy;
    const l = Math.hypot(ex, ey, ez);
    let Ns, Nt, Ny;
    if (l > 1e-6) { Ns = ex / l; Nt = ez / l; Ny = ey / l; ex = Ns * c; ey = Ny * c; ez = Nt * c; } else { Ns = 0; Nt = 0; Ny = 1; }
    const qs = cs + ex, qt = ct + ez, qy = cy + ey;
    const front = Math.max(0, Nt) ** 4 * (1 - Math.abs(Ny));
    const P = world(s, t, y);
    const N = [rx * Ns + nx * Nt, Ny, rz * Ns + nz * Nt];
    const k = opts.disp(P, N, front, s, t, y);
    const Q = world(qs, qt, qy);
    const col = opts.paint(P, N, front, s, t, y, k);
    return [Q[0] + N[0] * k, Q[1] + N[1] * k, Q[2] + N[2] * k, col[0], col[1], col[2]];
  };
  const seg = (len, step, lo = 2, hi = 48) => clamp(Math.ceil(len / step), lo, hi);
  const nvy = seg(H, opts.stepY), nus = seg(b.w, opts.stepS), nut = seg(b.d, opts.stepT);
  const nbs = seg(b.w, opts.stepS * 1.6), nbt = seg(b.d, opts.stepT * 1.4);
  // front (+n), back (-n), right (+r), left (-r), top
  S.grid(nus, nvy, (i, j) => at(-hw + b.w * i / nus, hd, y0 + H * j / nvy), inside);
  if (opts.back !== false) S.grid(nbs, seg(H, opts.stepY * 1.8), (i, j, n = seg(H, opts.stepY * 1.8)) => at(hw - b.w * i / nbs, -hd, y0 + H * j / n), inside);
  S.grid(nbt, nvy, (i, j) => at(hw, hd - b.d * i / nbt, y0 + H * j / nvy), inside);
  S.grid(nbt, nvy, (i, j) => at(-hw, -hd + b.d * i / nbt, y0 + H * j / nvy), inside);
  S.grid(seg(b.w, opts.stepS * 1.4), nut, (i, j, n = seg(b.w, opts.stepS * 1.4)) => at(-hw + b.w * i / n, hd - b.d * j / nut, top), inside);
}

/** A block of the test area: its climbable face's strata, holds and cracks, its lip. */
function testBlock(S, b, sink, ground) {
  const G = TEST;
  const seed = (b.seed || 0) % 1000 + 17;
  const band = G.strata * (0.85 + 0.3 * hash3(seed, 3, 7));
  const base = b.base, top = b.top, floor = b.floor !== undefined ? Math.min(b.floor, base) : base;
  const cracks = [];
  for (let k = 0, n = 2 + Math.floor(hash3(seed, 9, 1) * 3); k < n; k++) {
    cracks.push((hash3(seed, k, 5) - 0.5) * b.w * 0.8);
  }
  const lineW = b.w * G.hold;       // the climbing line: worn holds up the middle
  // is the back seen? (where the ground behind stands under its top)
  let back = true;
  if (ground) { const bx = b.x - Math.sin(b.yaw) * (b.d / 2 + 0.6), bz = b.z - Math.cos(b.yaw) * (b.d / 2 + 0.6); back = ground.terrain(bx, bz) < top - 0.35; }
  const climb = !!b.climb;
  const strataOf = (y) => { const ph = (y - base) / band; return ph - Math.floor(ph); };
  rockBox(S, b, floor - sink, top, {
    round: 0.4, stepY: 0.42, stepS: 0.5, stepT: 0.8, back,
    disp(P, N, front, s, t, y) {
      const side = 1 - front, vert = 1 - Math.abs(N[1]);
      const f = strataOf(y);
      let k = (f > 0.84 ? 0.075 : f < 0.1 ? -0.055 : 0) * vert;                 // the lip of each stratum, the groove under it
      k += 0.045 * fbm(P[0] * 1.3, P[1] * 1.3, P[2] * 1.3) + 0.02 * vnoise(P[0] * 4.1, P[1] * 4.1, P[2] * 4.1);
      k += 0.07 * fbm(P[0] * 0.33 + seed, P[1] * 0.33, P[2] * 0.33);           // the large relief: bulges and hollows
      if (front > 0.2) {
        for (const cx of cracks) k -= 0.08 * Math.exp(-(((s - cx) / 0.1) ** 2)) * front * (0.6 + 0.4 * vnoise(s, y * 0.7, seed));
        if (climb && Math.abs(s) < lineW) {                                    // holds: knobs on a staggered lattice
          const hy = (y - base) / 0.62, hs = s / 0.55 + (Math.floor(hy) % 2) * 0.5;
          const dy = hy - Math.round(hy), ds = hs - Math.round(hs);
          k += 0.06 * Math.max(0, 1 - (dy * dy + ds * ds) * 9) * front;
        }
        k = clamp(k, -0.14, 0.14);
      }
      // the sides and back bulge outward (never in: no invisible wall), more the lower they are - the rock flares into
      // the hillside, its top edge kept on the box (no rock to stand on where no deck is); a talus at the foot
      const low = smooth(top, top - 2.5, y);
      k += side * vert * (0.06 + low * (0.16 + 0.2 * (0.5 + 0.5 * fbm(P[0] * 0.45, P[1] * 0.3, P[2] * 0.45))) + 0.3 * Math.max(0, 1 - (y - floor) / 2.2));
      if (N[1] > 0.95) return clamp(k, -0.03, 0.04);
      return Math.max(k, -0.14 * front);                                         // only the front may sink in (its cracks)
    },
    paint(P, N, front, s, t, y, k) {
      const f = strataOf(y), v = 0.86 + 0.24 * (0.5 + 0.5 * fbm(P[0] * 0.9 + 3, P[1] * 0.9, P[2] * 0.9));
      if (N[1] > 0.7) {                                                        // the top: moss, snow, sand or ash; a worn edge
        const edge = smooth(0.6, 0.15, Math.abs(t - b.d / 2));
        let col = mix(G.top, G.body, 0.25 * (0.5 + 0.5 * vnoise(P[0] * 0.7, 0, P[2] * 0.7)));
        if (climb) col = mix(col, G.lip, edge * 0.7);
        return mul(col, v);
      }
      let col = mix(G.body, G.lip, 0.18 * (0.5 + 0.5 * fbm(P[0] * 0.21 + 7, P[1] * 0.21, P[2] * 0.21)));   // broad patches
      col = mix(col, G.groove, 0.22 * Math.max(0, vnoise(s * 1.6 + seed, P[1] * 0.12, t * 1.6)));            // weathering streaks down it
      if (f > 0.84) col = mix(col, G.lip, 0.7);                                 // lighter worn lips
      else if (f < 0.1) col = mix(col, G.groove, 0.55);                         // darker grooves
      if (k < -0.05) col = mix(col, G.groove, 0.7);                              // cracks
      if (front > 0.3 && climb && Math.abs(s) < lineW) col = mix(col, G.lip, 0.28 * front);   // the climbing line, worn lighter
      if (front > 0.3 && climb && y > top - 0.3) col = mix(col, G.lip, 0.8);     // the ledge's worn lip
      if (y < base + 0.25) col = mix(col, G.groove, 0.5);                       // earth at its foot
      return mul(col, v);
    },
  });
}

/** A box of the test area to vault (or to be refused): rounded, its top paler. */
function testBox(S, v, sink) {
  const G = TEST, seed = (v.seed || 0) % 1000 + 5;
  rockBox(S, v, v.base - sink, v.top, {
    round: Math.min(v.d, v.h) * 0.38, stepY: 0.26, stepS: 0.36, stepT: 0.3,
    disp(P, N) {
      const vert = 1 - Math.abs(N[1]);
      const k = 0.06 * fbm(P[0] * 1.1 + seed, P[1] * 1.1, P[2] * 1.1) + 0.06 * fbm(P[0] * 0.4, P[1] * 0.4 + seed, P[2] * 0.4);
      return N[1] > 0.95 ? clamp(k, -0.03, 0.03) : clamp(k, -0.04, 0.14) + 0.05 * vert * smooth(v.top, v.base, P[1]);
    },
    paint(P, N) {
      const v2 = 0.86 + 0.24 * (0.5 + 0.5 * fbm(P[0] * 1.2, P[1] * 1.2, P[2] * 1.2));
      let col = N[1] > 0.6 ? mix(G.body, G.top, 0.55) : G.body;
      if (P[1] < v.base + 0.2) col = mix(col, G.groove, 0.5);
      return mul(col, v2);
    },
  });
}

/** The ladders not drawn by their site: two vines from the rim down to the foot, rungs between them, a few leaves. */
function vineLadder(S, l) {
  const V = { body: lin(0x2c5418), hold: lin(0x4a7a2c), leaf: lin(0x3f7a24) }, yaw = l.facing, ux = Math.cos(yaw), uz = -Math.sin(yaw);
  const half = (l.width || 1) / 2;
  for (const s of [-1, 1]) {
    S.beam({ x: l.foot.x + ux * half * s, y: l.foot.y - 0.2, z: l.foot.z + uz * half * s }, { x: l.top.x + ux * half * s, y: l.top.y + 0.08, z: l.top.z + uz * half * s }, 0.07, yaw, V.body);
  }
  const rise = l.top.y - l.foot.y;
  for (let y = 0.4; y < rise - 0.1; y += 0.42) {
    const k = y / rise, cx = l.foot.x + (l.top.x - l.foot.x) * k, cz = l.foot.z + (l.top.z - l.foot.z) * k, cy = l.foot.y + y;
    S.beam({ x: cx - ux * half, y: cy, z: cz - uz * half }, { x: cx + ux * half, y: cy + 0.001, z: cz + uz * half }, 0.05, yaw + Math.PI / 2, V.hold);
    if (hash3(Math.floor(cx * 10), Math.floor(cy * 10), Math.floor(cz * 10)) > 0.6) {
      const lx = cx + ux * half * (hash3(1, Math.floor(cy * 10), 2) * 2 - 1), lz = cz + uz * half * (hash3(2, Math.floor(cy * 10), 1) * 2 - 1);
      S.beam({ x: lx, y: cy - 0.12, z: lz }, { x: lx, y: cy + 0.06, z: lz }, 0.2, yaw + hash3(3, Math.floor(cy * 10), 3), V.leaf);
    }
  }
}

const _eye = new THREE.Vector3();
/**
 * A level of detail picked by how far the camera is from the nearest point of `box` (local to the LOD: what its
 * levels draw), not from the LOD's origin: a chunk's routes may lie anywhere in its square, and a near one must not
 * be shown coarse, or hidden, because the square's middle is far.
 */
export class BoxLOD extends THREE.LOD {
  /** @param {THREE.Box3} box what the levels draw, in the LOD's own frame */
  constructor(box) { super(); this.box = box; }
  /** (THREE.LOD's update, the distance measured to the box) */
  update(camera) {
    const levels = this.levels;
    if (levels.length < 2) return;
    _eye.setFromMatrixPosition(camera.matrixWorld);
    const distance = this.box.distanceToPoint(this.worldToLocal(_eye)) / camera.zoom;
    levels[0].object.visible = true;
    let i = 1;
    for (; i < levels.length; i++) {
      let at = levels[i].distance;
      if (levels[i].object.visible) at -= at * levels[i].hysteresis;
      if (distance < at) break;
      levels[i - 1].object.visible = false;
      levels[i].object.visible = true;
    }
    this._currentLevel = i - 1;
    for (; i < levels.length; i++) levels[i].object.visible = false;
  }
}

/** A chunk's merged geometry clustered on a grid of `cell` m (its far level), or null when nothing is left of it. */
function farGeometry(geo, cell) {
  const part = {
    position: geo.attributes.position.array, normal: geo.attributes.normal.array, color: geo.attributes.color.array,
    index: geo.index.array, uv: null, cell: null,
  };
  const low = clusterLevel(part, cell);
  if (!low.index.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(low.position, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(low.normal, 3));
  g.setAttribute('color', new THREE.BufferAttribute(low.color, 3));
  g.setIndex(new THREE.BufferAttribute(low.index, 1));
  g.computeBoundingSphere();
  return g;
}

/**
 * Draw the registered routes: the vine ladder, and the test area's blocks and boxes when it is on, merged by chunk.
 * @param {import('./routes.js').Routes} routes
 * @param {{chunk?:number, drawDistance?:number, farFrom?:number[], farCell?:number[], farHysteresis?:number, sink?:number, ground?:object}} [opts]
 *   CONFIG.traversal.network, and the island's ground (a block's back is drawn only where the ground behind it does
 *   not hide it); without `farFrom` a chunk has no far level
 * @returns {THREE.Group} `dispose()` frees its geometry and material; `userData.stats`: chunks, triangles, farTriangles
 */
export function buildRouteSites(routes, opts = {}) {
  const chunk = opts.chunk || 256, far = opts.drawDistance || 700, sink = opts.sink ?? 1.2, ground = opts.ground || null;
  const farFrom = opts.farFrom || [], farCell = opts.farCell || [], farHysteresis = opts.farHysteresis ?? 0.05;
  const sinks = new Map();
  const sinkAt = (x, z) => {
    const i = Math.floor(x / chunk), k = Math.floor(z / chunk), key = `${i},${k}`;
    if (!sinks.has(key)) sinks.set(key, new Sink((i + 0.5) * chunk, (k + 0.5) * chunk));
    return sinks.get(key);
  };
  for (const b of routes.blocks) if (b.look !== 'site') testBlock(sinkAt(b.x, b.z), b, sink, ground);   // ('site': its site draws it)
  for (const v of routes.vaults) testBox(sinkAt(v.x, v.z), v, Math.min(sink, 0.5));
  for (const l of routes.ladders) if (!l.drawn) vineLadder(sinkAt(l.foot.x, l.foot.z), l);

  const group = new THREE.Group();
  group.name = 'traversal-routes';
  const stats = { chunks: 0, triangles: 0, vertices: 0, farTriangles: 0 };
  group.userData.stats = stats;
  if (!sinks.size) return Object.assign(group, { dispose() {} });
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const geos = [];
  for (const [key, S] of sinks) {
    if (!S.i.length) continue;
    const geo = S.geometry();
    geos.push(geo);
    geo.computeBoundingBox();
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = `traversal-routes-${key}`;
    const lod = new BoxLOD(geo.boundingBox.clone());
    lod.name = `traversal-routes-lod-${key}`;
    lod.position.set(S.ox, 0, S.oz);
    lod.addLevel(mesh, 0);
    farFrom.forEach((from, j) => {
      const low = from > 0 && from < far && farCell[j] > 0 ? farGeometry(geo, farCell[j]) : null;
      if (!low) return;
      geos.push(low);
      const coarse = new THREE.Mesh(low, mat);
      coarse.name = `traversal-routes-${key}:far${j}`;
      lod.addLevel(coarse, from, farHysteresis);
      stats.farTriangles += low.index.count / 3;
    });
    lod.addLevel(new THREE.Object3D(), far);
    group.add(lod);
    stats.chunks++;
    stats.triangles += S.i.length / 3;
    stats.vertices += S.count;
  }
  group.dispose = () => { for (const g of geos) g.dispose(); mat.dispose(); };
  return group;
}
