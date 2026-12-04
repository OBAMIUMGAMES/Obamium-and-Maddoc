/**
 * THE ROUTES DRAWN (docs/TRAVERSAL_SYSTEM.md, "Routes"): the trial courses' walls, steps and boxes and the vine ladder,
 * built from the registered routes (routes.js) - what can be climbed is what is drawn as a climb: a face to climb
 * carries holds, a ledge to hang from a lighter lip, a box to vault the look of a crate or a block of stone. All of it
 * one merged mesh of vertex-coloured boxes (one draw call, a few thousand triangles). The ladders a site already draws
 * (Onu-Koro's mine) are left to it.
 */
import * as THREE from 'three';

/** Colours by look (linear-ish sRGB 0..1): the body, its top, the climbing holds or the ledge's lip. */
const LOOK = {
  stone: { body: [0.56, 0.46, 0.33], top: [0.66, 0.56, 0.41], hold: [0.78, 0.68, 0.5], lip: [0.82, 0.72, 0.52] },
  ice: { body: [0.58, 0.74, 0.86], top: [0.86, 0.93, 0.98], hold: [0.78, 0.9, 0.98], lip: [0.94, 0.98, 1] },
  wood: { body: [0.42, 0.28, 0.16], top: [0.52, 0.36, 0.21], hold: [0.6, 0.44, 0.27], lip: [0.62, 0.46, 0.28] },
  moss: { body: [0.34, 0.38, 0.27], top: [0.27, 0.46, 0.2], hold: [0.5, 0.48, 0.36], lip: [0.36, 0.56, 0.26] },
  vine: { body: [0.2, 0.36, 0.13], top: [0.26, 0.48, 0.17], hold: [0.3, 0.52, 0.2], lip: [0.24, 0.42, 0.15] },
};

/** A small, repeatable jitter in [-1, 1] from a few numbers (the faces' shading varies, the same every run). */
function hash(a, b, c) {
  const s = Math.sin(a * 12.9898 + b * 78.233 + c * 37.719) * 43758.5453;
  return (s - Math.floor(s)) * 2 - 1;
}

/** Collects the triangles of the boxes, then builds one geometry. */
class BoxSink {
  constructor() { this.p = []; this.n = []; this.c = []; }
  /** One quad (a, b, c, d counter-clockwise seen from outside) with normal n and colour col. */
  quad(a, b, c, d, n, col) {
    for (const v of [a, b, c, a, c, d]) { this.p.push(v[0], v[1], v[2]); this.n.push(n[0], n[1], n[2]); this.c.push(col[0], col[1], col[2]); }
  }
  /**
   * A box turned to `yaw` (its front looks along (sin yaw, cos yaw)), centred at (x, z), `hw` m to each side, `hd`
   * m deep each way, from y0 to y1; `col(face)` the colour of 'front', 'back', 'side' or 'top' (no bottom).
   */
  box(x, z, yaw, hw, hd, y0, y1, col) {
    const nx = Math.sin(yaw), nz = Math.cos(yaw), ux = Math.cos(yaw), uz = -Math.sin(yaw);
    const P = (su, sn, y) => [x + ux * hw * su + nx * hd * sn, y, z + uz * hw * su + nz * hd * sn];
    // the front (+n): seen from in front, left is -u (the segment's a) and right +u
    this.quad(P(-1, 1, y0), P(1, 1, y0), P(1, 1, y1), P(-1, 1, y1), [nx, 0, nz], col('front'));
    this.quad(P(1, -1, y0), P(-1, -1, y0), P(-1, -1, y1), P(1, -1, y1), [-nx, 0, -nz], col('back'));
    this.quad(P(1, 1, y0), P(1, -1, y0), P(1, -1, y1), P(1, 1, y1), [ux, 0, uz], col('side'));
    this.quad(P(-1, -1, y0), P(-1, 1, y0), P(-1, 1, y1), P(-1, -1, y1), [-ux, 0, -uz], col('side'));
    this.quad(P(-1, 1, y1), P(1, 1, y1), P(1, -1, y1), P(-1, -1, y1), [0, 1, 0], col('top'));
  }
  /** A box between two points (a beam: a rope, a pole) `t` m thick, its sides turned to `yaw`. */
  beam(a, b, t, yaw, colour) {
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
    const ux = Math.cos(yaw), uz = -Math.sin(yaw), nx = Math.sin(yaw), nz = Math.cos(yaw);
    const h = t / 2;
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
    g.computeBoundingSphere();
    return g;
  }
}

const shade = (c, k) => [c[0] * k, c[1] * k, c[2] * k];

/**
 * Draw the registered routes.
 * @param {import('./routes.js').Routes} routes
 * @param {{sink?:number}} [opts] `sink`: m a block reaches below its measured base (no gap where the ground dips)
 * @returns {THREE.Group} its `dispose()` frees the geometry and the material
 */
