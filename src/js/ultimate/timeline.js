/**
 * CINEMATIC TIMELINE (design/ultimates.md). An ultimate's sequence as data: a list of events, each fired
 * exactly once when its trigger comes due, some lasting a while (`dur`) and updated every frame until they
 * end. No three.js, no DOM: pure scheduling, unit-tested in tests/unit/ultimate/timeline.test.mjs.
 *
 * Triggers (`at`):
 *   1.25                          seconds of the cinematic's own (real) clock since activation
 *   { marker: 'impact', offset }  the attacker's animation clock reaching a named marker (+ offset s)
 *   { progress: 0.5, offset }     a fraction of the animation (its `end` marker)
 *   { after: 'flash', offset }    `offset` s after the event with id 'flash' fired (independent scenes
 *                                 chain this way once the attack's animation is over)
 *   { animEnd: true, offset }     the animation has finished (the attacker left the ultimate's state)
 *
 * Animation triggers never trap the sequence: if the state ends early, a marker counts as reached when the
 * animation ends; if the animation clock stops advancing for `stallAfter` s, every marker counts as reached.
 */

/**
 * @typedef {object} TimelineEvent
 * @property {string} [id]       label other events can chain from
 * @property {number|object} at  trigger (see above)
 * @property {string} type       handler name (the ultimate system's event types)
 * @property {number} [dur]      seconds the event lasts (updated with its progress 0..1 meanwhile)
 */

/** Clock comparisons tolerate float accumulation (60 x 1/60 s sums to 0.99999...). */
const EPS = 1e-6;

/** One running sequence. */
export class CinematicTimeline {
  /**
   * @param {TimelineEvent[]} events in authoring order (events due on the same frame fire in this order)
   * @param {{markers?:Object<string,number>, stallAfter?:number}} [opts] animation markers (clock s);
   *   how long past a marker's expected time a stalled animation is waited for
   */
  constructor(events, opts = {}) {
    this.events = (events || []).map((ev, index) => ({ ev, index, fired: false, firedAt: -1, running: false, startT: 0, k: 0 }));
    this.markers = { ...(opts.markers || {}) };
    this.stallAfter = opts.stallAfter ?? 1.5;
    this.t = 0;              // real seconds since the start
    this.animT = 0;          // the attacker's animation clock (s)
    this.lastAdvanceT = 0;   // real time the animation clock last moved (stall detection)
    this.animEnded = false;
    this.animEndAt = -1;
    this.markerAt = {};      // marker -> real time it was reached
    this.firedIds = {};      // event id -> real time it fired
    this.done = false;
  }

  /** Seconds the named marker sits at on the animation clock (undefined if unknown). */
  markerTime(name) {
    if (name === 'end' && this.markers.end === undefined) return undefined;
    return this.markers[name];
  }

  /** Real time the marker was reached, or -1 (reached = the clock passed it, the animation ended, or it stalled). */
  reached(name) {
    if (this.markerAt[name] !== undefined) return this.markerAt[name];
    const m = this.markerTime(name);
    if (m === undefined) return this.animEnded ? this.animEndAt : -1;
    if (this.animT >= m - EPS || this.animEnded) { this.markerAt[name] = this.t; return this.t; }
    // a stalled animation (its clock stopped advancing for `stallAfter` s), or absurdly late: reached anyway
    if (this.t - this.lastAdvanceT >= this.stallAfter || this.t >= m * 4 + 5) { this.markerAt[name] = this.t; return this.t; }
    return -1;
  }

  /** The real time an event's trigger came due, or -1 if it has not. */
  dueAt(at) {
    if (typeof at === 'number') return this.t >= at - EPS ? at : -1;
    if (!at || typeof at !== 'object') return this.t; // no trigger: at once
    const off = at.offset || 0;
    let base = -1;
    if (at.marker !== undefined) base = this.reached(at.marker);
    else if (at.progress !== undefined) {
      const end = this.markers.end;
      const name = `@progress:${at.progress}`;
      if (end !== undefined && this.markers[name] === undefined) this.markers[name] = end * at.progress;
      base = end === undefined ? (this.animEnded ? this.animEndAt : -1) : this.reached(name);
    } else if (at.after !== undefined) base = this.firedIds[at.after] ?? -1;
    else if (at.animEnd) base = this.animEnded ? this.animEndAt : -1;
    else base = 0;
    if (base < 0) return -1;
    return this.t >= base + off - EPS ? base + off : -1;
  }

  /**
   * Advance one frame.
   * @param {number} dt real seconds
   * @param {{time:number, active:boolean, held?:boolean}} anim the attacker's animation clock, whether its state still
   *   plays, and whether the cinematic is holding it on purpose (not a stall)
   * @returns {{started:object[], updated:object[], ended:object[]}} entries `{ev, index, k}` - events that
   *   fired this frame (in order), running events and their progress, events that just finished
   */
  step(dt, anim = { time: 0, active: false }) {
    this.t += dt;
    this.observe(anim);
    const started = this.fireDue();
    const updated = [], ended = [];
    for (const e of this.events) {
      if (!e.running) continue;
      e.k = Math.min(1, (this.t - e.startT) / e.ev.dur);
      if (e.k >= 1 - EPS) { e.running = false; ended.push(e); } else updated.push(e);
    }
    this.done = this.events.every((e) => e.fired && !e.running);
    return { started, updated, ended };
  }

  /**
   * Fire, without moving the clock, the events that came due since the last call - the second half of a
   * frame: the attacker has just moved, and a marker his clock crossed this frame fires this frame.
   * Running events are not updated here. Returns the started entries.
   */
  fire(anim) {
    this.observe(anim);
    const started = this.fireDue();
    for (const e of started) if (e.running) e.k = 0;
    this.done = this.events.every((e) => e.fired && !e.running);
    return started;
  }

  /** Take in the animation clock (stall detection, the end of the move). */
  observe(anim = { time: 0, active: false }) {
    const at = anim.time || 0;
    // a clock the cinematic holds on purpose (animation speed ~0, a hit-stop) is not a stalled one
    if (at > this.animT + 1e-6 || anim.held) this.lastAdvanceT = this.t;
    this.animT = at;
    if (!anim.active && !this.animEnded) { this.animEnded = true; this.animEndAt = this.t; }
  }

  /** Start every event now due (chains resolve in the same call), in authoring order. */
  fireDue() {
    const started = [];
    for (let pass = 0, more = true; more && pass < 32; pass++) {
      more = false;
      for (const e of this.events) {
        if (e.fired) continue;
        const due = this.dueAt(e.ev.at);
        if (due < 0) continue;
        e.fired = true;
        e.firedAt = this.t;
        if (e.ev.id) this.firedIds[e.ev.id] = this.t;
        started.push(e);
        if (e.ev.dur > 0) { e.running = true; e.startT = this.t; e.k = 0; }
        more = true;
      }
    }
    return started;
  }

  /** Events still waiting (ids or types) - diagnostics. */
  pending() { return this.events.filter((e) => !e.fired).map((e) => e.ev.id || e.ev.type); }
}
