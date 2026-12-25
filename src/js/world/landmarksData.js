/**
 * The landmarks' data (production/landmarks/README.md): the stone Toa head on its massif with the viaduct to Kini-Nui,
 * and the Great Telescope on its sea stack, its natural arch and the cliff stair. Pure (no three.js): the runtime
 * (landmarks.js), the footprint tool (tools/landmarks/footprints.mjs: the island's pipeline fits its ground to them)
 * and the tests read the same answers.
 *
 * A landmark's file (assets/world/landmarks/<id>.glb, made by tools/landmarks/game_export.mjs) holds one mesh per
 * material and level of detail, named `<material>__lod<k>`, in the site's own frame (glTF: y up). It stands at
 * `at` (game x, y, z) turned `yaw` about the vertical, as three's rotation.y turns it.
 */
import { moundGrid } from './propsData.js';

const COMP = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const WIDTH = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };

/**
 * A landmark file's meshes by material: lods[k] = {position, normal, uv|null, index} (copies, aligned).
 * @param {Uint8Array} bytes
 * @returns {Map<string, {lods:{position:Float32Array, normal:Float32Array, uv:Float32Array|null, index:Uint16Array|Uint32Array}[]}>}
 */
export function parseLandmark(bytes) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (dv.getUint32(0, true) !== 0x46546c67) throw new Error('landmark: not a glb');
  const jsonLen = dv.getUint32(12, true);
  const doc = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + jsonLen)));
  const bin = 20 + jsonLen + 8;
  const read = (a) => {
    const acc = doc.accessors[a], view = doc.bufferViews[acc.bufferView], T = COMPONENTS(acc.componentType);
    const start = bin + (view.byteOffset || 0) + (acc.byteOffset || 0), length = acc.count * WIDTH[acc.type];
    return new T(bytes.slice(start, start + length * T.BYTES_PER_ELEMENT).buffer);
  };
  return landmarkParts(doc.nodes.filter((n) => n.mesh !== undefined).map((node) => {
    const p = doc.meshes[node.mesh].primitives[0], a = p.attributes;
    return { name: node.name || '', position: read(a.POSITION), normal: read(a.NORMAL), uv: a.TEXCOORD_0 !== undefined ? read(a.TEXCOORD_0) : null,
      index: read(p.indices), ...(a.COLOR_0 !== undefined ? { color: read(a.COLOR_0) } : {}) };
  }));
}
/**
 * The same of a landmark's meshes as the game's own packing gives them (data/dracomesh.js): by material and level.
 * @param {{name:string, position:Float32Array, normal:Float32Array, uv?:Float32Array, color?:Uint8Array, index:TypedArray}[]} meshes
 */
export function landmarkParts(meshes) {
  const out = new Map();
  for (const { name, position, normal, uv = null, index, color } of meshes) {
    const m = /^(.+)__lod(\d)$/.exec(name);
    if (!m) continue;
    const entry = out.get(m[1]) || { lods: [] };
    entry.lods[Number(m[2])] = { position, normal, uv, index, ...(color ? { color } : {}) };
    out.set(m[1], entry);
  }
  return out;
}
function COMPONENTS(t) {
  const T = COMP[t];
  if (!T) throw new Error(`landmark: component type ${t}`);
  return T;
}

const SOLID = /_solid$/;
/** What of a landmark is drawn: all but the shape it only stands a body against (landmarkMound). */
export const drawnParts = (parts) => new Map([...parts].filter(([m]) => !SOLID.test(m)));

/**
 * The ground a landmark makes (ground.js addMound): the top of what is drawn at its finest level, as a height grid in
 * its own frame. Everything it is made of is ground - its rock, its terrace, its stairs, its bridge - so a body walks
 * up its steps, along its deck and over its rock where what is drawn is, is stopped by its walls, and may jump off.
 * One that leans out over a way (Ko-Koro's glaciers) brings a shape of its own to stand against instead: a material named
 * `<..>_solid`, never drawn (drawnParts); when there is one, it alone is the ground.
 * @param {Map} parts parseLandmark's
 * @param {number} [cell] m between the grid's points
 * @param {object[]} [clear] the landmark's ways with headroom (clearClip)
 * @param {number} [seam] it is one field of a greater piece cut along every so many metres of its frame (joinSeams)
 */