export function buildRouteSites(routes, opts = {}) {
  const S = new BoxSink(), sink = opts.sink ?? 0.6;
  const blockOf = (b, holds) => {
    const L = LOOK[b.look] || LOOK.stone;
    const j = (k) => 1 + 0.06 * hash(b.x, b.z, k);
    S.box(b.x, b.z, b.yaw, b.w / 2, b.d / 2, b.base - sink, b.top, (f) => shade(f === 'top' ? L.top : L.body, f === 'front' ? j(1) : f === 'side' ? 0.86 * j(2) : f === 'back' ? 0.8 : j(3)));
    const nx = Math.sin(b.yaw), nz = Math.cos(b.yaw), ux = Math.cos(b.yaw), uz = -Math.sin(b.yaw);
    const fx = b.x + nx * b.d / 2, fz = b.z + nz * b.d / 2;
    // a climbable face: rows of holds standing out of it
    if (holds) {
      for (let y = b.base + 0.55, row = 0; y < b.top - 0.35; y += 0.62, row++) {
        for (let u = -b.w / 2 + 0.45 + (row % 2) * 0.35; u < b.w / 2 - 0.35; u += 0.7) {
          const k = hash(u, y, b.x);
          const hx = fx + ux * (u + 0.12 * k) + nx * 0.05, hz = fz + uz * (u + 0.12 * k) + nz * 0.05;
          const w = 0.16 + 0.05 * hash(y, u, 3);
          S.box(hx, hz, b.yaw, w, 0.06, y - 0.05, y + 0.05 + 0.03 * k, (f) => shade(L.hold, f === 'top' ? 1.1 : 0.95));
        }
      }
    }
    // a ledge: a lighter lip along its front top edge
    if (b.ledge) {
      S.box(fx - nx * 0.06, fz - nz * 0.06, b.yaw, b.w / 2, 0.12, b.top - 0.14, b.top + 0.04, (f) => shade(L.lip, f === 'top' ? 1.08 : 0.92));
    }
  };
  for (const b of routes.blocks) blockOf(b, !!b.climb);
  for (const v of routes.vaults) {
    blockOf(v, false);
    // a crate: its edges framed by planks
    if (v.look === 'wood') {
      const L = LOOK.wood, ux = Math.cos(v.yaw), uz = -Math.sin(v.yaw), nx = Math.sin(v.yaw), nz = Math.cos(v.yaw);
      for (const su of [-1, 1]) for (const sn of [-1, 1]) {
        const x = v.x + ux * (v.w / 2 - 0.06) * su + nx * (v.d / 2 - 0.06) * sn, z = v.z + uz * (v.w / 2 - 0.06) * su + nz * (v.d / 2 - 0.06) * sn;
        S.box(x, z, v.yaw, 0.08, 0.08, v.base - sink, v.top + 0.02, (f) => shade(L.lip, f === 'top' ? 1 : 0.85));
      }
    }
  }
  // the ladders not drawn by their site: two vines from the rim down to the foot, rungs between them, a few leaves
  for (const l of routes.ladders) {
    if (l.drawn) continue;
    const L = LOOK.vine, yaw = l.facing, ux = Math.cos(yaw), uz = -Math.sin(yaw);
    const half = (l.width || 1) / 2;
    for (const s of [-1, 1]) {
      const a = { x: l.foot.x + ux * half * s, y: l.foot.y - 0.2, z: l.foot.z + uz * half * s };
      const b = { x: l.top.x + ux * half * s, y: l.top.y + 0.08, z: l.top.z + uz * half * s };
      S.beam(a, b, 0.07, yaw, shade(L.body, 0.9));
    }
    const rise = l.top.y - l.foot.y;
    for (let y = 0.4; y < rise - 0.1; y += 0.42) {
      const k = y / rise;
      const cx = l.foot.x + (l.top.x - l.foot.x) * k, cz = l.foot.z + (l.top.z - l.foot.z) * k, cy = l.foot.y + y;
      S.beam({ x: cx - ux * half, y: cy, z: cz - uz * half }, { x: cx + ux * half, y: cy + 0.001, z: cz + uz * half }, 0.05, yaw + Math.PI / 2, shade(L.hold, 1));
      if (hash(cx, cy, cz) > 0.2) S.box(cx + ux * half * hash(cy, 1, 2), cz + uz * half * hash(cy, 2, 1), yaw + hash(cy, 3, 3), 0.12, 0.03, cy - 0.12, cy + 0.06, () => shade(L.top, 1.05));
    }
  }
  const group = new THREE.Group();
  group.name = 'traversal-routes';
  if (!S.p.length) return Object.assign(group, { dispose() {} });
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const mesh = new THREE.Mesh(S.geometry(), mat);
  mesh.name = 'traversal-route-blocks';
  mesh.matrixAutoUpdate = false;
  group.add(mesh);
  group.dispose = () => { mesh.geometry.dispose(); mat.dispose(); };
  return group;
}
