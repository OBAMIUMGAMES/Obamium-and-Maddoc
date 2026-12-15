/**
 * THE DIAGNOSTIC COUNTERS (Stage 0 plan §3.4, production/polish/ta-koro-stage0-engine-fixes-2026-12-14.md). Everything
 * here is installed only while its switch is on. Nothing patches three or WebGL2RenderingContext.prototype.
 *
 * - countGlCalls: counting wrappers put on the renderer's context instance as own properties. This is the mechanism
 *   capAnisotropy already ships for texParameterf (anisoCap.js), and its undo removes exactly what it added.
 * - CounterWindow: what plain integer counters (resize, realloc, applyLevels, tiles, the GL counts) grew over the
 *   last n seconds, sampled at overlay time.
 * - LongTaskRing, StallRing, matchStalls: long-task entries and long frames in fixed typed-array rings. Matching is
 *   done at overlay time, because a long task's entry arrives after the task: a stall with an overlapping long task
 *   is main-thread work, one without points off the main thread.
 * - observeLongTasks: the PerformanceObserver (injected) that feeds the rings.
 *
 * Pure: the context, the observer constructor and the times are passed in (tests/unit/perf/diag-counters.test.mjs,
 * long-tasks.test.mjs). Main thread only.
 */

/** The context methods counted by default (mirrors CONFIG.perf.diag.counters.gl). */
export const GL_COUNTED = Object.freeze(['createFramebuffer', 'createRenderbuffer', 'renderbufferStorage', 'renderbufferStorageMultisample', 'createTexture', 'createBuffer', 'linkProgram']);
/** Never wrapped: the anisotropy cap's own method (anisoCap.js) stays one wrapper deep. */
const NEVER = new Set(['texParameterf']);
const COUNTING = Symbol('diag.counting');

/**
 * Plain counters at 0 for `names`. Increment them where the thing happens; a CounterWindow samples them.
 * @param {string[]} names
 * @example const diagCounts = createCounts(['resize', 'realloc', 'applyLevels', ...GL_COUNTED]); diagCounts.resize++;
 */
export function createCounts(names) {
  const c = {};
  for (const n of names) c[n] = 0;
  return c;
}

/**
 * Count calls to `names` on the context instance `gl`. The wrappers are own properties that call the method found
 * before them with `orig.apply(this, arguments)`, so overloads chosen by argument count pass through untouched.
 * Skipped: a name the context lacks, texParameterf, and a method already counted (a second install adds nothing).
 * @param {object} gl renderer.getContext()
 * @param {string[]} names e.g. GL_COUNTED
 * @param {Object<string, number>} counts incremented per call (a missing entry starts at 0)
 * @returns {() => void} undo: deletes the wrappers of inherited methods and puts back the context's own methods. It
 *   is idempotent, and leaves a method alone if something else has wrapped it since.
 * @example const undo = countGlCalls(renderer.getContext(), CONFIG.perf.diag.counters.gl, diagCounts); ... undo();
 */
export function countGlCalls(gl, names, counts) {
  const done = [];
  for (const name of names) {
    if (NEVER.has(name)) continue;
    const orig = gl[name];
    if (typeof orig !== 'function' || orig[COUNTING]) continue;
    const own = Object.prototype.hasOwnProperty.call(gl, name);
    if (typeof counts[name] !== 'number') counts[name] = 0;
    const wrap = function () { counts[name]++; return orig.apply(this, arguments); };
    wrap[COUNTING] = true;
    gl[name] = wrap;
    done.push({ name, own, orig, wrap });
  }
  let undone = false;
  return () => {
    if (undone) return;
    undone = true;
    for (let i = done.length - 1; i >= 0; i--) {
      const { name, own, orig, wrap } = done[i];
      if (gl[name] !== wrap) continue;
      if (own) gl[name] = orig; else delete gl[name];
    }
  };
}