export function landmarkMound(parts, cell = 0.4, clear = [], seam = 0) {
  const solid = [...parts.keys()].some((m) => SOLID.test(m));
  const lod0 = [...parts.entries()].filter(([m, e]) => e.lods[0] && !/_(fall|beam)$/.test(m) && (!solid || SOLID.test(m)))   // (falling water and a shaft of light are no ground)
    .map(([material, e]) => ({ material, position: e.lods[0].position, index: e.lods[0].index }));
  let g = moundGrid(lod0, { cell: [cell, cell], cells: 1, skip: new Set(), clip: clear.length ? clearClip(clear) : null });
  if (g && seam) g = joinSeams(g, seam);
  if (g) for (const c of clear) { if (c.head != null) floorWay(g, c); if (c.plane) planeWay(g, c); else if (c.ramp) rampWay(g, c); }
  return g;
}

/**
 * The ground of one field of a greater piece (Po-Koro's floor, its cliffs, the quarry's steps), whose triangles go to one
 * field or the other along each line of a `seam` m grid: a point between the last point of its height grid and the first of
 * the next field's is on neither, and a body fell through the floor there. Within `near` m of such a line the grid is
 * carried one point further out than what is drawn, at the lowest height beside it (a floor's, not a wall's), so that two
 * fields' grounds overlap. Everywhere else it ends where it is drawn. Returns a new grid. Pure.
 */
export function joinSeams(g, seam, near = 4) {
  const nx = g.nx + 2, nz = g.nz + 2, x0 = g.x0 - g.cell, z0 = g.z0 - g.cell, h = new Float32Array(nx * nz).fill(NaN);
  for (let k = 0; k < g.nz; k++) h.set(g.h.subarray(k * g.nx, (k + 1) * g.nx), (k + 1) * nx + 1);
  const off = (v) => Math.abs(v - Math.round(v / seam) * seam), out = h.slice();
  for (let k = 0; k < nz; k++) {
    const rowNear = off(z0 + k * g.cell) <= near;
    for (let i = 0; i < nx; i++) {
      const p = k * nx + i;
      if (h[p] === h[p] || !(rowNear || off(x0 + i * g.cell) <= near)) continue;
      let low = Infinity;
      for (let b = Math.max(0, k - 1); b <= Math.min(nz - 1, k + 1); b++) for (let a = Math.max(0, i - 1); a <= Math.min(nx - 1, i + 1); a++) if (h[b * nx + a] < low) low = h[b * nx + a];
      if (low < Infinity) out[p] = low;
    }
  }
  return { ...g, x0, z0, nx, nz, h: out, reach: g.reach + g.cell * 1.5 };
}

/**
 * A way under a roof whose floor another piece draws (the hall under the Sanctum's roof): with its roof taken off (clearClip)
 * nothing of this piece is left there, and the grid closed the gap from the walls round it (propsData fillHoles) as if it were
 * a hole in the ground. What stands over the way's headroom inside it is such a filling: it takes the way's floor. In place.
 */
export function floorWay(g, c) {
  for (let k = 0; k < g.nz; k++) {
    const by = -(g.z0 + k * g.cell);
    if (by < c.y[0] || by > c.y[1]) continue;
    for (let i = 0; i < g.nx; i++) {
      const bx = g.x0 + i * g.cell;
      if (bx < c.x[0] || bx > c.x[1]) continue;
      const p = c.floor[0] + ((bx - c.x[0]) / (c.x[1] - c.x[0])) * (c.floor[1] - c.floor[0]);
      if (g.h[k * g.nx + i] > p + c.head) g.h[k * g.nx + i] = p;
    }
  }
}

