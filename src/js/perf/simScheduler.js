/**
 * THE UPDATE SCHEDULER: how often each thing that lives in the world (a villager, a mission's logic, a marker) is
 * updated, so that a village full of them costs a bounded, even share of every frame (the performance overhaul,
 * phase 9; CONFIG.perf.sim; design/mata-nui/MATA_NUI_VILLAGE_NPC_BUDGET.md, section 7). Groundwork: nothing in the
 * game uses it yet.
 *
 * Each entity is in a tier by its distance from the viewer and whether it is in view (`tierFor`):
 *   0 near     every frame                      (what the fighter can touch, talk to, fight)
 *   1 mid      every `every.mid` frames         (seen, but small)
 *   2 far      every `every.far` frames         (a few pixels tall)
 *   3 dormant  every `every.dormant` frames, or never when 0 (data only; woken by moving into a nearer tier)
 * An entity off screen drops `offscreen` tiers, unless it is within `close` m (it can still reach the fighter).
 *
 * Spread: a tier of n entities updated every k frames runs n / k of them a frame, round-robin from a cursor (a
 * fractional credit carries the remainder), so 12 far entities at k = 4 run exactly 3 a frame, each once every 4th
 * frame - never 12 on one frame and none on the next three.
 *
 * Time: `frame(time)` takes the game clock (s, the sum of the paced frames' dt - so a pause or a hidden page adds
 * nothing); each update is handed the time since ITS OWN last update. Gameplay stays frame-rate independent
 * (src/js/timestep.js): an entity updated every 4th frame at 30 FPS gets dt = 4/30 s and must integrate it as one
 * step of that length (or sub-step it itself). The scheduler never clamps dt: a dormant entity woken after 20 s is
 * handed 20 s.
 *
 * Budget: `frame(time, budgetMs)` stops starting updates once `budgetMs` of its injected clock have passed - near
 * always runs; mid, far and dormant run in that order, so the farthest are deferred first. A deferred entity keeps its
 * place at the head of its tier and runs first next frame; one that has waited `starve` x its interval runs even over
 * budget (one per tier a frame), so nothing starves.
 *
 * No allocation after construction: fixed-capacity typed arrays, callbacks stored once at `add`. Pure apart from
 * the injected clock (tests/unit/perf/sim-scheduler.test.mjs).
 */

/** The tiers, nearest first. */
export const SIM_TIERS = ['near', 'mid', 'far', 'dormant'];

/** The defaults (CONFIG.perf.sim overrides them). */
export const SIM_DEFAULTS = {
  tiers: { close: 8, near: 25, mid: 60, far: 120 },
  slack: 1.1,
  every: { near: 1, mid: 2, far: 4, dormant: 30 },
  offscreen: 1,
  budget: { share: 0.06, min: 0.5, max: 2.5 },
  starve: 4,
  capacity: 256,
};

/**
 * The tier an entity belongs in.
 * @param {number} distance m from the viewer
 * @param {boolean} visible in view (or near enough the frustum)
 * @param {number} current the tier it has now (-1: none yet)
 * @param {object} cfg CONFIG.perf.sim ({tiers:{close,near,mid,far}, slack, offscreen})
 * @returns {number} 0 near .. 3 dormant. Moving out, it keeps its tier until it is `slack` times past the line
 *   (walking along a line does not flip it every frame); off screen it drops `offscreen` tiers unless within `close`.
 */
export function tierFor(distance, visible, current, cfg) {
  const t = cfg.tiers;
  let tier = distance < t.near ? 0 : distance < t.mid ? 1 : distance < t.far ? 2 : 3;
  // (hysteresis on the distance only; visibility is applied after it, so turning the camera is never delayed)
  if (tier > current && current >= 0 && current < 3 && distance < (current === 0 ? t.near : current === 1 ? t.mid : t.far) * cfg.slack) tier = current;
  if (!visible && !(distance < t.close)) tier = Math.min(3, tier + (cfg.offscreen | 0));
  return tier;
}

/**
 * The scheduler's share of a frame (ms): `budget.share` of the paced interval, within [min, max].
 * @param {number} intervalMs the paced frame interval (perf/pacer.js: 1000 / fps)
 * @param {object} cfg CONFIG.perf.sim
 */
