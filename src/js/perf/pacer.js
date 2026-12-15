/**
 * FRAME PACING on whole display refreshes (the performance overhaul, design/mata-nui/MATA_NUI_PERFORMANCE_OVERHAUL.md).
 *
 * The browser calls requestAnimationFrame once per display refresh (vsync). A frame rate below the display's is only
 * smooth when every frame lasts the same whole number of refreshes: 30 FPS on a 60 Hz display (every 2nd), 40 FPS on
 * a 120 Hz one (every 3rd). 40 FPS on 60 Hz would alternate 16.7 and 33.3 ms frames and judder, so a wanted rate is
 * turned into the nearest even divisor of the display's rate (`paceRate`).
 *
 * The pacer is fed every callback's time stamp. It learns the display's refresh interval from them (the shortest
 * intervals seen, snapped to a common panel rate) unless the host told it (Android: Display.getRefreshRate()), and
 * says whether this callback should run a frame: at least the paced interval, less half a refresh of slack for the
 * time stamps' jitter, since the last frame that ran.
 *
 * Pure arithmetic: no clock of its own, no DOM (tests/unit/perf/pacer.test.mjs).
 */

/** Panel refresh rates an estimate snaps to (Hz). */
export const PANEL_RATES = [24, 30, 48, 50, 60, 72, 75, 90, 96, 100, 120, 144, 165, 240];

/** The lowest refresh rate the estimate takes from the callbacks (Hz); the host's word is taken whatever it is. */
export const MIN_HZ = 47;

/**
 * The k-th smallest of a[0..n) (0-based), in place (the order of a is changed), no allocation: quickselect.
 * @param {Float32Array|number[]} a
 * @param {number} n
 * @param {number} k
 */
export function selectK(a, n, k) {
  let lo = 0, hi = n - 1;
  while (lo < hi) {
    const pivot = a[(lo + hi) >> 1];
    let i = lo, j = hi;
    while (i <= j) {
      while (a[i] < pivot) i++;
      while (a[j] > pivot) j--;
      if (i <= j) { const t = a[i]; a[i] = a[j]; a[j] = t; i++; j--; }
    }
    if (k <= j) hi = j; else if (k >= i) lo = i; else return a[k];
  }
  return a[k];
}

/**
 * The frame rate a display of `hz` can show evenly that comes nearest to `want` without exceeding it by more than
 * `over` (a fraction): `hz / k` for a whole k. `want` 0 or less: every refresh.
 * @param {number} hz the display's refresh rate
 * @param {number} want the frame rate wanted
 * @param {number} [over] how far above `want` a rate may be and still count (0.1: 44 for a wanted 40)
 * @returns {{fps:number, every:number}} the rate and how many refreshes each frame lasts
 */
export function paceRate(hz, want, over = 0.1) {
  if (!(hz > 0)) hz = 60;
  if (!(want > 0) || want >= hz * (1 - 1e-6)) return { fps: hz, every: 1 };
  // the smallest divisor whose rate is not above want (plus the margin)
  let k = Math.max(1, Math.ceil(hz / (want * (1 + over)) - 1e-9));
  return { fps: hz / k, every: k };
}

/** Snap a measured refresh interval (ms) to the nearest common panel rate when within 8 %, else keep it. */
export function snapRate(ms) {
  if (!(ms > 0)) return 60;
  const hz = 1000 / ms;
  let best = hz, err = Infinity;
  for (const r of PANEL_RATES) {
    const e = Math.abs(r - hz) / r;
    if (e < err) { err = e; best = r; }
  }
  return err <= 0.08 ? best : hz;
}

export class FramePacer {
  /**
   * @param {{history?:number}} [o] `history`: how many callback intervals the refresh estimate keeps
   */
  constructor({ history = 240 } = {}) {
    this.iv = new Float32Array(history);
    this.scratch = new Float32Array(history);   // (the estimate's working copy: no allocation per frame)
    this.n = 0; this.i = 0;
    this.lastCallback = 0;
    this.lastRun = 0;
    this.hostHz = 0;          // the host's word for the refresh rate (0: not told)
    this.want = 0;            // the frame rate wanted (0: every refresh)
    this._hz = 60;            // the refresh rate in use
    this._est = 60;           // estimated from the callbacks
    this._every = 1;
    this._fps = 60;
    this.ran = 0;             // frames run
    this.skipped = 0;         // callbacks skipped
  }