/**
 * A straight flight's ground as the plane it climbs (a way's `plane`: [h at its start, h at its end], m in the site's
 * frame, along its x, or its y with `along: 'y'`): each point of the grid inside it whose drawn top is within `tol`
 * (0.6 m) of the plane takes the plane's height; what stands further off it (a wall, a portal beside the flight)
 * keeps its own. A body's ring then never meets two risers as a wall (ground.js pushOut: more than a step within its
 * radius), whatever the treads against the grid's cell. A flight that runs neither along x nor y says where it runs instead:
 * `foot` [x, y] the middle of its first riser, `d` [x, y] the way it climbs, `w` m across, `run` m long. Changes `g.h` in place.
 */
export function planeWay(g, c) {
  if (c.foot) {
    const tol = c.tol ?? 0.6, [fx, fy] = c.foot, l = Math.hypot(...c.d), dx = c.d[0] / l, dy = c.d[1] / l;
    for (let k = 0; k < g.nz; k++) {
      for (let i = 0; i < g.nx; i++) {
        const x = g.x0 + i * g.cell - fx, y = -(g.z0 + k * g.cell) - fy, t = (x * dx + y * dy) / c.run;
        if (t < 0 || t > 1 || Math.abs(x * dy - y * dx) > c.w / 2) continue;
        const v = g.h[k * g.nx + i], p = c.plane[0] + t * (c.plane[1] - c.plane[0]);
        if (v === v && Math.abs(v - p) <= tol) g.h[k * g.nx + i] = p;
      }
    }
    return;
  }
  const alongY = c.along === 'y', tol = c.tol ?? 0.6, [a0, a1] = alongY ? c.y : c.x;
  for (let k = 0; k < g.nz; k++) {
    const by = -(g.z0 + k * g.cell);
    if (by < c.y[0] || by > c.y[1]) continue;
    for (let i = 0; i < g.nx; i++) {
      const bx = g.x0 + i * g.cell;
      if (bx < c.x[0] || bx > c.x[1]) continue;
      const v = g.h[k * g.nx + i], t = ((alongY ? by : bx) - a0) / (a1 - a0);
      const p = c.plane[0] + t * (c.plane[1] - c.plane[0]);
      if (v === v && Math.abs(v - p) <= tol) g.h[k * g.nx + i] = p;
    }
  }
}

/**
 * A stair's ground as a ramp (a way's `ramp`, m): along the way (its x, or its y with `along: 'y'`) each point of the
 * grid inside it takes the mean of the points within ramp/2 of it, so a flight of narrow treads reads as the slope it
 * climbs, not as a wall of risers (ground.js measures a mound's slope over a few tenths of a metre and stops a body at
 * 45 degrees; a tread narrower than the grid's cell can put two risers in one step of it). The steps are still drawn;
 * the feet stand within about half a riser of them. Changes `g.h` in place.
 */
export function rampWay(g, c) {
  const r = Math.max(1, Math.round(c.ramp / 2 / g.cell)), alongY = c.along === 'y';
  const inside = (i, k) => {
    const bx = g.x0 + i * g.cell, by = -(g.z0 + k * g.cell);
    return bx >= c.x[0] && bx <= c.x[1] && by >= c.y[0] && by <= c.y[1];
  };
  const out = new Float32Array(g.h);
  for (let k = 0; k < g.nz; k++) {
    for (let i = 0; i < g.nx; i++) {
      const v0 = g.h[k * g.nx + i];
      if (!inside(i, k) || v0 !== v0) continue;
      let sum = 0, n = 0;
      for (let d = -r; d <= r; d++) {
        const ii = alongY ? i : i + d, kk = alongY ? k + d : k;
        if (ii < 0 || ii >= g.nx || kk < 0 || kk >= g.nz || !inside(ii, kk)) continue;
        const v = g.h[kk * g.nx + ii];
        if (v === v) { sum += v; n++; }
      }
      out[k * g.nx + i] = sum / n;
    }
  }
  g.h.set(out);
}

