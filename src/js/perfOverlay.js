import { FrameStats } from './perf/frameStats.js';

/**
 * DEVELOPER PERFORMANCE OVERLAY (optional; off by default): frames a second, the frame's time, triangles and draw
 * calls, in a corner of the screen, so that performance can be read on the device itself.
 *
 * Turned on and off from the pause menu (PERF) or with F3; the choice is remembered. While it is off it costs
 * nothing: no element exists and nothing is measured.
 *
 * The frame's time is the real time between two frames as the browser gives them (not the game's clamped step):
 * what a player sees. The frames kept (`frames`, the newest) give the mean, the percentiles and the worst; the text is
 * written again every half second of frames.
 * Triangles and draw calls are the renderer's own counters: the main pass, and the sun's shadow pass apart (the
 * renderer's info is reset by hand before each frame, so the shadow pass, which three draws before its own reset, is
 * counted: perf overhaul, audit 02 defect 8).
 *
 * The performance overhaul's lines: percentiles, stalls, the share of late frames (a missed refresh at the paced
 * rate), the main thread's time per frame, the GPU's where the browser can time it, where the time seems to go, the
 * mode and its paced rate, the quality ladder, and the phone's temperature (perf/perfManager.js).
 */

/** The arithmetic, apart from the screen (tested): feed it frame times; it gives a reading every `window` ms. */
export class PerfMeter {
  constructor(window = 500, worstOver = 3000) {
    this.window = window; this.worstOver = worstOver;
    this.sum = 0; this.n = 0; this.worst = []; this.triangles = 0; this.calls = 0;
  }

  /** What the renderer drew this frame. */
  drew(triangles, calls) { this.triangles = triangles; this.calls = calls; }

  /**
   * One frame took `ms`. Returns a reading when a window is full: { fps, ms (mean), worst (ms, over the last
   * `worstOver`), triangles, calls }; otherwise null.
   */
  frame(ms) {
    if (!(ms > 0) || ms > 2000) return null;                       // (the tab was hidden, or the first frame)
    this.sum += ms; this.n++;
    if (this.sum < this.window) return null;
    const mean = this.sum / this.n;
    this.worst.push({ ms: mean, peak: this._peak === undefined ? ms : Math.max(this._peak, ms), span: this.sum });
    let span = 0, keep = this.worst.length;
    for (let i = this.worst.length - 1; i >= 0; i--) { span += this.worst[i].span; if (span > this.worstOver) { keep = this.worst.length - i; break; } }
    this.worst = this.worst.slice(-keep);
    const out = { fps: 1000 / mean, ms: mean, worst: Math.max(...this.worst.map((w) => w.peak)), triangles: this.triangles, calls: this.calls };
    this.sum = 0; this.n = 0; this._peak = undefined;
    return out;
  }

  /** (call before frame(): keeps the longest frame of the window in hand) */
  note(ms) { if (ms > 0 && ms <= 2000) this._peak = this._peak === undefined ? ms : Math.max(this._peak, ms); }
}

const KEY = 'bib.perf';

/**
 * @param {{doc?:Document, store?:Storage|null, renderer?:{info:object, getPixelRatio?:Function, domElement?:HTMLCanvasElement},
 *   lines?:() => string[], frames?:number, stallMs?:number}} o `lines`: more lines for the overlay (the performance
 *   manager's, the island's quality)
 */
export function createPerfOverlay({ doc = document, store = null, renderer = null, lines = null, frames = 300, stallMs = 50 } = {}) {
  let on = false, el = null, nextText = 0, t = 0;
  const stats = new FrameStats(frames, stallMs);
  const main = { calls: 0, triangles: 0 }, shadow = { calls: 0, triangles: 0 };
  const show = () => {
    if (el) return;
    el = doc.createElement('div');
    el.id = 'perf-overlay';
    el.textContent = 'PERF …';
    doc.body.appendChild(el);
  };
  const api = {
    get on() { return on; },
    /** The frames kept (the benchmark reads its own). */
    stats,
    /** Turn it on or off (remembered). Returns whether it is on. */
    set(v) {
      on = !!v;
      try { if (store) store.setItem(KEY, on ? '1' : '0'); } catch (_) { /* storage unavailable */ }
      if (on) { show(); stats.clear(); nextText = 0; } else if (el) { el.remove(); el = null; }
      return on;
    },
    toggle() { return api.set(!on); },
    /**
     * What the frame drew: its main pass and its shadow pass ({calls, triangles}). A frame that did not redraw the
     * shadow map (the ladder's shadow rung: every n-th frame) leaves the last shadow pass shown.
     */
    drew(m, s) {
      if (!on) return;
      main.calls = m.calls; main.triangles = m.triangles;
      if (s.calls) { shadow.calls = s.calls; shadow.triangles = s.triangles; }
    },
    /**
     * A frame was drawn: `ms` since the last one drawn, `cpu` ms of main-thread work on it, `late` whether it missed
     * its paced refresh.
     */
    frame(ms, cpu, late) {
      if (!on) return;
      stats.add(ms, cpu, late);
      t += ms;
      if (t < nextText || !el) return;
      nextText = t + 500;
      const r = stats.summary(), c = renderer && renderer.domElement;
      const pr = renderer && renderer.getPixelRatio ? renderer.getPixelRatio() : 1;
      const k = (v) => `${(v / 1000).toFixed(0)}k`;
      el.textContent = `${r.fps.toFixed(0)} FPS  ${r.mean.toFixed(1)} ms  p95 ${r.p95.toFixed(0)}  p99 ${r.p99.toFixed(0)}  worst ${r.worst.toFixed(0)}  stalls ${r.stalls}  late ${(r.late * 100).toFixed(0)}%\n`
        + `CPU ${r.cpu.toFixed(1)} ms (p95 ${r.cpu95.toFixed(1)})\n`
        + `${k(main.triangles)} tris ${main.calls} calls  shadow ${k(shadow.triangles)} / ${shadow.calls}` + (c ? `  ${c.width}x${c.height} ${(c.width * c.height / 1e6).toFixed(2)} MP @${pr.toFixed(2)}` : '')
        + (lines ? lines(r).filter(Boolean).map((l) => `\n${l}`).join('') : '');
    },
  };
  try { if (store && store.getItem(KEY) === '1') api.set(true); } catch (_) { /* storage unavailable */ }
  return api;
}
