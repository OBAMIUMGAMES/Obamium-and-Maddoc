/**
 * DEVELOPER COLLISION VIEW (optional; off by default): the island's ground rules (ground.js) round the player,
 * drawn over the world as lines, so that what stops a body can be set against what is drawn (post-alpha fixes:
 * invisible walls: design/mata-nui/MATA_NUI_POST_ALPHA_FIXES.md).
 *
 *   red     solid things that stop a body's feet at the player's height: their outlines from the ground under them
 *           to a body's height (AUDIT.band, 1.8 m), corners joined
 *   cyan    rocks, logs and stumps - ground a body stands on, walks up and is stopped by at its walls (ground.js
 *           addMound): their tops as the ground rules have them, a grid of lines `moundStep` m apart over each, where
 *           it is the ground (set against the rock drawn: the corrective pass, its collision matching the visible form)
 *   green   walkable surfaces over the ground (decks: platforms, bridges, walkways, ramps, stairs, cave floors), at
 *           their tops
 *   yellow  a railed deck's edge: no stepping off it where that would be a drop (drawn a rail's height over it)
 *   blue    deep water's edge: a body may not wade in deeper (no swimming yet: an invisible barrier, kept on purpose)
 *   orange  lava's edge
 *   (a fluid's edge is drawn at its surface; where a floor stands well over it - a bridge, a walkway - at the floor's
 *   top, where a body on it is stopped)
 *
 * Turned on and off from the pause menu (COLLISION) or with F4; not remembered. While it is off it costs nothing:
 * nothing is worked out and nothing is drawn. The lines are worked out round the player (`reach` m) and again when
 * he has gone `rebuild` m from where they were worked out, or a level up or down; they are drawn through
 * everything (no depth test): a solid inside a hut, a deck under the ground, are seen.
 */
import * as THREE from 'three';
import { deckTop } from './ground.js';
import { FLUID } from './worldData.js';

/** What is drawn, and how (the legend's order). */
export const COLLISION_KINDS = [
  { id: 'solid', label: 'solid things (at your height)', color: 0xff3b30 },
  { id: 'mound', label: 'rocks, logs, stumps (ground: their tops)', color: 0x3fe0ff },
  { id: 'deck', label: 'walkable surfaces (decks)', color: 0x34e07a },
  { id: 'rail', label: 'railed edges (no stepping off)', color: 0xffd60a },
  { id: 'water', label: 'deep water (no swimming yet)', color: 0x3aa0ff },
  { id: 'lava', label: 'lava', color: 0xff8a00 },
];

export const VIEW_DEFAULTS = {
  reach: 30,          // m round the player
  rebuild: 4,         // m he may go before the lines are worked out again
  level: 1.0,         // m up or down that works them out again (a stair, a platform)
  band: 1.8,          // m: a solid is drawn from the ground under it to this over it (a body's height)
  rail: 0.9,          // m over a railed deck
  cell: 1.0,          // m between the samples the water's and lava's edges are found on
  levels: 8,          // m: decks further above or below the player's feet than this are left out
  lift: 0.5,          // m: a floor this far over a fluid has the fluid's edge drawn at its top, not at the surface
  piece: 2,           // m: the longest line drawn; longer ones are cut (one end behind the camera, a whole line was lost)
  moundStep: 0.5,     // m between the lines over a rock's top (along its own two axes)
};

/** The obstacles or decks of `store` (Ground.obstacleCells or deckCells) whose buckets touch the square about (x, z). */
function near(ground, store, x, z, reach) {
  const F = ground.field, b = ground.c.bucket, out = new Set();
  const i0 = Math.max(0, Math.floor((x - reach - F.x0) / b)), i1 = Math.min(ground.cols - 1, Math.floor((x + reach - F.x0) / b));
  const k0 = Math.max(0, Math.floor((z - reach - F.z0) / b)), k1 = Math.min(ground.rows - 1, Math.floor((z + reach - F.z0) / b));
  for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) { const c = store[k * ground.cols + i]; if (c) for (const o of c) out.add(o); }
  return out;
}

