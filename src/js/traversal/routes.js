/**
 * THE REGISTERED ROUTES: every face a fighter may climb, every ledge he may hang from, every ladder - nothing else on
 * Mata Nui can be climbed (a wall, a cliff, a trunk is not a climb because it is vertical; only what is registered
 * here is). Built from routesData.js against the island's ground: a block's base and top are measured on the ground
 * it stands on, and its collision is handed to the ground rules (ground.js) like any other solid. Kept in a spatial
 * hash of `cell` m: every question a fighter asks looks at the cells around him, never at the whole island.
 *
 * Geometry (the game's yaw: facing f looks along (sin f, cos f); a body's right is (-cos f, sin f)):
 *   a SEGMENT (a face's foot line, a ledge's edge) runs from `a` (left, seen by someone facing it) to `b` (right);
 *   `n` is its outward normal (toward whoever faces it), `u` runs from a to b; `yaw` is n's direction and `facing`
 *   (yaw + PI) the way a climber faces it. A point's (s, d): how far along from a, how far out in front.
 *   a LADDER runs from its `foot` (on the floor it stands on) to its `top` (the ledge the hands reach last), leaning
 *   away from the climber by `lean` rad; `exit` is where the body stands after climbing out at the top.
 *
 * Pure (no three.js): the tests ask the same questions of a test ground.
 */
import { placePoint } from '../world/structuresData.js';

const TAU = Math.PI * 2;
/** The signed difference a - b of two angles, in (-PI, PI]. */
export function angleDelta(a, b) { let d = (a - b) % TAU; if (d > Math.PI) d -= TAU; else if (d <= -Math.PI) d += TAU; return d; }

/** A segment from a to b with outward yaw `yaw` (its normal), as the queries use it. */
export function segment(ax, az, bx, bz, yaw) {
  const len = Math.hypot(bx - ax, bz - az) || 1;
  return { ax, az, bx, bz, ux: (bx - ax) / len, uz: (bz - az) / len, nx: Math.sin(yaw), nz: Math.cos(yaw), len, yaw, facing: yaw + Math.PI };
}
/** (s, d) of (x, z) against a segment: along it from a, and out in front of it. */
export function local(seg, x, z, out = { s: 0, d: 0 }) {
  const dx = x - seg.ax, dz = z - seg.az;
  out.s = dx * seg.ux + dz * seg.uz; out.d = dx * seg.nx + dz * seg.nz;
  return out;
}
/** The point `s` along a segment and `d` out in front of it. */
export function pointOn(seg, s, d, out = { x: 0, z: 0 }) {
  out.x = seg.ax + seg.ux * s + seg.nx * d; out.z = seg.az + seg.uz * s + seg.nz * d;
  return out;
}

/** A block of routesData (its centre, its outward yaw, its size): the corners of its front face, left to right. */
export function blockFront(b) {
  const nx = Math.sin(b.yaw), nz = Math.cos(b.yaw), ux = Math.cos(b.yaw), uz = -Math.sin(b.yaw);
  const fx = b.x + nx * b.d / 2, fz = b.z + nz * b.d / 2;
  return { ax: fx - ux * b.w / 2, az: fz - uz * b.w / 2, bx: fx + ux * b.w / 2, bz: fz + uz * b.w / 2 };
}

export class Routes {
  /** @param {number} [cell] m: the spatial hash's cell */
  constructor(cell = 16) {
    this.cell = cell;
    this.cells = new Map();
    this.faces = []; this.ledges = []; this.ladders = []; this.blocks = []; this.vaults = [];
    /** The network's anchors (where a climb starts, where its pull-up leaves him) and each route's summary, by id. */
    this.anchors = []; this.info = new Map();
    this._stamp = 0;
    this._near = [];
    this._l = { s: 0, d: 0 };
  }

  _key(i, k) { return i * 65536 + k; }
  /** Index an item over the box x0..x1, z0..z1. */
  _add(item, x0, z0, x1, z1) {
    const c = this.cell;
    for (let i = Math.floor(x0 / c); i <= Math.floor(x1 / c); i++) {
      for (let k = Math.floor(z0 / c); k <= Math.floor(z1 / c); k++) {
        const key = this._key(i, k);
        let list = this.cells.get(key);
        if (!list) this.cells.set(key, list = []);
        list.push(item);
      }
    }
    item._stamp = 0;
    return item;
  }