  /** The display's refresh rate as the host reports it (Hz; 0: unknown, estimate it from the callbacks). */
  setHostRate(hz) { this.hostHz = hz > 0 ? hz : 0; this._update(); }

  /** The frame rate wanted (0: every refresh). */
  setTarget(fps) { this.want = fps > 0 ? fps : 0; this._update(); }

  /** The display's refresh rate in use (Hz). */
  get refreshRate() { return this._hz; }
  /** One refresh (ms). */
  get vsync() { return 1000 / this._hz; }
  /** The frame rate the pacing gives (Hz). */
  get fps() { return this._fps; }
  /** How many refreshes each frame lasts. */
  get every() { return this._every; }
  /** The paced frame interval (ms). */
  get interval() { return 1000 / this._fps; }
  /**
   * The refresh rate the callbacks themselves show (Hz): the estimate, kept even while the host's word paces.
   * @example `panel host ${pacer.hostRate} · rAF ${(1000 / pacer.callbackMedianMs()).toFixed(1)} (p10 ${pacer.measuredRate})`
   */
  get measuredRate() { return this._est; }
  /** The host's word for the refresh rate (Hz; 0: not told). */
  get hostRate() { return this.hostHz; }

  /**
   * The median of the callback intervals held (ms; 0 before any): unsnapped, for the diag overlay beside the
   * estimate. Allocates nothing: it works in `scratch`, the estimate's own working copy, and leaves the ring as it is.
   * @example const rafHz = 1000 / pacer.callbackMedianMs();   // 90.0 on a 90 Hz panel
   */
  callbackMedianMs() {
    const n = this.n;
    if (n === 0) return 0;
    const a = this.scratch;
    for (let i = 0; i < n; i++) a[i] = this.iv[i];
    const k = (n - 1) >> 1, lo = selectK(a, n, k);
    if (n & 1) return lo;
    let hi = Infinity;                          // (after the select, everything past k is at least a[k])
    for (let i = k + 1; i < n; i++) if (a[i] < hi) hi = a[i];
    return (lo + hi) / 2;
  }

  /** Forget the last frame's time (after a pause or the page coming back): the next callback runs. */
  reset() { this.lastRun = 0; this.lastCallback = 0; }

  /**
   * A requestAnimationFrame callback arrived at `now` (ms). Returns whether a frame should run.
   * @param {number} now the callback's time stamp
   */
  tick(now) {
    if (this.lastCallback) {
      const d = now - this.lastCallback;
      if (d > 2 && d < 100) {
        this.iv[this.i] = d; this.i = (this.i + 1) % this.iv.length; this.n = Math.min(this.n + 1, this.iv.length);
        if ((this.n & 15) === 0 || this.n < 16) this._estimate();
      }
    }
    this.lastCallback = now;
    if (this.lastRun && now - this.lastRun < this.interval - this.vsync * 0.5) { this.skipped++; return false; }
    this.lastRun = now;
    this.ran++;
    return true;
  }

  // the refresh interval: a low percentile of the callback intervals (a skipped callback lasts exactly one refresh;
  // a frame that ran long lasts several), snapped to a panel rate. A reading under MIN_HZ is a game slower than its
  // display, every frame several refreshes long, not a slow display: it is not taken (the estimate stays).
  _estimate() {
    const n = this.n;
    if (n < 8) return;
    const a = this.scratch;
    for (let i = 0; i < n; i++) a[i] = this.iv[i];
    const est = snapRate(selectK(a, n, Math.floor((n - 1) * 0.1)));
    if (est < MIN_HZ) return;
    if (Math.abs(est - this._est) > 0.5) { this._est = est; this._update(); }
  }

  _update() {
    this._hz = this.hostHz || this._est;
    const r = paceRate(this._hz, this.want);
    this._fps = r.fps; this._every = r.every;
  }
}