/** A solid's outline on the ground plane, counter-clockwise or as stored: [[x, z], ...]. */
export function obstacleOutline(o, segments = 24) {
  if (o.shape === 'circle') return Array.from({ length: segments }, (_, i) => { const a = (i / segments) * Math.PI * 2; return [o.x + Math.cos(a) * o.r, o.z + Math.sin(a) * o.r]; });
  if (o.shape === 'poly') return Array.from(o.px, (x, i) => [x, o.pz[i]]);
  // (a box as the ground rules turn it: ground.js pushOut)
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => { const lx = a * o.hx, lz = b * o.hz; return [o.x + lx * o.cos - lz * o.sin, o.z + lx * o.sin + lz * o.cos]; });
}

/**
 * A deck's outline, just inside its edge (where its top is defined): { pts: [[x, z], ...], closed, sides } — `sides`:
 * which of its edges are its own (a path's stretch ends where the next begins: only its long sides are edges).
 */
export function deckOutline(d, segments = 32) {
  const inset = 0.02;
  if (d.shape === 'disc') {
    const r = Math.max(0, d.r - inset);
    return { pts: Array.from({ length: segments }, (_, i) => { const a = (i / segments) * Math.PI * 2; return [d.x + Math.cos(a) * r, d.z + Math.sin(a) * r]; }), closed: true, sides: null };
  }
  if (d.shape === 'poly') return { pts: d.outline.map((q) => [q[0], q[1]]), closed: true, sides: null };
  if (d.shape === 'box') {
    // (the ground rules turn a box deck as they turn a box solid: deckTop)
    const hx = d.hx - inset, hz = d.hz - inset;
    return { pts: [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => { const lx = a * hx, lz = b * hz; return [d.x + lx * d.cos - lz * d.sin, d.z + lx * d.sin + lz * d.cos]; }), closed: true, sides: null };
  }
  // a stretch of a path: its two long sides
  const dx = d.bx - d.ax, dz = d.bz - d.az, L = Math.hypot(dx, dz) || 1, nx = -dz / L, nz = dx / L, h = d.half - inset;
  const ux = (dx / L) * inset, uz = (dz / L) * inset;
  return { pts: [[d.ax + nx * h + ux, d.az + nz * h + uz], [d.bx + nx * h - ux, d.bz + nz * h - uz], [d.bx - nx * h - ux, d.bz - nz * h - uz], [d.ax - nx * h + ux, d.az - nz * h + uz]],
    closed: true, sides: [true, false, true, false] };
}

/**
 * The lines of the ground rules round (x, z) for a body whose feet are at `y`, by kind: { solid, mound, deck, rail,
 * water, lava }, each a flat array of segments (x0, y0, z0, x1, y1, z1, ...). Pure: no three.js (tested).
 * @param {import('./ground.js').Ground} ground
 * @param {Partial<typeof VIEW_DEFAULTS>} [opts]
 */
