/**
 * A FIXED-CAPACITY OBJECT POOL: mission markers, projectiles, effects - things made and dropped many times a minute
 * (the performance overhaul, phase 9; CONFIG.perf.sim.pools; design/mata-nui/MATA_NUI_VILLAGE_NPC_BUDGET.md,
 * section 7.3). Every object is made up front (`create`, at load, where a shader compile or an upload is harmless),
 * and none after: acquiring and releasing allocate nothing, so a fight full of projectiles feeds the garbage collector
 * nothing and never meets a first-use stall mid-fight.
 *
 * When every object is in use, `acquire` either refuses (`full: 'drop'`, the default: the caller simply does not
 * spawn the effect) or takes back the one acquired longest ago (`full: 'recycle'`: right for effects, where the
 * oldest is the least noticed). Releasing twice, or something not from the pool, is ignored and counted.
 *
 * Pure (tests/unit/perf/pool.test.mjs).
 */

export class Pool {
  /**
   * @param {number} capacity how many objects it holds, made now
   * @param {(i:number) => object} create makes object i (called `capacity` times, here)
   * @param {object} [o]
   * @param {(obj:object) => void} [o.reset] called on an object as it is handed out again (put it back to rest)
   * @param {(obj:object) => void} [o.retire] called on an object as it is released or recycled (hide it, stop it)
   * @param {'drop'|'recycle'} [o.full] what `acquire` does when none is free
   */
  constructor(capacity, create, o = {}) {
    this.capacity = capacity;
    this.full = o.full || 'drop';
    this._reset = o.reset || null;
    this._retire = o.retire || null;
    this.items = new Array(capacity);
    this._index = new Map();                       // object -> slot (filled here, read on release; never grows after)
    for (let i = 0; i < capacity; i++) { const obj = create(i); this.items[i] = obj; this._index.set(obj, i); }
    this._free = new Int32Array(capacity);         // a stack of free slots
    for (let i = 0; i < capacity; i++) this._free[i] = capacity - 1 - i;
    this._nFree = capacity;
    this._active = new Int32Array(capacity);       // the slots in use, dense (for `forEachActive`)
    this._at = new Int32Array(capacity).fill(-1);  // slot -> its place in _active (-1: free)
    this._serial = new Float64Array(capacity);     // when each slot was acquired (the oldest is recycled)
    this._n = 0;
    this._clock = 0;
    /** Counters (the overlay): in use now, the most at once, refusals, recycles, bad releases. */
    this.stats = { active: 0, peak: 0, acquired: 0, released: 0, misses: 0, recycled: 0, badRelease: 0 };
  }

  /** Objects in use. */
  get active() { return this._n; }

  /**
   * Hand out a free object.
   * @returns {object|null} null when none is free and `full` is 'drop'
   */
  acquire() {
    let slot;
    if (this._nFree > 0) slot = this._free[--this._nFree];
    else if (this.full === 'recycle' && this._n > 0) {
      // the one acquired longest ago
      let best = this._active[0];
      for (let i = 1; i < this._n; i++) { const s = this._active[i]; if (this._serial[s] < this._serial[best]) best = s; }
      if (this._retire) this._retire(this.items[best]);
      this._drop(best);
      slot = this._free[--this._nFree];
      this.stats.recycled++;
    } else { this.stats.misses++; return null; }
    this._at[slot] = this._n;
    this._active[this._n++] = slot;
    this._serial[slot] = ++this._clock;
    const obj = this.items[slot];
    if (this._reset) this._reset(obj);
    const st = this.stats;
    st.acquired++; st.active = this._n;
    if (this._n > st.peak) st.peak = this._n;
    return obj;
  }

  /**
   * Give `obj` back.
   * @returns {boolean} false when it was not out (released twice, or not from this pool)
   */
  release(obj) {
    const slot = this._index.get(obj);
    if (slot === undefined || this._at[slot] < 0) { this.stats.badRelease++; return false; }
    if (this._retire) this._retire(obj);
    this._drop(slot);
    this.stats.released++;
    this.stats.active = this._n;
    return true;
  }

  /** Give everything back (leaving a place, a mission ending). */
  releaseAll() {
    while (this._n > 0) { const slot = this._active[this._n - 1]; if (this._retire) this._retire(this.items[slot]); this._drop(slot); this.stats.released++; }
    this.stats.active = 0;
  }

  /**
   * Call `fn(obj, i)` for each object in use (no allocation; `fn` must not acquire or release - collect and act after).
   */
  forEachActive(fn) {
    for (let i = 0; i < this._n; i++) fn(this.items[this._active[i]], i);
  }

  /** Free `slot`: out of the dense list (the last one takes its place), onto the free stack. */
  _drop(slot) {
    const at = this._at[slot], last = this._active[--this._n];
    this._active[at] = last;
    this._at[last] = at;
    this._at[slot] = -1;
    this._free[this._nFree++] = slot;
  }
}