export function simBudgetMs(intervalMs, cfg) {
  const b = cfg.budget;
  return Math.min(b.max, Math.max(b.min, intervalMs * b.share));
}

/** Frames between updates of tier `tier` (0: never). */
function everyOf(cfg, tier) {
  const e = cfg.every;
  return tier === 0 ? 1 : tier === 1 ? e.mid : tier === 2 ? e.far : e.dormant;
}

export class SimScheduler {
  /**
   * @param {object} [cfg] CONFIG.perf.sim
   * @param {{clock?: () => number}} [o] `clock`: ms (performance.now in the game; a fake in tests)
   */
  constructor(cfg = {}, o = {}) {
    this.cfg = { ...SIM_DEFAULTS, ...cfg, tiers: { ...SIM_DEFAULTS.tiers, ...(cfg.tiers || {}) }, every: { ...SIM_DEFAULTS.every, ...(cfg.every || {}) },
      budget: { ...SIM_DEFAULTS.budget, ...(cfg.budget || {}) } };
    this.clock = o.clock || (() => 0);
    const n = this.capacity = this.cfg.capacity;
    this._fn = new Array(n).fill(null);           // the update of each slot: fn(dt, ctx, id)
    this._ctx = new Array(n).fill(null);
    this._tier = new Int8Array(n).fill(-1);        // -1: slot free
    this._last = new Float64Array(n);              // game time of its last update (s)
    this._lastFrame = new Float64Array(n);         // frame number of its last update (starvation guard)
    this._free = new Int32Array(n);
    for (let i = 0; i < n; i++) this._free[i] = n - 1 - i;
    this._nFree = n;
    this._list = [0, 1, 2, 3].map(() => new Int32Array(n));   // each tier's members, in round-robin order
    this._count = new Int32Array(4);
    this._cursor = new Int32Array(4);
    this._credit = new Float64Array(4);
    this.time = 0;                                 // game time of the last frame (s)
    this.frames = 0;
    /** Counters for the PERF overlay (the last frame's, and running totals). Never reallocated. */
    this.stats = {
      entities: 0, ran: 0, deferred: 0, overdue: 0, ms: 0, budgetMs: 0, rejected: 0,
      perTier: new Int32Array(4),                  // members of each tier now
      ranTier: new Int32Array(4),                  // updates run in the last frame, by tier
      worstMs: 0, totalRan: 0, totalDeferred: 0,
    };
  }

  /**
   * Register an entity (allocation happens here, never in `frame`). An update may `add`, `remove` or `place`
   * entities, itself included; none runs twice in one frame.
   * @param {(dt:number, ctx:any, id:number) => void} update called with the game seconds since its last update
   * @param {any} [ctx] handed back to `update`
   * @param {number} [tier] where it starts (default dormant: `place` it before the next frame)
   * @returns {number} its id, or -1 when the scheduler is full (counted in stats.rejected)
   */
  add(update, ctx = null, tier = 3) {
    if (this._nFree === 0) { this.stats.rejected++; return -1; }
    const id = this._free[--this._nFree];
    this._fn[id] = update; this._ctx[id] = ctx;
    this._last[id] = this.time; this._lastFrame[id] = this.frames;
    this._join(id, tier);
    this.stats.entities++;
    return id;
  }

  /** Unregister `id` (its slot is reused). */
  remove(id) {
    if (!(id >= 0 && id < this.capacity) || this._tier[id] < 0) return;
    this._leave(id);
    this._fn[id] = null; this._ctx[id] = null;
    this._free[this._nFree++] = id;
    this.stats.entities--;
  }

  /** The tier `id` is in (-1: not registered). */
  tierOf(id) { return id >= 0 && id < this.capacity ? this._tier[id] : -1; }

  /** Put `id` in `tier` (0..3) directly. */
  setTier(id, tier) {
    if (this.tierOf(id) < 0 || this._tier[id] === tier) return;
    this._leave(id);
    this._join(id, tier);
  }