/**
 * A landmark's ways with headroom (landmarks.json `clear`, in its Blender frame: bx across `x`, by within `y`, its
 * floor rising from floor[0] at x[0] to floor[1] at x[1], `head` m kept clear over it): a surface over such a way
 * higher than `head` over its floor is a roof (rock hanging over the cliff stair), not ground - the ground there is the
 * way under it. A height grid holds one surface a point, so without this the roof's top would stand in the way as a
 * wall no one sees.
 * @returns {(x:number, z:number, y:number) => boolean} true where (x, y, z) of the site's frame (glTF) is such a roof
 */
export function clearClip(clear) {
  return (x, z, y) => {
    const bx = x, by = -z;
    for (const c of clear) {
      if (c.head == null) continue;
      if (bx < c.x[0] || bx > c.x[1] || by < c.y[0] || by > c.y[1]) continue;
      const floor = c.floor[0] + ((bx - c.x[0]) / (c.x[1] - c.x[0])) * (c.floor[1] - c.floor[0]);
      if (y > floor + c.head) return true;
    }
    return false;
  };
}

/** The site's frame -> the game's: [x, z] of a point (lx, lz) of a landmark standing at `at` turned `yaw`. */
export function toGame(L, lx, lz) {
  const c = Math.cos(L.yaw), s = Math.sin(L.yaw);
  return [L.at[0] + lx * c + lz * s, L.at[2] - lx * s + lz * c];
}
/**
 * An arrival kept off a landmark that stands on its place's own anchor (a Suva in the middle of its village): when the
 * spot `s` {x, y, z} a body would arrive at lies within the landmark's `keepClear` m of its centre, the nearest ground
 * `keepClear` m out in front of it (its local +z, then turning either way round it), facing it. Otherwise `s`, facing
 * `facing`.
 * @param {{at:number[], yaw:number, keepClear?:number}} L the landmark
 * @param {{x:number, y:number, z:number}} s where a body would arrive
 * @param {(x:number, z:number) => ({x:number, y:number, z:number}|null)} standNear the nearest ground a body stands on
 * @returns {{x:number, y:number, z:number, facing:number}|null} null when `s` is clear of it
 */
export function clearArrival(L, s, standNear) {
  const k = L.keepClear;
  if (!k || !s || Math.hypot(s.x - L.at[0], s.z - L.at[2]) >= k) return null;
  const [fx, fz] = toGame(L, 0, 1), dx = fx - L.at[0], dz = fz - L.at[2];
  for (const turn of [0, 0.6, -0.6, 1.2, -1.2, 1.8, -1.8, Math.PI]) {
    const c = Math.cos(turn), sn = Math.sin(turn), ux = dx * c - dz * sn, uz = dx * sn + dz * c;
    const q = standNear(L.at[0] + ux * (k + 0.5), L.at[2] + uz * (k + 0.5));
    if (q && Math.hypot(q.x - L.at[0], q.z - L.at[2]) >= k) return { x: q.x, y: q.y, z: q.z, facing: Math.atan2(L.at[0] - q.x, L.at[2] - q.z) };
  }
  return null;
}
/** The game's frame -> the site's: [lx, lz] of the game point (x, z). */
export function toLocal(L, x, z) {
  const c = Math.cos(L.yaw), s = Math.sin(L.yaw), dx = x - L.at[0], dz = z - L.at[2];
  return [dx * c - dz * s, dx * s + dz * c];
}

/**
 * The level of detail to draw from `d` m off a landmark: 0 nearer than lod[0], 1 nearer than lod[1], else 2; with
 * `slack` (a factor over 1) a level already drawn is kept a little past its line, so that it does not flicker there.
 */
export function landmarkLevel(d, lod, current = -1, slack = 1.08) {
  const k = (held) => (current < 0 ? 1 : held ? slack : 1 / slack);
  if (d < lod[0] * k(current === 0)) return 0;
  return d < lod[1] * k(current <= 1) ? 1 : 2;
}