export function collisionLines(ground, x, z, y, opts = {}) {
  const o = { ...VIEW_DEFAULTS, ...opts }, R = o.reach;
  const out = { solid: [], mound: [], deck: [], rail: [], water: [], lava: [] };
  // a line, in pieces of at most `piece` m: drawn whole, a long one with an end behind the camera was not drawn at
  // all (the edges of the bridge into Ta-Koro, 75 m long, in the software renderer the checks use); its pieces in
  // front of the camera are
  const seg = (a, x0, y0, z0, x1, y1, z1) => {
    const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0, z1 - z0) / o.piece);
    let px = x0, py = y0, pz = z0;
    for (let k = 1; k < n; k++) {
      const t = k / n, qx = x0 + (x1 - x0) * t, qy = y0 + (y1 - y0) * t, qz = z0 + (z1 - z0) * t;
      a.push(px, py, pz, qx, qy, qz);
      px = qx; py = qy; pz = qz;
    }
    a.push(px, py, pz, x1, y1, z1);
  };
  // solid things that stop feet at y: from the ground under each corner to a body's height over it
  for (const s of near(ground, ground.obstacleCells, x, z, R)) {
    if (y >= s.f1 || y < s.f0) continue;
    const pts = obstacleOutline(s), n = pts.length, every = s.shape === 'circle' ? 3 : 1;
    if (!pts.some(([px, pz]) => Math.abs(px - x) <= R && Math.abs(pz - z) <= R)) continue;
    const lo = pts.map(([px, pz]) => ground.height(px, pz, y) + 0.05);
    const hi = lo.map((h) => Math.min(h + o.band, Math.max(h + 0.1, s.top)));
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, [ax, az] = pts[i], [bx, bz] = pts[j];
      seg(out.solid, ax, lo[i], az, bx, lo[j], bz);
      seg(out.solid, ax, hi[i], az, bx, hi[j], bz);
      if (i % every === 0) seg(out.solid, ax, lo[i], az, ax, hi[i], az);
    }
  }
  // rocks, logs and stumps (mounds): each one's top, along its own two axes every `moundStep` m - the ground a body
  // meets there (Ground.moundTop: where it is the highest mound, over the height field), a hair over it; a line only
  // between two points both on it (its outline: where the drawn rock ends)
  if (ground.mounds && ground.mounds.length) {
    const F = ground.field;
    for (const k of near(ground, ground.moundCells, x, z, R)) {
      const G = k.g, w = (G.nx - 1) * G.cell, d = (G.nz - 1) * G.cell;
      const ni = Math.max(1, Math.round((w * k.s) / o.moundStep)), nk = Math.max(1, Math.round((d * k.s) / o.moundStep));
      const top = new Float64Array((ni + 1) * (nk + 1)), px = new Float64Array(top.length), pz = new Float64Array(top.length);
      for (let b = 0; b <= nk; b++) for (let a = 0; a <= ni; a++) {
        // (its own frame to the world's: ground.js moundTop, turned back)
        const lx = G.x0 + (w * a) / ni, lz = G.z0 + (d * b) / nk, p = b * (ni + 1) + a;
        const wx = k.x + k.s * (k.c * lx + k.sn * lz), wz = k.z + k.s * (-k.sn * lx + k.c * lz);
        const t = ground.moundTop(wx, wz);
        top[p] = ground.lastMound === k && t > F.height(wx, wz) + 0.02 ? t + 0.03 : NaN;
        px[p] = wx; pz[p] = wz;
      }
      const line = (p, q) => { if (top[p] === top[p] && top[q] === top[q]) out.mound.push(px[p], top[p], pz[p], px[q], top[q], pz[q]); };
      for (let b = 0; b <= nk; b++) for (let a = 0; a <= ni; a++) {
        const p = b * (ni + 1) + a;
        if (a < ni) line(p, p + 1);
        if (b < nk) line(p, p + ni + 1);
      }
    }
  }
  // decks within reach of the feet's height: at their tops; a railed one's edges again at a rail's height
  for (const d of near(ground, ground.deckCells, x, z, R)) {
    const { pts, sides } = deckOutline(d), n = pts.length;
    const tops = pts.map(([px, pz]) => deckTop(d, px, pz));
    if (!tops.some((t) => t === t && Math.abs(t - y) <= o.levels)) continue;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, a = tops[i], b = tops[j];
      if (a !== a || b !== b) continue;                               // (outside it: a point of an odd outline)
      const [ax, az] = pts[i], [bx, bz] = pts[j];
      seg(out.deck, ax, a + 0.05, az, bx, b + 0.05, bz);
      if (d.rail && (!sides || sides[i])) seg(out.rail, ax, a + o.rail, az, bx, b + o.rail, bz);
    }
  }
  // the edges of deep water and of lava: between samples a body may stand in and samples it may not
  const c = o.cell, m = Math.ceil(R / c), size = 2 * m + 1, wade = ground.c.wade, lavaDepth = ground.c.lavaDepth;
  const kind = new Int8Array(size * size), level = new Float32Array(size * size), f = { kind: 0, level: 0, depth: 0 };
  const x0 = Math.round(x / c) * c - m * c, z0 = Math.round(z / c) * c - m * c;
  for (let k = 0; k < size; k++) for (let i = 0; i < size; i++) {
    const px = x0 + i * c, pz = z0 + k * c, p = k * size + i;
    if (!ground.field.inside(px, pz)) { kind[p] = -1; continue; }
    ground.fluidAt(px, pz, y, f);
    level[p] = f.kind ? f.level : ground.height(px, pz, y);
    kind[p] = f.kind === FLUID.LAVA && f.depth > lavaDepth ? 2 : (f.kind === FLUID.WATER || f.kind === FLUID.SEA) && f.depth > wade ? 1 : 0;
  }
  const edge = (p, q, ax, az, bx, bz) => {
    const kp = kind[p], kq = kind[q];
    if (kp === kq || kp < 0 || kq < 0 || (kp && kq)) return;
    // at the fluid's surface, or where a floor stands well over it (a bridge) at its top: drawn through everything,
    // the lava's edge 9 m under the bridge into Ta-Koro read as two barriers down the middle of the bridge
    const wet = kp ? p : q, dry = kp ? q : p, h = (level[dry] > level[wet] + o.lift ? level[dry] : level[wet]) + 0.08;
    seg(kind[wet] === 2 ? out.lava : out.water, ax, h, az, bx, h, bz);
  };
  for (let k = 0; k < size; k++) for (let i = 0; i < size; i++) {
    const p = k * size + i, px = x0 + i * c, pz = z0 + k * c;
    if (i + 1 < size) edge(p, p + 1, px + c / 2, pz - c / 2, px + c / 2, pz + c / 2);
    if (k + 1 < size) edge(p, p + size, px - c / 2, pz + c / 2, px + c / 2, pz + c / 2);
  }
  return out;
}

