/**
 * THE TRACE SPANS (Stage 0 plan §3.5, production/polish/ta-koro-stage0-engine-fixes-2026-12-14.md): the frame's parts
 * as performance.measure entries named 'bib:<span>'. They show in the DevTools Performance panel's Timings track over
 * USB. In a Perfetto system trace they show only if the WebView's blink.user_timing category is captured (not
 * verified on the tablet).
 *
 * Each span reuses one { start, end } options object. measure() reads the two numbers during the call and keeps no
 * reference, so the code allocates nothing; the browser allocates the entry. The game's own measures are cleared by
 * name every `clearEvery` frames, and once more when turned off.
 *
 * Pure: `performance` is injected (tests/unit/perf/trace-marks.test.mjs). Main thread only.
 */

/** The spans and where they sit (the plan's §3.5): the paced callback, stepMode, updateHud, the main render, the shadow pass. */
export const SPANS = Object.freeze(['frame', 'update', 'hud', 'render', 'shadow']);

/**
 * The trace spans.
 * @param {{now:() => number, measure:Function, clearMeasures?:Function}|null} perf globalThis.performance
 * @param {{prefix?:string, clearEvery?:number, spans?:string[]}} [o] `clearEvery`: CONFIG.perf.diag.marks.clearEvery
 * @returns {{available:boolean, on:boolean, setOn:(on:boolean) => boolean, begin:(id:string, t?:number) => void,
 *   end:(id:string, t?:number) => void, frame:() => void}}
 * @example
 *   const marks = createTraceMarks(performance, CONFIG.perf.diag.marks);
 *   D.onChange((id, v) => { if (id === 'marks') marks.setOn(v); });
 *   if (__DIAG__ && D.marks) marks.begin('render');
 *   renderer.render(scene, camera);
 *   if (__DIAG__ && D.marks) marks.end('render');
 */
export function createTraceMarks(perf, { prefix = 'bib:', clearEvery = 120, spans = SPANS } = {}) {
  const available = !!(perf && typeof perf.measure === 'function' && typeof perf.now === 'function');
  const byId = new Map();
  const names = [];
  for (const id of spans) {
    const name = prefix + id;
    names.push(name);
    byId.set(id, { name, opts: { start: 0, end: 0 }, open: false });
  }
  let frames = 0;
  const clear = () => {
    if (typeof perf.clearMeasures !== 'function') return;
    for (let i = 0; i < names.length; i++) perf.clearMeasures(names[i]);
  };

  const marks = {
    /** Whether this browser has performance.measure. */
    available,
    /** Whether the spans are recorded now (read it; change it with setOn). */
    on: false,
    /** Turn the spans on or off. Off clears the game's measures and drops any span left open. Returns `on`. */
    setOn(on) {
      const want = !!on && available;
      if (want === marks.on) return marks.on;
      marks.on = want;
      frames = 0;
      if (!want) {
        clear();
        for (const s of byId.values()) s.open = false;
      }
      return marks.on;
    },
    /** Span `id` begins at `t` ms (default performance.now()). An unknown id is ignored. */
    begin(id, t) {
      if (!marks.on) return;
      const s = byId.get(id);
      if (!s) return;
      s.opts.start = t === undefined ? perf.now() : t;
      s.open = true;
    },
    /** Span `id` ends at `t` ms (default performance.now()): one measure. An end without its begin is ignored. */
    end(id, t) {
      if (!marks.on) return;
      const s = byId.get(id);
      if (!s || !s.open) return;
      s.open = false;
      s.opts.end = t === undefined ? perf.now() : t;
      try { perf.measure(s.name, s.opts); } catch (_) { /* (a refused measure never breaks the frame) */ }
    },
    /** Once a frame: every `clearEvery` frames the game's measures are cleared, so the timeline buffer stays small. */
    frame() {
      if (!marks.on) return;
      if (++frames >= clearEvery) { frames = 0; clear(); }
    },
  };
  return marks;
}
