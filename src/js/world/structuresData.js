/**
 * Villages and landmarks as data (design/mata-nui/MATA_NUI_WORLD_BIBLE.md, section 5): the placed pieces of the
 * architecture kits (island.json `structures`, written by tools/matanui/09_structures.py; the pieces are
 * modelled by tools/matanui/kits/kit_koro_*.py). Pure: no three.js, no DOM (tests/unit/world/structures.test.mjs).
 *
 * A piece stands at (x, y, z), turned `yaw` about the vertical: its own +z looks along (sin yaw, cos yaw) in the
 * world's (x, z), its own +x along (cos yaw, -sin yaw). It may be `s` times its model's size (a rock, a tree: no
 * two alike; default 1).
 */

/** A point (lx, ly, lz) of a piece's own frame, in the world. */
export function placePoint(p, lx, ly, lz) {
  const k = p.s || 1, c = Math.cos(p.yaw) * k, s = Math.sin(p.yaw) * k;
  return [p.x + lx * c + lz * s, p.y + ly * k, p.z - lx * s + lz * c];
}

/**
 * A site's pieces as one set of arrays per material.
 * @param {{m:string, x:number, y:number, z:number, yaw:number, s?:number}[]} pieces
 * @param {(model:string) => {material:string, position:Float32Array, normal:Float32Array, color:Uint8Array, index:Uint16Array|Uint32Array}[]|null} partsOf
 *   a model's parts at the level wanted (propsData.js parseKit gives them), or null for a model that is not there
 * @returns {Map<string, {position:Float32Array, normal:Float32Array, color:Uint8Array, index:Uint16Array|Uint32Array}>}
 */
export function mergeSite(pieces, partsOf) {
  const sizes = new Map();
  for (const p of pieces) {
    const parts = partsOf(p.m);
    if (!parts) continue;
    for (const part of parts) {
      const s = sizes.get(part.material) || { verts: 0, idx: 0 };
      s.verts += part.position.length / 3; s.idx += part.index.length;
      sizes.set(part.material, s);
    }
  }
  const out = new Map();
  for (const [material, s] of sizes) {
    out.set(material, { position: new Float32Array(s.verts * 3), normal: new Float32Array(s.verts * 3), color: new Uint8Array(s.verts * 4),
      index: s.verts > 65535 ? new Uint32Array(s.idx) : new Uint16Array(s.idx), v: 0, t: 0 });
  }
  for (const p of pieces) {
    const parts = partsOf(p.m);
    if (!parts) continue;
    const k = p.s || 1, c = Math.cos(p.yaw), s = Math.sin(p.yaw);
    for (const part of parts) {
      const o = out.get(part.material), P = part.position, N = part.normal, base = o.v;
      for (let j = 0; j < P.length; j += 3) {
        const q = o.v * 3;
        o.position[q] = p.x + (P[j] * c + P[j + 2] * s) * k; o.position[q + 1] = p.y + P[j + 1] * k; o.position[q + 2] = p.z + (-P[j] * s + P[j + 2] * c) * k;
        o.normal[q] = N[j] * c + N[j + 2] * s; o.normal[q + 1] = N[j + 1]; o.normal[q + 2] = -N[j] * s + N[j + 2] * c;
        o.v++;
      }
      o.color.set(part.color, base * 4);
      const I = part.index;
      for (let j = 0; j < I.length; j++) o.index[o.t++] = base + I[j];
    }
  }
  for (const o of out.values()) { delete o.v; delete o.t; }
  return out;
}

/**
 * The level of detail a site is drawn at, `distance` m away: 0 (everything) within `near`, 1 to `mid`, 2 (its
 * masses and its lights) to `far`, -1 beyond. A site keeps the level it has until it is `slack` times past the
 * line it would cross: walking along a line does not flicker.
 * @param {{near:number, mid:number, far:number, slack:number}} cfg
 * @param {number} current the level it has now (-1: none)
 */
export function siteLevel(distance, cfg, current) {
  const lines = [cfg.near, cfg.mid, cfg.far];
  let level = lines.findIndex((l) => distance < l);
  if (level < 0) level = 3;
  const now = current < 0 ? 3 : current;
  if (level > now && distance < lines[now] * cfg.slack) level = now;
  return level > 2 ? -1 : level;
}

/**
 * A solid thing of a site as the ground rules take it (ground.js addObstacle): a box turned their way (their turn
 * runs the other way round from a piece's), stopping bodies from a little under the site's ground up to its top. A
 * 'poly' (a convex piece of what is drawn at a body's height, in the world: tools/matanui/solids.py) is handed on as
 * it is, with the feet it stops (`feet`: [from, to)) when it was fitted at one height of several.
 * @param {object} o the obstacle as laid out: { shape, x, z, r | hx, hz, yaw | points, top, foot?, feet? }
 * @param {number} groundY the site's ground
 */
export function groundObstacle(o, groundY) {
  // (what stands on a deck high over the ground gives its own `foot`: bodies walking under the deck pass under it too)
  const k = { shape: o.shape, x: o.x, z: o.z, y0: o.foot !== undefined ? o.foot - 0.5 : groundY - 3, y1: o.top, top: o.top };
  if (o.shape === 'circle') k.r = o.r;
  else if (o.shape === 'poly') k.points = o.points;
  else { k.hx = o.hx; k.hz = o.hz; k.yaw = -o.yaw; }
  if (o.feet) { k.f0 = o.feet[0]; k.f1 = o.feet[1]; }
  return k;
}

/**
 * A deck of a site as the ground rules take it (ground.js addDeck). A box deck (a terrace, a flight of a stair)
 * is laid out with its piece's turn; the ground rules turn a box the other way round, as they do a solid one
 * (groundObstacle): handed on with its turn reversed, a stair climbs toward its piece's +z. Discs and paths have
 * no turn of their own and are handed on as they are.
 * @param {object} d the deck as laid out: { shape: 'box', x, z, hx, hz, yaw, top, rise?, rail?, thick?, id } or a disc or a path
 * @returns {object} a new object for a box, `d` itself otherwise
 */
/**
 * How much lamp light reaches (x, y, z) under the ground, 0..1: each lamp ([x, y, z, reach]) gives its full light
 * beside it and none at its reach; together no more than 1.
 */
export function lampLight(lamps, x, y, z) {
  let sum = 0;
  for (let i = 0; i < lamps.length; i++) {
    const l = lamps[i], dx = x - l[0], dy = y - l[1], dz = z - l[2], d2 = dx * dx + dy * dy + dz * dz;
    if (d2 >= l[3] * l[3]) continue;
    const k = 1 - Math.sqrt(d2) / l[3];
    sum += k * k;
    if (sum >= 1) return 1;
  }
  return sum;
}

export function groundDeck(d) {
  if (d.shape !== 'box') return d;
  const g = { ...d, yaw: -(d.yaw || 0) };
  // a flight of stairs ends on the line where the floor beside it begins: a body stepping on that line (a few
  // millimetres wide, but a stride crosses it) found neither and dropped to the ground below. The flight is
  // laid `STAIR_LAP` m longer at each end on its own slope, so that it overlaps what it meets.
  if (d.rise > 0 && d.hz > 0) {
    const k = (d.hz + STAIR_LAP) / d.hz;
    g.hz = d.hz + STAIR_LAP; g.rise = d.rise * k; g.top = d.top - d.rise * STAIR_LAP / (2 * d.hz);
  }
  return g;
}

/** How far (m) a flight of stairs is laid past its ends, on its own slope (groundDeck). */
const STAIR_LAP = 0.04;