/**
 * Totals of plain counters sampled over time, and what they grew over the last `window` seconds. The ring is fixed
 * (Float64Array); sampling allocates nothing.
 * @example const win = new CounterWindow(Object.keys(diagCounts), { window: CONFIG.perf.diag.counters.window });
 *   win.sample(diagCounts, now / 1000);   // at overlay time (2 Hz)
 *   `resize ${win.delta('resize')} (${win.total('resize')})`;
 */
export class CounterWindow {
  /**
   * @param {string[]} names the counters sampled
   * @param {{window?:number, slots?:number}} [o] `window`: seconds; `slots`: samples kept (64 at 2 Hz: 32 s)
   */
  constructor(names, { window = 10, slots = 64 } = {}) {
    this.names = names.slice();
    this.window = window;
    this.slots = slots;
    this.t = new Float64Array(slots);
    this.v = new Float64Array(slots * this.names.length);
    this.n = 0; this.i = 0;
  }

  /** Record the counters' values at `t` seconds (non-decreasing). */
  sample(counts, t) {
    const k = this.i, N = this.names.length;
    this.t[k] = t;
    for (let j = 0; j < N; j++) this.v[k * N + j] = +counts[this.names[j]] || 0;
    this.i = (k + 1) % this.slots;
    if (this.n < this.slots) this.n++;
  }

  // the slot of the k-th oldest sample held
  _slot(k) { return (this.i - this.n + k + this.slots) % this.slots; }

  /** The latest sampled value of `name` (0 before any sample or for an unknown name). */
  total(name) {
    const j = this.names.indexOf(name);
    if (j < 0 || !this.n) return 0;
    return this.v[this._slot(this.n - 1) * this.names.length + j];
  }

  /**
   * How much `name` grew over the last `window` seconds before the latest sample, measured from the newest sample at
   * or before that time. With a shorter history, it is measured from the oldest sample held.
   */
  delta(name) {
    const j = this.names.indexOf(name);
    if (j < 0 || !this.n) return 0;
    const N = this.names.length, last = this._slot(this.n - 1), from = this.t[last] - this.window;
    let base = this._slot(0);
    for (let k = this.n - 1; k >= 0; k--) { const s = this._slot(k); if (this.t[s] <= from) { base = s; break; } }
    return this.v[last * N + j] - this.v[base * N + j];
  }
}

/** Time intervals [t0, t1] (ms) in a fixed ring: the newest `size` kept, the oldest overwritten. */
class IntervalRing {
  constructor(size = 256) {
    this.size = size;
    this.t0 = new Float64Array(size);
    this.t1 = new Float64Array(size);
    this.n = 0; this.i = 0;
    /** Entries ever pushed (the ring holds the last `size`). */
    this.pushed = 0;
  }
  /** Entries held. */
  get count() { return this.n; }
  _add(a, b) {
    const k = this.i;
    this.t0[k] = a; this.t1[k] = b;
    this.i = (k + 1) % this.size;
    if (this.n < this.size) this.n++;
    this.pushed++;
    return k;
  }
  _slot(k) { return (this.i - this.n + k + this.size) % this.size; }
  /** The start of the k-th oldest entry held (0: the oldest). */
  startAt(k) { return this.t0[this._slot(k)]; }
  /** The end of the k-th oldest entry held. */
  endAt(k) { return this.t1[this._slot(k)]; }
  /**
   * Whether any entry held overlaps (a, b). Touching does not count: a task that ends as a frame begins did not
   * delay it.
   */
  overlaps(a, b) {
    for (let k = 0; k < this.n; k++) if (this.t0[k] < b && this.t1[k] > a) return true;
    return false;
  }
  /** Forget every entry. */
  clear() { this.n = 0; this.i = 0; }
}

/**
 * Long tasks (or long animation frames) as [start, start + duration], with LoAF's blockingDuration alongside.
 * @example const tasks = new LongTaskRing(CONFIG.perf.diag.longTasks.ring); tasks.push(e.startTime, e.duration);
 */
