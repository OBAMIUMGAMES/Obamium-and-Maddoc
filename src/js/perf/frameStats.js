/**
 * FRAME STATISTICS: frame intervals and the main thread's time per frame, kept in fixed buffers (no allocation per
 * frame), summarised as mean, percentiles, worst, stalls and late frames (the PERF overlay and the benchmark route).
 *
 * Pure (tests/unit/perf/frame-stats.test.mjs).
 */

/** The p-th percentile (0..1) of the first `n` values of `a`, nearest rank, using `scratch` to sort. */
export function percentile(a, n, p, scratch) {
  if (!n) return 0;
  const s = scratch && scratch.length >= n ? scratch : new Float32Array(n);
  for (let i = 0; i < n; i++) s[i] = a[i];
  const v = s.subarray(0, n).sort();
  return v[Math.min(n - 1, Math.max(0, Math.ceil(p * n) - 1))];
}

export class FrameStats {
  /**
   * @param {number} [size] how many frames it keeps (the newest)
   * @param {number} [stall] a frame this long or longer is a stall (ms)
   */
  constructor(size = 600, stall = 50) {
    this.size = size; this.stallMs = stall;
    this.iv = new Float32Array(size);   // frame intervals (ms)
    this.cpu = new Float32Array(size);  // main-thread time of the frame (ms)
    this.lateFlags = new Uint8Array(size);
    this.scratch = new Float32Array(size);
    this.n = 0; this.i = 0;
  }

  clear() { this.n = 0; this.i = 0; }

  /**
   * One frame.
   * @param {number} ms its interval (since the last frame drawn)
   * @param {number} cpu the main thread's time spent on it
   * @param {boolean} late whether it missed the paced interval
   */
  add(ms, cpu, late) {
    if (!(ms > 0)) return;
    this.iv[this.i] = ms; this.cpu[this.i] = cpu > 0 ? cpu : 0; this.lateFlags[this.i] = late ? 1 : 0;
    this.i = (this.i + 1) % this.size; this.n = Math.min(this.n + 1, this.size);
  }

  /**
   * The summary of the frames kept: frames, seconds, fps (frames / time), mean ms, p50, p95, p99, worst, stalls (frames of
   * `stall` ms or more), late (share of late frames), cpu (mean), cpu95.
   */
  summary() {
    const n = this.n;
    if (!n) return { frames: 0, seconds: 0, fps: 0, mean: 0, p50: 0, p95: 0, p99: 0, worst: 0, stalls: 0, late: 0, cpu: 0, cpu95: 0 };
    let sum = 0, worst = 0, stalls = 0, late = 0, cpu = 0;
    for (let k = 0; k < n; k++) {
      const v = this.iv[k];
      sum += v; if (v > worst) worst = v; if (v >= this.stallMs) stalls++;
      late += this.lateFlags[k]; cpu += this.cpu[k];
    }
    return {
      frames: n, seconds: sum / 1000, fps: n * 1000 / sum, mean: sum / n,
      p50: percentile(this.iv, n, 0.5, this.scratch), p95: percentile(this.iv, n, 0.95, this.scratch),
      p99: percentile(this.iv, n, 0.99, this.scratch), worst, stalls, late: late / n,
      cpu: cpu / n, cpu95: percentile(this.cpu, n, 0.95, this.scratch),
    };
  }
}

/**
 * Where the time goes, from what the main thread can see: 'cpu' when the main thread's own time per frame takes most
 * of the paced interval, 'gpu' when frames are late although the main thread is not (the GPU, the driver or the
 * compositor holds the frame), 'ok' otherwise. A heuristic for the overlay, not a measurement of the GPU.
 * @param {{late:number, cpu:number, cpu95:number}} s a summary
 * @param {number} interval the paced frame interval (ms)
 * @param {{cpuShare?:number, late?:number}} [o] thresholds
 */
export function boundBy(s, interval, { cpuShare = 0.75, late = 0.05 } = {}) {
  if (s.cpu95 >= interval * cpuShare) return 'cpu';
  if (s.late > late) return 'gpu';
  return 'ok';
}
