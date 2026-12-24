/**
 * GROUND WITH FLOORS OVER ONE ANOTHER (the underworld: the Great Mine's galleries wind down under each other, a bridge
 * goes over its chasm): ground.js's rules on a floor measured from what is drawn (tools/onu/city/under_walk.py). At
 * each half metre the grid holds one floor, or rock, or several floors with a roof over each; which of them "the ground" is
 * follows the feet of whoever asks. Rock stands `rock` m high: walls. Pure (no three.js), as ground.js is.
 */
import { Ground } from './ground.js';

/** m under a floor's roof the feet may be and still be over that floor (above: they are in the rock between two floors). */
const THICK = 0.3;

export class LayeredGround extends Ground {
  /**
   * @param {object} world decodeWorld()'s result
   * @param {object} cfg the ground's rules
   * @param {{grid:Uint16Array, F:{nx:number,nz:number,x0:number,z0:number,cell:number,min:number,step:number,rock:number,many:number}, layers:{at:Uint32Array, floor:Uint16Array, roof:Uint16Array}, rock:number}} floors
   *   `layers`: the samples marked `many` in the grid, every floor of each (first the one meant when no height is given)
   */
  constructor(world, cfg, floors) {
    super(world, cfg);
    this.floors = floors;
    /** sample -> where its floors begin in `layers` */
    this.first = new Map();
    const at = floors.layers.at;
    for (let i = 0; i < at.length; i++) if (i === 0 || at[i] !== at[i - 1]) this.first.set(at[i], i);
    // one mound stands for all of it (nobody climbs the cave's walls): ground.js asks whether there is any
    const F = floors.F, w = (F.nx - 1) * F.cell, d = (F.nz - 1) * F.cell;
    this.lie = { mound: true, x: F.x0 + w / 2, z: F.z0 + d / 2, y: 0, s: 1, c: 1, sn: 0, r: Math.hypot(w, d) / 2, top: floors.rock, climb: false, id: 'onu:floor', index: 0,
      g: { x0: -w / 2, z0: -d / 2, cell: F.cell, nx: F.nx, nz: F.nz, reach: Math.hypot(w, d) / 2, top: floors.rock } };
    this.mounds.push(this.lie);
    this._feet = null;     // whose ground is asked for (null: the focus's)
    this._walls = false;   // whether the rock between two floors is a wall (a step) or passed over (where someone already is)
  }

  /** The floor of sample `p` for feet at `y`. */
  floorOf(p, y) {
    const { grid, F, layers: L, rock } = this.floors, v = grid[p];
    if (v === F.rock) return rock;
    if (v !== F.many) return F.min + v * F.step;
    const i0 = this.first.get(p), at = L.at;
    if (y === Infinity) return F.min + L.floor[i0] * F.step;
    const lim = y + this.c.stepUp;
    let best = -Infinity, roof = 0, low = Infinity;
    for (let i = i0; i < at.length && at[i] === p; i++) {
      const f = F.min + L.floor[i] * F.step;
      if (f <= lim && f > best) { best = f; roof = F.min + L.roof[i] * F.step; }
      if (f < low) low = f;
    }
    if (best === -Infinity) return low;
    return this._walls && y > roof + THICK ? rock : best;
  }

  moundTop(x, z) {
    const { F, rock } = this.floors, u = (x - F.x0) / F.cell, v = (z - F.z0) / F.cell;
    this.lastMound = null;
    if (!(u >= 0 && v >= 0 && u < F.nx - 1 && v < F.nz - 1)) return -Infinity;
    this.lastMound = this.lie;
    const y = this._feet === null ? this.focusY : this._feet, i = Math.floor(u), k = Math.floor(v), p = k * F.nx + i, fu = u - i, fv = v - k;
    const a = this.floorOf(p, y), b = this.floorOf(p + 1, y), c = this.floorOf(p + F.nx, y), d = this.floorOf(p + F.nx + 1, y);
    if (a === rock && b === rock && c === rock && d === rock) return rock;
    return (a + (b - a) * fu) * (1 - fv) + (c + (d - c) * fu) * fv;
  }