export class LongTaskRing extends IntervalRing {
  constructor(size = 256) { super(size); this.blocking = new Float64Array(size); }
  /** One entry: `start` and `duration` ms, and LoAF's `blocking` ms (0 for a long task). */
  push(start, duration, blocking = 0) { this.blocking[this._add(start, start + duration)] = blocking; }
  /** The duration of the k-th oldest entry held. */
  durationAt(k) { const s = this._slot(k); return this.t1[s] - this.t0[s]; }
  /** The blocking duration of the k-th oldest entry held (LoAF). */
  blockingAt(k) { return this.blocking[this._slot(k)]; }
  /** The longest entry held that ended at or after `since` (0: none). */
  maxDuration(since = -Infinity) {
    let m = 0;
    for (let k = 0; k < this.n; k++) if (this.t1[k] >= since && this.t1[k] - this.t0[k] > m) m = this.t1[k] - this.t0[k];
    return m;
  }
  /** How many entries held ended at or after `since`. */
  countSince(since) {
    let c = 0;
    for (let k = 0; k < this.n; k++) if (this.t1[k] >= since) c++;
    return c;
  }
}

/**
 * Long frames as [now - ms, now], on the same clock as the long-task entries (performance.now and the rAF stamp).
 * @example if (__DIAG__ && D.measure && ms >= stallMs) stalls.push(now - ms, now);
 */
export class StallRing extends IntervalRing {
  /** One stall, `t0` to `t1` ms. */
  push(t0, t1) { this._add(t0, t1); }
}

/**
 * Split the stalls that ended at or after `since` into those with an overlapping long task (main-thread work) and
 * those without (off the main thread: the GPU process, the compositor, pacing). This is done at overlay time, so a
 * task delivered after its stall still counts. Nothing is allocated when `out` is given.
 * @param {StallRing} stalls
 * @param {LongTaskRing} tasks
 * @param {number} [since] ms
 * @param {{stalls:number, main:number, offMain:number}} [out]
 * @example const m = matchStalls(stalls, tasks, now - 10000, scratch); // `stalls ${m.stalls}: ${m.main} main / ${m.offMain} off-main`
 */
export function matchStalls(stalls, tasks, since = -Infinity, out = { stalls: 0, main: 0, offMain: 0 }) {
  out.stalls = 0; out.main = 0; out.offMain = 0;
  for (let k = 0; k < stalls.n; k++) {
    if (stalls.t1[k] < since) continue;
    out.stalls++;
    if (tasks.overlaps(stalls.t0[k], stalls.t1[k])) out.main++; else out.offMain++;
  }
  return out;
}

/**
 * Observe long tasks into `ring`, and long animation frames into `loafRing` where the browser lists the type.
 * @param {Function|undefined} PO the PerformanceObserver constructor (globalThis.PerformanceObserver)
 * @param {LongTaskRing} ring
 * @param {LongTaskRing|null} [loafRing]
 * @returns {(() => void)|null} stop: disconnects every observer made; null when nothing could be observed
 * @example const stop = observeLongTasks(globalThis.PerformanceObserver, tasks, cfg.longTasks.loaf ? loafs : null);
 */
export function observeLongTasks(PO, ring, loafRing = null) {
  if (typeof PO !== 'function') return null;
  const types = PO.supportedEntryTypes || [];
  const made = [];
  const watch = (type, into) => {
    const o = new PO((list) => { for (const e of list.getEntries()) into.push(e.startTime, e.duration, e.blockingDuration || 0); });
    try { o.observe({ type }); made.push(o); } catch (_) { /* (the type is not supported here) */ }
  };
  if (!types.length || types.includes('longtask')) watch('longtask', ring);
  if (loafRing && types.includes('long-animation-frame')) watch('long-animation-frame', loafRing);
  if (!made.length) return null;
  return () => { for (const o of made) o.disconnect(); made.length = 0; };
}
