/**
 * The landmarks' data (production/landmarks/README.md): the stone Toa head on its massif with the viaduct to Kini-Nui,
 * and the Great Telescope on its sea stack, its natural arch and the cliff stair. Pure (no three.js): the runtime
 * (landmarks.js), the placement tool (tools/landmarks/game_place.mjs) and the tests read the same answers.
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
  const out = new Map();
  for (const node of doc.nodes) {
    const m = /^(.+)__lod(\d)$/.exec(node.name || '');
    if (!m || node.mesh === undefined) continue;
    const p = doc.meshes[node.mesh].primitives[0];
    const entry = out.get(m[1]) || { lods: [] };
    entry.lods[Number(m[2])] = {
      position: read(p.attributes.POSITION), normal: read(p.attributes.NORMAL),
      uv: p.attributes.TEXCOORD_0 !== undefined ? read(p.attributes.TEXCOORD_0) : null, index: read(p.indices),
    };
    out.set(m[1], entry);
  }
  return out;
}
function COMPONENTS(t) {
  const T = COMP[t];
  if (!T) throw new Error(`landmark: component type ${t}`);
  return T;
}

/**
 * The ground a landmark makes (ground.js addMound): the top of what is drawn at its finest level, as a height grid in
 * its own frame. Everything it is made of is ground - its rock, its terrace, its stairs, its bridge - so a body walks
 * up its steps, along its deck and over its rock where what is drawn is, is stopped by its walls, and may jump off.
 * @param {Map} parts parseLandmark's
 * @param {number} [cell] m between the grid's points
 */
export function landmarkMound(parts, cell = 0.4) {
  const lod0 = [...parts.entries()].filter(([, e]) => e.lods[0]).map(([material, e]) => ({ material, position: e.lods[0].position, index: e.lods[0].index }));
  return moundGrid(lod0, { cell: [cell, cell], cells: 1, skip: new Set() });
}

/** The site's frame -> the game's: [x, z] of a point (lx, lz) of a landmark standing at `at` turned `yaw`. */
export function toGame(L, lx, lz) {
  const c = Math.cos(L.yaw), s = Math.sin(L.yaw);
  return [L.at[0] + lx * c + lz * s, L.at[2] - lx * s + lz * c];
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