  /** Everything registered in the cells within `r` m of (x, z) (one array, reused: copy it to keep it). */
  near(x, z, r = 4) {
    const c = this.cell, out = this._near, st = ++this._stamp;
    out.length = 0;
    for (let i = Math.floor((x - r) / c); i <= Math.floor((x + r) / c); i++) {
      for (let k = Math.floor((z - r) / c); k <= Math.floor((z + r) / c); k++) {
        const list = this.cells.get(this._key(i, k));
        if (!list) continue;
        for (const it of list) if (it._stamp !== st) { it._stamp = st; out.push(it); }
      }
    }
    return out;
  }

  /** A climbable face: { id, route, a, b (x, z), y0 (foot), y1 (top), yaw (outward) }; `ledge`: the ledge at its top. */
  addFace(f) {
    const s = Object.assign(segment(f.a[0], f.a[1], f.b[0], f.b[1], f.yaw), { kind: 'face', id: f.id, route: f.route, y0: f.y0, y1: f.y1, block: f.block || null, ledge: f.ledge || null });
    this.faces.push(s);
    return this._add(s, Math.min(s.ax, s.bx) - 2, Math.min(s.az, s.bz) - 2, Math.max(s.ax, s.bx) + 2, Math.max(s.az, s.bz) + 2);
  }

  /**
   * A ledge: { id, route, a, b, y (its top), yaw (outward), depth (m of top behind it), face (the climbable face under
   * it, or null), swim (a way out of the water) }.
   */
  addLedge(l) {
    const s = Object.assign(segment(l.a[0], l.a[1], l.b[0], l.b[1], l.yaw), { kind: 'ledge', id: l.id, route: l.route, y: l.y, depth: l.depth || 1.5, face: l.face || null, block: l.block || null });
    this.ledges.push(s);
    return this._add(s, Math.min(s.ax, s.bx) - 2, Math.min(s.az, s.bz) - 2, Math.max(s.ax, s.bx) + 2, Math.max(s.az, s.bz) + 2);
  }

  /**
   * A ladder: { id, route, foot {x,y,z} (its foot on the floor), top {x,y,z} (the hands' last hold: the edge of the
   * floor above), facing (rad: a climber on it faces this way), lean (rad, the top further away), exit {x,y,z} (where
   * a body stands after climbing out at the top), width }.
   */
  addLadder(l) {
    const fx = Math.sin(l.facing), fz = Math.cos(l.facing);
    const run = (l.top.x - l.foot.x) * fx + (l.top.z - l.foot.z) * fz, rise = l.top.y - l.foot.y;
    const len = Math.hypot(run, rise);
    const lad = { kind: 'ladder', width: 0.8, ...l, fx, fz, len, lean: Math.atan2(run, rise) };
    this.ladders.push(lad);
    const x0 = Math.min(l.foot.x, l.top.x, l.exit.x) - 2, x1 = Math.max(l.foot.x, l.top.x, l.exit.x) + 2;
    const z0 = Math.min(l.foot.z, l.top.z, l.exit.z) - 2, z1 = Math.max(l.foot.z, l.top.z, l.exit.z) + 2;
    return this._add(lad, x0, z0, x1, z1);
  }

  /** A vaultable obstacle (a measured block) in the hash, as kind 'vault' (the debug view draws it). */
  addVault(blk) {
    const r = Math.hypot(blk.w, blk.d) / 2;
    blk.kind = 'vault';
    return this._add(blk, blk.x - r, blk.z - r, blk.x + r, blk.z + r);
  }

  /** An anchor of a route: { route, what ('entry' or 'mantle'), x, y, z, facing } (the debug view draws it). */
  addAnchor(a) {
    const it = { ...a, kind: 'anchor' };
    this.anchors.push(it);
    return this._add(it, a.x - 1, a.z - 1, a.x + 1, a.z + 1);
  }

  // ---- the questions --------------------------------------------------------------------------------------

