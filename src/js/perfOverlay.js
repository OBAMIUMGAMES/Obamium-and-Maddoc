/**
 * DEVELOPER PERFORMANCE OVERLAY (optional; off by default): frames a second, the frame's time, triangles and draw
 * calls, in a corner of the screen, so that performance can be read on the device itself.
 *
 * Turned on and off from the pause menu (PERF) or with F3; the choice is remembered. While it is off it costs
 * nothing: no element exists and nothing is measured.
 *
 * The frame's time is the real time between two frames as the browser gives them (not the game's clamped step):
 * what a player sees. The mean is over the last half second; "worst" is the longest frame in the last 3 s.
 * Triangles and draw calls are the renderer's own counters for the frame's main pass (shadow pass included).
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
 *   note?:() => string}} o `note`: a few more words for the overlay's second line (the island's adaptive quality)
 */
export function createPerfOverlay({ doc = document, store = null, renderer = null, note = null } = {}) {
  let on = false, el = null, last = 0;
  const meter = new PerfMeter();
  const show = () => {
    if (el) return;
    el = doc.createElement('div');
    el.id = 'perf-overlay';
    el.textContent = 'PERF …';
    doc.body.appendChild(el);
  };
  const api = {
    get on() { return on; },
    /** Turn it on or off (remembered). Returns whether it is on. */
    set(v) {
      on = !!v;
      try { if (store) store.setItem(KEY, on ? '1' : '0'); } catch (_) { /* storage unavailable */ }
      if (on) { show(); last = 0; } else if (el) { el.remove(); el = null; }
      return on;
    },
    toggle() { return api.set(!on); },
    /** After the frame's main pass was drawn. */
    drew() { if (on && renderer) meter.drew(renderer.info.render.triangles, renderer.info.render.calls); },
    /** Once a frame, with the browser's own time stamp (ms). */
    tick(now) {
      if (!on) return;
      const ms = last ? now - last : 0;
      last = now;
      meter.note(ms);
      const r = meter.frame(ms);
      if (!r || !el) return;
      const c = renderer && renderer.domElement;
      el.textContent = `${r.fps.toFixed(0)} FPS  ${r.ms.toFixed(1)} ms  worst ${r.worst.toFixed(0)} ms\n${(r.triangles / 1000).toFixed(0)}k tris  ${r.calls} calls` + (c ? `  ${c.width}x${c.height}` : '') + (note ? note() || '' : '');
    },
  };
  try { if (store && store.getItem(KEY) === '1') api.set(true); } catch (_) { /* storage unavailable */ }
  return api;
}
