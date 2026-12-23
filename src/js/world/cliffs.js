/**
 * The cliffs (design/mata-nui/CLIFFS.md): the kit's modules (tools/cliffs/cliff_kit.py, assets/world/kits/cliffs.glb)
 * where the pipeline stood them (tools/matanui/01b_cliffs.py: island.json `cliffs`).
 *
 * They are painted by the ground's own shader (terrainMaterial.js, `cliff`): the stone of the ground they stand on
 * (`look.rockOf`), read from the side as the terrain's steep ground is, the ground itself - grass, sand, snow - on what
 * lies flat and on the turf over a crest. So a module has no textures of its own, meets the terrain without a seam and
 * is another region's cliff by standing in another region.
 *
 * Drawn as one batch: every module, level and copy on the island in one draw call (WEBGL_multi_draw; without it, one a
 * copy in view). The copies are switched on and off by the `chunk` m square they stand in, within `far` m of the viewer
 * (past it the ground's own cut face is what shows), culled one by one against the view, their level by distance.
 * A body walks on a module's second level as a height grid (propsData.js moundGrid), as it does on the island's rocks:
 * its ledges are stood on, its faces climbed by the ground's own rules. What a height grid cannot say is the room under
 * an overhang: there the rock is solid down to the ground - but for the ways in of the modules that have one (CLIFF_WAYS).
 */
import * as THREE from 'three';
import { moundGrid } from './propsData.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0), _c = new THREE.Color();

/** A copy's level by its distance, keeping its own within `slack` of a line. Pure. */
export function cliffLevel(d, lod, was = -1, slack = 1.1) {
  const at = (k) => lod[k] * (was > k ? 1 / slack : was >= 0 ? slack : 1);
  return d < at(0) ? 0 : d < at(1) ? 1 : 2;
}

/**
 * A module's level as the batch takes it: no index (the ground's shader tells a triangle's corners by their number),
 * positions, normals, and the corner's occlusion, edge and turf. Pure.
 * @param {{position:Float32Array, normal:Float32Array, color:Uint8Array|Uint16Array, index:Uint16Array}} part
 */
export function cliffCorners(part) {
  const n = part.index.length, position = new Float32Array(n * 3), normal = new Float32Array(n * 3), aCliff = new Uint8Array(n * 4);
  const w = part.color.length / (part.position.length / 3), k8 = part.color instanceof Uint16Array ? 1 / 257 : part.color instanceof Float32Array ? 255 : 1;
  for (let i = 0; i < n; i++) {
    const v = part.index[i];
    for (let a = 0; a < 3; a++) { position[i * 3 + a] = part.position[v * 3 + a]; aCliff[i * 4 + a] = Math.round(part.color[v * w + a] * k8); }
  }
  // (a facet's normal is mostly its own: rounded over its neighbours', a tall face under a flat top took the top's, and
  // was painted as ground - a pale triangle on the rock)
  for (let i = 0; i < n; i += 3) {
    const p = position, a = i * 3, ux = p[a + 3] - p[a], uy = p[a + 4] - p[a + 1], uz = p[a + 5] - p[a + 2], vx = p[a + 6] - p[a], vy = p[a + 7] - p[a + 1], vz = p[a + 8] - p[a + 2];
    let fx = uy * vz - uz * vy, fy = uz * vx - ux * vz, fz = ux * vy - uy * vx;
    const l = Math.hypot(fx, fy, fz) || 1; fx /= l; fy /= l; fz /= l;
    for (let c = 0; c < 3; c++) {
      const v = part.index[i + c] * 3, s = part.normal, own = s[v] * fx + s[v + 1] * fy + s[v + 2] * fz > 0.5 ? 0.45 : 0;
      const x = fx + (s[v] - fx) * own, y = fy + (s[v + 1] - fy) * own, z = fz + (s[v + 2] - fz) * own, q = Math.hypot(x, y, z) || 1;
      normal[a + c * 3] = x / q; normal[a + c * 3 + 1] = y / q; normal[a + c * 3 + 2] = z / q;
    }
  }
  return { position, normal, aCliff };
}