  /**
   * The climbable face a body at (x, z) with its feet at `y` stands before: its front within `reach` m of the face,
   * facing it within `tol` rad, not past its ends, its feet between the face's foot and top. Best: the nearest.
   * @returns {{face:object, s:number, d:number}|null}
   */
  faceAhead(x, z, y, facing, radius, reach, tol) {
    let best = null, bd = Infinity;
    const L = this._l;
    for (const it of this.near(x, z, radius + reach + 1)) {
      if (it.kind !== 'face') continue;
      local(it, x, z, L);
      const m = Math.min(radius * 0.5, it.len / 2);
      if (L.s < m || L.s > it.len - m || L.d < radius * 0.3 || L.d > radius + reach) continue;
      if (Math.abs(angleDelta(facing, it.facing)) > tol) continue;
      if (y < it.y0 - 0.8 || y > it.y1 - 0.5) continue;
      if (L.d < bd) { bd = L.d; best = { face: it, s: L.s, d: L.d }; }
    }
    return best;
  }

  /**
   * A ledge before a body at (x, z) (feet at `y`) whose top stands between `lo` and `hi` m over its feet: within
   * `reach` m in front of its front, facing it within `tol`, not past its ends (keeping `end` m from them).
   * @returns {{ledge:object, s:number, d:number}|null} the nearest in height to `want` (m over the feet) if given
   */
  ledgeAhead(x, z, y, facing, radius, reach, tol, lo, hi, end = 0.4, want = null) {
    let best = null, bd = Infinity;
    const L = this._l;
    for (const it of this.near(x, z, radius + reach + 1)) {
      if (it.kind !== 'ledge') continue;
      const h = it.y - y;
      if (h < lo || h > hi) continue;
      local(it, x, z, L);
      if (L.s < end || L.s > it.len - end || L.d < -0.2 || L.d > radius + reach) continue;
      if (Math.abs(angleDelta(facing, it.facing)) > tol) continue;
      const score = want === null ? L.d : Math.abs(h - want) + L.d * 0.2;
      if (score < bd) { bd = score; best = { ledge: it, s: L.s, d: L.d }; }
    }
    return best;
  }

  /**
   * A ledge a body stands on top of, at its edge, looking out over it (to lower himself down onto it): feet level with
   * its top, within `reach` m behind the edge, facing out within `tol`.
   */
  ledgeBelowFeet(x, z, y, facing, radius, reach, tol) {
    let best = null, bd = Infinity;
    const L = this._l;
    for (const it of this.near(x, z, radius + reach + 1)) {
      if (it.kind !== 'ledge' || Math.abs(y - it.y) > 0.35) continue;
      local(it, x, z, L);
      if (L.s < 0.5 || L.s > it.len - 0.5 || L.d > 0.25 || L.d < -(radius + reach)) continue;
      if (Math.abs(angleDelta(facing, it.yaw)) > tol) continue;
      if (-L.d < bd) { bd = -L.d; best = { ledge: it, s: L.s, d: L.d }; }
    }
    return best;
  }

  /**
   * A ladder a body at (x, z) (feet at `y`) can get on: at its foot (feet on its floor, before it, facing it) or at
   * its top (feet on the floor above, at the edge, facing away from it - he climbs down onto it).
   * @returns {{ladder:object, end:'foot'|'top', d:number}|null}
   */
  ladderAt(x, z, y, facing, reach, tol) {
    let best = null, bd = Infinity;
    for (const it of this.near(x, z, reach + 2)) {
      if (it.kind !== 'ladder') continue;
      const df = Math.hypot(x - it.foot.x, z - it.foot.z);
      if (Math.abs(y - it.foot.y) < 0.8 && df < reach + 0.9 && df < bd && Math.abs(angleDelta(facing, it.facing)) < tol) {
        // (in front of it, not behind it - or under it: walked in between a leaning ladder's foot and the wall it
        // rests on, he still gets on at its foot)
        const ahead = (it.foot.x - x) * it.fx + (it.foot.z - z) * it.fz;
        const under = Math.max(0, (it.top.x - it.foot.x) * it.fx + (it.top.z - it.foot.z) * it.fz);
        if (ahead > -0.3 - under) { bd = df; best = { ladder: it, end: 'foot', d: df }; }
      }
      const dt = Math.hypot(x - it.exit.x, z - it.exit.z);
      if (Math.abs(y - it.exit.y) < 0.6 && dt < reach + 1.4 && dt < bd && Math.abs(angleDelta(facing, it.facing + Math.PI)) < tol) {
        bd = dt; best = { ladder: it, end: 'top', d: dt };
      }
    }
    return best;
  }
}