  /**
   * Re-tier `id` from where it is (`tierFor`, with hysteresis). Cheap: call it every frame or every few.
   * @returns {number} its tier
   */
  place(id, distance, visible) {
    const cur = this.tierOf(id);
    if (cur < 0) return -1;
    const t = tierFor(distance, visible, cur, this.cfg);
    if (t !== cur) { this._leave(id); this._join(id, t); }
    return t;
  }

  /**
   * Run this frame's updates.
   * @param {number} time the game clock (s)
   * @param {number} [budgetMs] ms of the clock the far tiers may use (default: no limit)
   * @returns {number} updates run
   */
  frame(time, budgetMs = Infinity) {
    const st = this.stats, cfg = this.cfg;
    // (the first frame: what was added before it counts its time from now, not from 0 - the clock may be well on)
    if (this.frames === 0) for (let i = 0; i < this.capacity; i++) if (this._tier[i] >= 0) this._last[i] = time;
    this.time = time;
    this.frames++;
    const t0 = this.clock();
    let ran = 0, deferred = 0, overdue = 0;
    for (let tier = 0; tier < 4; tier++) {
      st.ranTier[tier] = 0;
      const n = this._count[tier], k = everyOf(cfg, tier);
      if (n === 0 || !(k > 0)) { this._credit[tier] = 0; continue; }
      // this frame's share of the tier: n / k, the fraction carried (never more than the whole tier at once)
      const credit = Math.min(n, this._credit[tier] + n / k);
      const due = Math.floor(credit + 1e-9);
      const list = this._list[tier];
      let done = 0;
      while (done < due) {
        if (this._count[tier] === 0) break;                     // (an update removed the rest of its tier)
        if (this._cursor[tier] >= this._count[tier]) this._cursor[tier] = 0;
        const id = list[this._cursor[tier]];
        // (already run this frame - re-tiered by an update into a tier still to come - or added during it: its turn is taken)
        if (this._lastFrame[id] === this.frames) { this._cursor[tier]++; done++; continue; }
        if (tier > 0 && this.clock() - t0 >= budgetMs) {
          // over budget: the rest of the tier waits, except the head when it has waited too long (one a tier a frame)
          if (this.frames - this._lastFrame[id] >= k * cfg.starve) { this._run(id, time); this._cursor[tier]++; done++; overdue++; st.ranTier[tier]++; }
          deferred += due - done;
          break;
        }
        this._run(id, time);
        this._cursor[tier]++;
        done++;
        st.ranTier[tier]++;
      }
      ran += st.ranTier[tier];                                  // (run, not turns taken: a skipped one is not counted)
      this._credit[tier] = credit - done;
    }
    const ms = this.clock() - t0;
    st.ran = ran; st.deferred = deferred; st.overdue = overdue; st.ms = ms; st.budgetMs = budgetMs;
    st.totalRan += ran; st.totalDeferred += deferred;
    if (ms > st.worstMs) st.worstMs = ms;
    for (let i = 0; i < 4; i++) st.perTier[i] = this._count[i];
    return ran;
  }

  /** Run `id`'s update with the time since its own last one. */
  _run(id, time) {
    const dt = time - this._last[id];
    this._last[id] = time;
    this._lastFrame[id] = this.frames;
    this._fn[id](dt, this._ctx[id], id);
  }

  /** Append `id` to `tier`'s list (it waits a full round there; near runs every frame anyway). */
  _join(id, tier) {
    const t = tier < 0 ? 0 : tier > 3 ? 3 : tier | 0;
    this._list[t][this._count[t]++] = id;
    this._tier[id] = t;
  }

  /** Take `id` out of its tier's list, keeping the others' order (so the round-robin skips no one). */
  _leave(id) {
    const t = this._tier[id], list = this._list[t], n = this._count[t];
    let i = 0;
    while (i < n && list[i] !== id) i++;
    if (i === n) return;
    list.copyWithin(i, i + 1, n);
    this._count[t] = n - 1;
    if (i < this._cursor[t]) this._cursor[t]--;
    if (this._credit[t] > n - 1) this._credit[t] = Math.max(0, n - 1);
    this._tier[id] = -1;
  }
}