/** The pieces by the chunk they stand in: Map 'cx,cz' -> pieces. Pure. */
export function cliffChunks(pieces, chunk) {
  const out = new Map();
  for (const p of pieces) {
    const k = `${Math.floor(p.x / chunk)},${Math.floor(p.z / chunk)}`;
    if (!out.has(k)) out.set(k, []);
    out.get(k).push(p);
  }
  return out;
}

/** The ways into the modules made with one (cliff_kit.py `cave_gate`, `cave_mouth`), in the module's own frame: x across, z out of the hill is minus. */
export const CLIFF_WAYS = {
  cave_gate: { x: [-2.1, 2.1], z: [-6.0, 7.6], floor: 0 },
  cave_mouth: { x: [-2.1, 2.1], z: [-6.0, 7.6], floor: 0 },
};

/** A module's height grid, what a body stands on and climbs: its second level's. (The traversal survey makes the same.) */
export function cliffGrid(kit, m, cfg) {
  const c = kit.get(`cliff_${m}`).lods[1][0], way = CLIFF_WAYS[m];
  const g = moundGrid([{ material: 'rock', position: c.position, index: c.index }], { cell: [cfg.cell, cfg.cell], cells: 1, skip: new Set() });
  // (a height grid holds one height a place, the brow's: in a way under it nothing stands over its floor)
  if (way) for (let k = 0; k < g.nz; k++) for (let i = 0; i < g.nx; i++) {
    const x = g.x0 + i * g.cell, z = g.z0 + k * g.cell, q = k * g.nx + i;
    if (x >= way.x[0] && x <= way.x[1] && z >= way.z[0] && z <= way.z[1] && g.h[q] > way.floor) g.h[q] = way.floor;
  }
  return g;
}

/**
 * @param {object} o
 * @param {{id:string, pieces:{m:string, x:number, y:number, z:number, yaw:number, s:number, g:number}[]}[]} o.sites island.json
 *   `cliffs` (`g`: the material of the ground a piece stands in)
 * @param {Map} o.kit the kit's models (parseKit)
 * @param {THREE.Material} o.material the ground's material, made with `cliff: true`
 * @param {import('./ground.js').Ground} o.ground
 * @param {{lod:number[], far:number, chunk:number, cell:number, shadows:boolean}} o.cfg CONFIG.matanui.cliffs
 */