/**
 * The view itself: one set of lines in the scene, and a legend on the screen.
 * @param {{scene:THREE.Object3D, doc?:Document, cfg?:Partial<typeof VIEW_DEFAULTS>}} o
 */
export function createCollisionView({ scene, doc = document, cfg = {} }) {
  const o = { ...VIEW_DEFAULTS, ...cfg };
  let on = false, lines = null, legend = null, at = null, count = 0;
  const material = new THREE.LineBasicMaterial({ vertexColors: true, depthTest: false, depthWrite: false, transparent: true, opacity: 0.9 });
  const clear = () => {
    if (lines) { scene.remove(lines); lines.geometry.dispose(); lines = null; }
    at = null; count = 0;
  };
  const showLegend = () => {
    if (legend) return;
    legend = doc.createElement('div');
    legend.id = 'collision-legend';
    const head = doc.createElement('b');
    head.textContent = 'COLLISION VIEW (F4)';
    legend.appendChild(head);
    for (const k of COLLISION_KINDS) {
      const row = doc.createElement('div'), sw = doc.createElement('i');
      sw.style.background = `#${k.color.toString(16).padStart(6, '0')}`;
      row.appendChild(sw);
      row.appendChild(doc.createTextNode(k.label));
      legend.appendChild(row);
    }
    doc.body.appendChild(legend);
  };
  const api = {
    get on() { return on; },
    /** How many segments it draws now (tests). */
    get segments() { return count; },
    /** Turn it on or off. Returns whether it is on. */
    set(v) {
      on = !!v;
      if (on) showLegend();
      else { clear(); if (legend) { legend.remove(); legend = null; } }
      return on;
    },
    toggle() { return api.set(!on); },
    /**
     * Once a frame before drawing: the lines round `pos` (the player's feet) on `ground`, worked out again when he
     * has gone far enough. No ground (not on the island): nothing is drawn.
     */
    update(ground, pos) {
      if (!on) return;
      if (!ground || !pos) { clear(); return; }
      if (at && Math.hypot(pos.x - at.x, pos.z - at.z) < o.rebuild && Math.abs(pos.y - at.y) < o.level && at.ground === ground) return;
      clear();
      at = { x: pos.x, y: pos.y, z: pos.z, ground };
      const got = collisionLines(ground, pos.x, pos.z, pos.y, o);
      const n = COLLISION_KINDS.reduce((t, k) => t + got[k.id].length, 0);
      if (!n) return;
      const position = new Float32Array(n), color = new Float32Array(n), tint = new THREE.Color();
      let w = 0;
      for (const k of COLLISION_KINDS) {
        const a = got[k.id];
        position.set(a, w);
        tint.setHex(k.color);
        for (let i = 0; i < a.length; i += 3) { color[w + i] = tint.r; color[w + i + 1] = tint.g; color[w + i + 2] = tint.b; }
        w += a.length;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(position, 3));
      g.setAttribute('color', new THREE.BufferAttribute(color, 3));
      lines = new THREE.LineSegments(g, material);
      lines.renderOrder = 9999;
      lines.frustumCulled = false;
      scene.add(lines);
      count = n / 6;
    },
    dispose() { api.set(false); material.dispose(); },
  };
  return api;
}
