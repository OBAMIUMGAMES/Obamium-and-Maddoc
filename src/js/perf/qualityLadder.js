/**
 * THE QUALITY LADDER: what the game gives up, one rung at a time, when frames miss the paced rate, and takes back
 * when they have not missed for a while (the performance overhaul; CONFIG.perf.ladder).
 *
 * The rungs are in the owner's order: shadows, distant vegetation, optional effects, levels of detail, waterfall
 * particles, shader quality, resolution (two rungs), and last the frame-rate target (`RUNGS`). Rung n means the first
 * n reductions are in force.
 *
 * The decision is made per window of rendered frames (`window` s): a frame is late when it lasted longer than the
 * paced interval plus half a refresh (it missed a vsync). More than `down` of a window late steps one rung down. A
 * step back up needs `hold` s in a row of windows with at most `ok` late; a step down that follows a step up within
 * `relapse` s doubles that hold (to `holdMax`), so a level the phone cannot keep is not tried again and again (no
 * oscillation). `grace(s)` ignores frames for a while (after a teleport, entering the world, a resume, a mode change):
 * those frames are not the scene's cost.
 *
 * Pure: time is the sum of the frames it is given (tests/unit/perf/quality-ladder.test.mjs).
 */

/** The reductions, in order. */
export const RUNGS = ['shadows', 'vegetation', 'effects', 'lod', 'falls', 'shader', 'resolution', 'resolution2', 'framerate'];

/** The defaults (CONFIG.perf.ladder overrides them). */
export const LADDER_DEFAULTS = { window: 2, down: 0.12, ok: 0.02, hold: 12, holdMax: 120, relapse: 10, grace: 2 };

export class QualityLadder {
  /**
   * @param {object} [cfg] CONFIG.perf.ladder ({window, down, ok, hold, holdMax, relapse, grace})
   * @param {number} [top] the highest rung it may reach (RUNGS.length)
   * @param {number} [start] the rung it starts on and goes back to on `reset` (perf/deviceClass.js: the device's class, or
   *   the rung last held steady on this phone); it still climbs above it when frames allow
   */
  constructor(cfg = {}, top = RUNGS.length, start = 0) {
    this.cfg = { ...LADDER_DEFAULTS, ...cfg };
    this.top = top;
    this.start = Math.max(0, Math.min(top, start | 0));
    this.level = this.start;
    this.frozen = false;          // held where it is (the benchmark)
    this.t = 0;                   // time (s) it has counted
    this.hold = this.cfg.hold;
    this.lastUp = -Infinity;
    this.lastChange = 0;
    this.changes = 0;
    this._grace = 0;
    this._win = 0; this._frames = 0; this._late = 0;
    this._okFor = 0;
    this.lastLate = 0;            // the last full window's late share (the overlay)
    this.lastMean = 0;            // the last full window's mean frame time, s (perfManager's drop)
    this.windows = 0;             // full windows counted
  }

  /** Ignore the frames of the next `s` seconds (default CONFIG's grace). */
  grace(s = this.cfg.grace) { this._grace = Math.max(this._grace, s); this._win = 0; this._frames = 0; this._late = 0; }

  /** Back to the starting rung (a new mode, a new place), the hold as at the start. */
  reset() { this.level = this.start; this.hold = this.cfg.hold; this._okFor = 0; this.lastUp = -Infinity; this.grace(); }

  /** Whether rung `name` is in force. */
  has(name) { const i = RUNGS.indexOf(name); return i >= 0 && this.level > i; }

  /**
   * A frame was drawn. Returns +1 when the ladder stepped down a rung (less quality), -1 when it stepped back up,
   * 0 otherwise.
   * @param {number} seconds how long the frame lasted (since the last one drawn)
   * @param {boolean} late whether it missed the paced interval
   */
  frame(seconds, late) {
    if (!(seconds > 0)) return 0;
    this.t += seconds;
    if (this._grace > 0) { this._grace -= seconds; return 0; }
    if (this.frozen) return 0;
    this._win += Math.min(seconds, this.cfg.window);   // (a long hitch counts as one late frame, not a whole window)
    this._frames++;
    if (late) this._late++;
    if (this._win < this.cfg.window - 1e-6) return 0;  // (sums of frame times drift below a round number)
    const share = this._late / this._frames;
    this.lastLate = share;
    this.lastMean = this._win / this._frames;
    this.windows++;
    const span = this._win;
    this._win = 0; this._frames = 0; this._late = 0;
    if (share > this.cfg.down) {
      this._okFor = 0;
      if (this.level >= this.top) return 0;
      // a relapse: the rung just taken back could not be kept; wait longer before the next try
      if (this.t - this.lastUp < this.cfg.relapse) this.hold = Math.min(this.cfg.holdMax, this.hold * 2);
      this.level++; this.changes++; this.lastChange = this.t;
      return 1;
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
