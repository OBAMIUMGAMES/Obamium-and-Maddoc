/**
 * THE QUALITY LADDER: what the game gives up, one rung at a time, when frames miss the paced rate, and takes back
 * when they have not missed for a while (the performance overhaul; CONFIG.perf.ladder).
 *
 * The rungs are in the owner's order: shadows, distant vegetation, optional effects, levels of detail, waterfall
 * particles, shader quality, resolution (three rungs: 0.85, 0.72 and 0.6 of the full-quality drawing buffer's sides,
 * perf/resolution.js), and last the frame-rate target (`RUNGS`). Rung n means the first n reductions are in force.
 *
 * The decision is made per window of rendered frames (`window` s): a frame is late when it lasted longer than the
 * paced interval plus half a refresh (it missed a vsync). More than `down` of a window late steps one rung down, and
 * one more for each multiple of the paced interval in `leap` that more than half of the window's frames lasted (their
 * median was at least that long): a device far too slow for full quality settles in a few windows, not one rung a
 * window (the performance-regression report's tablet, 140 ms frames against 25 ms: three rungs a window). A few long
 * hitches never leap, since most of the window's frames were short. A
 * step back up needs `hold` s in a row of windows with at most `ok` late; a step down that follows a step up within
 * `relapse` s doubles that hold (to `holdMax`), so a level the phone cannot keep is not tried again and again (no
 * oscillation). `grace(s)` ignores frames for a while (after a teleport, entering the world, a resume, a mode change):
 * those frames are not the scene's cost.
 *
 * Pure: time is the sum of the frames it is given (tests/unit/perf/quality-ladder.test.mjs).
 */

/** The reductions, in order. */
export const RUNGS = ['shadows', 'vegetation', 'effects', 'lod', 'falls', 'shader', 'resolution', 'resolution2', 'resolution3', 'framerate'];

/** The defaults (CONFIG.perf.ladder overrides them). */
export const LADDER_DEFAULTS = { window: 2, down: 0.12, ok: 0.02, hold: 12, holdMax: 120, relapse: 10, grace: 2, leap: [2, 3] };

export class QualityLadder {
  /**
   * @param {object} [cfg] CONFIG.perf.ladder ({window, down, ok, hold, holdMax, relapse, grace, leap})
   * @param {number} [top] the highest rung it may reach (RUNGS.length)
   */
  constructor(cfg = {}, top = RUNGS.length) {
    this.cfg = { ...LADDER_DEFAULTS, ...cfg };
    this.top = top;
    this.level = 0;
    this.frozen = false;          // held where it is (the benchmark)
    this.t = 0;                   // time (s) it has counted
    this.hold = this.cfg.hold;
    this.lastUp = -Infinity;
    this.lastChange = 0;
    this.changes = 0;
    this._grace = 0;
    this._win = 0; this._frames = 0; this._late = 0;
    this._over = new Array(this.cfg.leap.length).fill(0);   // the window's frames at least leap[k] intervals long
    this._okFor = 0;
    this.lastLate = 0;            // the last full window's late share (the overlay)
  }

  /** Ignore the frames of the next `s` seconds (default CONFIG's grace). */
  grace(s = this.cfg.grace) { this._grace = Math.max(this._grace, s); this._win = 0; this._frames = 0; this._late = 0; this._over.fill(0); }

  /** Back to the top rung (a new mode, a new place): everything allowed again, the hold as at the start. */
  reset() { this.level = 0; this.hold = this.cfg.hold; this._okFor = 0; this.lastUp = -Infinity; this.grace(); }

  /** Whether rung `name` is in force. */
  has(name) { const i = RUNGS.indexOf(name); return i >= 0 && this.level > i; }

  /**
   * A frame was drawn. Returns how many rungs the ladder stepped down (less quality: 1, or more when most of the
   * window's frames lasted `leap` intervals), -1 when it stepped back up, 0 otherwise.
   * @param {number} seconds how long the frame lasted (since the last one drawn)
   * @param {boolean} late whether it missed the paced interval
   * @param {number} [interval] the paced interval (s); without it a window steps one rung at most
   */
  frame(seconds, late, interval = 0) {
    if (!(seconds > 0)) return 0;
    this.t += seconds;
    if (this._grace > 0) { this._grace -= seconds; return 0; }
    if (this.frozen) return 0;
    this._win += Math.min(seconds, this.cfg.window);   // (a long hitch counts as one late frame, not a whole window)
    this._frames++;
    if (late) this._late++;
    if (interval > 0) for (let k = 0; k < this._over.length; k++) if (seconds >= this.cfg.leap[k] * interval) this._over[k]++;
    if (this._win < this.cfg.window - 1e-6) return 0;  // (sums of frame times drift below a round number)
    const share = this._late / this._frames;
    this.lastLate = share;
    const span = this._win;
    let steps = 1;
    for (let k = 0; k < this._over.length; k++) if (this._over[k] * 2 > this._frames) steps++;
    this._win = 0; this._frames = 0; this._late = 0; this._over.fill(0);
    if (share > this.cfg.down) {
      this._okFor = 0;
      if (this.level >= this.top) return 0;
      // a relapse: the rung just taken back could not be kept; wait longer before the next try
      if (this.t - this.lastUp < this.cfg.relapse) this.hold = Math.min(this.cfg.holdMax, this.hold * 2);
      steps = Math.min(steps, this.top - this.level);
      this.level += steps; this.changes++; this.lastChange = this.t;
      return steps;
    }
    if (share <= this.cfg.ok) this._okFor += span; else this._okFor = 0;
    if (this.level > 0 && this._okFor >= this.hold) {
      this._okFor = 0;
      this.level--; this.changes++; this.lastChange = this.t; this.lastUp = this.t;
      return -1;
    }
    return 0;
  }
}