/**
 * The routes on an island's ground (network.js networkData: the ladders of routesData.js, and the old trial courses
 * when the developer's test area is on).
 * Each block is measured on the ground (its base: the lowest ground under it, so it never floats, unless the entry
 * gives its own `base`), handed to the ground rules as a solid with a walkable top, and its front face and top edge
 * registered as its entry says. A route's vaults are solids too, and with its anchors go into the hash for the debug
 * view; `info` (a route's summary) is kept by id. Ladders are registered as given, or found among a site's pieces.
 * @param {import('../world/ground.js').Ground} ground
 * @param {{routes:object[], ladderPieces?:object[]}} data
 * @param {{sites?:{id:string, pieces:object[]}[], collide?:boolean}} [opts] the island's structure sites (for the ladders
 *   among their pieces); `collide: false` registers without touching the ground (the ground already has them)
 * @returns {Routes}
 */
export function buildRoutes(ground, data, opts = {}) {
  const R = new Routes();
  const collide = opts.collide !== false;
  for (const route of data.routes || []) {
    if (route.info) R.info.set(route.id, route.info);
    for (const b of route.blocks || []) {
      const blk = measureBlock(ground, b);
      blk.route = route.id;
      R.blocks.push(blk);
      if (collide) solidify(ground, blk);
      const fr = blockFront(b);
      const face = b.climb ? R.addFace({ id: `${b.id}:face`, route: route.id, a: [fr.ax, fr.az], b: [fr.bx, fr.bz], y0: blk.base, y1: blk.top, yaw: b.yaw, block: blk }) : null;
      const ledge = b.ledge ? R.addLedge({ id: `${b.id}:ledge`, route: route.id, a: [fr.ax, fr.az], b: [fr.bx, fr.bz], y: blk.top, yaw: b.yaw, depth: b.d, face, block: blk }) : null;
      // (a climb's top: the ledge its hands reach - he hangs from it, or stops where nothing can be held)
      if (face) face.ledge = ledge;
    }
    for (const v of route.vaults || []) {
      const blk = measureBlock(ground, v);
      blk.route = route.id; blk.vault = true;
      R.vaults.push(blk);
      if (collide) solidify(ground, blk);
      R.addVault(blk);
    }
    for (const a of route.anchors || []) R.addAnchor({ ...a, route: route.id });
    for (const l of route.ladders || []) {
      const lad = ladderFromRim(ground, l);
      if (lad) R.addLadder({ ...lad, id: l.id, route: route.id, look: l.look || 'vine', drawn: false });
    }
  }
  // the ladders a site already has (drawn with it): found among its pieces
  for (const rule of data.ladderPieces || []) {
    const site = (opts.sites || []).find((s) => s.id === rule.site);
    if (!site) continue;
    let k = 0;
    for (const p of site.pieces || []) {
      if (p.m !== rule.model) continue;
      const lad = ladderFromPiece(ground, p, rule);
      if (lad) R.addLadder({ ...lad, id: `${rule.site}:ladder${k++}`, route: rule.route, look: 'timber', drawn: true });
    }
  }
  // the ladders a site lays out itself (a bastion's, up to its roof hatch): hung from a rim, drawn with the site
  for (const site of opts.sites || []) {
    for (const l of site.ladders || []) {
      const lad = ladderFromRim(ground, l);
      if (lad) R.addLadder({ ...lad, id: `${site.id}:${l.id}`, route: site.id, look: l.look || 'iron', drawn: true });
    }
  }
  return R;
}

/** A block of routesData measured on the ground: its base (the lowest ground under it) and its top. */
export function measureBlock(ground, b) {
  const nx = Math.sin(b.yaw), nz = Math.cos(b.yaw), ux = Math.cos(b.yaw), uz = -Math.sin(b.yaw);
  let lo = Infinity, hi = -Infinity;
  for (let u = -b.w / 2; u <= b.w / 2 + 1e-6; u += Math.max(0.5, b.w / 8)) {
    for (let v = -b.d / 2; v <= b.d / 2 + 1e-6; v += Math.max(0.5, b.d / 6)) {
      const h = ground.terrain(b.x + ux * u + nx * v, b.z + uz * u + nz * v);
      lo = Math.min(lo, h); hi = Math.max(hi, h);
    }
  }
  const base = b.base !== undefined ? b.base : lo;
  return { ...b, base, top: base + b.h, groundHi: hi };
}