export function createCliffs(o) {
  const { kit, cfg, ground } = o;
  const group = new THREE.Group();
  group.name = 'cliffs';
  const stats = { pieces: 0, batches: 0, triangles: 0, geometryBytes: 0, moundMs: 0 };
  const grids = new Map(), chunks = [], mounds = [], tris = new Map();
  const corners = new Map();
  const geometry = (m, k) => {
    const key = `${m}:${k}`;
    if (!corners.has(key)) {
      const c = cliffCorners(kit.get(`cliff_${m}`).lods[k][0]), g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(c.position, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(c.normal, 3));
      g.setAttribute('aCliff', new THREE.BufferAttribute(c.aCliff, 4, true));
      corners.set(key, g);
      tris.set(key, c.position.length / 9);
    }
    return corners.get(key);
  };
  const pieces = o.sites.flatMap((s) => s.pieces).filter((p) => kit.has(`cliff_${p.m}`));
  // one batch for the island: each module's levels once, whatever the number of its copies
  const used = [...new Set(pieces.map((p) => p.m))];
  let count = 0;
  for (const m of used) for (let k = 0; k < 3; k++) count += geometry(m, k).attributes.position.count;
  const batch = new THREE.BatchedMesh(Math.max(1, pieces.length), Math.max(3, count), 0, o.material);
  batch.name = 'cliffs:batch';
  batch.sortObjects = false;
  batch.castShadow = !!cfg.shadows;
  batch.receiveShadow = true;
  batch.frustumCulled = false;                                        // (it is the whole island's: its copies are culled one by one)
  const ids = new Map();
  for (const m of used) for (let k = 0; k < 3; k++) ids.set(`${m}:${k}`, batch.addGeometry(geometry(m, k)));
  for (const list of cliffChunks(pieces, cfg.chunk).values()) {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    const copies = list.map((p) => {
      const id = batch.addInstance(ids.get(`${p.m}:2`));
      _m.compose(_p.set(p.x, p.y, p.z), _q.setFromAxisAngle(_up, p.yaw), _s.setScalar(p.s || 1));
      batch.setMatrixAt(id, _m);
      batch.setColorAt(id, _c.setRGB((p.g || 0) + (p.b ? 0.25 : 0), p.g2 ?? p.g ?? 0, p.t || 0));   // (not a colour: its ground's material, the next region's near it and its share, and whether it is bare rock (`b`), read by the shader)
      batch.setVisibleAt(id, false);
      x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z);
      return { id, m: p.m, x: p.x, y: p.y, z: p.z, r: 7 * (p.s || 1), s: p.s || 1, level: 2, shown: false };
    });
    chunks.push({ copies, box: [x0, x1, z0, z1], shown: false });
  }
  if (pieces.length) group.add(batch);
  stats.batches = 1;
  stats.geometryBytes = count * (12 + 12 + 4);
  const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
  for (const p of pieces) {
    if (!grids.has(p.m)) grids.set(p.m, cliffGrid(kit, p.m, cfg));
    const g = grids.get(p.m);
    if (g) mounds.push(ground.addMound({ x: p.x, z: p.z, y: p.y, yaw: p.yaw, s: p.s || 1, g, id: `cliff:${p.m}` }));
  }
  stats.pieces = pieces.length;
  stats.moundMs = (typeof performance !== 'undefined' ? performance.now() : 0) - t0;
  let last = null, seen = -1;
  /** The copies behind the ground are not drawn (occlusion.js; called with the camera a frame is drawn from). */
  function view(occlusion) {
    if (!group.visible || occlusion.version === seen) return;
    seen = occlusion.version;
    for (const c of chunks) if (c.shown) for (const q of c.copies) {
      const show = !occlusion.hidden(q.x, q.z, q.r, q.y + q.r * 2);
      if (show !== q.shown) { q.shown = show; batch.setVisibleAt(q.id, show); }
    }
  }
  function update(at, hidden = false) {
    group.visible = !hidden;
    if (hidden || (last && Math.hypot(at.x - last.x, at.z - last.z) < 2)) return;
    last = { x: at.x, z: at.z };
    stats.triangles = 0;
    for (const c of chunks) {
      const [x0, x1, z0, z1] = c.box, away = Math.hypot(Math.max(x0 - at.x, 0, at.x - x1), Math.max(z0 - at.z, 0, at.z - z1)), show = away < cfg.far;
      if (show !== c.shown) { c.shown = show; for (const q of c.copies) { q.shown = show; batch.setVisibleAt(q.id, show); } seen = -1; }
      if (!show) continue;
      for (const q of c.copies) {
        // (a copy drawn large keeps its nearer levels further out: its facets are as large on the screen as a small one's near by)
        const k = cliffLevel(Math.max(0, Math.hypot(at.x - q.x, at.z - q.z) - q.r) / Math.max(1, q.s * 0.7), cfg.lod, q.level, 1.1);
        if (k !== q.level) { q.level = k; batch.setGeometryIdAt(q.id, ids.get(`${q.m}:${k}`)); }
        stats.triangles += tris.get(`${q.m}:${q.level}`);
      }
    }
  }
  function dispose() {
    for (const m of mounds) ground.removeMound(m);
    batch.dispose();
    for (const g of corners.values()) g.dispose();
  }
  return { group, stats, update, view, dispose };
}
