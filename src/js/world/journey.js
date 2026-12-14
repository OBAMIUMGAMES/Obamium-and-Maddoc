/**
 * A journey on an open world - its plain logic (pure; tests/unit/world/journey.test.mjs): the record of where the
 * fighter was, kept between visits, and the watch that says when he has arrived somewhere new.
 */

const round = (v, digits) => { const k = 10 ** digits; return Math.round(v * k) / k; };
const finite = (v) => typeof v === 'number' && Number.isFinite(v);

/**
 * The landmark a viewer at (x, z) is at: the nearest whose own `reach` (else `reach` m) he is within, or null. The
 * island's naming of where he is (matanui.js whereIs) and fast travel's arrival places (a destination's must be named
 * as itself: tests/unit/world/fast-travel-places.test.mjs) both read it.
 * @param {{at:number[], reach?:number}[]} landmarks
 */
export function nearestLandmark(landmarks, x, z, reach) {
  let best = null, bd = Infinity;
  for (const m of landmarks) {
    const d = Math.hypot(m.at[0] - x, m.at[1] - z);
    if (d < (m.reach || reach) && d < bd) { bd = d; best = m; }
  }
  return best;
}

/** The record of a place: a line of versioned JSON (a record of another version, or anything else, is nothing). */
export const placeRecord = {
  // 2: the island of 2026-12-03 (1.85 times the first one's size: a place kept on the first is somewhere else now)
  version: 2,
  /** The storage key of world `id`'s record. */
  key: (id) => `toaku.journey.${id}`,
  /** @param {{x:number, y:number, z:number, facing?:number, fighter?:string}} p */
  write(p) {
    return JSON.stringify({ v: placeRecord.version, x: round(p.x, 2), y: round(p.y, 2), z: round(p.z, 2), facing: round(p.facing || 0, 3), fighter: p.fighter || null });
  },
  /** @returns {{x:number, y:number, z:number, facing:number, fighter:string|null}|null} */
  read(text) {
    if (typeof text !== 'string' || !text) return null;
    let o;
    try { o = JSON.parse(text); } catch (_) { return null; }
    if (!o || typeof o !== 'object' || o.v !== placeRecord.version || !finite(o.x) || !finite(o.y) || !finite(o.z)) return null;
    return { x: o.x, y: o.y, z: o.z, facing: finite(o.facing) ? o.facing : 0, fighter: typeof o.fighter === 'string' ? o.fighter : null };
  },
};

/**
 * The place kept for world `id`, if there is one and it is still somewhere to be.
 * @param {{getItem:Function}|null} store localStorage, or anything with its getItem (null: no storage)
 * @param {(place:object) => boolean} [valid] the world's own check (ground a fighter can stand on)
 */
export function readPlace(store, id, valid) {
  if (!store) return null;
  let rec = null;
  try { rec = placeRecord.read(store.getItem(placeRecord.key(id))); } catch (_) { return null; }
  return rec && (!valid || valid(rec)) ? rec : null;
}

/**
 * Says when the viewer has arrived somewhere. A place is what the map reports ({ id: its region or null over the
 * open sea, name, landmark: the named place he is at or null }); it is news once he has been in it `settle` s
 * (walking along a border names nothing): a named place every time, unless he was there within the last `again`
 * s; a region when it is not the one he was last known to be in (a named place's region is known with it).
 */
export class PlaceWatch {
  /** @param {{settle?:number, again?:number}} [rules] */
  constructor({ settle = 1.2, again = 60 } = {}) {
    this.settle = settle;
    this.again = again;
    this.reset();
  }

  /** Forget everything; with a place, he is known to be there already (it is not news). */
  reset(place = null) {
    this.clock = 0;
    this.seen = new Map();   // named place -> when he was last known to be there
    this.region = place ? place.id || null : null;
    this.here = place ? keyOf(place) : null;
    this.candidate = this.here;
    this.candidateT = 0;
    if (place && place.landmark) this.seen.set(place.landmark.id, 0);
  }

  /**
   * @param {number} dt
   * @param {{id:string|null, name:string, landmark:{id:string, name:string}|null}} place where he is now
   * @returns the place, when it is news; else null
   */
  update(dt, place) {
    this.clock += dt;
    const key = keyOf(place), mark = place.landmark ? place.landmark.id : null;
    if (mark && key === this.here) this.seen.set(mark, this.clock);   // still there
    if (key !== this.candidate) { this.candidate = key; this.candidateT = 0; return null; }
    this.candidateT += dt;
    if (key === this.here || this.candidateT < this.settle) return null;
    this.here = key;
    if (!key) return null;                                             // the open sea
    if (mark) {
      const last = this.seen.get(mark);
      this.seen.set(mark, this.clock);
      if (place.id) this.region = place.id;
      return last !== undefined && this.clock - last < this.again ? null : place;
    }
    if (place.id === this.region) return null;
    this.region = place.id;
    return place;
  }
}

/** What a place is known by: the named place he is at, else his region (null over the open sea). */
function keyOf(place) { return (place.landmark && place.landmark.id) || place.id || null; }