/**
 * Hand a measured block to the ground rules: a solid (bodies walk round it, the camera stays out) with a walkable top.
 * A block whose face stands on another (a cliff module's upper tier, `floor`: the lowest ground under it) is solid
 * from that floor up, so the rock drawn down to the hillside beside the lower tier is never walked into.
 */
export function solidify(ground, blk) {
  // (the ground rules turn a box the other way round from a piece's yaw: structuresData.js groundObstacle)
  const floor = blk.floor !== undefined ? Math.min(blk.floor, blk.base) : blk.base;
  ground.addObstacle({ shape: 'box', x: blk.x, z: blk.z, hx: blk.w / 2, hz: blk.d / 2, yaw: -blk.yaw, y0: floor - 1, y1: blk.top, top: blk.top });
  ground.addDeck({ shape: 'box', x: blk.x, z: blk.z, hx: blk.w / 2, hz: blk.d / 2, yaw: -blk.yaw, top: blk.top, id: `${blk.id}:top` });
}

/**
 * A ladder hung from a rim: { rim: [x, z], top (y), facing (rad), standOff } - it hangs straight down to the ground
 * under it; the climber faces `facing` (toward the rim's inside); he stands `exitIn` m inside the rim after climbing out.
 */
export function ladderFromRim(ground, l) {
  const fx = Math.sin(l.facing), fz = Math.cos(l.facing);
  const tx = l.rim[0], tz = l.rim[1];
  // its foot: under the rim, `hang` m out from the face it hangs against (the vines stand off the deck's edge)
  const out = l.hang || 0.15;
  const fxo = tx - fx * out, fzo = tz - fz * out;
  const footY = ground.height(fxo, fzo, l.top - 1.5);
  if (!(footY < l.top - 2)) return null;
  const inside = l.exitIn || 1.4;
  const ex = tx + fx * inside, ez = tz + fz * inside;
  return { foot: { x: fxo, y: footY, z: fzo }, top: { x: tx, y: l.top, z: tz }, facing: l.facing, exit: { x: ex, y: l.top, z: ez }, width: l.width || 1.0 };
}

/**
 * A ladder among a site's pieces (a model of its own, leaning): its foot and top from the model's own points
 * (`rule.foot`, `rule.top`, in the piece's frame: it climbs toward its +z), the floor above found on the ground
 * past the top. Null when there is no floor to climb out onto.
 */
export function ladderFromPiece(ground, p, rule) {
  const foot = placePoint(p, ...rule.foot), top = placePoint(p, ...rule.top);
  const facing = p.yaw;
  const fx = Math.sin(facing), fz = Math.cos(facing);
  const floor = ground.height(foot[0], foot[2], foot[1] + 0.5);
  // (a ladder drawn where the ground rules have no floor - a pit's lower terraces - is scenery: nobody stands at its foot)
  if (Math.abs(floor - (foot[1] - (rule.foot[1] || 0))) > 0.6) return null;
  // the floor above: the first ground past the top that stands near the top's height
  const want = top[1] - (rule.below || 0.7);
  let exit = null;
  for (let k = 0; k <= 2.4; k += 0.2) {
    const x = top[0] + fx * k, z = top[2] + fz * k;
    const h = ground.height(x, z, want + 0.8);
    if (Math.abs(h - want) < 1.0 && h > floor + 1.5) { exit = { x: x + fx * 0.9, y: ground.height(x + fx * 0.9, z + fz * 0.9, h + 0.5), z: z + fz * 0.9, edge: k, h }; break; }
  }
  if (!exit) return null;
  // the hands' last hold: the floor's edge above, on the ladder's line
  const ex = top[0] + fx * exit.edge, ez = top[2] + fz * exit.edge;
  return { foot: { x: foot[0], y: floor, z: foot[2] }, top: { x: ex, y: exit.h, z: ez }, facing, exit: { x: exit.x, y: exit.y, z: exit.z }, width: rule.width || 0.8 };
}