  moundNear(x, z, d = 0) {
    const { F } = this.floors;
    return x > F.x0 - d && z > F.z0 - d && x < F.x0 + (F.nx - 1) * F.cell + d && z < F.z0 + (F.nz - 1) * F.cell + d;
  }

  /** `f` asked for feet at `y`. */
  _for(y, walls, f) {
    const feet = this._feet, w = this._walls;
    this._feet = y; this._walls = walls || w;
    const out = f();
    this._feet = feet; this._walls = w;
    return out;
  }

  height(x, z, y = this.focusY) { return this._for(y, false, () => super.height(x, z, y)); }
  deckUnder(x, z, y = this.focusY) { return this.decks.length ? this._for(y, false, () => super.deckUnder(x, z, y)) : null; }
  slopeUnder(x, z, y, out) { return this._for(y, false, () => super.slopeUnder(x, z, y, out)); }
  whyBarred(px, pz, x, z, y, rules) { return this._for(y, true, () => super.whyBarred(px, pz, x, z, y, rules)); }
  pushOut(x, z, radius, y, out) { return this._for(y, true, () => super.pushOut(x, z, radius, y, out)); }
  moundWallWithin(x, z, radius, y) { return this._for(y, true, () => super.moundWallWithin(x, z, radius, y)); }
  resolve(px, pz, nx, nz, radius, y, ground0, rules) { return this._for(y, true, () => super.resolve(px, pz, nx, nz, radius, y, ground0, rules)); }
  obstacleTop(x, z, y) { return this._for(y === undefined ? this.focusY : y, false, () => super.obstacleTop(x, z, y)); }

  standable(x, z, radius, y = Infinity, slope) {
    return this._for(y, false, () => {
      if (this.moundTop(x, z) > this.floors.rock - 1) return false;
      return super.standable(x, z, radius, y, slope);
    });
  }
}

/**
 * The hollows a camera can be in, each metre: over what is large (the rock, the houses) and under what hangs over it;
 * several over one another where floors lie so.
 * @param {{at:Uint32Array, floor:Uint16Array, roof:Uint16Array}} L sorted by place, then height
 * @param {{nx:number, nz:number, x0:number, z0:number, cell:number, min:number, step:number}} R
 */
export function hollows(L, R) {
  const first = new Int32Array(R.nx * R.nz + 1), at = L.at;
  for (let p = 0, i = 0; p <= R.nx * R.nz; p++) { while (i < at.length && at[i] < p) i++; first[p] = i; }
  const out = { floor: 0, roof: 0 };
  /** The hollow at (x, z) that `y` is in (`out`, reused), or null: rock there. */
  return (x, z, y) => {
    const i = Math.round((x - R.x0) / R.cell), k = Math.round((z - R.z0) / R.cell);
    if (i < 0 || k < 0 || i >= R.nx || k >= R.nz) return null;
    const p = k * R.nx + i;
    let best = -1, d = Infinity;
    for (let j = first[p]; j < first[p + 1]; j++) {
      const f = R.min + L.floor[j] * R.step, r = R.min + L.roof[j] * R.step, e = y < f ? f - y : y > r ? y - r : 0;
      if (e < d) { d = e; best = j; }
    }
    if (best < 0) return null;
    out.floor = R.min + L.floor[best] * R.step; out.roof = R.min + L.roof[best] * R.step;
    return out;
  };
}

/** The records of a file of floors (tools/onu/city/world_data.py): how many, where each is, its floor, its roof. */
export function readLayers(b) {
  const ab = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), n = new Uint32Array(ab, 0, 1)[0];
  return { at: new Uint32Array(ab, 4, n), floor: new Uint16Array(ab, 4 + n * 4, n), roof: new Uint16Array(ab, 4 + n * 6, n) };
}
